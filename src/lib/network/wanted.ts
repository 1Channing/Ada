/**
 * CE QU'UNE FICHE CHERCHE, ET À QUI DIFFUSER UNE OFFRE (04/12, Channing : « des listes de diffusion par marques…
 * demain quand on aura des offres BMW, cela enverra à tous les acheteurs BMW »).
 *
 * Pas de listes à entretenir : la fiche porte « Cherche : BMW, MINI » (wanted_brands) ; null = déduit des marques
 * qu'elle vend (son nom, sa vitrine) — un concessionnaire BMW achète du BMW — jusqu'à ce que l'équipe corrige.
 * L'audience d'une offre = les fiches qui cherchent une de ses marques et ont une adresse de décideur, moins celles
 * qui ont dit « ne plus écrire » ou dont l'adresse est morte. Une fiche écrite depuis peu est proposée décochée.
 * Pur : partagé par la Carte, les Offres et les tests.
 */
import { nameBrands } from '../agents/campaignContacts';
import { CAR_BRANDS } from '../agents/brands';
import type { ExchangeSummary } from './exchanges';

export interface WantedLike { name: string; models: Array<{ brand: string }>; wanted_brands?: string[] | null }

export const normBrand = (b: string): string => b.trim().toUpperCase().normalize('NFD').replace(/\p{M}/gu, '');

/** Les marques qu'elle VEND : son nom (« BMW Reiterer »), sa vitrine (modèles relevés). */
export function soldBrands(c: WantedLike): string[] {
  const out = new Set<string>();
  for (const b of nameBrands(c.name, CAR_BRANDS)) out.add(normBrand(b));
  for (const m of c.models) { const b = normBrand(m.brand); if (b) out.add(b); }
  return [...out];
}

/** Les marques qu'elle CHERCHE : posées sur la fiche, sinon déduites de ce qu'elle vend. */
export const wantedBrands = (c: WantedLike): string[] => (c.wanted_brands ? c.wanted_brands.map(normBrand).filter(Boolean) : soldBrands(c));
export const wantedIsDeduced = (c: WantedLike): boolean => c.wanted_brands == null;

/** Sans nouvel e-mail à une fiche écrite depuis moins de 5 jours, sauf à le cocher exprès. */
export const RECENT_CONTACT_DAYS = 5;

export interface AudienceEntry<C> { c: C; brands: string[]; recent: boolean; excluded: 'stop' | 'rebond' | null }

/** À qui diffuser une offre de ces marques. `hasAddress` dit si la fiche a une adresse de décideur. */
export function audienceFor<C extends WantedLike & { id: string }>(
  contacts: C[], brands: string[], hasAddress: (c: C) => boolean, exchangeOf: (id: string) => ExchangeSummary | undefined, now: number = Date.now(),
): AudienceEntry<C>[] {
  const wanted = new Set(brands.map(normBrand).filter(Boolean));
  if (wanted.size === 0) return [];
  const out: AudienceEntry<C>[] = [];
  for (const c of contacts) {
    const hit = wantedBrands(c).filter((b) => wanted.has(b));
    if (hit.length === 0 || !hasAddress(c)) continue;
    const e = exchangeOf(c.id);
    const excluded = e?.state === 'stop' ? 'stop' : e?.state === 'rebond' ? 'rebond' : null;
    const recent = !!e?.lastOutAt && now - Date.parse(e.lastOutAt) < RECENT_CONTACT_DAYS * 86_400_000;
    out.push({ c, brands: hit, recent, excluded });
  }
  return out.sort((a, b) => a.c.name.localeCompare(b.c.name, 'fr'));
}

/** Les marques d'une sélection de véhicules d'une offre, dans l'ordre d'apparition. */
export function brandsOfVehicles(vehicles: Array<{ brand: string }>): string[] {
  const out: string[] = [];
  for (const v of vehicles) { const b = normBrand(v.brand); if (b && !out.includes(b)) out.push(b); }
  return out;
}

/** Le paragraphe « nos véhicules » d'une diffusion : une ligne par modèle, compte et années ; prix tus (l'offre suit). */
export function vehiclesParagraph(vehicles: Array<{ brand: string; model: string; year: number | null; km: number | null; fuel: string | null }>): string {
  const groups = new Map<string, { n: number; years: Set<number>; kms: number[]; fuels: Set<string> }>();
  const pretty = (s: string) => { const t = s.trim(); return t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t; }; // « ELECTRIQUE » → « Electrique », « iX3 » gardé
  for (const v of vehicles) {
    const brand = normBrand(v.brand);
    const model = v.model.trim();
    // « MINI MINI » : le modèle qui répète la marque ne s'écrit qu'une fois.
    const k = normBrand(model) === brand || normBrand(model).startsWith(`${brand} `) ? model : `${brand} ${model}`.trim();
    const g = groups.get(k) ?? { n: 0, years: new Set(), kms: [], fuels: new Set() };
    g.n++; if (v.year) g.years.add(v.year); if (v.km != null) g.kms.push(v.km); if (v.fuel) g.fuels.add(pretty(v.fuel));
    groups.set(k, g);
  }
  const range = (lo: number, hi: number, unit: string) => (lo === hi ? `${lo.toLocaleString('fr-FR')}${unit}` : `${lo.toLocaleString('fr-FR')}–${hi.toLocaleString('fr-FR')}${unit}`);
  return [...groups.entries()].map(([k, g]) => {
    const years = [...g.years].sort(); const y = years.length ? range(years[0], years[years.length - 1], '').replace(/\s/g, '') : '';
    const km = g.kms.length ? range(Math.min(...g.kms), Math.max(...g.kms), ' km') : '';
    return `• ${g.n} × ${k}${y ? ` · ${y}` : ''}${km ? ` · ${km}` : ''}${g.fuels.size ? ` · ${[...g.fuels].join('/')}` : ''}`;
  }).join('\n');
}
