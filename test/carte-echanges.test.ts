/** États des échanges de la Carte (03/12) : Contacté 3 jours, À relancer, A répondu, rebond, stop ; lien profond vers une fiche. */
import { exchangeSummary, exchangeChip, contactLink, contactIdOf, type ExchangeMail } from '../src/lib/network/exchanges';
let fails = 0;
const ok = (cond: boolean, what: string, got?: unknown) => { if (cond) console.log(`✓ ${what}`); else { fails++; console.error(`✗ ${what}${got !== undefined ? ` — obtenu : ${JSON.stringify(got)}` : ''}`); } };
const NOW = Date.parse('2026-12-03T10:00:00Z');
const d = (daysAgo: number, h = 0) => new Date(NOW - daysAgo * 86_400_000 - h * 3_600_000).toISOString();
const out = (daysAgo: number, status = 'sent'): ExchangeMail => ({ id: `o${daysAgo}`, direction: 'out', classification: null, status, sent_at: status === 'sent' ? d(daysAgo) : null, received_at: null, created_at: d(daysAgo) });
const inn = (daysAgo: number, classification: string | null = 'reponse'): ExchangeMail => ({ id: `i${daysAgo}`, direction: 'in', classification, status: 'received', sent_at: null, received_at: d(daysAgo), created_at: d(daysAgo) });

ok(exchangeSummary([], NOW).state === 'aucun', 'sans e-mail : aucun');
ok(exchangeSummary([out(1)], NOW).state === 'contacte' && exchangeChip(exchangeSummary([out(1)], NOW)) === 'Contacté · J-1', 'envoyé hier : Contacté · J-1');
ok(exchangeSummary([out(0, 'queued')], NOW).state === 'contacte', 'en file : déjà Contacté');
ok(exchangeSummary([out(2, 'failed')], NOW).state === 'aucun', 'un envoi en échec ne compte pas');
ok(exchangeSummary([out(3)], NOW).state === 'a_relancer' && exchangeChip(exchangeSummary([out(3)], NOW)) === 'À relancer · J-3', 'trois jours pleins sans réponse : À relancer');
ok(exchangeSummary([out(2, 'sent'), out(5)], NOW).state === 'contacte', 'relancé avant-hier : de nouveau Contacté');
ok(exchangeSummary([out(5), inn(4)], NOW).state === 'repondu', 'réponse après l\'envoi : A répondu');
ok(exchangeSummary([out(5), inn(4, 'absence')], NOW).state === 'a_relancer', 'une absence ne vaut pas réponse');
ok(exchangeSummary([out(5), inn(4, 'rebond')], NOW).state === 'rebond', 'un rebond : adresse en erreur');
ok(exchangeSummary([out(5), inn(4, 'stop')], NOW).state === 'stop' && exchangeSummary([out(5), inn(4, 'stop'), out(1)], NOW).state === 'stop', 'une demande d\'arrêt l\'emporte, même après un nouvel envoi');
ok(exchangeSummary([inn(10), out(1)], NOW).state === 'contacte', 'réponse ancienne puis nouvel envoi : Contacté (on attend la suite)');
const s = exchangeSummary([out(6), inn(5), out(1)], NOW);
ok(s.outs === 2 && s.ins === 1 && s.days === 1, 'compteurs et jours depuis le dernier envoi', s);
ok(contactLink('abc12345-1') === '/carte?contact=abc12345-1' && contactIdOf('/carte?contact=abc12345-1') === 'abc12345-1' && contactIdOf('?x=1') === null && contactIdOf('?contact=<b>') === null, 'lien profond vers une fiche');
console.log(`\n${fails === 0 ? 'Tout est bon.' : `${fails} échec(s).`}`);
if (fails) process.exit(1);
