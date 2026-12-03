/**
 * ÉCHANGES DE LA CARTE (03/12, Channing : « les concessions contactées passent à Contacté pendant 3 jours ; une fois
 * ces 3 jours passés, une petite relance possible ; dès qu'on a une réponse, la retrouver dans la carte »).
 *
 * Pur, partagé par la Carte et le worker. L'état d'une fiche se DÉDUIT de ses e-mails (dossier_emails rattachés à la
 * fiche, les deux sens) : rien n'est stocké, rien ne vieillit mal, et les envois d'avant l'upgrade sont déjà dans les
 * bonnes cases.
 *  - contacte   : un e-mail est parti (ou en file) depuis moins de 3 jours, sans réponse depuis ;
 *  - a_relancer : le dernier e-mail parti a plus de 3 jours, sans réponse depuis ;
 *  - repondu    : la fiche a répondu (une vraie réponse, pas une absence) après notre dernier e-mail ;
 *  - rebond     : notre dernier e-mail est revenu (adresse morte) ;
 *  - stop       : la fiche a demandé qu'on ne lui écrive plus ;
 *  - aucun      : jamais contactée depuis la Carte.
 * Une absence (réponse automatique) ne change rien : on attend la vraie réponse. Un anti-spam à clic non plus.
 * Le niveau de relation « Discussion » (relations.ts) reste établi par le fait : elle a répondu.
 */
export const CONTACT_FOLLOWUP_DAYS = 3;

export interface ExchangeMail {
  id: string;
  direction: 'in' | 'out';
  /** 'reponse' | 'absence' | 'rebond' | 'stop' | 'antispam' | null — posé sur les réponses lues par le worker. */
  classification: string | null;
  status: string;
  sent_at: string | null;
  received_at: string | null;
  created_at: string;
}

export type ExchangeState = 'aucun' | 'contacte' | 'a_relancer' | 'repondu' | 'rebond' | 'stop';
export const EXCHANGE_LABEL: Record<ExchangeState, string> = { aucun: '', contacte: 'Contacté', a_relancer: 'À relancer', repondu: 'A répondu', rebond: 'Adresse en erreur', stop: 'Ne plus écrire' };
export const EXCHANGE_HELP: Record<ExchangeState, string> = {
  aucun: 'Jamais contactée depuis la Carte.',
  contacte: `Un e-mail est parti il y a moins de ${CONTACT_FOLLOWUP_DAYS} jours : on lui laisse le temps de répondre.`,
  a_relancer: `Sans réponse depuis plus de ${CONTACT_FOLLOWUP_DAYS} jours : une courte relance, dans le même fil, est la bienvenue.`,
  repondu: 'Elle a répondu : la discussion est en cours, sa réponse est dans la fiche.',
  rebond: 'Notre e-mail est revenu : l\'adresse est morte ou la boîte pleine — à corriger sur la fiche.',
  stop: 'Elle a demandé qu\'on ne lui écrive plus : on respecte.',
};
/** Couleur de la puce : orange = en attente, rouge = à relancer, vert = a répondu, gris = erreur / stop. */
export const EXCHANGE_COLOR: Record<ExchangeState, string> = { aucun: '#94a3b8', contacte: '#f59e0b', a_relancer: '#dc2626', repondu: '#059669', rebond: '#64748b', stop: '#475569' };

const when = (m: ExchangeMail): number => Date.parse(m.direction === 'in' ? (m.received_at ?? m.created_at) : (m.sent_at ?? m.created_at)) || 0;
const isOut = (m: ExchangeMail) => m.direction !== 'in' && m.status !== 'failed';
const isReal = (m: ExchangeMail) => m.direction === 'in' && (m.classification == null || m.classification === 'reponse');

export interface ExchangeSummary { state: ExchangeState; /** Jours depuis le dernier e-mail parti (arrondi vers le bas). */ days: number; lastOutAt: string | null; lastInAt: string | null; outs: number; ins: number }

export function exchangeSummary(mails: ExchangeMail[], now: number = Date.now()): ExchangeSummary {
  const outs = mails.filter(isOut).sort((a, b) => when(a) - when(b));
  const ins = mails.filter((m) => m.direction === 'in').sort((a, b) => when(a) - when(b));
  const lastOut = outs[outs.length - 1] ?? null;
  const lastOutAt = lastOut ? (lastOut.sent_at ?? lastOut.created_at) : null;
  const days = lastOut ? Math.max(0, Math.floor((now - when(lastOut)) / 86_400_000)) : 0;
  const base = { days, lastOutAt, lastInAt: ins.length ? (ins[ins.length - 1].received_at ?? ins[ins.length - 1].created_at) : null, outs: outs.length, ins: ins.length };
  if (ins.some((m) => m.classification === 'stop')) return { state: 'stop', ...base };
  if (!lastOut) return { state: ins.some(isReal) ? 'repondu' : 'aucun', ...base };
  const after = ins.filter((m) => when(m) >= when(lastOut));
  if (after.some(isReal)) return { state: 'repondu', ...base };
  if (after.some((m) => m.classification === 'rebond')) return { state: 'rebond', ...base };
  return { state: days >= CONTACT_FOLLOWUP_DAYS ? 'a_relancer' : 'contacte', ...base };
}

/** La puce : « Contacté · J-2 », « À relancer · J-5 », « A répondu ». */
export function exchangeChip(s: ExchangeSummary): string {
  if (s.state === 'contacte' || s.state === 'a_relancer') return `${EXCHANGE_LABEL[s.state]} · J-${s.days}`;
  return EXCHANGE_LABEL[s.state];
}

/** Lien profond vers une fiche de la Carte (la cloche, les e-mails de rappel). */
export const contactLink = (id: string): string => `/carte?contact=${encodeURIComponent(id)}`;
export function contactIdOf(urlOrSearch: string): string | null {
  const q = urlOrSearch.includes('?') ? urlOrSearch.slice(urlOrSearch.indexOf('?')) : urlOrSearch.startsWith('?') ? urlOrSearch : '';
  const v = new URLSearchParams(q).get('contact');
  return v && /^[0-9a-f-]{8,}$/i.test(v) ? v : null;
}
