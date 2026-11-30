/**
 * FACTURES D'ACHAT — CÔTÉ NAVIGATEUR (30/11, marche 1 de la facturation). Dépôt d'une pièce (PDF ou photo) dans
 * admin-documents sous achats/<id>/…, ligne purchase_invoices « a_lire » que le worker lit (voir
 * worker/purchaseInvoices.ts) ; relecture, validation, corrections à la main, rapprochement avec les lignes bancaires,
 * transmission à Inqom par la file d'e-mails. Admin seulement (RLS).
 */
import { supabase } from '../lib/supabase';
import { ADMIN_BUCKET } from './storageAccess';
import { inqomMailBody, matchInvoiceBankLine, type PurchaseStatus, type VatRegime, type BankLineRef } from '../lib/purchaseInvoices';

export interface PurchaseInvoiceRow {
  id: string; created_at: string; updated_at: string; created_by: string | null;
  file_path: string; file_name: string | null; content_type: string | null; size_bytes: number | null;
  status: PurchaseStatus; read_error: string | null; read_at: string | null;
  supplier_name: string | null; supplier_vat: string | null; supplier_country: string | null;
  invoice_number: string | null; invoice_date: string | null; due_date: string | null; currency: string;
  amount_ht: number | null; amount_vat: number | null; amount_ttc: number | null; vat_rate: number | null;
  vat_regime: VatRegime | null; category: string | null; vin: string | null; plate: string | null; vehicle_label: string | null;
  transaction_id: string | null; match_how: string | null; bank_line_id: string | null; paid_on: string | null;
  extracted: Record<string, unknown> | null; ai_cost_usd: number | null; notes: string | null;
  inqom_email_id: string | null; inqom_sent_at: string | null;
}
export type PurchasePatch = Partial<Pick<PurchaseInvoiceRow, 'supplier_name' | 'supplier_vat' | 'supplier_country' | 'invoice_number' | 'invoice_date' | 'due_date' | 'currency' | 'amount_ht' | 'amount_vat' | 'amount_ttc' | 'vat_rate' | 'vat_regime' | 'category' | 'vin' | 'plate' | 'vehicle_label' | 'transaction_id' | 'match_how' | 'bank_line_id' | 'paid_on' | 'notes' | 'status'>>;

const untyped = supabase as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
const missing = (m: string) => /does not exist|relation|schema cache/i.test(m);
export const PURCHASES_MISSING_MSG = 'SQL du 30/11 (factures_achat) à coller.';
const numOrNull = (v: unknown) => (v == null || v === '' ? null : Number(v));
const fix = (r: Record<string, unknown>): PurchaseInvoiceRow => ({ ...r, amount_ht: numOrNull(r.amount_ht), amount_vat: numOrNull(r.amount_vat), amount_ttc: numOrNull(r.amount_ttc), vat_rate: numOrNull(r.vat_rate), ai_cost_usd: numOrNull(r.ai_cost_usd), currency: (r.currency as string) || 'EUR' } as PurchaseInvoiceRow);

export async function listPurchaseInvoices(): Promise<{ rows: PurchaseInvoiceRow[]; error: string | null }> {
  const out: PurchaseInvoiceRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await untyped.from('purchase_invoices').select('*').order('invoice_date', { ascending: false, nullsFirst: true }).order('created_at', { ascending: false }).range(from, from + 999);
    if (error) return { rows: out, error: missing(error.message) ? PURCHASES_MISSING_MSG : error.message };
    const batch = (data ?? []) as Array<Record<string, unknown>>;
    out.push(...batch.map(fix));
    if (batch.length < 1000) break;
  }
  return { rows: out, error: null };
}

const safeName = (n: string) => n.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 120) || 'facture';
const uuid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
const ACCEPTED = /\.(pdf|jpe?g|png|webp|gif|heic)$/i;

/** Dépose une pièce et la met en file de lecture. HEIC (photo iPhone) refusé : l'IA ne le lit pas, exporter en JPEG. */
export async function uploadPurchaseInvoice(file: File, userId: string | null): Promise<{ row: PurchaseInvoiceRow | null; error: string | null }> {
  if (!ACCEPTED.test(file.name)) return { row: null, error: `${file.name} : seuls les PDF et les photos (JPEG, PNG, WebP) sont lus.` };
  if (/\.heic$/i.test(file.name)) return { row: null, error: `${file.name} : photo HEIC (iPhone) — enregistre-la en JPEG avant de la déposer.` };
  if (file.size > 30 * 1024 * 1024) return { row: null, error: `${file.name} : plus de 30 Mo.` };
  const id = uuid();
  const path = `achats/${id}/${safeName(file.name)}`;
  const ct = file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : 'image/jpeg');
  const up = await supabase.storage.from(ADMIN_BUCKET).upload(path, file, { contentType: ct, upsert: false });
  if (up.error) return { row: null, error: /policy|security|row-level|403/i.test(up.error.message) ? `${file.name} : dépôt refusé par la base — ${PURCHASES_MISSING_MSG}` : `${file.name} : ${up.error.message}` };
  const { data, error } = await untyped.from('purchase_invoices').insert({ id, created_by: userId, file_path: path, file_name: file.name, content_type: ct, size_bytes: file.size, status: 'a_lire' }).select('*').single();
  if (error) { await supabase.storage.from(ADMIN_BUCKET).remove([path]); return { row: null, error: missing(error.message) ? PURCHASES_MISSING_MSG : `${file.name} : ${error.message}` }; }
  return { row: fix(data as Record<string, unknown>), error: null };
}

export async function updatePurchaseInvoice(id: string, patch: PurchasePatch): Promise<string | null> {
  const { error } = await untyped.from('purchase_invoices').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id);
  return error ? error.message : null;
}
/** Remet la pièce en file de lecture (après une erreur, ou pour relire une pièce corrigée à la main). */
export async function rereadPurchaseInvoice(id: string): Promise<string | null> {
  const { error } = await untyped.from('purchase_invoices').update({ status: 'a_lire', read_error: null, read_at: null, updated_at: new Date().toISOString() }).eq('id', id);
  return error ? error.message : null;
}
export async function deletePurchaseInvoice(row: PurchaseInvoiceRow): Promise<string | null> {
  const { error } = await untyped.from('purchase_invoices').delete().eq('id', row.id);
  if (error) return error.message;
  await supabase.storage.from(ADMIN_BUCKET).remove([row.file_path]).catch(() => null);
  return null;
}
/** URL signée (5 minutes) pour ouvrir la pièce. */
export async function purchaseInvoiceUrl(row: Pick<PurchaseInvoiceRow, 'file_path' | 'file_name'>): Promise<string | null> {
  const { data, error } = await supabase.storage.from(ADMIN_BUCKET).createSignedUrl(row.file_path, 300);
  return error ? null : data?.signedUrl ?? null;
}

/** Rapprochement avec les lignes bancaires sortantes (même montant TTC à ± 60 jours) : écrit paid_on et bank_line_id
 *  sur les factures lues ou validées qui n'en ont pas ; une ligne ne paie qu'une facture. Rend le nombre rapproché. */
export async function reconcilePurchases(rows: PurchaseInvoiceRow[], lines: BankLineRef[]): Promise<{ changed: number; error: string | null }> {
  const taken = new Set(rows.map((r) => r.bank_line_id).filter((x): x is string => !!x));
  let changed = 0;
  for (const r of rows) {
    if (r.bank_line_id || r.paid_on || (r.status !== 'lue' && r.status !== 'validee')) continue;
    const l = matchInvoiceBankLine(r, lines, taken);
    if (!l) continue;
    taken.add(l.id);
    const err = await updatePurchaseInvoice(r.id, { bank_line_id: l.id, paid_on: l.booked_on });
    if (err) return { changed, error: err };
    r.bank_line_id = l.id; r.paid_on = l.booked_on; changed++;
  }
  return { changed, error: null };
}

/** Réglage Inqom (app_config 'inqom_dropbox'). */
export interface InqomConfig { email: string; auto: boolean }
export async function loadInqomConfig(): Promise<InqomConfig> {
  const { data } = await untyped.from('app_config').select('value').eq('key', 'inqom_dropbox').maybeSingle();
  const v = ((data as { value?: Record<string, unknown> } | null)?.value ?? {}) as Partial<InqomConfig>;
  return { email: typeof v.email === 'string' ? v.email : '', auto: v.auto === true };
}
export async function saveInqomConfig(cfg: InqomConfig): Promise<string | null> {
  const { error } = await untyped.from('app_config').upsert({ key: 'inqom_dropbox', value: { email: cfg.email.trim(), auto: cfg.auto }, updated_at: new Date().toISOString() });
  return error ? error.message : null;
}

/** Transmission à Inqom à la demande : e-mail avec la pièce, de la boîte de la personne connectée. */
export async function sendPurchaseToInqom(row: PurchaseInvoiceRow, to: string, sender: { userId: string; email: string; displayName: string | null }): Promise<string | null> {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) return 'Adresse de dépôt Inqom absente ou invalide (réglage en haut de l\'onglet).';
  const { subject, body } = inqomMailBody(row);
  const { data, error } = await untyped.from('dossier_emails').insert({
    transaction_id: null, contact_id: null, batch_id: null, kind: 'facture_achat', to_email: to.trim(), subject, body,
    attachments: [{ path: row.file_path, name: row.file_name ?? 'facture.pdf' }], sender_email: sender.email, sender_name: sender.displayName, sent_by: sender.userId,
  }).select('id').single();
  if (error) return /policy|security|violates|403/i.test(error.message) ? `Envoi refusé par la base : ${PURCHASES_MISSING_MSG}` : error.message;
  const { error: e } = await untyped.from('purchase_invoices').update({ inqom_email_id: (data as { id: string }).id, inqom_sent_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', row.id);
  return e ? e.message : null;
}
