/** Lien des rappels vers la négociation (02/12, signalement de Léopold) et mot d'Ada à l'auteur d'un signalement traité. */
import { negotiationLink, negotiationIdOf, reminderLink } from '../src/lib/negotiationLink';
import { feedbackDoneMail } from '../src/lib/feedbackMail';
let fails = 0;
const ok = (cond: boolean, what: string, got?: unknown) => { if (cond) console.log(`✓ ${what}`); else { fails++; console.error(`✗ ${what}${got !== undefined ? ` — obtenu : ${JSON.stringify(got)}` : ''}`); } };
const id = '3f7603da-1111-2222-3333-444444444444';
ok(negotiationLink(id) === `/ventes?nego=${id}`, 'lien = /ventes?nego=<id>');
ok(negotiationIdOf(`/ventes?nego=${id}`) === id && negotiationIdOf(`?nego=${id}&x=1`) === id && negotiationIdOf(`https://ada.mc-export.com/ventes?nego=${id}`) === id, 'identifiant relu depuis un chemin, une requête, une adresse complète');
ok(negotiationIdOf('/ventes') === null && negotiationIdOf('?nego=<script>') === null, 'rien sans paramètre ou avec une valeur douteuse');
ok(reminderLink('/workflow', id) === negotiationLink(id) && reminderLink(null, id) === negotiationLink(id), 'ancien lien /workflow ou lien vide + négociation connue → la négociation');
ok(reminderLink('/carte', id) === '/carte' && reminderLink(null, null) === '/' && reminderLink('https://x.test/a', null) === 'https://x.test/a', 'un autre lien est gardé tel quel');
const m = feedbackDoneMail({ author: 'léopold', kind: 'suggestion', message: 'Je trouverais intéressant que le lien ouvre la Négociation.', created_at: '2026-12-02T12:31:55Z', resolution: 'C\'est en ligne : le lien ouvre la négociation, notes dépliées.', resolved_by: 'Channing' }, 'Léopold');
ok(m.subject === 'ADA : suggestion du 02/12/2026 traitée' && /^Bonjour Léopold,/.test(m.body) && /traitée par Channing/.test(m.body) && /C'est en ligne/.test(m.body) && /— Ada$/.test(m.body), 'mot d\'Ada : objet, prénom, qui a traité, réponse, signature', m);
const n = feedbackDoneMail({ author: 'antoine', kind: 'probleme', message: 'x', created_at: '2026-11-26T08:17:00Z', resolution: null, resolved_by: null }, null);
ok(/^Bonjour antoine,/.test(n.body) && /Ton problème signalé du 26\/11\/2026 dans ADA a été traité :/.test(n.body) && !/\n\n\n/.test(n.body), 'sans prénom ni réponse : nom d\'auteur, texte sans trou');
// 03/12 (Channing : « c'est pas ta suggestion plutôt ? ») : l'accord suit le genre du nom.
ok(/\nTa suggestion du 02\/12\/2026 dans ADA a été traitée/.test(m.body), '« Ta suggestion … traitée »', m.body);
const q = feedbackDoneMail({ author: 'x', kind: 'question', message: 'x', created_at: '2026-12-03T08:00:00Z', resolution: null, resolved_by: null }, null);
ok(/\nTa question du 03\/12\/2026 dans ADA a été traitée :/.test(q.body) && q.subject.endsWith('traitée'), '« Ta question … traitée »', q);
console.log(`\n${fails === 0 ? 'Tout est bon.' : `${fails} échec(s).`}`);
if (fails) process.exit(1);
