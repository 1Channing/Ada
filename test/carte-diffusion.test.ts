/** « Cherche » et diffusion par marques (04/12) : marques déduites ou posées, audience d'une offre, paragraphe véhicules. */
import { soldBrands, wantedBrands, wantedIsDeduced, audienceFor, brandsOfVehicles, vehiclesParagraph } from '../src/lib/network/wanted';
import type { ExchangeSummary } from '../src/lib/network/exchanges';
import { directRecipient, defaultRecipient, recipientFirstName } from '../src/lib/network/recipients';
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
// Décideur nommé seulement (04/12) : acheteur / responsable nommé à son adresse ; jamais info@ ni un vendeur.
const generic = { name: 'Autohaus Grundmeier', contact_name: null, email: 'grundmeier@suzuki-handel.de', people: [] };
const josip = { name: 'BMW Reiterer', contact_name: null, email: 'office@reiterer.at', people: [{ name: 'Josip Jelica', role: 'Gebrauchtwagenmanager', phone: '', email: 'josip.jelica@reiterer.bmw.at' }] };
const buyer = { name: 'Amplitude Auto Troyes', contact_name: 'Fabien Lonchampt — acheteur VO', email: 'f.lonchampt@amplitude.fr', people: [] };
const seller = { name: 'Garage X', contact_name: 'Marc — vendeur', email: 'marc@x.fr', people: [] };
ok(directRecipient(generic) === null && directRecipient(seller) === null, 'adresse générale ou vendeur : pas de décideur → hors diffusion');
ok(directRecipient(josip)?.email === 'josip.jelica@reiterer.bmw.at' && directRecipient(josip)?.role === 'responsable', 'manager nommé à son adresse → décideur', directRecipient(josip));
ok(directRecipient(buyer)?.role === 'acheteur', 'acheteur VO nommé sur l\'adresse principale → décideur', directRecipient(buyer));
// 05/12 : l'adresse de la fiche n'est celle du contact que si c'est la sienne (son nom, prenom.nom@, ses initiales) ;
// une adresse d'agence ou de service n'en fait pas un décideur joignable, et la relance n'y salue personne par son prénom.
const ekris = { name: 'Ekris Nijkerk', contact_name: 'Robert van der Hoek — acheteur VO du groupe « International Purchasing Manager »', email: 'nijkerk@ekris.nl', people: [{ name: 'Henk van Lindenberg', role: 'vestigingsdirecteur (directeur du site)', email: 'henk.vanlindenberg@ekris.nl' }] };
const ekrisSeul = { ...ekris, people: [] };
ok(directRecipient(ekris)?.email === 'henk.vanlindenberg@ekris.nl' && directRecipient(ekris)?.role === 'responsable', 'Ekris : le directeur du site à son adresse, pas l\'acheteur du groupe à l\'adresse de l\'agence', directRecipient(ekris));
ok(directRecipient(ekrisSeul) === null, 'adresse d\'agence seule (nijkerk@) : pas de décideur → hors diffusion', directRecipient(ekrisSeul));
ok(defaultRecipient(ekrisSeul)?.generic === true && recipientFirstName(defaultRecipient(ekrisSeul)) === '', 'relance à l\'adresse d\'agence : marquée générale, sans prénom (« Beste, »)', defaultRecipient(ekrisSeul));
ok(directRecipient({ name: 'Mengelers Suzuki', contact_name: 'Kenny Konings — responsable occasions', email: 'verkoopsuzukiheerlen@mengelers.nl', people: [] }) === null, 'adresse de service (verkoopsuzukiheerlen@) : pas la sienne');
ok(directRecipient({ name: 'RSA Bil Oslo', contact_name: 'Tommy Vindheim — responsable VO', email: 'tore.fjellheim@rsabil.no', people: [] }) === null, 'l\'adresse nominative de quelqu\'un d\'autre : pas la sienne');
ok(directRecipient({ name: 'X', contact_name: 'Torben Pedersen — chef des ventes VO', email: 'tp@x.dk', people: [] })?.email === 'tp@x.dk', 'ses initiales (tp@ pour Torben Pedersen) : son adresse');
ok(directRecipient({ name: 'X', contact_name: 'Robert van der Hoek — directeur', email: 'rvdh@x.nl', people: [] })?.name === 'Robert van der Hoek', 'initiales avec particules (rvdh@) : son adresse');
ok(directRecipient({ name: 'X', contact_name: 'Kovács Gábor — responsable VO', email: 'kg@x.hu', people: [] })?.role === 'responsable', 'nom de famille d\'abord (kg@ pour Kovács Gábor) : son adresse');
console.log(`\n${fails === 0 ? 'Tout est bon.' : `${fails} échec(s).`}`);
if (fails) process.exit(1);
