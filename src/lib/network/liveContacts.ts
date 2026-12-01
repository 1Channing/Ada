/**
 * CARTE EN TEMPS RÉEL, FICHE PAR FICHE (01/12, Channing : « fais le correctif que tu proposes »). Avant, chaque changement
 * d'une fiche (le worker en touche une par relevé fini) faisait relire TOUTE la Carte : 3,9 Mo, des centaines de fois par
 * nuit et par onglet ouvert. Ici, la fusion des changements reçus dans la liste affichée — pure, testée dans
 * test/carte-relations.test.ts.
 */
import type { NetworkContact, NetworkContactModel } from '../../services/network';

/** Ligne relue → champs de la fiche, sans les notes (gardées à part : la liste est lue sans elles) ni les marques (autre
 *  table). Notes absentes de la ligne → `notes` undefined : on n'y touche pas. */
export function patchFromRow(row: Record<string, unknown>): { patch: Partial<NetworkContact>; notes?: string } {
  const patch: Record<string, unknown> = { ...row };
  delete patch.notes;
  delete patch.models;
  if (!('notes' in row)) return { patch: patch as Partial<NetworkContact> };
  return { patch: patch as Partial<NetworkContact>, notes: typeof row.notes === 'string' ? row.notes : '' };
}

const nameOrder = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

/** Fiche relue en entier ; sans `models`, elle garde ses marques (relues à part quand elles changent). */
export type ContactRow = Omit<NetworkContact, 'models'> & { models?: NetworkContactModel[] };

/** Fiches changées : `patches` pose des champs (null = fiche supprimée) ; `rows` sont des fiches relues en entier —
 *  remplacées si présentes, sinon rangées à leur place par nom (la liste suit l'ordre alphabétique). Rien de changé → la
 *  même liste (pas de rendu inutile) ; les fiches non touchées restent les mêmes objets (lignes mémoïsées). */
export function mergeContacts(prev: NetworkContact[], patches: Map<string, Partial<NetworkContact> | null>, rows: ContactRow[]): NetworkContact[] {
  if (!patches.size && !rows.length) return prev;
  const full = new Map(rows.map((r) => [r.id, r]));
  let changed = false;
  const next: NetworkContact[] = [];
  for (const c of prev) {
    const f = full.get(c.id);
    if (f) { next.push({ ...f, models: f.models ?? c.models }); full.delete(c.id); changed = true; continue; }
    const p = patches.get(c.id);
    if (p === undefined) { next.push(c); continue; }
    changed = true;
    if (p !== null) next.push({ ...c, ...p, id: c.id, models: c.models });
  }
  for (const r of full.values()) {
    let lo = 0, hi = next.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (nameOrder.compare(next[mid].name, r.name) <= 0) lo = mid + 1; else hi = mid; }
    next.splice(lo, 0, { ...r, models: r.models ?? [] });
    changed = true;
  }
  return changed ? next : prev;
}

/** Notes reçues → notes gardées : celles des fiches déjà gardées (fiche ouverte, recherche), ou toutes une fois toutes
 *  lues (première recherche). Rien de changé → la même table. */
export function mergeNotes(kept: Map<string, string>, received: Map<string, string>, keepAll: boolean): Map<string, string> {
  let next: Map<string, string> | null = null;
  for (const [id, v] of received) {
    if (!keepAll && !kept.has(id)) continue;
    if (kept.get(id) === v) continue;
    (next ??= new Map(kept)).set(id, v);
  }
  return next ?? kept;
}
