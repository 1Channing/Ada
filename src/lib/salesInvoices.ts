/**
 * FACTURATION DES VENTES — LA LOGIQUE PURE (04/12, chantier facturation marche 2 ; Channing : « la facturation doit
 * pouvoir tenir compte des mentions légales nécessaires, notamment vis-à-vis de la TVA »).
 *
 * Quatre régimes, chacun avec ses mentions obligatoires :
 *  - marge     : véhicule d'occasion acheté sans TVA récupérable (particulier, marchand en marge) — TVA sur la marge
 *                (art. 297 A du CGI), la TVA n'apparaît PAS sur la facture, pas de TVA récupérable pour l'acheteur ;
 *  - intracom  : livraison intracommunautaire à un assujetti d'un autre État membre — exonération art. 262 ter I du
 *                CGI, les DEUX numéros de TVA sur la facture, celui du client vérifié VIES, autoliquidation ;
 *  - export    : livraison hors Union européenne — exonération art. 262 I du CGI ;
 *  - normale   : TVA française au taux normal (vente en France à un professionnel, véhicule à TVA récupérable).
 * Mentions fixes (art. L441-9 du code de commerce, art. 242 nonies A de l'annexe II du CGI) : émetteur complet (SIREN,
 * RCS, TVA), numéro et date, client, date d'échéance, pénalités de retard, indemnité forfaitaire de 40 €, pas
 * d'escompte. Véhicule : marque, modèle, VIN, immatriculation, 1re mise en circulation, kilométrage.
 * Pur : partagé par l'onglet, le PDF et les tests.
 */
export type InvoiceRegime = 'marge' | 'intracom' | 'export' | 'normale';
export const REGIMES: InvoiceRegime[] = ['marge', 'intracom', 'export', 'normale'];
export const REGIME_LABEL: Record<InvoiceRegime, string> = {
  marge: 'TVA sur la marge (art. 297 A)',
  intracom: 'Livraison intracommunautaire (art. 262 ter I)',
  export: 'Exportation hors UE (art. 262 I)',
  normale: 'TVA française (20 %)',
};
export const REGIME_HELP: Record<InvoiceRegime, string> = {
  marge: 'Occasion achetée sans TVA récupérable (particulier, marchand en marge). La TVA n\'apparaît pas sur la facture et n\'est pas récupérable par l\'acheteur.',
  intracom: 'Client professionnel assujetti dans un autre pays de l\'UE, véhicule livré hors de France. Son numéro de TVA doit être valide (VIES) : il autoliquide la TVA chez lui.',
  export: 'Client hors Union européenne (Suisse, Royaume-Uni, Norvège…), véhicule exporté. Garder la preuve d\'exportation (DAE / EX-1).',
  normale: 'Vente en France, ou véhicule à TVA récupérable : TVA au taux normal, 20 %.',
};

/** Les mentions de TVA, mot à mot, selon le régime. */
export function regimeMentions(regime: InvoiceRegime, issuerVat: string, clientVat: string | null): string[] {
  switch (regime) {
    case 'marge': return ['Régime particulier – Biens d\'occasion – TVA sur la marge, article 297 A du CGI (directive 2006/112/CE, art. 313). TVA non récupérable par l\'acheteur.'];
    case 'intracom': return [
      `Exonération de TVA – Livraison intracommunautaire, article 262 ter I du CGI (directive 2006/112/CE, art. 138). Autoliquidation de la TVA par l'acquéreur.`,
      `N° TVA intracommunautaire du vendeur : ${issuerVat} — N° TVA intracommunautaire de l'acquéreur : ${clientVat ?? '(manquant)'}.`,
    ];
    case 'export': return ['Exonération de TVA – Exportation hors Union européenne, article 262 I du CGI (directive 2006/112/CE, art. 146).'];
    case 'normale': return ['TVA au taux normal de 20 %, article 278 du CGI.'];
  }
}

/** Les mentions fixes de bas de facture (code de commerce L441-9 / L441-10, CGI ann. II art. 242 nonies A). */
export const FIXED_MENTIONS = [
  'Paiement par virement à la date d\'échéance. Aucun escompte pour paiement anticipé.',
  'Pénalités de retard : trois fois le taux d\'intérêt légal, exigibles sans rappel (art. L441-10 du code de commerce), et indemnité forfaitaire pour frais de recouvrement de 40 € (art. D441-5).',
  'Le véhicule reste la propriété de MC EXPORT SAS jusqu\'au paiement intégral du prix (clause de réserve de propriété).',
];

export interface InvoiceLine { label: string; qty: number; unit_ht: number; /** Taux de TVA de la ligne (%) ; ignoré hors régime « normale ». */ vat_rate?: number }
export interface InvoiceClient { name: string; address: string; postal_code: string; city: string; country: string; vat_number: string | null; siren: string | null; email: string | null }
export interface InvoiceVehicle { brand: string; model: string; vin: string | null; plate: string | null; first_registration: string | null; mileage: number | null }
export interface InvoiceIssuer { name: string; address: string; postal_code: string; city: string; country: string; siren: string; vat_number: string; rcs: string; capital: string; email: string; phone: string; iban: string; bic: string }

export interface InvoiceTotals { ht: number; vat: number; ttc: number }
/** Sur un avoir : la facture qu'il annule. */
export interface InvoiceCredit { number: string; issue_date: string }
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Totaux : hors régime « normale », aucune TVA sur la facture (marge, intracom, export) — le TTC est le HT. */
export function invoiceTotals(lines: InvoiceLine[], regime: InvoiceRegime, vatRate: number): InvoiceTotals {
  const ht = r2(lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unit_ht) || 0), 0));
  const vat = regime === 'normale' ? r2(lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unit_ht) || 0) * ((l.vat_rate ?? vatRate) / 100), 0)) : 0;
  return { ht, vat, ttc: r2(ht + vat) };
}

/** Numéro de TVA normalisé pour VIES : majuscules, sans espaces ni points ; « FR 89 930 338 116 » → « FR89930338116 ». */
export const normVat = (v: string | null | undefined): string => (v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const splitVat = (v: string): { country: string; number: string } | null => { const n = normVat(v); const m = n.match(/^([A-Z]{2})([A-Z0-9]{2,12})$/); return m ? { country: m[1] === 'EL' ? 'EL' : m[1], number: m[2] } : null; };

const EU = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'EL', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'XI']);
export const isEuVat = (v: string | null | undefined): boolean => { const s = splitVat(v ?? ''); return !!s && EU.has(s.country); };

/** Régime suggéré d'après le client et le dossier : hors UE → export ; UE hors France avec n° de TVA → intracom ; TVA récupérable en France → normale ; sinon marge. */
export function suggestRegime(client: { country: string; vat_number: string | null }, vatRecoverable: boolean): InvoiceRegime {
  const cc = countryCode(client.country);
  const vat = splitVat(client.vat_number ?? '');
  if (cc && cc !== 'FR' && !EU.has(cc) && !(vat && EU.has(vat.country))) return 'export';
  if ((vat && vat.country !== 'FR' && EU.has(vat.country)) || (cc && cc !== 'FR' && EU.has(cc))) return vatRecoverable ? 'intracom' : 'marge';
  return vatRecoverable ? 'normale' : 'marge';
}

const COUNTRY_CODES: Record<string, string> = { france: 'FR', allemagne: 'DE', germany: 'DE', deutschland: 'DE', belgique: 'BE', belgium: 'BE', 'pays-bas': 'NL', paysbas: 'NL', nederland: 'NL', netherlands: 'NL', espagne: 'ES', spain: 'ES', italie: 'IT', italy: 'IT', portugal: 'PT', autriche: 'AT', austria: 'AT', danemark: 'DK', denmark: 'DK', suede: 'SE', sweden: 'SE', pologne: 'PL', poland: 'PL', hongrie: 'HU', hungary: 'HU', tchequie: 'CZ', czechia: 'CZ', slovaquie: 'SK', slovakia: 'SK', slovenie: 'SI', roumanie: 'RO', romania: 'RO', bulgarie: 'BG', croatie: 'HR', lituanie: 'LT', lettonie: 'LV', estonie: 'EE', finlande: 'FI', irlande: 'IE', ireland: 'IE', luxembourg: 'LU', grece: 'EL', greece: 'EL', suisse: 'CH', switzerland: 'CH', schweiz: 'CH', norvege: 'NO', norway: 'NO', 'royaume-uni': 'GB', uk: 'GB', 'united kingdom': 'GB', angleterre: 'GB', maroc: 'MA', tunisie: 'TN', algerie: 'DZ', monaco: 'MC', andorre: 'AD', turquie: 'TR', ukraine: 'UA', serbie: 'RS', georgie: 'GE' };
/** « France », « Allemagne », « DE », « Deutschland » → code ISO 2 ; inconnu → null. */
export function countryCode(country: string | null | undefined): string | null {
  const raw = (country ?? '').trim();
  if (!raw) return null;
  if (/^[A-Za-z]{2}$/.test(raw)) return raw.toUpperCase() === 'GR' ? 'EL' : raw.toUpperCase();
  const k = raw.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ');
  return COUNTRY_CODES[k] ?? COUNTRY_CODES[k.replace(/ /g, '-')] ?? null;
}

/** Ce qui manque pour émettre, par régime : on ne numérote pas une facture incomplète. */
export function invoiceMissing(inv: { regime: InvoiceRegime; client: InvoiceClient; vehicle: InvoiceVehicle; lines: InvoiceLine[]; issue_date: string | null; vies?: { valid: boolean | null } | null }, issuer: InvoiceIssuer): string[] {
  const m: string[] = [];
  if (!issuer.siren.trim() || !issuer.vat_number.trim() || !issuer.address.trim()) m.push('Réglages de l\'émetteur (SIREN, TVA, adresse)');
  if (!inv.client.name.trim()) m.push('Nom du client');
  if (!inv.client.address.trim() || !inv.client.city.trim()) m.push('Adresse du client');
  if (!inv.issue_date) m.push('Date de facture');
  if (inv.lines.length === 0 || inv.lines.every((l) => !(Number(l.qty) > 0 && Number(l.unit_ht) > 0))) m.push('Au moins une ligne avec un prix');
  if (!inv.vehicle.vin && !inv.vehicle.plate) m.push('VIN ou immatriculation du véhicule');
  if (inv.regime === 'intracom') {
    if (!inv.client.vat_number || !isEuVat(inv.client.vat_number) || splitVat(inv.client.vat_number)?.country === 'FR') m.push('N° de TVA intracommunautaire du client (UE, hors France)');
    else if (inv.vies?.valid !== true) m.push('Vérification VIES du n° de TVA du client');
  }
  if (inv.regime === 'export' && EU.has(countryCode(inv.client.country) ?? '')) m.push('Export : le client est dans l\'UE — choisir intracom ou marge');
  if (inv.regime === 'normale' && inv.lines.some((l) => (l.vat_rate ?? 20) <= 0)) m.push('TVA : une ligne sans taux');
  return m;
}

/** Les lignes d'une facture de vente de véhicule, depuis le dossier : la voiture, puis les frais s'il y en a. */
/** Les lignes d'un brouillon : le véhicule seul — les frais du dossier ne figurent jamais sur nos factures (Channing, 05/12) ;
 *  une ligne s'ajoute à la main au besoin. */
export function linesFromDeal(d: { sale_price: number | null; fees?: number | null; vehicle: InvoiceVehicle }): InvoiceLine[] {
  const out: InvoiceLine[] = [];
  if (d.sale_price != null && d.sale_price > 0) out.push({ label: vehicleLabel(d.vehicle), qty: 1, unit_ht: d.sale_price, vat_rate: 20 });
  return out;
}
/** L'e-mail de dépôt d'une facture de vente (ou d'un avoir) chez Inqom : objet et corps lisibles par le cabinet. */
export function inqomSalesMailBody(inv: { kind?: 'facture' | 'avoir'; number: string; issue_date: string; client: { name: string; country: string; vat_number: string | null }; regime: InvoiceRegime; totals: InvoiceTotals; vehicle: InvoiceVehicle; credits?: InvoiceCredit | null }): { subject: string; body: string } {
  const avoir = inv.kind === 'avoir';
  const subject = `${avoir ? 'Avoir' : 'Facture de vente'} ${inv.number} du ${fmtDate(inv.issue_date)} – ${inv.client.name}`;
  const lines = [
    `${avoir ? 'Avoir' : 'Facture de vente'} transmis${avoir ? '' : 'e'} par ADA (MC Export).`,
    `Client : ${inv.client.name}${inv.client.country ? ` (${inv.client.country})` : ''}${inv.client.vat_number ? ` · TVA ${inv.client.vat_number}` : ''}`,
    `Numéro : ${inv.number} · Date : ${fmtDate(inv.issue_date)}`,
    avoir && inv.credits ? `Annule la facture ${inv.credits.number} du ${fmtDate(inv.credits.issue_date)}` : null,
    `Montant HT : ${fmtEur(inv.totals.ht)} · TVA : ${inv.regime === 'normale' ? fmtEur(inv.totals.vat) : 'néant'} · ${avoir ? 'Net à rembourser' : 'Net à payer'} : ${fmtEur(inv.totals.ttc)}`,
    `Régime de TVA : ${REGIME_LABEL[inv.regime]}`,
    `Véhicule : ${vehicleLabel(inv.vehicle)}`,
  ].filter((x): x is string => !!x);
  return { subject, body: lines.join('\n') };
}
/** Le numéro tel qu'il sera attribué : préfixe + numéro sur `digits` chiffres (FAC00000667). */
export const formatInvoiceNumber = (cfg: { prefix: string; next_number: number; digits?: number }, n = cfg.next_number): string => `${cfg.prefix}${String(n).padStart(cfg.digits ?? 8, '0')}`;
export function vehicleLabel(v: InvoiceVehicle): string {
  const bits = [[v.brand, v.model].filter(Boolean).join(' ').trim() || 'Véhicule'];
  if (v.vin) bits.push(`VIN ${v.vin}`);
  if (v.plate) bits.push(`immat. ${v.plate}`);
  if (v.first_registration) bits.push(`1re MEC ${fmtDate(v.first_registration)}`);
  if (v.mileage != null) bits.push(`${Math.round(v.mileage).toLocaleString('fr-FR')} km`);
  return bits.join(' · ');
}
export const fmtDate = (iso: string | null | undefined): string => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
export const fmtEur = (n: number | null | undefined): string => (n == null ? '' : `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`);
/** Échéance : date de facture + délai (jours). */
export function dueDateFrom(issue: string, days: number): string { const d = new Date(issue); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10); }
