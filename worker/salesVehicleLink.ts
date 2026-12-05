/**
 * RELIER LES DOSSIERS DE VENTE À LEUR VÉHICULE (05/12). Les règles sont dans src/lib/salesVehicleLink (pur, testé) ;
 * ici : les sources de VIN complets d'ADA, la simulation (rapport, aucune écriture), l'application (après validation
 * de Channing), et le rattachement d'un dossier tout juste créé par la synchro du tableur.
 *
 * Sources de VIN complets (les négociations n'en portent pas — titre, URL, notes seulement) :
 *  - vehicles_admin : fiches saisies (carte grise), avec date de 1re immatriculation ; des doublons existent (même VIN
 *    en 16 exemplaires) → regroupés par VIN, la fiche la plus complète est reliée ;
 *  - fyc_inspections : rapports d'inspection lus (VIN, marque, modèle, 1re immatriculation) ;
 *  - purchase_invoices : factures d'achat lues par l'IA (vin, plaque) ;
 *  - bank_lines : VIN extrait du libellé du virement, retenu SEULEMENT si la ligne est rattachée au dossier et que le
 *    VIN est bien formé (les libellés donnent aussi de faux VIN : « ACHATIGNISGE544TQ »).
 * Preuve forte : sales_invoices (factures émises dans ADA) dont le numéro est celui du tableur.
 *
 * Pilotage : app_config 'sales_vehicle_link' { simulate_requested_at, apply_requested_at } → le worker écrit
 * { report: {...}, simulated_at | applied_at }. Rien n'est écrit en simulation.
 */
import { sharedSupabase as supabase } from '../src/lib/supabaseShared';
import { pageAll } from '../src/lib/pageAll';
import { recordLearningCase, resolveLearningCase } from './learningBox';
import { decide, reconcile, summarize, sheetFacts, vinOk, vinKey, type Candidate, type SaleRow, type Decision, type KnownInvoice, invoiceKey } from '../src/lib/salesVehicleLink';

const db = supabase as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
const POLL_MS = 60_000;
let running = false;

interface VehicleRow { id: string; vin: string | null; plate_number: string | null; brand: string | null; model: string | null; commercial_name: string | null; first_registration_date: string | null; mileage: number | null; created_at: string | null }
export interface Ctx {
  sales: SaleRow[];
  candidates: Candidate[];
  vehicleTx: Map<string, string>;
  invoices: Map<string, KnownInvoice>;
  vehicles: Map<string, VehicleRow>;
  hasInvoiceCol: boolean; hasVehicleCols: boolean;
  loadedAt: number;
}
let cached: Ctx | null = null;

/** Tout ce qu'il faut pour décider, en une lecture (service role : toutes les lignes). */
export async function loadContext(force = false): Promise<Ctx> {
  if (cached && !force && Date.now() - cached.loadedAt < 10 * 60_000) return cached;
  const probe = await db.from('transactions_admin').select('invoice_number').limit(1);
  const hasInvoiceCol = !probe.error;
  const probe2 = await db.from('vehicles_admin').select('model_year, vin_source').limit(1);
  const hasVehicleCols = !probe2.error;
  const { data: salesRaw } = await pageAll((from, to) => db.from('transactions_admin').select('id, reference, vehicle_id, notes, sale_price, purchase_price, transaction_date').not('reference', 'is', null).order('id').range(from, to));
  const sales = ((salesRaw ?? []) as SaleRow[]);
  const vehicleTx = new Map<string, string>();
  for (const s of sales) if (s.vehicle_id) vehicleTx.set(s.vehicle_id, s.id);
  const { data: vehRaw } = await pageAll((from, to) => db.from('vehicles_admin').select('id, vin, plate_number, brand, model, commercial_name, first_registration_date, mileage, created_at').order('id').range(from, to));
  const vehicles = new Map<string, VehicleRow>();
  const candidates: Candidate[] = [];
  for (const v of (vehRaw ?? []) as VehicleRow[]) {
    vehicles.set(v.id, v);
    if (vinOk(v.vin)) candidates.push({ source: 'fiche', vin: vinKey(v.vin), vehicle_id: v.id, brand: v.brand, model: v.model, commercial_name: v.commercial_name, plate: v.plate_number, mileage: v.mileage, first_registration: v.first_registration_date, created_at: v.created_at, linked_tx: vehicleTx.get(v.id) ?? null });
  }
  const { data: fyc } = await pageAll((from, to) => db.from('fyc_inspections').select('id, vin, brand, model, version, first_registration, km, report_date, asking_price, created_at').not('vin', 'is', null).order('id').range(from, to));
  for (const f of (fyc ?? []) as Array<{ vin: string; brand: string | null; model: string | null; version: string | null; first_registration: string | null; km: number | null; report_date: string | null; asking_price: number | null; created_at: string | null }>) {
    if (vinOk(f.vin)) candidates.push({ source: 'fyc', vin: vinKey(f.vin), brand: f.brand, model: f.model, commercial_name: f.version, mileage: f.km, first_registration: f.first_registration, date: f.report_date ?? f.created_at?.slice(0, 10) ?? null, price: f.asking_price });
  }
  const { data: pinv } = await pageAll((from, to) => db.from('purchase_invoices').select('id, vin, plate, vehicle_label, invoice_number, invoice_date, amount_ttc, transaction_id').not('vin', 'is', null).order('id').range(from, to));
  for (const p of (pinv ?? []) as Array<{ vin: string; plate: string | null; vehicle_label: string | null; invoice_date: string | null; amount_ttc: number | null; transaction_id: string | null }>) {
    if (vinOk(p.vin)) candidates.push({ source: 'facture_achat', vin: vinKey(p.vin), model: p.vehicle_label, plate: p.plate, date: p.invoice_date, price: p.amount_ttc, linked_tx: p.transaction_id });
  }
  const { data: bank } = await pageAll((from, to) => db.from('bank_lines').select('id, vin, plate, booked_on, amount_out, transaction_id').not('vin', 'is', null).not('transaction_id', 'is', null).order('id').range(from, to));
  for (const b of (bank ?? []) as Array<{ vin: string; plate: string | null; booked_on: string | null; amount_out: number | null; transaction_id: string }>) {
    if (vinOk(b.vin)) candidates.push({ source: 'banque', vin: vinKey(b.vin), plate: b.plate, date: b.booked_on, price: b.amount_out, linked_tx: b.transaction_id });
  }
  const invoices = new Map<string, KnownInvoice>();
  const { data: sinv } = await db.from('sales_invoices').select('number, transaction_id, vehicle_id, vehicle').not('number', 'is', null).limit(1000);
  for (const i of (sinv ?? []) as Array<{ number: string; transaction_id: string | null; vehicle_id: string | null; vehicle: { vin?: string | null } | null }>) {
    const k = invoiceKey(i.number); if (k) invoices.set(k, { number: i.number, transaction_id: i.transaction_id, vehicle_id: i.vehicle_id, vin: i.vehicle?.vin ?? null });
  }
  cached = { sales, candidates, vehicleTx, invoices, vehicles, hasInvoiceCol, hasVehicleCols, loadedAt: Date.now() };
  return cached;
}

/** Liens existants dont la fiche ne finit pas par la fin de VIN du tableur : à vérifier à la main, jamais touchés. */
function inconsistentLinks(ctx: Ctx): Array<{ ref: string; label: string | null; vin_end: string | null; fiche_vin: string | null; fiche: string }> {
  const out: Array<{ ref: string; label: string | null; vin_end: string | null; fiche_vin: string | null; fiche: string }> = [];
  for (const s of ctx.sales) {
    if (!s.vehicle_id) continue;
    const v = ctx.vehicles.get(s.vehicle_id); const f = sheetFacts(s.notes);
    if (!v?.vin || !f.vinEnd) continue;
    if (!vinKey(v.vin).endsWith(f.vinEnd)) out.push({ ref: s.reference ?? '?', label: f.vehicule, vin_end: f.vinEnd, fiche_vin: v.vin, fiche: `${v.brand ?? ''} ${v.model ?? ''}`.trim() });
  }
  return out;
}

export interface Report {
  mode: 'simulation' | 'application'; at: string; dossiers: number; counts: ReturnType<typeof summarize>;
  factures_a_poser: number; colonnes: { invoice_number: boolean; vehicle_cols: boolean };
  relies: Array<{ ref: string; label: string | null; vin: string; source: string; preuve: string; fiche: 'existante' | 'a_creer'; marque: string | null; modele: string | null; premiere_immat: string | null; annee_modele: number | null }>;
  ambigus: Array<{ ref: string; label: string | null; vin_end: string | null; raison: string; candidats: Decision['candidates'] }>;
  introuvables: Array<{ ref: string; label: string | null; vin_end: string | null; facture: string | null; raison: string }>;
  liens_existants_a_verifier: ReturnType<typeof inconsistentLinks>;
  ecrit?: { vehicules_relies: number; fiches_creees: number; factures_posees: number; cas_signales: number; erreurs: string[] };
}

export function decideAll(ctx: Ctx): Decision[] {
  return reconcile(ctx.sales.map((s) => decide(s, ctx.candidates, ctx)));
}

function buildReport(ctx: Ctx, decisions: Decision[], mode: Report['mode']): Report {
  const relies = decisions.filter((d) => d.status === 'relie').map((d) => {
    const v = d.vehicle_id ? ctx.vehicles.get(d.vehicle_id) : null;
    return { ref: d.ref, label: d.label, vin: d.vin ?? v?.vin ?? '', source: d.source ?? 'fiche', preuve: d.proof ?? '', fiche: (d.create ? 'a_creer' : 'existante') as 'existante' | 'a_creer', marque: d.create?.brand ?? v?.brand ?? null, modele: d.create?.model ?? v?.model ?? null, premiere_immat: d.create?.first_registration ?? v?.first_registration_date ?? null, annee_modele: d.create?.model_year ?? null };
  });
  return {
    mode, at: new Date().toISOString(), dossiers: decisions.length, counts: summarize(decisions),
    factures_a_poser: ctx.sales.filter((s) => sheetFacts(s.notes).facture && !(s as SaleRow & { invoice_number?: string | null }).invoice_number).length,
    colonnes: { invoice_number: ctx.hasInvoiceCol, vehicle_cols: ctx.hasVehicleCols },
    relies,
    ambigus: decisions.filter((d) => d.status === 'ambigu').map((d) => ({ ref: d.ref, label: d.label, vin_end: d.vinEnd, raison: d.reason ?? '', candidats: d.candidates })),
    introuvables: decisions.filter((d) => d.status === 'introuvable' || d.status === 'sans_donnees').map((d) => ({ ref: d.ref, label: d.label, vin_end: d.vinEnd, facture: d.facture, raison: d.reason ?? '' })),
    liens_existants_a_verifier: inconsistentLinks(ctx),
  };
}

/** Applique une décision « relie » : fiche créée si besoin, dossier relié, note tracée. Retourne la fiche reliée. */
async function applyOne(ctx: Ctx, sale: SaleRow, d: Decision): Promise<{ vehicle_id: string; created: boolean }> {
  let vehicleId = d.vehicle_id ?? null; let created = false;
  if (!vehicleId && d.create) {
    const c = d.create;
    const row: Record<string, unknown> = { vin: c.vin, brand: c.brand, model: c.model, commercial_name: c.commercial_name ?? c.model, plate_number: c.plate, mileage: c.mileage, first_registration_date: c.first_registration, ...(ctx.hasVehicleCols ? { model_year: c.model_year, model_year_deduced: c.model_year != null, vin_source: c.vin_source } : {}) };
    const { data, error } = await db.from('vehicles_admin').insert(row).select('id').single();
    if (error) throw new Error(`fiche véhicule ${c.vin} : ${error.message}`);
    vehicleId = (data as { id: string }).id; created = true;
    ctx.vehicles.set(vehicleId, { id: vehicleId, vin: c.vin, plate_number: c.plate, brand: c.brand, model: c.model, commercial_name: c.commercial_name, first_registration_date: c.first_registration, mileage: c.mileage, created_at: new Date().toISOString() });
    ctx.candidates.push({ source: 'fiche', vin: c.vin, vehicle_id: vehicleId, brand: c.brand, model: c.model, first_registration: c.first_registration, linked_tx: sale.id });
  }
  if (!vehicleId) throw new Error('rien à relier');
  const today = new Date().toISOString().slice(0, 10).split('-').reverse().join('/');
  const note = `Véhicule relié par ADA le ${today} : VIN ${d.vin ?? ctx.vehicles.get(vehicleId)?.vin ?? '?'} (${d.proof ?? d.source ?? ''})`;
  // 5. Jamais d'écrasement : la mise à jour ne porte que sur un dossier encore sans véhicule.
  const { data: upd, error } = await db.from('transactions_admin').update({ vehicle_id: vehicleId, notes: [sale.notes, note].filter(Boolean).join('\n'), ...(ctx.hasInvoiceCol && d.invoice_number ? { invoice_number: d.invoice_number } : {}) }).eq('id', sale.id).is('vehicle_id', null).select('id');
  if (error) throw new Error(`dossier ${sale.reference} : ${error.message}`);
  if (!(upd as unknown[])?.length) throw new Error(`dossier ${sale.reference} : véhicule posé entre-temps, rien d'écrasé`);
  sale.vehicle_id = vehicleId; ctx.vehicleTx.set(vehicleId, sale.id);
  return { vehicle_id: vehicleId, created };
}

/** Boîte à apprendre : un cas par dossier non relié (ambigu / introuvable) ; fermé seul quand le dossier est relié. */
async function signal(d: Decision, sale: SaleRow): Promise<void> {
  const key = sale.reference ?? sale.id;
  if (d.status === 'relie' || d.status === 'deja_relie') { void resolveLearningCase('sheet_vehicle_unlinked', key, 'dossier relié à son véhicule'); return; }
  if (d.status === 'sans_donnees' && !d.label) return;
  const what = d.status === 'ambigu' ? 'plusieurs véhicules possibles' : d.status === 'sans_donnees' ? 'pas de fin de VIN dans le tableur' : 'véhicule introuvable dans ADA';
  await recordLearningCase({
    kind: 'sheet_vehicle_unlinked', key, actor: 'equipe', link: '/ventes',
    title: `Dossier ${key} (${d.label ?? 'véhicule ?'}${d.vinEnd ? `, VIN …${d.vinEnd}` : ''}) : ${what} — ${d.reason ?? 'saisir le véhicule (carte grise) dans le dossier'}`,
    detail: { ref: key, vehicule: d.label, vin_fin: d.vinEnd, facture: d.facture, statut: d.status, raison: d.reason ?? null, candidats: d.candidates },
  });
}

/** Rattrapage : simulation (rapport seul) ou application (écritures + cas signalés). */
export async function runBacklog(mode: Report['mode']): Promise<Report> {
  const ctx = await loadContext(true);
  const decisions = decideAll(ctx);
  const report = buildReport(ctx, decisions, mode);
  if (mode === 'simulation') return report;
  const ecrit = { vehicules_relies: 0, fiches_creees: 0, factures_posees: 0, cas_signales: 0, erreurs: [] as string[] };
  for (let i = 0; i < decisions.length; i++) {
    const d = decisions[i]; const sale = ctx.sales[i];
    try {
      if (d.status === 'relie') { const r = await applyOne(ctx, sale, d); ecrit.vehicules_relies++; if (r.created) ecrit.fiches_creees++; if (d.invoice_number && ctx.hasInvoiceCol) ecrit.factures_posees++; }
      else if (ctx.hasInvoiceCol && d.invoice_number) {
        const { data } = await db.from('transactions_admin').update({ invoice_number: d.invoice_number }).eq('id', sale.id).is('invoice_number', null).select('id');
        if ((data as unknown[])?.length) ecrit.factures_posees++;
      }
      if (d.status === 'ambigu' || d.status === 'introuvable' || d.status === 'sans_donnees') ecrit.cas_signales++;
      await signal(d, sale);
    } catch (e) { ecrit.erreurs.push(`${d.ref} : ${e instanceof Error ? e.message : String(e)}`); }
  }
  report.ecrit = ecrit;
  console.warn(`[VENTES_VEHICULES] rattrapage appliqué : ${ecrit.vehicules_relies} dossier(s) relié(s) (${ecrit.fiches_creees} fiche(s) créée(s)), ${ecrit.factures_posees} n° de facture posé(s), ${ecrit.cas_signales} cas signalé(s), ${ecrit.erreurs.length} erreur(s)`);
  return report;
}

/** Un dossier tout juste créé par la synchro du tableur : mêmes règles, une décision, une écriture au plus. */
export async function linkNewSale(saleId: string): Promise<void> {
  try {
    const ctx = await loadContext();
    const { data } = await db.from('transactions_admin').select('id, reference, vehicle_id, notes, sale_price, purchase_price, transaction_date').eq('id', saleId).maybeSingle();
    const sale = data as SaleRow | null;
    if (!sale) return;
    const d = decide(sale, ctx.candidates, ctx);
    if (d.status === 'relie') { const r = await applyOne(ctx, sale, d); console.warn(`[VENTES_VEHICULES] ${sale.reference} relié à son véhicule (${d.vin}, ${r.created ? 'fiche créée' : 'fiche existante'}) — ${d.proof}`); }
    else if (ctx.hasInvoiceCol && d.invoice_number) await db.from('transactions_admin').update({ invoice_number: d.invoice_number }).eq('id', sale.id).is('invoice_number', null);
    await signal(d, sale);
  } catch (e) { console.warn(`[VENTES_VEHICULES] rattachement du nouveau dossier impossible : ${e instanceof Error ? e.message : String(e)}`); }
}

/** Pilotage par app_config 'sales_vehicle_link' : simulate_requested_at / apply_requested_at → rapport. */
export function startSalesVehicleLink(): void {
  setInterval(() => void tick(), POLL_MS);
  console.log('[VENTES_VEHICULES] rattachement dossiers ↔ véhicules actif (poll 60 s)');
}
async function tick(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const { data } = await db.from('app_config').select('value').eq('key', 'sales_vehicle_link').maybeSingle();
    const v = ((data as { value?: Record<string, unknown> } | null)?.value ?? null) as { simulate_requested_at?: string; simulated_at?: string; apply_requested_at?: string; applied_at?: string } | null;
    if (!v) return;
    const wantSim = v.simulate_requested_at && (!v.simulated_at || v.simulated_at < v.simulate_requested_at);
    const wantApply = v.apply_requested_at && (!v.applied_at || v.applied_at < v.apply_requested_at);
    if (!wantSim && !wantApply) return;
    const mode: Report['mode'] = wantApply ? 'application' : 'simulation';
    console.warn(`[VENTES_VEHICULES] ${mode} demandée — lecture des dossiers et des sources de VIN`);
    const report = await runBacklog(mode);
    const stamp = new Date().toISOString();
    await db.from('app_config').update({ value: { ...v, report, ...(mode === 'simulation' ? { simulated_at: stamp } : { applied_at: stamp, simulated_at: v.simulated_at ?? stamp }) }, updated_at: stamp }).eq('key', 'sales_vehicle_link');
    console.warn(`[VENTES_VEHICULES] ${mode} : ${report.dossiers} dossiers — ${report.counts.deja_relie} déjà reliés, ${report.counts.relie} à relier / reliés, ${report.counts.ambigu} ambigus, ${report.counts.introuvable} introuvables, ${report.counts.sans_donnees} sans données ; ${report.liens_existants_a_verifier.length} lien(s) existant(s) à vérifier`);
  } catch (e) { console.warn(`[VENTES_VEHICULES] échec : ${e instanceof Error ? e.message : String(e)}`); }
  finally { running = false; }
}
