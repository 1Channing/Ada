/**
 * À QUI ÉCRIT-ON SUR UNE FICHE ? (27/11, Channing : « dans les relances, les adresses sélectionnées ne sont pas
 * celles des contacts prospects, les acheteurs ; il faut sélectionner les mails des personnes décisionnaires »).
 *
 * Une fiche porte une adresse générale (email : souvent info@…) et des personnes (people, avec leur rôle et parfois
 * leur adresse). Pour une relance, on écrit au DÉCISIONNAIRE : l'acheteur VO d'abord, puis le responsable VO ou la
 * direction, puis l'interlocuteur principal de la fiche ; l'adresse générale sert de repli ; un vendeur VO n'est
 * jamais choisi d'office (il ne décide pas des achats) — on peut toujours le choisir à la main. Pur, sans réseau.
 *
 * 05/12 : l'interlocuteur principal n'est rattaché à l'adresse de la fiche que si c'est la sienne (ownAddress) ; une
 * adresse d'agence ou de service reste une adresse générale, sans nom ni rôle (Ekris : « Robert van der Hoek », directeur
 * du groupe, était salué et compté comme décideur à nijkerk@ekris.nl, alors que le directeur du site a sa propre adresse).
 */
import { contactRoleOf, ROLE_RANK, ROLE_LABEL, splitContactName, type ContactRole } from '../agents/campaignContacts';
import { addressKind } from '../agents/qualification';

export interface PersonLike { name?: string | null; role?: string | null; email?: string | null; phone?: string | null; note?: string | null }
export interface ContactLike { contact_name: string | null; email: string | null; people?: PersonLike[] | null }

export interface RecipientOption {
  /** 'main' (l'adresse de la fiche) ou 'p<i>' (une personne). */
  key: string;
  email: string;
  /** Le nom de la personne (null pour une adresse générale sans nom). */
  name: string | null;
  role: ContactRole;
  roleText: string | null;
  /** Ce qu'on affiche : « Arjan den Toonder · acheteur VO — arjan@… ». */
  label: string;
  /** L'adresse générale de la fiche (info@, contact@…) ou l'interlocuteur principal. */
  main: boolean;
  generic: boolean;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GENERIC = /^(info|contact|kontakt|verkoop|verkauf|sales|vente|ventes|office|mail|post|hello|admin|service|occasions?|used|vo|bil|salg|myynti|info-?[a-z]*)@/i;
const roleOf = (name: string | null, role: string | null): ContactRole => contactRoleOf({ contact_name: role?.trim() ? `${name ?? ''} — ${role.trim()}` : (name ?? '') });
const PARTICLES = new Set(['van', 'von', 'der', 'den', 'de', 'du', 'la', 'le', 'des', 'les', 'di', 'da', 'del', 'ten', 'ter', 'op', 'het', 'zu', 'af']);
const plain = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Les initiales possibles d'un nom : « Torben Pedersen » → tp (pt, nom d'abord) ; « Robert van der Hoek » → rvdh, rh. */
function initialsOf(person: string): Set<string> {
  const words = plain(person).split(/[^a-z]+/).filter(Boolean);
  const core = words.filter((w) => !PARTICLES.has(w)).map((w) => w[0]).join('');
  return new Set([words.map((w) => w[0]).join(''), core, [...core].reverse().join('')].filter((x) => x.length >= 2));
}

/** L'ADRESSE EST-ELLE LA SIENNE ? (05/12) Son nom dedans (« f.lonchampt@ »), « prenom.nom@ », ou ses initiales (« tp@ » pour
 *  Torben Pedersen) ; pas une adresse d'agence ou de service (« nijkerk@ » pour Robert van der Hoek, « verkoopsuzukiheerlen@ »). */
export function ownAddress(email: string, person: string): boolean {
  if (addressKind(email.trim().toLowerCase(), null, person) === 'personne') return true;
  const local = plain(email.split('@')[0] ?? '').replace(/[^a-z]/g, '');
  return local.length >= 2 && local.length <= 4 && initialsOf(person).has(local);
}

/** Toutes les adresses où l'on peut écrire sur cette fiche, dédoublonnées, la meilleure d'abord. */
export function recipientOptions(c: ContactLike): RecipientOption[] {
  const out: RecipientOption[] = [];
  const seen = new Set<string>();
  const push = (o: RecipientOption) => { const k = o.email.toLowerCase(); if (!EMAIL.test(o.email) || seen.has(k)) return; seen.add(k); out.push(o); };
  (c.people ?? []).forEach((p, i) => {
    const email = (p.email ?? '').trim();
    if (!email) return;
    const name = (p.name ?? '').trim() || null;
    const role = roleOf(name, p.role ?? null);
    push({ key: `p${i}`, email, name, role, roleText: (p.role ?? '').trim() || null, label: `${name ?? email} · ${ROLE_LABEL[role]}${name ? ` — ${email}` : ''}`, main: false, generic: GENERIC.test(email) });
  });
  const mainEmail = (c.email ?? '').trim();
  if (mainEmail) {
    const { person, role: roleText } = splitContactName(c.contact_name);
    // L'interlocuteur n'est salué et compté comme décideur à cette adresse que si elle est la sienne (05/12).
    const own = !!person && !GENERIC.test(mainEmail) && ownAddress(mainEmail, person);
    const role = own ? contactRoleOf({ contact_name: c.contact_name }) : 'inconnu';
    push({ key: 'main', email: mainEmail, name: own ? person : null, role, roleText: own ? roleText : null, label: own ? `${person} · ${ROLE_LABEL[role]} — ${mainEmail}` : `Adresse générale — ${mainEmail}`, main: true, generic: !own });
  }
  return out.sort((a, b) => rank(a) - rank(b));
}

/** LE DÉCIDEUR NOMMÉ (04/12, Channing : « les diffusions ne doivent concerner que les prospects et partenaires dont nous
 *  avons le contact précis — responsable VO, acheteur VO, manager — pas juste un mail général ») : une personne nommée,
 *  acheteur ou responsable, à une adresse qui n'est pas générale. Null sinon : la fiche n'entre pas dans une diffusion. */
export function directRecipient(c: ContactLike): RecipientOption | null {
  return recipientOptions(c).find((o) => !!o.name && !o.generic && (o.role === 'acheteur' || o.role === 'responsable')) ?? null;
}

/** Ordre de préférence : acheteur, responsable, interlocuteur principal nommé, personne au rôle inconnu, adresse générale, vendeur. */
function rank(o: RecipientOption): number {
  if (o.role === 'acheteur') return 0;
  if (o.role === 'responsable') return 1;
  if (o.main && !o.generic) return 2;
  if (o.role === 'inconnu' && !o.generic) return 3;
  if (o.generic) return 4;
  return 5 + ROLE_RANK[o.role];
}

/** Le destinataire proposé d'office : jamais un vendeur VO quand une autre adresse existe. */
export function defaultRecipient(c: ContactLike): RecipientOption | null {
  const opts = recipientOptions(c);
  if (opts.length === 0) return null;
  const nonSeller = opts.find((o) => o.role !== 'vendeur');
  return nonSeller ?? opts[0];
}

/** Le prénom à mettre dans « Bonjour {prenom} » : celui de la personne choisie, sinon rien. */
export function recipientFirstName(o: RecipientOption | null): string {
  return (o?.name ?? '').trim().split(/\s+/)[0] || '';
}
