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
const errText = async (res: Response): Promise<string> => { const t = (await res.text()).slice(0, 600); try { const j = JSON.parse(t) as { message?: string; error?: string; errors?: unknown }; return j.message ?? j.error ?? (j.errors ? JSON.stringify(j.errors).slice(0, 600) : t); } catch { return t; } };

export function startSuperPdp(): void {
  const cfg = superPdpConfig();
  if (!cfg) { console.warn('[SUPERPDP] éteint : pas d\'identifiants (SUPERPDP_CLIENT_ID / SUPERPDP_CLIENT_SECRET)'); }
  else {
    console.log(`[SUPERPDP] facturation électronique active — mode ${cfg.mode}, ${cfg.endpoint} (poll 30 s)`);
    // Preuve au démarrage : l'entreprise vue par Super PDP avec ces identifiants (nom, SIREN, environnement).
    void api(cfg, '/v1.beta/companies/me').then(async (res) => {
      if (!res.ok) { console.warn(`[SUPERPDP] identifiants ${cfg.mode} refusés (http ${res.status}) : ${await errText(res)}`); return; }
      const c = (await res.json()) as { formal_name?: string; trade_name?: string; number?: string; env?: string };
      console.warn(`[SUPERPDP] connecté en ${cfg.mode} : ${c.formal_name ?? c.trade_name ?? '?'} (${c.number ?? '?'}, environnement ${c.env ?? '?'})`);
    }).catch((e) => console.warn(`[SUPERPDP] connexion impossible : ${e instanceof Error ? e.message : String(e)}`));
  }
  setInterval(() => void tick(), POLL_MS);
}

interface Row { id: string; number: string; status: string; issue_date: string; due_date: string | null; regime: InvoiceRegime; vat_rate: number; lines: InvoiceLine[]; client: InvoiceClient; vehicle: InvoiceVehicle; notes: string | null; pdf_path: string | null; einvoice_id: number | null; einvoice_status: string | null; einvoice_events: Array<{ id?: number; status_code: string; status_text?: string; created_at: string; reason?: string }>; paid_at: string | null; total_ttc: number | null }

async function tick(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const cfg = superPdpConfig();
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
    if (cfg) { await syncEvents(cfg); await reportPaid(cfg); }
  } finally { running = false; }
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
  const iss = await issuer();
  if (!iss.siren || !iss.vat_number) throw new Error('Réglages de facturation incomplets : SIREN et n° de TVA de MC Export requis');
  const rule = processingRule(row.client);
  const en = buildEn16931({ number: row.number, issue_date: row.issue_date, due_date: row.due_date, regime: row.regime, vat_rate: Number(row.vat_rate), issuer: iss, client: row.client, vehicle: row.vehicle, lines: row.lines, totals: invoiceTotals(row.lines, row.regime, Number(row.vat_rate)), notes: row.notes, b2c: rule === 'B2C' });
  // 1. Notre PDF → Factur-X (Super PDP y embarque le XML CII).
  const dl = await db.storage.from(BUCKET).download(row.pdf_path);
  if (dl.error || !dl.data) throw new Error(`PDF introuvable dans le storage : ${row.pdf_path}`);
  const pdf = new Blob([await (dl.data as Blob).arrayBuffer()], { type: 'application/pdf' });
  const form = new FormData();
  form.append('invoice', new Blob([JSON.stringify(en)], { type: 'application/json' }), 'invoice.json');
  form.append('pdf', pdf, `${row.number}.pdf`);
  const conv = await api(cfg, '/v1.beta/invoices/convert?from=en16931&to=factur-x', { method: 'POST', body: form, headers: { accept: 'application/pdf' } });
  if (!conv.ok) throw new Error(`conversion Factur-X refusée (http ${conv.status}) : ${await errText(conv)}`);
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
  const q = new URLSearchParams({ external_id: row.number.slice(0, 64), processing_rule: rule });
  const post = await api(cfg, `/v1.beta/invoices?${q}`, { method: 'POST', body: facturx, headers: { 'content-type': 'application/pdf' } });
  if (!post.ok) throw new Error(`dépôt refusé (http ${post.status}) : ${await errText(post)}`);
  const inv = (await post.json()) as { id: number; processing_rule?: string; events?: Array<{ id: number; status_code: string; status_text: string; created_at: string; data?: { reason?: string } }> };
  const events = (inv.events ?? []).map((e) => ({ id: e.id, status_code: e.status_code, status_text: e.status_text, created_at: e.created_at, reason: e.data?.reason }));
  const last = events.length ? events[events.length - 1].status_code : 'api:uploaded';
  await db.from('sales_invoices').update({ einvoice_id: inv.id, einvoice_status: last, einvoice_sent_at: new Date().toISOString(), einvoice_events: events, einvoice_error: null }).eq('id', row.id);
  console.warn(`[SUPERPDP] ${row.number} transmise (${cfg.mode}, ${inv.processing_rule ?? rule}) — id ${inv.id}, ${events.length} événement(s)`);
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
