/**
 * FACTURATION DES VENTES — LE SERVICE (04/12). Brouillon depuis un dossier de vente (client, véhicule, prix repris),
 * émission = numéro FACnnn posé par la base en une écriture + PDF déposé dans admin-documents (factures/<numéro>.pdf)
 * + photo du client et du véhicule figée ; envoi au client par la file des e-mails du dossier ; paiement à la main ou
 * par rapprochement bancaire ; vérification VIES déposée pour le worker.
 */
import { supabase } from '../lib/supabase';
import { ADMIN_BUCKET } from './storageAccess';
import { invoiceTotals, linesFromDeal, suggestRegime, normVat, dueDateFrom, inqomSalesMailBody, type InvoiceRegime, type InvoiceLine, type InvoiceClient, type InvoiceVehicle, type InvoiceIssuer, type InvoiceTotals } from '../lib/salesInvoices';
import { buildInvoicePdf } from '../lib/salesInvoicePdf';

const untyped = supabase as unknown as { from: (t: string) => any; rpc: (f: string, args?: Record<string, unknown>) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
export const INVOICING_MISSING_MSG = 'Facturation : colle le SQL du 04/12 (factures_vente) dans l\'éditeur Supabase.';
const missing = (m: string) => /does not exist|schema cache|relation "sales_invoices"|vat_checks|next_invoice_number/i.test(m);

export interface SalesInvoiceRow {
  id: string; created_at: string; updated_at: string; created_by: string | null; number: string | null;
  status: 'brouillon' | 'emise' | 'payee' | 'annulee'; transaction_id: string | null; client_contact_id: string | null; vehicle_id: string | null;
  issue_date: string | null; due_date: string | null; regime: InvoiceRegime; vat_rate: number; lines: InvoiceLine[];
  total_ht: number | null; total_vat: number | null; total_ttc: number | null; client: InvoiceClient; vehicle: InvoiceVehicle;
  vies: { checked_at: string | null; valid: boolean | null; name: string | null; address: string | null } | null;
  notes: string | null; pdf_path: string | null; paid_at: string | null; bank_line_id: string | null; sent_at: string | null;
  /** Facturation électronique (Super PDP, 05/12) : demande, id plateforme, dernier statut, erreur, événements, Factur-X. */
  einvoice_requested_at?: string | null; einvoice_id?: number | null; einvoice_status?: string | null; einvoice_sent_at?: string | null; einvoice_error?: string | null;
  einvoice_events?: EinvoiceEvent[]; facturx_path?: string | null; paid_reported_at?: string | null;
  /** Avoirs (05/12) : nature, facture annulée (sur l'avoir), avoir (sur la facture annulée). */
  kind?: 'facture' | 'avoir'; credits_invoice_id?: string | null; credit_note_id?: string | null;
  /** Dépôt chez Inqom (05/12). */
  inqom_email_id?: string | null; inqom_sent_at?: string | null;
}
export interface EinvoiceEvent { id?: number; status_code: string; status_text?: string; created_at: string; reason?: string }
export interface InvoicingConfig { prefix: string; next_number: number; /** Chiffres du numéro, complété de zéros (FAC00000667). */ digits: number; payment_days: number; issuer: InvoiceIssuer }

const EMPTY_CLIENT: InvoiceClient = { name: '', address: '', postal_code: '', city: '', country: '', vat_number: null, siren: null, email: null };
const EMPTY_VEHICLE: InvoiceVehicle = { brand: '', model: '', vin: null, plate: null, first_registration: null, mileage: null };
const fix = (r: Record<string, unknown>): SalesInvoiceRow => ({
  ...(r as unknown as SalesInvoiceRow),
  lines: Array.isArray(r.lines) ? (r.lines as InvoiceLine[]) : [],
  client: { ...EMPTY_CLIENT, ...((r.client as Partial<InvoiceClient>) ?? {}) },
  vehicle: { ...EMPTY_VEHICLE, ...((r.vehicle as Partial<InvoiceVehicle>) ?? {}) },
  vat_rate: Number(r.vat_rate ?? 20),
  kind: r.kind === 'avoir' ? 'avoir' : 'facture',
});

export async function loadInvoicingConfig(): Promise<{ cfg: InvoicingConfig | null; error: string | null }> {
  const { data, error } = await untyped.from('app_config').select('value').eq('key', 'invoicing').maybeSingle();
  if (error) return { cfg: null, error: error.message };
  const v = (data as { value?: Record<string, unknown> } | null)?.value;
  if (!v) return { cfg: null, error: INVOICING_MISSING_MSG };
  const iss = (v.issuer ?? {}) as Partial<InvoiceIssuer>;
  const issuer: InvoiceIssuer = { name: '', address: '', postal_code: '', city: '', country: 'France', siren: '', vat_number: '', rcs: '', capital: '', email: '', phone: '', iban: '', bic: '', ...Object.fromEntries(Object.entries(iss).map(([k, x]) => [k, typeof x === 'string' ? x : ''])) } as InvoiceIssuer;
  return { cfg: { prefix: typeof v.prefix === 'string' ? v.prefix : 'FAC', next_number: Number(v.next_number ?? 1), digits: Number(v.digits ?? 8), payment_days: Number(v.payment_days ?? 30), issuer }, error: null };
}
export async function saveInvoicingConfig(cfg: InvoicingConfig): Promise<string | null> {
  const { error } = await untyped.from('app_config').update({ value: { prefix: cfg.prefix, next_number: cfg.next_number, digits: cfg.digits, payment_days: cfg.payment_days, issuer: cfg.issuer }, updated_at: new Date().toISOString() }).eq('key', 'invoicing');
  return error ? error.message : null;
}

export async function listSalesInvoices(): Promise<{ rows: SalesInvoiceRow[]; error: string | null }> {
  const { data, error } = await untyped.from('sales_invoices').select('*').order('created_at', { ascending: false }).limit(500);
  if (error) return { rows: [], error: missing(error.message) ? INVOICING_MISSING_MSG : error.message };
  return { rows: ((data ?? []) as Record<string, unknown>[]).map(fix), error: null };
}

/** Les dossiers de vente facturables : clôturés ou en cours avec un prix de vente, les plus récents d'abord. */
export interface DealPick { id: string; reference: string | null; transaction_date: string | null; sale_price: number | null; fees: number | null; vat_recoverable: boolean | null; client: string; vehicle: string; client_contact_id: string | null; vehicle_id: string | null; invoiced: string | null }
export async function listDealsForInvoicing(): Promise<DealPick[]> {
  const { data } = await untyped.from('transactions_admin').select('id, reference, transaction_date, sale_price, fees, vat_recoverable, client_contact_id, buyer_contact_id, vehicle_id, contacts:client_contact_id(company_name, first_name, last_name), vehicle:vehicle_id(brand, model, plate_number)')
    .not('sale_price', 'is', null).order('transaction_date', { ascending: false }).limit(300);
  const { data: inv } = await untyped.from('sales_invoices').select('transaction_id, number, status').not('transaction_id', 'is', null).neq('status', 'annulee');
  const byTx = new Map<string, string>();
  for (const r of (inv ?? []) as Array<{ transaction_id: string; number: string | null; status: string }>) byTx.set(r.transaction_id, r.number ?? 'brouillon');
  return ((data ?? []) as Array<Record<string, unknown>>).map((t) => {
    const c = t.contacts as { company_name?: string; first_name?: string; last_name?: string } | null;
    const v = t.vehicle as { brand?: string; model?: string; plate_number?: string } | null;
    return {
      id: t.id as string, reference: (t.reference as string) ?? null, transaction_date: (t.transaction_date as string) ?? null, sale_price: t.sale_price as number | null, fees: t.fees as number | null, vat_recoverable: (t.vat_recoverable as boolean) ?? null,
      client: c ? (c.company_name || `${c.first_name ?? ''} ${c.last_name ?? ''}`.trim()) : '', vehicle: v ? [v.brand, v.model, v.plate_number].filter(Boolean).join(' ') : '',
      client_contact_id: ((t.client_contact_id ?? t.buyer_contact_id) as string) ?? null, vehicle_id: (t.vehicle_id as string) ?? null, invoiced: byTx.get(t.id as string) ?? null,
    };
  });
}

/** Un brouillon depuis un dossier : client et véhicule copiés des fiches, lignes depuis le prix, régime suggéré. */
export async function createDraftFromDeal(dealId: string, cfg: InvoicingConfig, userId: string | null): Promise<{ row: SalesInvoiceRow | null; error: string | null }> {
  const { data: t, error: e1 } = await untyped.from('transactions_admin').select('id, sale_price, fees, vat_recoverable, client_contact_id, buyer_contact_id, vehicle_id').eq('id', dealId).maybeSingle();
  if (e1 || !t) return { row: null, error: e1?.message ?? 'dossier introuvable' };
  const tx = t as { id: string; sale_price: number | null; fees: number | null; vat_recoverable: boolean | null; client_contact_id: string | null; buyer_contact_id: string | null; vehicle_id: string | null };
  const contactId = tx.client_contact_id ?? tx.buyer_contact_id;
  const [{ data: c }, { data: v }] = await Promise.all([
    contactId ? untyped.from('contacts').select('company_name, first_name, last_name, address_line1, address_line2, postal_code, city, country, vat_number, siren, email').eq('id', contactId).maybeSingle() : Promise.resolve({ data: null }),
    tx.vehicle_id ? untyped.from('vehicles_admin').select('brand, model, vin, plate_number, first_registration_date, mileage').eq('id', tx.vehicle_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const cc = (c ?? {}) as Record<string, string | null>;
  const vv = (v ?? {}) as Record<string, string | number | null>;
  const client: InvoiceClient = { name: cc.company_name || `${cc.first_name ?? ''} ${cc.last_name ?? ''}`.trim(), address: [cc.address_line1, cc.address_line2].filter(Boolean).join(', '), postal_code: cc.postal_code ?? '', city: cc.city ?? '', country: cc.country ?? '', vat_number: cc.vat_number ? normVat(cc.vat_number) : null, siren: cc.siren ?? null, email: cc.email ?? null };
  const vehicle: InvoiceVehicle = { brand: (vv.brand as string) ?? '', model: (vv.model as string) ?? '', vin: (vv.vin as string) ?? null, plate: (vv.plate_number as string) ?? null, first_registration: (vv.first_registration_date as string) ?? null, mileage: vv.mileage != null ? Number(vv.mileage) : null };
  const regime = suggestRegime(client, tx.vat_recoverable === true);
  const lines = linesFromDeal({ sale_price: tx.sale_price, fees: tx.fees, vehicle });
  const issue = new Date().toISOString().slice(0, 10);
  const totals = invoiceTotals(lines, regime, 20);
  const { data, error } = await untyped.from('sales_invoices').insert({
    created_by: userId, transaction_id: tx.id, client_contact_id: contactId, vehicle_id: tx.vehicle_id, issue_date: issue, due_date: dueDateFrom(issue, cfg.payment_days),
    regime, vat_rate: 20, lines, total_ht: totals.ht, total_vat: totals.vat, total_ttc: totals.ttc, client, vehicle, status: 'brouillon',
  }).select('*').single();
  if (error) return { row: null, error: missing(error.message) ? INVOICING_MISSING_MSG : error.message };
  return { row: fix(data as Record<string, unknown>), error: null };
}

export type InvoicePatch = Partial<Pick<SalesInvoiceRow, 'issue_date' | 'due_date' | 'regime' | 'vat_rate' | 'lines' | 'client' | 'vehicle' | 'notes' | 'status' | 'paid_at' | 'bank_line_id' | 'vies' | 'sent_at'>>;
export async function updateSalesInvoice(id: string, patch: InvoicePatch): Promise<{ row: SalesInvoiceRow | null; error: string | null }> {
  const p: Record<string, unknown> = { ...patch, updated_at: new Date().toISOString() };
  if (patch.lines || patch.regime || patch.vat_rate != null) {
    const { data: cur } = await untyped.from('sales_invoices').select('lines, regime, vat_rate').eq('id', id).maybeSingle();
    const c = (cur ?? {}) as { lines?: InvoiceLine[]; regime?: InvoiceRegime; vat_rate?: number };
    const t: InvoiceTotals = invoiceTotals(patch.lines ?? c.lines ?? [], patch.regime ?? c.regime ?? 'marge', Number(patch.vat_rate ?? c.vat_rate ?? 20));
    p.total_ht = t.ht; p.total_vat = t.vat; p.total_ttc = t.ttc;
  }
  const { data, error } = await untyped.from('sales_invoices').update(p).eq('id', id).select('*').single();
  if (error) return { row: null, error: error.message };
  return { row: fix(data as Record<string, unknown>), error: null };
}
export async function deleteDraftInvoice(id: string): Promise<string | null> {
  const { error } = await untyped.from('sales_invoices').delete().eq('id', id).eq('status', 'brouillon');
  return error ? error.message : null;
}

/** ÉMISSION : le numéro (une écriture en base, jamais deux fois le même), le PDF, la photo figée. Irréversible : une facture émise s'annule, ne s'efface pas. */
export async function issueInvoice(inv: SalesInvoiceRow, cfg: InvoicingConfig): Promise<{ row: SalesInvoiceRow | null; error: string | null }> {
  if (inv.status !== 'brouillon') return { row: null, error: 'Déjà émise.' };
  const { data: num, error: e1 } = await untyped.rpc('next_invoice_number');
  if (e1 || typeof num !== 'string') return { row: null, error: e1 ? (missing(e1.message) ? INVOICING_MISSING_MSG : e1.message) : 'numéro non attribué' };
  const totals = invoiceTotals(inv.lines, inv.regime, inv.vat_rate);
  const issue = inv.issue_date ?? new Date().toISOString().slice(0, 10);
  const due = inv.due_date ?? dueDateFrom(issue, cfg.payment_days);
  let pdfPath: string | null = null;
  try {
    const blob = await buildInvoicePdf({ number: num, issue_date: issue, due_date: due, regime: inv.regime, vat_rate: inv.vat_rate, issuer: cfg.issuer, client: inv.client, vehicle: inv.vehicle, lines: inv.lines, totals, notes: inv.notes, vies: inv.vies });
    pdfPath = `factures/${num}.pdf`;
    const up = await supabase.storage.from(ADMIN_BUCKET).upload(pdfPath, blob, { contentType: 'application/pdf', upsert: true });
    if (up.error) return { row: null, error: `Le numéro ${num} est pris, mais le PDF n'a pas pu être déposé : ${up.error.message}. Réessaie « Régénérer le PDF ».` };
  } catch (e) { return { row: null, error: `PDF : ${e instanceof Error ? e.message : String(e)}` }; }
  return updateSalesInvoice(inv.id, { ...({ number: num, pdf_path: pdfPath } as unknown as InvoicePatch), status: 'emise', issue_date: issue, due_date: due });
}
/** Annuler une facture émise = émettre un AVOIR (numéro suivant de la même séquence, même client, mêmes lignes, même
 *  régime, PDF « AVOIR » déposé) et marquer la facture annulée avec la trace de son avoir. La facture annulée reste. */
export async function cancelByCreditNote(inv: SalesInvoiceRow, cfg: InvoicingConfig, userId: string | null): Promise<{ avoir: SalesInvoiceRow | null; error: string | null }> {
  if (inv.status !== 'emise' && inv.status !== 'payee') return { avoir: null, error: 'Seule une facture émise s\'annule par un avoir.' };
  if (inv.kind === 'avoir') return { avoir: null, error: 'Un avoir ne s\'annule pas par un avoir.' };
  if (!inv.number || !inv.issue_date) return { avoir: null, error: 'Facture sans numéro.' };
  const { data: num, error: e1 } = await untyped.rpc('next_invoice_number');
  if (e1 || typeof num !== 'string') return { avoir: null, error: e1 ? (missing(e1.message) ? INVOICING_MISSING_MSG : e1.message) : 'numéro non attribué' };
  const totals = invoiceTotals(inv.lines, inv.regime, inv.vat_rate);
  const issue = new Date().toISOString().slice(0, 10);
  const credits = { number: inv.number, issue_date: inv.issue_date };
  const notes: string | null = null; // l'en-tête et le règlement du PDF disent déjà quelle facture l'avoir annule
  let pdfPath: string | null = null;
  try {
    const blob = await buildInvoicePdf({ number: num, issue_date: issue, due_date: null, regime: inv.regime, vat_rate: inv.vat_rate, issuer: cfg.issuer, client: inv.client, vehicle: inv.vehicle, lines: inv.lines, totals, notes, vies: inv.vies, credits });
    pdfPath = `factures/${num}.pdf`;
    const up = await supabase.storage.from(ADMIN_BUCKET).upload(pdfPath, blob, { contentType: 'application/pdf', upsert: true });
    if (up.error) return { avoir: null, error: `Le numéro ${num} est pris, mais le PDF de l'avoir n'a pas pu être déposé : ${up.error.message}.` };
  } catch (e) { return { avoir: null, error: `PDF : ${e instanceof Error ? e.message : String(e)}` }; }
  const { data, error } = await untyped.from('sales_invoices').insert({
    kind: 'avoir', credits_invoice_id: inv.id, number: num, status: 'emise', transaction_id: inv.transaction_id, client_contact_id: inv.client_contact_id, vehicle_id: inv.vehicle_id,
    issue_date: issue, due_date: null, regime: inv.regime, vat_rate: inv.vat_rate, lines: inv.lines, total_ht: totals.ht, total_vat: totals.vat, total_ttc: totals.ttc,
    client: inv.client, vehicle: inv.vehicle, vies: inv.vies, notes, pdf_path: pdfPath, created_by: userId,
  }).select('*').single();
  if (error) return { avoir: null, error: /credits_invoice_id|kind/.test(error.message) ? 'Avoirs : colle le SQL du 05/12 (avoirs) dans l\'éditeur Supabase.' : error.message };
  const avoir = fix(data as Record<string, unknown>);
  await untyped.from('sales_invoices').update({ status: 'annulee', credit_note_id: avoir.id }).eq('id', inv.id);
  return { avoir, error: null };
}
/** La facture annulée par un avoir (numéro, date) — pour le PDF et la facture électronique de l'avoir. */
export async function creditedInvoice(avoir: SalesInvoiceRow): Promise<{ number: string; issue_date: string } | null> {
  if (!avoir.credits_invoice_id) return null;
  const { data } = await untyped.from('sales_invoices').select('number, issue_date').eq('id', avoir.credits_invoice_id).maybeSingle();
  const d = data as { number: string | null; issue_date: string | null } | null;
  return d?.number && d.issue_date ? { number: d.number, issue_date: d.issue_date } : null;
}

/** Le PDF d'une facture émise, refait à l'identique (même numéro, mêmes données figées). */
export async function regenerateInvoicePdf(inv: SalesInvoiceRow, cfg: InvoicingConfig): Promise<string | null> {
  if (!inv.number) return 'Pas de numéro.';
  const totals = invoiceTotals(inv.lines, inv.regime, inv.vat_rate);
  const credits = inv.kind === 'avoir' ? await creditedInvoice(inv) : null;
  const blob = await buildInvoicePdf({ number: inv.number, issue_date: inv.issue_date ?? '', due_date: inv.due_date, regime: inv.regime, vat_rate: inv.vat_rate, issuer: cfg.issuer, client: inv.client, vehicle: inv.vehicle, lines: inv.lines, totals, notes: inv.notes, vies: inv.vies, credits });
  const path = `factures/${inv.number}.pdf`;
  const up = await supabase.storage.from(ADMIN_BUCKET).upload(path, blob, { contentType: 'application/pdf', upsert: true });
  if (up.error) return up.error.message;
  await untyped.from('sales_invoices').update({ pdf_path: path }).eq('id', inv.id);
  return null;
}
export async function invoicePdfUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from(ADMIN_BUCKET).createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}
/** Aperçu d'un brouillon : le PDF tel qu'il sera, numéro « BROUILLON ». */
export async function previewInvoicePdf(inv: SalesInvoiceRow, cfg: InvoicingConfig): Promise<Blob> {
  const totals = invoiceTotals(inv.lines, inv.regime, inv.vat_rate);
  const issue = inv.issue_date ?? new Date().toISOString().slice(0, 10);
  return buildInvoicePdf({ number: inv.number ?? 'BROUILLON', issue_date: issue, due_date: inv.due_date ?? dueDateFrom(issue, cfg.payment_days), regime: inv.regime, vat_rate: inv.vat_rate, issuer: cfg.issuer, client: inv.client, vehicle: inv.vehicle, lines: inv.lines, totals, notes: inv.notes, vies: inv.vies });
}

/** Envoi au client : la file des e-mails du dossier, PDF joint, depuis le compte connecté. */
export async function sendInvoiceToClient(inv: SalesInvoiceRow, to: string, body: string, me: { userId: string; email: string; displayName: string | null }): Promise<string | null> {
  if (!inv.number || !inv.pdf_path) return 'Émets la facture d\'abord.';
  const { error } = await untyped.from('dossier_emails').insert({
    transaction_id: inv.transaction_id, contact_id: null, batch_id: null, kind: 'facture_vente', to_email: to.trim(), subject: `MC Export – ${inv.kind === 'avoir' ? 'avoir' : 'facture'} ${inv.number}`,
    body, attachments: [{ path: inv.pdf_path, name: `${inv.kind === 'avoir' ? 'Avoir' : 'Facture'} ${inv.number}.pdf` }], sender_email: me.email, sender_name: me.displayName, sent_by: me.userId,
  });
  if (error) return /dossier_emails_rattachement/.test(error.message) ? 'La facture n\'est pas rattachée à un dossier : envoi impossible depuis ADA (télécharge le PDF).' : error.message;
  await untyped.from('sales_invoices').update({ sent_at: new Date().toISOString() }).eq('id', inv.id);
  return null;
}

/** Facturation électronique : demande la transmission par Super PDP (le worker convertit en Factur-X, valide, dépose dans
 *  les 30 s). Une erreur précédente est effacée : « Réessayer » = la même demande. */
export async function requestEinvoice(inv: SalesInvoiceRow): Promise<{ row: SalesInvoiceRow | null; error: string | null }> {
  if (inv.status !== 'emise' && inv.status !== 'payee') return { row: null, error: 'Seule une facture émise se transmet.' };
  if (inv.einvoice_id) return { row: null, error: 'Déjà transmise.' };
  const { data, error } = await untyped.from('sales_invoices').update({ einvoice_requested_at: new Date().toISOString(), einvoice_error: null }).eq('id', inv.id).select('*').single();
  if (error) return { row: null, error: /einvoice_requested_at/.test(error.message) ? 'Facturation électronique : colle le SQL du 05/12 (facturation_electronique) dans l\'éditeur Supabase.' : error.message };
  return { row: fix(data as Record<string, unknown>), error: null };
}
export async function readSalesInvoice(id: string): Promise<SalesInvoiceRow | null> {
  const { data } = await untyped.from('sales_invoices').select('*').eq('id', id).maybeSingle();
  return data ? fix(data as Record<string, unknown>) : null;
}

/** Boîte de dépôt Inqom des ventes (app_config 'inqom_ventes'), distincte de celle des achats. */
export interface InqomSalesConfig { email: string; auto: boolean }
export async function loadInqomSalesConfig(): Promise<InqomSalesConfig> {
  const { data } = await untyped.from('app_config').select('value').eq('key', 'inqom_ventes').maybeSingle();
  const v = ((data as { value?: Record<string, unknown> } | null)?.value ?? {}) as Partial<InqomSalesConfig>;
  return { email: typeof v.email === 'string' ? v.email : '', auto: v.auto !== false };
}
export async function saveInqomSalesConfig(cfg: InqomSalesConfig): Promise<string | null> {
  const { error } = await untyped.from('app_config').upsert({ key: 'inqom_ventes', value: { email: cfg.email.trim(), auto: cfg.auto }, updated_at: new Date().toISOString() });
  return error ? error.message : null;
}
/** Dépôt d'une facture ou d'un avoir chez Inqom : e-mail avec le PDF depuis la boîte de la personne connectée. */
export async function sendInvoiceToInqom(inv: SalesInvoiceRow, to: string, me: { userId: string; email: string; displayName: string | null }): Promise<string | null> {
  if (!inv.number || !inv.pdf_path || !inv.issue_date) return 'Émets la facture d\'abord.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) return 'Boîte Inqom des ventes à renseigner dans les réglages.';
  const credits = inv.kind === 'avoir' ? await creditedInvoice(inv) : null;
  const { subject, body } = inqomSalesMailBody({ kind: inv.kind, number: inv.number, issue_date: inv.issue_date, client: inv.client, regime: inv.regime, totals: invoiceTotals(inv.lines, inv.regime, inv.vat_rate), vehicle: inv.vehicle, credits });
  const { data, error } = await untyped.from('dossier_emails').insert({
    transaction_id: null, contact_id: null, batch_id: null, kind: 'facture_vente_inqom', to_email: to.trim(), subject, body,
    attachments: [{ path: inv.pdf_path, name: `${inv.kind === 'avoir' ? 'Avoir' : 'Facture'} ${inv.number}.pdf` }], sender_email: me.email, sender_name: me.displayName, sent_by: me.userId,
  }).select('id').single();
  if (error) return /dossier_emails_rattachement|facture_vente_inqom/.test(error.message) ? 'Inqom ventes : colle le SQL du 05/12 (ventes_inqom) dans l\'éditeur Supabase.' : error.message;
  const { error: e2 } = await untyped.from('sales_invoices').update({ inqom_email_id: (data as { id: string }).id, inqom_sent_at: new Date().toISOString() }).eq('id', inv.id);
  return e2 ? e2.message : null;
}

/** VIES : dépose (ou redemande) la vérification ; le worker répond en quelques secondes. */
export async function requestVatCheck(vat: string): Promise<string | null> {
  const n = normVat(vat);
  if (!n) return 'Numéro vide.';
  const { error } = await untyped.from('vat_checks').upsert({ vat_number: n, requested_at: new Date().toISOString(), checked_at: null, valid: null, name: null, address: null, error: null });
  return error ? (missing(error.message) ? INVOICING_MISSING_MSG : error.message) : null;
}
export async function readVatCheck(vat: string): Promise<{ checked_at: string | null; valid: boolean | null; name: string | null; address: string | null; error: string | null } | null> {
  const { data } = await untyped.from('vat_checks').select('checked_at, valid, name, address, error').eq('vat_number', normVat(vat)).maybeSingle();
  return (data as { checked_at: string | null; valid: boolean | null; name: string | null; address: string | null; error: string | null } | null) ?? null;
}
