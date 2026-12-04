/** « Cherche » et diffusion par marques (04/12) : marques déduites ou posées, audience d'une offre, paragraphe véhicules. */
import { soldBrands, wantedBrands, wantedIsDeduced, audienceFor, brandsOfVehicles, vehiclesParagraph } from '../src/lib/network/wanted';
import type { ExchangeSummary } from '../src/lib/network/exchanges';
let fails = 0;
const ok = (cond: boolean, what: string, got?: unknown) => { if (cond) console.log(`✓ ${what}`); else { fails++; console.error(`✗ ${what}${got !== undefined ? ` — obtenu : ${JSON.stringify(got)}` : ''}`); } };
const NOW = Date.parse('2026-12-04T12:00:00Z');
const reiterer = { id: 'a', name: 'BMW Reiterer Deutschlandsberg · BMW / MINI (Reiterer)', models: [], email: 'j@x.at' };
const houman = { id: 'b', name: 'Houman Rijmenam · Suzuki / Kia', models: [{ brand: 'Suzuki' }], email: 'h@x.be' };
const posed = { id: 'c', name: 'Garage Dupont', models: [{ brand: 'Peugeot' }], wanted_brands: ['BMW'], email: 'd@x.fr' };
const none = { id: 'd', name: 'Autohaus Müller', models: [{ brand: 'BMW' }], wanted_brands: [], email: 'm@x.de' };
const noMail = { id: 'e', name: 'BMW Nord', models: [], email: '' };
ok(soldBrands(reiterer).includes('BMW') && soldBrands(reiterer).includes('MINI'), 'marques vendues lues dans le nom', soldBrands(reiterer));
ok(wantedIsDeduced(reiterer) && wantedBrands(reiterer).includes('BMW'), 'sans « Cherche » posé : déduit de ce qu\'elle vend');
ok(!wantedIsDeduced(posed) && wantedBrands(posed).join() === 'BMW', 'posé sur la fiche : la liste posée, pas les marques vendues');
ok(wantedBrands(none).length === 0, '« {} » posé = n\'achète rien de connu');
const ex: Record<string, ExchangeSummary> = {
  a: { state: 'contacte', days: 1, lastOutAt: new Date(NOW - 86_400_000).toISOString(), lastInAt: null, outs: 1, ins: 0 },
  c: { state: 'stop', days: 9, lastOutAt: new Date(NOW - 9 * 86_400_000).toISOString(), lastInAt: null, outs: 1, ins: 1 },
};
const aud = audienceFor([reiterer, houman, posed, none, noMail], ['bmw'], (c) => !!c.email, (id) => ex[id], NOW);
ok(aud.map((a) => a.c.id).join() === 'a,c', 'audience BMW : Reiterer (déduit) et Dupont (posé) ; pas Suzuki, pas « {} », pas sans adresse', aud.map((a) => a.c.id));
ok(aud.find((a) => a.c.id === 'a')!.recent && !aud.find((a) => a.c.id === 'c')!.recent, 'écrite hier → proposée décochée (récent)');
ok(aud.find((a) => a.c.id === 'c')!.excluded === 'stop', '« ne plus écrire » → écartée');
ok(audienceFor([reiterer], [], (c) => !!c.email, () => undefined, NOW).length === 0, 'sans marque : personne');
ok(brandsOfVehicles([{ brand: 'bmw' }, { brand: 'BMW' }, { brand: 'Mini' }]).join() === 'BMW,MINI', 'marques d\'une sélection, dédoublonnées');
const p = vehiclesParagraph([{ brand: 'BMW', model: 'iX3', year: 2023, km: 25_000, fuel: 'ELECTRIQUE' }, { brand: 'BMW', model: 'iX3', year: 2024, km: 12_000, fuel: 'ELECTRIQUE' }, { brand: 'BMW', model: 'X1', year: null, km: null, fuel: null }, { brand: 'MINI', model: 'MINI', year: 2022, km: 30_000, fuel: 'Électrique' }]);
ok(/^• 2 × BMW iX3 · 2023–2024 · 12[\s\u202f]000–25[\s\u202f]000 km · Electrique\n• 1 × BMW X1\n• 1 × MINI · 2022 · 30[\s\u202f]000 km · Électrique$/.test(p), 'paragraphe véhicules : par modèle, compte, années, km, énergie ; « MINI MINI » une fois ; un seul km sans tiret', p);
console.log(`\n${fails === 0 ? 'Tout est bon.' : `${fails} échec(s).`}`);
if (fails) process.exit(1);
