/** Garde-fous structurés des études (03/12) : carburant contraire écarté, puissance lue dans la version La Centrale. */
import { fuelContradiction, fuelTokenContradiction, powerFromVersionText } from '../src/lib/study-core/studyFilters';
let fails = 0;
const ok = (cond: boolean, what: string, got?: unknown) => { if (cond) console.log(`✓ ${what}`); else { fails++; console.error(`✗ ${what}${got !== undefined ? ` — obtenu : ${JSON.stringify(got)}` : ''}`); } };

// Le cas du 03/12 : RAV4 2.5 HYBRIDE 222 servi par La Centrale pour une étude rechargeable.
const rav222 = { fuel: 'HYBRID_ESSENCE_ELECTRIC', title: 'TOYOTA RAV 4 V 2.5 HYBRIDE 222 AWD-I GR SPORT', trim: 'GR SPORT' };
ok(fuelContradiction('PLUG_IN_HYBRID', rav222) === 'hybrid', 'RAV4 222 hybride simple ≠ rechargeable → écartée', fuelContradiction('PLUG_IN_HYBRID', rav222));
const ravPhev = { fuel: 'HYBRID_ESSENCE_ELECTRIC', title: 'TOYOTA RAV 4 V 2.5 HYBRIDE RECHARGEABLE AWD-I GR SPORT', trim: 'GR SPORT' };
ok(fuelContradiction('PLUG_IN_HYBRID', ravPhev) === null, 'RAV4 « HYBRIDE RECHARGEABLE » (preuve dans le titre) → gardée');
ok(fuelContradiction('PLUG_IN_HYBRID', { fuel: 'PLUG_IN_HYBRID_ESSENCE_ELECTRIC', title: 'x' }) === null, 'carburant structuré rechargeable → gardée');
ok(fuelContradiction('PLUG_IN_HYBRID', { fuel: '', title: 'TOYOTA RAV 4 V AWD-I COLLECTION' }) === null, 'carburant illisible → conservée (fail-open)');
ok(fuelContradiction('HYBRIDE', ravPhev) === null && fuelContradiction('HYBRIDE', rav222) === null, '« Hybride » = la famille : simple et rechargeable gardées');
ok(fuelContradiction('HYBRIDE', { fuel: 'DIESEL', title: 'x' }) === 'diesel', 'diesel pour une étude hybride → écartée');
ok(fuelContradiction('ESSENCE', { fuel: 'Diesel', title: 'PEUGEOT 308 1.5 BLUEHDI 130' }) === 'diesel' && fuelContradiction('ESSENCE', { fuel: 'Essence', title: 'x' }) === null, 'essence : diesel écarté, essence gardée');
ok(fuelContradiction('', rav222) === null && fuelContradiction('INCONNU', rav222) === null, 'sans critère (ou critère inconnu) : rien n\'est écarté');
ok(fuelTokenContradiction('PLUG_IN_HYBRID', 'hybrid') === 'hybrid' && fuelTokenContradiction('PLUG_IN_HYBRID', 'phev') === null && fuelTokenContradiction('DIESEL', '') === null, 'jeton d\'observation MI : même règle');

// Puissance lue dans la version La Centrale (libellés réels des observations du 03/12).
const cases: Array<[string, number | null]> = [
  ['2.5 HYBRIDE 222 AWD-I GR SPORT', 222],
  ['1.6 T-GDI 265 HTRAC PLUG-IN N LINE EXECUTIVE BVA6', 265],
  ['1.5 116H 2WD TRAIL', 116],
  ['III (2) 1.2 DUALJET HYBRID PACK', null],
  ['285 BATTERIE 85 PLUS 82 KWH', 285],
  ['340 BATTERIE RS', 340],
  ['2.5 HYBRIDE RECHARGEABLE AWD-I COLLECTION MY23', null],
  ['63 AMG 476 4MATIC+', 476],
  ['1.2 8V 69 LOUNGE', null],
  ['', null],
];
for (const [v, want] of cases) ok(powerFromVersionText(v) === want, `version « ${v} » → ${want ?? 'illisible'}`, powerFromVersionText(v));
ok(powerFromVersionText('220 D 9G-TRONIC') === 220, 'désignation Mercedes lue au-dessus de la vraie (gardée, jamais écartée à tort)');

console.log(`\n${fails === 0 ? 'Tout est bon.' : `${fails} échec(s).`}`);
if (fails) process.exit(1);
