/**
 * RELEVÉS DE STOCK HEBDOMADAIRES (11/10, décision Channing : « si ce scrape ne
 * coûte pas cher, let's go »).
 *
 * Chaque nuit (3 h Paris), ADA relève à nouveau le stock des concessions de la
 * Carte qui :
 *   - ont une vitrine (website) ET au moins un relevé réussi (site reconnu —
 *     un site inconnu reste à l'initiative d'un humain) ;
 *   - n'ont pas été relevées depuis 6 jours ;
 *   - dont le dernier relevé n'a PAS eu besoin de Zyte (lecture directe =
 *     gratuite ; un site derrière Cloudflare est payant, il reste manuel).
 * Les relevés s'enchaînent un par un (jamais en parallèle avec les études du
 * matin : 3 h, elles partent à 5 h). Bilan en warn → worker_logs.
 */
import { sharedSupabase as supabase } from '../src/lib/supabaseShared';
import { runDealerStock, showcaseKey } from './dealerStock';
import { pageAll } from '../src/lib/pageAll';

// 03/11 (décision Channing) : créneau 1 h Paris, TOUTES les vitrines enregistrées, quotidien par défaut ;
// « weekly » = relevée si plus de 6 jours ; « off » = jamais. Les vitrines jamais lues avec succès partent
// aussi : leur échec est enregistré (boîte à apprendre) pour être corrigé le lendemain.
const TICK_MS = 15 * 60 * 1000;
const RUN_HOUR_PARIS = 1;
const STALE_DAYS = 6;
/** Relevés lus pour savoir qui est dû : 15 jours (hebdomadaires, filet de 8 jours, avertissement Zyte du dernier succès). */
const RUNS_WINDOW_DAYS = 15;
/** VOIES PARALLÈLES (30/11, décision Channing, option 1) : relevés de nuit en même temps sur des sites DIFFÉRENTS. */
const NIGHT_LANES = 3;
let running = false;
let lastDay = '';

// 04/11 (preuve : aucun [DEALER_STOCK_WEEKLY] en base entre 23 h et 7 h, aucun relevé nocturne depuis la mise en
// place) : fr-FR formate « 01 h » → Number() = NaN → l'heure n'était JAMAIS égale à 1. Même bogue déjà corrigé dans
// dailySearches le 27/07 : on ne garde que les chiffres, repli UTC.
const parisHour = () => {
  const raw = new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', hour12: false, timeZone: 'Europe/Paris' }).format(new Date());
  const h = Number(raw.replace(/\D/g, ''));
  return Number.isFinite(h) ? h : new Date().getUTCHours();
};
const parisDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());

type Run = { contact_id: string; started_at: string; status: string; warnings: string[] | null };
type Contact = { id: string; name: string; website: string | null; website2?: string | null; stock_frequency?: string | null };

/** Nuit (0 à 6) d'une vitrine hebdomadaire : empreinte stable de son identifiant (FNV-1a 32 bits, bien mélangée). */
export function weeklySlot(id: string): number {
  let h = 0x811c9dc5;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h % 7;
}
/** Rang (0 à 6) d'un jour « AAAA-MM-JJ » dans la semaine, le même d'une semaine à l'autre. */
export const weekdayIndex = (day: string): number => Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000) % 7;

/** VOIES PARALLÈLES (30/11, Channing : « je suis tes recommandations ») : jusqu'à `lanes` traitements en même temps, mais
 *  JAMAIS deux sur une même clé (l'hôte de la vitrine et celui de la vitrine 2) : la règle des 350 ms par site tient, et les
 *  fiches détail d'un site ne sont jamais lues en parallèle. Une voie sans élément libre attend qu'une autre se libère.
 *  Le passage de nuit durait ≈ 6 h en une seule file (29-30/11 : 506 relevés, 00 h 02 → 05 h 53 UTC). */
export async function runInLanes<T>(items: T[], keysOf: (t: T) => string[], lanes: number, fn: (t: T) => Promise<void>, pauseMs = 500): Promise<void> {
  const queue = [...items];
  const busy = new Set<string>();
  const lane = async (): Promise<void> => {
    while (queue.length) {
      const i = queue.findIndex((t) => keysOf(t).every((k) => !busy.has(k)));
      if (i < 0) { await new Promise((r) => setTimeout(r, pauseMs)); continue; }
      const [t] = queue.splice(i, 1);
      const keys = keysOf(t);
      for (const k of keys) busy.add(k);
      try { await fn(t); } finally { for (const k of keys) busy.delete(k); }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, lanes) }, lane));
}
const hostKey = (u: string | null | undefined): string | null => { try { return u ? new URL(u).hostname.toLowerCase().replace(/^www\./, '') : null; } catch { return null; } };

export async function runWeeklyDealerStocks(force = false): Promise<void> {
  if (running) return;
  running = true;
  try {
    const sb = supabase as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
    // PAR PAGES DE 1 000 (30/11) : PostgREST ne rend jamais plus de 1 000 lignes par requête, quel que soit `.limit()`.
    // L'ancien `.limit(2000)` rendait 1 000 fiches : au-delà (concessions Suzuki d'Europe, plus de 2 000 vitrines), les
    // suivantes n'auraient jamais été relevées ; le `.limit(5000)` des relevés n'en rendait que deux nuits.
    // Colonne stock_frequency absente tant que le SQL du 03/11 n'est pas collé : tout le monde en quotidien.
    const first = await pageAll<Contact>((from, to) => sb.from('network_contacts').select('id,name,website,website2,stock_frequency').not('website', 'is', null).order('id').range(from, to), 50_000);
    const contacts = first.error && /stock_frequency/.test(first.error.message)
      ? (await pageAll<Contact>((from, to) => sb.from('network_contacts').select('id,name,website,website2').not('website', 'is', null).order('id').range(from, to), 50_000)).data
      : first.data;
    if (first.error && !/stock_frequency/.test(first.error.message)) console.warn(`[DEALER_STOCK_WEEKLY] fiches lues en partie (${contacts.length}) : ${first.error.message}`);
    const since = new Date(Date.now() - RUNS_WINDOW_DAYS * 86_400_000).toISOString();
    const { data: runs } = await pageAll<Run>((from, to) => sb.from('network_stock_runs').select('contact_id,started_at,status,warnings').gte('started_at', since)
      .order('started_at', { ascending: false }).order('id', { ascending: false }).range(from, to), 200_000);
    const lastByContact = new Map<string, Run>();
    const lastDoneByContact = new Map<string, Run>();
    for (const r of (runs ?? []) as Run[]) {
      if (!lastByContact.has(r.contact_id)) lastByContact.set(r.contact_id, r);
      if (r.status === 'done' && !lastDoneByContact.has(r.contact_id)) lastDoneByContact.set(r.contact_id, r);
    }
    const cutoff = Date.now() - STALE_DAYS * 86_400_000;
    const due: Contact[] = [];
    const skipped: string[] = [];
    // 05/11 (Channing : « les relevés quotidiens ne se sont pas faits ? ») : la règle « relevée il y a moins de
    // 22 h = déjà faite » sautait toute la nuit dès qu'un rattrapage avait tourné dans la journée (04/11 : rattrapage
    // à 10 h, passage de 1 h → « rien à relever »). Règle de classe : une vitrine est due si son dernier relevé
    // n'a pas commencé AUJOURD'HUI (jour civil de Paris) — le passage de 1 h relit tout, un redémarrage en
    // journée ne relit pas ce qui a déjà été fait le jour même.
    const today = parisDay();
    const dayOf = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(iso));
    for (const c of (contacts ?? []) as Contact[]) {
      if (!c.website || !/^https?:\/\//i.test(c.website)) continue;
      const freq = c.stock_frequency ?? 'daily';
      if (freq === 'off') { skipped.push(`${c.name} (arrêté)`); continue; }
      const done = lastDoneByContact.get(c.id);
      const last = lastByContact.get(c.id);
      if (!force && last) {
        if (dayOf(last.started_at) === today) continue;                                // déjà relevée aujourd'hui (jour Paris)
        if (freq === 'weekly' && Date.parse(last.started_at) > cutoff) continue;      // hebdomadaire : moins de 6 j
      }
      // HEBDOMADAIRE RÉPARTI (30/11) : une vitrine hebdomadaire a SA nuit (empreinte de son identifiant, modulo 7), pour que
      // des centaines de fiches ajoutées le même jour (concessions Suzuki d'Europe) ne tombent pas toutes la même nuit.
      // Filet : relevée quand même si son dernier relevé a plus de 8 jours.
      if (!force && freq === 'weekly' && weeklySlot(c.id) !== weekdayIndex(today) && !(last && Date.parse(last.started_at) < Date.now() - 8 * 86_400_000)) continue;
      if (done && (done.warnings ?? []).some((w) => /Zyte/i.test(w))) { skipped.push(`${c.name} (Zyte, payant)`); continue; }
      due.push(c);
    }
    // VITRINE PARTAGÉE (03/11) : une seule lecture par site, le relevé est recopié sur les fiches sœurs par runDealerStock.
    const seenShowcase = new Set<string>();
    const dueUnique = due.filter((c) => { const k = showcaseKey(c.website) ?? c.id; if (seenShowcase.has(k)) { skipped.push(`${c.name} (même vitrine, relevé partagé)`); return false; } seenShowcase.add(k); return true; });
    due.length = 0; due.push(...dueUnique);
    if (due.length === 0) { console.warn(`[DEALER_STOCK_WEEKLY] rien à relever${skipped.length ? ` · ignorés : ${skipped.join(', ')}` : ''}`); return; }
    console.warn(`[DEALER_STOCK_WEEKLY] ${due.length} concession(s) à relever : ${due.map((c) => c.name).join(', ')}${skipped.length ? ` · ignorés : ${skipped.join(', ')}` : ''}`);
    let ok = 0, ko = 0;
    const t0 = Date.now();
    await runInLanes(due, (c) => [hostKey(c.website), hostKey(c.website2)].filter((k): k is string => !!k), NIGHT_LANES, async (c) => {
      try {
        const s = await runDealerStock(c.id, c.website!, 'ADA (nuit)');
        ok++;
        console.warn(`[DEALER_STOCK_WEEKLY] ${c.name} : ${s.total} véhicules, ${s.newCount} nouveaux, ${s.goneCount} sortis, ${s.priceChanges} prix bougés (${s.provider}, ${s.pages} page(s))`);
      } catch (e) {
        ko++;
        console.warn(`[DEALER_STOCK_WEEKLY] ${c.name} : échec — ${e instanceof Error ? e.message : String(e)}`);
      }
    });
    console.warn(`[DEALER_STOCK_WEEKLY] terminé : ${ok} relevé(s), ${ko} échec(s) en ${Math.round((Date.now() - t0) / 60_000)} min (${NIGHT_LANES} voies, jamais deux sur le même site)`);
  } finally { running = false; }
}

export function startDealerStockScheduler(): void {
  const tick = () => {
    const day = parisDay();
    // Rattrapage (04/11) : si le créneau de 1 h est passé et que rien n'est parti aujourd'hui (redémarrage,
    // déploiement), le passage part maintenant — les vitrines relevées il y a moins de 22 h sont ignorées.
    if (parisHour() < RUN_HOUR_PARIS || lastDay === day) return;
    lastDay = day;
    void runWeeklyDealerStocks();
  };
  setInterval(tick, TICK_MS);
  setTimeout(tick, 120_000);
  console.warn(`[DEALER_STOCK_WEEKLY] ordonnanceur actif (chaque nuit ${RUN_HOUR_PARIS} h Paris, toutes les vitrines : quotidien par défaut, hebdomadaire = ${STALE_DAYS} j, lecture directe seulement)`);
}
