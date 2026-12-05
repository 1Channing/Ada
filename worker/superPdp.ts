/**
 * FACTURATION ÉLECTRONIQUE PAR SUPER PDP (05/12, chantier facturation marche 3). Plateforme agréée (PA) de MC Export :
 * c'est elle qui achemine nos factures de vente au client (annuaire / Peppol) et fait l'e-reporting à l'administration.
 *
 * Toutes les 30 s :
 *  1. les factures émises où l'équipe a cliqué « Transmettre » (einvoice_requested_at posé, pas encore d'id Super PDP,
 *     pas d'erreur) : facture au modèle EN16931 (src/lib/salesInvoiceEn16931) + notre PDF à la charte → conversion
 *     Factur-X par Super PDP (le XML CII embarqué dans notre PDF) → déposée dans admin-documents
 *     (factures/<numéro>.facturx.pdf) → validation (schematrons) → dépôt chez Super PDP (external_id = numéro) ;
 *  2. synchronisation des événements (curseur app_config 'superpdp'.events_cursor) : chaque statut api:* / fr:* / ppf:*
 *     rangé sur la facture ADA concernée ;
 *  3. une facture « Payée » dans ADA → statut Encaissée (fr:212) envoyé à Super PDP (e-reporting du paiement).
 *
 * Identifiants (Railway, jamais dans le code) : SUPERPDP_CLIENT_ID / SUPERPDP_CLIENT_SECRET (production) ;
 * SUPERPDP_SANDBOX_CLIENT_ID / SUPERPDP_SANDBOX_CLIENT_SECRET (bac à sable, entreprises fictives) ;
 * SUPERPDP_MODE = production | sandbox (défaut : sandbox tant que des identifiants bac à sable existent — on ne part en
 * production qu'en le disant) ; SUPERPDP_ENDPOINT (défaut https://api.superpdp.tech). Sans identifiants : module éteint,
 * l'erreur est rangée sur la facture pour que l'équipe la voie.
 */
import { sharedSupabase as supabase } from '../src/lib/supabaseShared';
import { buildEn16931 } from '../src/lib/salesInvoiceEn16931';
import { invoiceTotals, countryCode, isEuVat, type InvoiceIssuer, type InvoiceRegime, type InvoiceLine, type InvoiceClient, type InvoiceVehicle } from '../src/lib/salesInvoices';

const db = supabase as unknown as { from: (t: string) => any; storage: { from: (b: string) => any } }; // eslint-disable-line @typescript-eslint/no-explicit-any
const BUCKET = 'admin-documents';
const POLL_MS = 30_000;
let running = false;

interface Cfg { endpoint: string; clientId: string; clientSecret: string; mode: 'production' | 'sandbox' }
export function superPdpConfig(env: NodeJS.ProcessEnv = process.env): Cfg | null {
  const endpoint = (env.SUPERPDP_ENDPOINT || 'https://api.superpdp.tech').replace(/\/$/, '');
  const prod = env.SUPERPDP_CLIENT_ID && env.SUPERPDP_CLIENT_SECRET ? { clientId: env.SUPERPDP_CLIENT_ID, clientSecret: env.SUPERPDP_CLIENT_SECRET } : null;
  const sand = env.SUPERPDP_SANDBOX_CLIENT_ID && env.SUPERPDP_SANDBOX_CLIENT_SECRET ? { clientId: env.SUPERPDP_SANDBOX_CLIENT_ID, clientSecret: env.SUPERPDP_SANDBOX_CLIENT_SECRET } : null;
  const mode: Cfg['mode'] = env.SUPERPDP_MODE === 'production' ? 'production' : env.SUPERPDP_MODE === 'sandbox' ? 'sandbox' : sand ? 'sandbox' : 'production';
  const creds = mode === 'production' ? prod : sand;
  return creds ? { endpoint, mode, ...creds } : null;
}

/** Jeton OAuth 2.1 client_credentials (30 min) : gardé en mémoire, renouvelé 1 min avant expiration. */
let token: { value: string; exp: number } | null = null;
/** L'entreprise vue par Super PDP avec ces identifiants (en bac à sable : une entreprise fictive, « Tricatel »…). */
let company: { formal_name?: string; trade_name?: string; number?: string; env?: string } | null = null;
async function companyMe(cfg: Cfg): Promise<typeof company> {
  if (company) return company;
  const res = await api(cfg, '/v1.beta/companies/me');
  if (!res.ok) throw new Error(`Super PDP : entreprise illisible (http ${res.status}) : ${await errText(res)}`);
  company = (await res.json()) as NonNullable<typeof company>;
  return company;
}
async function getToken(cfg: Cfg): Promise<string> {
  if (token && token.exp > Date.now() + 60_000) return token.value;
  const res = await fetch(`${cfg.endpoint}/oauth2/token`, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: cfg.clientId, client_secret: cfg.clientSecret }).toString(),
  });
  if (!res.ok) throw new Error(`Super PDP : jeton refusé (http ${res.status}) — vérifier SUPERPDP_CLIENT_ID / SECRET${cfg.mode === 'sandbox' ? ' (bac à sable)' : ''}`);
  const j = (await res.json()) as { access_token: string; expires_in?: number };
  token = { value: j.access_token, exp: Date.now() + (Number(j.expires_in) || 1800) * 1000 };
  return token.value;
}
async function api(cfg: Cfg, path: string, init: RequestInit = {}): Promise<Response> {
  const t = await getToken(cfg);
  const headers = new Headers(init.headers ?? {});
  headers.set('authorization', `Bearer ${t}`);
  const res = await fetch(`${cfg.endpoint}${path}`, { ...init, headers });
  if (res.status === 401) { token = null; }
  return res;
}
const errText = async (res: Response): Promise<string> => { const t = (await res.text()).slice(0, 4000); try { const j = JSON.parse(t) as { message?: string; error?: string; errors?: unknown }; return j.message ?? j.error ?? (j.errors ? JSON.stringify(j.errors).slice(0, 2000) : t); } catch { return t; } };

export function startSuperPdp(): void {
  const cfg = superPdpConfig();
  if (!cfg) { console.warn('[SUPERPDP] éteint : pas d\'identifiants (SUPERPDP_CLIENT_ID / SUPERPDP_CLIENT_SECRET)'); }
  else {
    console.log(`[SUPERPDP] facturation électronique active — mode ${cfg.mode}, ${cfg.endpoint} (poll 30 s)`);
    // Preuve au démarrage : l'entreprise vue par Super PDP avec ces identifiants (nom, SIREN, environnement).
    void api(cfg, '/v1.beta/companies/me').then(async (res) => {
      if (!res.ok) { console.warn(`[SUPERPDP] identifiants ${cfg.mode} refusés (http ${res.status}) : ${await errText(res)}`); return; }
      const c = (await res.json()) as { formal_name?: string; trade_name?: string; number?: string; env?: string };
      company = c;
      console.warn(`[SUPERPDP] connecté en ${cfg.mode} : ${c.formal_name ?? c.trade_name ?? '?'} (${c.number ?? '?'}, environnement ${c.env ?? '?'})`);
      if (cfg.mode === 'sandbox') await selfTest(cfg);
    }).catch((e) => console.warn(`[SUPERPDP] connexion impossible : ${e instanceof Error ? e.message : String(e)}`));
  }
  setInterval(() => void tick(), POLL_MS);
}

/** Laboratoire (bac à sable) : app_config 'superpdp_lab' = { invoices: { <nom>: <en_invoice> } } déposé à la main ; chaque
 *  facture est convertie en CII puis validée, le verdict rangé dans value.results[<nom>] (puis invoices vidé). Sert à
 *  mettre au point le modèle sans redéployer le worker. */
async function lab(cfg: Cfg): Promise<void> {
  const { data } = await db.from('app_config').select('value').eq('key', 'superpdp_lab').maybeSingle();
  const v = ((data as { value?: Record<string, unknown> } | null)?.value ?? {}) as { invoices?: Record<string, unknown>; results?: Record<string, unknown> };
  const todo = Object.entries(v.invoices ?? {});
  if (!todo.length) return;
  const results: Record<string, unknown> = { ...(v.results ?? {}) };
  const to = (v as { to?: string }).to === 'factur-x' ? 'factur-x' : 'cii';
  for (const [name, en] of todo) results[name] = await convertAndValidate(cfg, en, to);
  await db.from('app_config').update({ value: { invoices: {}, to, results }, updated_at: new Date().toISOString() }).eq('key', 'superpdp_lab');
  console.warn(`[SUPERPDP] laboratoire : ${todo.map(([n]) => `${n} → ${String((results[n] as { verdict?: string })?.verdict ?? '?').slice(0, 60)}`).join(' ; ')}`.slice(0, 1500));
}
/** Un PDF d'une page, écrit à la main, pour les essais Factur-X du bac à sable (le vrai PDF vient du front). */
function tinyPdf(text: string): Buffer {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${`BT /F1 18 Tf 50 780 Td (${text}) Tj ET`.length} >>\nstream\nBT /F1 18 Tf 50 780 Td (${text}) Tj ET\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n'; const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, '0')} 00000 n `).join('\n')}\ntrailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
const stripXPaths = (m: string): string => m.replace(/ at \/\*:CrossIndustryInvoice[^\n]*/g, '').replace(/\s*\n\s*/g, '\n');
/** Conversion (CII ou Factur-X, selon le validateur à éprouver) puis rapport de validation ; extraits du CII pour voir ce que Super PDP génère. */
async function convertAndValidate(cfg: Cfg, en: unknown, to: 'cii' | 'factur-x' = 'cii'): Promise<{ verdict: string; detail: string; at: string; xml?: string }> {
  const at = new Date().toISOString();
  try {
    let body: BodyInit; let headers: Record<string, string>;
    if (to === 'factur-x') {
      const fd = new FormData();
      fd.append('invoice', new Blob([JSON.stringify(en)], { type: 'application/json' }), 'invoice.json');
      fd.append('pdf', new Blob([tinyPdf('Autotest ADA')], { type: 'application/pdf' }), 'autotest.pdf');
      body = fd; headers = { accept: 'application/pdf' };
    } else { body = JSON.stringify(en); headers = { 'content-type': 'application/json', accept: 'application/xml' }; }
    const conv = await api(cfg, `/v1.beta/invoices/convert?from=en16931&to=${to}`, { method: 'POST', body, headers });
    if (!conv.ok) return { verdict: `conversion ${to} refusée (http ${conv.status})`, detail: stripXPaths(await errText(conv)).slice(0, 4000), at };
    const file = Buffer.from(await conv.arrayBuffer());
    // Extraits du CII (comptes bancaires, taxes de ligne) : on redemande le XML quand la cible était le PDF.
    let xml = to === 'cii' ? file.toString('utf8') : '';
    if (!xml) { const c2 = await api(cfg, '/v1.beta/invoices/convert?from=en16931&to=cii', { method: 'POST', body: JSON.stringify(en), headers: { 'content-type': 'application/json', accept: 'application/xml' } }); if (c2.ok) xml = await c2.text(); }
    const excerpt = (xml.match(/<[\w:]*SpecifiedTradeSettlementPaymentMeans[^>]*>[\s\S]*?<\/[\w:]*SpecifiedTradeSettlementPaymentMeans>/g) ?? []).concat(xml.match(/<[\w:]*ApplicableTradeTax[^>]*>[\s\S]*?<\/[\w:]*ApplicableTradeTax>/g)?.slice(0, 2) ?? []).join('\n').replace(/\s*\n\s*/g, '').slice(0, 1500) || xml.slice(0, 400);
    const vf = new FormData();
    vf.append('file', new Blob([file], { type: to === 'cii' ? 'application/xml' : 'application/pdf' }), to === 'cii' ? 'lab.xml' : 'lab.pdf');
    const val = await api(cfg, '/v1.beta/validation_reports', { method: 'POST', body: vf });
    if (!val.ok) return { verdict: `validation impossible (http ${val.status})`, detail: await errText(val), at };
    const rep = (await val.json()) as { data: Array<{ is_valid: boolean; conformance_level?: string; error?: string; subreports?: Array<{ validator: string; checks_count: number; failures: Array<{ message?: string; text?: string; id?: string; test?: string }> }> }> };
    const r0 = rep.data?.[0];
    const fails = (r0?.subreports ?? []).flatMap((sr) => sr.failures.map((f) => `${f.id ?? ''} ${f.message ?? f.text ?? f.test ?? ''}`.trim())).filter(Boolean);
    const checks = (r0?.subreports ?? []).reduce((n, sr) => n + (sr.checks_count ?? 0), 0);
    return { verdict: r0?.is_valid ? `VALIDE (${checks} contrôles, ${r0.conformance_level ?? ''})` : 'INVALIDE', detail: stripXPaths(fails.join('\n')).slice(0, 4000) || (r0?.error ?? ''), at, xml: excerpt };
  } catch (e) { return { verdict: 'erreur', detail: e instanceof Error ? e.message : String(e), at }; }
}

/** Autotest (bac à sable) : une facture fictive par régime de TVA, convertie en CII puis passée aux schematrons — la preuve
 *  que notre modèle EN16931 est accepté avant toute vraie facture. Résultat dans les logs. */
async function selfTest(cfg: Cfg): Promise<void> {
  const iss = await issuer();
  const seller: InvoiceIssuer = { ...iss, name: iss.name || 'MC EXPORT SAS', address: iss.address || '88bis avenue Jean Boutton', postal_code: iss.postal_code || '49130', city: iss.city || 'Les Ponts-de-Cé', siren: iss.siren || '930338116', vat_number: iss.vat_number || 'FR89930338116', rcs: iss.rcs || 'RCS Angers 930 338 116', iban: iss.iban || 'FR7630001007941234567890185', bic: iss.bic || 'BDFEFRPP' };
  const vehicle: InvoiceVehicle = { brand: 'BMW', model: 'iX3', vin: 'WBY11AA050CX12345', plate: 'GH-123-JK', first_registration: '2023-03-15', mileage: 25000 };
  const lines: InvoiceLine[] = [{ label: 'BMW iX3 — VIN WBY11AA050CX12345', qty: 1, unit_ht: 30000, vat_rate: 20 }, { label: 'Transport', qty: 1, unit_ht: 400, vat_rate: 20 }];
  const cases: Array<{ regime: InvoiceRegime; client: InvoiceClient; b2c?: boolean }> = [
    { regime: 'normale', client: { name: 'Garage Dupont SARL', address: '1 rue de la Paix', postal_code: '75002', city: 'Paris', country: 'France', vat_number: 'FR12345678901', siren: '123456789', email: null } },
    { regime: 'intracom', client: { name: 'Van Boven Emmen B.V.', address: 'Phileas Foggstraat 1', postal_code: '7825 AJ', city: 'Emmen', country: 'Pays-Bas', vat_number: 'NL812345678B01', siren: null, email: null } },
    { regime: 'export', client: { name: 'Auto Müller AG', address: 'Bahnhofstrasse 1', postal_code: '8001', city: 'Zürich', country: 'Suisse', vat_number: null, siren: null, email: 'einkauf@automueller.ch' } },
    { regime: 'marge', client: { name: 'M. Martin', address: '2 rue des Lilas', postal_code: '44000', city: 'Nantes', country: 'France', vat_number: null, siren: null, email: 'martin@example.org' }, b2c: true },
  ];
  for (const c of cases) {
    try {
      const en = buildEn16931({ number: `TEST-${c.regime.toUpperCase()}`, issue_date: new Date().toISOString().slice(0, 10), due_date: null, regime: c.regime, vat_rate: 20, issuer: seller, client: c.client, vehicle, lines, totals: invoiceTotals(lines, c.regime, 20), notes: null, b2c: c.b2c });
      // Par le validateur Factur-X (PDF), celui de la vraie transmission — plus strict que celui du CII seul.
      const r = await convertAndValidate(cfg, en, 'factur-x');
      console.warn(`[SUPERPDP] autotest ${c.regime} (Factur-X) : ${r.verdict}${/VALIDE/.test(r.verdict) ? '' : ` — ${r.detail}`}`.slice(0, 1500));
    } catch (e) { console.warn(`[SUPERPDP] autotest ${c.regime} : ${e instanceof Error ? e.message : String(e)}`); }
  }
}

interface Row { id: string; kind?: 'facture' | 'avoir'; credits_invoice_id?: string | null; number: string; status: string; issue_date: string; due_date: string | null; regime: InvoiceRegime; vat_rate: number; lines: InvoiceLine[]; client: InvoiceClient; vehicle: InvoiceVehicle; notes: string | null; pdf_path: string | null; einvoice_id: number | null; einvoice_status: string | null; einvoice_events: Array<{ id?: number; status_code: string; status_text?: string; created_at: string; reason?: string }>; paid_at: string | null; total_ttc: number | null }

async function tick(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const cfg = superPdpConfig();
    if (cfg?.mode === 'production') await resetSandboxTransmissions();
    const { data, error } = await db.from('sales_invoices').select('*').not('einvoice_requested_at', 'is', null).is('einvoice_id', null).is('einvoice_error', null).order('einvoice_requested_at').limit(3);
    if (error) { if (!/does not exist|schema cache/i.test(error.message)) console.warn(`[SUPERPDP] file illisible : ${error.message}`); return; }
    for (const row of (data ?? []) as Row[]) {
      if (!cfg) { await db.from('sales_invoices').update({ einvoice_error: 'Super PDP non configuré sur le serveur (SUPERPDP_CLIENT_ID / SUPERPDP_CLIENT_SECRET).' }).eq('id', row.id); continue; }
      try { await transmit(cfg, row); }
      catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        await db.from('sales_invoices').update({ einvoice_error: msg.slice(0, 1000) }).eq('id', row.id);
        console.warn(`[SUPERPDP] ${row.number} : ÉCHEC — ${msg.slice(0, 300)}`);
      }
    }
    if (cfg) { await syncEvents(cfg); await reportPaid(cfg); if (cfg.mode === 'sandbox') await lab(cfg); }
  } finally { running = false; }
}

/** Passage en production : les factures transmises en bac à sable redeviennent « non transmises » (une seule fois). */
async function resetSandboxTransmissions(): Promise<void> {
  const { data: c } = await db.from('app_config').select('value').eq('key', 'superpdp').maybeSingle();
  const cur = ((c as { value?: Record<string, unknown> } | null)?.value ?? {}) as Record<string, unknown>;
  const ids = Array.isArray(cur.sandbox_invoices) ? (cur.sandbox_invoices as string[]) : [];
  if (!ids.length) return;
  const { error } = await db.from('sales_invoices').update({ einvoice_requested_at: null, einvoice_id: null, einvoice_status: null, einvoice_sent_at: null, einvoice_error: null, einvoice_events: [], facturx_path: null, paid_reported_at: null }).in('id', ids);
  if (error) { console.warn(`[SUPERPDP] remise à zéro des essais bac à sable impossible : ${error.message}`); return; }
  await db.from('app_config').upsert({ key: 'superpdp', value: { ...cur, sandbox_invoices: [], events_cursor: 0, mode: 'production' }, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  console.warn(`[SUPERPDP] passage en production : ${ids.length} transmission(s) d'essai (bac à sable) remise(s) à zéro — à retransmettre pour de vrai`);
}

async function issuer(): Promise<InvoiceIssuer> {
  const { data } = await db.from('app_config').select('value').eq('key', 'invoicing').maybeSingle();
  const iss = ((data as { value?: { issuer?: Partial<InvoiceIssuer> } } | null)?.value?.issuer ?? {}) as Partial<InvoiceIssuer>;
  return { name: '', address: '', postal_code: '', city: '', country: 'France', siren: '', vat_number: '', rcs: '', capital: '', email: '', phone: '', iban: '', bic: '', ...iss };
}

/** Règle de traitement Super PDP : B2B (client assujetti français), B2BInt (client étranger), B2C (particulier). */
export function processingRule(client: InvoiceClient): 'B2B' | 'B2BInt' | 'B2C' {
  const cc = countryCode(client.country);
  if (cc && cc !== 'FR') return 'B2BInt';
  if (!cc && client.vat_number && isEuVat(client.vat_number) && !/^FR/i.test(client.vat_number)) return 'B2BInt';
  return (client.siren ?? '').replace(/\D/g, '').length >= 9 || /^FR/i.test(client.vat_number ?? '') ? 'B2B' : 'B2C';
}

async function transmit(cfg: Cfg, row: Row): Promise<void> {
  if (row.status !== 'emise' && row.status !== 'payee') throw new Error(`facture ${row.status} : seule une facture émise se transmet`);
  if (!row.number || !row.pdf_path) throw new Error('facture sans numéro ou sans PDF');
  let iss = await issuer();
  if (!iss.siren || !iss.vat_number) throw new Error('Réglages de facturation incomplets : SIREN et n° de TVA de MC Export requis');
  if (cfg.mode === 'sandbox') {
    // Bac à sable : Super PDP n'accepte qu'une facture dont le vendeur est l'entreprise fictive liée à la session
    // (« L'entreprise (000000001) liée à cette session ne correspond pas au vendeur de la facture ») — on signe à son nom.
    const c = await companyMe(cfg);
    if (c?.number) iss = { ...iss, name: c.formal_name ?? c.trade_name ?? iss.name, siren: c.number };
  }
  const rule = processingRule(row.client);
  let credits: { number: string; issue_date: string } | null = null;
  if (row.kind === 'avoir' && row.credits_invoice_id) {
    const { data: orig } = await db.from('sales_invoices').select('number, issue_date').eq('id', row.credits_invoice_id).maybeSingle();
    const o = orig as { number: string | null; issue_date: string | null } | null;
    if (!o?.number || !o.issue_date) throw new Error('avoir : facture annulée introuvable');
    credits = { number: o.number, issue_date: o.issue_date };
  }
  const en = buildEn16931({ credits, number: row.number, issue_date: row.issue_date, due_date: row.due_date, regime: row.regime, vat_rate: Number(row.vat_rate), issuer: iss, client: row.client, vehicle: row.vehicle, lines: row.lines, totals: invoiceTotals(row.lines, row.regime, Number(row.vat_rate)), notes: row.notes, b2c: rule === 'B2C' });
  // 1. Notre PDF → Factur-X (Super PDP y embarque le XML CII).
  const dl = await db.storage.from(BUCKET).download(row.pdf_path);
  if (dl.error || !dl.data) throw new Error(`PDF introuvable dans le storage : ${row.pdf_path}`);
  const pdf = new Blob([await (dl.data as Blob).arrayBuffer()], { type: 'application/pdf' });
  const form = new FormData();
  form.append('invoice', new Blob([JSON.stringify(en)], { type: 'application/json' }), 'invoice.json');
  form.append('pdf', pdf, `${row.number}.pdf`);
  const conv = await api(cfg, '/v1.beta/invoices/convert?from=en16931&to=factur-x', { method: 'POST', body: form, headers: { accept: 'application/pdf' } });
  if (!conv.ok) throw new Error(`conversion Factur-X refusée (http ${conv.status}) : ${stripXPaths(await errText(conv))}`);
  const facturx = Buffer.from(await conv.arrayBuffer());
  if (facturx.length < 1000) throw new Error('conversion Factur-X : fichier vide');
  const fxPath = `factures/${row.number}.facturx.pdf`;
  const up = await db.storage.from(BUCKET).upload(fxPath, facturx, { contentType: 'application/pdf', upsert: true });
  if (up.error) throw new Error(`dépôt du Factur-X : ${up.error.message}`);
  await db.from('sales_invoices').update({ facturx_path: fxPath }).eq('id', row.id);
  // 2. Validation (schematrons) avant dépôt : une facture invalide ne part pas.
  const vf = new FormData();
  vf.append('file', new Blob([facturx], { type: 'application/pdf' }), `${row.number}.pdf`);
  const val = await api(cfg, '/v1.beta/validation_reports', { method: 'POST', body: vf });
  if (!val.ok) throw new Error(`validation impossible (http ${val.status}) : ${await errText(val)}`);
  const report = (await val.json()) as { data: Array<{ is_valid: boolean; error?: string; subreports?: Array<{ validator: string; failures: Array<{ message?: string; text?: string; id?: string; test?: string }> }> }> };
  const r0 = report.data?.[0];
  if (!r0) throw new Error('validation : rapport vide');
  if (!r0.is_valid) {
    const fails = (r0.subreports ?? []).flatMap((s) => s.failures.map((f) => `${f.id ?? ''} ${f.message ?? f.text ?? f.test ?? ''}`.trim())).filter(Boolean);
    throw new Error(`Facture invalide selon les schematrons EN16931 : ${(fails.length ? fails : [r0.error ?? 'raison inconnue']).slice(0, 6).join(' | ')}`.slice(0, 1000));
  }
  // 3. Dépôt : Super PDP achemine (annuaire / Peppol) et fait l'e-reporting.
  // Bac à sable : les clients réels n'existent pas dans l'annuaire fictif, le pré-contrôle synchrone d'adresse est désactivé.
  const q = new URLSearchParams({ external_id: row.number.slice(0, 64), processing_rule: rule, ...(cfg.mode === 'sandbox' ? { disable_pre_check: 'true' } : {}) });
  const post = await api(cfg, `/v1.beta/invoices?${q}`, { method: 'POST', body: facturx, headers: { 'content-type': 'application/pdf' } });
  if (!post.ok) throw new Error(`dépôt refusé (http ${post.status}) : ${await errText(post)}`);
  const inv = (await post.json()) as { id: number; processing_rule?: string; events?: Array<{ id: number; status_code: string; status_text: string; created_at: string; data?: { reason?: string } }> };
  const events = (inv.events ?? []).map((e) => ({ id: e.id, status_code: e.status_code, status_text: e.status_text, created_at: e.created_at, reason: e.data?.reason }));
  const last = events.length ? events[events.length - 1].status_code : 'api:uploaded';
  await db.from('sales_invoices').update({ einvoice_id: inv.id, einvoice_status: last, einvoice_sent_at: new Date().toISOString(), einvoice_events: events, einvoice_error: null }).eq('id', row.id);
  if (cfg.mode === 'sandbox') {
    // Une transmission bac à sable n'est pas une vraie transmission : notée pour être remise à zéro au passage en production.
    const { data: c } = await db.from('app_config').select('value').eq('key', 'superpdp').maybeSingle();
    const cur = ((c as { value?: Record<string, unknown> } | null)?.value ?? {}) as Record<string, unknown>;
    const ids = Array.isArray(cur.sandbox_invoices) ? (cur.sandbox_invoices as string[]) : [];
    await db.from('app_config').upsert({ key: 'superpdp', value: { ...cur, sandbox_invoices: [...new Set([...ids, row.id])] }, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  }
  console.warn(`[SUPERPDP] ${row.kind === 'avoir' ? 'avoir ' : ''}${row.number} transmis(e) (${cfg.mode}, ${inv.processing_rule ?? rule}) — id ${inv.id}, ${events.length} événement(s)`);
}

/** Les événements depuis le dernier curseur, rangés sur les factures ADA concernées. */
async function syncEvents(cfg: Cfg): Promise<void> {
  const { count } = await db.from('sales_invoices').select('id', { count: 'exact', head: true }).not('einvoice_id', 'is', null);
  if (!count) return;
  const { data: c } = await db.from('app_config').select('value').eq('key', 'superpdp').maybeSingle();
  const cur = (c as { value?: { events_cursor?: number; mode?: string } } | null)?.value ?? {};
  // Un changement de mode (bac à sable → production) repart de zéro : les ids d'événements ne se suivent pas d'un environnement à l'autre.
  let cursor = cur.mode === cfg.mode ? Number(cur.events_cursor ?? 0) : 0;
  for (let page = 0; page < 10; page++) {
    const res = await api(cfg, `/v1.beta/invoice_events?${new URLSearchParams({ ...(cursor ? { starting_after_id: String(cursor) } : {}), limit: '200' })}`);
    if (!res.ok) { console.warn(`[SUPERPDP] événements illisibles (http ${res.status}) : ${await errText(res)}`); return; }
    const j = (await res.json()) as { data: Array<{ id: number; invoice_id: number; status_code: string; status_text: string; created_at: string; data?: { reason?: string } }>; has_after: boolean };
    if (!j.data.length) break;
    const byInvoice = new Map<number, typeof j.data>();
    for (const e of j.data) { byInvoice.set(e.invoice_id, [...(byInvoice.get(e.invoice_id) ?? []), e]); cursor = Math.max(cursor, e.id); }
    const ids = [...byInvoice.keys()];
    const { data: rows } = await db.from('sales_invoices').select('id, number, einvoice_id, einvoice_events').in('einvoice_id', ids);
    for (const r of (rows ?? []) as Array<{ id: string; number: string; einvoice_id: number; einvoice_events: Row['einvoice_events'] }>) {
      const fresh = (byInvoice.get(r.einvoice_id) ?? []).filter((e) => !(r.einvoice_events ?? []).some((x) => x.id === e.id));
      if (!fresh.length) continue;
      const all = [...(r.einvoice_events ?? []), ...fresh.map((e) => ({ id: e.id, status_code: e.status_code, status_text: e.status_text, created_at: e.created_at, reason: e.data?.reason }))].sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
      await db.from('sales_invoices').update({ einvoice_events: all, einvoice_status: all[all.length - 1].status_code }).eq('id', r.id);
      console.warn(`[SUPERPDP] ${r.number} : ${fresh.map((e) => e.status_code).join(', ')}`);
    }
    await db.from('app_config').upsert({ key: 'superpdp', value: { ...cur, events_cursor: cursor, mode: cfg.mode, synced_at: new Date().toISOString() }, updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (!j.has_after) break;
  }
}

/** « Payée » dans ADA → statut Encaissée (fr:212) chez Super PDP, montant TTC, taux de TVA, date du paiement. */
async function reportPaid(cfg: Cfg): Promise<void> {
  const { data } = await db.from('sales_invoices').select('*').eq('status', 'payee').not('einvoice_id', 'is', null).is('paid_reported_at', null).limit(5);
  for (const row of (data ?? []) as Row[]) {
    if (row.einvoice_status && /^(api:invalid|api:rejected|fr:210|fr:213)$/.test(row.einvoice_status)) continue;
    const totals = invoiceTotals(row.lines, row.regime, Number(row.vat_rate));
    const date = (row.paid_at ?? new Date().toISOString()).slice(0, 10);
    const res = await api(cfg, '/v1.beta/invoice_events', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ invoice_id: row.einvoice_id, status_code: 'fr:212', details: [{ reported_data: [{ amount: totals.ttc.toFixed(2), currency_code: 'EUR', type_code: 'MEN', value_percent: (row.regime === 'normale' ? Number(row.vat_rate) : 0).toFixed(1), date }] }] }),
    });
    if (!res.ok) { console.warn(`[SUPERPDP] ${row.number} : encaissement refusé (http ${res.status}) : ${await errText(res)}`); continue; }
    await db.from('sales_invoices').update({ paid_reported_at: new Date().toISOString() }).eq('id', row.id);
    console.warn(`[SUPERPDP] ${row.number} : encaissement (fr:212) envoyé — ${totals.ttc.toFixed(2)} € le ${date}`);
  }
}
