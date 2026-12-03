/**
 * ÉTUDES QUOTIDIENNES — ordonnanceur du worker.
 *
 * Chaque compte enregistre ses recherches (Workflow) ; ici on les exécute à
 * l'heure choisie (heure de Paris), une fois par jour :
 *   - tous les sites du PAYS SOURCE, URL mémoire-d'abord (même chemin que les
 *     campagnes — pas de mille-feuilles) ;
 *   - TRI PRIX CROISSANT (défaut de tous les adaptateurs) + plafond 3 pages :
 *     le bas du marché est exactement ce qu'on arbitre ;
 *   - le PAYS CIBLE est scrapé À CHAQUE passage lui aussi (mêmes garde-fous,
 *     finition équivalente) : la médiane de comparaison vient des tarifs du
 *     JOUR, pas d'observations qui datent — et chaque passage éprouve les
 *     URLs cibles (le repli silencieux Marktplaats/Bilbasen est détecté et
 *     ces pages sont écartées du calcul) ; repli sur les observations MI si
 *     le scrape cible est trop maigre ;
 *   - diff contre daily_search_hits : premier passage compris, toute annonce
 *     dans les critères d'écart va dans la boîte (demande Channing 27/07 :
 *     « on traite les annonces à partir de maintenant ») — ensuite, seules
 *     les NOUVELLES et les BAISSES reviennent, jamais deux fois la même ;
 *   - hors de [gap_min, gap_max] l'annonce est mémorisée mais pas montrée ;
 *     médiane inconnue → montrée quand même (fail-open, jamais de filtre
 *     aveugle).
 */
import { sharedSupabase as supabase } from '../src/lib/supabaseShared';
import { generateSearchUrlsWithMemory } from '../src/lib/linkgen/generator';
import { missingUrlCriteria, registryCoveredCriteria, applyVariableCriteria } from '../src/lib/linkgen/grammar';
import { allSiteAdapters } from '../src/lib/study-core/marketplaces';
import type { SiteKey } from '../src/lib/linkgen/types';
import { brandKey, canonKey, brandKeysForQuery, refModelKey } from '../src/services/marketData';
import { canonicalizeGearbox, canonicalizeFuel, refineFuelToken } from '../src/lib/study-core/ingestion';
import { CRITERIA_TO_TOKEN, fuelContradiction, fuelTokenContradiction } from '../src/lib/study-core/studyFilters';
import { canonicalizeBody } from '../src/lib/study-core/bodyTypes';
import { isDamagedVehicleText, structuredModelMatchesListing, trimMatchesText } from '../src/lib/study-core/business-logic';
import { archiveOldObservations, recordTruthGap, refreshDashboards, runTruthSweep, capped } from './dashboards';
import { runTruthDiagnose } from './truthDiagnose';
import { scrapeSearch, recordStudyMarketSnapshot } from './scraper';
import { persistTaxonomyHarvest } from '../src/lib/linkgen/taxonomy';
import { runTruthLoop } from './truthLoop';
import { pageAll } from '../src/lib/pageAll';

const TICK_MS = 10 * 60 * 1000;
// Profondeur des quotidiennes — règle Channing 26/08 : 5 pages À CONDITION
// que TOUS les filtres de l'étude soient exprimés dans l'URL (mesuré par les
// détecteurs du registre de grammaires) ; sinon 3 pages prudentes — creuser
// une recherche floue n'ajouterait que du bruit. Le plafond d'annonces suit
// (5 pages × ~25-30 par page), sinon la 5e page serait coupée à 100.
const MAX_PAGES = 3;
const MAX_PAGES_PRECISE = 5;
// Études en PARALLÈLE par vague (GO Channing 03/09) : la file séquentielle
// mettait ~3 min par étude × ~45 études = 2 h 15 le matin. 3 à la fois =
// 3 requêtes Zyte simultanées au plus (chaque étude scrape ses sites en
// série) — tenable pour les quotas et l'anti-bot ; réglable sans redéploiement.
// 2 en parallèle (décision Channing 05/09 : à 3, rafale de Zyte 520 à 05 h —
// 81 le 05/09 sur AutoScout NL et LBC, absorbée par les retries mais
// coûteuse). Re-contrôle prévu samedi 12/09 au matin.
const DAILY_CONCURRENCY = Math.max(1, Math.min(6, parseInt(process.env.DAILY_CONCURRENCY ?? '2', 10) || 2));
const MAX_LISTINGS_PRECISE = 150;
// 1 000 € — ALIGNÉ sur le radar SQL et la lecture MI (26/08) : les loyers de
// leasing dépassent souvent 500 € (« 294 €/mois », « 620 €/mois »…) et un
// vrai véhicule de notre univers d'arbitrage n'existe pas sous 1 000 €.
const MIN_PRICE_EUR = 1000;
const REAL_DROP_EUR = 100;      // en dessous : bruit d'arrondi, pas une baisse
const TZ = 'Europe/Paris';

interface SearchRow {
  id: string; user_id: string; label: string;
  source_country: string; target_country: string;
  brand: string; model: string;
  year_min: number | null; year_max: number | null;
  fuel: string; trim: string; trim_target: string;
  /** 'AUTOMATIQUE' | 'MANUELLE' | '' — optionnel tant que la migration
   *  gearbox n'est pas appliquée, d'où le `?`. */
  gearbox?: string | null;
  /** Puissance min (ch DIN) — optionnel tant que la migration power_min
   *  n'est pas appliquée, d'où le `?`. */
  power_min?: number | null;
  mileage_max: number | null;
  /** Kilométrage minimum (SQL du 30/10, apprentissage_sites) — absent tant que la colonne n'existe pas. */
  mileage_min?: number | null;
  /** Carrosserie (token canon 'suv'|'berline'|… — '' = toutes) ; optionnel
   *  tant que la migration carrosserie n'est pas appliquée, d'où le `?`. */
  vehicle_type?: string | null;
  price_gap_min: number; price_gap_max: number;
  run_hour: number; active: boolean; last_run_at: string | null;
  /** Drapeau « Lancer maintenant » (menu ⋯) — sondé toutes les 30 s. */
  force_requested_at?: string | null;
}

function parisHour(): number {
  // fr-FR formate « 20 h » (suffixe !) → Number() = NaN et la requête
  // plantait (prouvé worker_logs 27/07 18:01). On ne garde que les chiffres.
  const raw = new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', hour12: false, timeZone: TZ }).format(new Date());
  const h = Number(raw.replace(/\D/g, ''));
  return Number.isFinite(h) ? h : new Date().getUTCHours();
}
function parisDay(iso?: string): string {
  return new Intl.DateTimeFormat('fr-CA', { timeZone: TZ }).format(iso ? new Date(iso) : new Date());
}

let running = false;

export function startDailySearchScheduler(): void {
  setTimeout(() => void tick(), 45_000);
  setInterval(() => void tick(), TICK_MS);
  // « Lancer maintenant » (menu ⋯ du Workflow) : sondage léger toutes les
  // 30 s — un select sur drapeau, quasi gratuit. L'étude part immédiatement,
  // même en pause et hors heure programmée : c'est l'outil de TEST.
  setInterval(() => void pollForcedRuns(), 30_000);
  // warn (pas log) : la ligne part dans worker_logs — preuve de vie de
  // l'ordonnanceur dans la boîte noire après chaque déploiement.
  console.warn(`[DAILY] ordonnanceur actif (tick 10 min + forçage 30 s) — heure Paris détectée : ${parisHour()} h`);
}

async function pollForcedRuns(): Promise<void> {
  if (running) return; // jamais en même temps qu'un tick (ou qu'un autre forçage)
  running = true;
  try {
    const { data, error } = await supabase
      .from('daily_searches')
      .select('*')
      .not('force_requested_at', 'is', null)
      .limit(5);
    if (error || !data?.length) return; // colonne absente (migration à venir) ou rien à faire
    for (const s of data as SearchRow[]) {
      // Drapeau effacé AVANT le run : un crash en cours d'étude ne doit pas
      // la relancer en boucle toutes les 30 s.
      await supabase.from('daily_searches').update({ force_requested_at: null }).eq('id', s.id);
      console.warn(`[DAILY] ⚡ lancement FORCÉ « ${s.label || s.brand} » (demandé ${s.force_requested_at})`);
      try {
        await runDailySearch(s);
      } catch (e) {
        console.warn(`[DAILY] échec du forçage « ${s.label || s.brand} »: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    // Les tableaux MI précalculés suivent la vague d'écriture (étage 1).
    await refreshDashboards('étude forcée');
    // Un forçage est aussi le moyen de TESTER les briques 3b/4/5 sans
    // attendre la vague du matin (« Lancer maintenant » → badge, cas dorés,
    // digest recalculés dans la foulée).
    await runTruthLoop('étude forcée');
  } finally {
    running = false;
  }
}

async function tick(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const hour = parisHour();
    const today = parisDay();
    const { data, error } = await supabase
      .from('daily_searches')
      .select('*')
      .eq('active', true)
      .lte('run_hour', hour);
    if (error) { console.warn(`[DAILY] lecture des recherches impossible: ${error.message}`); return; }
    const due = ((data ?? []) as SearchRow[]).filter((s) => parisDay(s.last_run_at ?? undefined) !== today || !s.last_run_at);
    if (due.length > 0) console.warn(`[DAILY] vague : ${due.length} étude(s) due(s), ${DAILY_CONCURRENCY} en parallèle`);
    // Pool : chaque « ouvrier » prend l'étude suivante de la file dès qu'il
    // a fini la sienne — une étude en échec est loggée, la file continue.
    let next = 0;
    const retry: SearchRow[] = [];
    const worker = async () => {
      for (;;) {
        const s = due[next++];
        if (!s) return;
        try {
          const r = await runDailySearch(s);
          if (r.failedSites.length) retry.push(s);
        } catch (e) {
          console.warn(`[DAILY] échec « ${s.label || s.brand} »: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(DAILY_CONCURRENCY, due.length) }, worker));
    // SECONDE CHANCE (10/09) : les études dont un site a été en ÉCHEC
    // (saturation Zyte) repassent une fois, en série, après 3 min de calme —
    // « nos études doivent être fiables, sinon aucun intérêt » (Channing).
    if (retry.length > 0) {
      console.warn(`[DAILY] seconde chance : ${retry.length} étude(s) avec site(s) en échec — relance en série dans 3 min`);
      await new Promise((r) => setTimeout(r, 180_000));
      let still = 0;
      for (const s of retry) {
        try {
          const r = await runDailySearch(s);
          if (r.failedSites.length) { still++; console.warn(`[DAILY] « ${s.label || s.brand} » : encore en échec après seconde chance (${r.failedSites.join(', ')})`); }
        } catch (e) {
          still++;
          console.warn(`[DAILY] seconde chance « ${s.label || s.brand} » : ${e instanceof Error ? e.message : String(e)}`);
        }
      }
      console.warn(`[DAILY] seconde chance terminée : ${retry.length - still}/${retry.length} étude(s) complétée(s)`);
    }
    // Fin de vague d'écriture → rangement (étage 2 : > 60 j vers l'archive,
    // jamais de suppression), recalcul des tableaux MI (étage 1), puis
    // balayage des signaux de doute (Truth Center brique 1) sur les données
    // fraîchement rangées.
    if (due.length > 0) {
      await archiveOldObservations('études quotidiennes');
      await refreshDashboards('études quotidiennes');
      await runTruthSweep('études quotidiennes');
      // Brique 3a : le diagnostic déterministe passe derrière le balayage —
      // diff d'URL vs preuves, artefacts, auto-guérison, re-vérification.
      await runTruthDiagnose('études quotidiennes');
      // Briques 3b/4/5 (GO 03/09) : badge de confiance → cas dorés → digest.
      await runTruthLoop('études quotidiennes');
    }
  } finally {
    running = false;
  }
}

/** Scrape tous les sites d'un pays pour les critères donnés (3 pages, prix
 *  croissant). Les pages en REPLI SILENCIEUX (filtre modèle non appliqué —
 *  Marktplaats/Bilbasen savent faire ça) sont écartées et loggées. */
async function scrapeCountry(
  s: SearchRow, country: string, trim: string, name: string,
): Promise<Array<{ site: string; listings: Array<{ title?: string | null; price?: number | null; year?: number | null; mileage?: number | null; listing_url?: string | null }>; failed?: boolean }>> {
  const out: Array<{ site: string; listings: never[]; failed?: boolean }> = [];
  const sites = allSiteAdapters().filter((a) => (a as { countryCode?: string }).countryCode === country);
  // SITES EN PARALLÈLE (demande Channing 05/09 : « on est obligé de faire un
  // site puis l'autre ? ») : chaque site est un travail indépendant ; ils
  // partent tous ensemble, le plafond global de requêtes Zyte (scraper,
  // ZYTE_MAX_PARALLEL) régule la charge à la source. Résultats recollés dans
  // l'ordre des adaptateurs.
  const runSite = async (site: (typeof sites)[number]): Promise<{ site: string; listings: never[]; failed?: boolean } | null> => {
    let url: string | null = null;
    let genWarnings: string[] = [];
    let genParams: Parameters<typeof generateSearchUrlsWithMemory>[0] | null = null;
    try {
      genParams = {
        selectedSites: [site.key as SiteKey],
        brand: s.brand, model: s.model || '',
        fuel: s.fuel || undefined, trim: trim || undefined,
        yearFrom: s.year_min ? String(s.year_min) : undefined,
        yearTo: s.year_max ? String(s.year_max) : undefined,
        mileage: s.mileage_max ?? undefined,
        mileageMin: s.mileage_min ?? undefined,
        gearbox: s.gearbox || undefined,
        // Puissance min (ch DIN) : posée en URL partout où le site sait
        // (AS24 powerfrom, Bilbasen hpfrom, LBC horse_power_din appris).
        minPower: s.power_min != null ? String(s.power_min) : undefined,
        // Carrosserie (canon 30/08) : posée en URL où la grammaire est
        // prouvée (LBC vehicle_type) — ailleurs post-filtre structuré.
        vehicleType: s.vehicle_type || undefined,
      };
      const gen = await generateSearchUrlsWithMemory(genParams);
      url = gen[0]?.url && gen[0].url.length > 10 ? gen[0].url : null;
      genWarnings = gen[0]?.warnings ?? [];
    } catch { url = null; }
    if (!url) {
      console.warn(`[DAILY] « ${name} »: URL non générable pour ${site.key}`);
      // File de résorption Truth Center : le combo manque au dictionnaire du
      // site — le dossier dit exactement quelle URL humaine coller.
      await recordTruthGap({
        site: site.key, country, brand: s.brand, model: s.model || '', fuel: s.fuel || '',
        signal: 'dictionnaire',
        summary: `URL non générable — coller une URL humaine de « ${s.brand} ${s.model || ''} » sur ${site.key} pour apprendre le dictionnaire`,
        details: { study: name, warnings: genWarnings },
      });
      return null;
    }
    // PROFONDEUR CONDITIONNELLE (règle Channing 26/08) : 5 pages seulement si
    // l'URL exprime TOUS les critères de l'étude (mesuré sur l'URL produite,
    // détecteurs du registre) ET que la génération n'a rien signalé d'omis
    // (warnings = carburant sans code, modèle sans slug… → page trop large).
    const missing = genParams ? missingUrlCriteria(url, genParams) : ['inconnu'];
    const precise = missing.length === 0 && genWarnings.length === 0;
    if (!precise) {
      const why = missing.length > 0 ? `critères hors URL: ${missing.join(', ')}` : 'warnings de génération';
      console.log(`[DAILY] « ${name} »: ${site.key} profondeur ${MAX_PAGES} pages (${why})`);
      // Truth Center : chaque critère non exprimé est un dossier actionnable
      // (priorité 1 : l'étude tourne chaque jour avec des œillères).
      // Un simple WARNING de génération (URL pourtant complète aux
      // détecteurs) ne fait plus de dossier : LBC Sportage portait la
      // puissance et restait « incomplet » sur un avis (constat 05/09).
      // Un critère que le REGISTRE du site ne sait pas poser (Marktplaats et
      // la puissance) est une LIMITE DU SITE, couverte par le post-filtre :
      // le dossier reste visible (apprenable par une URL humaine) mais marqué
      // site_limit — le badge de confiance ne le compte pas.
      if (missing.length > 0) {
        let covered = new Set<string>();
        try { covered = registryCoveredCriteria(url); } catch { /* grammaire inconnue */ }
        const siteLimit = missing.every((c) => !covered.has(c));
        await recordTruthGap({
          site: site.key, country, brand: s.brand, model: s.model || '', fuel: s.fuel || '',
          signal: 'url_incomplete',
          summary: `Critère(s) non exprimé(s) dans l'URL ${site.key} : ${missing.join(', ')} — profondeur réduite à ${MAX_PAGES} pages${siteLimit ? ' (limite du site, post-filtre worker)' : ''}`,
          details: { study: name, url, missing, warnings: genWarnings, site_limit: siteLimit },
        });
      }
    }
    const scrapeOpts = precise
      ? { maxPagesCap: MAX_PAGES_PRECISE, maxListingsCap: MAX_LISTINGS_PRECISE }
      : { maxPagesCap: MAX_PAGES };
    let result = await scrapeSearch(url, 'full', scrapeOpts);
    // ÉCHEC ≠ VIDE (constat Channing 10/09 : une Yaris Cross Collection à
    // 24 900 € sur LBC absente de l'étude d'Antoine — LBC en 520 pendant la
    // vague, compté « LEBONCOIN 0 » comme un marché vide). Un site en échec
    // est marqué tel quel : bilan « ✗ », pas de snapshot, et l'étude repasse
    // en seconde chance après la vague.
    if (result.error) {
      console.warn(`[DAILY] « ${name} »: ${site.key} EN ÉCHEC (${result.errorReason ?? result.error}) — site non compté, seconde chance après la vague`);
      return { site: site.key, listings: [] as never[], failed: true };
    }
    if (result.redirect) {
      // Le scraper a rejoué sur le chemin final ; on consigne la classe pour
      // corriger le slug à la source (adaptateur ou mémoire).
      console.warn(`[DAILY] « ${name} »: ${site.key} — redirection du site ${result.redirect.from.slice(0, 90)} → ${result.redirect.to.slice(0, 90)} (paramètres perdus : ${result.redirect.lost.join(', ')}) — rejouée avec la requête d'origine`);
      await recordTruthGap({
        site: site.key, country, brand: s.brand, model: s.model || '', fuel: s.fuel || '',
        signal: 'url_redirigee',
        summary: `Le site redirige ${new URL(result.redirect.from).pathname} vers ${new URL(result.redirect.to).pathname} en perdant ${result.redirect.lost.join(', ')} — corriger le slug`,
        details: { from: result.redirect.from, to: result.redirect.to, lost: result.redirect.lost, healed: result.redirect.healed },
      });
    }
    // LA CENTRALE — orthographe de la finition (preuve vive 05/09, Sportage
    // 2024) : versions= est une correspondance EXACTE sur le libellé du
    // site, sans multi-valeur (virgule/underscore → 0, paramètre répété →
    // ignoré). « gt line » → 2 annonces, « gt-line » → 71, sans filtre 186 ;
    // mais « gr sport » (Toyota) s'écrit AVEC espace. L'orthographe dépend
    // de la finition : quand la forme demandée rend presque rien, on essaie
    // l'autre (espace ↔ tiret) et on garde celle qui répond. Les deux
    // désignent la même finition — ce n'est pas un élargissement.
    if (site.key === 'LACENTRALE' && /[?&]versions=[^&]*(?:%20|\+|-)/i.test(url)) {
      const got = result.totalCount ?? (result.listings ?? []).length;
      if (got < 5) {
        const alt = url.replace(/([?&]versions=)([^&]*)/i, (_m: string, k: string, v: string) =>
          k + (/%20|\+/.test(v) ? v.replace(/%20|\+/g, '-') : v.replace(/-/g, '%20')));
        if (alt !== url) {
          const r2 = await scrapeSearch(alt, 'full', scrapeOpts);
          const got2 = r2.totalCount ?? (r2.listings ?? []).length;
          if (got2 > got) {
            console.warn(`[DAILY] « ${name} »: LACENTRALE finition « ${trim} » réécrite à la manière du site (${got} → ${got2} annonces) : ${alt.slice(0, 140)}`);
            url = alt; result = r2;
          }
        }
      }
    }
    // La sentinelle « repli silencieux » ne vaut QUE si un modèle était
    // demandé : une recherche marque-seule n'aura jamais de clé Model dans
    // selectedFilters (classe du « DK FORD sans modèle » 30/08 — la garde
    // jetait toute récolte d'étude sans modèle). Même test que les campagnes.
    if (s.model && result.diagnostics?.silentFallback?.modelApplied === false) {
      console.warn(`[DAILY] « ${name} »: ${site.key} a servi la page marque entière (repli silencieux) — annonces écartées, mapping à corriger`);
      return null;
    }
    // Moisson taxonomy (enums modèle vus dans les annonces, ex. LBC
    // u_car_model 'BMW_iX1') : les études quotidiennes apprennent comme les
    // campagnes — best-effort.
    const harvest = result.diagnostics?.taxonomyHarvest;
    if (harvest && harvest.length > 0) {
      await persistTaxonomyHarvest(site.key, harvest).catch(() => undefined);
    }
    // Chaque scrape d'étude quotidienne nourrit aussi le Market Intelligence
    // (médianes + vélocité) — demande Channing 28/07. Marqué à sa source pour
    // rester distinguable des campagnes ; best-effort, jamais bloquant.
    await recordStudyMarketSnapshot(
      supabase,
      // segmentKey : l'historique de profondeur de CETTE étude (05/09).
      { site: site.key, country, brand: s.brand.toUpperCase(), model: (s.model || '').toUpperCase(), segmentKey: `study:${s.id}` },
      result.listings ?? [],
      url,
      'Étude quotidienne',
      // Vrai total du site (market_depth) — sans lui la « profondeur » MI
      // n'était que notre propre échantillon (3 pages = 90).
      result.totalCount ?? null,
      // Vide prouvé par le site → snapshot profondeur 0 (fraîcheur honnête).
      (result.diagnostics as { emptyResults?: boolean } | null)?.emptyResults === true,
    );
    // Boîte de vitesses : post-filtre DUR même si le site a ignoré le
    // paramètre — comparaison en jeton canonique (Automatik≡Automatique≡
    // Automaat). Boîte illisible = conservée (fail-open : on n'écarte que
    // sur une contradiction LUE). Le snapshot MI ci-dessus garde TOUT :
    // on stocke fidèlement, on filtre la lecture.
    let listings = (result.listings ?? []) as Array<{ gearbox?: string | null; powerDin?: number | null; powerDinText?: number | null }>;
    if (s.gearbox) {
      const wanted = canonicalizeGearbox(s.gearbox);
      if (wanted) {
        const before = listings.length;
        listings = listings.filter((l) => {
          const got = canonicalizeGearbox(l.gearbox ?? '');
          return !got || got === wanted;
        });
        if (listings.length < before) {
          console.warn(`[DAILY] « ${name} »: ${site.key} — ${before - listings.length} annonce(s) écartée(s) (boîte ≠ ${s.gearbox})`);
        }
      }
    }
    // Carrosserie : post-filtre DUR même si le site a ignoré le paramètre —
    // comparaison en jeton canonique (SUV_4X4_CROSSOVER ≡ 4x4 ≡ Visureigis).
    // Carrosserie illisible = conservée (fail-open, même règle que la boîte).
    if (s.vehicle_type) {
      const wantedBody = canonicalizeBody(s.vehicle_type);
      if (wantedBody) {
        const before = listings.length;
        listings = listings.filter((l) => {
          const got = canonicalizeBody((l as { vehicleType?: string | null }).vehicleType ?? '');
          return !got || got === wantedBody;
        });
        if (listings.length < before) {
          console.warn(`[DAILY] « ${name} »: ${site.key} — ${before - listings.length} annonce(s) écartée(s) (carrosserie ≠ ${s.vehicle_type})`);
        }
      }
    }
    // ANNÉE et KILOMÉTRAGE : post-filtre DUR (07/09, étude RAV4 2023 FR→NL à
    // médiane 2 949 € = RAV4 de 2001). Marktplaats porte l'année et le km
    // dans le fragment « # » de l'URL, que le serveur ne lit jamais (backlog
    // 0bis, 19/07) : la page revient toutes années confondues. Même règle que
    // la boîte : une valeur structurée contraire écarte, une valeur absente
    // conserve (fail-open).
    if (s.year_min != null || s.year_max != null) {
      const before = listings.length;
      listings = listings.filter((l) => {
        const y = (l as { year?: number | null }).year;
        if (y == null || !Number.isFinite(y)) return true;
        if (s.year_min != null && y < s.year_min) return false;
        if (s.year_max != null && y > s.year_max) return false;
        return true;
      });
      if (listings.length < before) {
        console.warn(`[DAILY] « ${name} »: ${site.key} — ${before - listings.length} annonce(s) écartée(s) (année hors ${s.year_min ?? '…'}-${s.year_max ?? '…'})`);
      }
    }
    if (s.mileage_max != null) {
      const before = listings.length;
      listings = listings.filter((l) => {
        const km = (l as { mileage?: number | null }).mileage;
        return km == null || !Number.isFinite(km) || km <= (s.mileage_max as number);
      });
      if (listings.length < before) {
        console.warn(`[DAILY] « ${name} »: ${site.key} — ${before - listings.length} annonce(s) écartée(s) (> ${s.mileage_max} km)`);
      }
    }
    // Kilométrage minimum (30/10) : même filtre dur, km illisible conservé.
    if (s.mileage_min != null) {
      const before = listings.length;
      listings = listings.filter((l) => {
        const km = (l as { mileage?: number | null }).mileage;
        return km == null || !Number.isFinite(km) || km >= (s.mileage_min as number);
      });
      if (listings.length < before) {
        console.warn(`[DAILY] « ${name} »: ${site.key} — ${before - listings.length} annonce(s) écartée(s) (< ${s.mileage_min} km)`);
      }
    }
    // Puissance min : post-filtre DUR même si le site a ignoré le paramètre.
    // Puissance illisible = conservée (fail-open, même règle que la boîte).
    // 03/12 : à défaut de puissance structurée, celle lue dans le texte de la
    // version (La Centrale, qui ignore powerDINMin= et ne structure rien).
    if (s.power_min != null) {
      const before = listings.length;
      listings = listings.filter((l) => { const p = l.powerDin ?? l.powerDinText; return p == null || p >= (s.power_min as number); });
      if (listings.length < before) {
        console.warn(`[DAILY] « ${name} »: ${site.key} — ${before - listings.length} annonce(s) écartée(s) (< ${s.power_min} ch)`);
      }
    }
    // Carburant STRUCTURÉ contraire au critère (03/12, RAV4 222 ch « HYBRIDE »
    // servi par La Centrale pour energies=plug_hyb) : écartée, quel que soit le
    // site — un paramètre d'URL peut être ignoré, le critère reste garanti.
    // Carburant illisible = conservée (fail-open) ; « Hybride » = la famille.
    if (s.fuel) {
      const before = listings.length;
      listings = listings.filter((l) => !fuelContradiction(s.fuel, l as { fuel?: string | null; title?: string | null; description?: string | null; trim?: string | null }));
      if (listings.length < before) {
        console.warn(`[DAILY] « ${name} »: ${site.key} — ${before - listings.length} annonce(s) écartée(s) (carburant ≠ ${s.fuel}, le site a servi hors critère)`);
      }
    }
    // Hybride RECHARGEABLE sur un site qui ne sait pas l'isoler dans son URL
    // (AutoScout24 : fuel=2 couvre toute la famille — preuve 07/09, FR :
    // famille 57, mots-clés 0 à 8) : on garde les annonces qui PROUVENT la
    // recharge (carburant structuré « phev », ou plug-in / PHEV / rechargeable
    // / e-Hybrid / 450h+ dans titre, description, version). « Aveugle » se
    // mesure sur l'URL même : la grammaire du site rend la même URL pour
    // HYBRIDE et PLUG_IN_HYBRID.
    if (String(s.fuel ?? '').toUpperCase() === 'PLUG_IN_HYBRID' && genParams) {
      let blind = false;
      try {
        blind = applyVariableCriteria(url, { ...genParams, fuel: 'HYBRIDE' }) === applyVariableCriteria(url, { ...genParams, fuel: 'PLUG_IN_HYBRID' });
      } catch { blind = false; }
      if (blind) {
        const before = listings.length;
        listings = listings.filter((l) => {
          const x = l as { fuel?: string | null; title?: string | null; description?: string | null; trim?: string | null };
          const text = `${x.title ?? ''} ${x.description ?? ''} ${x.trim ?? ''}`;
          return refineFuelToken(canonicalizeFuel(x.fuel ?? ''), text) === 'phev';
        });
        if (listings.length < before) {
          console.warn(`[DAILY] « ${name} »: ${site.key} — ${before - listings.length} hybride(s) sans preuve de recharge écartée(s) (le site ne sait pas isoler la rechargeable)`);
        }
      }
    }
    // Modèle STRUCTURÉ : les adaptateurs v1 (Subito, Gaspedaal) servent la
    // page MARQUE entière (modèle pas encore posé en URL) — sans ce filtre,
    // les 100 Toyota toutes gammes de Gaspedaal entraient dans la médiane
    // cible d'une étude Yaris Cross (constat 02/08 au matin : « GASPEDAAL
    // 100 prix » sur chaque étude NL). Une annonce qui PORTE son modèle
    // structuré et ne matche pas est écartée ; sans modèle structuré (LBC,
    // AS24…), rien ne change — fail-open. Les suffixes de série Subito
    // (« RAV4 5ª serie », « C-HR (2016-2023) ») sont dépouillés avant
    // comparaison canonique.
    if (s.model) {
      // Jetons triés (structuredModelMatches) et non plus égalité ordonnée :
      // Gaspedaal nomme « 5-serie » ce que l'étude appelle « Série 5 » —
      // l'ancienne clé ordonnée (SERIE5 ≠ 5SERIE) jetait 100 % des annonces.
      const before = listings.length;
      // + gamme sans identité (27/11, MINI COOPER sur La Centrale : « MINI 3 3P » structuré, COOPER dans la version).
      listings = listings.filter((l) =>
        structuredModelMatchesListing(l as { model?: string | null; title?: string | null; trim?: string | null; brand?: string | null }, s.model!, s.brand));
      if (listings.length < before) {
        console.warn(`[DAILY] « ${name} »: ${site.key} — ${before - listings.length} annonce(s) écartée(s) (modèle structuré ≠ ${s.model})`);
      }
    }
    // FINITION : post-filtre DUR (constat Channing 07/09, Corolla « GR
    // Sport ») — les mots-clés de site (AS24 kwd, Gaspedaal trefw, LBC text)
    // cherchent chaque mot séparément : « Sport » attrape les Touring Sports
    // Design/Collection. On garde les annonces dont titre, description ou
    // version ÉCRIT la finition comme suite contiguë de mots (trimMatchesText).
    // Une annonce qui ne nomme pas la finition est écartée : une donnée
    // fausse vaut moins que zéro donnée.
    if (trim) {
      const before = listings.length;
      listings = listings.filter((l) => {
        const x = l as { title?: string | null; description?: string | null; trim?: string | null };
        return trimMatchesText(trim, `${x.title ?? ''} ${x.description ?? ''} ${x.trim ?? ''}`);
      });
      if (listings.length < before) {
        console.warn(`[DAILY] « ${name} »: ${site.key} — ${before - listings.length} annonce(s) écartée(s) (finition « ${trim} » absente du titre/version)`);
      }
    }
    // Accidentées : titre + description (on les A ici, au scrape) — jamais
    // dans les résultats d'étude. Détection négation-aware : « non
    // accidenté » / « Unfallfrei » sont des voitures saines, conservées.
    {
      const before = listings.length;
      listings = listings.filter((l) => !isDamagedVehicleText(
        `${(l as { title?: string | null }).title ?? ''} ${(l as { description?: string | null }).description ?? ''}`));
      if (listings.length < before) {
        console.warn(`[DAILY] « ${name} »: ${site.key} — ${before - listings.length} annonce(s) écartée(s) (accidentée)`);
      }
    }
    return { site: site.key, listings: listings as never[] };
  };
  // Un site qui plante n'emporte pas les autres : chaque travail attrape sa
  // propre erreur (fail-open, le site est simplement absent du bilan).
  const results = await Promise.all(sites.map((site) => runSite(site).catch((e) => {
    console.warn(`[DAILY] « ${name} »: ${site.key} en échec —`, e instanceof Error ? e.message : e);
    return { site: site.key, listings: [] as never[], failed: true };
  })));
  for (const r of results) if (r) out.push(r);
  return out;
}

/** Médiane des 6 PREMIÈRES annonces (tri prix croissant — règle Channing
 *  27/07 : le bas du marché fait le prix, pas la moyenne du stock). */
export const MEDIAN_SAMPLE = 6;
function cheapMedian(prices: number[]): number | null {
  const sorted = [...prices].sort((a, b) => a - b);
  if (sorted.length < MEDIAN_SAMPLE) return null;
  const cheap = sorted.slice(0, MEDIAN_SAMPLE);
  return cheap[Math.floor((cheap.length - 1) / 2)];
}

/** Annonces en boîte dont la dernière observation MI contredit le carburant ou la puissance de l'étude → « hors critères ». */
async function archiveOffFuelPower(s: SearchRow, name: string, seen: Map<string, { id: string; price: number | null; status: string; resolution?: string | null }>): Promise<void> {
  if (!s.fuel && s.power_min == null) return;
  const urls = [...seen.entries()].filter(([, v]) => v.status === 'inbox' && v.resolution !== 'hors_criteres').map(([u]) => u);
  if (urls.length === 0) return;
  const latest = new Map<string, { fuel: string | null; power_din: number | null; title: string | null }>();
  for (let i = 0; i < urls.length; i += 100) {
    const { data } = await supabase.from('market_listing_observations')
      .select('listing_url, fuel, power_din, title, scraped_at')
      .in('listing_url', urls.slice(i, i + 100)).order('scraped_at', { ascending: false }).limit(1000);
    for (const o of (data ?? []) as Array<{ listing_url: string; fuel: string | null; power_din: number | null; title: string | null }>) {
      if (!latest.has(o.listing_url)) latest.set(o.listing_url, o);
    }
  }
  const why = new Map<string, string>();
  for (const [u, o] of latest) {
    const token = refineFuelToken(canonicalizeFuel(o.fuel ?? ''), o.title ?? '');
    const bad = s.fuel ? fuelTokenContradiction(s.fuel, token) : null;
    if (bad) { why.set(u, `carburant ${bad} ≠ ${s.fuel}`); continue; }
    if (s.power_min != null && o.power_din != null && o.power_din < s.power_min) why.set(u, `${o.power_din} ch < ${s.power_min}`);
  }
  if (why.size === 0) return;
  const ids = [...why.keys()].map((u) => seen.get(u)?.id).filter((x): x is string => !!x);
  await supabase.from('daily_search_hits').update({ status: 'dismissed', resolution: 'hors_criteres' }).in('id', ids);
  for (const u of why.keys()) { const cur = seen.get(u); if (cur) seen.set(u, { ...cur, status: 'dismissed', resolution: 'hors_criteres' }); }
  console.warn(`[DAILY] « ${name} » : ${why.size} annonce(s) archivée(s) — hors critères (${[...why.values()].slice(0, 3).join(' ; ')}${why.size > 3 ? ' ; …' : ''})`);
}

/** REPLI seulement (scrape cible trop maigre) : médiane depuis les
 *  observations MI des 45 derniers jours, finition équivalente comprise. */
async function targetCheapMedian(s: SearchRow): Promise<number | null> {
  const token = CRITERIA_TO_TOKEN[s.fuel] ?? '';
  const since = new Date(Date.now() - 45 * 86_400_000).toISOString();
  // LE SEGMENT SEULEMENT (05/10, plafond « etudes.mediane_observations » touché 6× pour NL) : l'ancienne lecture
  // prenait TOUTES les observations du pays (4 000 au plus) puis filtrait la marque en mémoire — le bas du marché
  // pouvait manquer. La base filtre marque × modèle × pays (RPC mi_obs_for_segment, mêmes clés que le MI) ; le
  // repli sur l'ancienne lecture ne sert que si la RPC échoue, et il le dit.
  type Obs = { price: number | null; brand: string | null; model: string | null; fuel: string | null; year: number | null; trim: string | null; scraped_at: string };
  let data: Obs[] | null = null;
  // LA BASE CALCULE (06/10, plafond touché 8× : Yaris Cross NL = 42 876 observations sur 45 jours) : les 60
  // annonces les moins chères du segment, une annonce = sa dernière observation, filtres en SQL. Tant que le SQL
  // 20261006100000 n'est pas collé, la fonction n'existe pas → lecture par segment ci-dessous, plafonnée et dite.
  const cheapest = await supabase.rpc('mi_segment_cheapest' as never, {
    p_brand_keys: brandKeysForQuery(s.brand), p_model_key: (s.model ?? '').trim() ? refModelKey(s.brand, s.model) : null, p_country: s.target_country,
    p_since: since, p_fuel: token || null, p_trim_key: canonKey(s.trim_target ?? '') || null, p_year_min: s.year_min ?? null, p_year_max: s.year_max ?? null, p_min_price: MIN_PRICE_EUR, p_n: 60,
  } as never) as unknown as { data: Obs[] | null; error: { message: string } | null };
  if (!cheapest.error && Array.isArray(cheapest.data)) {
    const prices = cheapest.data.map((r) => Number(r.price)).filter((p) => Number.isFinite(p) && p > MIN_PRICE_EUR).sort((a, b) => a - b);
    if (prices.length < 5) return null;
    const cheap = prices.slice(0, 5);
    return cheap[Math.floor(cheap.length / 2)];
  }
  const rpc = await pageAll((from, to) => (supabase.rpc('mi_obs_for_segment' as never, {
    p_brand_keys: brandKeysForQuery(s.brand), p_model_key: (s.model ?? '').trim() ? refModelKey(s.brand, s.model) : null, p_country: s.target_country, p_limit: 10_000,
  } as never) as unknown as { range: (a: number, b: number) => PromiseLike<{ data: Obs[] | null; error: { message: string } | null }> }).range(from, to), 10_000);
  if (!rpc.error && Array.isArray(rpc.data)) {
    const all = rpc.data as Obs[];
    data = all.filter((r) => r.scraped_at >= since && (r.price ?? 0) > MIN_PRICE_EUR && (!token || r.fuel === token));
    // La RPC rend les plus récentes d'abord (tout l'historique, archive comprise) : le plafond ne mord que si la
    // plus ancienne des 10 000 est encore dans la fenêtre de 45 jours (Yaris Cross NL : > 10 000 obs au total, 05/10).
    const oldest = all.length ? all[all.length - 1].scraped_at : null;
    if (all.length >= 10_000 && oldest && oldest >= since) capped(all, 10_000, 'etudes.mediane_observations', `La médiane cible de repli lit 10 000 observations au plus pour ${s.brand} ${s.model} (pays ${s.target_country}) sur 45 jours : elle peut ignorer une partie du marché.`);
  } else {
    console.warn(`[DAILY] médiane cible : RPC mi_obs_for_segment en échec (${rpc.error?.message ?? '?'}) — repli sur la lecture par pays`);
    let q = supabase
      .from('market_listing_observations')
      .select('price, brand, model, fuel, year, trim, scraped_at')
      .eq('country', s.target_country)
      .gte('scraped_at', since)
      .gt('price', MIN_PRICE_EUR)
      .order('id');
    if (token) q = q.eq('fuel', token);
    const res = await pageAll((from, to) => q.range(from, to), 4000);
    data = (res.data ?? []) as Obs[];
    capped(data, 4000, 'etudes.mediane_observations', `La médiane cible de repli lit 4 000 observations au plus (pays ${s.target_country}) : elle peut ignorer une partie du marché.`);
  }
  const bk = brandKey(s.brand);
  const mk = canonKey(s.model);
  const tk = canonKey(s.trim_target ?? '');
  const prices = ((data ?? []) as Array<{ price: number | null; brand: string | null; model: string | null; year: number | null; trim: string | null }>)
    .filter((r) => r.price != null
      && brandKey(r.brand ?? '') === bk
      && (!mk || canonKey(r.model ?? '') === mk)
      && (!tk || canonKey(r.trim ?? '').includes(tk))
      && (s.year_min == null || (r.year ?? 9999) >= s.year_min)
      && (s.year_max == null || (r.year ?? 0) <= s.year_max))
    .map((r) => r.price as number)
    .sort((a, b) => a - b);
  if (prices.length < 5) return null; // trop peu de données cible → fail-open
  const cheap = prices.slice(0, 5);
  return cheap[Math.floor(cheap.length / 2)];
}

async function runDailySearch(s: SearchRow): Promise<{ failedSites: string[] }> {
  const name = s.label || `${s.brand} ${s.model}`.trim();

  // Mémoire anti-doublon de la recherche (url → dernier prix vu).
  // Par pages de 1 000 (plafond PostgREST, constat 02/10) : tronquée, la
  // mémoire ferait revenir des annonces déjà vues en nouveautés.
  const { data: known } = await pageAll((from, to) => supabase
    .from('daily_search_hits')
    .select('id, listing_url, price, status, resolution, mileage, year')
    .eq('search_id', s.id)
    .order('id')
    .range(from, to), 10000);
  capped(known, 10000, 'etudes.memoire_annonces', `L'étude « ${name} » a plus de 10 000 annonces en mémoire : au-delà, des annonces déjà vues reviendraient en nouveautés.`);
  const seen = new Map<string, { id: string; price: number | null; status: string; resolution?: string | null }>();
  for (const k of (known ?? []) as Array<{ id: string; listing_url: string; price: number | null; status: string; resolution: string | null }>) {
    seen.set(k.listing_url, k);
  }

  // MISE EN CONFORMITÉ des annonces DÉJÀ accumulées avec les critères actuels.
  // L'accumulation garantit que rien n'est perdu, mais elle gardait aussi dans
  // la boîte des annonces entrées sous des critères plus larges : un
  // kilométrage max resserré à 90 000 laissait des 107 356 km à traiter
  // (constat 30/07). Les critères STRUCTURELS (km, année) ne peuvent plus
  // devenir conformes — l'annonce part donc aux archives en « hors critères »,
  // définitif, jamais supprimée. Le prix n'entre pas ici : une baisse doit
  // toujours pouvoir ramener une annonce (règle du 28/07).
  const offCriteria = ((known ?? []) as Array<{ id: string; status: string; resolution: string | null; mileage: number | null; year: number | null }>)
    .filter((k) => k.status !== 'saved' // un véhicule en négociation n'est jamais touché
      && k.resolution !== 'hors_criteres' // déjà archivé pour ce motif
      && ((s.mileage_max != null && typeof k.mileage === 'number' && k.mileage > s.mileage_max)
        || (s.mileage_min != null && typeof k.mileage === 'number' && k.mileage < s.mileage_min)
        || (s.year_min != null && typeof k.year === 'number' && k.year < s.year_min)
        || (s.year_max != null && typeof k.year === 'number' && k.year > s.year_max)));
  if (offCriteria.length > 0) {
    await supabase.from('daily_search_hits')
      .update({ status: 'dismissed', resolution: 'hors_criteres' })
      .in('id', offCriteria.map((k) => k.id));
    console.warn(`[DAILY] « ${name} » : ${offCriteria.length} annonce(s) archivée(s) — hors critères actuels (km ${s.mileage_min ?? '—'}–${s.mileage_max ?? '—'}, années ${s.year_min ?? '—'}–${s.year_max ?? '—'})`);
    for (const k of offCriteria) {
      const cur = [...seen.entries()].find(([, v]) => v.id === k.id);
      if (cur) seen.set(cur[0], { ...cur[1], status: 'dismissed', resolution: 'hors_criteres' });
    }
  }

  // 03/12 : même mise en conformité sur le CARBURANT et la PUISSANCE, lus dans
  // la dernière observation MI de l'annonce (la boîte ne garde ni l'un ni
  // l'autre) — le RAV4 222 ch déjà « à traiter » part aux archives.
  await archiveOffFuelPower(s, name, seen);

  // RETOUR EN CONFORMITÉ (constat Channing 09/09, trace de la Yaris Cross :
  // l'étude d'Antoine l'avait archivée « hors critères » sous d'anciens
  // critères ; ses critères actuels la couvrent, mais « hors critères » était
  // définitif et bloquait même le retour sur baisse). Une annonce archivée
  // pour ce motif dont l'année et le km rentrent dans les critères ACTUELS
  // perd son motif : elle redevient une écartée ordinaire, qu'une vraie
  // baisse ramène. Les critères ont changé — l'annonce n'a pas menti.
  const backInCriteria = ((known ?? []) as Array<{ id: string; resolution: string | null; mileage: number | null; year: number | null }>)
    .filter((k) => k.resolution === 'hors_criteres'
      && !(s.mileage_max != null && typeof k.mileage === 'number' && k.mileage > s.mileage_max)
      && !(s.mileage_min != null && typeof k.mileage === 'number' && k.mileage < s.mileage_min)
      && !(s.year_min != null && typeof k.year === 'number' && k.year < s.year_min)
      && !(s.year_max != null && typeof k.year === 'number' && k.year > s.year_max));
  if (backInCriteria.length > 0) {
    await supabase.from('daily_search_hits').update({ resolution: null }).in('id', backInCriteria.map((k) => k.id));
    console.warn(`[DAILY] « ${name} » : ${backInCriteria.length} annonce(s) « hors critères » redevenue(s) conforme(s) aux critères actuels — motif levé (une baisse pourra les ramener)`);
    for (const k of backInCriteria) {
      const cur = [...seen.entries()].find(([, v]) => v.id === k.id);
      if (cur) seen.set(cur[0], { ...cur[1], resolution: null });
    }
  }

  // Véhicules déjà en NÉGOCIATION chez ce compte (tous statuts — un véhicule
  // validé un jour n'est jamais re-présenté, règle Channing 29/07) : une
  // annonce croisée par une AUTRE étude entre directement en 'saved'.
  const { data: negos } = await supabase
    .from('negotiations')
    .select('listing_url')
    .eq('user_id', s.user_id)
    .limit(5000);
  capped(negos, 5000, 'etudes.negociations', 'Un compte a plus de 5 000 négociations : au-delà, un véhicule en négociation pourrait réapparaître dans les résultats.');
  const negoUrls = new Set(
    ((negos ?? []) as Array<{ listing_url: string | null }>)
      .map((n) => (n.listing_url ?? '').trim())
      .filter((u) => u.startsWith('http')),
  );

  // 1) PAYS CIBLE d'abord : les tarifs du jour font la médiane de
  //    comparaison (finition équivalente) — et chaque passage éprouve les
  //    URLs cibles. Repli sur les observations MI si trop maigre.
  //    Les DEUX pays partent ensemble (05/09) : leurs sites sont indépendants,
  //    le plafond Zyte régule ; la médiane cible n'est lue qu'après.
  const [targetScrape, sourceScrape] = await Promise.all([
    scrapeCountry(s, s.target_country, s.trim_target, name),
    scrapeCountry(s, s.source_country, s.trim, name),
  ]);
  const targetPrices = targetScrape.flatMap((r) => r.listings)
    .map((l) => (typeof l.price === 'number' ? l.price : null))
    .filter((p): p is number => p != null && p >= MIN_PRICE_EUR);
  let medianSource = 'jour';
  let median = cheapMedian(targetPrices);
  if (median == null) {
    median = await targetCheapMedian(s);
    medianSource = median != null ? 'observations MI' : 'inconnue';
  }

  // 2) PAYS SOURCE : le flux d'annonces à traiter (déjà scrapé ci-dessus).
  const nowIso = new Date().toISOString();
  let scanned = 0, fresh = 0, drops = 0, noUrl = 0;

  for (const { site, listings } of sourceScrape) {
    for (const l of listings) {
      const price = typeof l.price === 'number' ? l.price : null;
      if (price == null || price < MIN_PRICE_EUR) continue;
      // Kilométrage max : filtre dur même si le site a ignoré le paramètre.
      if (s.mileage_max != null && typeof l.mileage === 'number' && l.mileage > s.mileage_max) continue;
      if (s.mileage_min != null && typeof l.mileage === 'number' && l.mileage < s.mileage_min) continue;
      scanned++;
      const listingUrl = (l.listing_url ?? '').trim();
      if (!listingUrl.startsWith('http')) { noUrl++; continue; } // sans URL stable, pas de diff fiable
      const gap = median != null ? median - price : null;
      // Médiane cible INCONNUE ≠ écart favorable : l'ancien `gap == null →
      // inRange` déversait tout le scrape en inbox (« YARIS CROSS TRAIL »
      // FR→FR, cible 0 prix : 119 annonces à traiter d'un coup, 01/08).
      // Sans médiane, les annonces sont stockées hors écart (diagnostic
      // « vues hors écart » visible) et reviendront quand la cible parlera.
      const inRange = gap != null && gap >= s.price_gap_min && gap <= s.price_gap_max;
      const prior = seen.get(listingUrl);

      if (!prior) {
        // Premier passage compris : ce qui matche les critères va dans la
        // boîte tout de suite — on traite les annonces dès le départ.
        // SAUF un véhicule déjà EN NÉGOCIATION (règle Channing 29/07) : il ne
        // re-apparaît jamais dans les résultats, il vit dans l'onglet Ventes.
        const status = negoUrls.has(listingUrl) ? 'saved' : inRange ? 'inbox' : 'dismissed';
        const { data: ins } = await supabase.from('daily_search_hits').insert({
          search_id: s.id, user_id: s.user_id, listing_url: listingUrl,
          title: l.title ?? '', price, year: l.year ?? null, mileage: l.mileage ?? null,
          fuel: s.fuel, site, source_country: s.source_country,
          target_median: median, price_gap: gap, kind: 'new', status,
          first_seen_at: nowIso, last_seen_at: nowIso,
        }).select('id').maybeSingle();
        if (ins) seen.set(listingUrl, { id: ins.id, price, status });
        if (status === 'inbox') fresh++;
      } else if (prior.price != null && price <= prior.price - REAL_DROP_EUR) {
        // Baisse réelle : elle re-rentre dans la boîte, même si déjà triée —
        // SAUF « hors critères » (définitif, règle 28/07) et SAUF un véhicule
        // en négociation (règle 29/07 : validé = plus jamais dans le feed).
        // « pas de deal » (négociation supprimée en archivant, 07/09) : définitif aussi.
        const canReturn = prior.resolution !== 'hors_criteres' && prior.resolution !== 'pas_de_deal' && prior.status !== 'saved';
        const status = inRange && canReturn ? 'inbox' : prior.status;
        const dropPatch = {
          kind: 'price_drop', previous_price: prior.price, price,
          target_median: median, price_gap: gap, status, last_seen_at: nowIso,
          ...(status === 'inbox' ? { resolution: null } : {}),
        };
        // `dropped_at` (12/09) : la DATE de la baisse qui fait rentrer
        // l'annonce dans la boîte — jamais retouchée ensuite (last_seen_at,
        // lui, bouge à chaque vague : il faussait le compteur de leads).
        // Colonne absente (SQL du 12/09 pas collé) → même écriture sans elle.
        const withDate = status === 'inbox' ? { ...dropPatch, dropped_at: nowIso } : dropPatch;
        const dropRes = await supabase.from('daily_search_hits').update(withDate as never).eq('id', prior.id);
        if (dropRes.error && withDate !== dropPatch && /dropped_at|column|schema cache/i.test(dropRes.error.message)) {
          await supabase.from('daily_search_hits').update(dropPatch).eq('id', prior.id);
        }
        seen.set(listingUrl, { ...prior, price, status, resolution: status === 'inbox' ? null : prior.resolution });
        if (status === 'inbox') drops++;
      } else if (prior.resolution === 'plus_disponible' && prior.status === 'dismissed') {
        // « Plus disponible » (option Channing 25/08) : le LIEN avait été
        // marqué mort à la main — le revoir dans un scrape postérieur prouve
        // le contraire (annonce revenue en ligne, ou marquage erroné) :
        // l'annonce redevient triable. Hors écart, elle reste archivée mais
        // nettoyée de son motif (le flux la reprendra si l'écart parle).
        // Une annonce repostée sous une NOUVELLE URL re-rentre déjà par la
        // voie normale : l'anti-doublon est par URL, jamais par contenu.
        const status = inRange && !negoUrls.has(listingUrl) ? 'inbox' : 'dismissed';
        await supabase.from('daily_search_hits').update({
          status, resolution: null, target_median: median, price_gap: gap, last_seen_at: nowIso,
        }).eq('id', prior.id);
        seen.set(listingUrl, { ...prior, status, resolution: null });
        if (status === 'inbox') {
          fresh++;
          console.warn(`[DAILY] « ${name} »: annonce marquée « plus disponible » revue en ligne — remise à traiter (${listingUrl.slice(0, 90)})`);
        }
      } else {
        await supabase.from('daily_search_hits').update({ last_seen_at: nowIso }).eq('id', prior.id);
      }
    }
  }

  await supabase.from('daily_searches').update({ last_run_at: nowIso, updated_at: nowIso }).eq('id', s.id);
  // Détail PAR SITE dans la boîte noire : un site à 0 sur une recherche qui
  // devrait rendre (LBC rafale du 28/07) devient visible immédiatement.
  const perSite = (arr: Array<{ site: string; listings: unknown[]; failed?: boolean }>) =>
    arr.map((x) => `${x.site} ${x.failed ? '✗' : x.listings.length}`).join(' · ') || 'aucun site';
  const failedSites = [...sourceScrape, ...targetScrape].filter((x) => x.failed).map((x) => x.site);
  console.warn(
    `[DAILY] « ${name} » (${s.source_country}→${s.target_country}) : source ${sourceScrape.length} site(s)/${scanned} annonces [${perSite(sourceScrape)}], `
    + `cible ${targetScrape.length} site(s)/${targetPrices.length} prix [${perSite(targetScrape)}], ${fresh} nouvelle(s), ${drops} baisse(s)`
    + (median != null ? ` · médiane cible ${median.toLocaleString('fr-FR')} € (${medianSource})` : ' · médiane cible inconnue (RIEN de montré : annonces gardées hors écart jusqu\'à ce que la cible parle)')
    + (noUrl > 0 ? ` · ${noUrl} sans URL ignorées` : '')
    + (failedSites.length ? ` · ✗ ${failedSites.length} site(s) en échec` : ''),
  );
  return { failedSites };
}
