/**
 * FACTURES D'ACHAT — LECTURE PAR L'IA ET TRANSMISSION (30/11, Channing : « on passe à la facturation » ;
 * marche 1 : « tu photographies ou déposes la facture dans ADA, ADA lit fournisseur, date, montants, TVA et VIN,
 * la rattache au dossier de vente, alimente la Trésorerie en temps réel, et la transmet à Inqom »).
 *
 * Chaque 20 s : les lignes purchase_invoices « a_lire ». La pièce (PDF ou photo, bucket admin-documents, achats/…)
 * est envoyée telle quelle à Claude (Haiku, quelques millièmes de dollar la page) avec le schéma JSON de
 * src/lib/purchaseInvoices.ts ; la réponse est mise au propre, le dossier de vente retrouvé par le VIN ou la plaque,
 * et la ligne passe « lue » (à vérifier dans l'onglet Achats). Lecture impossible (clé absente, plafond, pièce
 * illisible) → « erreur » avec la raison en clair ; « Relire » dans l'onglet la remet en file.
 *
 * Transmission à Inqom : si app_config 'inqom_dropbox' porte une adresse et auto = true, un e-mail avec la pièce part
 * de la boîte de la personne qui a déposé la facture (file dossier_emails, kind 'facture_achat', mêmes garde-fous que
 * les autres envois : expéditeur = compte connecté). Sinon le bouton « Transmettre à Inqom » le fait à la demande.
 */
import { sharedSupabase as supabase } from '../src/lib/supabaseShared';
import { callClaude, AiUnavailable, BudgetReached } from './agents/claude';
import { HAIKU } from '../src/lib/agents/aiCost';
import { PURCHASE_INVOICE_SCHEMA, PURCHASE_INVOICE_SYSTEM, PURCHASE_INVOICE_USER, normalizeExtracted, matchInvoiceDeal, inqomMailBody, type ExtractedInvoice, type DealRef } from '../src/lib/purchaseInvoices';

const POLL_MS = 20_000;
const BUCKET = 'admin-documents';
/** Plafond du jour pour la lecture des factures (compté avec les appels de l'agente Ada). */
const BUDGET_USD = 5;
const MAX_BYTES = 30 * 1024 * 1024;
let running = false;
let warned = false;

export function startPurchaseInvoices(): void {
  setInterval(() => void tick(), POLL_MS);
  setTimeout(() => void tick(), 30_000);
  console.log('[ACHATS] lecture des factures d\'achat active (poll 20 s)');
}

type Row = { id: string; file_path: string; file_name: string | null; content_type: string | null; created_by: string | null };

/** Le bloc à joindre au message selon le type de pièce (PDF natif, ou image JPEG / PNG / WebP / GIF). */
export function attachmentBlock(buf: Buffer, contentType: string | null, fileName: string | null): { type: 'document'; source: { type: 'base64'; media_type: 'application/pdf'; data: string } } | { type: 'image'; source: { type: 'base64'; media_type: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'; data: string } } {
  const head = buf.subarray(0, 8);
  const isPdf = head.subarray(0, 5).toString('latin1') === '%PDF-' || /pdf/i.test(contentType ?? '') || /\.pdf$/i.test(fileName ?? '');
  if (isPdf) return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: buf.toString('base64') } };
  const png = head[0] === 0x89 && head[1] === 0x50; const gif = head.subarray(0, 3).toString('latin1') === 'GIF';
  const webp = buf.subarray(8, 12).toString('latin1') === 'WEBP';
  const media = png ? 'image/png' : gif ? 'image/gif' : webp ? 'image/webp' : 'image/jpeg';
  return { type: 'image', source: { type: 'base64', media_type: media, data: buf.toString('base64') } };
}

async function deals(): Promise<DealRef[]> {
  const out: DealRef[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('transactions_admin').select('id, reference, notes, vehicle:vehicles_admin!transactions_admin_vehicle_id_fkey(plate_number, vin)').range(from, from + 999);
    if (error) { console.warn(`[ACHATS] dossiers illisibles : ${error.message}`); break; }
    const batch = (data ?? []) as Array<{ id: string; reference: string | null; notes: string | null; vehicle: { plate_number?: string | null; vin?: string | null } | null }>;
    for (const r of batch) out.push({ id: r.id, reference: r.reference, notes: r.notes, plate: r.vehicle?.plate_number ?? null, vin: r.vehicle?.vin ?? null });
    if (batch.length < 1000) break;
  }
  return out;
}

async function tick(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const { data, error } = await supabase.from('purchase_invoices').select('id, file_path, file_name, content_type, created_by').eq('status', 'a_lire').order('created_at', { ascending: true }).limit(5);
    if (error) { if (!warned && !/does not exist|schema cache/i.test(error.message)) { warned = true; console.warn(`[ACHATS] file illisible : ${error.message}`); } return; }
    const rows = (data ?? []) as Row[];
    if (rows.length === 0) { await forwardPending(); return; }
    const ds = await deals();
    for (const r of rows) await readOne(r, ds);
    await forwardPending();
  } catch (e) {
    console.warn(`[ACHATS] passage en échec : ${e instanceof Error ? e.message : String(e)}`);
  } finally { running = false; }
}

async function readOne(r: Row, ds: DealRef[]): Promise<void> {
  // Réservation : seule la mise à jour a_lire → (lecture en cours : read_at posé) qui touche la ligne lit la pièce.
  const { data: claimed } = await supabase.from('purchase_invoices').update({ read_at: new Date().toISOString() }).eq('id', r.id).eq('status', 'a_lire').is('read_at', null).select('id');
  if (!claimed || (claimed as unknown[]).length === 0) return;
  const fail = async (msg: string) => {
    await supabase.from('purchase_invoices').update({ status: 'erreur', read_error: msg.slice(0, 800), updated_at: new Date().toISOString() }).eq('id', r.id);
    console.warn(`[ACHATS] ${r.file_name ?? r.id} : ${msg}`);
  };
  try {
    const dl = await supabase.storage.from(BUCKET).download(r.file_path);
    if (dl.error || !dl.data) { await fail(`pièce introuvable dans le storage (${dl.error?.message ?? 'vide'})`); return; }
    const buf = Buffer.from(await dl.data.arrayBuffer());
    if (buf.length < 100) { await fail('pièce vide'); return; }
    if (buf.length > MAX_BYTES) { await fail(`pièce trop lourde (${Math.round(buf.length / 1e6)} Mo, 30 Mo au plus)`); return; }
    const block = attachmentBlock(buf, r.content_type, r.file_name);
    const res = await callClaude<Partial<ExtractedInvoice>>({
      agent: 'ada', budgetUsd: BUDGET_USD, purpose: 'facture_achat', model: HAIKU, effort: 'low', maxTokens: 2000,
      system: PURCHASE_INVOICE_SYSTEM, user: PURCHASE_INVOICE_USER, schema: PURCHASE_INVOICE_SCHEMA, blocks: [block],
    });
    const x = normalizeExtracted(res.data);
    const m = matchInvoiceDeal(x, ds);
    const patch = {
      status: 'lue', read_error: null, updated_at: new Date().toISOString(), extracted: res.data, ai_cost_usd: Math.round(res.costUsd * 10_000) / 10_000,
      supplier_name: x.supplier_name, supplier_vat: x.supplier_vat, supplier_country: x.supplier_country, invoice_number: x.invoice_number,
      invoice_date: x.invoice_date, due_date: x.due_date, currency: x.currency, amount_ht: x.amount_ht, amount_vat: x.amount_vat, amount_ttc: x.amount_ttc,
      vat_rate: x.vat_rate, vat_regime: x.vat_regime, category: x.category, vin: x.vin, plate: x.plate, vehicle_label: x.vehicle_label,
      transaction_id: m?.id ?? null, match_how: m?.how ?? null,
      notes: [x.is_invoice ? null : 'Pièce lue comme autre chose qu\'une facture (devis, bon, relevé ?)', x.is_credit_note ? 'Avoir' : null, x.confidence !== 'haute' ? `Lecture ${x.confidence}` : null, x.remarks].filter(Boolean).join(' · ') || null,
    };
    const { error } = await supabase.from('purchase_invoices').update(patch).eq('id', r.id);
    if (error) { await fail(`enregistrement impossible : ${error.message}`); return; }
    console.warn(`[ACHATS] lue : ${x.supplier_name ?? '?'} ${x.invoice_number ?? ''} ${x.amount_ttc ?? '?'} ${x.currency}${m ? ` → dossier (${m.how})` : ''} (${res.costUsd.toFixed(4)} $)`);
    await maybeForwardToInqom(r.id, r.created_by);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (e instanceof AiUnavailable || e instanceof BudgetReached) await fail(`lecture IA impossible : ${msg}`);
    else await fail(`lecture en échec : ${msg}`);
  }
}

/** Transmission automatique des pièces lues qui ne sont pas encore parties (envoi raté au moment de la lecture : base
 *  refusant l'e-mail, worker redémarré) ; une pièce en échec n'est retentée qu'au bout de 10 minutes. */
const retryAt = new Map<string, number>();
async function forwardPending(): Promise<void> {
  const cfg = await inqomConfig();
  if (!cfg.email || !cfg.auto) return;
  const { data } = await supabase.from('purchase_invoices').select('id, created_by').in('status', ['lue', 'validee']).is('inqom_email_id', null)
    .gt('created_at', new Date(Date.now() - 7 * 86_400_000).toISOString()).order('created_at', { ascending: true }).limit(5);
  for (const r of (data ?? []) as Array<{ id: string; created_by: string | null }>) {
    if ((retryAt.get(r.id) ?? 0) > Date.now()) continue;
    retryAt.set(r.id, Date.now() + 10 * 60_000);
    await maybeForwardToInqom(r.id, r.created_by);
  }
}

/** Réglage de la transmission à Inqom (app_config 'inqom_dropbox'). */
async function inqomConfig(): Promise<{ email: string | null; auto: boolean }> {
  const { data } = await supabase.from('app_config').select('value').eq('key', 'inqom_dropbox').maybeSingle();
  const v = ((data as { value?: Record<string, unknown> } | null)?.value ?? {}) as { email?: string; auto?: boolean };
  const email = typeof v.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim()) ? v.email.trim() : null;
  return { email, auto: v.auto === true };
}

/** Transmission automatique après lecture, de la boîte de la personne qui a déposé la pièce. */
async function maybeForwardToInqom(id: string, createdBy: string | null): Promise<void> {
  try {
    const cfg = await inqomConfig();
    if (!cfg.email || !cfg.auto || !createdBy) return;
    const { data: u } = await supabase.auth.admin.getUserById(createdBy);
    const from = (u?.user?.email ?? '').trim().toLowerCase();
    if (!from) return;
    const { data: p } = await supabase.from('profiles').select('display_name').eq('id', createdBy).maybeSingle();
    const { data: inv } = await supabase.from('purchase_invoices').select('*').eq('id', id).maybeSingle();
    if (!inv) return;
    await queueInqomMail(inv as Parameters<typeof queueInqomMail>[0], cfg.email, from, (p as { display_name?: string } | null)?.display_name ?? null, createdBy);
  } catch (e) { console.warn(`[ACHATS] transmission Inqom non faite : ${e instanceof Error ? e.message : String(e)}`); }
}

/** L'e-mail vers Inqom, dans la file des envois, avec la pièce jointe ; la facture garde l'identifiant de l'e-mail. */
export async function queueInqomMail(inv: { id: string; file_path: string; file_name: string | null; supplier_name: string | null; invoice_number: string | null; invoice_date: string | null; amount_ttc: number | null; currency: string; vat_regime: ExtractedInvoice['vat_regime']; category: string | null; vehicle_label: string | null; vin: string | null }, to: string, from: string, fromName: string | null, userId: string): Promise<void> {
  const { subject, body } = inqomMailBody(inv);
  const { data, error } = await supabase.from('dossier_emails').insert({
    transaction_id: null, contact_id: null, batch_id: null, kind: 'facture_achat', to_email: to, subject, body,
    attachments: [{ path: inv.file_path, name: inv.file_name ?? 'facture.pdf' }], sender_email: from, sender_name: fromName, sent_by: userId,
  }).select('id').single();
  if (error) throw new Error(error.message);
  await supabase.from('purchase_invoices').update({ inqom_email_id: (data as { id: string }).id, inqom_sent_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', inv.id);
  console.warn(`[ACHATS] transmis à Inqom (${to}) : ${subject}`);
}
