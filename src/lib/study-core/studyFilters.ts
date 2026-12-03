/**
 * GARDE-FOUS STRUCTURÉS DES ÉTUDES (03/12, constat Channing : un RAV4 2.5
 * HYBRIDE 222 ch, non rechargeable, ressorti de l'étude « RAV4 GR SPORT PHEV
 * 2024 » posée à ≥ 290 ch). Preuve du jour (observations MI 06:25) : La
 * Centrale a servi les 41 RAV4 2024 de la famille hybride (30 simples + 11
 * rechargeables) pour une URL energies=plug_hyb&powerDINMin=290&versions=gr
 * sport — trois paramètres ignorés par le site — et ne porte aucune puissance
 * structurée sur ses cartes (power_din null sur 400/400 observations).
 *
 * Règle, la même que la boîte et la carrosserie : un site peut ignorer un
 * paramètre d'URL, l'étude garantit le critère elle-même. Une valeur
 * STRUCTURÉE contraire écarte ; une valeur absente est conservée (fail-open).
 */
import { canonicalizeFuel, refineFuelToken, type FuelToken } from './ingestion';

/** Critère ADA (formulaire d'étude) → jeton carburant canonique des observations MI. */
export const CRITERIA_TO_TOKEN: Record<string, FuelToken> = {
  ELECTRIQUE: 'electric', ESSENCE: 'petrol', DIESEL: 'diesel',
  HYBRIDE: 'hybrid', PLUG_IN_HYBRID: 'phev', GPL: 'lpg',
};

/** Ce qu'un critère accepte : « Hybride » est la famille (simple, rechargeable, légère) ; les autres, le jeton exact. */
const ACCEPTS: Partial<Record<FuelToken, FuelToken[]>> = { hybrid: ['hybrid', 'phev', 'mild_hybrid'] };

/** Le jeton d'une annonce : carburant structuré, affiné par le texte (plug-in, PHEV, « rechargeable », 450h+…). */
export function listingFuelToken(l: { fuel?: string | null; title?: string | null; description?: string | null; trim?: string | null }): FuelToken {
  return refineFuelToken(canonicalizeFuel(l.fuel ?? ''), `${l.title ?? ''} ${l.description ?? ''} ${l.trim ?? ''}`);
}

/** Le jeton contraire au critère, ou null (conforme, ou illisible = conservée). */
export function fuelTokenContradiction(criteria: string, token: FuelToken): FuelToken | null {
  const wanted = CRITERIA_TO_TOKEN[String(criteria ?? '').trim().toUpperCase()];
  if (!wanted || !token) return null;
  const ok = ACCEPTS[wanted] ?? [wanted];
  return ok.includes(token) ? null : token;
}

export function fuelContradiction(criteria: string, l: Parameters<typeof listingFuelToken>[0]): FuelToken | null {
  return fuelTokenContradiction(criteria, listingFuelToken(l));
}

/**
 * Puissance DIN lue dans le libellé de version d'un site qui ne la structure
 * pas (La Centrale : « 2.5 HYBRIDE 222 AWD-I GR SPORT », « 1.6 T-GDI 265
 * HTRAC PLUG-IN », « 1.5 116H 2WD TRAIL », « 285 BATTERIE 85 PLUS 82 KWH »).
 * Premier entier isolé de 70 à 999 (H de Toyota toléré) ; jamais une
 * décimale (1.6), un MY23, un 2WD, un kWh. Sous 70 : les désignations
 * Mercedes « C 63 » et les citadines de 69 ch restent illisibles (fail-open).
 * Une désignation de modèle devant la puissance (« 220 D 9G-TRONIC ») se lit
 * au-dessus de la vraie (194) : l'annonce est gardée, jamais écartée à tort.
 */
export function powerFromVersionText(version: string | null | undefined): number | null {
  const toks = String(version ?? '').toUpperCase().split(/\s+/);
  for (let i = 0; i < toks.length; i++) {
    const m = toks[i].match(/^(\d{2,3})H?$/);
    if (!m) continue;
    const n = Number(m[1]);
    if (n < 70) continue;
    if (/^(KWH|KW|KM|NM|L|CV)$/.test(toks[i + 1] ?? '')) continue;
    return n;
  }
  return null;
}
