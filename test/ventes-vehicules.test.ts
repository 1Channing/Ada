/**
 * Rapprochement dossier de vente ↔ véhicule (05/12) : cas réels anonymisés — relié par fiche libre, relié par ligne
 * bancaire, ambigu (deux VIN compatibles), introuvable (aucun VIN), facture seule, vehicle_id déjà posé, fiche d'un
 * autre dossier jamais volée, faux VIN bancaire écarté, libellé incompatible écarté, année-modèle déduite.
 */
import { sheetFacts, vinOk, modelYearFromVin, brandFromVin, brandFromLabel, labelCompat, decide, invoiceKey, summarize, reconcile, type Candidate, type SaleRow } from '../src/lib/salesVehicleLink';
let fails = 0;
const ok = (cond: boolean, what: string, got?: unknown) => { if (cond) console.log(`✓ ${what}`); else { fails++; console.error(`✗ ${what}${got !== undefined ? ` — obtenu : ${JSON.stringify(got)}` : ''}`); } };
const notes = (v: string, vin: string | null, fac: string | null) => ['[Tableur NOVEMBRE 2026]', `Véhicule : ${v}`, vin && `VIN (fin) : ${vin}`, 'Ville : NANTES', 'Client : WILAR BV', fac && `Facture : ${fac}`, 'Commission : 1500 €'].filter(Boolean).join('\n');
const sale = (ref: string, v: string, vin: string | null, fac: string | null, extra: Partial<SaleRow> = {}): SaleRow => ({ id: `tx-${ref}`, reference: ref, vehicle_id: null, notes: notes(v, vin, fac), sale_price: 17100, purchase_price: 15600, transaction_date: '2026-11-10', ...extra });
const ctx = () => ({ vehicleTx: new Map<string, string>(), invoices: new Map() });

// Faits lus dans les notes
const f = sheetFacts(notes('YARIS CROSS TRAIL*', '015', 'FAC512'));
ok(f.vehicule === 'YARIS CROSS TRAIL*' && f.vinEnd === '015' && f.facture === 'FAC512', 'faits du tableur lus dans les notes', f);
ok(sheetFacts('[Tableur]\nVIN (fin) : 1 5\n').vinEnd === null && sheetFacts(null).vehicule === null, 'fin de VIN mal formée ou absente → null');
// VIN
ok(vinOk('JSAMFH91S00263452') && !vinOk('ACHATIGNISGE544TQ') && !vinOk('WPOZZZ99Z7S722520') && !vinOk('JSAMFH91S0026345'), 'VIN valide : 17 caractères sans I, O ni Q (faux VIN bancaires écartés)');
ok(modelYearFromVin('LRWYGCFSXPC058017') === 2023 && modelYearFromVin('5YJ3E7EB0PF123456') === 2023 && modelYearFromVin('JSAMFH91S00263452') === null && modelYearFromVin('VSSZZZK16PP030496') === null && modelYearFromVin('VNKKC3JM5TA123015') === null, 'année-modèle au 10e caractère : seulement les VIN qui l\'encodent (Chine, Amérique), jamais les européens', [modelYearFromVin('LRWYGCFSXPC058017'), modelYearFromVin('VNKKC3JM5TA123015')]);
ok(brandFromVin('JSAMFH91S00263452') === 'SUZUKI' && brandFromVin('WF0RXXTA2RPU72394') === 'FORD' && brandFromVin('TMBNC9NY2TF057205') === 'SKODA' && brandFromVin('W1V9076351T000598') === 'MERCEDES', 'marque par le WMI');
ok(brandFromLabel('YARIS CROSS TRAIL*') === 'TOYOTA' && brandFromLabel('SUZUK SWIFT') === 'SUZUKI' && brandFromLabel('KONA CREATIVE') === 'HYUNDAI' && brandFromLabel('SPINTER*') === null && brandFromLabel('MACH-E') === 'FORD' && brandFromLabel('ID.3') === 'VW', 'marque par le libellé (modèle connu, faute de frappe SUZUK, SPINTER inconnu)');
// Compatibilité libellé / candidat
ok(labelCompat('YARIS CROSS TRAIL', { brand: 'TOYOTA ', model: 'YARIS CROSS' }) === 'match', 'YARIS CROSS TRAIL ↔ TOYOTA YARIS CROSS : match');
ok(labelCompat('SUZUKI SWIFT*', { brand: 'SUZUKI', model: 'IGNIS' }) === 'conflict', 'SUZUKI SWIFT ↔ SUZUKI IGNIS : conflict');
ok(labelCompat('SPRINTER*', { brand: 'MERCEDES-BENZ', model: '' }) === 'match', 'SPRINTER ↔ MERCEDES-BENZ sans modèle : match par la marque');
ok(labelCompat('SPINTER*', { brand: 'MERCEDES-BENZ', model: '' }) === 'unknown', 'SPINTER (faute) ↔ MERCEDES-BENZ : unknown, jamais deviné');
ok(labelCompat('KONA CREATIVE', { brand: null, model: null, vin: 'TMAK381ABNJ123301' }) === 'match', 'KONA ↔ fiche vide mais WMI Hyundai : match');
ok(labelCompat('PORSCHE 911', { brand: 'TOYOTA', model: 'YARIS' }) === 'conflict', 'PORSCHE 911 ↔ TOYOTA : conflict');
// Décisions
const fiche: Candidate = { source: 'fiche', vin: 'VNKKC3JM5TA123015', vehicle_id: 'veh-1', brand: 'TOYOTA ', model: 'YARIS CROSS', first_registration: '2024-05-02', created_at: '2026-01-01' };
const ficheDoublon: Candidate = { ...fiche, vehicle_id: 'veh-1b', first_registration: null, created_at: '2026-02-01' };
let d = decide(sale('YC378', 'YARIS CROSS TRAIL', '015', null), [fiche, ficheDoublon], ctx());
ok(d.status === 'relie' && d.vehicle_id === 'veh-1' && d.source === 'fiche' && !d.create, 'fiche libre (deux doublons) : reliée à la plus complète', d);
const banque: Candidate = { source: 'banque', vin: 'JSAMFH91S00263544', linked_tx: 'tx-SW740', date: '2026-11-12', price: 15600 };
d = decide(sale('SW740', 'SUZUKI SWIFT*', '544', 'FAC644'), [banque], ctx());
ok(d.status === 'relie' && d.create?.vin === 'JSAMFH91S00263544' && d.create.brand === 'SUZUKI' && d.create.model === 'SWIFT' && d.create.model_year === null && d.create.model_year_deduced && d.create.vin_source === 'banque' && d.invoice_number === 'FAC644', 'VIN bancaire rattaché au dossier : fiche à créer (marque par le WMI, modèle par le libellé, année déduite), n° de facture relevé', d);
d = decide(sale('SW741', 'SUZUKI SWIFT*', '544', null), [{ ...banque, linked_tx: 'tx-autre' }], ctx());
ok(d.status === 'introuvable' && /aucun VIN complet/.test(d.reason ?? ''), 'VIN bancaire d\'un autre dossier : pas une preuve → introuvable', d.reason);
const fyc: Candidate = { source: 'fyc', vin: 'VSSZZZK16PP030496', brand: 'Cupra', model: 'Born', first_registration: '2023-07-28', date: '2026-09-21' };
d = decide(sale('CB496', 'CUPRA BORN', '496', null, { transaction_date: '2026-10-01' }), [fyc], ctx());
ok(d.status === 'relie' && d.create?.first_registration === '2023-07-28' && d.create.brand === 'CUPRA' && d.create.model === 'Born' && d.source === 'fyc', 'inspection FYC : VIN complet et 1re immatriculation', d);
d = decide(sale('SW742', 'SUZUKI SWIFT*', '544', null), [{ source: 'fyc', vin: 'JSAMFH91S00263544', brand: 'SUZUKI', model: 'SWIFT', date: '2026-11-01' }, { source: 'fyc', vin: 'JSAZC53S00A123544', brand: 'SUZUKI', model: 'SWIFT', date: '2026-03-01' }], ctx());
ok(d.status === 'relie' && d.vin === 'JSAMFH91S00263544', 'deux VIN compatibles : départagés par la date proche du dossier', d);
d = decide(sale('SW743', 'SUZUKI SWIFT*', '544', null, { transaction_date: null }), [{ source: 'fyc', vin: 'JSAMFH91S00263544', brand: 'SUZUKI', model: 'SWIFT' }, { source: 'fyc', vin: 'JSAZC53S00A123544', brand: 'SUZUKI', model: 'SWIFT' }], ctx());
ok(d.status === 'ambigu' && /2 véhicules compatibles/.test(d.reason ?? '') && d.candidates.length === 2, 'deux VIN compatibles sans départage : ambigu, signalé', d.reason);
d = decide(sale('S409', 'SPINTER*', '598', null), [{ source: 'fiche', vin: 'W1V9076351T000598', vehicle_id: 'veh-9', brand: 'MERCEDES-BENZ', model: '' }], ctx());
ok(d.status === 'ambigu' && /non vérifiables/.test(d.reason ?? ''), 'libellé illisible (SPINTER) : ambigu, pas relié', d.reason);
d = decide(sale('PC440', 'PORSCHE 911', '823', null), [{ source: 'fiche', vin: 'VNKKC3JM5TA123823', vehicle_id: 'veh-t', brand: 'TOYOTA', model: 'YARIS CROSS' }], ctx());
ok(d.status === 'introuvable' && /incompatible/.test(d.reason ?? ''), 'seul candidat incompatible (Toyota pour une Porsche) : introuvable, signalé', d.reason);
d = decide(sale('YC134', 'YARIS CROSS TRAIL*', '366', null), [{ source: 'fiche', vin: 'VNKKC3JM5TA123366', vehicle_id: 'veh-x', brand: 'TOYOTA', model: 'YARIS CROSS' }], { vehicleTx: new Map([['veh-x', 'tx-autre']]), invoices: new Map() });
ok(d.status === 'introuvable' && /déjà relié/.test(d.reason ?? ''), 'fiche déjà reliée à un autre dossier : jamais volée', d.reason);
d = decide(sale('I452', 'SUZUKI IGNIS', '452', 'FAC00000667'), [], { vehicleTx: new Map(), invoices: new Map([['FAC667', { number: 'FAC00000667', transaction_id: 'tx-I452', vehicle_id: 'veh-i', vin: 'JSAMFH91S00263452' }]]) });
ok(d.status === 'relie' && d.vehicle_id === 'veh-i' && /facture FAC00000667/.test(d.proof ?? ''), 'facture émise dans ADA pour ce dossier : preuve forte', d);
ok(invoiceKey('FAC512') === 'FAC512' && invoiceKey('FAC00000512') === 'FAC512' && invoiceKey('Factuur:FAC0537') === null, 'clé de facture : FAC512 = FAC00000512');
d = decide(sale('X1', 'TESLA MODEL Y', null, 'FAC512'), [], ctx());
ok(d.status === 'sans_donnees' && d.invoice_number === 'FAC512', 'facture seule, sans fin de VIN : rien à relier, n° de facture relevé', d);
d = decide(sale('X2', 'SUZUKI IGNIS', '452', null, { vehicle_id: 'veh-deja' }), [{ source: 'fiche', vin: 'JSAMFH91S00263452', vehicle_id: 'veh-autre', brand: 'SUZUKI', model: 'IGNIS' }], ctx());
ok(d.status === 'deja_relie' && d.vehicle_id === 'veh-deja', 'vehicle_id déjà posé : jamais écrasé');
d = decide(sale('X3', 'SUZUKI IGNIS', '45Q', null), [{ source: 'fiche', vin: 'JSAMFH91S00263452', vehicle_id: 'v', brand: 'SUZUKI', model: 'IGNIS' }], ctx());
ok(d.status === 'introuvable', 'fin de VIN qui ne correspond à rien : introuvable');
const twice = reconcile([decide(sale('YC261', 'YARIS CROSS TRAIL', '015', null), [fiche], ctx()), decide(sale('YC378', 'YARIS CROSS TRAIL', '015', null), [fiche], ctx()), decide(sale('SW740', 'SUZUKI SWIFT*', '544', null), [banque], ctx())]);
ok(twice[0].status === 'ambigu' && twice[1].status === 'ambigu' && /réclamé par 2 dossiers \(YC261, YC378\)/.test(twice[0].reason ?? '') && twice[2].status === 'relie' && !twice[0].vehicle_id, 'le même VIN réclamé par deux dossiers : les deux deviennent ambigus, le troisième reste relié', twice.map((x) => x.status));
const s = summarize([d, decide(sale('X2', 'SUZUKI IGNIS', '452', null, { vehicle_id: 'v' }), [], ctx())]);
ok(s.introuvable === 1 && s.deja_relie === 1, 'résumé chiffré');
console.log(`\n${fails === 0 ? 'Tout est bon.' : `${fails} échec(s).`}`);
if (fails) process.exit(1);
