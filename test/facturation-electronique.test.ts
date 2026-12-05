/** Facture EN16931 pour Super PDP (05/12) : catégories de TVA par régime, adresses électroniques, totaux, notes. */
import { buildEn16931, vatCategory, einvoiceLabel } from '../src/lib/salesInvoiceEn16931';
import type { InvoiceIssuer, InvoiceClient, InvoiceVehicle } from '../src/lib/salesInvoices';
let fails = 0;
const ok = (cond: boolean, what: string, got?: unknown) => { if (cond) console.log(`✓ ${what}`); else { fails++; console.error(`✗ ${what}${got !== undefined ? ` — obtenu : ${JSON.stringify(got)}` : ''}`); } };
const issuer: InvoiceIssuer = { name: 'MC EXPORT SAS', address: '88bis avenue Jean Boutton', postal_code: '49130', city: 'Les Ponts-de-Cé', country: 'France', siren: '930 338 116', vat_number: 'FR89930338116', rcs: 'RCS Angers 930 338 116', capital: '', email: 'c@mc-export.com', phone: '', iban: 'FR76 0000 0000 0000 0000 0000 000', bic: 'XXXXFRPP' };
const vehicle: InvoiceVehicle = { brand: 'BMW', model: 'iX3', vin: 'WBY11AA050CX12345', plate: 'GH-123-JK', first_registration: '2023-03-15', mileage: 25000 };
const nl: InvoiceClient = { name: 'Van Boven Emmen B.V.', address: 'Phileas Foggstraat 1', postal_code: '7825 AJ', city: 'Emmen', country: 'Pays-Bas', vat_number: 'NL812345678B01', siren: null, email: 'inkoop@vanboven.nl' };
const fr: InvoiceClient = { name: 'Garage Dupont SARL', address: '1 rue de la Paix', postal_code: '75002', city: 'Paris', country: 'France', vat_number: 'FR12345678901', siren: '123 456 789', email: null };
const lines = [{ label: 'BMW iX3', qty: 1, unit_ht: 30000, vat_rate: 20 }, { label: 'Transport', qty: 1, unit_ht: 400, vat_rate: 20 }];
const base = { number: 'FAC666', issue_date: '2026-12-05', due_date: '2027-01-04', vat_rate: 20, issuer, vehicle, lines, notes: null };

const ic = buildEn16931({ ...base, regime: 'intracom', client: nl, totals: { ht: 30400, vat: 0, ttc: 30400 } }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
ok(ic.type_code === 380 && ic.currency_code === 'EUR' && ic.number === 'FAC666' && ic.process_control.specification_identifier === 'urn:cen.eu:en16931:2017' && ic.deliver_to_address.country_code === 'NL', 'en-tête : facture 380, EUR, numéro, profil EN16931, pays de livraison');
ok(ic.seller.electronic_address.value === '930338116' && ic.seller.electronic_address.scheme === '0225' && ic.seller.vat_identifier === 'FR89930338116', 'vendeur : SIREN en adresse électronique 0225, TVA');
ok(ic.buyer.electronic_address.scheme === '9944' && ic.buyer.electronic_address.value === 'NL812345678B01' && ic.buyer.postal_address.country_code === 'NL', 'acheteur néerlandais : n° de TVA en adresse électronique (9944), pays NL', ic.buyer);
ok(ic.vat_break_down[0].vat_category_code === 'K' && ic.vat_break_down[0].vat_exemption_reason_code === 'VATEX-EU-IC' && ic.vat_break_down[0].vat_category_tax_amount === '0.00', 'intracom : catégorie K, VATEX-EU-IC');
ok(ic.lines.length === 2 && ic.lines[0].net_amount === '30000.00' && ic.lines[0].vat_information.invoiced_item_vat_category_code === 'K' && ic.lines[0].item_information.seller_identifier === 'WBY11AA050CX12345', 'lignes : montants, catégorie K, VIN sur la ligne véhicule', ic.lines[0]);
ok(ic.totals.total_with_vat === '30400.00' && ic.totals.amount_due_for_payment === '30400.00' && ic.totals.total_vat_amount.value === '0.00', 'totaux');
ok(ic.payment_instructions.credit_transfers[0].payment_account_identifier.value === 'FR7600000000000000000000000' && ic.payment_instructions.credit_transfers[0].payment_account_identifier.scheme === '' && ic.payment_instructions.payment_means_type_code === '30', 'virement : IBAN sans espaces, code 30');
ok(ic.notes.some((n: { note: string }) => /262 ter I/.test(n.note)) && ic.notes.some((n: { note: string }) => /VIN WBY11AA050CX12345/.test(n.note)) && !ic.notes.some((n: { subject_code?: string }) => n.subject_code === 'BAR') && ['AAB', 'PMD', 'PMT'].every((c) => ic.notes.some((n: { subject_code?: string }) => n.subject_code === c)) && ic.delivery_information.delivery_date === '2026-12-05', 'notes : mention TVA, véhicule, AAB/PMD/PMT, pas de BAR en B2B ; date de livraison');

const nf = buildEn16931({ ...base, regime: 'normale', client: fr, totals: { ht: 30400, vat: 6080, ttc: 36480 } }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
ok(nf.buyer.electronic_address.scheme === '0225' && nf.buyer.electronic_address.value === '123456789' && nf.buyer.legal_registration_identifier.value === '123456789', 'acheteur français : SIREN en adresse électronique');
ok(nf.vat_break_down[0].vat_category_code === 'S' && nf.vat_break_down[0].vat_category_rate === '20.00' && nf.vat_break_down[0].vat_category_tax_amount === '6080.00' && nf.totals.total_with_vat === '36480.00', 'TVA normale : S 20 %, 6 080 de TVA');
ok(vatCategory('export', 20).code === 'G' && vatCategory('export', 20).reasonCode === 'VATEX-EU-G' && vatCategory('marge', 20).code === 'E' && /297 A/.test(vatCategory('marge', 20).reason ?? ''), 'export G / marge E');
const b2c = buildEn16931({ ...base, regime: 'marge', client: { ...fr, siren: null, vat_number: null, name: 'M. Martin', email: 'martin@example.org' }, totals: { ht: 30400, vat: 0, ttc: 30400 }, b2c: true }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
ok(b2c.notes[0].subject_code === 'BAR' && b2c.notes[0].note === 'B2C' && b2c.buyer.electronic_address.scheme === 'EM' && b2c.buyer.electronic_address.value === 'martin@example.org', 'particulier : note BAR=B2C, e-mail en adresse électronique (EM)');
let threw = '';
try { buildEn16931({ ...base, regime: 'marge', client: { ...fr, siren: null, vat_number: null, email: null }, totals: { ht: 30400, vat: 0, ttc: 30400 }, b2c: true }); } catch (e) { threw = e instanceof Error ? e.message : String(e); }
ok(/e-mail/.test(threw), 'particulier sans e-mail : refus explicite (BT-49 obligatoire)', threw);
ok(ic.notes.filter((n: { subject_code?: string }) => n.subject_code === 'TXD').length === 1 && ic.process_control.business_process_type === 'B1', 'une seule note TXD, cadre B1');
ok(einvoiceLabel('fr:212') === 'Encaissée' && einvoiceLabel(null) === 'non transmise' && einvoiceLabel('x:1') === 'x:1', 'libellés des statuts');
const av = buildEn16931({ ...base, number: 'FAC00000668', regime: 'intracom', client: nl, totals: { ht: 30400, vat: 0, ttc: 30400 }, credits: { number: 'FAC00000667', issue_date: '2026-12-05' } }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
ok(av.type_code === 381 && av.preceding_invoice_references[0].reference === 'FAC00000667' && av.preceding_invoice_references[0].preceding_invoice_type_code === undefined && av.preceding_invoice_references[0].issue_date === '2026-12-05' && !av.payment_due_date && av.notes.some((n: { note: string }) => /Avoir annulant la facture FAC00000667/.test(n.note)), 'avoir : type 381, référence à la facture annulée, pas d\'échéance', av.preceding_invoice_references);
console.log(`\n${fails === 0 ? 'Tout est bon.' : `${fails} échec(s).`}`);
if (fails) process.exit(1);
