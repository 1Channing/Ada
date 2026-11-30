/**
 * CARTE EUROPE DU RÉSEAU — lectures/écritures des contacts (07/09/2026).
 * Tables network_contacts / network_contact_models (migration 20260907180000).
 * Lecture pour toute l'équipe ; écriture réservée aux comptes portant le
 * droit « carte:edition » (la politique RLS lit le même droit — un compte
 * sans droit voit ses écritures refusées par la base, pas seulement par
 * l'écran). Temps réel : la carte suit les modifications des autres.
 */
import { RELATION_LEVELS, RELATION_LEVEL_LABEL, RELATION_LEVEL_HELP, relationLevelOf } from '../lib/network/relations';
import { supabase } from '../lib/supabase';
import { brandKey, canonKey } from './marketData';
import { capped } from './capacity';
import { pageAll } from '../lib/pageAll';

// 07/11 (Channing) : « dissocier loueur et leasing » — Hertz, Europcar… sont des loueurs ; Leasys, Agilauto, Ayvens… du leasing.
export type ContactKind = 'concession' | 'loueur' | 'leasing' | 'flotte' | 'trader' | 'convoyeur' | 'autre';
export type ContactRole = 'vendeur' | 'acheteur' | 'les_deux';

export interface NetworkContact {
  id: string;
  name: string;
  kind: ContactKind;
  role: ContactRole;
  country: string;
  city: string | null;
  lat: number | null;
  lng: number | null;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  /** SECONDE VITRINE (12/11, Channing : « les concessions ont plusieurs vitrines, ici des utilitaires ») : lue avec la
   *  première à chaque relevé, véhicules cumulés. Absente tant que le SQL du 12/11 n'est pas collé. */
  website2?: string | null;
  relation: string;
  vehicle_types: string;
  monthly_volume: string;
  opportunity: string;
  margin: string;
  reliability: string;
  comment: string;
  notes: string;
  market_share: number | null;
  stock_total: number | null;
  /** Relevé automatique de la vitrine (03/11) : quotidien (défaut), hebdomadaire ou arrêté. Absent tant que le SQL du 03/11 n'est pas collé. */
  stock_frequency?: 'daily' | 'weekly' | 'off';
  /** VITRINE NON LISIBLE (09/11 soir, Channing : « un petit signal sur la fiche quand on ne peut pas apprendre une
   *  vitrine ») : la raison, en clair ; null = lisible ou pas encore jugée. Absent tant que le SQL du 09/11 n'est pas collé. */
  showcase_unreadable?: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  models: NetworkContactModel[];
  /** Interlocuteurs EN PLUS du contact principal (08/10, signalement Achille). Absent tant que le SQL du 08/10 n'est pas collé. */
  people?: NetworkContactPerson[];
  /** D'où vient le contact (16/10) : saisi par l'équipe, ou ajouté par Ada / Dana (badge « IA »). Absent tant que le SQL du 16/10 n'est pas collé. */
  source?: ContactSource;
  ai_added_at?: string | null;
}

export type ContactSource = 'manuel' | 'ada' | 'dana';
/** Contact ajouté par une agente IA (Ada : acheteurs, Dana : vendeurs). */
export const isAiContact = (c: { source?: ContactSource }) => c.source === 'ada' || c.source === 'dana';
export const AI_SOURCE_LABEL: Record<'ada' | 'dana', string> = { ada: 'IA · Ada', dana: 'IA · Dana' };

/** Une personne de la fiche. note / added_by / added_at (27/11) : ce que l'équipe sait d'elle (« décisionnaire achats VO, vu au
 *  téléphone ») et qui l'a ajoutée — relu par les agentes (mémoire d'équipe) quand elles complètent une fiche. */
export interface NetworkContactPerson { name: string; role: string; phone: string; email: string; note?: string; added_by?: string; added_at?: string }

export interface NetworkContactModel {
  id: string;
  contact_id: string;
  brand: string;
  model: string;
  qty: number | null;
  note: string;
}

export const KIND_LABEL: Record<ContactKind, string> = {
  concession: 'Concession', loueur: 'Loueur', leasing: 'Leasing', flotte: 'Flotte', trader: 'Trader', convoyeur: 'Convoyeur', autre: 'Autre',
};
export const ROLE_LABEL: Record<ContactRole, string> = {
  vendeur: 'Vendeur', acheteur: 'Acheteur', les_deux: 'Acheteur & vendeur',
};
/** NIVEAUX DE RELATION (23/11, Channing : « des noms parlants, qu'on sache ce qu'on coche ») — définis et calculés dans
 *  src/lib/network/relations.ts ; les anciens mots (chaud, tiède, froid, nouveau) restent lisibles jusqu'au classement. */
export const RELATION_SUGGESTIONS: string[] = [...RELATION_LEVELS];
export const RELATION_LABEL: Record<string, string> = { ...RELATION_LEVEL_LABEL, froid: 'Froid', tiede: 'Tiède', chaud: 'Chaud', nouveau: 'Nouveau' };
export const RELATION_HELP: Record<string, string> = { ...RELATION_LEVEL_HELP };
export { relationLevelOf };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any;

/** Fil le plus récent d'une agente rattaché à la fiche (23/11) : le raccourci « Fil Dana » de la Carte. */
export async function latestAgentThread(contactId: string): Promise<{ id: string; agent: string } | null> {
  const { data } = await sb.from('agent_threads').select('id, agent, last_message_at').eq('network_contact_id', contactId)
    .order('last_message_at', { ascending: false, nullsFirst: false }).limit(1);
  const t = (data ?? [])[0] as { id: string; agent: string } | undefined;
  return t ? { id: t.id, agent: t.agent } : null;
}

export async function loadNetwork(): Promise<{ contacts: NetworkContact[]; error: string | null }> {
  // PAR PAGES DE 1 000 (30/11) : PostgREST ne rend jamais plus de 1 000 lignes par requête, quel que soit `.limit()`.
  // L'ancien `.limit(5000)` aurait caché en silence les fiches au-delà de la 1 000ᵉ (ordre alphabétique) dès que la Carte
  // les dépasse (concessions Suzuki d'Europe : 676 fiches → plus de 2 000).
  const [{ data: c, error: e1 }, { data: m, error: e2 }] = await Promise.all([
    pageAll<Omit<NetworkContact, 'models'>>((from, to) => sb.from('network_contacts').select('*').order('name').order('id').range(from, to), 20_000),
    pageAll<NetworkContactModel>((from, to) => sb.from('network_contact_models').select('*').order('id').range(from, to), 20_000),
  ]);
  if (e1) return { contacts: [], error: e1.message as string };
  const models = capped(m, 20000, 'carte.modeles', 'La carte lit 20 000 lignes marques/modèles au plus : des marques peuvent manquer sur des contacts.');
  const byContact = new Map<string, NetworkContactModel[]>();
  for (const row of models) (byContact.get(row.contact_id) ?? byContact.set(row.contact_id, []).get(row.contact_id)!).push(row);
  const contacts = capped(c, 20000, 'carte.contacts', 'La carte lit 20 000 contacts au plus : des contacts peuvent manquer.')
    .map((row) => ({ ...row, models: (byContact.get(row.id) ?? []).sort((a, b) => (b.qty ?? 0) - (a.qty ?? 0) || a.brand.localeCompare(b.brand)) }));
  return { contacts, error: e2 ? (e2.message as string) : null };
}

export type ContactInput = Omit<NetworkContact, 'id' | 'created_by' | 'created_at' | 'updated_at' | 'models'> & { id?: string };

export async function saveContact(input: ContactInput, userId: string | null): Promise<{ id: string | null; error: string | null }> {
  const row: Record<string, unknown> = { ...input, created_by: input.id ? undefined : userId };
  if (row.created_by === undefined) delete row.created_by;
  // Interlocuteurs : lignes vides retirées ; colonne absente (SQL du 08/10 pas
  // collé) → on enregistre sans eux et on le dit.
  if (Array.isArray(row.people)) row.people = (row.people as NetworkContactPerson[]).map((p) => ({ name: (p.name ?? '').trim(), role: (p.role ?? '').trim(), phone: (p.phone ?? '').trim(), email: (p.email ?? '').trim(), ...((p.note ?? '').trim() ? { note: (p.note ?? '').trim() } : {}), ...(p.added_by ? { added_by: p.added_by } : {}), ...(p.added_at ? { added_at: p.added_at } : {}) })).filter((p) => p.name || p.phone || p.email);
  let { data, error } = await sb.from('network_contacts').upsert(row, { onConflict: 'id' }).select('id').maybeSingle();
  let peopleDropped = false;
  if (error && /people/.test(error.message) && /column|schema cache/i.test(error.message)) {
    delete row.people; peopleDropped = true;
    ({ data, error } = await sb.from('network_contacts').upsert(row, { onConflict: 'id' }).select('id').maybeSingle());
  }
  // Fréquence de relevé (03/11) : colonne absente tant que le SQL n'est pas collé → enregistré sans.
  if (error && /stock_frequency/.test(error.message) && /column|schema cache/i.test(error.message)) {
    delete row.stock_frequency;
    ({ data, error } = await sb.from('network_contacts').upsert(row, { onConflict: 'id' }).select('id').maybeSingle());
  }
  // Seconde vitrine (12/11) : même règle.
  let website2Dropped = false;
  if (error && /website2/.test(error.message) && /column|schema cache/i.test(error.message)) {
    delete row.website2; website2Dropped = true;
    ({ data, error } = await sb.from('network_contacts').upsert(row, { onConflict: 'id' }).select('id').maybeSingle());
  }
  if (!error && website2Dropped && (input.website2 ?? '').trim()) return { id: (data?.id as string) ?? null, error: 'Enregistré sans la seconde vitrine : SQL du 12/11 (website2) à coller.' };
  if (error) return { id: null, error: frenchDbError(error.message) };
  if (peopleDropped && Array.isArray(input.people) && input.people.length) return { id: (data?.id as string) ?? null, error: 'Enregistré sans les interlocuteurs supplémentaires : SQL du 08/10 (network_contacts.people) à coller.' };
  if (!data?.id) return { id: null, error: 'Écriture refusée par la base (droit « Carte du réseau · édition » manquant ?).' };
  return { id: data.id as string, error: null };
}

export async function deleteContact(id: string): Promise<string | null> {
  const { data, error } = await sb.from('network_contacts').delete().eq('id', id).select('id');
  if (error) return frenchDbError(error.message);
  if (!data?.length) return 'Suppression refusée par la base (droit « Carte du réseau · édition » manquant ?).';
  return null;
}

export async function moveContact(id: string, lat: number, lng: number): Promise<string | null> {
  const { data, error } = await sb.from('network_contacts').update({ lat, lng }).eq('id', id).select('id');
  if (error) return frenchDbError(error.message);
  if (!data?.length) return 'Déplacement refusé par la base (droit « Carte du réseau · édition » manquant ?).';
  return null;
}

/** Remplace la liste marques/modèles d'un contact (diff minimal). */
export async function saveContactModels(contactId: string, models: Array<{ brand: string; model: string; qty: number | null; note: string }>): Promise<string | null> {
  const clean = models
    .map((m) => ({ contact_id: contactId, brand: m.brand.trim().toUpperCase(), model: m.model.trim().toUpperCase(), qty: m.qty, note: m.note.trim() }))
    .filter((m) => m.brand);
  const { data: existing, error: e0 } = await sb.from('network_contact_models').select('id, brand, model').eq('contact_id', contactId);
  if (e0) return frenchDbError(e0.message);
  const keep = new Set(clean.map((m) => `${m.brand}|${m.model}`));
  const toDelete = ((existing ?? []) as Array<{ id: string; brand: string; model: string }>).filter((e) => !keep.has(`${e.brand}|${e.model}`)).map((e) => e.id);
  if (toDelete.length) {
    const { error } = await sb.from('network_contact_models').delete().in('id', toDelete);
    if (error) return frenchDbError(error.message);
  }
  if (clean.length) {
    const { error } = await sb.from('network_contact_models').upsert(clean, { onConflict: 'contact_id,brand,model' });
    if (error) return frenchDbError(error.message);
  }
  return null;
}

/** Abonnement temps réel — renvoie la fonction de désabonnement. */
export function subscribeNetwork(onChange: () => void): () => void {
  const ch = supabase.channel('network:live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'network_contacts' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'network_contact_models' }, onChange)
    .subscribe();
  return () => { void supabase.removeChannel(ch); };
}

/** Un contact suit-il ce modèle (ou cette marque) ? Clés canoniques du MI. */
export function contactMatchesQuery(c: NetworkContact, q: string): boolean {
  const k = canonKey(q);
  if (!k) return true;
  const hay = canonKey(`${c.name} ${c.contact_name ?? ''} ${c.city ?? ''} ${c.vehicle_types} ${c.comment} ${c.notes}`);
  if (hay.includes(k)) return true;
  return c.models.some((m) => brandKey(m.brand).includes(brandKey(q)) && brandKey(q).length >= 2 || canonKey(`${m.brand} ${m.model}`).includes(k) || (m.model && canonKey(m.model).includes(k)));
}

function frenchDbError(msg: string): string {
  if (/row-level security|permission denied/i.test(msg)) return 'Refusé par la base : ce compte n’a pas le droit « Carte du réseau · édition ».';
  if (/does not exist|schema cache/i.test(msg)) return `Table absente — la migration 20260907180000 est-elle collée ? (${msg})`;
  return msg;
}

/** Fréquence du relevé automatique de la vitrine (03/11) : quotidien / hebdomadaire / arrêté. Colonne absente = dit. */
export async function setStockFrequency(contactId: string, freq: 'daily' | 'weekly' | 'off'): Promise<string | null> {
  const { error } = await sb.from('network_contacts').update({ stock_frequency: freq }).eq('id', contactId);
  if (!error) return null;
  return /stock_frequency/.test(error.message) ? 'SQL du 03/11 (stock_frequence) à coller pour régler la fréquence.' : error.message;
}
