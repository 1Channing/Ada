/**
 * FACTURES D'ACHAT (30/11, Channing : « on passe à la facturation » — marche 1 : « les achats dans ADA »).
 *
 * Module PUR (ni DOM, ni Supabase), partagé par le worker (lecture par l'IA, rattachement) et le navigateur
 * (onglet Achats de la Trésorerie) :
 *  - le schéma JSON et la consigne de lecture d'une facture (fournisseur, n°, dates, HT / TVA / TTC, régime,
 *    catégorie de frais, VIN / plaque) ;
 *  - la mise au propre de ce que l'IA rend (montants cohérents, VIN et plaque normalisés, pays en 2 lettres) ;
 *  - le rattachement au dossier de vente (VIN entier, fin de VIN, plaque, n° de facture du tableur) ;
 *  - le rapprochement avec une ligne bancaire sortante (même montant TTC, à ± 60 jours) = facture payée ;
 *  - les totaux qui alimentent la trésorerie : à payer, HT et TVA déductible du mois.
 */
import { BANK_CATEGORIES, type BankCategory } from './bankStatements';

export type PurchaseStatus = 'a_lire' | 'lue' | 'validee' | 'erreur';
export type VatRegime = 'normal' | 'marge' | 'intra' | 'export' | 'autoliquidation' | 'hors_champ';
export const VAT_REGIMES: Array<{ id: VatRegime; label: string; hint: string }> = [
  { id: 'normal', label: 'TVA déductible', hint: 'facture française avec TVA (ou TVA étrangère non récupérable : à dire en note)' },
  { id: 'marge', label: 'TVA sur marge', hint: 'véhicule d\'occasion vendu sous le régime de la marge : TVA non récupérable' },
  { id: 'intra', label: 'Intracommunautaire', hint: 'achat HT à un professionnel de l\'UE : TVA autoliquidée' },
  { id: 'export', label: 'Export / hors UE', hint: 'facture hors Union européenne, sans TVA' },
  { id: 'autoliquidation', label: 'Autoliquidation', hint: 'TVA due par le preneur (prestation intracommunautaire)' },
  { id: 'hors_champ', label: 'Hors champ', hint: 'sans TVA (particulier, taxe, frais bancaires…)' },
];
export const STATUS_LABEL: Record<PurchaseStatus, string> = { a_lire: 'À lire', lue: 'À vérifier', validee: 'Validée', erreur: 'Lecture en échec' };
/** Catégories de frais proposées (vocabulaire des lignes bancaires, les mouvements non-frais retirés). */
export const PURCHASE_CATEGORIES: BankCategory[] = BANK_CATEGORIES.filter((c) => !['vente_encaissee', 'transfert_interne', 'remboursement_client', 'remboursement_recu', 'retrait_especes', 'salaire'].includes(c));

/** Ce que l'IA rend pour une facture (schéma JSON de la réponse). */
export interface ExtractedInvoice {
  supplier_name: string | null; supplier_vat: string | null; supplier_country: string | null; supplier_address: string | null;
  customer_name: string | null;
  invoice_number: string | null; invoice_date: string | null; due_date: string | null; currency: string | null;
  amount_ht: number | null; amount_vat: number | null; amount_ttc: number | null; vat_rate: number | null;
  vat_regime: VatRegime | null; category: string | null;
  vin: string | null; plate: string | null; vehicle_label: string | null; description: string | null;
  is_invoice: boolean; is_credit_note: boolean; confidence: 'haute' | 'moyenne' | 'basse'; remarks: string | null;
}
// L'API plafonne à 16 champs « nullables » par schéma (constat 30/11 en prod : 20 refusés). Seuls les montants et le taux
// sont nullables ; un texte inconnu est une chaîne vide, un régime inconnu vaut « inconnu » (remis à null à la mise au propre).
const nullable = (t: string) => ({ type: [t, 'null'] });
const text = { type: 'string' };
export const PURCHASE_INVOICE_SCHEMA: Record<string, unknown> = {
  type: 'object', additionalProperties: false,
  properties: {
    supplier_name: text, supplier_vat: text, supplier_country: text, supplier_address: text,
    customer_name: text,
    invoice_number: text, invoice_date: text, due_date: text, currency: text,
    amount_ht: nullable('number'), amount_vat: nullable('number'), amount_ttc: nullable('number'), vat_rate: nullable('number'),
    vat_regime: { type: 'string', enum: ['normal', 'marge', 'intra', 'export', 'autoliquidation', 'hors_champ', 'inconnu'] },
    category: { type: 'string', enum: [...PURCHASE_CATEGORIES] },
    vin: text, plate: text, vehicle_label: text, description: text,
    is_invoice: { type: 'boolean' }, is_credit_note: { type: 'boolean' },
    confidence: { type: 'string', enum: ['haute', 'moyenne', 'basse'] }, remarks: text,
  },
  required: ['supplier_name', 'supplier_vat', 'supplier_country', 'supplier_address', 'customer_name', 'invoice_number', 'invoice_date', 'due_date', 'currency',
    'amount_ht', 'amount_vat', 'amount_ttc', 'vat_rate', 'vat_regime', 'category', 'vin', 'plate', 'vehicle_label', 'description', 'is_invoice', 'is_credit_note', 'confidence', 'remarks'],
};

export const PURCHASE_INVOICE_SYSTEM = `Tu lis les factures d'achat de MC Export, négociant automobile français (achat de voitures d'occasion en France et en Europe, revente à des professionnels à l'étranger). La pièce jointe est une facture, un reçu ou une note de frais reçue PAR MC Export (MC Export est le client, jamais le fournisseur).

Rends UNIQUEMENT le JSON demandé. Un texte que la pièce ne donne pas = chaîne vide "" ; un montant absent = null ; un régime de TVA indéterminable = "inconnu" ; une nature indéterminable = "autre". Règles :
- Montants en nombres (point décimal), dans la devise de la facture. amount_ttc = total à payer ; amount_ht = base hors taxe ; amount_vat = TVA. Si la facture ne porte aucune TVA, amount_vat = 0 et amount_ht = amount_ttc. Un avoir (is_credit_note) garde des montants positifs.
- Dates au format AAAA-MM-JJ. invoice_date = date d'émission ; due_date = échéance si elle est écrite, sinon null.
- supplier_country : code ISO à 2 lettres (FR, DE, NL, BE, ES, IT, AT…), déduit de l'adresse ou du n° de TVA.
- vat_regime : "marge" si la facture dit régime de la marge / TVA sur marge / Margin scheme / Differenzbesteuerung / BTW-marge / art. 297 A ; "intra" si fournisseur de l'UE hors France facturant HT (livraison intracommunautaire, autoliquidation, « VAT reverse charge », § 25a non) ; "export" si fournisseur hors UE sans TVA ; "autoliquidation" pour une prestation UE facturée HT ; "hors_champ" sans TVA pour une autre raison (particulier, taxe, timbre, frais bancaires) ; sinon "normal".
- category : "achat_vehicule" pour l'achat d'un véhicule (ou "acompte_vehicule" pour un acompte), "logistique" pour transport / convoyage / plaques W garage / transit, "entretien_vehicule" pour réparation, pneus, pièces, contrôle technique, "carburant", "peage", "train_transport", "hebergement", "repas", "assurance", "logiciel_abonnement", "comptable", "loyer", "frais_bancaires", "impots_tva" pour taxes et impôts, "courses", "facture_fournisseur" pour une autre prestation.
- vin : le numéro de châssis (17 caractères, sans I, O ni Q) s'il est écrit ; plate : l'immatriculation telle qu'écrite ; vehicle_label : marque, modèle et version du véhicule concerné.
- is_invoice = false si la pièce n'est pas une facture (devis, bon de commande, relevé, courrier) : remplis quand même ce qui se lit.
- confidence : "haute" si tout est lisible, "moyenne" si un montant ou une date est déduit, "basse" si la pièce est floue ou incomplète ; remarks : ce qui mérite un œil humain (TVA incohérente, montant manuscrit, page manquante…).`;

export const PURCHASE_INVOICE_USER = 'Lis la pièce jointe et rends le JSON de la facture.';

// ── Mise au propre ────────────────────────────────────────────────────────────────────────────────────────────
const round2 = (n: number) => Math.round(n * 100) / 100;
const numOrNull = (v: unknown): number | null => { const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/\s/g, '').replace(',', '.')) : NaN; return Number.isFinite(n) ? round2(Math.abs(n)) : null; };
const strOrNull = (v: unknown): string | null => { const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''; return s ? s : null; };
const dateOrNull = (v: unknown): string | null => {
  const s = strOrNull(v); if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
};
/** Premier VIN valide d'un texte (une pièce peut en porter plusieurs : bon de commande de 2 MINI, 30/11 → le premier, le reste
 *  reste lisible dans la description et les remarques). */
export const normVin = (v: unknown): string | null => {
  for (const tok of String(v ?? '').toUpperCase().split(/[^A-Z0-9]+/)) if (tok.length === 17 && !/[IOQ]/.test(tok) && /\d/.test(tok)) return tok;
  return null;
};
/** Première immatriculation plausible (« GR-139-RK ; GS-526-BH » → GR139RK) : jeton de 4 à 10 caractères avec au moins un chiffre. */
export const normPlate = (v: unknown): string | null => {
  const raw = String(v ?? '').toUpperCase();
  const siv = raw.match(/\b([A-Z]{2})[\s-]?(\d{3})[\s-]?([A-Z]{2})\b/);
  if (siv) return `${siv[1]}${siv[2]}${siv[3]}`;
  const compact = raw.replace(/[^A-Z0-9]/g, ''); // « 1-ABC-123 » (Belgique) → 1ABC123
  if (compact.length >= 4 && compact.length <= 10 && /\d/.test(compact) && /[A-Z]/.test(compact)) return compact;
  for (const tok of raw.split(/[^A-Z0-9]+/)) if (tok.length >= 4 && tok.length <= 10 && /\d/.test(tok) && /[A-Z]/.test(tok)) return tok;
  return null;
};

/** La lecture de l'IA, mise au propre : montants réconciliés (TTC = HT + TVA quand deux des trois sont là), VIN et plaque
 *  normalisés, pays en 2 lettres, régime et catégorie dans le vocabulaire. */
export function normalizeExtracted(raw: Partial<ExtractedInvoice> | null | undefined): ExtractedInvoice {
  const r = raw ?? {};
  let ht = numOrNull(r.amount_ht), vat = numOrNull(r.amount_vat), ttc = numOrNull(r.amount_ttc);
  if (ttc == null && ht != null) ttc = round2(ht + (vat ?? 0));
  if (ht == null && ttc != null) ht = round2(ttc - (vat ?? 0));
  if (vat == null && ht != null && ttc != null) vat = round2(ttc - ht);
  if (ht != null && vat != null && ttc != null && Math.abs(ht + vat - ttc) > 0.05 && Math.abs(ht + vat - ttc) <= 1) ttc = round2(ht + vat);
  let rate = numOrNull(r.vat_rate);
  if (rate != null && rate > 0 && rate < 1) rate = round2(rate * 100);
  if (rate == null && ht != null && ht > 0 && vat != null && vat > 0) rate = Math.round((vat / ht) * 1000) / 10;
  const regime = VAT_REGIMES.some((x) => x.id === r.vat_regime) ? (r.vat_regime as VatRegime) : vat != null && vat > 0 ? 'normal' : null; // « inconnu » → null
  const category = (PURCHASE_CATEGORIES as string[]).includes(String(r.category ?? '')) ? String(r.category) : null;
  const country = strOrNull(r.supplier_country)?.toUpperCase().slice(0, 2) ?? null;
  const currency = (strOrNull(r.currency) ?? 'EUR').toUpperCase().replace('€', 'EUR').slice(0, 3);
  const conf = r.confidence === 'haute' || r.confidence === 'moyenne' || r.confidence === 'basse' ? r.confidence : 'basse';
  return {
    supplier_name: strOrNull(r.supplier_name), supplier_vat: strOrNull(r.supplier_vat)?.toUpperCase().replace(/[\s.-]/g, '') ?? null, supplier_country: country, supplier_address: strOrNull(r.supplier_address),
    customer_name: strOrNull(r.customer_name),
    invoice_number: strOrNull(r.invoice_number), invoice_date: dateOrNull(r.invoice_date), due_date: dateOrNull(r.due_date), currency,
    amount_ht: ht, amount_vat: vat, amount_ttc: ttc, vat_rate: rate, vat_regime: regime, category,
    vin: normVin(r.vin), plate: normPlate(r.plate), vehicle_label: strOrNull(r.vehicle_label), description: strOrNull(r.description),
    is_invoice: r.is_invoice !== false, is_credit_note: r.is_credit_note === true, confidence: conf, remarks: strOrNull(r.remarks),
  };
}

// ── Rattachement au dossier de vente ──────────────────────────────────────────────────────────────────────────
export interface DealRef { id: string; reference: string | null; plate: string | null; vin: string | null; notes?: string | null }
export interface DealMatch { id: string; how: 'vin' | 'fin_vin' | 'plaque' | 'reference' }
/** Le dossier d'une facture : VIN entier, puis fin de VIN (le tableur ne garde que les derniers caractères :
 *  « VIN (fin) : 394 »), puis plaque, puis n° de facture écrit dans les notes du dossier (« Facture : FAC665 »). */
export function matchInvoiceDeal(inv: { vin: string | null; plate: string | null; invoice_number: string | null }, deals: DealRef[]): DealMatch | null {
  const vin = normVin(inv.vin);
  if (vin) {
    const full = deals.find((d) => d.vin && normVin(d.vin) === vin);
    if (full) return { id: full.id, how: 'vin' };
    const tails = deals.filter((d) => { const t = d.notes?.match(/VIN \(fin\) : ([A-Z0-9]{3,})/i)?.[1]?.toUpperCase(); return !!t && vin.endsWith(t); });
    if (tails.length === 1) return { id: tails[0].id, how: 'fin_vin' };
  }
  const plate = normPlate(inv.plate);
  if (plate) {
    const p = deals.find((d) => d.plate && normPlate(d.plate) === plate);
    if (p) return { id: p.id, how: 'plaque' };
  }
  const num = (inv.invoice_number ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (num.length >= 4) {
    const byRef = deals.filter((d) => { const f = d.notes?.match(/Facture : ([A-Z0-9 -]+)/i)?.[1]?.toUpperCase().replace(/[^A-Z0-9]/g, ''); return !!f && f === num; });
    if (byRef.length === 1) return { id: byRef[0].id, how: 'reference' };
  }
  return null;
}

// ── Rapprochement bancaire ────────────────────────────────────────────────────────────────────────────────────
export interface BankLineRef { id: string; booked_on: string; amount_out: number | null; counterparty: string; description: string }
const dayDiff = (a: string, b: string) => Math.abs((Date.parse(a) - Date.parse(b)) / 86_400_000);
const tokens = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length >= 4);
/** La ligne bancaire sortante qui paie une facture : même montant TTC (au centime), à moins de 60 jours de la date de
 *  facture ; à plusieurs candidates, celle dont le libellé porte un mot du fournisseur, sinon la plus proche de l'échéance (sans date : la plus récente). */
export function matchInvoiceBankLine(inv: { amount_ttc: number | null; invoice_date: string | null; due_date: string | null; supplier_name: string | null }, lines: BankLineRef[], taken: Set<string> = new Set()): BankLineRef | null {
  if (inv.amount_ttc == null || inv.amount_ttc <= 0) return null;
  const ref = inv.due_date ?? inv.invoice_date;
  const cands = lines.filter((l) => !taken.has(l.id) && l.amount_out != null && Math.abs(l.amount_out - inv.amount_ttc!) < 0.005 && (!ref || dayDiff(l.booked_on, ref) <= 60));
  if (cands.length === 0) return null;
  if (cands.length === 1) return cands[0];
  const words = tokens(inv.supplier_name ?? '');
  const named = cands.filter((l) => { const t = tokens(`${l.counterparty} ${l.description}`); return words.some((w) => t.includes(w)); });
  const pool = named.length ? named : cands;
  return [...pool].sort((a, b) => (ref ? dayDiff(a.booked_on, ref) - dayDiff(b.booked_on, ref) : b.booked_on.localeCompare(a.booked_on)))[0];
}

// ── Totaux pour la trésorerie ─────────────────────────────────────────────────────────────────────────────────
export interface InvoiceTotalsInput { status: PurchaseStatus; amount_ht: number | null; amount_vat: number | null; amount_ttc: number | null; invoice_date: string | null; vat_regime: VatRegime | null; paid_on: string | null; currency: string; is_credit_note?: boolean | null }
export interface InvoiceTotals { toPay: number; toPayCount: number; monthHt: number; monthVat: number; monthCount: number; toCheck: number }
/** À payer = validées ou lues, non rapprochées d'un paiement (avoirs en moins) ; HT et TVA déductible du mois demandé
 *  (TVA comptée seulement en régime « normal ») ; à vérifier = lues pas encore validées. Devises ≠ EUR ignorées des totaux. */
export function invoiceTotals(rows: InvoiceTotalsInput[], month: string): InvoiceTotals {
  const t: InvoiceTotals = { toPay: 0, toPayCount: 0, monthHt: 0, monthVat: 0, monthCount: 0, toCheck: 0 };
  for (const r of rows) {
    if (r.status === 'lue') t.toCheck++;
    if (r.status !== 'lue' && r.status !== 'validee') continue;
    if (r.currency && r.currency !== 'EUR') continue;
    const sign = r.is_credit_note ? -1 : 1;
    if (!r.paid_on && r.amount_ttc != null) { t.toPay += sign * r.amount_ttc; t.toPayCount++; }
    if (r.invoice_date?.startsWith(month)) {
      t.monthCount++;
      if (r.amount_ht != null) t.monthHt += sign * r.amount_ht;
      if (r.vat_regime === 'normal' && r.amount_vat != null) t.monthVat += sign * r.amount_vat;
    }
  }
  t.toPay = round2(t.toPay); t.monthHt = round2(t.monthHt); t.monthVat = round2(t.monthVat);
  return t;
}

/** Le corps de l'e-mail de transmission à Inqom (la pièce est jointe telle quelle). */
export function inqomMailBody(inv: { supplier_name: string | null; invoice_number: string | null; invoice_date: string | null; amount_ttc: number | null; currency: string; vat_regime: VatRegime | null; category: string | null; vehicle_label: string | null; vin: string | null }): { subject: string; body: string } {
  const who = inv.supplier_name ?? 'fournisseur inconnu';
  const subject = `Facture d'achat ${who}${inv.invoice_number ? ` n° ${inv.invoice_number}` : ''}${inv.invoice_date ? ` du ${inv.invoice_date.split('-').reverse().join('/')}` : ''}`;
  const lines = [
    `Facture d'achat transmise par ADA (MC Export).`,
    `Fournisseur : ${who}`,
    inv.invoice_number ? `Numéro : ${inv.invoice_number}` : null,
    inv.invoice_date ? `Date : ${inv.invoice_date.split('-').reverse().join('/')}` : null,
    inv.amount_ttc != null ? `Montant TTC : ${inv.amount_ttc.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} ${inv.currency}` : null,
    inv.vat_regime ? `Régime de TVA : ${VAT_REGIMES.find((x) => x.id === inv.vat_regime)?.label ?? inv.vat_regime}` : null,
    inv.category ? `Nature : ${inv.category}` : null,
    inv.vehicle_label || inv.vin ? `Véhicule : ${[inv.vehicle_label, inv.vin].filter(Boolean).join(' — ')}` : null,
  ].filter((x): x is string => !!x);
  return { subject, body: lines.join('\n') };
}
