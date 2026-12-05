/**
 * LA FACTURE AU MODÈLE EN16931 (05/12, facturation électronique) : le JSON que l'API Super PDP convertit en Factur-X
 * (notre PDF + le XML CII), valide (schematrons) et achemine. Référence : schéma `en_invoice` de l'OpenAPI Super PDP
 * (https://api.superpdp.tech/openapi/superpdp.json, 1.42.0.beta), norme EN16931 et extension française XP Z12-012.
 *
 * Catégories de TVA (BT-118) selon le régime ADA :
 *  - normale  → S, taux 20 ;
 *  - intracom → K (livraison intracommunautaire), code VATEX-EU-IC, motif art. 262 ter I du CGI ;
 *  - export   → G (exportation), code VATEX-EU-G, motif art. 262 I du CGI ;
 *  - marge    → E (exonéré), motif « TVA sur la marge, art. 297 A du CGI » (pas de code CEF dédié au régime de la
 *               marge : le motif en clair porte l'information, note BT-22 en plus).
 * Adresse électronique du vendeur : SIREN (scheme 0225, Peppol France). Acheteur français : son SIREN (0225) ; acheteur
 * étranger : son numéro de TVA (scheme 9925 BE, 9957 FR… — ici le code ISO 6523 selon le pays quand il est connu),
 * sinon sans adresse électronique : Super PDP fait alors l'e-reporting B2B international sans acheminement.
 * Pur : testé, sans réseau.
 */
import { regimeMentions, countryCode, normVat, splitVat, type InvoiceRegime, type InvoiceLine, type InvoiceClient, type InvoiceVehicle, type InvoiceIssuer, type InvoiceTotals, type InvoiceCredit } from './salesInvoices';

export const CODED_MENTIONS: Array<{ note: string; subject_code?: string }> = [
  { note: 'Aucun escompte pour paiement anticipé.', subject_code: 'AAB' },
  { note: 'Pénalités de retard : trois fois le taux d\'intérêt légal, exigibles sans rappel (art. L441-10 du code de commerce).', subject_code: 'PMD' },
  { note: 'Indemnité forfaitaire pour frais de recouvrement de 40 € (art. D441-5 du code de commerce).', subject_code: 'PMT' },
  { note: 'Le véhicule reste la propriété de MC EXPORT SAS jusqu\'au paiement intégral du prix (clause de réserve de propriété).' },
];
const dec = (n: number) => (Math.round(n * 100) / 100).toFixed(2);
/** Schéma ISO 6523 des numéros de TVA par pays (liste CEF / Peppol) ; absent → pas d'adresse électronique. */
const VAT_SCHEME: Record<string, string> = { FR: '9957', DE: '9930', BE: '9925', NL: '9944', ES: '9920', IT: '9906', AT: '9914', DK: '0184', SE: '0007', PL: '9945', PT: '9946', LU: '9938', IE: '9935', CZ: '9949', HU: '9910', RO: '9947', SK: '9950', SI: '9949', HR: '9934', LT: '9937', LV: '9939', EE: '9931', FI: '0213', BG: '9926', EL: '9933', CY: '9928', MT: '9943' };

export interface En16931Input {
  number: string; issue_date: string; due_date: string | null; regime: InvoiceRegime; vat_rate: number;
  issuer: InvoiceIssuer; client: InvoiceClient; vehicle: InvoiceVehicle; lines: InvoiceLine[]; totals: InvoiceTotals; notes: string | null;
  /** B2C : client particulier (pas de SIREN ni de TVA) — note BAR=B2C pour l'e-reporting. */
  b2c?: boolean;
  /** Avoir : type 381, référence à la facture annulée (BG-3), montants positifs. */
  credits?: InvoiceCredit | null;
}

/** L'adresse électronique de l'acheteur (BT-49) telle qu'elle partira, ou null si rien ne permet de l'établir. */
export function buyerElectronicAddress(c: Pick<InvoiceClient, 'country' | 'siren' | 'vat_number' | 'email'>): { scheme: string; value: string } | null {
  const cc = countryCode(c.country) ?? splitVat(c.vat_number ?? '')?.country ?? 'FR';
  const siren = (c.siren ?? '').replace(/\D/g, '');
  const vat = c.vat_number ? normVat(c.vat_number) : null;
  if (cc === 'FR' && siren.length >= 9) return { scheme: '0225', value: siren.slice(0, 9) };
  if (vat && VAT_SCHEME[splitVat(vat)?.country ?? '']) return { scheme: VAT_SCHEME[splitVat(vat)!.country], value: vat };
  if (c.email?.includes('@')) return { scheme: 'EM', value: c.email.trim() };
  return null;
}
/** Ce qui manque pour transmettre (en plus de l'émission) : l'équipe le voit avant de cliquer. */
export function einvoiceMissing(c: InvoiceClient, b2c: boolean): string[] {
  return buyerElectronicAddress(c) ? [] : [`${b2c ? 'client particulier' : 'client sans SIREN ni n° de TVA reconnu'} : renseigne son e-mail (adresse électronique de facturation obligatoire)`];
}

export function vatCategory(regime: InvoiceRegime, rate: number): { code: 'S' | 'K' | 'G' | 'E'; rate: string | null; reason: string | null; reasonCode: string | null } {
  switch (regime) {
    case 'normale': return { code: 'S', rate: dec(rate), reason: null, reasonCode: null };
    case 'intracom': return { code: 'K', rate: '0.00', reason: 'Exonération de TVA, livraison intracommunautaire, article 262 ter I du CGI', reasonCode: 'VATEX-EU-IC' };
    case 'export': return { code: 'G', rate: '0.00', reason: 'Exonération de TVA, exportation hors UE, article 262 I du CGI', reasonCode: 'VATEX-EU-G' };
    case 'marge': return { code: 'E', rate: '0.00', reason: 'Régime particulier, biens d\'occasion, TVA sur la marge, article 297 A du CGI', reasonCode: null };
  }
}

/** Le JSON EN16931 pour Super PDP. */
export function buildEn16931(inv: En16931Input): Record<string, unknown> {
  const i = inv.issuer; const c = inv.client;
  const cat = vatCategory(inv.regime, inv.vat_rate);
  const sellerSiren = i.siren.replace(/\D/g, '');
  const buyerCc = countryCode(c.country) ?? (splitVat(c.vat_number ?? '')?.country === 'EL' ? 'GR' : splitVat(c.vat_number ?? '')?.country) ?? 'FR';
  const buyerSiren = (c.siren ?? '').replace(/\D/g, '');
  const buyerVat = c.vat_number ? normVat(c.vat_number) : null;
  // Adresse électronique de l'acheteur (BT-49, obligatoire en France, règle BR-FR-12) : SIREN en France (0225) ; n° de TVA
  // ailleurs quand le pays a un schéma ISO 6523 ; sinon l'e-mail (schéma EM : particulier, client hors UE sans n° de TVA).
  const buyerElectronic = buyerElectronicAddress(c);
  if (!buyerElectronic) throw new Error(`Facturation électronique : ${einvoiceMissing(c, !!inv.b2c)[0]}.`);
  const lines = inv.lines.filter((l) => Number(l.qty) > 0 && Number(l.unit_ht) >= 0).map((l, idx) => {
    const net = (Number(l.qty) || 0) * (Number(l.unit_ht) || 0);
    const rate = inv.regime === 'normale' ? (l.vat_rate ?? inv.vat_rate) : 0;
    return {
      identifier: String(idx + 1),
      invoiced_quantity: dec(Number(l.qty)), invoiced_quantity_code: 'C62',
      net_amount: dec(net),
      price_details: { item_net_price: dec(Number(l.unit_ht)), item_price_base_quantity: '1.00', quantity_unit_code: 'C62' },
      item_information: { name: l.label.slice(0, 200), ...(idx === 0 && inv.vehicle.vin ? { seller_identifier: inv.vehicle.vin } : {}) },
      // Pas de motif d'exonération sur la ligne : c'est une extension française, refusée par le profil EN16931 de la
      // Factur-X (« ExemptionReason not used in the given context ») ; le motif est porté par la ventilation de TVA.
      vat_information: { invoiced_item_vat_category_code: cat.code, invoiced_item_vat_rate: dec(rate) },
    };
  });
  const notes: Array<{ note: string; subject_code?: string }> = [];
  if (inv.b2c) notes.push({ note: 'B2C', subject_code: 'BAR' });
  // Une seule note de taxe (TXD) par facture (règle BR-FR-06) : les mentions du régime sont réunies.
  const tax = regimeMentions(inv.regime, i.vat_number, c.vat_number).join(' ');
  if (tax) notes.push({ note: tax, subject_code: 'TXD' });
  const v = inv.vehicle;
  const vehicleNote = [[v.brand, v.model].filter(Boolean).join(' '), v.vin ? `VIN ${v.vin}` : '', v.plate ? `immatriculation ${v.plate}` : '', v.first_registration ? `1re mise en circulation ${v.first_registration}` : '', v.mileage != null ? `${Math.round(v.mileage)} km` : ''].filter(Boolean).join(', ');
  if (vehicleNote) notes.push({ note: `Véhicule : ${vehicleNote}` });
  if (inv.credits) notes.push({ note: `Avoir annulant la facture ${inv.credits.number} du ${inv.credits.issue_date}.` });
  if (inv.notes?.trim()) notes.push({ note: inv.notes.trim() });
  // Mentions obligatoires codées (XP Z12-012, règle BR-FR-05) : escompte (AAB), pénalités de retard (PMD), indemnité de
  // recouvrement (PMT) ; la réserve de propriété reste une note libre. Les textes sont ceux du PDF (FIXED_MENTIONS).
  for (const m of CODED_MENTIONS) notes.push(m);
  const vatTaxable = inv.totals.ht;
  const out: Record<string, unknown> = {
    number: inv.number,
    issue_date: inv.issue_date,
    type_code: inv.credits ? 381 : 380, // entier dans le schéma Super PDP (UNTDID 1001 : 380 facture, 381 avoir)
    // Référence à la facture annulée (BG-3) : numéro et date seulement — le code de type (TypeCode) n'est pas admis dans le
    // profil EN16931 de la Factur-X (« ram:TypeCode not used in the given context », avoir FAC00000668).
    ...(inv.credits ? { preceding_invoice_references: [{ reference: inv.credits.number, issue_date: inv.credits.issue_date }] } : {}),
    currency_code: 'EUR',
    // Profil EN16931 (Comfort) de la Factur-X : identifiant nu, cf. FAQ Super PDP « valeurs acceptées pour le BT-24 ».
    // BT-23 cadre de facturation (XP Z12-012, BR-FR-08) : B1 = facture de biens (le transport est l'accessoire de la vente
    // du véhicule ; les factures mixtes biens + services ne sont pas gérées par l'e-reporting).
    process_control: { business_process_type: 'B1', specification_identifier: 'urn:cen.eu:en16931:2017' },
    // BT-80 : pays de livraison — le bloc livraison du CII ne doit pas rester vide (règle PEPPOL-EN16931-R008, FAQ Super PDP).
    deliver_to_address: { country_code: buyerCc },
    // BT-72 : date de livraison = date de facture (le véhicule part à la facturation) — exigée en intracom (BR-IC-11).
    delivery_information: { delivery_date: inv.issue_date },
    ...(inv.due_date && !inv.credits ? { payment_due_date: inv.due_date } : {}),
    seller: {
      name: i.name,
      electronic_address: { scheme: '0225', value: sellerSiren },
      legal_registration_identifier: { scheme: '0002', value: sellerSiren },
      vat_identifier: normVat(i.vat_number),
      ...(i.capital ? { additional_legal_information: `${i.rcs}${i.capital ? ` – Capital ${i.capital}` : ''}` } : { additional_legal_information: i.rcs }),
      postal_address: { address_line1: i.address, post_code: i.postal_code, city: i.city, country_code: 'FR' },
      contact: { contact_point: i.name, ...(i.email ? { email_address: i.email } : {}), ...(i.phone ? { phone_number: i.phone } : {}) },
    },
    buyer: {
      name: c.name,
      ...(buyerElectronic ? { electronic_address: buyerElectronic } : {}),
      ...(buyerCc === 'FR' && buyerSiren.length >= 9 ? { legal_registration_identifier: { scheme: '0002', value: buyerSiren.slice(0, 9) } } : {}),
      ...(buyerVat ? { vat_identifier: buyerVat } : {}),
      postal_address: { address_line1: c.address, post_code: c.postal_code, city: c.city, country_code: buyerCc },
      ...(c.email ? { contact: { contact_point: c.name, email_address: c.email } } : {}),
    },
    lines,
    vat_break_down: [{ vat_category_code: cat.code, vat_category_rate: cat.rate, vat_category_taxable_amount: dec(vatTaxable), vat_category_tax_amount: dec(inv.totals.vat), ...(cat.reason ? { vat_exemption_reason: cat.reason } : {}), ...(cat.reasonCode ? { vat_exemption_reason_code: cat.reasonCode } : {}) }],
    totals: { sum_invoice_lines_amount: dec(inv.totals.ht), total_without_vat: dec(inv.totals.ht), total_vat_amount: { value: dec(inv.totals.vat), currency_code: 'EUR' }, total_with_vat: dec(inv.totals.ttc), paid_amount: '0.00', amount_due_for_payment: dec(inv.totals.ttc) },
    payment_terms: inv.credits ? 'Avoir : montant remboursé par virement ou imputé sur une prochaine facture.' : `Paiement par virement${inv.due_date ? ` avant le ${inv.due_date}` : ''}. Aucun escompte.`,
    // IBAN (BT-84) : schéma VIDE — tout autre schéma (« IBAN », « SEPA »…) fait tomber la règle CII-SR-470 chez Super PDP
    // (laboratoire du 05/12 : seul le schéma vide donne une Factur-X valide).
    ...(i.iban ? { payment_instructions: { payment_means_type_code: '30', payment_means_text: 'Virement', remittance_information: inv.number, credit_transfers: [{ payment_account_identifier: { scheme: '', value: i.iban.replace(/\s/g, '') }, payment_account_name: i.name, ...(i.bic ? { payment_service_provider_identifier: i.bic } : {}) }] } } : { payment_instructions: { payment_means_type_code: '30', payment_means_text: 'Virement', remittance_information: inv.number } }),
    notes,
  };
  return out;
}

/** Les statuts Super PDP / cycle de vie français, en clair pour l'équipe. */
export const EINVOICE_STATUS_LABEL: Record<string, string> = {
  'api:uploaded': 'Déposée chez Super PDP', 'api:invalid': 'Refusée avant envoi (facture invalide)', 'api:validated': 'Validée (schematrons)', 'api:sent': 'Transmise au client', 'api:rejected': 'Rejetée par la plateforme du client',
  'api:received': 'Reçue', 'api:acknowledged': 'Accusé de réception', 'api:error': 'Erreur de transmission',
  'fr:200': 'Déposée', 'fr:201': 'Émise par la plateforme', 'fr:202': 'Reçue par la plateforme', 'fr:203': 'Mise à disposition', 'fr:204': 'Prise en charge', 'fr:205': 'Approuvée', 'fr:206': 'Approuvée partiellement', 'fr:207': 'En litige', 'fr:208': 'Suspendue', 'fr:209': 'Complétée', 'fr:210': 'Refusée', 'fr:211': 'Paiement transmis', 'fr:212': 'Encaissée', 'fr:213': 'Rejetée', 'fr:214': 'Renoncée', 'fr:220': 'Avoir', 'ppf:sent': 'Données envoyées à l\'administration', 'ppf:accepted': 'Acceptées par l\'administration', 'ppf:rejected': 'Rejetées par l\'administration',
};
export const einvoiceLabel = (code: string | null | undefined): string => (code ? EINVOICE_STATUS_LABEL[code] ?? code : 'non transmise');
export const EINVOICE_BAD = /^(api:invalid|api:rejected|api:error|fr:210|fr:213|ppf:rejected)$/;
