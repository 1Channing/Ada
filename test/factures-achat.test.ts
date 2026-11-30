/**
 * FACTURES D'ACHAT (30/11, marche 1 de la facturation) — la partie pure : mise au propre de la lecture IA,
 * rattachement au dossier (VIN, fin de VIN du tableur, plaque, n° de facture), rapprochement bancaire (même TTC à
 * ± 60 jours, fournisseur départage), totaux de trésorerie, e-mail Inqom.
 */
import { normalizeExtracted, matchInvoiceDeal, matchInvoiceBankLine, invoiceTotals, inqomMailBody, PURCHASE_INVOICE_SCHEMA } from '../src/lib/purchaseInvoices';

let fails = 0;
const ok = (cond: boolean, what: string, got?: unknown) => { if (cond) console.log(`✓ ${what}`); else { fails++; console.error(`✗ ${what}${got !== undefined ? ` — obtenu : ${JSON.stringify(got)}` : ''}`); } };

console.log('\n=== MISE AU PROPRE DE LA LECTURE ===\n');
const x = normalizeExtracted({ supplier_name: ' Garage  Dupont ', supplier_vat: 'fr 12 345 678 901', supplier_country: 'fr', invoice_number: 'F-2026-118', invoice_date: '12/11/2026', due_date: null, currency: '€',
  amount_ht: '1 250,00', amount_vat: 250, amount_ttc: null, vat_rate: 0.2, vat_regime: 'normal', category: 'entretien_vehicule', vin: 'wf0dxxgakdem24422', plate: 'gf-922-wt', vehicle_label: 'Ford Fiesta', description: null, is_invoice: true, is_credit_note: false, confidence: 'haute', remarks: null });
ok(x.amount_ttc === 1500 && x.amount_ht === 1250 && x.vat_rate === 20 && x.invoice_date === '2026-11-12' && x.currency === 'EUR', 'TTC reconstruit (HT + TVA), taux 0.2 → 20 %, date française → ISO, « € » → EUR', x);
ok(x.supplier_vat === 'FR12345678901' && x.supplier_country === 'FR' && x.vin === 'WF0DXXGAKDEM24422' && x.plate === 'GF922WT' && x.supplier_name === 'Garage Dupont', 'n° de TVA, pays, VIN, plaque et nom normalisés', x);
const y = normalizeExtracted({ amount_ttc: 20000, amount_vat: 0, vat_regime: 'marge', category: 'achat_vehicule', vin: 'TROPCOURT', confidence: 'moyenne' });
ok(y.amount_ht === 20000 && y.vat_regime === 'marge' && y.vin === null && y.vat_rate === null && y.confidence === 'moyenne', 'sans TVA : HT = TTC, régime marge gardé, VIN invalide écarté', y);
const z = normalizeExtracted({ amount_ht: 100, amount_vat: 20, amount_ttc: 120.4 });
ok(z.amount_ttc === 120 && z.vat_rate === 20 && z.vat_regime === 'normal', 'écart < 1 € sur le TTC corrigé, taux déduit, régime normal déduit de la TVA', z);
const multi = normalizeExtracted({ vin: 'WMW11DJ0002V23317 ; WMW11DJ0902V36745', plate: 'GR-139-RK ; GS-526-BH' });
ok(multi.vin === 'WMW11DJ0002V23317' && multi.plate === 'GR139RK', 'deux VIN / deux plaques (bon de commande Espace H, 30/11) → les premiers', multi);
ok(normalizeExtracted({ plate: '1-ABC-123' }).plate === '1ABC123' && normalizeExtracted({ plate: 'néant' }).plate === null, 'plaque belge gardée, « néant » écarté');
ok(normalizeExtracted(null).confidence === 'basse' && normalizeExtracted(undefined).amount_ttc === null, 'lecture vide → tout à null, confiance basse');
ok((PURCHASE_INVOICE_SCHEMA as { required: string[] }).required.length === 23, 'schéma : 23 champs requis');
const props = (PURCHASE_INVOICE_SCHEMA as { properties: Record<string, { type?: unknown; anyOf?: unknown }> }).properties;
const unions = Object.values(props).filter((p) => Array.isArray(p.type) || p.anyOf).length;
ok(unions <= 16, `schéma : ${unions} champs nullables (plafond API : 16)`, unions);
const w = normalizeExtracted({ supplier_name: '', invoice_date: '', vat_regime: 'inconnu' as never, category: 'autre', amount_ttc: 50, amount_vat: null, vin: '' });
ok(w.supplier_name === null && w.invoice_date === null && w.vat_regime === null && w.category === 'autre' && w.vin === null && w.amount_ht === 50, 'chaînes vides → null, « inconnu » → null, « autre » gardé', w);

console.log('\n=== RATTACHEMENT AU DOSSIER ===\n');
const deals = [
  { id: 'd1', reference: 'T418', plate: null, vin: null, notes: '[Tableur NOVEMBRE 2026]\nFacture : FAC665\nVIN (fin) : 394' },
  { id: 'd2', reference: 'T419', plate: 'GF922WT', vin: 'WF0DXXGAKDEM24422', notes: null },
  { id: 'd3', reference: 'T420', plate: null, vin: null, notes: 'VIN (fin) : 394' },
];
ok(matchInvoiceDeal({ vin: 'WF0DXXGAKDEM24422', plate: null, invoice_number: null }, deals)?.how === 'vin', 'VIN entier → dossier d2 (vin)');
ok(matchInvoiceDeal({ vin: null, plate: 'GF-922-WT', invoice_number: null }, deals)?.id === 'd2', 'plaque avec tirets → dossier d2');
ok(matchInvoiceDeal({ vin: 'WF0XXXTTGXKY12394', plate: null, invoice_number: null }, deals) === null, 'fin de VIN « 394 » partagée par deux dossiers → aucun (pas de devinette)');
ok(matchInvoiceDeal({ vin: 'WF0XXXTTGXKY12394', plate: null, invoice_number: null }, deals.slice(0, 2))?.how === 'fin_vin', 'fin de VIN unique → dossier d1 (fin_vin)');
ok(matchInvoiceDeal({ vin: null, plate: null, invoice_number: 'FAC 665' }, deals)?.how === 'reference', 'n° de facture du tableur « FAC665 » → dossier d1 (reference)');
ok(matchInvoiceDeal({ vin: null, plate: null, invoice_number: 'F12' }, deals) === null, 'n° trop court : rien');

console.log('\n=== RAPPROCHEMENT BANCAIRE ===\n');
const lines = [
  { id: 'l1', booked_on: '2026-11-20', amount_out: 1500, counterparty: 'GARAGE DUPONT', description: 'CB' },
  { id: 'l2', booked_on: '2026-11-21', amount_out: 1500, counterparty: 'TOTAL ENERGIES', description: 'carburant' },
  { id: 'l3', booked_on: '2026-02-01', amount_out: 1500, counterparty: 'GARAGE DUPONT', description: 'ancien' },
  { id: 'l4', booked_on: '2026-11-25', amount_out: 1500.5, counterparty: 'X', description: '' },
];
const inv = { amount_ttc: 1500, invoice_date: '2026-11-12', due_date: null, supplier_name: 'Garage Dupont SARL' };
ok(matchInvoiceBankLine(inv, lines)?.id === 'l1', 'même TTC à ± 60 jours, libellé porte « dupont » → l1 (pas l2, pas l3 trop ancienne, pas l4 au centime près)');
ok(matchInvoiceBankLine(inv, lines, new Set(['l1']))?.id === 'l2', 'l1 déjà prise → l2 (la plus proche)');
ok(matchInvoiceBankLine({ ...inv, amount_ttc: null }, lines) === null && matchInvoiceBankLine({ ...inv, amount_ttc: 99 }, lines) === null, 'sans montant ou montant inconnu : rien');
ok(matchInvoiceBankLine({ ...inv, invoice_date: null }, lines)?.id === 'l1', 'sans date : fenêtre ignorée, fournisseur départage');

console.log('\n=== TOTAUX ===\n');
const rows = [
  { status: 'validee' as const, amount_ht: 1000, amount_vat: 200, amount_ttc: 1200, invoice_date: '2026-11-03', vat_regime: 'normal' as const, paid_on: null, currency: 'EUR' },
  { status: 'lue' as const, amount_ht: 20000, amount_vat: 0, amount_ttc: 20000, invoice_date: '2026-11-15', vat_regime: 'marge' as const, paid_on: '2026-11-16', currency: 'EUR' },
  { status: 'validee' as const, amount_ht: 50, amount_vat: 10, amount_ttc: 60, invoice_date: '2026-10-30', vat_regime: 'normal' as const, paid_on: null, currency: 'EUR' },
  { status: 'erreur' as const, amount_ht: 999, amount_vat: 0, amount_ttc: 999, invoice_date: '2026-11-15', vat_regime: null, paid_on: null, currency: 'EUR' },
  { status: 'validee' as const, amount_ht: 300, amount_vat: 0, amount_ttc: 300, invoice_date: '2026-11-20', vat_regime: 'intra' as const, paid_on: null, currency: 'DKK' },
  { status: 'validee' as const, amount_ht: 100, amount_vat: 20, amount_ttc: 120, invoice_date: '2026-11-21', vat_regime: 'normal' as const, paid_on: null, currency: 'EUR', is_credit_note: true },
];
const t = invoiceTotals(rows, '2026-11');
ok(t.toPay === 1140 && t.toPayCount === 3 && t.monthHt === 20900 && t.monthVat === 180 && t.monthCount === 3 && t.toCheck === 1, 'à payer 1 200 + 60 − 120 (avoir), HT du mois 1 000 + 20 000 − 100, TVA déductible 200 − 20 (marge exclue), DKK et erreur ignorées, 1 à vérifier', t);

console.log('\n=== E-MAIL INQOM ===\n');
const m = inqomMailBody({ supplier_name: 'Garage Dupont', invoice_number: 'F-118', invoice_date: '2026-11-12', amount_ttc: 1500, currency: 'EUR', vat_regime: 'normal', category: 'entretien_vehicule', vehicle_label: 'Ford Fiesta', vin: 'WF0DXXGAKDEM24422' });
ok(m.subject === "Facture d'achat Garage Dupont n° F-118 du 12/11/2026" && /Montant TTC : 1[\s ]500,00 EUR/.test(m.body) && /Véhicule : Ford Fiesta — WF0DXXGAKDEM24422/.test(m.body), 'objet et corps', m);

console.log(`\n${fails === 0 ? 'Tout est bon.' : `${fails} échec(s).`}`);
if (fails) process.exit(1);
