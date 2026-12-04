/**
 * STOCK D'UNE CONCESSION (30/09, demande Channing : « dans la carte, un bouton
 * quand un site vitrine peut être scrappé : la liste de leurs voitures et ce
 * qui manque par rapport au dernier relevé — vélocité et force de
 * proposition »).
 *
 * Un site de concession n'est pas une place de marché : pas d'URL de
 * recherche, une seule page « aanbod / occasions » et un fournisseur de site
 * derrière. Trois fournisseurs reconnus sur PREUVE (recon du 30/09, sans
 * navigateur, sans Zyte) :
 *   - dvnl       (Auto Smeeing)      : JSON `vehicle-overview-initial-state`
 *                                       dans la page, 20 par page, `pages.total`,
 *                                       plaque, VIN, km, année, énergie, boîte,
 *                                       date de mise en ligne (createdAt) ;
 *   - datamotive (Century, Next.js)  : JSON-LD ItemList de Car, 12 par page,
 *                                       `numberOfItems`, marque / modèle / prix ;
 *   - autodata   (Krimpenerwaard)    : POST /pages/find-autodata-vehicle-data
 *                                       avec cookie de session + jeton CSRF lu
 *                                       dans la page, 6 cartes HTML par page.
 *
 * Chaque relevé est persisté : network_stock_vehicles (une ligne par voiture
 * et par concession, first_seen / last_seen / gone_at, prix précédent) et
 * network_stock_runs (bilan). Le DIFF entre deux relevés = vélocité :
 * disparus = vendus (ou retirés), nouveaux = arrivages, prix changés.
 *
 * Accès direct (fetch) : ces sites ne bloquent pas ; jamais de Zyte ici.
 */
import { sharedSupabase as supabase } from '../src/lib/supabaseShared';
import { recordLearningCase, resolveLearningCase } from './learningBox';
import { fetchHtmlWithZyte } from './scraper';
import { getFxRates } from './fx';
import { powerFromText } from '../src/lib/powerText';
import { pageAll } from '../src/lib/pageAll';
import { fuelFamily, gearboxFamily } from '../src/lib/vehicleFamilies';

export type DealerProvider = 'estorik' | 'dvnl' | 'dvapi' | 'datamotive' | 'dmapi' | 'autodata' | 'listerpage' | 'cmsms' | 'cartelcaw' | 'dtcvm' | 'carcards' | 'autrado' | 'carzilla' | 'hexon' | 'kamux' | 'openflex' | 'autopolis' | 'webspark' | 'catalogpager' | 'flexicar' | 'interstrip' | 'shopware' | 'wpcarsync' | 'divivoertuig' | 'carwp' | 'regeljelease' | 'vgrf' | 'yooflex' | 'dutchvans' | 'vehiclelistapi' | 'rswusato' | 'eveho' | 'jetlisting' | 'gatsbyvehicles' | 'autopalace' | 'autosphere' | 'carsearchwp' | 'stocklisting' | 'sfxlisting' | 'infinit' | 'acaicms' | 'carmarketb2c' | 'audaris' | 'kleynvans' | 'ocasionplus' | 'autralis' | 'carlution' | 'cfdnext' | 'dasweltauto' | 'pewneauto' | 'vwgmarket' | 'bmwused' | 'kiaosp' | 'pappas' | 'jpauto' | 'fwcars' | 'mbmauto' | 'dunaauto' | 'schiller' | 'petranyi' | 'leierauto' | 'skodastock' | 'kiaihned' | 'autobazareu' | 'hedin' | 'kiaused' | 'todosjazdene' | 'cardveicolo' | 'youcan' | 'ibilista' | 'nuxtvehicles' | 'autoit' | 'occasionload' | 'easysite' | 'productfilter' | 'carsgrid' | 'nextcars' | 'carclicked' | 'sucars' | 'bilinfo' | 'attityde' | 'fluidcards' | 'datavehicle' | 'jetbrugte' | 'bilinfolist' | 'caritem' | 'suzukinl' | 'allwheels' | 'jetcards' | 'tcresults' | 'vehicleresult' | 'datacar' | 'pagepreview' | 'sdatacars' | 'fwpcatalog' | 'carspecs' | 'bee2link' | 'ponukacms' | 'avaggw' | 'pxcamm' | 'redsuzuki' | 'infomotori' | 'vcardauto' | 'kaiscars' | 'bdtcards' | 'rsausedcar' | 'initialdatafi' | 'bytbilap' | 'suzukide' | 'bytbilhandlare' | 'facetwpcars' | 'niteacars' | 'kbcards' | 'sitevehicles';
const PROVIDERS_KNOWN: DealerProvider[] = ['estorik', 'dvnl', 'dvapi', 'datamotive', 'dmapi', 'autodata', 'listerpage', 'cmsms', 'cartelcaw', 'dtcvm', 'carcards', 'autrado', 'carzilla', 'hexon', 'kamux', 'openflex', 'autopolis', 'webspark', 'catalogpager', 'flexicar', 'interstrip', 'shopware', 'wpcarsync', 'divivoertuig', 'carwp', 'regeljelease', 'vgrf', 'yooflex', 'dutchvans', 'vehiclelistapi', 'rswusato', 'eveho', 'jetlisting', 'gatsbyvehicles', 'autopalace', 'autosphere', 'carsearchwp', 'stocklisting', 'sfxlisting', 'infinit', 'acaicms', 'carmarketb2c', 'audaris', 'kleynvans', 'ocasionplus', 'autralis', 'carlution', 'cfdnext', 'dasweltauto', 'pewneauto', 'vwgmarket', 'bmwused', 'kiaosp', 'pappas', 'jpauto', 'fwcars', 'mbmauto', 'dunaauto', 'schiller', 'petranyi', 'leierauto', 'skodastock', 'kiaihned', 'autobazareu', 'hedin', 'kiaused', 'todosjazdene', 'cardveicolo', 'youcan', 'ibilista', 'nuxtvehicles', 'autoit', 'occasionload', 'easysite', 'productfilter', 'carsgrid', 'nextcars', 'carclicked', 'sucars', 'bilinfo', 'attityde', 'fluidcards', 'datavehicle', 'jetbrugte', 'bilinfolist', 'caritem', 'suzukinl', 'allwheels', 'jetcards', 'tcresults', 'vehicleresult', 'datacar', 'pagepreview', 'sdatacars', 'fwpcatalog', 'carspecs', 'bee2link', 'ponukacms', 'avaggw', 'pxcamm', 'redsuzuki', 'infomotori', 'vcardauto', 'kaiscars', 'bdtcards', 'rsausedcar', 'initialdatafi', 'bytbilap', 'suzukide', 'bytbilhandlare', 'facetwpcars', 'niteacars', 'kbcards', 'sitevehicles'];

/**
 * BOÎTE À APPRENDRE (01/10, demande Channing) : une vitrine inconnue n'est
 * pas qu'une erreur, c'est un cas à traiter ensemble plus tard. Le relevé
 * échoue (rien d'inventé) ET le cas est enregistré dans learning_cases avec
 * l'hôte, le titre de la page et les indices techniques repérés.
 */
export class UnknownDealerSiteError extends Error {
  constructor(message: string, public readonly site: { host: string; url: string; title: string | null; hints: string[] }) { super(message); }
}
const SITE_HINTS: Array<[string, RegExp]> = [
  ['wordpress', /wp-content|wp-json/i], ['hexon', /hexon/i], ['nextjs', /__NEXT_DATA__|_next\/static/i], ['nuxt', /__NUXT__|_nuxt\//i],
  ['drupal', /drupalSettings|\/sites\/default\/files/i], ['typesense', /typesense/i], ['algolia', /algolia/i], ['elastic', /elasticsearch|appbase/i],
  ['dvnl-media', /export\.dv\.nl|doorlinkenvoorraad/i], ['autotrack', /autotrack/i], ['shopify', /cdn\.shopify/i], ['wix', /wixstatic|wix\.com/i],
  ['angular', /ng-version=/i], ['react', /data-reactroot|react-dom/i], ['vue', /data-v-[0-9a-f]{6,}|vue\.runtime/i], ['json-ld', /ld\+json/i], ['iframe', /<iframe[^>]+src="https?:\/\/(?!www\.)[^"]+"/i],
];
export function siteHints(html: string): string[] {
  return SITE_HINTS.filter(([, re]) => re.test(html)).map(([name]) => name);
}

/**
 * STATUT D'UNE ANNONCE (01/10, constat Channing sur Auto Smeeing : « 0 € »
 * dans le relevé pour des voitures « Op aanvraag » / « Binnenkort verwacht »).
 * Un prix absent n'est JAMAIS 0 € : price = null et le statut dit pourquoi,
 * sur TOUS les fournisseurs :
 *   price_on_request — le site n'affiche pas de prix (« op aanvraag »)
 *   expected         — annoncée, pas encore livrée (« binnenkort verwacht »)
 *   reserved         — réservée (« gereserveerd »)
 *   sold             — vendue mais encore affichée (« verkocht »)
 * null = en vente, prix affiché.
 */
export type DealerVehicleStatus = 'price_on_request' | 'expected' | 'reserved' | 'sold';

export interface DealerVehicle {
  external_id: string; url: string | null; title: string; brand: string | null; model: string | null;
  price: number | null; km: number | null; year: number | null; fuel: string | null; gearbox: string | null;
  plate: string | null; vin: string | null; body: string | null; image: string | null; listed_at: string | null;
  status: DealerVehicleStatus | null;
  /** Devise du prix TEL QU'AFFICHÉ par le site ('EUR' par défaut ; 'DKK' raevhede.dk 06/10). */
  currency?: string;
  /** Puissance en chevaux (02/11) : donnée structurée du site, sinon lue dans le titre à l'enregistrement. */
  power_ch?: number | null;
  /** Lieu / agence affiché sur la carte (05/11, VPN Autos : sert à filtrer une agence du réseau). */
  location?: string | null;
}

/** Prix > 0 sinon null — un 0 € de site est un prix absent, pas un prix. */
const priceOrNull = (v: unknown): number | null => { const n = num(v); return n != null && n > 0 ? n : null; };
/** Chemin d'une adresse (« https://www.vanmossel.nl/voorraad/3473-… » → « /voorraad/3473-… »). */
const pathOfUrl = (u: string): string => { try { return new URL(u).pathname; } catch { return u.replace(/^https?:\/\/[^/]+/, ''); } };
/**
 * PRIX DANS LA CHARGE NUXT (14/11, contrôle de la règle du 13/11) : la page Nuxt 3 embarque
 * <script id="__NUXT_DATA__"> (format « devalue » : un tableau plat où chaque objet renvoie à ses valeurs par
 * indice). Chaque voiture y est un objet { id: "19926744-1", slug: "audi-q2-…-2018", price: { purchase: {
 * formatted: "€ 14.500", original: { amount }, discount: { isDiscounted } } } } — le prix d'achat structuré, rattaché
 * à la voiture par son adresse (/voorraad/<id>-<slug>), sans dépendre de l'ordre des montants dans le HTML.
 * Rend « <id>-<slug> » → prix d'achat en euros (> 0). Vide si la page n'a pas de charge Nuxt.
 */
export function nuxtPurchasePrices(html: string): Map<string, number> {
  const out = new Map<string, number>();
  const raw = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!raw) return out;
  let a: unknown[];
  try { a = JSON.parse(raw) as unknown[]; } catch { return out; }
  // Valeur d'un indice, enveloppes Reactive / Ref suivies (["Reactive", 12] → a[12]).
  const at = (i: unknown): unknown => {
    let x: unknown = typeof i === 'number' && i >= 0 && i < a.length ? a[i] : undefined;
    for (let k = 0; k < 4 && Array.isArray(x) && typeof x[0] === 'string' && /Ref|Reactive/.test(x[0]); k++) x = a[x[1] as number];
    return x;
  };
  const obj = (x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
  for (const x of a) {
    const o = obj(x);
    if (!o || !('id' in o) || !('slug' in o) || !('price' in o)) continue;
    const id = at(o.id), slug = at(o.slug);
    const formatted = at(obj(at(obj(at(o.price))?.purchase))?.formatted);
    const eur = typeof formatted === 'string' ? priceOrNull(formatted) : null;
    if (typeof id === 'string' && typeof slug === 'string' && eur != null) out.set(`${id}-${slug}`, eur);
  }
  return out;
}
/** Dernier segment d'une adresse de fiche (« https://www.vanmossel.nl/voorraad/19926744-1-audi-q2-… » → « 19926744-1-audi-q2-… »). */
export const lastSegment = (u: string) => u.replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop() ?? '';
/** Prix lu dans chaque CARTE d'une liste : la page est découpée au premier lien de chaque véhicule (« /voorraad/… »),
 *  le premier montant « € 24.740 » du segment est celui de la carte (13/11, Van Mossel : 22 cartes, 22 prix). Le montant
 *  de la REMISE (« Jouw korting: € 7.610 ») et l'ANCIEN prix barré (<span class="… line-through">€ 60.600</span>) sont
 *  ôtés d'abord (18/11 : ID.7 enregistrée à 7 610 € au lieu de 52 990 €, 5008 à 6 800 € au lieu de 47 940 €). */
export function cardPricesByHref(html: string): Map<string, number> {
  const firsts = new Map<string, number>();
  for (const m of html.matchAll(/href="(\/[a-z-]+\/\d{5,}[^"]*)"/g)) if (!firsts.has(m[1])) firsts.set(m[1], m.index ?? 0);
  const order = [...firsts.entries()].sort((a, b) => a[1] - b[1]);
  const out = new Map<string, number>();
  for (let i = 0; i < order.length; i++) {
    const seg = html.slice(order[i][1], i + 1 < order.length ? order[i + 1][1] : order[i][1] + 12_000)
      .replace(/<(\w+)[^>]*\bline-through\b[^>]*>[^<]*<\/\1>/g, ' ')
      .replace(/(?:korting|voordeel|remise|rabatt|sconto|descuento|discount|you save)[^€<]{0,30}€\s?[\d.\s]+/gi, ' ');
    const m = seg.match(/€\s?(\d{1,3}(?:[.\s]\d{3})+|\d{4,6})(?![\d,.])/);
    if (m) out.set(order[i][0], Number(m[1].replace(/[.\s]/g, '')));
  }
  return out;
}

/** Statut depuis un texte libre du site (libellé de sticker, texte de carte). */
function statusFromText(text: string | null | undefined): DealerVehicleStatus | null {
  const t = String(text ?? '').toLowerCase();
  if (!t) return null;
  if (/verkocht|vendu|sold|venduto|vendido/.test(t)) return 'sold';
  if (/gereserveerd|réservé|reserve[dr]|riservat|reservad/.test(t)) return 'reserved';
  if (/verwacht|binnenkort|expected|coming soon|in arrivo|próximamente|bientôt/.test(t)) return 'expected';
  if (/op aanvraag|on request|sur demande|su richiesta|a consultar|prijs n\.?o\.?t\.?k/.test(t)) return 'price_on_request';
  return null;
}

/** `declared` = total annoncé par le site lui-même (null = inconnu) ; `total` y
 *  replie sur le nombre lu. Seul `declared === 0` vaut « stock vide » (BYMYCAR
 *  02/10 : total inconnu → 0 → le garde-fou se taisait). */
export interface DealerStockResult { provider: DealerProvider; total: number | null; declared: number | null; vehicles: DealerVehicle[]; pages: number; warnings: string[] }

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
const MAX_PAGES = 150;
const PAGE_DELAY_MS = 250;
/** Pause entre deux requêtes sur un même site pour les lecteurs du 14/11 : la règle de politesse de la mission
 *  (« pas plus d'une requête toutes les 350 ms par site »), plus stricte que PAGE_DELAY_MS (250 ms). */
const SITE_DELAY_MS = 350;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** POLITESSE, PLANCHER COMMUN (18/11, règle de la mission : « pas plus d'une requête toutes les 350 ms par site ») :
 *  les pauses des lecteurs (PAGE_DELAY_MS 250 ms, SITE_DELAY_MS) se comptent après la réponse, et certains appels
 *  (compteurs d'un moteur de recherche, formulaire) suivaient une page sans pause. getText réserve donc à chaque
 *  requête un créneau par hôte, au moins 350 ms après le DÉPART de la précédente vers le même hôte — pour tous les
 *  lecteurs, fiches détail comprises. Exporté pour le test. */
export const SITE_MIN_GAP_MS = 350;
const siteSlots = new Map<string, number>();
export function reserveSiteSlot(host: string, now = Date.now(), slots: Map<string, number> = siteSlots): number {
  const slot = Math.max(now, (slots.get(host) ?? -Infinity) + SITE_MIN_GAP_MS);
  slots.set(host, slot);
  return slot - now;
}

/**
 * SITE DERRIÈRE CLOUDFLARE (02/10, Vallei Auto Groep : « page du stock :
 * HTTP 403 », en-tête cf-mitigated: challenge, page « Just a moment… »).
 * La lecture directe est refusée quels que soient les en-têtes. Repli :
 * Zyte (débloqueur brut d'abord, navigateur ensuite) — payant, donc compté
 * et dit dans le bilan du relevé. Sans clé Zyte ou si Zyte échoue aussi :
 * DealerSiteBlockedError → cas « dealer_site_blocked » dans la boîte.
 */
export class DealerSiteBlockedError extends Error {
  constructor(message: string, public readonly site: { host: string; url: string; guard: string }) { super(message); }
}
let zyteCallsThisRun = 0;
const isChallenge = (status: number, headers: Headers, text: string) =>
  (status === 403 || status === 503) && (headers.get('cf-mitigated') === 'challenge' || /just a moment|cf-chl|challenge-platform|_cf_chl/i.test(text.slice(0, 20_000)));

async function getText(url: string, init?: RequestInit, opts?: { noZyte?: boolean }): Promise<{ status: number; text: string; headers: Headers }> {
  let host = '';
  try { host = new URL(url).hostname; } catch { /* adresse invalide : fetch le dira */ }
  if (host) { const wait = reserveSiteSlot(host); if (wait > 0) await sleep(wait); }
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 30_000);
  let direct: { status: number; text: string; headers: Headers };
  try {
    const res = await fetch(url, { ...init, headers: { 'user-agent': UA, 'accept-language': 'nl,en;q=0.8,fr;q=0.6', ...(init?.headers as Record<string, string> | undefined) }, signal: ctrl.signal, redirect: 'follow' });
    direct = { status: res.status, text: await res.text(), headers: res.headers };
  } finally { clearTimeout(t); }
  const method = (init?.method ?? 'GET').toUpperCase();
  if (method !== 'GET' || opts?.noZyte || !isChallenge(direct.status, direct.headers, direct.text)) return direct;
  // Repli Zyte : brut (débloqueur, le plus efficace sur les pages servies),
  // puis navigateur. Chaque appel est compté pour le bilan.
  for (const override of [{ httpResponseBody: true as const, geolocation: 'NL' }, { javascript: true as const, geolocation: 'NL' }]) {
    zyteCallsThisRun++;
    const r = await fetchHtmlWithZyte(url, 1, override as never);
    if (r.html && !/just a moment|cf-chl|challenge-platform/i.test(r.html.slice(0, 20_000))) {
      return { status: 200, text: r.html, headers: new Headers({ 'x-ada-via': 'zyte' }) };
    }
    if (r.status === 401 || r.status === 402 || r.status === 403) break; // compte Zyte bloqué : inutile d'insister
  }
  throw new DealerSiteBlockedError(
    `page du stock : HTTP ${direct.status} — site protégé par Cloudflare, lecture directe refusée et Zyte n'a pas rendu la page`,
    { host: new URL(url).hostname, url, guard: 'cloudflare' },
  );
}

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  // « € 25.950,- » (notation néerlandaise, Mengelers 02/10) : le « ,- » final
  // n'est pas une décimale — retiré avant lecture.
  const n = Number(String(v).replace(/,-\s*$/, '').replace(/[^\d.,-]/g, '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const decode = (s: string) => s.replace(/&euro;/g, '€').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"');
const stripTags = (s: string) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const withPage = (url: string, page: number): string => {
  const u = new URL(url);
  // Pagination par DÉCALAGE (Wassink 06/10 : « ?from=0&size=12 » — `page=2`
  // y est ignoré, la page 1 revient et le relevé s'arrêtait à 12 / 1 110).
  const size = Number(u.searchParams.get('size') ?? '');
  if (u.searchParams.has('from') && Number.isFinite(size) && size > 0) {
    u.searchParams.set('from', String((page - 1) * size));
    return u.toString();
  }
  u.searchParams.set('page', String(page));
  return u.toString();
};

/**
 * Marque + modèle depuis le titre d'une vitrine qui ne les sépare pas
 * (autodata : « Toyota Yaris 1.5 Hybrid Sport », « Mercedes-Benz G-Klasse 63
 * AMG », « Land Rover Range Rover Evoque »). Sans modèle, le résumé par
 * modèle de l'outil MCP groupait par marque seule (constat 30/09).
 */
const TWO_WORD_BRANDS = ['alfa romeo', 'land rover', 'aston martin', 'rolls royce', 'rolls-royce', 'lynk & co', 'mercedes benz', 'great wall', 'mg motor'];
const TWO_WORD_MODELS = ['model', 'range', 'grand', 'serie', 'série', 'classe', 'klasse', 'santa', 'ds', 'id.', 'e-', 'c-', 'a-', 'b-', 'v-', 'x-', 'ioniq'];
export function splitTitle(title: string): { brand: string | null; model: string | null } {
  const words = title.replace(/\s+/g, ' ').trim().split(' ');
  if (words.length === 0 || !words[0]) return { brand: null, model: null };
  const two = words.length >= 2 ? `${words[0]} ${words[1]}`.toLowerCase() : '';
  const brandLen = TWO_WORD_BRANDS.includes(two) ? 2 : 1;
  const brand = words.slice(0, brandLen).join(' ');
  const rest = words.slice(brandLen);
  if (rest.length === 0) return { brand, model: null };
  const first = rest[0].toLowerCase();
  const numberedSeries = /^\d$/.test(rest[0]) && /^(serie|series|série|reeks)$/i.test(rest[1] ?? ''); // « BMW 3 Serie 320i »
  const modelLen = rest.length >= 2 && (TWO_WORD_MODELS.includes(first) || numberedSeries || /^[a-z]-$/i.test(rest[0])) ? 2 : 1;
  return { brand, model: rest.slice(0, modelLen).join(' ') };
}

// ── Détection ───────────────────────────────────────────────────────────────
export function detectDealerProvider(html: string): DealerProvider | null {
  // ESTORIK (21/11, Espace H — BMW/MINI Strasbourg) : la liste des occasions est un contrôleur Stimulus « vo-listing »
  // vide, rempli par l'API JSON /cms/front/request/products (marque, modèle, version, prix, km, année, énergie, boîte,
  // châssis, photos, carrosserie) — tout y est, sans fiche à ouvrir.
  if (/data-controller="[a-z0-9-]+--vo-listing"/.test(html) && /data-detail-page="/.test(html)) return 'estorik';
  if (/id="vehicle-overview-initial-state"/.test(html)) return 'dvnl';
  if (/find-autodata-vehicle-data/.test(html)) return 'autodata';
  // Avant datamotive : ces pages portent AUSSI un JSON-LD ItemList, mais aux
  // prix de leasing mensuels (Wassink 06/10 : « 554 € » pour une 308).
  if (/window\.dtcVm\.initialHits\s*=\s*\{/.test(html)) return 'dtcvm';
  // dtcvm « next » (Kooijman Autogroep, 09/11) : même plateforme (plugin voorraad de Powerkraut), mais la page
  // /occasion-voorraad/ est rendue par Vue dans <div id="nextVoorraad"> sans initialHits ; ses filtres sont dans
  // window.dtcVm.seoListingFilters → le lecteur relit la page classique /voorraad/ avec ces filtres.
  if (/id="nextVoorraad"/.test(html) && /window\.dtcVm\.seoListingFilters\s*=/.test(html)) return 'dtcvm';
  // dtcvm « vm-next » sans liste (Bennie Wilmink, 18/11) : /voorraad/ n'est qu'un gabarit Vue vide (« vm-c-results »,
  // v-cloak), sans initialHits ni #nextVoorraad ; les voitures viennent de l'API ESP de DTC Media appelée avec une clé
  // publique (interdite ici) → le lecteur passe par le plan de site « voorraad-sitemap.xml » et le JSON-LD des fiches.
  if (/id="wp-vm-next-variables-js-before"/.test(html) && /var dtcVmVariables\s*=/.test(html) && /class="vm-c-results"/.test(html)) return 'dtcvm';
  // Cartes HTML à attributs data-* (raevhede.dk 06/10 : <a class="car-card"
  // data-make data-model data-year data-price data-km …>, tout le stock sur
  // une page, filtres côté client).
  if (/<a[^>]+class="[^"]*\bcar-card\b[^"]*"[^>]+data-price=/.test(html)) return 'carcards';
  // autrado (Autexx, 08/10) : cartes <article class="c-vehicle" data-id>, images img.autrado.de.
  if (/class="c-vehicles-list__item/.test(html) && /class="c-vehicle\b[^"]*"[^>]*data-id="\d+"/.test(html)) return 'autrado';
  // carzilla (Bierschneider, 11/10) : cartes « cc-vehicle », contrôleur Angular ResultsItemController, pages « ?cp=N ».
  if (/class="cc-vehicle card/.test(html) && /cc-link-vehicle-detail/.test(html)) return 'carzilla';
  // hexon (Oostendorp Automotive, 14/10) : cartes <div class="card-car-slider" data-voertuignrhexon="…">, 21 par page, « ?from=21 ».
  if (/data-voertuignrhexon="\d+"/.test(html) && /card_content__title/.test(html)) return 'hexon';
  // kamux (Kamux, Finlande / Suède / Allemagne, 02/11) : Next.js, liste servie par /api/search (JSON) ; la page porte « outletPhoneNumberMap ».
  if (/"outletPhoneNumberMap"/.test(html) && /kamux/i.test(html)) return 'kamux';
  // openflex (Vikings Auto, 04/11) : liste PHP « listeproduits », cartes <a href="/occasions/…-<id>.html"> avec
  // <span class="nom">, <span class="vehiculeinfos">2016 / 123844km / Essence</span>, <span class="prix">, pages « entrant=N ».
  if (/class="vehiculeinfos"/.test(html) && /class="nom"/.test(html) && /entrant=\d+|résultat\(s\)/.test(html)) return 'openflex';
  // autopolis (autopolis.sk, 04/11) : cartes <div class="car-item"> avec car-item__title et paires paramètre/valeur, « strana=N ».
  if (/class="car-item__title"/.test(html) && /car-item__parameter-info/.test(html)) return 'autopolis';
  // autopalace (Auto Palace Bratislava, 18/11) : CMS maison « locator version2 » (data-domain-code), cartes
  // <div class="cell slice-N item …"> avec tags registration / mileage / fuel / power / vin, pages « /page:N ».
  if (/data-domain-code="[^"]+"/.test(html) && /class="cell slice-\d+ item/.test(html) && /class="tag vin"/.test(html)) return 'autopalace';
  // autosphere (Emil Frey France, 18/11) : Next.js ; la page /recherche porte dans son flux RSC « initialValues":{"total":N »
  // (échappé \") et des photos media.autosphere.fr ; la liste vient de l'API du site /api/stock/vehicles.
  if (/initialValues\\?":\{\\?"total\\?":\d+/.test(html) && /media\.autosphere\.fr/.test(html)) return 'autosphere';
  // carsearchwp (Auto Brass, 18/11) : WordPress + extension « car-search-plugin » (API REST car-search/v1, aussi sur l'accueil).
  if (/\/wp-content\/plugins\/car-search-plugin\//.test(html)) return 'carsearchwp';
  // stocklisting (Groupe Sellens, De Willermin, 18/11) : site ASP.NET maison, cartes <a class="stock-listing--card …">,
  // pagination « stock-pagination » / « bouton-page » data-page, « ?page=N » rendu serveur.
  if (/<a class="stock-listing--card[^"]*" href="/.test(html) && /class="stock-pagination/.test(html)) return 'stocklisting';
  // sfxlisting (SCALA, 18/11) : WordPress + extension « scala-flux », <div class="sfx-listing-wrap">, cartes sfx-card.
  if (/class="sfx-listing-wrap"/.test(html) && /<article class="sfx-card" data-id="\d+"/.test(html) && /class="sfx-card-prix"/.test(html)) return 'sfxlisting';
  // webspark / dealerk (Cobredia, 04/11) : WordPress + plugin webspark, cartes « vcard » data-id, paires label/info, « page=N ».
  // 04/11 : variante compacte (Bony, Sofibrie, Edenauto, SIPA) — pas d'étiquettes, la ligne « 12/2025 - 10 Km - Hybride »
  // est dans vcard-consumption__title.
  if (/vcard-main-info__make-model/.test(html) && /vcard-submain-info__label|vcard-consumption__title|vcard-icons-info__item-label/.test(html)) return 'webspark';
  // webspark, gabarit « vcard-extended » (Buttiens, BE, 27/11) : mêmes cartes « vcard » data-id, infos en « extra--item ».
  if (/vcard-extended-main-info--extra--item/.test(html) && /class="vcard--link"/.test(html) && /class="card [^"]*\bvcard\b[^"]*" data-id="\d+"/.test(html)) return 'webspark';
  // flexicar (ES, 04/11) : Next.js, la liste vient de services.flexicar.es/api/v1/vehicles (12 par page).
  if (/__NEXT_DATA__/.test(html) && /"initialVehicles"/.test(html) && /flexicar\.(es|pt)/i.test(html)) return 'flexicar';
  // interstrip (DE, 04/11) : Next.js rendu serveur, grille « vehicle-grid », photos mobile.de (classistatic).
  if (/class="vehicle-grid/.test(html) && /img\.classistatic\.de/.test(html)) return 'interstrip';
  // shopware (Bleker, 04/11) : boutique Shopware, cartes « product-box box-vehicle », pages « p=N ».
  if (/product-box box-vehicle/.test(html) && /Fahrzeugnr\./.test(html)) return 'shopware';
  // wpcarsync (Voets, 04/11) : WordPress + plugin wpcarsync, cartes « voets_single_vehicle », pages « /page/N/ ».
  if (/voets_single_vehicle/.test(html) && /price_brutto/.test(html)) return 'wpcarsync';
  // divivoertuig (Van Dijk, 04/11) : WordPress Divi, cartes <article class="item"> avec « voertuig-prijs ».
  if (/class="voertuig-prijs"/.test(html) && /class="item-content"/.test(html)) return 'divivoertuig';
  // carwp (C.A.R, 04/11) : WordPress maison, une page par marque « /occasions/occasions-<marque>/ », cartes data-ref.
  if (/class="vo car-name"/.test(html) && /class="vo car-prix"/.test(html)) return 'carwp';
  // regeljelease (Van der Wal Vans, 04/11) : cartes « card-click » data-advertiser-id, pages « ?page=N ».
  if (/card-click/.test(html) && /data-advertiser-id="/.test(html)) return 'regeljelease';
  // vgrf (Škoda Nantes, 04/11) : Joomla VGRF, cartes « ListeNewVoiture », pages « start=N » par 12.
  if (/data-vgrf-module="VehiculesFilterNew"/.test(html) && /ListeNewVoiture/.test(html)) return 'vgrf';
  // yooflex (Groupe Hecquet, 04/11) : WordPress YOOtheme + flux openflex, cartes « result-item », pages « ?paged=N ».
  if (/class="result-item"/.test(html) && /filerender-api\.openflex\.eu/.test(html) && /id="veh-grid"/.test(html)) return 'yooflex';
  // dutchvans (NL, 04/11) : WordPress maison, cartes « item-summary » + « vehicle-specs », pages « ?pagina=N ».
  if (/item-summary/.test(html) && /class="vehicle-specs"/.test(html)) return 'dutchvans';
  // vehiclelistapi (Gruppo Bossoni, 04/11) : liste Vue rendue côté client, l'API du site « /api/filtered-vehicle-list »
  // livre tout (4 017 voitures par pages de 500) avec lien, version, prix, km, année, énergie, boîte, puissance, photo.
  if (/filteredVehicleListUrl\s*=\s*"\/api\/filtered-vehicle-list"/.test(html)) return 'vehiclelistapi';
  // rswusato (Gruppo Ghedini, 04/11) : WordPress thème rswstarter, cartes « card vehicle … usato » avec vehicle-brand /
  // vehicle-model / vehicle-version / vehicle-date / vehicle-km / vehicle-fuel / vehicle-gear / price, pages « /page/N/ ».
  // Variante Spazio Group (22/11) : mêmes cartes, mais les détails sont des « vehicle-detail » sans nom, reconnus à leur
  // icône (fa-road = km, fa-calendar = année, fa-gas-pump = énergie, fa-gears = boîte).
  if (/class="card vehicle[^"]*"/.test(html) && /class="vehicle-brand"/.test(html)
    && (/class="[^"]*\bvehicle-km\b/.test(html) || /class="vehicle-detail"><span class="icon"><i class="[^"]*\bfa-road\b/.test(html))) return 'rswusato';
  // cardveicolo (Centroauto VT, 22/11) : site Next.js, cartes « CardVeicolo-module__<empreinte>__card » rendues côté
  // serveur (titre, « 2021 · 108.688 km · Gasolio · Manuale », « Sede di … », prix), « 116 auto trovate », « ?pagina=N ».
  if (/class="CardVeicolo-module__[\w-]+__card"/.test(html) && /CardVeicolo-module__[\w-]+__dati/.test(html)) return 'cardveicolo';
  // youcan (Gruppo Di.Ba., 23/11) : sites de l'agence You-Can.it, cartes « annuncio » + « info-auto » + « prezzofinale »,
  // « 865 auto trovate - Pagina 1 di 44 », pages « ?pag=N ».
  if (/<div class="annuncio\b/.test(html) && /class="info-auto\b/.test(html) && /class="prezzofinale\b/.test(html)) return 'youcan';
  // ibilista (Autoingros / Gruppo Intergea, 23/11) : sites de l'éditeur IBI, cartes « thmb_veicolo » + « main_data »
  // (Chilometri, Immatricolazione, Alimentazione, Cambio) + « prezzo_esposto », pages « …&page=N » jusqu'à « MaxPage ».
  if (/class="thmb_veicolo\b/.test(html) && /class="main_data\b/.test(html) && /prezzo_esposto/.test(html)) return 'ibilista';
  // nuxtvehicles (Intergea Nord-Est, 23/11) : Nuxt 2, les cartes n'ont que titre et prix ; l'état de la page
  // (« window.__NUXT__=(function(a,b,…){…}(…)) ») porte chaque voiture : km, immatriculation, énergie, boîte, VIN…
  if (/window\.__NUXT__=\(function\(/.test(html) && /serialNumber:"/.test(html) && /mileageKm:/.test(html)) return 'nuxtvehicles';
  // autoit (Danemark, 23/11 : S.E.J. Biler, autohus.dk) : sites Umbraco de l'éditeur AutoIT, formulaire « ait-search »,
  // cartes « vehicle-card » (h2, version, km, année, énergie, « Kontant … kr. »), « N Resultater », « side » / « antal ».
  if (/data-form="ait-search"/.test(html) && /<div class="card\b[^"]*\bvehicle-card\b/.test(html)) return 'autoit';
  // occasionload (Van Ekris, NL, 23/11) : cartes « <a id="occasion-<n°>" … class="card"> » et bouton Alpine.js
  // « loadMore() » (« ?page=N », « lastPage: N »), « N occasions gevonden ».
  if (/<a id="occasion-\d+"\s+href="[^"]+"\s+class="card\b/.test(html) && /function loadMore\(\)/.test(html)) return 'occasionload';
  // easysite (Consilcar, PT, 23/11) : éditeur EasySite (« cdn.easysite.pt/crm_… »), cartes « item_listagem » en
  // microdonnées schema.org Car, suite par « indexload.asp ».
  if (/class="[^"]*\bitem_listagem\b[^"]*"\s+itemscope/.test(html) && /indexload\.asp/.test(html)) return 'easysite';
  // productfilter (Bayern AutoGroup, DK, 25/11) : page rendue avec l'état de sa recherche — facettes « dealername.keyword »
  // et « propellant.keyword » —, voitures par la route « /api/product/filter ».
  if (/"dealername\.keyword":\[\{"key":/.test(html) && /"propellant\.keyword":\[/.test(html)) return 'productfilter';
  // carsgrid (Caripo Biler, DK, 25/11) : tout le stock sur une page, cartes « car car--used card » dans « cars-grid--used ».
  if (/class="[^"]*\bcars-grid--used\b/.test(html) && /class="[^"]*\bcar car--used card\b/.test(html)) return 'carsgrid';
  // carclicked (Sand-Jensen, DK, 25/11) : cartes « carClicked » à microdonnées (modelDate, mileageFromOdometer, fuelType).
  if (/<a data-event="carClicked"/.test(html) && /itemprop="mileageFromOdometer"/.test(html)) return 'carclicked';
  // bilinfo (Meiniche, Procar, DK, 25/11) : stock au format Bilinfo — module « Brugtbilsmodulet » ou « vehiclesArr » dans la page.
  if (/id="usedcarsmodule"\s+src="[^"]*\/bbm\/[0-9a-f-]{36}\.js"/i.test(html) || /vehiclesArr\s*=\s*\[\{"Id":/.test(html)) return 'bilinfo';
  // attityde (Ejvind Nielsen, DK, 26/11) : Umbraco, formulaire « searchForm » qui poste à « /api/search/cars » (tout le stock).
  if (/id="searchForm"\s+x-data="search\(\d+,\s*'[a-z]{2}-[A-Z]{2}'/.test(html) && /<a class="relative z-10 block h-full bg-muted" href="\/biler\//.test(html)) return 'attityde';
  // fluidcards (Arne Poulsen, DK, 26/11) : cartes « /biler-til-salg/<slug>-<n°> » à cases « Modelår / Drivmiddel / Km ».
  if (/<a href="\/biler-til-salg\/[^"]+"\s+class="relative flex flex-col/.test(html) && /opacity-50">\s*Drivmiddel\s*<\/div>/.test(html)) return 'fluidcards';
  // datavehicle (Jens Winther, DK, 26/11) : cartes « data-vehicle » à attributs data-km / data-year / data-price / data-sold.
  if (/\sdata-vehicle\s[^>]*data-km="/.test(html) && /data-sold="/.test(html)) return 'datavehicle';
  // jetbrugte (Bilhuset Haldrup, DK, 26/11) : JetEngine, type de contenu « brugte-biler » (prix « 319.900,- »).
  if (/class="jet-listing-grid__item /.test(html) && /&quot;post_type&quot;:&quot;brugte-biler&quot;/.test(html)) return 'jetbrugte';
  // bilinfolist (Concept Biler, DK, 26/11) : application Vue « car-list » de « pb-elementor-widgets », stock par « /?bilinfo_generate_list ».
  if (/pb-elementor-widgets\/partials\/car-list\/js\/app\./.test(html) && /<div id="app"><\/div>/.test(html)) return 'bilinfolist';
  // caritem (Hyrup & Nielsen, DK, 26/11) : cartes « carItemCarPage » (Årgang, Kilometer, Brændstof, « kr. … ,- »).
  if (/<div class="carItemCarPage">/.test(html) && /<div class="fakeLink">/.test(html)) return 'caritem';
  // jetcards (GSL Groupe, BE, 27/11) : JetEngine + Elementor, cartes à liste d'icônes et prix « js-price », état JetSmartFilters.
  if (/class="jet-listing-grid__item jet-listing-dynamic-post-\d+"/.test(html) && /"jet-engine":\{"default":\{"found_posts":\d+/.test(html) && /js-price/.test(html) && /elementor-icon-list-text/.test(html)) return 'jetcards';
  // tcresults (Vercruyssen, BE, 27/11) : bloc WordPress « tc_results » alimenté par GoCar (cartes « car square », « /aanbod/<n°>/ »).
  if (/id="tc_results"/.test(html) && /class="car-price/.test(html) && /href="\/aanbod\/\d+\//.test(html)) return 'tcresults';
  // vehicleresult (Marvelle, BE, 27/11) : site Astro, cartes « vehicle-result » à attributs data-* dans la grille « occasion-grid ».
  if (/<div class="vehicle-result" data-brand=/.test(html) && /id="occasion-grid"/.test(html)) return 'vehicleresult';
  // datacar (M. Gent, BE, 27/11) : cartes « <a class="car" href="/aanbod/…" data-cond=… » à attributs data-*.
  if (/<a class="car" href="\/aanbod\/[^"]+" data-cond="/.test(html)) return 'datacar';
  // pagepreview (Carrect, BE, 27/11) : site Yappa, cartes « c-page-preview--vehicle », fiches « voertuig-detail?vehicle=<n°> ».
  if (/<section class="c-page-preview c-page-preview--vehicle">/.test(html) && /voertuig-detail\?vehicle=\d+/.test(html)) return 'pagepreview';
  // sdatacars (DAB Groep, BE, 27/11) : stock S-DATA, cartes « a.card » en microdonnées schema.org/Car, « /stock/detail/<marque>/<modèle>/<n°> ».
  if (/class="card" itemprop="itemOffered" itemscope itemtype="http:\/\/schema\.org\/Car"/.test(html) && /\/stock\/detail\/[^"]+\/\d+"/.test(html)) return 'sdatacars';
  // fwpcatalog (Fast Car, BE, 27/11) : WordPress + FacetWP, contenus « catalogue-voitures ».
  if (/class="post [^"]*\bcatalogue-voitures\b/.test(html) && /facetwp-template/.test(html)) return 'fwpcatalog';
  // carspecs (Delfosse, BE, 27/11) : cartes « car-card » (car-title, car-model, car-specs), fiches « /occasions/<n°>/… ».
  if (/<div class="car-card">/.test(html) && /<div class="car-specs">/.test(html) && /\/occasions\/\d+\//.test(html)) return 'carspecs';
  // bee2link (GEMY, FR, 30/11) : page Next.js « CAR_RESULT » d'un site webapp4you / Bee2Link (voitures par l'API GraphQL du site).
  if (/<script id="__NEXT_DATA__"/.test(html) && /"pageType":"CAR_RESULT"/.test(html) && /"type":"SEARCH_RESULTS"/.test(html) && /"baseDomain":"/.test(html)) return 'bee2link';
  // ponukacms (FINAL-CD, SK, 30/11) : cartes « fc-contwrap », total « cars_count », recherche « include/ponuka-search.php ».
  if (/<span id="cars_count">/.test(html) && /include\/ponuka-search\.php/.test(html) && /<div class="fc-contwrap /.test(html)) return 'ponukacms';
  // avaggw (AVAG, DE / AT, 30/11) : bourse VO TYPO3 « user_avaggwboerse », cartes « vehicle-box » rendues dans la page.
  if (/gwsearchresult vehicle-boxes/.test(html) && /gwsearchresult-headline/.test(html) && /user_avaggwboerse_pi1/.test(html)) return 'avaggw';
  // redsuzuki (Suzuki Espagne, 30/11) : mini-site officiel « <concession>.redsuzuki.es », cartes « vo-item » à attributs data-*.
  if (/<span\s+id="counter">\s*\d+/.test(html) && /\.redsuzuki\.es\/vehiculos-ocasion-suzuki/.test(html)
    && (/<div data-marca="[^"]*" data-motor="[^"]*" data-precio="/.test(html) || /<span\s+id="counter">\s*0\s*</.test(html))) return 'redsuzuki';
  // infomotori (Gruppo Farina, IT, 30/11) : cartes « car-item » rendues par le serveur, fiches « /ricerca-auto/usate/<marque>/… ».
  if (/<div class="car-item " id="\d+">/.test(html) && /<div class="car-features">/.test(html) && /\/ricerca-auto\/(?:usate|km0|nuove)\//.test(html)) return 'infomotori';
  // vcardauto (Pieffe Auto Group, IT, 30/11) : cartes « <article class="vcard " data-code> » (marque, version, specs, prix).
  if (/<article class="vcard\b[^"]*" data-code="[a-z0-9]+">/.test(html) && /class="vcard__make"/.test(html) && /class="vcard__specs"/.test(html)) return 'vcardauto';
  // kaiscars (Topauto, EE, 30/11) : cartes « <div class="car" onclick="…?car_id=N"> » + « overalInfo », images « kais_car_img ».
  if (/<div class="car" onclick="document\.location='[^']*[?&]car_id=\d+'">/.test(html) && /<div class="overalInfo">/.test(html)) return 'kaiscars';
  // bdtcards (Biltorvet Web, DK, 30/11) : extension WordPress « autoit-dealer-tools », cartes « vehicleCard » + bouton « paging-button ».
  if (/<div class="vehicleCard\b/.test(html) && /class="make-model"/.test(html) && /autoit-dealer-tools/.test(html)) return 'bdtcards';
  // rsausedcar (RSA BIL, NO, 30/11) : appli Next.js « legacy-rsabil », page « brukte biler » (voitures par l'API publique du site).
  if (/<html[^>]*data-nav="legacy-rsabil"/.test(html) && /__usedcar"/.test(html)) return 'rsausedcar';
  // initialdatafi (Auto Bassadone, FI, 30/11) : appli Vue, tout le stock dans « window.__INITIAL_DATA__ = {…"products":[…]} ».
  if (/window\.__INITIAL_DATA__\s*=\s*\{/.test(html) && /"products":\[\{"Id":"/.test(html) && /"Kilometrage":/.test(html)) return 'initialdatafi';
  // bytbilap (Bytbil Accesspaket, SE, 30/11) : extension WordPress « triggerfish-bytbil-accesspaket », API dans « "apiUrl" ».
  if (/triggerfish-bytbil-accesspaket/.test(html) && /"apiUrl":"https?:[^"]+accesspackage\/v1"/.test(html)) return 'bytbilap';
  // suzukide (Suzuki Allemagne, 30/11) : portail de concession « haendler.suzuki.de » (appli Vue, voitures par l'API du domaine).
  if (/SuzukiPROBold\.woff/.test(html) && /haendler\.suzuki\.de/.test(html) && /<div id="app"/.test(html)) return 'suzukide';
  // bytbilhandlare (Bytbil.com, SE, 01/12) : page concessionnaire de la place de marché — compteur « N fordon », cartes
  // « car-list-header », titre « <nom> - Handlarsida - Bytbil.com ». Pas les liens de pages « DealerIds » : une concession
  // de 24 voitures au plus n'en a pas (JB Motor, Nymans, Almevik, TH Bilgruppen non reconnues au premier relevé du 01/12).
  if (/<span class="number"><strong>[\d\s\u00a0]+<\/strong> fordon<\/span>/.test(html) && /class="uk-text-truncate car-list-header/.test(html)
    && (/<title>[^<]*- Handlarsida - Bytbil\.com/.test(html) || /DealerIds%5B0%5D=\d+/.test(html))) return 'bytbilhandlare';
  // facetwpcars (UH CAR, CZ, 02/12) : WordPress + FacetWP, cartes « car__container » dans la page, total dans « FWP_JSON ».
  if (/<article class="car__container">/.test(html) && /class="car__icon-text"/.test(html) && /FWP_JSON\s*=/.test(html)) return 'facetwpcars';
  // niteacars (Torvalla Bil, SE, 02/12) : extension WordPress « nitea-cars-in-stock » (appli Vue, voitures par son API).
  if (/nitea-cars-in-stock/.test(html) && /createApp_cars_in_stock_wrapper/.test(html)) return 'niteacars';
  // kbcards (Kronobergs / Laholms Bilaffär, SE, 02/12) : boutique Frontspace, cartes « kb-card » et défilement « data-next ».
  if (/<a class="kb-card" href="/.test(html) && /class="kb-card__specs"/.test(html) && /data-kb-grid/.test(html)) return 'kbcards';
  // sitevehicles (Karlskrona Bilcenter, SE, 02/12) : site Next.js, tout le stock dans le flux « siteVehicles » de la page.
  if (/self\.__next_f\.push/.test(html) && /\\"siteVehicles\\":\[\{\\"id\\":/.test(html)) return 'sitevehicles';
  // allwheels (Houman, BE, 27/11) : extension WordPress « All Wheels », cartes « aw-vehicle » rendues dans la page.
  if (/<div class="aw-vehicle">/.test(html) && /class="aw-vehicle-meta"/.test(html)) return 'allwheels';
  // suzukinl (concessions Suzuki NL, 27/11) : page « occasions » d'une concession sur suzuki.nl (composant « Occasion », API publique).
  if (/data-component="Occasion"/.test(html) && /data-prop-occasion-api-url="https:\/\/api\.prd\.suzuki\.nl\//.test(html) && /data-prop-dealer="\d+"/.test(html)) return 'suzukinl';
  // sucars (Kallenhard, NL, 25/11) : WordPress « su-cars », tout le stock dans un fichier JSON public (data-json-url).
  if (/data-json-url="[^"]*\/app-vehicles-[a-z]{2}\.json/.test(html)) return 'sucars';
  // nextcars (Jan Nygaard, DK, 25/11) : Next.js à composants serveur, stock dans les props de « UsedCarOverview » (« cars »).
  if (/self\.__next_f\.push/.test(html) && /UsedCarOverview/.test(html) && /\\"CashPrice\\":/.test(html)) return 'nextcars';
  // eveho (VPN Autos, 05/11) : Nuxt rendu serveur, cartes « component-single-vehicle » (marque/modèle, version, prix,
  // « filedKmYear » km et année, « otherFields » énergie et boîte, lieu), 23 par page « ?page=N », « N résultats ».
  if (/class="component-single-vehicle"/.test(html) && /filedKmYear/.test(html)) return 'eveho';
  // jpauto (JP Auto / Jász-Plasztik, 19/11) : occasions « /hasznalt-auto/hasznaltautok-<ville> » (tableau « lista »,
  // « Találatok száma: N ») et neuves / démos « /auto-kereso/?marka=…&telephely=… » (« Összesen: N db autó »). Le
  // sous-site mercedes-benz.jpauto.hu (catalogue des modèles, reconnu « jetlisting ») n'est PAS une vitrine.
  if (/jpauto\.hu\/hasznalt-auto\/hasznaltautok-[a-z-]+/.test(html) && /Találatok száma:\s*\d+/.test(html) && /<table class="lista">/.test(html)) return 'jpauto';
  if (/<span class="sum ">Összesen: \d+ db autó<\/span>/.test(html) && /jpauto\.hu\/auto-kereso\//.test(html)) return 'jpauto';
  // fwcars (Autentik / Hedin, site Feki Webstudio, 19/11) : tout le stock du groupe en JSON dans la page.
  if (/window\.FW(?:S)?\s*=\s*(?:window\.\w+\s*=\s*)*\{"cars":\[/.test(html)) return 'fwcars';
  // mbmauto (MBM Auto Miskolc, 19/11) : page « készlet » (vehicleListU, ha_source) ; liste par « /used-car-filter ».
  if (/id="vehicleListU"/.test(html) && /name="ha_source"/.test(html) && /id="pageLimitSelectorU"/.test(html)) return 'mbmauto';
  // dunaauto (Duna Autó, 19/11) : composant Stimulus « stock-search » (load « /auto-kereso/load », compteur).
  if (/data-components--stock-search-load-endpoint-value="(?:&#x2F;|\/)auto-kereso(?:&#x2F;|\/)load"/.test(html) && /data-components--stock-search-target="counter"/.test(html)) return 'dunaauto';
  // schiller (Schiller Autó Család, 19/11) : TanStack + API tRPC « carListing » (API_URL dans __APP_CONFIG__).
  if (/window\.__APP_CONFIG__\s*=\s*\{"API_URL":"https:\/\/api\.[a-z0-9.-]+\/api\/trpc"/.test(html) && /\/assets\/carListing-[\w-]+\.js/.test(html)) return 'schiller';
  // petranyi (Petrányi Autó, 19/11) : listes « /kinalat/hasznalt-autok|keszlet|<marque>-keszlet/ » (adresse canonique).
  if (/<link rel="canonical" href="https:\/\/www\.petranyiauto\.hu\/kinalat\/(?:hasznalt-autok|keszlet|[a-z]+-keszlet)\/"/.test(html)) return 'petranyi';
  // leierauto (Leier Autó Győr, 19/11) : WordPress « leierauto », cartes « used-vehicle-card » + formulaire « gyartmany ».
  if (/wp-theme-leierauto/.test(html) && /name="gyartmany"/.test(html) && (/<article class="used-vehicle-card">/.test(html) || /hasznalt-autok/.test(html))) return 'leierauto';
  // jetlisting (Regge Autogroep, 09/11) : WordPress + Elementor + JetEngine, cartes « jet-listing-grid__item » avec
  // data-url, titre <h3> (marque modèle), <p> version, champs dynamiques (km, année, énergie, boîte, prix), pages « /page/N/ ».
  if (/class="jet-listing-grid__item /.test(html) && /jet-engine-listing-overlay-wrap" data-url="/.test(html) && /jet-listing-dynamic-field__content/.test(html)) return 'jetlisting';
  // gatsbyvehicles (Autobedrijf Wijnne, 09/11) : site Gatsby « gatsby-theme-vehicles » (Strapi derrière) — la liste se
  // charge en GraphQL dans le navigateur, mais chaque fiche est générée à la construction du site : le plan de site
  // (sitemap-0.xml) donne les fiches, et /page-data/<fiche>/page-data.json contient la voiture entière. Sans clé.
  if (/id="___gatsby"/.test(html) && /gatsby-theme-vehicles/.test(html)) return 'gatsbyvehicles';
  // acaicms (Domingo Alonso Ocasión, 18/11) : CMS « Acai » (Coco Solution), 21 cartes rendues côté serveur, compte du
  // filtre dans window.COUNT_LISTADO_MODELOS ; « Ver más » passe par une API à jeton → lecture par fenêtres de prix.
  if (/window\.COUNT_LISTADO_MODELOS\s*=\s*\d+/.test(html) && /searchbar\.nextPage\(/.test(html) && /class="ignore_toc"/.test(html)) return 'acaicms';
  // carmarketb2c (Ayvens, 18/11) : boutique VO grand public used-cars.ayvens.com (Angular rendu serveur) — l'état de la
  // page (app-root-state) embarque la réponse complète de l'API « …/carmarket/b2c/vehicleads » (count + items).
  if (/<script id="(?:app-root-state|ng-state|serverApp-state)" type="application\/json">/.test(html) && /rms\/carmarket\/b2c\/vehicleads/.test(html)) return 'carmarketb2c';
  // dasweltauto (Das WeltAuto HU, 19/11) : Angular rendu serveur (« ng-state ») + configuration « /api/locales/<xx_XX>/dwa/ ».
  if (/<script id="ng-state"/.test(html) && /\/api\/locales\/[a-z]{2}_[A-Z]{2}\/dwa\/configuration/.test(html)) return 'dasweltauto';
  // pewneauto (Toyota / Lexus Hongrie et Slovaquie, 19/11) : moteur pewneauto (panel.pewneauto.pl ; gabarit récent des
  // neuves slovaques : ressources « /toyotapl/resources/ »), total « N ajánlat » / « N ponúk » dans le titre.
  if ((/pewneauto\.pl\//.test(html) || /\/toyotapl\/resources\//.test(html)) && /<title>[^<]*\d\s*(?:aj[áa]nlat|pon[úu]k)/.test(html)) return 'pewneauto';
  // vwgmarket (neuves du groupe VW, azonnalelviheto.<marque>.hu, 19/11) : React Router (turbo-stream), « storedByImporter ».
  if (/__reactRouterContext/.test(html) && /routes\/search\/search\.route/.test(html) && /storedByImporter/.test(html)) return 'vwgmarket';
  // bmwused (occasions BMW / MINI Hongrie, 19/11) : application « használtautó-kereső » (mcon-group) — formulaire Vue
  // « dealer[$or] » / « series[$or] » (la page d'accueil ne contient pas l'adresse de l'API).
  if (/name="dealer\[\$or\]"/.test(html) && /name="series\[\$or\]"/.test(html)) return 'bmwused';
  // Bourse BMW / MINI d'Autriche (23/11, bmw-boerse.at) : même application, version 2 (« data-endpoint="/api/v2/" »).
  if (/data-endpoint="\/api\/v2\/"/.test(html) && /tx_ems_vehiclesearch/.test(html)) return 'bmwused';
  // kiaosp (neuves Kia Hongrie, 19/11) : liste « piacter » de kia.com (fragment « aggregationlist.allOffersResults »).
  if (/aggregationlist\.allOffersResults/.test(html) && /buy-my-kia\/piacter/.test(html)) return 'kiaosp';
  // pappas (Pappas Auto Hongrie, 19/11) : cartes « vehicle-teaser » + total « N jármű » (Pimcore).
  // Liste vide : pas de carte, mais le message « Nincsenek a keresési feltételeknek megfelelő járművek » (vérifié le 19/11).
  if (/conditionCategory/.test(html) && /pappas/i.test(html) && (/<section class="vehicle-teaser/.test(html) || /Nincsenek a keresési feltételeknek megfelelő járművek/.test(html))) return 'pappas';
  // catalogpager (Groupe DMD, 04/11) : site Symfony maison, cartes <a class="fiche_vehicule">, pages chargées en POST
  // sur « /ajax/search?flag=html » avec filters[page]=N (liens « catalog-pager-link » data-page).
  if (/class="fiche_vehicule/.test(html) && /catalog-pager-link/.test(html) && /data-ajax-request-search="/.test(html)) return 'catalogpager';
  // audaris (J.W. Handelsgesellschaft, 14/11) : widget « widget-showroom-cms.audaris.de », configuration « defaultSettings »
  // (audaris_id + client_id) ; voitures lues par l'API publique d'audaris (sans clé).
  if (/widget-showroom-cms\.audaris\.de\/widget\.js/.test(html) && /defaultSettings\s*=\s*\{"audaris_id":"[0-9a-f]{24}","client_id":\d+/.test(html)) return 'audaris';
  // kleynvans (Bestelbus.nl / Kleyn Vans, 14/11) : cartes « vehicle-card » + route « /load-more-results » (JSON, 30 par page).
  if (/data-route="https?:\/\/[^"]*\/load-more-results"/.test(html) && /class="vehicle-card__title"/.test(html) && /meta-item--registration-year/.test(html)) return 'kleynvans';
  // ocasionplus (ES, 14/11) : Next.js « app router », liste « vehicleList » dans le flux RSC (self.__next_f), photos img.ocasionplus.com.
  if (/self\.__next_f\.push/.test(html) && /img\.ocasionplus\.com/.test(html) && /\\"vehicleList\\":\{/.test(html)) return 'ocasionplus';
  // autralis (Van Mossel Mertens BE, 14/11) : Gatsby sans gatsby-theme-vehicles, fonds digitalexperience.b-cdn.net, API « /graphql ».
  if (/<meta name="generator" content="Gatsby/.test(html) && /window\.pagePath="[^"]*"/.test(html) && /digitalexperience\.b-cdn\.net/.test(html) && !/gatsby-theme-vehicles/.test(html)) return 'autralis';
  // carlution (Autohaus Keller, 14/11) : bloc <div class="_cl_marketplace" data-uuid="3|list">, script carlution.biz.
  if (/class="_cl_marketplace"/.test(html) && /data-uuid="[^"]+"/.test(html) && /carlution\.biz\//.test(html)) return 'carlution';
  // cfdnext (Bierschneider, refonte du 18/11) : Next.js « cdn.cfdnext.com/fahrzeuge », stock par l'API publique
  // api.cfdnext.com ; AVANT la ligne JSON-LD générique (la nouvelle page porte aussi un ItemList de Car).
  if (/cdn\.cfdnext\.com\/fahrzeuge\//.test(html) && /"ssrCount"\s*:/.test(html)) return 'cfdnext';
  // ── Slovaquie (19/11) : six lecteurs — AVANT la règle JSON-LD générique « datamotive » (les pages autobazar.eu portent
  //    aussi un ItemList de Car : « datamotive », 0 voiture lue).
  // skodastock (stock neuf Škoda) : application « Skladové vozidlá » de Škoda Auto (K2NG) — réglages window.SCUC, webAppRoute « apps/stock ».
  if (/SCUC = \{/.test(html) && /"webAppRoute":"apps\/stock"/.test(html)) return 'skodastock';
  // kiaihned (neuves Kia) : kiaihned.sk (Laravel + Inertia), état JSON <script data-page="app"> du composant « cars/Index ».
  if (/<script data-page="app" type="application\/json">\{"component":"cars\\\/Index"/.test(html) && /Kiaihne/.test(html)) return 'kiaihned';
  // autobazareu : toute page Next.js d'autobazar.eu (le lecteur n'accepte que la page vendeur « /predajca/<utilisateur>/ »).
  if (/<script id="__NEXT_DATA__"/.test(html) && /"host":"(?:www\.)?autobazar\.eu"/.test(html)) return 'autobazareu';
  // hedin (Hedin Automotive Slovakia) : catalogue Orchard « MotorCarGroup » (page /vozidla et son sélecteur des sites « predajca »).
  if (/\/MotorCarGroup\/Content\//.test(html) && /<select[^>]*id="predajca"/.test(html) && /hedinautomotive\.sk/i.test(html)) return 'hedin';
  // kiaused (occasions Kia certifiées) : Kia Used Car Locator (used-cars.kia.eu, embarqué par kia.com « stock-locator-used »).
  if (/used-cars\.kia\.eu\/ucl-bff\//.test(html)) return 'kiaused';
  // todosjazdene (groupe Todos) : todosjazdene.sk (Laravel + Inertia, <div id="app" data-page>), composants « Cars* ».
  if (/<div id="app" data-page="\{&quot;component&quot;:&quot;Cars/.test(html) && /todosjazdene\.sk/.test(html)) return 'todosjazdene';
  if (/"@type":\s*"ItemList"/.test(html) && /"Car"/.test(html)) return 'datamotive';
  if (/"listerpage":\s*\{[^}]*"ajax_url"/.test(html)) return 'listerpage';
  if (/data-update-url="[^"]*\/voorraad-api\/vehiclelist\/\d+\/vehicles\.json/.test(html)) return 'dvapi';
  if (/id="advancedSearchForm"/.test(html) && /returnid" value="\d+"/.test(html)) return 'cmsms';
  if (/data-vehicle-overview='\{[^']*dmUpdateUrl/.test(html) || /data-vehicle-overview="\{[^"]*dmUpdateUrl/.test(html)) return 'dmapi';
  if (/autovoorraad\.uname-it\.nl\/cawclient/.test(html) && /productList__item/.test(html)) return 'cartelcaw';
  // infinit (Le Bon Plan Auto, 18/11) : <div id="root"><div data-prerendered> + script module /assets/index-….js.
  if (/<div id="root"><div data-prerendered>/.test(html) && /<script type="module" crossorigin src="\/assets\/index-[\w-]+\.js">/.test(html)) return 'infinit';
  // pxcamm (Autopark Innsbruck, 30/11) : widget « AMM v3 » de pixelconcept, monté dans <div id="am-marketplace" apikey= apiurl=>.
  if (/<div[^>]*id="am-marketplace"[^>]*\bapikey="[^"]+"/.test(html) || (/cdn\.dein\.auto\/pxc-amm/.test(html) && /id="am-marketplace"/.test(html))) return 'pxcamm';
  return null;
}

// ── dvnl (Auto Smeeing) ─────────────────────────────────────────────────────
interface DvItem {
  id: string; brand?: string; model?: string; type?: string; price?: number; url?: string; createdAt?: string;
  images?: Array<{ path?: string }>; attributes?: Record<string, { value?: unknown }>;
  enrichedValues?: { reserved?: boolean; sticker?: { name?: string } };
}
function parseDv(html: string): { items: DvItem[]; total: number | null; pages: number | null } | null {
  const m = html.match(/<script[^>]*id="vehicle-overview-initial-state"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  try {
    const d = JSON.parse(m[1]) as { items?: DvItem[]; count?: number; pages?: { total?: number } };
    return { items: d.items ?? [], total: typeof d.count === 'number' ? d.count : null, pages: d.pages?.total ?? null };
  } catch { return null; }
}
/** Un item dvnl (JSON de page ou de l'API /voorraad-api) → véhicule ADA. */
function dvItemToVehicle(it: DvItem, origin: string): DealerVehicle | null {
  const a = (k: string) => it.attributes?.[k]?.value;
  const id = String(a('voertuignr') ?? a('voertuignr_hexon') ?? it.id ?? '').trim();
  if (!id) return null;
  const truthy = (v: unknown) => v === true || v === 1 || v === '1' || v === 'Ja';
  // Statut : « gereserveerd » (attribut), sticker autre que « Beschikbaar »
  // (Gereserveerd / Verkocht / Binnenkort verwacht), attributs verkocht /
  // verwacht (API Hedin), sinon prix absent = « op aanvraag » (preuve 01/10 :
  // Audi A1 price 0, page « Op aanvraag »).
  const price = priceOrNull(it.price);
  const sticker = it.enrichedValues?.sticker?.name;
  const status: DealerVehicleStatus | null = truthy(a('verkocht')) ? 'sold'
    : truthy(a('gereserveerd')) || it.enrichedValues?.reserved === true || it.enrichedValues?.reserved === 1 ? 'reserved'
      : truthy(a('verwacht')) ? 'expected'
        : (statusFromText(sticker) ?? (price == null ? 'price_on_request' : null));
  return {
    external_id: id, url: it.url ? (it.url.startsWith('http') ? it.url : origin + it.url) : null,
    title: [it.brand, it.model, it.type].filter(Boolean).join(' ').trim(), brand: it.brand ?? null, model: it.model ?? null,
    price, km: num(a('tellerstand')), year: num(a('bouwjaar')), fuel: a('brandstof') ? String(a('brandstof')) : null,
    gearbox: a('transmissie') ? String(a('transmissie')) : null, plate: a('kenteken') ? String(a('kenteken')) : null,
    vin: a('vin') ? String(a('vin')) : null, body: a('carrosserie') ? String(a('carrosserie')) : null,
    image: it.images?.[0]?.path ?? null, listed_at: it.createdAt ? new Date(it.createdAt).toISOString() : null,
    status,
    // Puissance (02/11) : attributs dvnl « vermogen_pk » / « vermogen » (pk) ou « vermogen_kw ».
    power_ch: num(a('vermogen_pk')) ?? num(a('vermogen')) ?? (num(a('vermogen_kw')) != null ? Math.round((num(a('vermogen_kw')) as number) * 1.35962) : null),
  };
}

// ── dvapi (Hedin Automotive — même famille dvnl, servie par une API JSON,
//    preuve 01/10) : la page porte data-update-url="/voorraad-api/vehiclelist/
//    76/vehicles.json?limit=21&sort=…" ; GET avec limit=100&page=N →
//    { items[], pages:{current,next,total,limit}, count }. Items identiques
//    au JSON dvnl (brand/model/type/price/url/createdAt/attributes/images),
//    plus verkocht / verwacht / gereserveerd en attributs. 4 380 occasions en
//    44 pages le 01/10.
async function scrapeDvApi(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  const raw = firstHtml.match(/data-update-url="([^"]*\/voorraad-api\/vehiclelist\/\d+\/vehicles\.json[^"]*)"/)?.[1];
  if (!raw) return { provider: 'dvapi', total: null, vehicles: [], pages: 0, warnings: ['data-update-url introuvable'] };
  const api = new URL(raw.replace(/&amp;/g, '&'), origin);
  api.searchParams.set('limit', '100');
  // FILTRES DE LIEU DE LA PAGE (25/11, BMW Pays-Bas) : la vitrine d'un site d'un groupe filtre dans le navigateur —
  // « locatie[0]=Uden&sources[0]=occasions » (Pala Group), « plaats[0]=Breda » (Hedin) — et l'API les applique quand on
  // les lui passe. Sans eux, tout le stock du groupe était lu (2 200 voitures au lieu de 93 pour NobraCars Uden). Seuls
  // ces trois filtres sont recopiés : les vitrines déjà lues par ce lecteur (Hedin, Wensink, De Waal) n'en portent
  // aucun, leur lecture ne change pas.
  const pageFilters = [...new URL(url).searchParams].filter(([k]) => /^(?:locatie|plaats|sources)\[\d*\]$/.test(k));
  for (const [k] of pageFilters) api.searchParams.delete(k);
  for (const [k, v] of pageFilters) api.searchParams.append(k, v);
  // ORDRE STABLE (De Waal Autogroep 26/10, 1 547 annoncés) : sans tri, l'API sert ses pages dans un ordre
  // qui peut bouger entre deux appels — une voiture glisse d'une page à l'autre et manque au relevé.
  // Le tri de la page vitrine (?sort=price_asc) est repris ; sinon « created_at_asc » (le plus stable,
  // proposé par cette famille d'API). Un tri refusé (HTTP ≠ 200) est abandonné, la lecture continue.
  const pageSort = new URL(url).searchParams.get('sort');
  let sort: string | null = pageSort || 'created_at_asc';
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  let total: number | null = null;
  let page = 1;
  for (; page <= MAX_PAGES; page++) {
    api.searchParams.set('page', String(page));
    if (sort) api.searchParams.set('sort', sort); else api.searchParams.delete('sort');
    let res = await getText(api.toString(), { headers: { accept: 'application/json', referer: url } });
    if (res.status !== 200 && sort && page === 1) {
      warnings.push(`tri « ${sort} » refusé par l'API (HTTP ${res.status}) — lecture sans tri`);
      sort = null; api.searchParams.delete('sort');
      res = await getText(api.toString(), { headers: { accept: 'application/json', referer: url } });
    }
    if (res.status !== 200) { warnings.push(`page ${page} : HTTP ${res.status}`); break; }
    let d: { items?: DvItem[]; pages?: { total?: number }; count?: number };
    try { d = JSON.parse(res.text); } catch { warnings.push(`page ${page} : réponse illisible`); break; }
    total = num(d.count) ?? total;
    const items = d.items ?? [];
    if (items.length === 0) break;
    let added = 0;
    for (const it of items) {
      const v = dvItemToVehicle(it, origin);
      if (!v || seen.has(v.external_id)) continue;
      seen.add(v.external_id); added++; out.push(v);
    }
    if (added === 0) break;
    const pagesTotal = num(d.pages?.total);
    if (pagesTotal != null && page >= pagesTotal) break;
    if (total != null && out.length >= total) break;
    await sleep(PAGE_DELAY_MS);
  }
  // Pages servies INCOMPLÈTES (De Waal 26/10 : « count » 1 547, pages de 100 qui n'en livrent que 87 à 97,
  // 1 425 voitures au total — le site lui-même n'en montre pas plus : il filtre APRÈS avoir découpé les
  // pages). Dit tel quel dans le bilan, pour que l'écart ne passe pas pour un relevé tronqué.
  if (total != null && out.length < total) warnings.push(`${out.length} véhicule(s) servi(s) par le site pour ${total} annoncé(s) — ses pages sont incomplètes (il écarte des voitures après la pagination), rien de plus n'est visible`);
  return { provider: 'dvapi', total: total ?? out.length, declared: total, vehicles: out, pages: page, warnings };
}

async function scrapeDv(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  let first = parseDv(firstHtml);
  let total = first?.total ?? null;
  const pagesTotal = Math.min(MAX_PAGES, first?.pages ?? MAX_PAGES);
  for (let page = 1; page <= pagesTotal; page++) {
    const parsed = page === 1 ? first : parseDv((await getText(withPage(url, page))).text);
    first = null;
    if (!parsed) { warnings.push(`page ${page} : JSON absent`); break; }
    if (parsed.items.length === 0) break;
    for (const it of parsed.items) {
      const v = dvItemToVehicle(it, origin);
      if (!v || seen.has(v.external_id)) continue;
      seen.add(v.external_id);
      out.push(v);
    }
    if (total != null && out.length >= total) break;
    await sleep(PAGE_DELAY_MS);
  }
  // PRIX NON PUBLIÉS (13/11, Auto Smeeing : 339 voitures sur 1 054 sans prix — la fiche affiche « Op aanvraag » et son
  // JSON-LD « price »: "0.00") : absents sur le site, pas mal lus ; dit dans le bilan pour que l'écart ne passe pas pour une panne.
  const onRequest = out.filter((v) => v.price == null && v.status === 'price_on_request').length;
  if (onRequest) warnings.push(`${onRequest} voiture(s) sans prix publié par le site (« op aanvraag » : prix sur demande)`);
  return { provider: 'dvnl', total: total ?? out.length, declared: total, vehicles: out, pages: pagesTotal, warnings };
}

// ── datamotive (Century) — en fait toute vitrine à JSON-LD ItemList de Car ──
// Deux formes prouvées : Century = ItemList en tête de bloc, numberOfItems =
// total du stock (1 161), 12 par page ; BYMYCAR (02/10, « il trouve rien ») =
// CollectionPage → mainEntity → ItemList, numberOfItems = 24 = la TAILLE DE
// PAGE, le vrai total est dans la page (« 6489 véhicules correspondent à votre
// recherche »), 271 pages ; km / carburant dans le JSON-LD, année dans l'URL
// (-occasion-2023-), modelDate « 1970 » = valeur bouche-trou.
type LdList = { '@type'?: string; numberOfItems?: number; itemListElement?: Array<Record<string, unknown>>; mainEntity?: unknown; '@graph'?: unknown };
function findItemList(d: unknown, depth = 0): LdList | null {
  if (!d || typeof d !== 'object' || depth > 4) return null;
  if (Array.isArray(d)) { for (const x of d) { const r = findItemList(x, depth + 1); if (r) return r; } return null; }
  const o = d as LdList;
  if (o['@type'] === 'ItemList' && Array.isArray(o.itemListElement)) return o;
  return findItemList(o.mainEntity, depth + 1) ?? findItemList(o['@graph'], depth + 1);
}
function parseItemList(html: string): { items: Array<Record<string, unknown>>; total: number | null } | null {
  // Balise tolérante aux attributs (Wassink 06/10 : `<script type="…ld+json"
  // id="vm-overview-itemlist-schema">` — la forme stricte rendait « JSON-LD
  // absent » sur une page qui en portait un).
  for (const m of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const list = findItemList(JSON.parse(m[1]));
      if (list) return { items: list.itemListElement ?? [], total: typeof list.numberOfItems === 'number' ? list.numberOfItems : null };
    } catch { /* bloc suivant */ }
  }
  return null;
}
/** Total affiché dans la page (« 6489 véhicules correspondent », « 362 occasions », « 1.161 resultaten »). */
function pageTotal(html: string): number | null {
  const text = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const n = '(\\d{1,3}(?:[\\s\\u00a0\\u202f.]\\d{3})*|\\d+)';
  // D'abord un compteur de résultats explicite (« 6489 véhicules correspondent »,
  // « 362 occasions gevonden », « 1.161 resultaten »), sinon rien : un chiffre
  // marketing (« plus de 9 000 véhicules ») ne vaut pas total.
  const m = text.match(new RegExp(`${n}\\s*(?:véhicules?|voitures?|occasions?|voertuigen|auto'?s)\\s*(?:correspondent|trouvés?|gevonden|disponibles?|beschikbaar)`, 'i'))
    ?? text.match(new RegExp(`${n}\\s*(?:resultaten|résultats?)\\b`, 'i'));
  return m ? num(m[1].replace(/[\s  .]/g, '')) : null;
}
/** Année d'un Car JSON-LD : URL « -occasion-2023- » (BYMYCAR), sinon 1re immatriculation schema.org
 *  « dateVehicleFirstRegistered » (13/11, Jazzoni / Romana Auto : "2023-07-31" sur 53 / 53 voitures, ni modelDate ni
 *  année dans l'URL — année lue 0 %), sinon modelDate / productionDate (« 1970 » = bouche-trou, ignoré). */
export function ldCarYear(item: Record<string, unknown>, url: string): number | null {
  const yearFromUrl = num(url.match(/-(?:occasion|used|gebruikt)-((?:19|20)\d{2})-/)?.[1]);
  const firstReg = num(String(item.dateVehicleFirstRegistered ?? '').match(/\b((?:19|20)\d{2})\b/)?.[1]);
  const modelDate = num(String(item.modelDate ?? item.productionDate ?? item.vehicleModelDate ?? '').slice(0, 4));
  return yearFromUrl ?? (firstReg != null && firstReg > 1970 ? firstReg : null) ?? (modelDate != null && modelDate > 1980 ? modelDate : null);
}
/** Progression d'un relevé long (03/11) : pages lues et véhicules déjà lus, pour le bilan en cours. */
export type StockProgress = (pages: number, vehicles: number, pagesTotal: number | null) => void;
async function scrapeDatamotive(url: string, firstHtml: string, onProgress?: StockProgress): Promise<DealerStockResult> {
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  // API DATAMOTIVE (14/11, Century / Emil Frey : km, année, énergie, boîte à 0 %, Emil Frey lu à 153 / 4 582) : une
  // page Next.js Datamotive dit dans son flux RSC quelle liste elle affiche ; l'API la rend entière, attributs compris.
  // Les pages JSON-LD ci-dessous ne servent plus que de secours si l'API ne répond pas.
  const dm = datamotiveListConfig(firstHtml, url);
  if (dm) {
    const { complete, ...viaApi } = await scrapeDatamotiveApi(url, dm, 'datamotive', dmIdLikeJsonLd, onProgress);
    if (complete && viaApi.vehicles.length > 0) return viaApi;
    warnings.push(...viaApi.warnings, `API Datamotive incomplète (${viaApi.vehicles.length} / ${viaApi.declared ?? '?'}) : relevé par les pages JSON-LD`);
  }
  let first: ReturnType<typeof parseItemList> = parseItemList(firstHtml);
  const perPage = first?.items.length ?? 0;
  // numberOfItems égal au nombre d'items de la page = taille de page, pas total.
  const declaredLd = first?.total != null && first.total > perPage ? first.total : null;
  const total = declaredLd ?? pageTotal(firstHtml) ?? (first?.total === 0 ? 0 : null);
  const pagesCap = total != null && perPage > 0 ? Math.min(400, Math.ceil(total / perPage) + 1) : MAX_PAGES;
  let pages = 0;
  // Une page qui échoue (HTTP ≠ 200, JSON-LD absent) est relue une fois après
  // une pause ; sinon on s'arrête EN LE DISANT (constat 02/10 : Century lu à
  // 986 / 1 189, arrêt muet à la page 84 alors que la page sert 12 items).
  const readPage = async (page: number): Promise<{ parsed: ReturnType<typeof parseItemList>; status: number; html?: string }> => {
    let status = 0;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt > 0) await sleep(1500);
      const r = await getText(withPage(url, page));
      status = r.status;
      const parsed = r.status === 200 ? parseItemList(r.text) : null;
      if (parsed) return { parsed, status, html: r.text };
    }
    return { parsed: null, status };
  };
  // PAGES LUES PAR LOTS DE 4 EN PARALLÈLE (03/11, constat Channing : BYMYCAR « tourne depuis plusieurs
  // minutes » — 6 489 voitures = 541 pages de 12, à 3,5 s la page une par une : plus de 25 min). Les lots se
  // suivent dans l'ordre ; le premier trou (page vide, 404, échec) arrête la lecture comme avant.
  const PARALLEL = 4;
  let stop = false;
  const pagesTotal = total != null && perPage > 0 ? Math.min(pagesCap, Math.ceil(total / perPage)) : null;
  const handlePage = (page: number, got: { parsed: ReturnType<typeof parseItemList>; status: number; html?: string }): boolean => {
    const parsed = got.parsed;
    pages = page;
    // PRIX DE LA CARTE (13/11, Channing : Van Mossel « les prix de vente n'ont pas été enregistrés ») : le JSON-LD de
    // vanmossel.nl n'a pas d'offre, mais chaque carte affiche « Kopen € 24.740 » — lu à côté du lien du véhicule.
    const cardPrices = got.html ? cardPricesByHref(got.html) : new Map<string, number>();
    const nuxtPrices = got.html ? nuxtPurchasePrices(got.html) : new Map<string, number>();
    // 404 = au-delà de la dernière page (Century : page 101 sur 100), fin normale.
    if (!parsed) { if (got.status !== 404) warnings.push(`arrêt à la page ${page} : HTTP ${got.status} ou JSON-LD absent — relevé partiel`); return false; }
    if (parsed.items.length === 0) return false;
    let added = 0;
    for (const el of parsed.items) {
      const item = (el.item ?? {}) as Record<string, unknown>;
      const u = String(el.url ?? item.url ?? '');
      const offers = (item.offers ?? {}) as Record<string, unknown>;
      const brand = typeof item.brand === 'object' && item.brand ? String((item.brand as { name?: string }).name ?? '') : String(item.brand ?? '');
      const idFromUrl = u.match(/-(\d{6,})(?:-\d+)?$/)?.[1];
      const id = String(item.sku ?? idFromUrl ?? u).trim();
      if (!id || seen.has(id)) continue;
      seen.add(id); added++;
      const rawName = String(item.name ?? '').split('|')[0].replace(/\s+-\s+\d{4}$/, '').trim();
      const name = brand && !rawName.toLowerCase().startsWith(brand.toLowerCase()) ? `${brand} ${rawName}` : rawName;
      const odo = item.mileageFromOdometer as { value?: unknown } | number | undefined;
      const km = num(typeof odo === 'object' && odo ? odo.value : odo);
      const year = ldCarYear(item, u);
      out.push({
        external_id: id, url: u || null, title: name, brand: brand || splitTitle(name).brand, model: item.model ? String(item.model) : splitTitle(name).model,
        price: priceOrNull(offers.price) ?? (nuxtPrices.get(lastSegment(u)) ?? cardPrices.get(pathOfUrl(u))) ?? null, km, year, fuel: item.fuelType ? String(item.fuelType) : null,
        gearbox: item.vehicleTransmission ? String(item.vehicleTransmission) : null, plate: null,
        vin: item.vehicleIdentificationNumber ? String(item.vehicleIdentificationNumber) : null, body: item.bodyType ? String(item.bodyType) : null,
        image: Array.isArray(item.image) ? String(item.image[0] ?? '') || null : item.image ? String(item.image) : null, listed_at: null,
        // schema.org : InStock = en vente ; PreOrder = attendue ; SoldOut /
        // OutOfStock = vendue ; prix absent = sur demande.
        status: /preorder/i.test(String(offers.availability ?? '')) ? 'expected'
          : /soldout|outofstock|discontinued/i.test(String(offers.availability ?? '')) ? 'sold'
            : priceOrNull(offers.price) == null && (nuxtPrices.get(lastSegment(u)) ?? cardPrices.get(pathOfUrl(u))) == null ? 'price_on_request' : null,
      });
    }
    if (added === 0) { if (total != null && out.length < total) warnings.push(`page ${page} : aucun véhicule nouveau — arrêt à ${out.length} / ${total}`); return false; }
    if (total != null && out.length >= total) return false;
    return true;
  };
  if (!handlePage(1, { parsed: first, status: 200, html: firstHtml })) stop = true;
  first = null;
  onProgress?.(pages, out.length, pagesTotal);
  for (let page = 2; page <= pagesCap && !stop; page += PARALLEL) {
    const batch = Array.from({ length: Math.min(PARALLEL, pagesCap - page + 1) }, (_, k) => page + k);
    const results = await Promise.all(batch.map((pg) => readPage(pg)));
    for (let k = 0; k < batch.length; k++) {
      if (!handlePage(batch[k], results[k])) { stop = true; break; }
    }
    onProgress?.(pages, out.length, pagesTotal);
    if (!stop) await sleep(PAGE_DELAY_MS);
  }
  if (out.length > 0 && out.every((v) => v.km == null)) warnings.push('Ce fournisseur ne publie ni km ni année dans la liste (fiche détaillée seulement).');
  return { provider: 'datamotive', total: total ?? out.length, declared: total, vehicles: out, pages, warnings };
}

// ── Plateforme Datamotive : API publique de contenu (preuve 14/11) ──────────
// Les sites Datamotive (Century, Emil Frey : Next.js ; Pon Center : data-vehicle-overview) chargent leur liste par
// GET https://api.datamotive.nl/api/v1/content/vehicle-list/<liste>?filterId=…&page=N&pageSize=48 — sans clé
// (l'en-tête Authorization n'existe que pour un client connecté). Leur JS ajoute attributes[]=fuel&
// attributes[]=odometerReading&attributes[]=yearOfConstruction&attributes[]=transmission… : SANS ce paramètre l'API ne
// rend AUCUN attribut (d'où km, année, énergie, boîte à 0 % chez Century, Emil Frey et Pon). 48 par page au plus
// (pageSize=100 → HTTP 400) : Century 1 194 voitures = 25 pages au lieu de 100 pages JSON-LD de 12.
const DM_ATTRIBUTES = ['fuel', 'odometerReading', 'yearOfConstruction', 'transmission', 'licensePlate', 'vehicleNumber', 'vehicleState', 'stockStatus', 'bodyType'];
/** Libellés affichés par les sites (table « fuel.value » de la page Century : gasoline → Benzine…). */
const DM_FUEL: Record<string, string> = {
  gasoline: 'Benzine', petrol: 'Benzine', diesel: 'Diesel', electric: 'Elektrisch', hybrid: 'Hybride', hybrid_gasoline: 'Hybride benzine',
  hybrid_diesel: 'Hybride diesel', lpg: 'LPG', lpg_g3: 'LPG G3', lpg_g_3: 'LPG G3', cng: 'CNG', hydrogen: 'Waterstof', cryogenic: 'Cryogeen',
};
/** Boîte : manual = Handgeschakeld ; automatic, semi_automatic (robotisée), cvt = automatique ; unknown = inconnue. */
const DM_GEARBOX: Record<string, string | null> = { automatic: 'Automatique', semi_automatic: 'Automatique', cvt: 'Automatique', manual: 'Manuelle', unknown: null };
export interface DmApiItem {
  id?: number | string; brand?: string; model?: string; edition?: string; slug?: string; establishment?: string;
  attributes?: Record<string, unknown> | null; prices?: { purchase?: { value?: unknown; previousValue?: unknown } } | null;
  media?: Array<{ type?: string; url?: string }> | null;
}
/** Une voiture de l'API (ou d'« initialItems » de la page) → DealerVehicle ; `idOf` garde l'identifiant historique du lecteur. */
export function dmItemToVehicle(it: DmApiItem, origin: string, idOf: (it: DmApiItem) => string): DealerVehicle | null {
  const id = idOf(it).trim();
  if (!id) return null;
  const a = (it.attributes ?? {}) as Record<string, unknown>;
  const str = (k: string) => (typeof a[k] === 'string' && (a[k] as string).trim() ? (a[k] as string).trim() : null);
  const price = priceOrNull(it.prices?.purchase?.value);
  const title = [it.brand, it.model, it.edition].filter(Boolean).join(' ').trim();
  const guess = splitTitle(title);
  const fuel = str('fuel'), gear = str('transmission'), stock = str('stockStatus'), year = num(a.yearOfConstruction);
  return {
    external_id: id, url: it.slug ? `${origin}/p/${it.slug}` : null, title,
    brand: it.brand || guess.brand, model: it.model || guess.model, price,
    km: num(a.odometerReading), year: year != null && year > 1950 ? year : null,
    fuel: fuel && fuel !== 'other' ? DM_FUEL[fuel] ?? fuel : null,
    gearbox: gear ? (gear in DM_GEARBOX ? DM_GEARBOX[gear] : gear) : null,
    plate: str('licensePlate'), vin: null, body: str('bodyType'), image: it.media?.find((m) => m.type === 'image')?.url ?? null, listed_at: null,
    status: stock === 'expected' ? 'expected' : stock === 'reserved' ? 'reserved' : stock === 'sold' ? 'sold' : price == null ? 'price_on_request' : null,
  };
}
/** Identifiant historique du lecteur JSON-LD (sku = attributes.vehicleNumber, sinon l'id de l'adresse « …-58143613-161 »). */
export const dmIdLikeJsonLd = (it: DmApiItem) => String((it.attributes as { vehicleNumber?: unknown } | null)?.vehicleNumber ?? it.id ?? '');
/** Identifiant historique du lecteur dmapi (Pon) : l'id Datamotive. */
export const dmIdLikeDmApi = (it: DmApiItem) => String(it.id ?? '');
/** Texte du flux RSC d'une page Next.js (App Router) : chaînes des self.__next_f.push([1,"…"]) mises bout à bout. */
export function rscText(html: string): string {
  let out = '';
  for (const m of html.matchAll(/self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g)) {
    try { const a = JSON.parse(m[1]) as unknown[]; if (typeof a[1] === 'string') out += a[1]; } catch { /* morceau suivant */ }
  }
  return out;
}
/** Valeur JSON (objet ou tableau) qui commence à `at` dans un texte plus long, bornée en suivant crochets et chaînes. */
export function jsonAt(s: string, at: number): unknown {
  if (s[at] !== '{' && s[at] !== '[') return null;
  let depth = 0, inStr = false;
  for (let i = at; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (c === '\\') i++; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') { depth--; if (depth === 0) { try { return JSON.parse(s.slice(at, i + 1)); } catch { return null; } } }
  }
  return null;
}
export interface DmListConfig { api: string; filterId: string | null; params: Array<[string, string]>; sort: string }
/** Filtres imbriqués → paires « clé[sous-clé]=valeur » (vehicleState: { used: '' } → vehicleState[used]=). */
const qsPairs = (v: unknown, prefix: string, out: Array<[string, string]>): Array<[string, string]> => {
  if (Array.isArray(v)) v.forEach((x) => qsPairs(x, `${prefix}[]`, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) qsPairs(x, prefix ? `${prefix}[${k}]` : k, out);
  else if (prefix) out.push([prefix, v == null ? '' : String(v)]);
  return out;
};
/** Liste Datamotive d'une page Next.js, lue dans le flux RSC : « "vehicleListId":275,"vehicleFilterId":40 », les filtres
 *  appliqués par la page (« "initialValues":{"vehicleState":{"used":""}} », Emil Frey), le tri et l'adresse de l'API
 *  (« "DATAMOTIVE_API_ENDPOINT":"https://api.datamotive.nl" »). null = pas une page Datamotive Next.js. */
export function datamotiveListConfig(html: string, pageUrl: string): DmListConfig | null {
  const rsc = rscText(html);
  const ids = rsc.match(/"vehicleListId":(\d+),"vehicleFilterId":(\d+|null)/);
  const base = rsc.match(/"DATAMOTIVE_API_ENDPOINT":"(https:\/\/[^"]+)"/)?.[1];
  if (!ids || ids.index == null || !base) return null;
  const tail = rsc.slice(ids.index);
  const iv = tail.indexOf('"initialValues":');
  const values = iv >= 0 ? jsonAt(tail, iv + '"initialValues":'.length) : null;
  const sort = new URL(pageUrl).searchParams.get('sorting') || tail.match(/"initialSorting":"([a-z_]+)"/)?.[1] || 'created_at_desc';
  return { api: `${base.replace(/\/+$/, '')}/api/v1/content/vehicle-list/${ids[1]}`, filterId: ids[2] === 'null' ? null : ids[2], params: qsPairs(values ?? {}, '', []), sort };
}
/** Voitures embarquées dans la page (« "initialItems":[…] » du flux RSC, 12 par page, attributs compris). */
export function datamotiveRscItems(html: string): DmApiItem[] {
  const rsc = rscText(html);
  const at = rsc.indexOf('"initialItems":');
  const v = at >= 0 ? jsonAt(rsc, at + '"initialItems":'.length) : null;
  return Array.isArray(v) ? (v as DmApiItem[]) : [];
}
/**
 * Tout le stock d'une liste Datamotive par l'API, 48 par page, une page à la fois ; total annoncé = « count ».
 * TRI INSTABLE (14/11) : les voitures importées ensemble partagent created_at (et bien des prix sont égaux) ; l'API
 * pagine sans départage, si bien qu'une lecture rend quelques voitures deux fois et en saute autant (Pon : 670
 * éléments, 666 voitures en created_at_desc ; Century 1 189 / 1 194 ; Emil Frey 4 577 / 4 582 — et en pages HTML de 12,
 * des pages entières de doublons : relevés Emil Frey coupés à 68, 153, 216, 341, 721 / ≈ 4 500). Une page sans voiture
 * nouvelle n'arrête donc PAS la lecture ; et s'il manque des voitures, une lecture dans un autre tri complète (union
 * des deux tris : Century 1 194 / 1 194, Pon 670 / 670).
 */
export async function scrapeDatamotiveApi(url: string, cfg: DmListConfig, provider: 'datamotive' | 'dmapi', idOf: (it: DmApiItem) => string, onProgress?: StockProgress): Promise<DealerStockResult & { complete: boolean }> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  let declared: number | null = null, pages = 0, complete = true;
  for (const sort of [...new Set([cfg.sort, 'price_asc', 'created_at_desc'])]) {
    let pagesTotal: number | null = null, done = false;
    for (let page = 1; page <= 400; page++) {
      const api = new URL(cfg.api);
      if (cfg.filterId) api.searchParams.set('filterId', cfg.filterId);
      api.searchParams.set('page', String(page));
      api.searchParams.set('pageSize', '48');
      api.searchParams.set('sort', sort);
      for (const [k, v] of cfg.params) api.searchParams.append(k, v);
      for (const a of DM_ATTRIBUTES) api.searchParams.append('attributes[]', a);
      const init = { headers: { accept: 'application/json', 'accept-language': 'nl-NL', referer: url, origin } };
      let res = await getText(api.toString(), init);
      if (res.status !== 200) { await sleep(1500); res = await getText(api.toString(), init); }
      if (res.status !== 200) { warnings.push(`API Datamotive (${sort}), page ${page} : HTTP ${res.status}`); break; }
      let d: { count?: number; pages?: { total?: number }; items?: DmApiItem[] };
      try { d = JSON.parse(res.text); } catch { warnings.push(`API Datamotive (${sort}), page ${page} : réponse illisible`); break; }
      pages++;
      declared = num(d.count) ?? declared;
      pagesTotal = num(d.pages?.total) ?? pagesTotal;
      const items = d.items ?? [];
      for (const it of items) {
        const v = dmItemToVehicle(it, origin, idOf);
        if (!v || seen.has(v.external_id)) continue;
        seen.add(v.external_id); out.push(v);
      }
      onProgress?.(pages, out.length, pagesTotal);
      if (items.length === 0 || (pagesTotal != null && page >= pagesTotal)) { done = true; break; }
      await sleep(Math.max(PAGE_DELAY_MS, 350)); // politesse : 350 ms au moins entre deux pages d'un site
    }
    if (!done) { complete = false; break; } // lecture coupée (HTTP, réponse illisible) : pas de seconde lecture
    if (declared == null || out.length >= declared) break;
  }
  if (!complete) warnings.push(`API Datamotive : lecture coupée à ${out.length} / ${declared ?? '?'} — relevé partiel`);
  else if (declared != null && out.length < declared) warnings.push(`${out.length} voiture(s) lue(s) pour ${declared} annoncée(s) par l'API (tri instable du site, deux lectures)`);
  return { provider, total: declared ?? out.length, declared, vehicles: out, pages, warnings, complete };
}

// ── dmapi (Pon Center — API Datamotive, preuve 02/10 ; attributs 14/11) ─────
// La page porte data-vehicle-overview='{"dmUpdateUrl":"https://api.datamotive.nl/api/v1/content/vehicle-list/3188",
// "dmFilterSetId":302,…}' ; occasions seulement quand la page le demande (sources[]=Occasions ou chemin « occasion ») :
// vehicleState[used]=1. Même lecture que les pages Next.js Datamotive (scrapeDatamotiveApi), identifiant historique gardé.
export async function scrapeDmApi(url: string, firstHtml: string): Promise<DealerStockResult> {
  const raw = firstHtml.match(/data-vehicle-overview='([^']*)'/)?.[1] ?? firstHtml.match(/data-vehicle-overview="([^"]*)"/)?.[1];
  let cfg: { dmUpdateUrl?: string; dmFilterSetId?: number; sort?: string } = {};
  try { cfg = JSON.parse(decode(raw ?? '{}')); } catch { /* lu plus bas */ }
  if (!cfg.dmUpdateUrl) return { provider: 'dmapi', total: null, declared: null, vehicles: [], pages: 0, warnings: ['dmUpdateUrl introuvable dans data-vehicle-overview'] };
  const u = new URL(url);
  const usedOnly = /occasion/i.test(u.pathname) || [...u.searchParams.values()].some((v) => /occasion/i.test(v));
  const { complete: _complete, ...r } = await scrapeDatamotiveApi(url, {
    api: cfg.dmUpdateUrl, filterId: cfg.dmFilterSetId != null ? String(cfg.dmFilterSetId) : null,
    params: usedOnly ? [['vehicleState[used]', '1']] : [], sort: cfg.sort || 'created_at_desc',
  }, 'dmapi', dmIdLikeDmApi);
  return r;
}
/** Fiche détail Datamotive (secours pour DETAIL_READERS, si l'API ne répond plus) : paires « Transmissie | Handgeschakeld »
 *  — Century / Emil Frey : <span>Label</span><span class="…spec__value">…</span> ; Pon : <dt>Label</dt><dd>…</dd>. */
export function readDatamotiveDetail(html: string): { gearbox?: string | null; fuel?: string | null; km?: number | null; year?: number | null } {
  const spec = (label: string) => unesc(html.match(new RegExp(`>\\s*${label}\\s*</(?:span|dt)>\\s*<(?:span|dd)[^>]*>\\s*([^<]+?)\\s*<`, 'i'))?.[1] ?? '') || null;
  const g = spec('Transmissie');
  return {
    gearbox: !g ? null : /handgeschakeld|manu/i.test(g) ? 'Manuelle' : /automa|cvt/i.test(g) ? 'Automatique' : g,
    fuel: spec('Brandstof'), km: num(spec('Kilometerstand')?.replace(/\D/g, '')), year: num(spec('Bouwjaar')?.match(/\b(?:19|20)\d{2}\b/)?.[0]),
  };
}

// ── dtcvm (Wassink Autogroep) ───────────────────────────────────────────────
// Constat 06/10 : la page porte un JSON-LD ItemList (reconnu « datamotive »)
// mais ses prix sont des MENSUALITÉS de private lease (554 € pour une 308 à
// 17 740 €) — et `window.dtcVm.initialHits = {"hits":{"total":1110,"from":0,
// "size":12,"hits":[…]}}` embarque le vrai stock : verkoopprijs_particulier,
// actieprijs, tellerstand, bouwjaar, kenteken, chassisnummer, brandstof,
// transmissie, verkocht, verwacht, deeplink, afbeeldingen, created_at.
// Pagination par `from=` (décalage), total = hits.total.
type DtcHit = Record<string, unknown>;
function parseDtcVm(html: string): { total: number | null; from: number; size: number; orderby: string | null; hits: DtcHit[] } | null {
  const marker = html.match(/window\.dtcVm\.initialHits\s*=\s*/);
  if (!marker || marker.index == null) return null;
  const start = marker.index + marker[0].length;
  let depth = 0; let inStr = false;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inStr) { if (ch === '\\') i++; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          const d = JSON.parse(html.slice(start, i + 1)) as { hits?: { total?: unknown; from?: unknown; size?: unknown; orderby?: unknown; hits?: unknown } };
          const h = d.hits ?? {};
          return { total: num(h.total), from: num(h.from) ?? 0, size: num(h.size) ?? 0, orderby: typeof h.orderby === 'string' ? h.orderby : null, hits: Array.isArray(h.hits) ? (h.hits as DtcHit[]) : [] };
        } catch { return null; }
      }
    }
  }
  return null;
}
function dtcHitToVehicle(h: DtcHit): DealerVehicle | null {
  const s = (k: string): string => String(h[k] ?? '').trim();
  const id = s('voertuignr_hexon') || s('stocknummer') || s('id');
  if (!id) return null;
  const brand = s('merk') || null;
  const model = s('model') || null;
  const variant = s('motorvariant') || s('type').split('|')[0].trim();
  const title = [brand, model, variant].filter(Boolean).join(' ');
  // actieprijs > 0 = prix affiché (promotion) ; sinon prix particulier.
  const price = priceOrNull(s('actieprijs')) ?? priceOrNull(s('verkoopprijs_particulier'));
  const images = Array.isArray(h.afbeeldingen) ? (h.afbeeldingen as unknown[]) : [];
  const created = s('created_at');
  const status: DealerVehicleStatus | null = num(h.verkocht) === 1 ? 'sold'
    : num(h.verwacht) === 1 ? 'expected'
      : price == null ? 'price_on_request' : null;
  return {
    external_id: id, url: s('deeplink') || null, title, brand, model,
    price, km: num(s('tellerstand')), year: num(s('bouwjaar')), fuel: s('brandstof') || null, gearbox: s('transmissie') || null,
    plate: s('kenteken') || null, vin: s('chassisnummer') || null, body: s('carrosserie') || null,
    image: images.length ? String(images[0]) : null,
    listed_at: /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(created) ? created.replace(' ', 'T') : null,
    status,
  };
}
/** Filtres de la page « next » (window.dtcVm.seoListingFilters, JSON dans une chaîne JS) → paramètres de /voorraad/. */
function dtcNextFilters(html: string): string | null {
  const m = html.match(/window\.dtcVm\.seoListingFilters\s*=\s*JSON\.parse\('([^']*)'\)/);
  if (!m) return null;
  try {
    const f = JSON.parse(m[1].replace(/\\'/g, "'")) as Record<string, unknown>;
    const parts: string[] = [];
    for (const [k, v] of Object.entries(f)) {
      if (Array.isArray(v)) for (const x of v) parts.push(`${encodeURIComponent(k)}[]=${encodeURIComponent(String(x))}`);
      else if (v != null && v !== '') parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
    }
    return parts.join('&');
  } catch { return null; }
}

async function scrapeDtcVm(url: string, firstHtml: string): Promise<DealerStockResult> {
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  // Page « next » sans initialHits (Kooijman, 09/11) : on relit la page classique /voorraad/ avec les mêmes filtres.
  if (!/window\.dtcVm\.initialHits\s*=/.test(firstHtml) && /id="nextVoorraad"/.test(firstHtml)) {
    const filters = dtcNextFilters(firstHtml);
    const classic = `${new URL(url).origin}/voorraad/${filters ? `?${filters}` : ''}`;
    const r = await getTextPatient(classic);
    if (r.status !== 200 || !/window\.dtcVm\.initialHits\s*=/.test(r.text)) return { provider: 'dtcvm', total: null, declared: null, vehicles: [], pages: 1, warnings: [`page classique ${classic} illisible (HTTP ${r.status})`] };
    warnings.push(`vitrine « next » : lue par la page classique ${classic}`);
    url = classic; firstHtml = r.text;
  }
  // Vitrine « vm-next » sans liste (Bennie Wilmink, 18/11) : plan de site + JSON-LD des fiches (voir scrapeDtcVmNext).
  if (!/window\.dtcVm\.initialHits\s*=/.test(firstHtml) && /var dtcVmVariables\s*=/.test(firstHtml)) return scrapeDtcVmNext(url, firstHtml);
  const first = parseDtcVm(firstHtml);
  if (!first) return { provider: 'dtcvm', total: null, declared: null, vehicles: [], pages: 1, warnings: ['bloc dtcVm.initialHits illisible'] };
  const total = first.total;
  const u = new URL(url);
  // TRI ALÉATOIRE (Bochane Groep 09/11 : « orderby=random », 60 lues sur 2 143 — chaque page remélange, les mêmes
  // voitures reviennent et la lecture s'arrête « aucun véhicule nouveau ») : on pagine sur un tri STABLE, la date
  // d'ajout (« created-desc », présent sur tous les sites dtcVm). La taille de page est celle du site (10 chez Bochane,
  // le paramètre size y est ignoré) : 215 pages, lues l'une après l'autre.
  const randomSort = /random/i.test(u.searchParams.get('orderby') ?? '') || /random/i.test(first.orderby ?? '');
  const size = first.size > 0 ? first.size : Number(u.searchParams.get('size') || 12);
  if (randomSort) warnings.push('tri « au hasard » de la vitrine remplacé par la date d\'ajout pour lire toutes les pages');
  // PAS de « from » du site : Bochane sert 10 voitures par page mais ses liens de pages avancent de 12, et le serveur
  // convertit « from » en page (arrondi au-dessus) × 10 — from=60 rendait la page 50 : doublons, arrêt à 60 / 2 143.
  // On avance donc du pas des liens de pagination de la vitrine (12 chez Bochane, = size ailleurs).
  const linkSteps = [...firstHtml.matchAll(/[?&;](?:amp;)?from=(\d+)/g)].map((m) => Number(m[1])).filter((n) => n > 0);
  const step = linkSteps.length ? Math.min(...linkSteps) : size;
  const pagesCap = total != null && size > 0 ? Math.min(400, Math.ceil(total / size)) : MAX_PAGES;
  let pages = 0;
  let lastFrom = -1;
  for (let page = 1; page <= pagesCap; page++) {
    let parsed = page === 1 && !randomSort ? first : null;
    if (!parsed) {
      const pu = new URL(url);
      if (randomSort) pu.searchParams.set('orderby', 'created-desc');
      pu.searchParams.set('from', String((page - 1) * step));
      pu.searchParams.set('size', String(size));
      for (let attempt = 0; attempt < 2 && !parsed; attempt++) {
        if (attempt > 0) await sleep(1500);
        const r = await getText(pu.toString());
        if (r.status === 200) parsed = parseDtcVm(r.text);
        else if (r.status === 404) break;
      }
      if (!parsed) { warnings.push(`arrêt à la page ${page} : bloc dtcVm absent — relevé partiel`); break; }
    }
    pages = page;
    if (parsed!.from <= lastFrom && page > 1) { warnings.push(`page ${page} : le site renvoie encore la position ${parsed!.from} — arrêt à ${out.length} / ${total ?? '?'}`); break; }
    lastFrom = parsed!.from;
    let added = 0;
    for (const h of parsed!.hits) {
      const v = dtcHitToVehicle(h);
      if (!v || seen.has(v.external_id)) continue;
      seen.add(v.external_id); added++; out.push(v);
    }
    if (parsed!.hits.length === 0) break;
    if (added === 0) { if (total != null && out.length < total) warnings.push(`page ${page} : aucun véhicule nouveau — arrêt à ${out.length} / ${total}`); break; }
    if (total != null && out.length >= total) break;
    await sleep(PAGE_DELAY_MS);
  }
  return { provider: 'dtcvm', total: total ?? out.length, declared: total, vehicles: out, pages, warnings };
}

// ── carcards (Rævhede Auto, raevhede.dk) ─────────────────────────────────────
// Constat 06/10 : WordPress + bilinfo, TOUT le stock sur une page (« Viser 102
// biler »), une carte par voiture : <a class="car-card" href="…/bil/…-7216b24e/"
// data-make="Lynk &amp; Co" data-model="01" data-fuel="benzin"
// data-gearbox="automatic" data-body="CUV Aut." data-year="2021"
// data-price="192900" data-km="77000"> … <div class="car-variant">PHEV</div>
// <div class="car-price">192.900 kr.</div>. Prix en COURONNES DANOISES :
// gardés en DKK (currency), convertis à l'affichage au taux BCE du jour.
const unesc = (s: string) => s.replace(/&amp;/g, '&').replace(/&#0?39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').trim();
function currencyOfSite(url: string, html: string): string {
  const host = new URL(url).hostname;
  const kr = /\d\s*kr\.?(?:\s|<|$)/.test(html);
  if (host.endsWith('.dk') && kr) return 'DKK';
  if (host.endsWith('.se') && kr) return 'SEK';
  if (host.endsWith('.no') && kr) return 'NOK';
  if (host.endsWith('.hu') && /\bFt\b/.test(html)) return 'HUF';
  if (host.endsWith('.pl') && /\bzł/.test(html)) return 'PLN';
  if (host.endsWith('.cz') && /\bKč/.test(html)) return 'CZK';
  return 'EUR';
}
async function scrapeCarCards(url: string, firstHtml: string): Promise<DealerStockResult> {
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const currency = currencyOfSite(url, firstHtml);
  const declared = num(firstHtml.match(/class="count-n"[^>]*>\s*([\d.\s]+)\s*</)?.[1]?.replace(/\D/g, ''));
  const re = /<a\b([^>]*\bclass="[^"]*\bcar-card\b[^"]*"[^>]*)>([\s\S]*?)<\/a>/g;
  const attr = (tag: string, name: string): string | null => {
    const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
    return m ? unesc(m[1]) || null : null;
  };
  const text = (inner: string, cls: string): string | null => {
    const m = inner.match(new RegExp(`class="${cls}"[^>]*>([\\s\\S]*?)<`));
    return m ? unesc(m[1].replace(/\s+/g, ' ')) || null : null;
  };
  for (const m of firstHtml.matchAll(re)) {
    const tag = m[1]; const inner = m[2];
    const href = attr(tag, 'href') ?? '';
    const id = href.match(/-([0-9a-f]{6,})\/?$/i)?.[1] ?? href.replace(/\/$/, '').split('/').pop() ?? '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const brand = attr(tag, 'data-make') ?? text(inner, 'car-make');
    const model = attr(tag, 'data-model') ?? text(inner, 'car-name');
    const variant = text(inner, 'car-variant');
    const title = [brand, model, variant].filter(Boolean).join(' ');
    const price = priceOrNull(attr(tag, 'data-price'));
    const img = inner.match(/background-image:\s*url\(['"]?([^'")]+)['"]?\)/)?.[1] ?? null;
    const badges = [...inner.matchAll(/class="badge[^"]*"[^>]*>([^<]*)</g)].map((b) => unesc(b[1])).join(' ');
    const status: DealerVehicleStatus | null = statusFromText(badges) ?? (price == null ? 'price_on_request' : null);
    out.push({
      external_id: id, url: href || null, title, brand, model, price, currency,
      km: num(attr(tag, 'data-km')), year: num(attr(tag, 'data-year')),
      fuel: attr(tag, 'data-fuel'), gearbox: attr(tag, 'data-gearbox'), plate: null, vin: null,
      body: attr(tag, 'data-body'), image: img, listed_at: null, status,
    });
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} carte(s) lue(s) pour ${declared} annoncées — relevé partiel`);
  return { provider: 'carcards', total: declared ?? out.length, declared, vehicles: out, pages: 1, warnings };
}

// ── autrado (Autexx, www.autexx.de) ──────────────────────────────────────────
// Constat 08/10 (signalement Achille « Ada ne sait pas lire la vitrine ») :
// plateforme autrado — <article class="c-vehicle" data-id="2545"> avec
// <span itemprop="brand name">Seat Ibiza</span>, <span itemprop="name">1.0TSI
// Reference …</span>, lien relatif « seat-ibiza-x__2545.php », attributs
// Getriebe / Kraftstoff / Außenfarbe / Leistung « 70 kW (95 PS) » /
// Kilometerstand, catégorie « Neuwagen » / « Lagerfahrzeug », délai de
// livraison. PRIX RÉSERVÉ AUX COMPTES CONNECTÉS (« Nach Login ») : sans prix,
// statut « sur demande » — jamais 0. Pagination : « itemsperpage=100 » +
// « npage=N » (« page » seul est ignoré au-delà de 10 par page ; prouvé :
// 525 voitures en 6 pages).
// Constat 13/11 et 18/11 : la plateforme n'affiche pas les mêmes cartes partout. Autexx montre les pictos
// « c-icon-details » (boîte, énergie, puissance, km si > 0) ; MFH n'en montre AUCUN (titre, catégorie, délai, prix)
// d'où 0 % partout. Le prix MFH « 12.290,&ndash;&nbsp;€ » échappait à la lecture (« &ndash; ») alors que la carte
// porte <meta itemprop="price" content="12290">. MFH annonce 17 726 voitures (18/11, « von 17726 gefundenen ») :
// le relevé s'arrêtait à 150 pages × 100 = 15 000 (11/11), puis à 3 785 (37 pages pleines + une page de 85 : la
// boucle s'arrête à la première page incomplète ; le serveur a mis 19 s à servir une page de 100 le 18/11).
// Désormais : on lit jusqu'au total annoncé, une page incomplète est relue (3 essais) et n'arrête jamais la lecture.
// Ce que les cartes ne disent pas, le MOTEUR DE RECHERCHE du site le dit : chaque filtre du formulaire « Detailsuche »
// (109 Kraftstoffart, 110 Getriebeart, 8 Erstzulassung, 9 Kilometer) accepte une valeur exacte, et l'appel public
// « services/rest/search.php?method=RefreshForm » (celui du formulaire, sans clé) donne le nombre de voitures par
// valeur. On relit la liste filtrée valeur par valeur : chaque voiture prend la valeur du filtre sous lequel elle
// apparaît ; la plus grosse valeur est déduite par élimination, contrôlée par son compte.
// Prix réservés (« Nach Login », Autexx) : jamais lus ici.
const AUTRADO_PER = 100;               // page de 100 (choix du site) : chaque requête reste loin du délai de 30 s de getText
const AUTRADO_KM_MIN = 20;             // km : une valeur exacte n'est relue par filtre que si ≥ 20 voitures la portent
const AUTRADO_FUEL: Record<string, string> = { 1: 'Benzin', 2: 'Diesel', 3: 'Autogas', 4: 'Erdgas', 6: 'Elektro', 7: 'Hybrid-Benzin', 8: 'Wasserstoff', 9: 'Ethanol', 10: 'Hybrid-Diesel', 11: 'Bi-Fuel' };
const AUTRADO_GEAR: Record<string, string | null> = { 0: null, 1: 'Manuelle', 2: 'Automatique', 3: 'Automatique' }; // 2 = Halbautomatik

/** Total annoncé : « Fahrzeug 1 bis 100 von 17726 gefundenen Fahrzeugen », ou, quand tout tient sur une page,
 *  « 12 gefundene Fahrzeuge » (Autexx 18/11, liste filtrée : sans cette forme, la lecture ne savait pas s'arrêter). */
export function autradoDeclared(html: string): number | null {
  const m = html.match(/von\s+([\d.]+)\s+gefundenen\s+Fahrzeug/) ?? html.match(/vehicles-found[^>]*>\s*([\d.]+)\s+gefundene\s+Fahrzeug/);
  return m ? Number(m[1].replace(/\./g, '')) : null;
}
/** Identifiants des cartes d'une page (lectures par filtre : seul l'identifiant compte). */
export function autradoIds(html: string): string[] {
  return [...html.matchAll(/<article\b[^>]*\bc-vehicle\b[^>]*\bdata-id="(\d+)"/g)].map((m) => m[1]);
}
/** Réponse de RefreshForm : nombre total et, par filtre, le nombre de voitures par valeur (« remainders »). */
export function parseAutradoFacets(json: string): { matching: number | null; facets: Record<string, Record<string, number>> } | null {
  try {
    const d = (JSON.parse(json) as { data?: { matching?: number; fields?: Record<string, { remainders?: unknown }> } }).data;
    if (!d) return null;
    const facets: Record<string, Record<string, number>> = {};
    for (const [fid, f] of Object.entries(d.fields ?? {})) {
      const r = f?.remainders;
      // PHP rend une LISTE quand les clés sont 0, 1, 2… dans l'ordre (Mazda seule : km « [139] » = { 0: 139 }).
      if (Array.isArray(r)) facets[fid] = Object.fromEntries(r.map((c, i) => [String(i), Number(c)]));
      else if (r && typeof r === 'object') facets[fid] = r as Record<string, number>;
    }
    return { matching: typeof d.matching === 'number' ? d.matching : null, facets };
  } catch { return null; }
}

export function parseAutradoCards(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  // Entités allemandes (« R&Uuml;CKFAHRKAMERA », « h&ouml;henverstellbar ») décodées avec le reste.
  const UML: Record<string, string> = { auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', ndash: '–' };
  const text = (s: string) => unesc(s.replace(/<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&(auml|ouml|uuml|Auml|Ouml|Uuml|szlig|ndash);/g, (_, e: string) => UML[e]).replace(/\s+/g, ' '));
  for (const m of html.matchAll(/<article\b([^>]*\bclass="[^"]*\bc-vehicle\b[^"]*"[^>]*)>([\s\S]*?)<\/article>/g)) {
    const id = m[1].match(/data-id="(\d+)"/)?.[1];
    if (!id) continue;
    const inner = m[2];
    const href = inner.match(/<a[^>]+class="[^"]*c-vehicle__link[^"]*"[^>]+href="([^"]+)"/)?.[1] ?? inner.match(/itemprop="url"[^>]*href="([^"]+)"/)?.[1] ?? '';
    const url = href ? (href.startsWith('http') ? href : `${origin}/${href.replace(/^\/+/, '')}`) : null;
    const brandModel = text(inner.match(/itemprop="brand name"[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '');
    const sub = text(inner.match(/itemprop="name"[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '');
    const attr = (key: string): string | null => {
      const r = inner.match(new RegExp(`<li[^>]*c-icon-details__item--${key}[^>]*>([\\s\\S]*?)<\\/li>`));
      if (!r) return null;
      const t = text(r[1]).replace(/^(Getriebe|Kraftstoff|Außenfarbe|Leistung|Kilometerstand|Fahrzeugnr\.|Erstzulassung)\s*/i, '').trim();
      return t || null;
    };
    // Catégorie : « Neuwagen », « Neuwagen mit Tageszulassung », « Gebrauchtwagen »… + disponibilité du lien de carte
    // (« Lagerfahrzeug », « Vorlauffahrzeug », « Bestellfahrzeug, konfigurierbar », « Tageszulassung oder Gebrauchtfahrzeug »).
    const category = text(inner.match(/c-vehicle-single__sub-item--ecm-category[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '') || null;
    const availability = text(inner.match(/u-faux-block-link__overlay[^>]*>([^<]*?)\s+-\s+[^<]*<\/a>/)?.[1] ?? '') || null;
    // Prix : la donnée structurée de la carte d'abord (MFH « 12290 » ; Autexx « » = réservé), sinon le montant affiché.
    const meta = inner.match(/itemprop="price"\s+content="([^"]*)"/)?.[1];
    const shown = text(inner.match(/class="u-h2[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? '').match(/(\d{1,3}(?:\.\d{3})+|\d{3,6})(?:,(?:\d{2}|–|-))?\s*€/)?.[1];
    const price = priceOrNull(meta) ?? priceOrNull(shown?.replace(/\./g, ''));
    const kmRaw = attr('mileage') ?? attr('kilometer');
    const ezRaw = text(inner).match(/Erstzulassung\s*(\d{2}\/\d{4}|\d{2}\.\d{4}|\d{2}\.\d{2}\.\d{4})/)?.[1] ?? '';
    const powerRaw = attr('power') ?? '';
    const ps = powerRaw.match(/\((\d+)\s*PS\)/)?.[1];
    const kw = powerRaw.match(/(\d+)\s*kW/)?.[1];
    const { brand, model } = splitTitle(brandModel);
    out.push({
      external_id: id, url, title: `${brandModel} ${sub}`.trim(), brand, model,
      price, km: kmOf(kmRaw), year: ezRaw ? num(ezRaw.slice(-4)) : null,
      fuel: attr('fuel'), gearbox: gearboxOf(attr('gearing')),
      plate: null, vin: null, body: [availability, category].filter(Boolean).join(' · ') || null,
      image: inner.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: price == null ? 'price_on_request' : null, currency: 'EUR',
      power_ch: ps ? num(ps) : kw ? Math.round((num(kw) ?? 0) * 1.35962) || null : null,
    });
  }
  return out;
}

/** Fiche détail autrado : liste « o-split__item » (Getriebe, Kraftstoff, Kilometerstand, Erstzulassung) et prix affiché.
 *  `hiddenPrice` : lit aussi le prix que la page porte dans son code (microdonnée itemprop="price", champ caché
 *  « fahrzeugGesamtpreis ») quand l'écran affiche « Nach Login » — À NE PAS ACTIVER sans l'accord de Channing. */
export function readAutradoDetail(html: string, opts: { hiddenPrice?: boolean } = {}): { gearbox?: string | null; fuel?: string | null; km?: number | null; year?: number | null; price?: number | null } {
  const spec = new Map<string, string>();
  for (const m of html.matchAll(/<li class="o-split__item"[^>]*>\s*<span class="o-split__title">([^<]+)<\/span>([\s\S]*?)<\/li>/g)) {
    const k = unesc(m[1]).trim().toLowerCase();
    if (!spec.has(k)) spec.set(k, unesc(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim());
  }
  const shown = (html.match(/id="preisSumCarForm"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? '').replace(/<[^>]+>/g, ' ').replace(/&ndash;/g, '–');
  const shownPrice = priceOrNull(shown.match(/(\d{1,3}(?:\.\d{3})+|\d{3,6})(?:,(?:\d{2}|–|-))?\s*(?:&nbsp;)?\s*€/)?.[1]?.replace(/\./g, ''));
  const hidden = opts.hiddenPrice ? priceOrNull(html.match(/itemprop="price"\s+content="(\d+)"/)?.[1]) : null;
  const ez = spec.get('erstzulassung') ?? '';
  return {
    gearbox: gearboxOf(spec.get('getriebe')),
    fuel: spec.get('kraftstoff') ?? null,
    // Pas de ligne « Kilometerstand » sur la fiche d'une neuve : inconnu (null), le filtre km du site dit 0.
    km: kmOf(spec.get('kilometerstand')),
    year: /\d{4}/.test(ez) ? yearOf(ez) : null,
    price: shownPrice ?? hidden,
  };
}

/** Adresse de la liste avec des filtres en plus (searchdata.fields fusionné), page n de `per`. */
function autradoListUrl(url: string, extra: Record<string, unknown>, n: number, per: number): string {
  const u = new URL(url);
  let fields: Record<string, unknown> = {};
  try { fields = (JSON.parse(u.searchParams.get('searchdata') ?? '{}') as { fields?: Record<string, unknown> }).fields ?? {}; } catch { /* pas de recherche : tout le stock */ }
  u.searchParams.set('searchdata', JSON.stringify({ fields: { ...fields, ...extra } }));
  u.searchParams.set('itemsperpage', String(per)); u.searchParams.set('page', '1'); u.searchParams.set('npage', String(n));
  return u.toString();
}
function autradoFacetUrl(url: string, extra: Record<string, unknown>): string {
  const u = new URL(url);
  let fields: Record<string, unknown> = {};
  try { fields = (JSON.parse(u.searchParams.get('searchdata') ?? '{}') as { fields?: Record<string, unknown> }).fields ?? {}; } catch { /* idem */ }
  return `${u.origin}/services/rest/search.php?method=RefreshForm&profile=${u.searchParams.get('profileID') ?? '5'}&master=${u.searchParams.get('master') ?? '1'}&params=${encodeURIComponent(JSON.stringify({ ...fields, ...extra }))}`;
}
/** Une page de liste, relue jusqu'à 3 fois si elle échoue ou arrive avec moins de cartes qu'attendu. */
async function autradoPage(u: string, origin: string, n: number, expected: number): Promise<{ cards: DealerVehicle[]; declared: number | null } | null> {
  let best: { cards: DealerVehicle[]; declared: number | null } | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await sleep(3000 * attempt);
    try {
      const r = await getText(u);
      if (r.status !== 200) continue;
      const got = { cards: parseAutradoCards(r.text, origin), declared: autradoDeclared(r.text) };
      if (!best || got.cards.length > best.cards.length) best = got;
      // Cartes attendues sur CETTE page d'après le total qu'elle annonce elle-même (dernière page : le reste).
      const want = got.declared != null ? Math.min(AUTRADO_PER, Math.max(0, got.declared - (n - 1) * AUTRADO_PER)) : expected;
      if (got.cards.length >= want) break;
    } catch { /* délai dépassé ou coupure : nouvel essai */ }
  }
  return best;
}
/** Toute une liste (filtrée ou non), jusqu'au total qu'elle annonce : une page incomplète ou illisible ne l'arrête pas. */
async function autradoReadAll(url: string, extra: Record<string, unknown>, origin: string, onCard: (v: DealerVehicle) => void): Promise<{ declared: number | null; seen: Set<string>; pages: number; complete: boolean; lost: number }> {
  const seen = new Set<string>();
  let declared: number | null = null; let pages = 0; let lost = 0; let cap = 400; let idle = 0;
  for (let n = 1; n <= cap; n++) {
    if (n > 1) await sleep(PAGE_DELAY_MS);
    const expected = declared == null ? AUTRADO_PER : Math.min(AUTRADO_PER, declared - (n - 1) * AUTRADO_PER);
    if (expected <= 0) break;
    const p = await autradoPage(autradoListUrl(url, extra, n, AUTRADO_PER), origin, n, expected);
    pages = n;
    if (!p) { lost++; continue; }
    if (declared == null && p.declared != null) { declared = p.declared; cap = Math.min(400, Math.ceil(declared / AUTRADO_PER) + 1); }
    const before = seen.size;
    for (const v of p.cards) if (!seen.has(v.external_id)) { seen.add(v.external_id); onCard(v); }
    if (declared != null && seen.size >= declared) break;
    // Au-delà de la dernière page, le site resservit la dernière (ou rien) : deux pages sans voiture nouvelle = fin.
    idle = seen.size > before ? 0 : idle + 1;
    if (idle >= 2 || (p.cards.length === 0 && declared == null)) break;
  }
  return { declared, seen, pages, complete: declared != null && seen.size >= declared, lost };
}

export async function scrapeAutrado(url: string, firstHtml: string): Promise<DealerStockResult> {
  const warnings: string[] = [];
  const origin = new URL(url).origin;
  const byId = new Map<string, DealerVehicle>();
  // 1. Liste complète jusqu'au total annoncé (plus de plafond à 150 pages, plus d'arrêt sur une page incomplète).
  const base = await autradoReadAll(url, {}, origin, (v) => { byId.set(v.external_id, v); });
  const declared = base.declared ?? autradoDeclared(firstHtml);
  let pages = base.pages;
  if (base.lost) warnings.push(`${base.lost} page(s) de liste illisible(s) après 3 essais`);
  // 2. Ce que les cartes ne disent pas : relecture par filtre du moteur du site.
  let facets: ReturnType<typeof parseAutradoFacets> = null;
  try { const fr = await getText(autradoFacetUrl(url, {})); facets = fr.status === 200 ? parseAutradoFacets(fr.text) : null; } catch { /* fail-open */ }
  if (!facets) {
    warnings.push('compteurs du moteur de recherche illisibles : énergie / boîte / année / km limités à ce que montrent les cartes');
    return { provider: 'autrado', total: declared ?? byId.size, declared, vehicles: [...byId.values()], pages, warnings };
  }
  /** Lit une liste filtrée : chaque voiture prend la valeur ; une voiture que la liste complète avait manquée est ajoutée. */
  const readFiltered = async (filter: Record<string, unknown>, apply: (v: DealerVehicle) => void) => {
    await sleep(PAGE_DELAY_MS);
    const r = await autradoReadAll(url, filter, origin, (c) => { const v = byId.get(c.external_id) ?? c; if (!byId.has(c.external_id)) byId.set(c.external_id, c); apply(v); });
    pages += r.pages;
    return r;
  };
  /** Une valeur par voiture pour un filtre à valeurs fermées (énergie, boîte, année) ; la plus grosse par élimination. */
  const partition = async (label: string, values: Array<{ key: string; filter: Record<string, unknown>; count: number }>, has: (v: DealerVehicle) => boolean, set: (v: DealerVehicle, key: string) => void) => {
    if (![...byId.values()].some((v) => !has(v)) || values.length === 0) return;
    const [big, ...rest] = [...values].sort((a, b) => b.count - a.count);
    const seen = new Set<string>();
    let complete = true;
    for (const val of rest) {
      const r = await readFiltered(val.filter, (v) => { if (!has(v)) set(v, val.key); });
      if (!r.complete) complete = false;
      for (const id of r.seen) seen.add(id);
    }
    // Élimination : les voitures sous aucun autre filtre ont la plus grosse valeur si leur nombre est celui que le site
    // annonce pour elle (à 0,5 % près : ventes et arrivées pendant les ~20 min du relevé) ; sinon on la relit aussi.
    const left = [...byId.values()].filter((v) => !seen.has(v.external_id));
    let bigCount: number | null = null;
    try { bigCount = parseAutradoFacets((await getText(autradoFacetUrl(url, big.filter))).text)?.matching ?? null; } catch { /* compte inconnu : relecture */ }
    if (complete && bigCount != null && Math.abs(left.length - bigCount) <= Math.max(5, Math.ceil(byId.size * 0.005))) { for (const v of left) if (!has(v)) set(v, big.key); return; }
    await readFiltered(big.filter, (v) => { if (!has(v)) set(v, big.key); });
    warnings.push(`${label} : élimination impossible (${left.length} restantes pour ${bigCount ?? '?'} annoncées) — valeur « ${big.key} » relue par filtre`);
  };
  const f = facets.facets;
  // Énergie (109) et boîte (110) : valeurs codées, libellés du formulaire.
  await partition('énergie', Object.entries(f['109'] ?? {}).filter(([, c]) => c > 0).map(([k, c]) => ({ key: k, filter: { 109: [k] }, count: c })),
    (v) => v.fuel != null, (v, k) => { v.fuel = AUTRADO_FUEL[k] ?? null; });
  await partition('boîte', Object.entries(f['110'] ?? {}).filter(([, c]) => c > 0).map(([k, c]) => ({ key: k, filter: { 110: [k] }, count: c })),
    (v) => v.gearbox != null, (v, k) => { v.gearbox = AUTRADO_GEAR[k] ?? null; });
  // Année (8) : le filtre est par année ; les neuves SANS immatriculation sont rangées par le site dans l'année en
  // cours (MFH 13/11 : EZ 2026 → 16 589 voitures dont 8 397 sans date) : elles prennent cette année-là, comme le site
  // les classe. `body` dit « Neuwagen » / « Bestellfahrzeug » pour les distinguer.
  const years = new Map<string, number>();
  for (const [k, c] of Object.entries(f['8'] ?? {})) { const y = k.match(/(\d{4})$/)?.[1] ?? (k === '' ? String(new Date().getFullYear()) : null); if (y) years.set(y, (years.get(y) ?? 0) + c); }
  await partition('année', [...years.entries()].map(([y, c]) => ({ key: y, filter: { 8: { min: y, max: y } }, count: c })),
    (v) => v.year != null, (v, y) => { v.year = Number(y); });
  // Km (9) : valeurs exactes (min = max), seulement celles que ≥ AUTRADO_KM_MIN voitures portent et que les cartes
  // n'ont pas déjà toutes données (Autexx affiche le km sauf quand il vaut 0 : seul « 0 » est relu).
  const shownKm = new Map<number, number>();
  for (const v of byId.values()) if (v.km != null) shownKm.set(v.km, (shownKm.get(v.km) ?? 0) + 1);
  const kmVals = Object.entries(f['9'] ?? {}).filter(([k]) => /^\d+$/.test(k)).map(([k, c]) => ({ km: Number(k), c }))
    .filter((x) => x.c >= AUTRADO_KM_MIN && x.c > (shownKm.get(x.km) ?? 0));
  // « 0 » se demande « max 1 » (min 0 = pas de borne) : la valeur 1, si elle existe, est relue avant.
  kmVals.sort((a, b) => (a.km === 0 ? 1 : b.km === 0 ? -1 : b.c - a.c));
  if (kmVals.some((x) => x.km === 0) && (f['9']?.['1'] ?? 0) > 0 && !kmVals.some((x) => x.km === 1)) kmVals.unshift({ km: 1, c: f['9']['1'] });
  for (const x of kmVals) await readFiltered({ 9: x.km === 0 ? { min: '0', max: '1' } : { min: String(x.km), max: String(x.km) } }, (v) => { if (v.km == null) v.km = x.km; });
  const all = [...byId.values()];
  if (declared != null && all.length < declared) warnings.push(`${all.length} voiture(s) lue(s) pour ${declared} annoncée(s)`);
  const noKm = all.filter((v) => v.km == null).length;
  if (noKm) warnings.push(`${noKm} km rares (valeur portée par moins de ${AUTRADO_KM_MIN} voitures) : lus sur la fiche détail (DETAIL_READERS)`);
  if (all.length > 0 && all.every((v) => v.price == null)) warnings.push('Prix réservés aux comptes connectés sur ce site (« Nach Login ») : stock relevé sans prix.');
  return { provider: 'autrado', total: declared ?? all.length, declared, vehicles: all, pages, warnings };
}

/** Entrée DETAIL_READERS : le km des voitures que les filtres n'ont pas couvertes (valeurs rares, surtout des
 *  occasions dont la fiche porte « Kilometerstand ») et l'année si un filtre a échoué. Ni 'price' (Autexx : jamais
 *  affiché, « Nach Login »), ni 'gearbox' (23 voitures MFH sans boîte dans la base du site, fiche comprise) : elles
 *  seraient relues à chaque relevé pour rien. */
export const AUTRADO_DETAIL = { fields: ['km', 'year'] as Array<'km' | 'year'>, read: (html: string) => readAutradoDetail(html) };

// ── carzilla (Auto Bierschneider, www.bierschneider.de) ──────────────────────
// Constat 11/10 (boîte à apprendre « Vitrine non reconnue ») : plateforme
// carzilla — <div class="cc-vehicle card"> avec le titre dans
// <a class="cc-link-vehicle-detail" href="/fahrzeuge/…/detail/seat/ibiza/
// gebrauchtwagen/6231644/?of=SalePrice">, attributs à tooltip (Status,
// Getriebe, Kraftstoff, « EZ 04/2021 », « 92.025 km », « 66 kW / 90 PS »,
// carrosserie, couleur), prix « 10.140,‑ € », « MwSt. ausweisbar »,
// « ehem. UPE ». 20 par page, « 1 - 20 von 5973 Treffern », pages « ?cp=N »
// (299 pages : lecture directe, sans Zyte, ~4 min). Prix TTC allemands.
export function parseCarzillaCards(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  const text = (s: string) => unesc(s.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
  const parts = html.split(/<div class="cc-vehicle card/);
  for (let i = 1; i < parts.length; i++) {
    const card = parts[i];
    const link = card.match(/<a class="cc-link-vehicle-detail"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!link) continue;
    const href = unesc(link[1]);
    const id = href.match(/\/(\d{5,})\/?(?:\?|$)/)?.[1] ?? href.match(/vid=(\d+)/)?.[1];
    if (!id) continue;
    const title = text(link[2]);
    const url = href.startsWith('http') ? href : `${origin}${href.startsWith('/') ? '' : '/'}${href}`;
    const tip = (label: string): string | null => {
      const m = card.match(new RegExp(`title="${label}"[^>]*>([\\s\\S]*?)<\\/span>`));
      return m ? text(m[1]) || null : null;
    };
    const t = text(card);
    const status = tip('Status');
    const gear = tip('Getriebe') ?? '';
    const fuel = tip('Kraftstoff');
    const ez = (tip('Erstzulassung') ?? '').match(/(\d{2})\/(\d{4})/);
    const km = num((tip('Kilometerstand') ?? '').replace(/\./g, ''));
    // Prix courant : « <strong>10.140,&#8209;&nbsp;&euro;</strong> » dans le span
    // cc-vehicle__price--current (l'« ehem. UPE » barré est un autre span).
    const cur = card.match(/cc-vehicle__price--current[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '';
    const price = priceOrNull(cur.match(/(\d{1,3}(?:\.\d{3})*)\s*,/)?.[1]?.replace(/\./g, ''));
    const { brand, model } = splitTitle(title);
    const vat = /MwSt\.?\s*ausweisbar/i.test(t) ? 'TVA récupérable' : /Differenzbesteuert|§ ?25a/i.test(t) ? 'TVA sur la marge' : '';
    out.push({
      external_id: id, url, title: vat ? `${title} · ${vat}` : title, brand, model,
      price, currency: 'EUR', km, year: ez ? Number(ez[2]) : null, fuel,
      gearbox: /schalt/i.test(gear) ? 'Manuelle' : /automat|dsg|s-?tronic|dct|cvt/i.test(gear) ? 'Automatique' : gear || null,
      plate: null, vin: null, body: tip('Karosserie') ?? status, image: card.match(/data-src="([^"]+)"/)?.[1]?.replace(/&amp;/g, '&') ?? null, listed_at: null,
      status: statusFromText(status) ?? (price == null ? 'price_on_request' : null),
    });
  }
  return out;
}
async function scrapeCarzilla(url: string, firstHtml: string): Promise<DealerStockResult> {
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const origin = new URL(url).origin;
  const declared = num(firstHtml.match(/von\s+([\d.]+)\s+Treffern/)?.[1]?.replace(/\./g, ''));
  const first = parseCarzillaCards(firstHtml, origin);
  const perPage = first.length;
  const pagesCap = declared != null && perPage > 0 ? Math.min(400, Math.ceil(declared / perPage)) : MAX_PAGES;
  let pages = 0;
  // TRI STABLE (16/10, relevé Bierschneider : 5 178 lus pour 6 050 annoncés).
  // L'adresse de la vitrine trie par prix (« of=SalePrice ») : des dizaines de
  // véhicules au même prix, l'ordre des ex æquo change d'une page à l'autre,
  // 15 % des cartes se répètent et autant ne paraissent jamais (mesuré :
  // 33 doublons sur 10 pages). Trié par date de création (« of=CreatedAt »,
  // quasi unique), 0 doublon sur les mêmes pages. On relit donc TOUTES les
  // pages (la première comprise) avec ce tri, quel que soit celui de l'URL.
  const stableUrl = new URL(url); stableUrl.searchParams.set('of', 'CreatedAt');
  const resort = stableUrl.searchParams.get('of') !== new URL(url).searchParams.get('of');
  for (let page = 1; page <= pagesCap; page++) {
    let cards: DealerVehicle[] | null = page === 1 && !resort ? first : null;
    if (cards == null) {
      const pu = new URL(stableUrl); pu.searchParams.set('cp', String(page));
      for (let attempt = 0; attempt < 2 && cards == null; attempt++) {
        if (attempt > 0) await sleep(1500);
        const r = await getText(pu.toString());
        if (r.status === 200) cards = parseCarzillaCards(r.text, origin);
      }
      if (cards == null) {
        if (page === 1) { cards = first; warnings.push('tri stable (CreatedAt) illisible : pagination avec le tri de l\'adresse (doublons possibles)'); }
        else { warnings.push(`arrêt à la page ${page} : page illisible — relevé partiel (${out.length} / ${declared ?? '?'})`); break; }
      }
    }
    pages = page;
    let added = 0;
    for (const v of cards) { if (seen.has(v.external_id)) continue; seen.add(v.external_id); out.push(v); added++; }
    if (cards.length === 0 || added === 0) break;
    if (declared != null && out.length >= declared) break;
    await sleep(PAGE_DELAY_MS);
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncés`);
  return { provider: 'carzilla', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── cfdnext (Auto Bierschneider, refonte constatée le 18/11) ──────────────────
// L'ancienne vitrine carzilla (« /fahrzeuge/fahrzeugsuche/trefferliste/?of=SalePrice ») répond 404 « Seite nicht
// gefunden ». Le stock est désormais sur « https://www.bierschneider.de/fahrzeuge/ » : application Next.js
// (scripts cdn.cfdnext.com/fahrzeuge), 12 voitures rendues dans __NEXT_DATA__ (ssrVehicles, ssrCount 6 426), la
// suite chargée par l'API publique que la page appelle, sans clé : « https://api.cfdnext.com/list/?dealer=
// bierschneider&page=N&limit=100 » (100 par page) et « /count/?dealer=bierschneider » → {"count":6426}.
// Chaque voiture : vehicleId, url, displayName / additionalName, tags (Gebrauchtwagen, Neuwagen, Jahreswagen,
// Tageszulassung), price.fullPrice, features (Treibstoff, Getriebe, Erstzulassung « 12/2025 », Kilometerstand
// « 100 km », Leistung, Standort), meta.vin, createdDate. Les « Neuwagen » n'ont ni Erstzulassung ni km (neuves).
type CfdItem = {
  vehicleId?: number | string; url?: string; displayName?: string; additionalName?: string; tags?: string[]; availability?: string;
  price?: { fullPrice?: number; featured?: string }; offers?: Array<{ type?: string; value?: string }>;
  features?: Array<{ label?: string; value?: string }>; meta?: { vin?: string }; categories?: { brand?: string };
  createdDate?: string; images?: Array<{ md?: string; full?: string }>;
};
const CFD_BRANDS: Record<string, string> = { VW: 'Volkswagen', 'MERCEDES-BENZ': 'Mercedes-Benz', 'LAND ROVER': 'Land Rover', 'ALFA ROMEO': 'Alfa Romeo', 'LYNK & CO': 'Lynk & Co' };
const cfdBrand = (b: string) => CFD_BRANDS[b.toUpperCase()] ?? (b.length <= 3 ? b.toUpperCase() : b.charAt(0).toUpperCase() + b.slice(1).toLowerCase());
/** Réglages lus dans la page : adresse de l'API, nom du concessionnaire, chemin des fiches, total annoncé. */
export function cfdnextConfig(html: string): { api: string; dealer: string; route: string; count: number | null } | null {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  try {
    const pp = (JSON.parse(m[1]) as { props?: { pageProps?: { api?: string; ssrCount?: number; dealer?: { name?: string; route?: string } } } }).props?.pageProps;
    if (!pp?.api || !pp.dealer?.name) return null;
    return { api: pp.api.replace(/\/$/, ''), dealer: pp.dealer.name, route: pp.dealer.route || '/fahrzeuge', count: typeof pp.ssrCount === 'number' ? pp.ssrCount : null };
  } catch { return null; }
}
/** Voitures d'une réponse de « /list/ » (tableau JSON). */
export function parseCfdnextList(json: string, origin: string, route = '/fahrzeuge'): DealerVehicle[] {
  let items: CfdItem[] = [];
  try { const d = JSON.parse(json) as unknown; items = Array.isArray(d) ? (d as CfdItem[]) : []; } catch { return []; }
  const out: DealerVehicle[] = [];
  for (const it of items) {
    const id = it.vehicleId != null ? String(it.vehicleId) : '';
    if (!id) continue;
    const f = (label: string) => it.features?.find((x) => x.label === label)?.value ?? null;
    const brand = cfdBrand(it.categories?.brand ?? (it.displayName ?? '').split(' ')[0] ?? '');
    const title = `${brand} ${it.additionalName ?? (it.displayName ?? '').split(' ').slice(1).join(' ')}`.replace(/\s+/g, ' ').trim();
    const price = priceOrNull(it.price?.fullPrice) ?? euro(it.offers?.find((o) => o.type === 'price')?.value);
    const tags = (it.tags ?? []).join(' · ');
    out.push({
      external_id: id, url: it.url ? `${origin}${route}${it.url}` : null, title, brand, model: splitTitle(title).model,
      price, currency: 'EUR', km: kmOf(f('Kilometerstand')), year: yearOf(f('Erstzulassung')), fuel: f('Treibstoff'), gearbox: gearboxOf(f('Getriebe')),
      plate: null, vin: it.meta?.vin ?? null, body: tags || null, image: it.images?.[0]?.md ?? null,
      listed_at: it.createdDate ? new Date(it.createdDate).toISOString() : null, location: f('Standort'),
      status: /reserviert/i.test(`${it.availability ?? ''} ${tags}`) ? 'reserved' : price == null ? 'price_on_request' : null,
      power_ch: powerFromText(f('Leistung')),
    });
  }
  return out;
}
export async function scrapeCfdnext(url: string, firstHtml: string): Promise<DealerStockResult> {
  const warnings: string[] = [];
  const cfg = cfdnextConfig(firstHtml);
  if (!cfg) return { provider: 'cfdnext', total: null, declared: null, vehicles: [], pages: 0, warnings: ['réglages de la vitrine (__NEXT_DATA__ : api, dealer) illisibles'] };
  const origin = new URL(url).origin;
  const q = `dealer=${encodeURIComponent(cfg.dealer)}`;
  let declared = cfg.count;
  try { const c = await getText(`${cfg.api}/count/?${q}`); declared = num((JSON.parse(c.text) as { count?: number }).count) ?? declared; } catch { /* repli : ssrCount de la page */ }
  const PER = 100;
  const byId = new Map<string, DealerVehicle>();
  let pages = 0;
  // Pages numérotées À PARTIR DE 0 (le site demande « page=W+1 » après ses 12 premières voitures, W partant de 0) :
  // commencer à 1 sautait les 100 premières (prouvé 18/11 : pages 1–64 = 6 326, page 0 = les 100 manquantes).
  const cap = declared != null ? Math.ceil(declared / PER) + 1 : 150;
  for (let p = 0; p <= cap; p++) {
    await sleep(350);
    let r: { status: number; text: string } = { status: 0, text: '' };
    for (let attempt = 0; attempt < 2 && r.status !== 200; attempt++) { try { r = await getText(`${cfg.api}/list/?${q}&page=${p}&limit=${PER}`); } catch { await sleep(2000); } }
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status || 'délai dépassé'} — relevé partiel`); break; }
    const got = parseCfdnextList(r.text, origin, cfg.route);
    pages = p + 1;
    for (const v of got) if (!byId.has(v.external_id)) byId.set(v.external_id, v);
    if (got.length < PER || (declared != null && byId.size >= declared)) break; // une page pleine de doublons n'arrête pas la lecture
  }
  if (declared != null && byId.size < declared) warnings.push(`${byId.size} voiture(s) lue(s) pour ${declared} annoncée(s)`);
  return { provider: 'cfdnext', total: declared ?? byId.size, declared, vehicles: [...byId.values()], pages, warnings };
}

/** Fiche cfdnext : la page porte la voiture entière dans __NEXT_DATA__ (props.pageProps.vehicle) —
 *  condition { new, mileage, registrationYear }, data { fuel, transmission }. La liste ne donne ni km ni année
 *  pour les neuves : la fiche rend le km (« mileage » 10) ; l'année reste vide (neuve, pas d'immatriculation). */
export function readCfdnextDetail(html: string): { gearbox?: string | null; fuel?: string | null; km?: number | null; year?: number | null; price?: number | null } {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return {};
  try {
    const v = (JSON.parse(m[1]) as { props?: { pageProps?: { vehicle?: { condition?: { mileage?: number; registrationYear?: number; registrationDate?: string }; data?: { transmission?: string } } } } }).props?.pageProps?.vehicle;
    const c = v?.condition ?? {};
    const t = v?.data?.transmission ?? '';
    return {
      km: typeof c.mileage === 'number' && c.mileage >= 0 ? c.mileage : null,
      year: typeof c.registrationYear === 'number' ? c.registrationYear : yearOf(c.registrationDate ?? null),
      gearbox: /^auto|semi/i.test(t) ? 'Automatique' : /^manual/i.test(t) ? 'Manuelle' : null,
    };
  } catch { return {}; }
}
/** Entrée DETAIL_READERS : 'km' seulement — la fiche d'une neuve n'a pas d'année ; avec 'year', les 1 044 neuves
 *  seraient relues à chaque relevé (200 fiches perdues par nuit). */
export const CFDNEXT_DETAIL = { fields: ['km'] as Array<'km'>, read: readCfdnextDetail };

// ── hexon (Oostendorp Automotive, www.oostendorpautomotive.nl) ───────────────
// Constat 14/10 (boîte à apprendre, Channing : « apprends Ada à lire cette
// vitrine ») : site WMP/Hexon — <div class="card-car-slider"
// data-voertuignrhexon="52884673"> puis <a href="/auto/52884673-toyota-yaris-…">,
// <h3 class="card_content__title">Toyota Yaris</h3>, <span>1.5 Hybrid 115
// Dynamic MY25</span>, <span class="card_content__grey">10 km | 2026 | Hybride
// | Automaat</span>, prix courant dans « car-offer__price » (l'ancien prix,
// « car-offer__fromprice », est barré : jamais pris). 21 cartes par page,
// pagination par décalage « ?from=21 », total « 1164 auto's gevonden » dans
// #total-results-desktop. Prouvé : pages 1 et 2 lues, 21 cartes chacune.
export function parseHexonCards(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  const text = (s: string) => unesc(s.replace(/<svg[\s\S]*?<\/svg>|<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
  const parts = html.split(/<div class="card-car-slider" data-voertuignrhexon="/);
  for (let i = 1; i < parts.length; i++) {
    const card = parts[i];
    const id = card.match(/^(\d+)"/)?.[1];
    if (!id) continue;
    const href = card.match(/<a[^>]+href="([^"]+)"/)?.[1] ?? '';
    const url = href ? (href.startsWith('http') ? href : `${origin}${href.startsWith('/') ? '' : '/'}${href}`) : null;
    const title = text(card.match(/card_content__title[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? '');
    const variant = text(card.match(/<\/h3>\s*<span[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '');
    // « 52.517 km | 2022 | Hybride | Automaat » — la première ligne grise sans icône.
    const grey = [...card.matchAll(/card_content__grey"[^>]*>([\s\S]*?)<\/span>/g)].map((m) => text(m[1])).find((t) => /\|/.test(t)) ?? '';
    const [kmRaw, yearRaw, fuelRaw, gearRaw0] = grey.split('|').map((s) => s.trim());
    // BOÎTE MANUELLE DÉDUITE (13/11, Channing : « Oostendorp, on voit bien boîte mécanique sur le site ») : la carte
    // hexon n'affiche le 4e segment que pour les automatiques (« … | Hybride | Automaat ») ; une carte à trois
    // segments (« 105.225 km | 2017 | Benzine ») est une manuelle. Preuve Oostendorp 13/11 : filtre Automaat 911 /
    // Handgeschakeld 247, et 6 cartes sur 21 sans 4e segment sur la première page.
    const gearRaw = gearRaw0 ?? (kmRaw && yearRaw && fuelRaw ? 'handgeschakeld' : undefined);
    const cur = card.match(/car-offer__price[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '';
    const price = priceOrNull(text(cur).replace(/[^\d]/g, ''));
    const t = text(card);
    const { brand, model } = splitTitle(title);
    const img = card.match(/<img[^>]+(?:src|data-src)="([^"]+)"/)?.[1] ?? null;
    out.push({
      external_id: id, url, title: `${title} ${variant}`.trim(), brand, model,
      price, currency: 'EUR',
      km: num((kmRaw ?? '').replace(/\./g, '').replace(/\s*km$/i, '')),
      year: num(yearRaw) != null && Number(yearRaw) > 1900 ? Number(yearRaw) : null,
      fuel: fuelRaw || null,
      gearbox: /handgeschakeld|schakel/i.test(gearRaw ?? '') ? 'Manuelle' : /automaat|automat/i.test(gearRaw ?? '') ? 'Automatique' : gearRaw || null,
      plate: null, vin: null, body: null,
      image: img ? (img.startsWith('http') ? img : `${origin}${img.startsWith('/') ? '' : '/'}${img}`) : null, listed_at: null,
      status: statusFromText(t.match(/(op aanvraag|verkocht|gereserveerd|binnenkort verwacht|verwacht)/i)?.[1]) ?? (price == null ? 'price_on_request' : null),
    });
  }
  return out;
}
async function scrapeHexon(url: string, firstHtml: string): Promise<DealerStockResult> {
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const origin = new URL(url).origin;
  const declared = num(firstHtml.match(/id="total-results-desktop"[^>]*>\s*([\d.]+)/)?.[1]?.replace(/\./g, ''));
  const first = parseHexonCards(firstHtml, origin);
  const perPage = num(firstHtml.match(/numberOfItemsPerPage=(\d+)/)?.[1]) ?? first.length;
  const pagesCap = declared != null && perPage > 0 ? Math.min(MAX_PAGES, Math.ceil(declared / perPage)) : MAX_PAGES;
  let pages = 0;
  for (let page = 1; page <= pagesCap; page++) {
    let cards: DealerVehicle[] | null = page === 1 ? first : null;
    if (page > 1) {
      const pu = new URL(url); pu.searchParams.set('from', String((page - 1) * perPage)); pu.hash = '';
      for (let attempt = 0; attempt < 2 && cards == null; attempt++) {
        if (attempt > 0) await sleep(1500);
        const r = await getText(pu.toString());
        if (r.status === 200) cards = parseHexonCards(r.text, origin);
      }
      if (cards == null) { warnings.push(`arrêt à la page ${page} : page illisible — relevé partiel (${out.length} / ${declared ?? '?'})`); break; }
    }
    pages = page;
    let added = 0;
    for (const v of cards) { if (seen.has(v.external_id)) continue; seen.add(v.external_id); out.push(v); added++; }
    if (cards.length === 0 || added === 0) break;
    if (declared != null && out.length >= declared) break;
    await sleep(PAGE_DELAY_MS);
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncés`);
  return { provider: 'hexon', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── autodata (Krimpenerwaard) ───────────────────────────────────────────────
async function scrapeAutodata(url: string, firstHtml: string, firstHeaders: Headers): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  const token = firstHtml.match(/'X-CSRF-Token'\s*:\s*"([0-9a-f]{32,})"/)?.[1];
  const cookies = (firstHeaders.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
  if (!token) return { provider: 'autodata', total: null, vehicles: [], pages: 0, warnings: ['jeton CSRF introuvable dans la page'] };
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  let total: number | null = null;
  let page = 1;
  for (; page <= MAX_PAGES; page++) {
    const res = await getText(`${origin}/pages/find-autodata-vehicle-data`, {
      method: 'POST',
      headers: { cookie: cookies, 'x-csrf-token': token, 'x-requested-with': 'XMLHttpRequest', referer: url, origin, 'content-type': 'application/x-www-form-urlencoded' },
      body: `page_number=${page}&total_showed_product=${out.length}&search_name=''&scroll_pos=0&merk_ex=`,
    });
    if (res.status !== 200) { warnings.push(`page ${page} : HTTP ${res.status}`); break; }
    let d: { msg?: string; total_records?: number | string; content?: string };
    try { d = JSON.parse(res.text); } catch { warnings.push(`page ${page} : réponse illisible`); break; }
    if (d.msg !== 'success') { warnings.push(`page ${page} : ${d.msg ?? 'réponse sans succès'}`); break; }
    total = num(d.total_records);
    const cards = (d.content ?? '').split(/(?=<div class="[^"]*each_product_div)/).filter((c) => c.includes('each_product_div'));
    if (cards.length === 0) break;
    let added = 0;
    for (const card of cards) {
      const href = card.match(/href="([^"]+)"/)?.[1]?.replace(/\\\//g, '/') ?? null;
      const id = href?.match(/\/(\d{5,})-/)?.[1] ?? href ?? '';
      if (!id || seen.has(id)) continue;
      seen.add(id); added++;
      const text = stripTags(card);
      const title = (text.match(/Bekijk auto\s+(.*?)\s+€/)?.[1] ?? text.split('€')[0].replace(/^Bekijk auto\s*/, '')).trim();
      const price = num(text.match(/€\s*([\d.]+)/)?.[1]);
      const km = num(text.match(/([\d.]+)\s*km/i)?.[1]);
      const year = num(text.match(/km\s*-\s*(\d{4})/)?.[1] ?? text.match(/\b(19|20)\d{2}\b(?!.*\b(19|20)\d{2}\b)/)?.[0]);
      const image = card.match(/(?:data-src|src)="((?:https?:)?\/\/[^"]+\.(?:jpe?g|webp|png)[^"]*)"/i)?.[1] ?? null;
      const { brand, model } = splitTitle(title);
      // Statut : mots de la carte (« Gereserveerd », « Verkocht », « Verwacht »,
      // « Op aanvraag »), sinon prix absent = sur demande.
      const price0 = price != null && price > 0 ? price : null;
      const status: DealerVehicleStatus | null = statusFromText(text) ?? (price0 == null ? 'price_on_request' : null);
      out.push({ external_id: id, url: href ? (href.startsWith('http') ? href : origin + href) : null, title, brand, model, price: price0, km, year, fuel: null, gearbox: null, plate: null, vin: null, body: null, image, listed_at: null, status });
    }
    if (added === 0) break;
    if (total != null && out.length >= total) break;
    await sleep(PAGE_DELAY_MS);
  }
  return { provider: 'autodata', total: total ?? out.length, declared: total, vehicles: out, pages: page, warnings };
}

// ── Point d'entrée ──────────────────────────────────────────────────────────
// ── listerpage (Broekhuis Groep — Drupal « listerpage », preuve 01/10) ──────
// La page HTML ne contient aucune annonce : le stock vient d'un POST JSON sur
// drupalSettings.broekhuis_listerpages.listerpage.ajax_url, corps
// { facets, search, geo_search, sort, pager:{page,size} } (lu dans
// listerpage.min.js). Réponse : { pager:{page,size,total,pages}, items[] } ;
// chaque item porte title/subtitle, href, product.price.price,
// product.status.label (« Op voorraad » / « Verwacht »), product.specs
// (kilometerstand, boîte, année, énergie), ecommerce.item_brand / item_variant.
// 4 698 véhicules en 68 pages de 72 le 01/10 — un groupe entier, pas une
// concession : les relevés servent le diff, pas la vélocité fine.
interface ListerSettings {
  listerpage?: { ajax_url?: string; required_values?: Record<string, string | string[]> };
  facets?: Record<string, { childFacet?: { field?: string; config?: { urlAlias?: string } } | null; config?: { urlAlias?: string } }>;
}
interface ListerItem {
  id?: string; href?: string; title?: string; subtitle?: string; images?: string[];
  product?: { specs?: Array<{ value?: unknown; numberFormat?: string | null }>; price?: { price?: unknown }; status?: { label?: string } | null };
  ecommerce?: { item_id?: string; item_brand?: string; item_variant?: string; item_category?: string };
}
function parseListerSettings(html: string): ListerSettings | null {
  for (const m of html.matchAll(/<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)) {
    if (!m[1].includes('"listerpage"')) continue;
    try {
      const d = JSON.parse(m[1]) as Record<string, unknown>;
      for (const v of Object.values(d)) {
        if (v && typeof v === 'object' && (v as ListerSettings).listerpage?.ajax_url) return v as ListerSettings;
      }
    } catch { /* script suivant */ }
  }
  return null;
}
async function scrapeListerpage(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  const settings = parseListerSettings(firstHtml);
  if (!settings?.listerpage?.ajax_url) return { provider: 'listerpage', total: null, vehicles: [], pages: 0, warnings: ['configuration listerpage introuvable dans la page'] };
  // Facettes imposées par la page (ex. status = Gebruikt + Demo) : l'alias
  // d'URL de la configuration → le champ de la facette.
  const facets: Record<string, string[]> = {};
  const fieldByAlias = new Map<string, string>();
  for (const [field, f] of Object.entries(settings.facets ?? {})) {
    if (f?.config?.urlAlias) fieldByAlias.set(f.config.urlAlias, field);
    if (f?.childFacet?.field && f.childFacet.config?.urlAlias) fieldByAlias.set(f.childFacet.config.urlAlias, f.childFacet.field);
  }
  for (const [alias, val] of Object.entries(settings.listerpage.required_values ?? {})) {
    const field = fieldByAlias.get(alias);
    if (field) facets[field] = Array.isArray(val) ? val : [val];
  }
  const u = new URL(url);
  const sortBy = u.searchParams.get('sort_by'), sortOrder = u.searchParams.get('sort_order');
  const sort = sortBy ? { [sortBy]: sortOrder || 'DESC' } : undefined;
  const ajax = settings.listerpage.ajax_url.startsWith('http') ? settings.listerpage.ajax_url : origin + settings.listerpage.ajax_url;
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  let total: number | null = null;
  let page = 1;
  for (; page <= MAX_PAGES; page++) {
    const res = await getText(ajax, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', referer: url },
      body: JSON.stringify({ facets, search: '', geo_search: '', ...(sort ? { sort } : {}), pager: { page, size: 72 } }),
    });
    if (res.status !== 200) { warnings.push(`page ${page} : HTTP ${res.status}`); break; }
    let d: { pager?: { total?: number; pages?: number }; items?: ListerItem[] };
    try { d = JSON.parse(res.text); } catch { warnings.push(`page ${page} : réponse illisible`); break; }
    total = num(d.pager?.total) ?? total;
    const items = d.items ?? [];
    if (items.length === 0) break;
    let added = 0;
    for (const it of items) {
      const href = it.href ?? '';
      const id = String(it.ecommerce?.item_id ?? href.match(/\/(\d{5,})\/?$/)?.[1] ?? it.id ?? '').trim();
      if (!id || !href || seen.has(id)) continue; // les 2 lignes vides par page (bannières) n'ont ni href ni titre
      seen.add(id); added++;
      const specs = (it.product?.specs ?? []).map((s) => ({ v: String(s.value ?? '').trim(), f: s.numberFormat ?? null }));
      const km = num(specs.find((s) => s.f === 'kilometerstand')?.v);
      const year = num(specs.find((s) => /^(19|20)\d{2}$/.test(s.v))?.v);
      const gearbox = specs.find((s) => /automaat|handgeschakeld|automatic|manual/i.test(s.v))?.v ?? null;
      const fuel = specs.find((s) => /benzine|diesel|elektrisch|hybride|lpg|cng|waterstof/i.test(s.v))?.v ?? null;
      const price = priceOrNull(it.product?.price?.price);
      const title = [it.title, it.subtitle].filter(Boolean).join(' ').trim();
      const guess = splitTitle(title);
      const statusLabel = it.product?.status?.label ?? '';
      const status: DealerVehicleStatus | null = /voorraad/i.test(statusLabel) ? (price == null ? 'price_on_request' : null)
        : (statusFromText(statusLabel) ?? (price == null ? 'price_on_request' : null));
      out.push({
        external_id: id, url: href.startsWith('http') ? href : origin + href, title,
        brand: it.ecommerce?.item_brand || guess.brand, model: it.ecommerce?.item_variant || guess.model,
        price, km, year, fuel, gearbox, plate: null, vin: null, body: null,
        image: it.images?.[0] ?? null, listed_at: null, status,
      });
    }
    if (added === 0) break;
    const pages = num(d.pager?.pages);
    if (pages != null && page >= pages) break;
    if (total != null && out.length >= total) break;
    await sleep(PAGE_DELAY_MS);
  }
  return { provider: 'listerpage', total: total ?? out.length, declared: total, vehicles: out, pages: page, warnings };
}

// ── cmsms (Louwman — CMS Made Simple, module « Occasions », preuve 02/10) ───
// La page ne porte que le formulaire ; le stock vient d'un POST sur
// index.php?mact=Occasions,cntnt01,ajaxDoAdvancedSearch,0&cntnt01returnid=N&pagina=P avec
// request=xmlhttp&data=<formulaire sérialisé>&pagina=P → { total, occasions_html }. 24 cartes par page ; chaque carte
// porte un div.favAuto (data-id / data-merk / data-model / data-uitvoering / data-prijs / data-kenteken / data-url /
// data-thumb) et la ligne « 2026 · Hybride · 7.793 km ». La boîte n'est PAS sur la carte (14/11 : boîte 0 % sur 3 873).
/** Options « Transmissie » du formulaire de recherche (Louwman 14/11 : A = Automaat 3 401, H = Handgeschakeld 510). */
export function cmsmsTransmissions(html: string): Array<{ value: string; label: string }> {
  const out: Array<{ value: string; label: string }> = [];
  for (const m of html.matchAll(/(<input[^>]*name="transmission\[\]"[^>]*>)\s*([^<]*)/g)) {
    const value = m[1].match(/value="([^"]+)"/)?.[1];
    const label = decode(m[2]).trim();
    if (value && label && !out.some((o) => o.value === value)) out.push({ value, label });
  }
  return out;
}
/** Cartes d'une réponse cmsms (occasions_html). Les data-* vivent sur la balise favAuto UNIQUEMENT (le bloc « labels »
 *  porte aussi un data-id : « label_tao » — constat 02/10, collision d'identifiants). */
export function parseCmsmsCards(occasionsHtml: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const card of occasionsHtml.split(/(?=<div class="occasion grid")/)) {
    if (!card.includes('favAuto')) continue;
    const fav = card.match(/<div class="favAuto"[^>]*>/)?.[0] ?? '';
    const attr = (k: string) => decode(fav.match(new RegExp(`data-${k}="([^"]*)"`))?.[1] ?? '').trim();
    const id = attr('id') || attr('kenteken');
    if (!id) continue;
    const text = stripTags(card.match(/<div class="grid-info">([\s\S]*?)<div class="locatie">/)?.[1] ?? '');
    const labels = stripTags(card.match(/<div class="labels">([\s\S]*?)<\/div>/)?.[1] ?? '');
    const price = priceOrNull(attr('prijs'));
    const status: DealerVehicleStatus | null = statusFromText(labels) ?? (price == null ? 'price_on_request' : null);
    const brand = attr('merk') || null, model = attr('model') || null;
    out.push({
      external_id: id, url: attr('url') || null, title: [brand, model, attr('uitvoering')].filter(Boolean).join(' ').trim(),
      brand, model, price, km: num(text.match(/([\d.]+)\s*km/i)?.[1]), year: num(text.match(/\b(19|20)\d{2}\b/)?.[0]),
      fuel: text.match(/\b(Benzine|Diesel|Electra|Elektrisch|Hybride|LPG|CNG|Waterstof)\b/i)?.[1] ?? null, gearbox: null,
      plate: attr('kenteken') || null, vin: null, body: null, image: attr('thumb') || null, listed_at: null, status,
    });
  }
  return out;
}
/** Fiche détail cmsms (secours pour DETAIL_READERS) : blocs « <div class="titel">Transmissie</div>Automaat ». */
export function readCmsmsDetail(html: string): { gearbox?: string | null; fuel?: string | null; km?: number | null; year?: number | null; price?: number | null } {
  const spec = (label: string) => unesc(stripTags(html.match(new RegExp(`<div class="titel">${label}</div>([\\s\\S]*?)</div>`, 'i'))?.[1] ?? '')) || null;
  return {
    gearbox: gearboxOf(spec('Transmissie')), fuel: spec('Brandstof'), km: num(spec('KM-stand')),
    year: num(spec('Bouwjaar')?.match(/\b(19|20)\d{2}\b/)?.[0]), price: priceOrNull(html.match(/<title>[^<|]*\|\s*€\s*([\d.]+)/)?.[1]),
  };
}
export async function scrapeCmsms(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  const returnid = firstHtml.match(/returnid" value="(\d+)"/)?.[1];
  if (!returnid) return { provider: 'cmsms', total: null, declared: null, vehicles: [], pages: 0, warnings: ['returnid introuvable dans la page'] };
  // Filtre repris du chemin de l'URL : /aanbod/filters/gebruikt/ → gebruikt ; /occasion/ → occasion ; sinon tout l'aanbod.
  const path = new URL(url).pathname.toLowerCase();
  const cond = /gebruikt/.test(path) ? 'gebruikt' : /occasion/.test(path) ? 'occasion' : /nieuw/.test(path) ? 'nieuw' : '';
  const byId = new Map<string, DealerVehicle>();
  let pages = 0;
  // 24 cartes par page : 3 911 véhicules = 163 pages, au-delà du plafond commun (150) — plafond propre à ce fournisseur.
  const CMSMS_MAX_PAGES = 250;
  // Une passe = une recherche lue page par page ; `gearbox` = boîte du filtre de la passe (null = sans filtre).
  // ok = passe allée à son terme (page vide ou sans carte nouvelle) ; false = erreur HTTP, réponse illisible ou plafond.
  const pass = async (filter: string, gearbox: string | null, label: string, maxPages = CMSMS_MAX_PAGES): Promise<{ total: number | null; ok: boolean }> => {
    const data = `${cond ? `new_or_occasion%5B%5D=${cond}&` : ''}${filter}orderby=default&sortorder=DESC`;
    const mine = new Set<string>();
    let total: number | null = null;
    for (let page = 1; page <= maxPages; page++) {
      const res = await getText(`${origin}/index.php?mact=Occasions,cntnt01,ajaxDoAdvancedSearch,0&cntnt01returnid=${returnid}&pagina=${page}${page > 1 ? '&type=scroll' : ''}`, {
        method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-requested-with': 'XMLHttpRequest', referer: url },
        body: `request=xmlhttp&data=${encodeURIComponent(data)}&pagina=${page}`,
      });
      if (res.status !== 200) { warnings.push(`${label}, page ${page} : HTTP ${res.status}`); return { total, ok: false }; }
      let d: { total?: number | string; occasions_html?: string };
      try { d = JSON.parse(res.text); } catch { warnings.push(`${label}, page ${page} : réponse illisible`); return { total, ok: false }; }
      pages++;
      total = num(d.total) ?? total;
      let added = 0;
      for (const v of parseCmsmsCards(d.occasions_html ?? '')) {
        if (mine.has(v.external_id)) continue; // le site répète quelques lignes (14/11 : 510 cartes « H » pour 505 voitures, quel que soit le tri)
        mine.add(v.external_id); added++;
        const known = byId.get(v.external_id);
        if (!known) byId.set(v.external_id, { ...v, gearbox });
        else if (gearbox && !known.gearbox) known.gearbox = gearbox;
      }
      if (added === 0 || (total != null && mine.size >= total)) return { total, ok: true };
      await sleep(Math.max(PAGE_DELAY_MS, 350)); // politesse : 350 ms au moins entre deux pages d'un site
    }
    return { total, ok: maxPages < CMSMS_MAX_PAGES };
  };
  // BOÎTE PAR PASSES FILTRÉES (14/11, Louwman : boîte 0 % sur 3 873, « nos comparaisons Suzuki en dépendent ») : la
  // carte ne porte pas la boîte, mais le formulaire filtre par « Transmissie » et ces filtres partagent tout le stock
  // (compteurs du site : 3 401 Automaat + 510 Handgeschakeld = 3 911 « gebruikt »). Chaque voiture prend la boîte de la
  // passe où elle est vue : autant de pages qu'une passe unique, aucune fiche détail. La page 1 sans filtre donne le
  // total ; la passe sans filtre n'est relue en entier que si une passe filtrée a échoué ou si les compteurs filtrés ne
  // couvrent pas le total (voitures sans boîte renseignée) — elle ajoute alors ces voitures, boîte inconnue.
  const gears = cmsmsTransmissions(firstHtml);
  const head = await pass('', null, 'stock', gears.length ? 1 : CMSMS_MAX_PAGES);
  let covered = 0, gearsOk = gears.length > 0;
  for (const g of gears) {
    const r = await pass(`transmission%5B%5D=${encodeURIComponent(g.value)}&`, gearboxOf(g.label), `boîte « ${g.label} »`);
    covered += r.total ?? 0;
    gearsOk = gearsOk && r.ok && r.total != null;
  }
  if (gears.length && (!gearsOk || head.total == null || covered < head.total)) await pass('', null, 'stock (reste)');
  const vehicles = [...byId.values()];
  const noGear = vehicles.filter((v) => !v.gearbox).length;
  if (gears.length && noGear) warnings.push(`${noGear} voiture(s) sans boîte : absentes des filtres « Transmissie » du site`);
  return { provider: 'cmsms', total: head.total ?? vehicles.length, declared: head.total, vehicles, pages, warnings };
}


// ── cartelcaw (Mengelers — « Cartel CAW client » de uname-it, preuve 02/10) ──
// Pages servies rendues : <li class="overview__item productList__item"> avec
// titre (marque modèle), description (version), meta (année · km · énergie
// · boîte), lieu, prix « € 25.950,- », lien fiche dont le chemin porte
// _occasion_ / _demo_ et la plaque. Paramètres d'URL : max=96 (par page),
// pagina=N. 685 occasions en 8 pages le 02/10 ; le total est écrit dans la
// page (« 685 occasions »).
async function scrapeCartelCaw(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const parse = (html: string): number => {
    let added = 0;
    for (const card of html.split(/(?=<li class="[^"]*productList__item)/).filter((c) => c.includes('teaser__title'))) {
      const href = card.match(/<a class="btn[^"]*" href="([^"]+)"/)?.[1] ?? card.match(/href="([^"]+\/\d{6,})"/)?.[1] ?? '';
      const id = href.match(/\/(\d{6,})\/?$/)?.[1] ?? '';
      if (!id || seen.has(id)) continue;
      seen.add(id); added++;
      const title = stripTags(card.match(/<h2 class="teaser__title">([\s\S]*?)<\/h2>/)?.[1] ?? '');
      const descr = stripTags(card.match(/<p class="teaser__descr">([\s\S]*?)<\/p>/)?.[1] ?? '');
      const meta = [...card.matchAll(/<div class="meta__item">([\s\S]*?)<\/div>/g)].map((m) => stripTags(m[1]));
      const year = num(meta.find((m) => /^(19|20)\d{2}$/.test(m)));
      const km = num(meta.find((m) => /km$/i.test(m))?.replace(/km/i, ''));
      const fuel = meta.find((m) => /benzine|diesel|hybride|elektrisch|electra|lpg|cng|waterstof/i.test(m)) ?? null;
      const gearbox = meta.find((m) => /automaat|handgeschakeld/i.test(m)) ?? null;
      const price = priceOrNull(stripTags(card.match(/<div class="price price--current">([\s\S]*?)<\/div>/)?.[1] ?? ''));
      const plate = href.match(/_([a-z0-9]{1,3}-[a-z0-9]{1,3}-[a-z0-9]{1,3})-locatie/i)?.[1]?.replace(/-/g, '').toUpperCase() ?? null;
      const labels = stripTags(card.match(/<div class="teaser__label[^"]*">([\s\S]*?)<\/div>/)?.[1] ?? '');
      const status: DealerVehicleStatus | null = statusFromText(labels) ?? (price == null ? 'price_on_request' : null);
      const guess = splitTitle(title);
      out.push({
        external_id: id, url: href.startsWith('http') ? href : origin + href, title: [title, descr].filter(Boolean).join(' ').trim(),
        brand: guess.brand, model: guess.model, price, km, year, fuel, gearbox, plate, vin: null, body: null,
        image: card.match(/<img src="([^"]+)"/)?.[1] ?? null, listed_at: null, status,
      });
    }
    return added;
  };
  const total = num(firstHtml.match(/(\d[\d.]*)\s*occasions/i)?.[1]);
  const base = new URL(url);
  base.searchParams.set('max', '96');
  let page = 1;
  for (; page <= MAX_PAGES; page++) {
    base.searchParams.set('pagina', String(page));
    const html = page === 1 && new URL(url).searchParams.get('max') === '96' ? firstHtml : (await getText(base.toString())).text;
    const added = parse(html);
    if (added === 0) break;
    if (total != null && out.length >= total) break;
    await sleep(PAGE_DELAY_MS);
  }
  return { provider: 'cartelcaw', total: total ?? out.length, declared: total, vehicles: out, pages: page, warnings };
}

// ── kamux (Kamux Oyj, 02/11 — www.kamux.fi/search, aussi kamux.se / kamux.de) ──────────────────
//    Preuve : GET /api/search?locale=fi → { resultCount, results[], facets{manufacturer:[{value,count}]} }.
//    « top » plafonné à 100. Particularité PROUVÉE (02/11) : skip ≥ top → la réponse livre TOUT le lot
//    filtré (sans filtre : 4 708 voitures = 92 Mo en une fois) ; skip < top → top − skip voitures.
//    Lecture par MARQUE (facette manufacturer, 628 Mercedes au plus = 12 Mo) avec top=100&skip=100 :
//    une réponse par marque, complète, comparée au compte de la facette. Chaque voiture porte
//    productId, regNo (plaque, = URL /cars/<regNo>), VIN, manufacturer/model/modelType, modelYear,
//    mileage, price, kamuxFuelType (code → libellé i18n du site), gearType, powerValueKw, photos,
//    purchaseDate (entrée en stock), firstRegistrationDate, isUpForAuction / isDeleted.
const KAMUX_FUEL: Record<number, string> = {
  1: 'Essence', 3: 'Diesel', 5: 'Fioul', 6: 'Électrique', 7: 'Gaz', 8: 'Pétrole', 10: 'E85', 11: 'Hybride essence', 12: 'Hybride diesel',
  13: 'Essence / gaz', 14: 'Diesel / gaz', 15: 'Hydrogène', 16: 'Hybride E85', 17: 'Hybride essence', 18: 'Hybride diesel',
  19: 'Hybride rechargeable essence', 20: 'Hybride rechargeable diesel', 21: 'Hybride E85', 22: 'Hybride rechargeable E85',
};
interface KamuxItem {
  productId?: number; id?: string; regNo?: string; manufacturer?: string; model?: string; manufacturerAndModel?: string; modelType?: string;
  modelYear?: number; mileage?: number; price?: number; kamuxFuelType?: number; fuelTypeCode?: string; plugIn?: boolean; gearType?: string;
  powerValueKw?: number; photos?: string[]; purchaseDate?: string; firstRegistrationDate?: string; vehicleIdentificationNumber?: string;
  vehicleType?: string; bodyType?: string; isUpForAuction?: boolean; isDeleted?: boolean; family?: string; akeneoChannel?: string; outlet?: string;
}
function kamuxItemToVehicle(it: KamuxItem, origin: string): DealerVehicle | null {
  const id = String(it.productId ?? it.id ?? '').trim();
  if (!id || it.isDeleted) return null;
  const reg = (it.regNo ?? '').trim();
  const price = priceOrNull(it.price);
  const fuelCode = num(it.kamuxFuelType);
  const fuel = fuelCode != null ? KAMUX_FUEL[fuelCode] ?? (it.plugIn ? 'Hybride rechargeable' : null) : null;
  return {
    external_id: id, url: reg ? `${origin}/cars/${encodeURIComponent(reg)}` : null,
    title: [it.manufacturerAndModel ?? [it.manufacturer, it.model].filter(Boolean).join(' '), it.modelType].filter(Boolean).join(' ').trim(),
    brand: it.manufacturer ?? null, model: it.model ?? null,
    price, km: num(it.mileage), year: num(it.modelYear), fuel,
    gearbox: it.gearType === 'automatic' ? 'Automatique' : it.gearType === 'manual' ? 'Manuelle' : it.gearType ?? null,
    plate: reg || null, vin: (it.vehicleIdentificationNumber ?? '').trim() || null,
    body: it.vehicleType ?? null, image: it.photos?.[0] ?? null,
    listed_at: it.purchaseDate ? new Date(it.purchaseDate).toISOString() : null,
    status: it.isUpForAuction ? 'reserved' : price == null ? 'price_on_request' : null,
    power_ch: num(it.powerValueKw) != null && (num(it.powerValueKw) as number) > 0 ? Math.round((num(it.powerValueKw) as number) * 1.35962) : null,
  };
}
async function scrapeKamux(url: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const origin = u.origin;
  const locale = /kamux\.se$/i.test(u.hostname) ? 'sv' : /kamux\.de$/i.test(u.hostname) ? 'de' : 'fi';
  const warnings: string[] = [];
  const headers = { accept: 'application/json', referer: url };
  const first = await getText(`${origin}/api/search?top=1&locale=${locale}`, { headers });
  if (first.status !== 200) return { provider: 'kamux', total: null, declared: null, vehicles: [], pages: 0, warnings: [`/api/search : HTTP ${first.status}`] };
  let head: { resultCount?: number; facets?: { manufacturer?: Array<{ value?: string; count?: number }> } };
  try { head = JSON.parse(first.text); } catch { return { provider: 'kamux', total: null, declared: null, vehicles: [], pages: 0, warnings: ['/api/search : réponse illisible'] }; }
  const declared = num(head.resultCount);
  const brands = (head.facets?.manufacturer ?? []).map((f) => ({ name: String(f.value ?? '').trim(), count: num(f.count) })).filter((b) => b.name);
  if (brands.length === 0) return { provider: 'kamux', total: declared, declared, vehicles: [], pages: 1, warnings: ['facette marques vide'] };
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  let pages = 1;
  for (const { name: brand, count } of brands) {
    pages++;
    const res = await getText(`${origin}/api/search?manufacturer=${encodeURIComponent(brand)}&top=100&skip=100&locale=${locale}`, { headers });
    if (res.status !== 200) { warnings.push(`marque ${brand} : HTTP ${res.status}`); continue; }
    let d: { results?: KamuxItem[] };
    try { d = JSON.parse(res.text); } catch { warnings.push(`marque ${brand} : réponse illisible`); continue; }
    let added = 0;
    for (const it of d.results ?? []) {
      const v = kamuxItemToVehicle(it, origin);
      if (!v || seen.has(v.external_id)) continue;
      seen.add(v.external_id); out.push(v); added++;
    }
    if (count != null && added < count) warnings.push(`marque ${brand} : ${added} lue(s) pour ${count} annoncée(s)`);
    await sleep(PAGE_DELAY_MS);
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s) par le site`);
  return { provider: 'kamux', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

/** Texte d'un fragment HTML : balises retirées, entités décodées, espaces repliés. */
const htmlText = (s: string) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/\s+/g, ' ').trim();
/** GET avec reprise sur HTTP 429/503 (5 s, 10 s, 20 s, 40 s) : l'origine MotorK de Cobredia répond 429 pendant ~20 s
 *  après deux pages hors cache rapprochées (mesuré le 04/11 : 429 à t+11 s, 200 dès t+24 s). */
/** Erreur de CONNEXION (pas une réponse du site) : coupée, refusée, délai dépassé, nom introuvable un instant. */
const isNetworkError = (e: unknown): boolean =>
  e instanceof Error && !(e instanceof DealerSiteBlockedError)
  && /fetch failed|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE|EAI_AGAIN|UND_ERR|socket|aborted|network|terminated/i.test(`${e.message} ${String((e as { cause?: unknown }).cause ?? '')}`);
async function getTextPatient(url: string, init?: RequestInit): Promise<{ status: number; text: string; headers: Headers }> {
  // 19/11 : une connexion coupée (« fetch failed ») levait une exception qui arrêtait le relevé sur-le-champ — autobazar.eu
  // coupe les connexions après une série de requêtes rapprochées (7 relevés en échec au passage de rattrapage du 19/11,
  // lus sans peine depuis un autre poste). Réessayée comme un 503 ; une page bloquée (Cloudflare) ne l'est pas.
  const once = async (): Promise<{ status: number; text: string; headers: Headers } | Error> => {
    try { return await getText(url, init); } catch (e) { if (!isNetworkError(e)) throw e; return e as Error; }
  };
  let r = await once();
  // 5 reprises (5 s → 80 s, 155 s en tout) : SIPA a tenu 41 pages puis 429 persistant pendant qu'une autre vitrine MotorK était lue.
  // 19/11 : aussi les erreurs de passerelle passagères (502, 504) — Sofibrie abandonnée à la page 41 sur un 502 (520 lues sur 1 316).
  for (let i = 0; i < 5 && (r instanceof Error || [429, 502, 503, 504].includes(r.status)); i++) { await sleep(5000 * 2 ** i); r = await once(); }
  if (r instanceof Error) throw r;
  return r;
}
/** Même URL avec un paramètre de requête changé. */
const withParam = (url: string, key: string, value: string) => { const u = new URL(url); u.searchParams.set(key, value); return u.toString(); };

/** Boîte des flux concession FRANÇAIS (18/11 : VGRF, Yooflex, DMD) : « Manuelle », « Automatique », « Séquentielle »,
 *  « Auto Séquent. », « Automate sequentiel », « A Var Continu » / « Automate à fonct. Continu » (variateur),
 *  « Rob double embray » / « Rob Simple Embray » (robotisée), « Boîte hybride multimode » (E-Tech) : sans pédale
 *  d'embrayage = Automatique. Libellé inconnu : rendu tel quel. */
export const gearboxFr = (t: string | null | undefined): string | null => {
  const s = (t ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  if (/robot|\brob\b|embray|pilot|multimode|var(iateur|\.)?\s*continu|fonct\.?\s*continu|\bcvt\b/i.test(s)) return 'Automatique';
  if (/manu|\bbvm\d?\b/i.test(s)) return 'Manuelle';
  if (/auto|s[ée]quent|\bdsg\b|\bdct\b|\bedc\b|\beat\d?\b|\bbva\d?\b|s-?tronic|tiptronic|steptronic|powershift/i.test(s)) return 'Automatique';
  return s;
};
/** Jeton de carte qui est un libellé de boîte (vocabulaire de gearboxFr). */
const isGearFr = (x: string) => x.length <= 30 && /^(manuelle|automatique|s[ée]quentielle|auto s[ée]quent|a var continu|automate|rob |robotis|variat|bo[iî]te)/i.test(x);
/** Boîte lue dans une VERSION, en MOTS ENTIERS (18/11 : « Beats », « Creative » contiennent « eat » → manuelles lues
 *  automatiques ; « EDC », « CVT », « Powershift » n'étaient pas lus). */
// 18/11 (soir) : « full hybrid », « E-Tech » (Renault / Dacia : électrique, hybride et rechargeable, toujours à boîte
// automatique), « e-Power » (Nissan) et une puissance suivie de « auto » (« Eco-G 120 auto ») disent aussi la boîte —
// jamais « clim auto » ni « phares auto » (pas de puissance devant).
// 19/11 (SIPA, Sofibrie, Bony : 1 767 voitures sans boîte) : aussi « TCT7 » (Alfa, Fiat, Jeep), « S tronic » (espace),
// « Geartronic » (Volvo), « BVR6 » (robotisée = sans pédale d'embrayage), « AT8 », « e-DCS6 » (Citroën), Honda
// « i-MMD » / « e:HEV », MG « Hybrid+ », « DHT », et l'hybride RECHARGEABLE (aucune n'a de boîte manuelle).
export const gearboxOfVersion = (v: string | null | undefined): string | null =>
  /\b(BVA\d?|BVR\d?|DSG\d?|EAT\d|DCT\d?|TCT\d?|DCS\d?|EDC\d?|DHT|AT\d|e-?CVT|CVT|automatique|automatic|powershift|S[- ]?tronic|steptronic|tiptronic|geartronic|full ?hybrid|e-?tech|e-?power|i-MMD|PHEV|plug-?in|e-?hybrid)\b|\be:HEV\b|\bhybrid\+|\bhybride rechargeable\b|\b\d{2,3}(?:\s?ch)?\s+auto\b/i.test(v ?? '') ? 'Automatique' : /\bBVM\d?\b/i.test(v ?? '') ? 'Manuelle' : null;

/** JSON-LD des pages webspark (18/11) : chaque page de liste porte un ItemList Yoast de « Vehicle », un par carte
 *  (sku = data-id) avec boîte (vehicleTransmission), énergie, km, année, prix et VIN — y compris sur les cartes
 *  compactes (SIPA, Sofibrie, Edenauto, Bony) qui n'affichent pas la boîte. */
export interface WebsparkLd { gearbox: string | null; fuel: string | null; km: number | null; year: number | null; price: number | null; vin: string | null }
export function websparkLdById(html: string): Map<string, WebsparkLd> {
  const out = new Map<string, WebsparkLd>();
  for (const m of html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    let d: unknown;
    try { d = JSON.parse(m[1]); } catch { continue; }
    const nodes = ((d as { '@graph'?: unknown[] })['@graph'] ?? [d]) as Array<Record<string, unknown>>;
    for (const n of nodes) {
      if (n?.['@type'] !== 'ItemList' || !Array.isArray(n.itemListElement)) continue;
      for (const el of n.itemListElement as Array<{ item?: Record<string, unknown> }>) {
        const it = el?.item;
        const id = String(it?.sku ?? it?.productId ?? '');
        if (!it || !/^\d+$/.test(id)) continue;
        const offers = (Array.isArray(it.offers) ? it.offers[0] : it.offers) as { price?: unknown } | undefined;
        const vin = String(it.vehicleIdentificationNumber ?? '').trim().toUpperCase();
        const word = (x: unknown) => { const w = String(x ?? '').trim(); return w && !/^autres?$/i.test(w) ? w : null; }; // « autre » = inconnu
        out.set(id, {
          gearbox: gearboxOf(word(it.vehicleTransmission)),
          fuel: word(it.fuelType),
          km: num((it.mileageFromOdometer as { value?: unknown } | undefined)?.value),
          year: num(String(it.vehicleModelDate ?? '').match(/\b(?:19|20)\d{2}\b/)?.[0]),
          price: priceOrNull(offers?.price),
          vin: /^[A-HJ-NPR-Z0-9]{17}$/.test(vin) ? vin : null,
        });
      }
    }
  }
  return out;
}
/** Total annoncé par une liste webspark : « <strong>3193</strong> résultats trouvés » — le nombre du compteur, quelle que
 *  soit la langue (23/11 : « <strong>174</strong> risultati trovati » chez DeniCar n'était pas lu, total inconnu). */
export const websparkDeclared = (html: string): number | null => num(html.match(/results-counter[^>]*>\s*<strong>\s*([\d\s  .]+)<\/strong>/)?.[1]?.replace(/[\s  .]/g, ''));

/** « vehiculeinfos » d'une carte openflex lu par FORME (18/11, Vikings) : « 2016 / 123844km / Essence »,
 *  « 2026 / Essence » (neuve : pas de km), « / Diesel » (sans année), « 2020 / 102666km / Essence / Electrique »
 *  (hybride : les 145 voitures du filtre « Hybride » du site). Lu par position, la forme neuve donnait km = 0 lu dans
 *  « Essence » et aucune énergie, l'hybride « Essence » ou « Electrique ». */
export function openflexInfos(infos: string): { year: number | null; km: number | null; fuel: string | null } {
  const toks = infos.split('/').map((x) => x.trim()).filter(Boolean);
  const kmTok = toks.find((x) => /^\d[\d\s  .]*\s*km$/i.test(x));
  const rest = toks.filter((x) => !/^(19|20)\d{2}$/.test(x) && x !== kmTok);
  return {
    year: num(toks.find((x) => /^(19|20)\d{2}$/.test(x))),
    km: kmTok ? num(kmTok.replace(/km/i, '').replace(/[\s  .]/g, '')) : null,
    fuel: rest.length > 1 && rest.some((x) => /lectri/i.test(x)) ? `Hybride ${rest.join(' / ')}` : rest.join(' / ') || null,
  };
}

/** Total annoncé par une liste yooflex : « 278 résultats correspondants à la recherche ». */
export const yooflexDeclared = (html: string): number | null => num(html.replace(/<[^>]+>/g, ' ').match(/(\d[\d\s ]*)\s*résultats?\s+correspondant/)?.[1]?.replace(/[\s ]/g, ''));
/** LISTE EN ORDRE ALÉATOIRE (18/11, Hecquet : la page 1 change à chaque appel ; « ?paged=N » ne lit qu'un tirage —
 *  194 voitures sur 286 le 18/11, 72 « disparues » qui n'en sont pas). Une page qui contient TOUTE sa sélection est
 *  exacte quel que soit l'ordre : découpage par les filtres du site « price_min / price_max », puis « kilometer_min /
 *  kilometer_max » quand plus d'une page de voitures ont le même prix, jusqu'à ce que chaque tranche tienne sur une page.
 *  Bornes incluses et jointives (un doublon est dédoublonné par l'identifiant) ; une borne 0 est ignorée par le site. */
async function yooflexSlices(url: string, firstHtml: string, perPage: number, parse: (html: string) => number): Promise<{ requests: number; warnings: string[] }> {
  const warnings: string[] = [];
  const bound = (name: string, attr: 'min' | 'max', dflt: number) => {
    const v = num(firstHtml.match(new RegExp(`name="${name}"[^>]*\\b${attr}="([\\d.]+)"`))?.[1]);
    return v != null && v > 0 ? (attr === 'min' ? Math.floor(v) : Math.ceil(v)) : dflt;
  };
  const K: [number, number] = [bound('kilometer_min', 'min', 1), bound('kilometer_max', 'max', 2_000_000)];
  type Slice = { p: [number, number]; k: [number, number] | null };
  const stack: Slice[] = [{ p: [bound('price_min', 'min', 1), bound('price_max', 'max', 1_000_000)], k: null }];
  const split = ([lo, hi]: [number, number], n: number): Array<[number, number]> => {
    const step = Math.max(1, Math.ceil((hi - lo) / Math.min(8, Math.max(2, Math.ceil(n / perPage) + 1))));
    const parts: Array<[number, number]> = [];
    for (let a = lo; a < hi; a += step) parts.push([a, Math.min(hi, a + step)]);
    return parts.reverse();
  };
  let requests = 0;
  while (stack.length && requests < 600) {
    const s = stack.pop()!;
    await sleep(PAGE_DELAY_MS);
    let u = withParam(withParam(url, 'price_min', String(Math.max(1, s.p[0]))), 'price_max', String(s.p[1]));
    if (s.k) u = withParam(withParam(u, 'kilometer_min', String(Math.max(1, s.k[0]))), 'kilometer_max', String(s.k[1]));
    const r = await getTextPatient(u);
    requests++;
    if (r.status !== 200) { warnings.push(`tranche ${s.p.join('-')} € : HTTP ${r.status}`); continue; }
    const n = yooflexDeclared(r.text);
    if (n === 0) continue;
    if (n == null || n <= perPage) { parse(r.text); continue; }
    if (s.p[1] - s.p[0] > 1) { for (const p of split(s.p, n)) stack.push({ p, k: s.k }); continue; }
    const k = s.k ?? K;
    if (k[1] - k[0] > 1) { for (const kk of split(k, n)) stack.push({ p: s.p, k: kk }); continue; }
    parse(r.text);
    warnings.push(`tranche ${s.p.join('-')} € / ${k.join('-')} km : ${n} voitures, ${perPage} lues`);
  }
  if (stack.length) warnings.push(`plafond de 600 requêtes atteint, ${stack.length} tranche(s) non lue(s)`);
  return { requests, warnings };
}

// ── openflex (Vikings Auto, 04/11) : 1 823 voitures, 37 par page, « entrant=N », total « N résultat(s) ».
async function scrapeOpenflex(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const declared = num(firstHtml.match(/(\d[\d\s ]*)\s*résultat\(s\)/)?.[1]?.replace(/[\s ]/g, ''));
  // Modèle des pages : le premier lien « entrant=2 », sinon le paramètre posé sur l'URL de départ.
  const tpl = firstHtml.match(/href="([^"]*entrant=\d+[^"]*)"/)?.[1]?.replace(/&amp;/g, '&');
  const pageUrl = (p: number) => (tpl ? withParam(new URL(tpl, origin).toString(), 'entrant', String(p)) : withParam(url, 'entrant', String(p)));
  const parse = (html: string): number => {
    let added = 0;
    // Occasions ET véhicules neufs (« /vehicules-neufs/… ») : la vitrine liste les deux, 37 cartes par page.
    for (const m of html.matchAll(/<a[^>]+href="([^"]*-(\d{4,})\.html)"[^>]*>([\s\S]*?)<\/a>/g)) {
      const [, href, id, inner] = m;
      if (!/class="vehiculeinfos"/.test(inner) || seen.has(id)) continue;
      const nom = htmlText(inner.match(/class="nom">([\s\S]*?)<\/span>/)?.[1] ?? '');
      const info = htmlText(inner.match(/class="info">([\s\S]*?)<\/span>/)?.[1] ?? '');
      const infos = htmlText(inner.match(/class="vehiculeinfos">([\s\S]*?)<\/span>/)?.[1] ?? '');
      const prixRaw = htmlText(inner.match(/class="prix">([\s\S]*?)<\/span>/)?.[1] ?? '');
      const inf = openflexInfos(infos); // année, km, énergie lus par forme (18/11)
      const brand = nom.split(/\s+/)[0] || null;
      const model = nom.split(/\s+/).slice(1).join(' ') || null;
      const price = priceOrNull(prixRaw.replace(/[^\d]/g, ''));
      seen.add(id); added++;
      out.push({
        external_id: id, url: href.startsWith('http') ? href : origin + href, title: [nom, info].filter(Boolean).join(' ').trim(), brand, model,
        price, km: inf.km ?? (/\/vehicules-neufs\//.test(href) ? 0 : null), year: inf.year, fuel: inf.fuel,
        gearbox: gearboxOfVersion(info), // sinon fiche détail (DETAIL_READERS.openflex)
        plate: null, vin: null, body: null, image: inner.match(/data-original="([^"]+)"/)?.[1] ?? null, listed_at: null,
        status: price == null ? (/vendu/i.test(inner) ? 'sold' : 'price_on_request') : null, currency: 'EUR',
      });
    }
    return added;
  };
  let pages = 1;
  let added = parse(firstHtml);
  const perPage = added;
  const cap = declared != null && perPage > 0 ? Math.min(MAX_PAGES, Math.ceil(declared / perPage) + 1) : MAX_PAGES;
  for (let p = 2; p <= cap && added > 0; p++) {
    await sleep(PAGE_DELAY_MS);
    const r = await getTextPatient(pageUrl(p));
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    added = parse(r.text); pages = p;
    if (declared != null && out.length >= declared) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'openflex', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── autopolis (autopolis.sk, 04/11) : cartes « car-item », 100 par page avec « pocet-na-stranu=100 », « strana=N ».
async function scrapeAutopolis(url: string, firstHtml: string): Promise<DealerStockResult> {
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const pageUrl = (p: number) => withParam(withParam(url, 'pocet-na-stranu', '100'), 'strana', String(p));
  const parse = (html: string): number => {
    let added = 0;
    const parts = html.split(/<div class="car-item"/).slice(1);
    for (const part of parts) {
      const title = part.match(/<a\s+class="car-item__title"\s+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
      if (!title) continue;
      const href = title[1];
      const id = href.replace(/\/+$/, '').split('/').pop() ?? href;
      if (seen.has(id)) continue;
      const name = htmlText(title[2].match(/<strong>([\s\S]*?)<\/strong>/)?.[1] ?? '');
      const version = htmlText(title[2].match(/<span>([\s\S]*?)<\/span>/)?.[1] ?? '');
      const params = new Map<string, string>();
      for (const m of part.matchAll(/car-item__parameter-title">([\s\S]*?)<\/div>\s*<div class="car-item__parameter-info">([\s\S]*?)<\/div>/g)) params.set(htmlText(m[1]).toLowerCase(), htmlText(m[2]));
      const ttc = priceOrNull((part.match(/Cena s dph\s*<\/p>\s*<p>\s*([\d\s ]+)€/i)?.[1] ?? '').replace(/[\s ]/g, ''));
      const ht = priceOrNull((part.match(/priceWithoutTax"><b>([\d\s ]+)€/i)?.[1] ?? '').replace(/[\s ]/g, ''));
      const kw = num(params.get('objem a výkon motora')?.match(/(\d+)\s*kw/i)?.[1]);
      const gear = params.get('prevodovka') ?? '';
      seen.add(id); added++;
      out.push({
        external_id: id, url: href, title: [name, version].filter(Boolean).join(' ').trim(), brand: name.split(/\s+/)[0] || null, model: name.split(/\s+/).slice(1).join(' ') || null,
        price: ttc ?? ht, km: num(params.get('počet km')?.replace(/km/i, '').replace(/\s/g, '')), year: num(params.get('rok výroby')),
        fuel: params.get('palivo') ?? null, gearbox: /automat/i.test(gear) ? 'Automatique' : /manu/i.test(gear) ? 'Manuelle' : gear || null,
        plate: null, vin: null, body: null, image: part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null, listed_at: null,
        status: ttc == null && ht == null ? 'price_on_request' : null, currency: 'EUR', power_ch: kw != null ? Math.round(kw * 1.35962) : null,
      });
    }
    return added;
  };
  let pages = 1;
  let added = parse(firstHtml);
  if (added > 0 && !/pocet-na-stranu=100/.test(url)) { seen.clear(); out.length = 0; const r = await getTextPatient(pageUrl(1)); added = r.status === 200 ? parse(r.text) : 0; }
  for (let p = 2; p <= MAX_PAGES && added > 0; p++) {
    await sleep(PAGE_DELAY_MS);
    const r = await getTextPatient(pageUrl(p));
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    added = parse(r.text); if (added > 0) pages = p;
  }
  return { provider: 'autopolis', total: out.length, declared: null, vehicles: out, pages, warnings };
}

// ── webspark / dealerk (Cobredia, 04/11) : cartes « vcard » data-id, paires label/info, prix « vcard-price__price », « page=N ».
async function scrapeWebspark(url: string, firstHtml: string): Promise<DealerStockResult> {
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  let onPage = 0; // cartes de la dernière page lue, déjà vues ou non
  const parse = (html: string): number => {
    let added = 0;
    const ld = websparkLdById(html); // boîte, énergie, km, année, prix, VIN de chaque carte (sku = data-id)
    const parts = html.split(/<div class="card [^"]*\bvcard\b[^"]*" data-id="/).slice(1);
    onPage = parts.length;
    for (const part of parts) {
      const id = part.match(/^(\d+)"/)?.[1];
      if (!id || seen.has(id)) continue;
      const link = part.match(/<a href="([^"]+)" class="vcard--link">([\s\S]*?)<\/a>/);
      const makeModel = htmlText(link?.[2] ?? '');
      const version = htmlText(part.match(/vcard-main-info__version-heading">([\s\S]*?)<\/h3>/)?.[1] ?? part.match(/vcard-extended-main-info--title[\s\S]*?<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? '');
      const params = new Map<string, string>();
      for (const m of part.matchAll(/vcard-submain-info__label">([\s\S]*?)<\/span>\s*<span[^>]*vcard-submain-info__info">([\s\S]*?)<\/span>/g)) params.set(htmlText(m[1]).toLowerCase(), htmlText(m[2]));
      // Gabarit « vcard-extended » (Buttiens, 27/11) : « Tienen | Tweedehands | Manueel | 15.613 Km | 01/04/2024 | Benzine ».
      for (const m of part.matchAll(/vcard-extended-main-info--extra--item">([\s\S]*?)<\/span>/g)) {
        const tok = htmlText(m[1]);
        if (/^(\d{2}\/){0,2}\d{4}$/.test(tok)) params.set('mise en circulation', tok);
        else if (/^[\d\s .]+km$/i.test(tok)) params.set('kilométrage', tok.replace(/\./g, ''));
        else if (/automa|manu|cvt|dsg/i.test(tok)) params.set('boîte de vitesses', tok);
        else if (/^(tweedehands|occasion|nieuw|neuf|neuve|demo|démo|dienstwagen)$/i.test(tok)) params.set('état', tok);
        else if (/benzin|essence|diesel|hybri|[eé]lectri|elektri|lpg|gpl|cng|waterstof|hydrog/i.test(tok)) params.set('energie', tok);
      }
      // Variante compacte (04/11) : « 12/2025 - 10 Km - Hybride » ou « 2026 - Essence » dans vcard-consumption__title.
      if (params.size === 0) {
        // Edenauto : titre vide, les mêmes données sont dans trois <… class="vcard-consumption__item"> (ville, 12/2023, 39 223 Km, Hybride).
        const line = htmlText(part.match(/<p class="vcard-consumption__title">([\s\S]*?)<\/p>/)?.[1] ?? ''); // Edenauto : le titre est un <div> qui englobe les items
        const items = [...part.matchAll(/vcard-consumption__item"[\s\S]*?<p>([\s\S]*?)<\/p>/g)].map((m) => htmlText(m[1]));
        // SIPA : troisième variante, trois « vcard-icons-info__item-label » (date, km, énergie).
        for (const m of part.matchAll(/vcard-icons-info__item-label[^>]*>([\s\S]*?)<\/(?:span|div|p)>/g)) items.push(htmlText(m[1]));
        for (const tok of (line ? line.split(/\s+-\s+/) : items).map((x) => x.trim()).filter(Boolean)) {
          if (/^(\d{2}\/)?\d{4}$/.test(tok)) params.set('mise en circulation', tok);
          else if (/^[\d\s ]+km$/i.test(tok)) params.set('kilométrage', tok);
          else params.set('energie', tok);
        }
      }
      const price = priceOrNull((part.match(/vcard-price__price[^"]*">\s*([\d\s ]+)€/)?.[1] ?? part.match(/vcard-price__price[^"]*">\s*€\s*([\d.\s ]+)</)?.[1]?.replace(/\./g, '') ?? '').replace(/[\s ]/g, ''));
      const mec = params.get('mise en circulation') ?? '';
      const year = num(mec.match(/(\d{4})/)?.[1]);
      const gear = params.get('boîte de vitesses') ?? params.get('boite de vitesses') ?? '';
      const sold = /vcard--status-(sold|reserved)/.test(part.slice(0, 400));
      // Cartes compactes (SIPA, Sofibrie, Edenauto, Bony) sans boîte : JSON-LD de la page (18/11). Neuve (badge « Neuf »,
      // adresse « /voitures/neuves-… ») : ni la carte ni le JSON-LD ne donnent de km → 0.
      const d = ld.get(id);
      const isNew = /\bebadge--new\b/.test(part.slice(0, 1500)) || /\/voitures\/neuve/.test(link?.[1] ?? '') || /^(nieuw|neuf|neuve)$/i.test(params.get('état') ?? '');
      const priceAll = price ?? d?.price ?? null;
      seen.add(id); added++;
      out.push({
        external_id: id, url: link?.[1] ?? null, title: [makeModel, version].filter(Boolean).join(' ').trim(), brand: makeModel.split(/\s+/)[0] || null, model: makeModel.split(/\s+/).slice(1).join(' ') || null,
        price: priceAll, km: num(params.get('kilométrage')?.replace(/km/i, '').replace(/\s/g, '')) ?? d?.km ?? (isNew ? 0 : null), year: year ?? d?.year ?? null,
        fuel: params.get('energie') ?? params.get('énergie') ?? d?.fuel ?? null,
        // Boîte : l'étiquette de la carte, sinon la VERSION (18/11 soir : le JSON-LD met « Manuelle » par défaut — Clio
        // « full hybrid E-Tech 160 », Sandero « Eco-G 120 auto », Symbioz E-Tech annoncées manuelles : 14 sur 148 voitures),
        // sinon le JSON-LD.
        gearbox: (/auto/i.test(gear) ? 'Automatique' : /manu/i.test(gear) ? 'Manuelle' : gear || null) ?? gearboxOfVersion(`${makeModel} ${version}`) ?? d?.gearbox ?? null,
        plate: null, vin: d?.vin ?? null, body: null, image: part.match(/<img src="([^"]+)"/)?.[1] ?? null,
        listed_at: mec && /^\d{2}\/\d{4}$/.test(mec) ? null : null,
        status: sold ? 'sold' : priceAll == null ? 'price_on_request' : null, currency: 'EUR',
      });
    }
    return added;
  };
  let pages = 1;
  parse(firstHtml);
  const perPage = onPage;
  // Total annoncé et liens « &amp;page=99 » décodés (18/11 : Sofibrie ne voyait que « &page=2 » → 22 pages, 286 voitures
  // sur 1 316 ; Bony plafonnée à MAX_PAGES = 150 pages, 1 950 voitures sur 3 193).
  const declared = websparkDeclared(firstHtml);
  const lastLinked = Math.max(0, ...[...firstHtml.replace(/&amp;/g, '&').matchAll(/[?&]page=(\d+)/g)].map((m) => Number(m[1])));
  // +3 pages : le stock bouge pendant la lecture (une voiture entrée en tête décale tout d'une carte vers la fin).
  const cap = declared != null && perPage > 0 ? Math.min(400, Math.ceil(declared / perPage) + 3) : Math.min(MAX_PAGES, Math.max(lastLinked, 1) + 20);
  // Une page plus courte que la première est la dernière (au-delà, l'origine répond 429 et non 404). Plus courte en
  // CARTES, pas en voitures nouvelles (19/11 : Bony arrêtée à la page 40, 596 voitures sur 3 385 — la page reprenait des
  // cartes déjà lues, décalées par les entrées du jour). Trois pages de suite sans aucune nouvelle = la liste tourne en rond.
  let idle = 0;
  for (let p = 2; p <= cap && onPage >= perPage && onPage > 0 && idle < 3 && (declared == null || out.length < declared); p++) {
    await sleep(10_000); // rythme toléré par l'origine : une page hors cache toutes les ~10 s
    const r = await getTextPatient(withParam(url, 'page', String(p)));
    if (r.status !== 200) { if (r.status !== 404) warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    const added = parse(r.text);
    if (onPage > 0) pages = p;
    idle = added > 0 ? 0 : idle + 1;
  }
  if (idle >= 3) warnings.push(`pages ${pages - 2} à ${pages} : aucune voiture nouvelle, lecture arrêtée`);
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'webspark', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── catalogpager (Groupe DMD, 04/11) : 1 143 voitures, 12 par page, 96 pages servies en POST « filters[page]=N ».
async function scrapeCatalogPager(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const endpoint = firstHtml.match(/data-ajax-request-search="([^"]+)"/)?.[1] ?? '/ajax/search';
  const declared = num(firstHtml.match(/<strong>\s*([\d\s ]+)\s*véhicules?\s*<\/strong>/i)?.[1]?.replace(/[\s ]/g, ''));
  const lastLinked = Math.max(1, ...[...firstHtml.matchAll(/data-page="(\d+)"/g)].map((m) => Number(m[1])));
  const parse = (html: string): number => {
    let added = 0;
    for (const m of html.matchAll(/<a href="([^"]+)" class="fiche_vehicule[^"]*">([\s\S]*?)<\/a>/g)) {
      const [, href, inner] = m;
      const id = inner.match(/\/media\/upload\/vo\/(\d+)\//)?.[1] ?? href;
      if (seen.has(id)) continue;
      const nom = htmlText(inner.match(/class="nom">([\s\S]*?)<\/span>/)?.[1] ?? '');
      const version = htmlText(inner.match(/class="version">([\s\S]*?)<\/span>/)?.[1] ?? '');
      const prix = htmlText(inner.match(/class="prix">([\s\S]*?)<\/div>\s*<\/div>/)?.[1] ?? '');
      const date = htmlText(inner.match(/icon-ui-calendrier"><span>([\s\S]*?)<\/span>/)?.[1] ?? '');
      const kmS = htmlText(inner.match(/icon-ui-kilometrage"><span>([\s\S]*?)<\/span>/)?.[1] ?? '');
      const fuel = htmlText(inner.match(/icon-ui-energie"><span>([\s\S]*?)<\/span>/)?.[1] ?? '');
      const price = priceOrNull((prix.match(/([\d\s ]+)€/)?.[1] ?? '').replace(/[\s ]/g, ''));
      // « Land-rover Range Rover Sport », « Mg-motor ZS » : le site soude la marque par un tiret ; on la déplie puis
      // splitTitle sépare marque (une ou deux mots) et modèle comme pour les autres vitrines.
      const nomClean = nom.replace(/^([A-Za-z]+)-([A-Za-z]+)\b/, '$1 $2');
      const { brand, model } = splitTitle(nomClean);
      seen.add(id); added++;
      out.push({
        external_id: id, url: href.startsWith('http') ? href : origin + href, title: [nomClean, version].filter(Boolean).join(' ').trim(),
        brand, model: model ? nomClean.split(/\s+/).slice((brand ?? '').split(' ').length).join(' ') || model : null,
        price, km: num(kmS.replace(/km/i, '').replace(/\s/g, '')), year: num(date.match(/(\d{4})/)?.[1]), fuel: fuel || null,
        gearbox: gearboxOfVersion(version), // sinon fiche détail (DETAIL_READERS.catalogpager)
        plate: null, vin: null, body: null, image: inner.match(/<img src="([^"]+)"/)?.[1] ?? null, listed_at: null,
        status: price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(version),
      });
    }
    return added;
  };
  let pages = 1;
  let added = parse(firstHtml);
  const cap = Math.min(MAX_PAGES, lastLinked + 5);
  for (let p = 2; p <= cap && added > 0; p++) {
    await sleep(PAGE_DELAY_MS);
    const r = await getText(origin + endpoint + '?flag=html', {
      method: 'POST',
      headers: { 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/x-www-form-urlencoded', Referer: url },
      body: `filters[page]=${p}`,
    });
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    let html = '';
    try { html = String((JSON.parse(r.text) as { html?: string }).html ?? ''); } catch { warnings.push(`page ${p} : réponse illisible`); break; }
    added = parse(html); if (added > 0) pages = p;
    if (declared != null && out.length >= declared) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'catalogpager', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

/** Texte d'un bloc HTML en jetons : balises → séparateurs, entités décodées, blancs repliés. */
const htmlTokens = (s: string): string[] => htmlText(s.replace(/<[^>]+>/g, ' | ')).split('|').map((x) => x.trim()).filter((x) => /[\p{L}\p{N}€]/u.test(x));
/** Paires « Étiquette | Valeur » lues dans une liste de jetons (Kilometerstand | 27514 km…). */
const pairsOf = (tokens: string[], labels: RegExp): Map<string, string> => {
  const m = new Map<string, string>();
  for (let i = 0; i + 1 < tokens.length; i++) if (labels.test(tokens[i]) && !m.has(tokens[i].toLowerCase())) m.set(tokens[i].toLowerCase().replace(/[:\s]+$/, ''), tokens[i + 1]);
  return m;
};
// « Cambio sequenziale » (italien, 23/11 : Gruppo Di.Ba., 11 cartes sur 20) = boîte robotisée, automatique.
const gearboxOf = (t: string | null | undefined): string | null => (!t ? null : /auto|dsg|dct|eat|bva|cvt|steptronic|s-?tronic|tiptronic|powershift|séquentielle|sequentielle|sequenzial/i.test(t) ? 'Automatique' : /manu|schalt|bvm|handgeschakeld/i.test(t) ? 'Manuelle' : t);
const euro = (t: string | null | undefined): number | null => {
  // « 34.999,00 € », « 11 955€ », « € 64.990,- », « 17.500€ » → entier d'euros.
  const m = (t ?? '').match(/(\d{1,3}(?:[\s .]\d{3})+|\d+)(?:[.,]\d{1,2})?\s*(?:€|&euro;|,-)|(?:€|&euro;)\s*(\d{1,3}(?:[\s .]\d{3})+|\d+)/);
  const raw = m?.[1] ?? m?.[2];
  return raw ? priceOrNull(raw.replace(/[\s .]/g, '')) : null;
};
const kmOf = (t: string | null | undefined): number | null => { const m = (t ?? '').match(/(\d{1,3}(?:[\s .]\d{3})+|\d+)\s*km/i); return m ? num(m[1].replace(/[\s .]/g, '')) : null; };
const yearOf = (t: string | null | undefined): number | null => { const m = (t ?? '').match(/\b((?:19|20)\d{2})\b/); return m ? num(m[1]) : null; };
/** Pagination générique : lit page 1 (déjà chargée) puis `urlOf(p)` tant que des cartes nouvelles arrivent. */
// ── jetlisting (Regge Autogroep, 09/11) : la liste est paginée en AJAX signé (« /page/N/ » rend toujours les 6 mêmes
//    voitures, l'appel JetEngine refuse « Invalid query signature »). Lecture par l'API REST WordPress du site
//    (/wp-json/wp/v2/vehicle : 156 fiches, titre, lien, marque/modèle/énergie/boîte en classes) puis CHAQUE fiche
//    pour km, année, couleur et prix (champs dynamiques JetEngine, mêmes que sur les cartes).
async function scrapeJetListing(url: string, firstHtml: string): Promise<DealerStockResult> {
  const base = url.replace(/\/page\/\d+\/?$/, '').replace(/\/?$/, '/');
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const parse = (html: string): number => {
    let added = 0;
    for (const part of html.split(/<div class="jet-listing-grid__item /).slice(1)) {
      const href = part.match(/data-url="([^"]+)"/)?.[1];
      if (!href) continue;
      const id = href.match(/\/(\d+)-[^/]*\/?$/)?.[1] ?? href;
      if (seen.has(id)) continue;
      const heads = [...part.matchAll(/<(?:h\d|p) class="elementor-heading-title[^"]*">([\s\S]*?)<\/(?:h\d|p)>/g)].map((m) => htmlText(m[1]));
      const fields = [...part.matchAll(/jet-listing-dynamic-field__content"\s*>([\s\S]*?)<\/div>/g)].map((m) => htmlText(m[1]));
      const title = heads[0] ?? '';
      const version = heads[1] ?? '';
      if (!title) continue;
      const kmText = fields.find((f) => /\bkm\b/i.test(f)) ?? null;
      const year = fields.map(yearOf).find((y) => y != null) ?? null;
      const fuel = fields.find((f) => /^(elektrisch|benzine|diesel|hybride|plug-?in|lpg|cng|waterstof|hybrid)/i.test(f)) ?? null;
      const gear = fields.find((f) => /^(automaat|handgeschakeld|automatisch|handmatig)/i.test(f)) ?? null;
      const priceText = fields.find((f) => /^€/.test(f) && !/p\/m|per maand/i.test(f)) ?? null;
      const price = euro(priceText);
      const { brand, model } = splitTitle(title);
      seen.add(id); added++;
      out.push({
        external_id: id, url: href, title: [title, version].filter(Boolean).join(' '), brand, model, price,
        km: kmOf(kmText), year, fuel, gearbox: gearboxOf(gear), plate: null, vin: null, body: null,
        image: part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null, listed_at: null,
        status: /verkocht|gereserveerd/i.test(part) ? 'sold' : price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(version),
      });
    }
    return added;
  };
  parse(firstHtml);
  const warnings: string[] = [];
  let pages = 1;
  let declared: number | null = null;
  // Liste complète par l'API REST du site, puis fiches pour les données chiffrées.
  type WpPost = { id: number; link: string; title?: { rendered?: string }; class_list?: string[] };
  const origin = new URL(base).origin;
  const slugOf = (cls: string[] | undefined, prefix: string) => (cls ?? []).find((c) => c.startsWith(prefix))?.slice(prefix.length).replace(/-/g, ' ') ?? null;
  const cap = (t: string | null) => (t ? t.replace(/\b\p{L}/gu, (c) => c.toUpperCase()) : null);
  try {
    for (let p = 1; p <= 40; p++) {
      const r = await getTextPatient(`${origin}/wp-json/wp/v2/vehicle?per_page=100&page=${p}&_fields=id,link,title,class_list`);
      if (r.status !== 200) { if (p > 1 && r.status === 400) break; warnings.push(`API REST du site : HTTP ${r.status} (page ${p})`); break; }
      if (p === 1) declared = num(r.headers.get('x-wp-total')) ?? null;
      const posts = JSON.parse(r.text) as WpPost[];
      if (!Array.isArray(posts) || posts.length === 0) break;
      pages = p;
      for (const post of posts) {
        const id = post.link.match(/\/(\d+)-[^/]*\/?$/)?.[1] ?? String(post.id);
        if (seen.has(id)) continue;
        seen.add(id);
        const title = htmlText(post.title?.rendered ?? '');
        await sleep(150);
        const d = await getTextPatient(post.link);
        const fields = d.status === 200 ? [...d.text.matchAll(/jet-listing-dynamic-field__content"\s*>([\s\S]*?)<\/div>/g)].map((m) => htmlText(m[1])) : [];
        if (d.status !== 200) warnings.push(`fiche ${id} : HTTP ${d.status}`);
        const kmText = fields.find((f) => /\bkm\b/i.test(f)) ?? null;
        const year = fields.map(yearOf).find((y) => y != null) ?? null;
        const priceText = fields.find((f) => /^€/.test(f) && !/p\/m|per maand/i.test(f)) ?? null;
        const price = euro(priceText);
        const sp = splitTitle(title);
        const brand = cap(slugOf(post.class_list, 'merk-')) ?? sp.brand;
        const model = cap(slugOf(post.class_list, 'model-')) ?? sp.model;
        const fuel = cap(slugOf(post.class_list, 'brandstof-')) ?? fields.find((f) => /^(elektrisch|benzine|diesel|hybride|plug-?in|lpg|cng|waterstof|hybrid)/i.test(f)) ?? null;
        const gear = cap(slugOf(post.class_list, 'transmissie-')) ?? fields.find((f) => /^(automaat|handgeschakeld)/i.test(f)) ?? null;
        out.push({
          external_id: id, url: post.link, title, brand, model, price, km: kmOf(kmText), year, fuel, gearbox: gearboxOf(gear),
          plate: null, vin: null, body: cap(slugOf(post.class_list, 'carrosserie-')), image: d.status === 200 ? d.text.match(/<meta property="og:image" content="([^"]+)"/)?.[1] ?? null : null,
          listed_at: null, status: price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(title),
        });
      }
      if (posts.length < 100) break;
      await sleep(PAGE_DELAY_MS);
    }
  } catch (e) {
    warnings.push(`API REST du site illisible : ${e instanceof Error ? e.message : String(e)}`);
  }
  // Les cartes de la première page ont été lues d'abord (seen) : pour elles, pas de fiche relue → on les garde telles quelles.
  if (warnings.length > 12) { warnings.length = 12; warnings.push('…'); }
  return { provider: 'jetlisting', total: out.length, declared, vehicles: out, pages, warnings };
}

// ── gatsbyvehicles (Autobedrijf Wijnne, 09/11) : plan de site → fiches /page-data/…/page-data.json (105 voitures).
async function scrapeGatsbyVehicles(url: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const prefix = u.pathname.replace(/\/?$/, '/');
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  // Plan de site : sitemap-0.xml directement, sinon l'index.
  const smUrls = [`${u.origin}/sitemap-0.xml`, `${u.origin}/sitemap-index.xml`];
  let locs: string[] = [];
  for (const sm of smUrls) {
    const r = await getTextPatient(sm);
    if (r.status !== 200) continue;
    const found = [...r.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
    const pages = found.filter((l) => l.includes(prefix) && /\/\d+\/?$/.test(l) && !/\/aanvraag\//.test(l));
    if (pages.length) { locs = pages; break; }
    // Index : les sous-plans
    for (const sub of found.filter((l) => /sitemap[^/]*\.xml$/.test(l))) {
      const rs = await getTextPatient(sub);
      if (rs.status !== 200) continue;
      locs.push(...[...rs.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()).filter((l) => l.includes(prefix) && /\/\d+\/?$/.test(l) && !/\/aanvraag\//.test(l)));
    }
    if (locs.length) break;
  }
  if (locs.length === 0) return { provider: 'gatsbyvehicles', total: null, declared: null, vehicles: [], pages: 1, warnings: ['plan de site sans fiche de véhicule (sitemap-0.xml)'] };
  type GV = { make?: string; model?: string; type?: string; name?: string; lowestPrice?: number | null; regularPrice?: number | null; salePrice?: number | null; odometer?: number | null; odometerUnit?: string | null; buildyear?: number | null; fuel?: string | null; transmission?: string | null; powerHp?: number | null; licensePlate?: string | null; vin?: string | null; baseColor?: string | null; color?: string | null; body?: string | null; isNewVehicle?: boolean | null; image?: { url?: string } | null; slug?: string | null };
  const seen = new Set<string>();
  let read = 0;
  for (const loc of [...new Set(locs)]) {
    const path = new URL(loc).pathname.replace(/\/?$/, '/');
    const id = path.match(/\/(\d+)\/$/)?.[1] ?? path;
    if (seen.has(id)) continue;
    seen.add(id);
    await sleep(120);
    const r = await getTextPatient(`${u.origin}/page-data${path}page-data.json`);
    if (r.status !== 200) { warnings.push(`fiche ${id} : HTTP ${r.status}`); continue; }
    let v: GV | undefined;
    try { v = (JSON.parse(r.text) as { result?: { data?: { vehicle?: GV } } }).result?.data?.vehicle; } catch { /* JSON cassé */ }
    if (!v) { warnings.push(`fiche ${id} : pas de véhicule dans page-data`); continue; }
    read++;
    const price = v.lowestPrice ?? v.salePrice ?? v.regularPrice ?? null;
    const title = [v.make, v.model, v.type].filter(Boolean).join(' ') || (v.name ?? '').split(' - ')[0];
    const kmRaw = v.odometer ?? null;
    out.push({
      external_id: id, url: loc, title, brand: v.make ?? null, model: v.model ?? null, price: price != null && price > 0 ? Math.round(price) : null,
      km: kmRaw != null ? Math.round(/mile/i.test(v.odometerUnit ?? '') ? kmRaw * 1.609 : kmRaw) : null, year: v.buildyear ?? null,
      fuel: v.fuel ?? null, gearbox: gearboxOf(v.transmission ?? null), plate: v.licensePlate ?? null, vin: v.vin ?? null, body: v.body ?? null,
      image: v.image?.url ?? null, listed_at: null, status: price == null || price <= 0 ? 'price_on_request' : null, currency: 'EUR', power_ch: v.powerHp ?? null,
    });
  }
  if (warnings.length > 12) { warnings.length = 12; warnings.push('…'); }
  return { provider: 'gatsbyvehicles', total: out.length, declared: locs.length, vehicles: out, pages: Math.max(1, read), warnings };
}

async function paginate(firstHtml: string, parse: (html: string) => number, urlOf: (p: number) => string, opts: { cap?: number; delay?: number; stopWhenShort?: boolean } = {}): Promise<{ pages: number; warnings: string[] }> {
  const warnings: string[] = [];
  let pages = 1;
  let added = parse(firstHtml);
  const perPage = added;
  const cap = opts.cap ?? MAX_PAGES;
  for (let p = 2; p <= cap && added > 0 && !(opts.stopWhenShort && added < perPage); p++) {
    await sleep(opts.delay ?? PAGE_DELAY_MS);
    const r = await getTextPatient(urlOf(p));
    if (r.status !== 200) { if (r.status !== 404) warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    added = parse(r.text); if (added > 0) pages = p;
  }
  return { pages, warnings };
}

// ── flexicar (ES, 04/11) : API publique du site, 12 par page. L'URL de la fiche choisit le périmètre :
//    « /concesionario-<slug>/ » ou « /delegaciones-flexicar/<slug>/ » = une concession, « /coches-<province>/segunda-mano/ »
//    = une province, sinon tout le réseau (23 000 voitures, ~1 900 pages).
async function scrapeFlexicar(url: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const dealer = u.pathname.match(/\/(?:concesionario|delegaciones-flexicar)[-/]([a-z0-9-]+)\//)?.[1] ?? null;
  const province = dealer ? null : u.pathname.match(/\/coches-([a-z0-9-]+)\/segunda-mano\//)?.[1] ?? null;
  const api = u.hostname.endsWith('.pt') ? 'https://services.flexicar.pt/api/v1/vehicles' : 'https://services.flexicar.es/api/v1/vehicles';
  const scope = dealer ? `carDealership=${encodeURIComponent(dealer)}` : province ? `province=${encodeURIComponent(province)}` : '';
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  let declared: number | null = null;
  let pages = 0;
  type Fx = { id: number | string; brand?: string; model?: string; version?: string; fuel?: string; km?: number; price?: number; cashPrice?: number; year?: number; transmission?: string; image?: string; slug?: string; reserved?: boolean; carDealership?: string };
  for (let p = 1; p <= 2000; p++) {
    if (p > 1) await sleep(PAGE_DELAY_MS);
    const r = await getTextPatient(`${api}?${scope ? scope + '&' : ''}page=${p}&limit=100`);
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    let d: { hasNext?: boolean; total?: number; results?: Fx[] };
    try { d = JSON.parse(r.text); } catch { warnings.push(`page ${p} : réponse illisible`); break; }
    declared = declared ?? (typeof d.total === 'number' ? d.total : null);
    pages = p;
    let added = 0;
    for (const v of d.results ?? []) {
      const id = String(v.id);
      if (seen.has(id)) continue;
      seen.add(id); added++;
      const price = v.cashPrice ?? v.price ?? null;
      out.push({
        external_id: id, url: v.slug ? `https://${u.hostname}/coches-ocasion/${v.slug}/` : null, title: [v.brand, v.model, v.version].filter(Boolean).join(' '),
        brand: v.brand ?? null, model: v.model ?? null, price: price != null && price > 0 ? Math.round(price) : null, km: v.km ?? null, year: v.year ?? null, fuel: v.fuel ?? null,
        gearbox: gearboxOf(v.transmission), plate: null, vin: null, body: null, image: v.image ?? null, listed_at: null,
        status: v.reserved ? 'reserved' : price == null || price <= 0 ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(v.version),
      });
    }
    if (!d.hasNext || added === 0) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  if (!scope) warnings.push('périmètre : tout le réseau Flexicar (aucune concession dans l\'URL)');
  return { provider: 'flexicar', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── interstrip (DE, 04/11) : une page, 12 voitures, texte de la carte « BMW | X5 | version | 10 / 2025 | 17.800 km | Automatik | Hybrid | 64.990 € ».
async function scrapeInterstrip(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const grid = firstHtml.slice(firstHtml.indexOf('class="vehicle-grid'));
  for (const m of grid.matchAll(/<a class="group block" href="([^"]+)">([\s\S]*?)<\/article>/g)) {
    const [, href, inner] = m;
    const id = href.match(/-(\d{8,})$/)?.[1] ?? href;
    if (seen.has(id)) continue;
    const t = htmlTokens(inner.replace(/<svg[\s\S]*?<\/svg>/g, ''));
    const brand = htmlText(inner.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? '').replace(/<!--.*?-->/g, '');
    const [bk, ...rest] = brand.split(/\s+/);
    const version = inner.match(/<p[^>]*title="([^"]*)"/)?.[1] ?? null;
    const txt = t.join(' ');
    const date = t.find((x) => /^(?:19|20)\d{2}$/.test(x)) ?? null;
    const price = euro(txt.match(/[\d.]+\s*€/)?.[0]);
    seen.add(id);
    out.push({
      external_id: id, url: origin + href, title: [brand, version].filter(Boolean).join(' '), brand: bk || null, model: rest.join(' ') || null,
      price, km: kmOf(txt), year: yearOf(date), fuel: t.find((x) => /benzin|diesel|hybrid|elektro|lpg|cng/i.test(x)) ?? null,
      gearbox: gearboxOf(t.find((x) => /^(automatik|schaltgetriebe|halbautomatik)$/i.test(x))), plate: null, vin: null, body: null,
      image: decodeURIComponent(inner.match(/url=([^&"]+)/)?.[1] ?? '') || null, listed_at: null, status: price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(version),
    });
  }
  return { provider: 'interstrip', total: out.length, declared: null, vehicles: out, pages: 1, warnings: [] };
}

// ── shopware (Bleker, 04/11) : cartes « product-box box-vehicle », paires Fahrzeugnr./Kraftstoff/Kilometerstand/Getriebe/Leistung/Erstzulassung, pages « ?p=N ».
// Constat 13/11 : 13 % des voitures sans année = les « Lagerwagen » (neuves en stock, non immatriculées) : leur carte
// porte « Erstzulassung - » et leur fiche aussi (aucune année modèle ailleurs). Le filtre « Zustand = Lagerfahrzeug »
// du site en compte 397 sur ~3 410. On garde l'année vide et on écrit l'état du site (« Lagerwagen »,
// « Gebrauchtfahrzeug », « Vorführfahrzeug ») dans `body`, pour que la Carte sache que ce sont des neuves.
// Lecture ligne à ligne (« col-5 » libellé / « col-7 » valeur) : « - » = absent ; la carte est coupée avant la
// pagination (la dernière carte de la page courait jusqu'au bas de page).
export function parseShopwareCards(html: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const raw of html.split(/product-box box-vehicle"/).slice(1)) {
    const part = raw.split(/<nav aria-label="pagination"/)[0];
    const link = part.match(/href="(https?:\/\/[^"]+\/(\d{4,}))"[^>]*\stitle="([^"]*)"/);
    if (!link) continue;
    const [, href, id, title] = link;
    const brand = part.match(/itemprop="brand"\s+content="([^"]*)"/)?.[1] ?? null;
    const row = new Map<string, string>();
    for (const m of part.matchAll(/<div class="col-5[^"]*">\s*([^<]+?)\s*<\/div>\s*<div class="col-7[^"]*">([\s\S]*?)<\/div>/g)) {
      const k = htmlText(m[1]).toLowerCase(); const v = htmlText(m[2]);
      if (!row.has(k)) row.set(k, v === '-' || v === '' ? '' : v);
    }
    const price = euro(part.match(/Barpreis[\s\S]{0,400}?(\d{1,3}(?:\.\d{3})+(?:,\d{2})?\s*€)/)?.[1] ?? null);
    const kw = num(row.get('leistung')?.match(/(\d+)\s*kw/i)?.[1]);
    const model = brand && title.toLowerCase().startsWith(brand.toLowerCase()) ? title.slice(brand.length).trim().split(/\s+/)[0] ?? null : splitTitle(title).model;
    out.push({
      external_id: id, url: href, title: htmlText(title), brand, model, price,
      km: kmOf(row.get('kilometerstand')), year: yearOf(row.get('erstzulassung')),
      fuel: row.get('kraftstoff') || null, gearbox: gearboxOf(row.get('getriebe') || null), plate: null, vin: null,
      body: row.get('zustand') || null,
      image: part.match(/<img[^>]+(?:data-src|src)="([^"]+)"/)?.[1] ?? null, listed_at: null, status: price == null ? 'price_on_request' : null, currency: 'EUR',
      power_ch: kw != null ? Math.round(kw * 1.35962) : powerFromText(row.get('leistung') ?? null),
    });
  }
  return out;
}
/** Dernière page annoncée par la pagination Shopware (« page-last » … value="285"). */
export function shopwareLastPage(html: string): number | null {
  const i = html.indexOf('page-last');
  const m = i >= 0 ? html.slice(i, i + 800).match(/value="(\d+)"/) : null;
  return m ? Number(m[1]) : null;
}

// Lecture complète (18/11, Bleker : relevé tombé à 305 voitures pour 3 438 en ligne). Le tri par défaut « name-asc »
// n'est pas stable : des dizaines de voitures portent le même nom, leur ordre change d'une page à l'autre (mesuré :
// 3 438 cases lues, 3 279 voitures distinctes) ; l'ancienne pagination (12 par page) s'arrêtait à la première page
// sans voiture nouvelle. Désormais : 100 par page (« limit=100 », 35 pages au lieu de 287), tri « price-asc »
// (3 420 distinctes sur 3 438), TOUTES les pages jusqu'à la dernière annoncée (« page-last ») ; s'il manque des
// voitures (cases > distinctes), second passage en « name-asc » et réunion des deux (3 436 / 3 438 le 18/11).
export async function scrapeShopware(url: string, firstHtml: string): Promise<DealerStockResult> {
  const warnings: string[] = [];
  const byId = new Map<string, DealerVehicle>();
  let pages = 0; let slots: number | null = null; let floor = 0; // floor : total minimal déduit de la dernière page annoncée
  const pass = async (order: string): Promise<number> => {
    let last = 400; let read = 0;
    for (let p = 1; p <= last; p++) {
      if (p > 1 || pages > 0) await sleep(PAGE_DELAY_MS);
      let r: { status: number; text: string } = { status: 0, text: '' };
      try { r = await getTextPatient(withParam(withParam(withParam(url, 'order', order), 'limit', '100'), 'p', String(p))); } catch { /* délai dépassé */ }
      if (r.status !== 200) { warnings.push(`${order} page ${p} : HTTP ${r.status || 'délai dépassé'} — passage incomplet`); return -1; }
      pages++;
      if (p === 1) { last = Math.min(shopwareLastPage(r.text) ?? 1, 400); floor = Math.max(floor, (last - 1) * 100 + 1); }
      const cards = parseShopwareCards(r.text);
      read += cards.length;
      for (const v of cards) if (!byId.has(v.external_id)) byId.set(v.external_id, v);
      if (cards.length === 0) break;
    }
    return read; // nombre de cases de la liste = taille du stock en ligne
  };
  const read1 = await pass('price-asc');
  if (read1 > 0) slots = read1;
  // Second passage si des voitures manquent (ordre instable) ou si le premier a été coupé.
  if (slots == null || byId.size < slots) {
    const read2 = await pass('name-asc');
    if (read2 > 0) slots = Math.max(slots ?? 0, read2);
  }
  void firstHtml;
  // Les deux passages coupés : le total minimal annoncé tient lieu de « declared » (relevé partiel → aucun faux disparu).
  if (slots == null && floor > 0) slots = floor;
  if (slots != null && byId.size < slots) warnings.push(`${byId.size} voiture(s) distincte(s) pour ${slots} annoncée(s) : ordre instable du site (deux tris réunis)`);
  return { provider: 'shopware', total: slots ?? byId.size, declared: slots, vehicles: [...byId.values()], pages, warnings };
}

// ── wpcarsync (Voets, 04/11) : cartes « voets_single_vehicle », make/model/model_description, paires Erstzulassung/Leistung/Getriebe/Kilometerstand, pages « /page/N/ ».
// Constat 13/11 : la vitrine annonce 2 245 voitures (2 261 le 18/11) (« vehicle_list_properties … "max_pages":113,"count":"2245" »)
// et le relevé n'en lisait que 20 : « ?wpcs_paged=N » renvoie toujours la page 1. Le paramètre de page du plugin est
// « wpcsp » (champ caché #wpcs_hidden_wpcsp du formulaire ; « ?wpcsp=2 » rend bien les 20 suivantes).
// Énergie : la carte n'a que Erstzulassung / Leistung / Getriebe / Kilometerstand. Le filtre « fuel » du site la
// donne : ses valeurs viennent de l'appel public du formulaire (admin-ajax, action getData, sans clé ni jeton) et
// « ?fuel=DIESEL » ne liste que les diesel, avec leur nombre (« count »). Chaque voiture prend l'énergie du filtre
// sous lequel elle apparaît ; la plus grosse valeur est déduite par élimination, contrôlée par son « count ».

/** Total et nombre de pages que la liste annonce (objet JS vehicle_list_properties de la page). */
export function wpcarsyncDeclared(html: string): { count: number | null; maxPages: number | null } {
  const m = html.match(/vehicle_list_properties\s*=\s*(\{[^;]*?\})\s*;/);
  if (!m) return { count: null, maxPages: null };
  try { const d = JSON.parse(m[1]) as { count?: string | number; max_pages?: string | number }; return { count: num(d.count), maxPages: num(d.max_pages) }; } catch { return { count: null, maxPages: null }; }
}
/** Cartes « voets_single_vehicle » d'une page (fonction pure, extraite de scrapeWpcarsync, + énergie si la carte l'a). */
export function parseWpcarsyncCards(html: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  // Chaque carte s'arrête à son </article> : sans cette coupe, la dernière carte d'une page courait jusqu'au
  // formulaire de filtres et lisait « Kraftstoff » → « Getriebe » (libellé du filtre suivant) — les 5 % d'énergie
  // du relevé du 13/11 étaient ce faux « Getriebe ».
  for (const part of html.split(/voets_single_vehicle"/).slice(1).map((p) => p.split('</article>')[0])) {
    const href = part.match(/<a[^>]+href="([^"]+)"/)?.[1];
    if (!href) continue;
    const id = href.match(/-([0-9a-f]{16,})\/?$/)?.[1] ?? href;
    const make = htmlText(part.match(/class="make">([\s\S]*?)<\/span>/)?.[1] ?? '');
    const model = htmlText(part.match(/class="model">([\s\S]*?)<\/span>/)?.[1] ?? '');
    const desc = htmlText(part.match(/class="model_description">([\s\S]*?)<\/span>/)?.[1] ?? '');
    const t = htmlTokens(part.replace(/<svg[\s\S]*?<\/svg>/g, ''));
    const pr = pairsOf(t, /^(Erstzulassung|Leistung|Getriebe|Kilometerstand|Antrieb|Farbe)$/i);
    const price = euro(part.match(/price_brutto[^>]*>([\s\S]*?)<\/span>/)?.[1]);
    const kw = num(pr.get('leistung')?.match(/(\d+)\s*kw/i)?.[1]);
    out.push({
      external_id: id, url: href, title: [make, model, desc].filter(Boolean).join(' '), brand: make || null, model: model || null, price,
      km: kmOf(pr.get('kilometerstand')), year: yearOf(pr.get('erstzulassung')),
      fuel: htmlText(part.match(/class="fact fuel">([\s\S]*?)<\/div>/)?.[1] ?? '') || null,
      gearbox: gearboxOf(pr.get('getriebe')),
      plate: null, vin: null, body: null, image: part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: kw != null ? Math.round(kw * 1.35962) : null,
    });
  }
  return out;
}
/** Valeurs du filtre « fuel » (réponse de admin-ajax action=getData : [{ id: 'DIESEL', text: 'Diesel' }, …]). */
export function parseWpcarsyncFilterValues(json: string): Array<{ id: string; text: string }> {
  try { return (JSON.parse(json) as Array<{ id?: unknown; text?: unknown }>).filter((x) => typeof x?.id === 'string' && typeof x?.text === 'string').map((x) => ({ id: x.id as string, text: (x.text as string).trim() })); } catch { return []; }
}

export async function scrapeWpcarsync(url: string, firstHtml: string): Promise<DealerStockResult> {
  const warnings: string[] = [];
  const byId = new Map<string, DealerVehicle>();
  const base = url.replace(/\/page\/\d+\/?$/, '/');
  const decl = wpcarsyncDeclared(firstHtml);
  const lastPage = Math.min(decl.maxPages ?? 250, 400);
  // Lecture d'une liste (filtrée ou non) jusqu'à sa dernière page ; rend les identifiants vus et le total annoncé.
  const readList = async (extra: Record<string, string>, onCard: (v: DealerVehicle) => void, firstPage?: string) => {
    const ids = new Set<string>(); let count: number | null = null; let pages = 0; let max = lastPage; let idle = 0;
    for (let p = 1; p <= max; p++) {
      let html = p === 1 ? firstPage : undefined;
      if (html == null) {
        if (p > 1 || firstPage == null) await sleep(PAGE_DELAY_MS);
        let u = base; for (const [k, v] of Object.entries(extra)) u = withParam(u, k, v);
        let r: { status: number; text: string };
        try { r = await getText(p > 1 ? withParam(u, 'wpcsp', String(p)) : u); } catch { r = { status: 0, text: '' }; }
        if (r.status !== 200) { warnings.push(`page ${p}${extra.fuel ? ` (énergie ${extra.fuel})` : ''} : HTTP ${r.status || 'délai dépassé'}`); break; }
        html = r.text;
      }
      pages = p;
      if (p === 1) { const d = wpcarsyncDeclared(html); count = d.count; max = Math.min(d.maxPages ?? max, 400); }
      const cards = parseWpcarsyncCards(html);
      let added = 0;
      for (const v of cards) if (!ids.has(v.external_id)) { ids.add(v.external_id); onCard(v); added++; }
      // Une page sans voiture nouvelle (tri par prix, ex æquo) n'arrête pas la lecture ; deux de suite, si.
      idle = added > 0 ? 0 : idle + 1;
      if (cards.length === 0 || idle >= 2 || (count != null && ids.size >= count)) break;
    }
    return { ids, count, pages, complete: count != null && ids.size >= count };
  };
  const all = await readList({}, (v) => { if (!byId.has(v.external_id)) byId.set(v.external_id, v); }, firstHtml);
  let pages = all.pages;
  if (decl.count != null && byId.size < decl.count) warnings.push(`${byId.size} voiture(s) lue(s) pour ${decl.count} annoncée(s)`);
  // Énergie par le filtre « fuel » du site.
  const missing = [...byId.values()].filter((v) => v.fuel == null);
  if (missing.length > 0) {
    const origin = new URL(url).origin;
    let values: Array<{ id: string; text: string }> = [];
    try {
      const vr = await getText(`${origin}/wp-admin/admin-ajax.php`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' }, body: 'action=getData&field=fuel&load=live&values=&init_ajax_data=1&filterFormData=' });
      if (vr.status === 200) values = parseWpcarsyncFilterValues(vr.text);
    } catch { /* fail-open : énergie laissée aux fiches détail */ }
    if (values.length === 0) warnings.push('valeurs du filtre « Kraftstoff » illisibles : énergie non relevée');
    else {
      // Compte de chaque valeur (page 1 du filtre, qui sert aussi de première page de lecture).
      const firsts: Array<{ id: string; text: string; count: number; html: string }> = [];
      for (const v of values) {
        await sleep(PAGE_DELAY_MS);
        try { const r = await getText(withParam(base, 'fuel', v.id)); if (r.status === 200) firsts.push({ ...v, count: wpcarsyncDeclared(r.text).count ?? 0, html: r.text }); } catch { /* valeur sautée : pas d'élimination */ }
      }
      pages += firsts.length;
      firsts.sort((a, b) => b.count - a.count);
      const [big, ...rest] = firsts;
      const seen = new Set<string>(); let complete = firsts.length === values.length;
      for (const v of rest.filter((x) => x.count > 0)) {
        const r = await readList({ fuel: v.id }, (c) => { seen.add(c.external_id); const known = byId.get(c.external_id); if (known && known.fuel == null) known.fuel = v.text; }, v.html);
        pages += r.pages - 1; if (!r.complete) complete = false;
      }
      const left = [...byId.values()].filter((v) => !seen.has(v.external_id));
      // Élimination contrôlée par le « count » du site (à 0,5 % près : ventes et arrivées pendant le relevé).
      if (big && complete && Math.abs(left.length - big.count) <= Math.max(3, Math.ceil(byId.size * 0.005))) { for (const v of left) if (v.fuel == null) v.fuel = big.text; }
      else if (big) {
        const r = await readList({ fuel: big.id }, (c) => { const known = byId.get(c.external_id); if (known && known.fuel == null) known.fuel = big.text; }, big.html);
        pages += r.pages - 1;
        warnings.push(`énergie « ${big.text} » relue par filtre (élimination impossible : ${left.length} restantes pour ${big.count} annoncées)`);
      }
      const still = [...byId.values()].filter((v) => v.fuel == null).length;
      if (still) warnings.push(`${still} voiture(s) sans énergie (sous aucun filtre « Kraftstoff » du site)`);
    }
  }
  return { provider: 'wpcarsync', total: decl.count ?? byId.size, declared: decl.count, vehicles: [...byId.values()], pages, warnings };
}

/** Fiche détail wpcarsync (repli si le filtre « fuel » devenait illisible) : bloc « dxim_vehicle_specifics_list_single »
 *  de la voiture (les « véhicules similaires » plus bas utilisent la variante _archive et ne sont pas lus). */
export function readWpcarsyncDetail(html: string): { gearbox?: string | null; fuel?: string | null; km?: number | null; year?: number | null; price?: number | null } {
  const i = html.indexOf('dxim_vehicle_specifics_list_single');
  if (i < 0) return {};
  const seg = html.slice(i, i + 12_000);
  const fact = (k: string) => htmlText(seg.match(new RegExp(`class="fact ${k}">([\\s\\S]*?)<\\/div>`))?.[1] ?? '') || null;
  return {
    gearbox: gearboxOf(fact('gearbox')), fuel: fact('fuel'), km: kmOf(fact('mileage')), year: yearOf(fact('first_registration')),
    price: euro(html.match(/price_brutto[^>]*>([\s\S]*?)<\/span>/)?.[1]),
  };
}
/** Entrée DETAIL_READERS : l'énergie seulement, en secours du filtre « fuel » (si ses valeurs devenaient illisibles).
 *  Ni 'year' (481 neuves sans Erstzulassung, fiche comprise) ni 'gearbox' (15 hybrides rechargeables sans boîte,
 *  fiche comprise) : elles seraient relues à chaque relevé pour rien. */
export const WPCARSYNC_DETAIL = { fields: ['fuel'] as Array<'fuel'>, read: readWpcarsyncDetail };

// ── divivoertuig (Van Dijk Automotive, 04/11) : <article class="item">, prix « voertuig-prijs », liste Bouwjaar/Km.stand/Transm/Brandstof, pages « /page/N/ ».
async function scrapeDiviVoertuig(url: string, firstHtml: string): Promise<DealerStockResult> {
  const base = url.replace(/#.*$/, '').replace(/\/page\/\d+\/?$/, '').replace(/\/?$/, '/');
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const parse = (html: string): number => {
    let added = 0;
    for (const part of html.split(/class="item">/).slice(1)) {
      const href = part.match(/<a href="([^"]+\/voertuig\/[^"]+)"/)?.[1];
      if (!href) continue;
      const id = href.match(/\/voertuig\/(\d+)/)?.[1] ?? href;
      if (seen.has(id)) continue;
      const title = htmlText(part.match(/<h1>([\s\S]*?)<\/h1>/)?.[1] ?? '');
      const li = new Map<string, string>();
      for (const m of part.matchAll(/<li>([^:<]+):\s*([^<]*)<\/li>/g)) li.set(m[1].trim().toLowerCase(), htmlText(m[2]));
      const price = euro(part.match(/voertuig-prijs">([\s\S]*?)<\/div>/)?.[1]);
      const { brand, model } = splitTitle(title);
      seen.add(id); added++;
      out.push({
        external_id: id, url: href, title, brand, model, price, km: kmOf((li.get('km.stand') ?? '') + ' km'), year: yearOf(li.get('bouwjaar')),
        fuel: li.get('brandstof') ?? null, gearbox: gearboxOf(li.get('transm')), plate: null, vin: null, body: li.get('carrosserie') ?? null,
        image: part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null, listed_at: null, status: price == null ? 'price_on_request' : null, currency: 'EUR',
      });
    }
    return added;
  };
  const { pages, warnings } = await paginate(firstHtml, parse, (p) => `${base}page/${p}/`);
  return { provider: 'divivoertuig', total: out.length, declared: null, vehicles: out, pages, warnings };
}

// ── carwp (C.A.R, 04/11) : une page par marque (liens « /occasions/occasions-<marque>/ » du menu), cartes data-ref, h2.car-name, h3.car-prix.
async function scrapeCarWp(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const parse = (html: string): number => {
    let added = 0;
    for (const part of html.split(/<article[^>]*data-ref="/).slice(1)) {
      const id = part.match(/^(\d+)"/)?.[1];
      if (!id || seen.has(id)) continue;
      const name = htmlText(part.match(/car-name"[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? '');
      const href = part.match(/car-name"[^>]*>\s*<a href="([^"]+)"/)?.[1] ?? null;
      const price = euro(part.match(/car-prix"[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/)?.[1]);
      const desc = htmlText(part.match(/car-shortdesc"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '');
      const { brand, model } = splitTitle(name);
      seen.add(id); added++;
      out.push({
        external_id: id, url: href, title: name, brand, model, price, km: kmOf(desc), year: yearOf(desc),
        fuel: desc.match(/diesel|essence|hybride|électrique|electrique|gpl/i)?.[0] ?? null, gearbox: gearboxOf(name + ' ' + desc) === 'Automatique' ? 'Automatique' : /BVM/i.test(name + ' ' + desc) ? 'Manuelle' : null,
        plate: null, vin: null, body: null, image: part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null, listed_at: null, status: price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(name),
      });
    }
    return added;
  };
  parse(firstHtml);
  const brandPages = [...new Set([...firstHtml.matchAll(/href="((?:https?:\/\/[^/"]+)?\/occasions\/occasions-[a-z0-9-]+\/)"/g)].map((m) => (m[1].startsWith('http') ? m[1] : origin + m[1])))].filter((u) => u !== url);
  let pages = 1;
  for (const bp of brandPages) {
    await sleep(PAGE_DELAY_MS);
    const r = await getTextPatient(bp);
    if (r.status !== 200) { warnings.push(`${bp.replace(origin, '')} : HTTP ${r.status}`); continue; }
    parse(r.text); pages++;
  }
  return { provider: 'carwp', total: out.length, declared: null, vehicles: out, pages, warnings };
}

// ── regeljelease (Van der Wal Vans, 04/11) : cartes « card-click » (titre | année | carburant | km | boîte | … | prix), pages « ?page=N ».
async function scrapeRegeljelease(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const parse = (html: string): number => {
    let added = 0;
    for (const m of html.matchAll(/<a class="card[^"]*card-click[^"]*"\s+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
      const [, href, inner] = m;
      const id = href.match(/-(\d{6,})(?:\?|$)/)?.[1] ?? href;
      if (seen.has(id)) continue;
      const t = htmlTokens(inner.replace(/<picture>[\s\S]*?<\/picture>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/data-gallery="[^"]*"/g, ''));
      const title = t[0] ?? '';
      const prices = t.filter((x) => /(€|&euro;)\s*[\d.]+,\d{2}$/.test(x) && !/p\/m/i.test(x));
      const price = euro(prices[prices.length - 1]);
      const { brand, model } = splitTitle(title);
      seen.add(id); added++;
      out.push({
        external_id: id, url: href.startsWith('http') ? href : origin + href, title, brand, model, price,
        km: kmOf(t.find((x) => /km$/i.test(x))), year: num(t.find((x) => /^(19|20)\d{2}$/.test(x))), fuel: t.find((x) => /^(diesel|benzine|elektrisch|hybride|lpg|cng|waterstof)/i.test(x)) ?? null,
        gearbox: gearboxOf(t.find((x) => /^(automaat|handgeschakeld)$/i.test(x))), plate: null, vin: null, body: null,
        image: inner.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null, listed_at: null, status: /data-is-sold="true"/.test(inner) ? 'sold' : price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(title),
      });
    }
    return added;
  };
  const last = Math.max(1, ...[...firstHtml.matchAll(/[?&]page=(\d+)/g)].map((m) => Number(m[1])));
  const { pages, warnings } = await paginate(firstHtml, parse, (p) => withParam(url, 'page', String(p)), { cap: Math.min(MAX_PAGES, last + 3) });
  return { provider: 'regeljelease', total: out.length, declared: null, vehicles: out, pages, warnings };
}

// ── vgrf (Škoda Nantes / VGRF, 04/11) : cartes « ListeNewVoiture » data-vehicule-id, 12 par page « ?start=N », total « data-vehicules-listing-total ».
async function scrapeVgrf(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const declared = num(firstHtml.match(/data-vehicules-listing-total="(\d+)"/)?.[1]);
  const parse = (html: string): number => {
    let added = 0;
    // 18/11 (Sonauto, vitrine du groupe VGRF, 5 751 voitures, 0 lue) : la carte peut porter d'autres classes avant
    // « ListeNewVoiture » (class=" vehicule-item ListeNewVoiture …") et son lien est relatif (« /voitures-occasions/… »).
    for (const part of html.split(/class="[^"]*\bListeNewVoiture\b/).slice(1)) {
      const id = part.match(/data-vehicule-id="([^"]+)"/)?.[1];
      if (!id || seen.has(id)) continue;
      const rawHref = part.match(/<a href="([^"#]+)"[^>]*class="uk-icon SavoirListe"/)?.[1]
        ?? part.match(/href="((?:https?:\/\/[^"/]+)?\/[^"]*occasions?\/[^"]+)"/)?.[1] ?? null;
      const href = rawHref ? new URL(rawHref.replace(/&amp;/g, '&'), url).toString() : null;
      const alt = part.match(/alt="Voitures occasions ([^"]+)"/)?.[1] ?? '';
      const t = htmlTokens(part.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, ''));
      const iPrix = t.findIndex((x) => /^Prix TTC/i.test(x));
      const price = euro(iPrix >= 0 ? t[iPrix + 1] : t.find((x) => /\d\s*€$/.test(x)));
      const year = num(t.find((x) => /^(19|20)\d{2}$/.test(x)));
      const km = kmOf(t.find((x) => /km$/i.test(x)));
      // « … | 44700 Orvault | Essence | Rob double embray | 2024 | 125 156 Km » : la boîte est le jeton qui suit l'énergie
      // (18/11 : 82 « Rob double embray » sur 120 n'étaient pas lues).
      const iFuel = t.findIndex((x) => /^(essence|diesel|hybride|électrique|electrique|gpl|ethanol|gnv)/i.test(x));
      const fuel = iFuel >= 0 ? t[iFuel] : null;
      const next = iFuel >= 0 ? t[iFuel + 1] : undefined;
      const gear = next && !/^(19|20)\d{2}$|km$/i.test(next) ? next : t.find(isGearFr) ?? null;
      const { brand, model } = splitTitle(alt);
      const version = brand && model ? alt.replace(new RegExp(`^${brand}\\s+${model}\\s*`, 'i'), '') : alt;
      seen.add(id); added++;
      out.push({
        external_id: id, url: href, title: alt, brand, model, price, km, year, fuel, gearbox: gearboxFr(gear), plate: null, vin: null, body: null,
        image: part.match(/data-src="([^"]+)"/)?.[1] ?? null, listed_at: null, status: price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(version),
      });
    }
    return added;
  };
  // ORDRE DU SITE NON STABLE (18/11, Sonauto : 5 694 / 5 751 par l'ordre par défaut, 16 pages sur 60 avec des doublons) :
  // si le compte n'y est pas, relecture triée par prix puis par km (paramètres order_by / order_direction du site) et
  // RÉUNION des lectures — 5 743 puis 5 751 / 5 751 (même méthode qu'eveho). Coupure réseau (« other side closed » sur
  // une page de 2,5 Mo) : reprise une fois, puis lecture partielle dite — jamais d'échec du relevé.
  const warnings: string[] = [];
  const cardsOf = (html: string) => (html.match(/class="[^"]*\bListeNewVoiture\b/g) ?? []).length;
  const getPage = async (u: string): Promise<{ status: number; text: string } | null> => {
    for (let attempt = 0; attempt < 2; attempt++) {
      await sleep(attempt ? 3000 : 350);
      try { return await getTextPatient(u); } catch (e) { if (attempt) warnings.push(`${u} : ${e instanceof Error ? e.message : String(e)} — relevé partiel`); }
    }
    return null;
  };
  let pages = 0;
  for (const sort of ['', 'order_by=v.f_veh_prix_vente&order_direction=ASC', 'order_by=v.i_veh_kilometre&order_direction=ASC']) {
    if (sort && (declared == null || out.length >= declared)) break;
    const base = sort ? `${url}${url.includes('?') ? '&' : '?'}${sort}` : url;
    let html = firstHtml;
    if (sort) { const r = await getPage(base); if (!r || r.status !== 200) { warnings.push(`tri ${sort} : HTTP ${r?.status ?? 'coupé'}`); continue; } html = r.text; }
    pages++; parse(html);
    const perPage = Math.max(cardsOf(html), 12);
    for (let start = perPage; declared == null ? start < perPage * MAX_PAGES : start < declared; start += perPage) {
      const r = await getPage(withParam(base, 'start', String(start)));
      if (!r) break;
      if (r.status !== 200) { warnings.push(`start=${start} : HTTP ${r.status}`); break; }
      pages++; parse(r.text);
      if (cardsOf(r.text) === 0 || (declared != null && out.length >= declared)) break;
    }
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'vgrf', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── yooflex (Groupe Hecquet, 04/11) : cartes « result-item » (titre | puissance ｜ année | boîte | km | énergie | ville | prix), « N résultats », pages « ?paged=N ».
async function scrapeYooflex(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const declared = num(firstHtml.match(/(\d[\d\s ]*)\s*résultats?/)?.[1]?.replace(/[\s ]/g, ''));
  const parse = (html: string): number => {
    let added = 0;
    for (const part of html.split(/class="result-item"/).slice(1)) {
      const href = part.match(/href="([^"]+\/vehicule\/(\d+))"/);
      if (!href || seen.has(href[2])) continue;
      const t = htmlTokens(part.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<ul class="uk-slider-items[\s\S]*?<\/ul>/g, ''));
      const title = t[0] ?? '';
      const { brand, model } = splitTitle(title);
      const price = euro(t.find((x) => /\d\s*€$/.test(x)));
      // « titre | 95cv ｜ 2023 | Automate à fonct. Continu | 65243 km | Essence | ville | prix » : la boîte suit « …cv ｜ année »
      // (18/11 : « Automate à fonct. Continu », « Boîte hybride multimode » n'étaient pas lues).
      const iPow = t.findIndex((x) => /\bcv\b.*\b(19|20)\d{2}\b/i.test(x));
      const gearTok = iPow >= 0 && t[iPow + 1] && !/km$|€$/i.test(t[iPow + 1]) ? t[iPow + 1] : t.find(isGearFr);
      seen.add(href[2]); added++;
      out.push({
        external_id: href[2], url: href[1], title, brand, model, price, km: kmOf(t.find((x) => /km$/i.test(x))), year: num(t.map((x) => x.match(/\b((?:19|20)\d{2})\b/)?.[1]).find(Boolean)),
        fuel: t.find((x) => /^(essence|diesel|hybride|électrique|electrique|gpl)/i.test(x)) ?? null, gearbox: gearboxFr(gearTok),
        plate: null, vin: null, body: null, image: part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null, listed_at: null, status: price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(title + ' ' + (t[1] ?? '')),
      });
    }
    return added;
  };
  // Ordre ALÉATOIRE à chaque requête (18/11) : lecture par tranches de prix / km tenant chacune sur une page.
  const perPage = parse(firstHtml);
  const { requests, warnings } = await yooflexSlices(url, firstHtml, Math.max(perPage, 1), parse);
  const pages = 1 + requests;
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'yooflex', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

/** Énergie de chaque véhicule d'une page de liste, lue dans son JSON-LD ItemList (13/11, DUTCH Vans : la carte HTML n'a
 *  pas l'énergie, le bloc ld+json de la même page porte « fuelType »: "Diesel" / "Elektrisch" / "Benzine" pour chaque
 *  voiture, avec son url — 362 / 362 sur 16 pages). Clé = url sans « / » final. */
export function ldFuelByUrl(html: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const el of parseItemList(html)?.items ?? []) {
    const item = (el.item ?? {}) as Record<string, unknown>;
    const u = String(el.url ?? item.url ?? '').replace(/\/$/, '');
    if (u && item.fuelType) out.set(u, String(item.fuelType));
  }
  return out;
}
// ── dutchvans (NL, 04/11) : cartes « item-summary » (titre | km | année | boîte | Euro | Kopen | prix | Excl. btw), pages « ?pagina=N ».
async function scrapeDutchvans(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const parse = (html: string): number => {
    let added = 0;
    const fuels = ldFuelByUrl(html);
    for (const part of html.split(/item-summary"/).slice(1)) {
      const href = part.match(/href="(https?:\/\/[^"]+\/bedrijfswagen\/[^"]+)"/)?.[1];
      if (!href) continue;
      const id = part.match(/cdn\.dutchvans\.com\/([A-Z0-9]{10,})\//)?.[1] ?? href;
      if (seen.has(id)) continue;
      const t = htmlTokens(part.replace(/<svg[\s\S]*?<\/svg>/g, ''));
      const start = t.findIndex((x) => /bekeken$/i.test(x));
      const title = t[start + 1] ?? t[0] ?? '';
      const iKopen = t.findIndex((x) => /^kopen$/i.test(x));
      const price = euro(iKopen >= 0 ? t[iKopen + 1] : t.find((x) => /^€/.test(x)));
      const { brand, model } = splitTitle(title);
      seen.add(id); added++;
      out.push({
        external_id: id, url: href, title, brand, model, price, km: kmOf(t.find((x) => /km$/i.test(x))), year: num(t.find((x) => /^(19|20)\d{2}$/.test(x))),
        fuel: fuels.get(href.replace(/\/$/, '')) ?? null, gearbox: gearboxOf(t.find((x) => /^(automaat|handgeschakeld)$/i.test(x))), plate: null, vin: /^[A-Z0-9]{17}$/.test(id) ? id : null, body: null,
        image: part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null, listed_at: null, status: price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(title),
      });
    }
    return added;
  };
  const { pages, warnings } = await paginate(firstHtml, parse, (p) => withParam(url, 'pagina', String(p)));
  return { provider: 'dutchvans', total: out.length, declared: null, vehicles: out, pages, warnings };
}

export type VehicleListRow = {
  id: string | number; urlName?: string | null; brand?: string | null; model?: string | null; version?: string | null; frameType?: string | null;
  archive?: string | null; finalPrice?: number | null; listPrice?: number | null; fuel?: string | null; km?: number | null; gearType?: string | null;
  powerHp?: number | null; image?: string | null; registrationDate?: string | null; registrationYear?: number | null; isBooked?: boolean | null; vehicleStatus?: string | null;
};
/** Une ligne de « /api/filtered-vehicle-list » → véhicule ADA (13/11). Les NEUVES (archive « nuovo ») n'ont ni km ni
 *  immatriculation : le site lui-même les masque (carte : v-if="vehicle.km && vehicle.archive != 'nuovo'") et la fiche
 *  dit « AUTOVETTURA NUOVA, PRONTA CONSEGNA ANCORA DA IMMATRICOLARE ». vehicleStatus ≠ « stock » (« assigned ») est
 *  affiché « Veicolo in arrivo » par le site = attendue. */
export function vehicleListRowToVehicle(v: VehicleListRow, origin: string): DealerVehicle {
  const price = v.finalPrice ?? v.listPrice ?? null;
  const year = v.registrationYear ?? num(v.registrationDate?.match(/(\d{4})/)?.[1]);
  return {
    external_id: String(v.id), url: v.urlName ? origin + v.urlName : null, title: [v.brand, v.model, v.version].filter(Boolean).join(' '),
    brand: v.brand ?? null, model: v.model ?? null, price: price != null && price > 0 ? Math.round(price) : null, km: v.km ?? null, year,
    fuel: v.fuel || null, gearbox: gearboxOf(v.gearType), plate: null, vin: null, body: v.frameType || null, image: v.image ?? null, listed_at: null,
    status: v.isBooked ? 'reserved' : v.vehicleStatus && v.vehicleStatus !== 'stock' ? 'expected' : price == null || price <= 0 ? 'price_on_request' : null,
    currency: 'EUR', power_ch: v.powerHp ?? null,
  };
}
/** Ce que le site ne publie pas, dit avec la raison dans le bilan (et non pris pour une lecture ratée). */
export function vehicleListGaps(rows: VehicleListRow[]): string[] {
  const nuovo = rows.filter((r) => r.archive === 'nuovo').length;
  const km0NoKm = rows.filter((r) => r.archive === 'km0' && r.km == null).length;
  const other = rows.filter((r) => r.archive !== 'nuovo' && r.archive !== 'km0' && (r.km == null || !r.registrationDate)).length;
  return [
    ...(nuovo ? [`${nuovo} voiture(s) neuve(s) (« nuovo », pas encore immatriculées) : le site ne publie ni km ni année pour elles`] : []),
    ...(km0NoKm ? [`${km0NoKm} « km 0 » sans kilométrage publié par le site (année lue)`] : []),
    ...(other ? [`${other} occasion(s) sans km ou sans année sur le site`] : []),
  ];
}
// ── vehiclelistapi (Gruppo Bossoni, 04/11) : « /api/filtered-vehicle-list?<filtres de l'URL>&pag=N&pageSize=500 ».
async function scrapeVehicleListApi(url: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const origin = u.origin;
  const params = new URLSearchParams(u.search);
  params.delete('pag'); params.delete('pageSize');
  if (!params.has('groupTypes') && !params.has('groupType')) params.set('groupTypes', 'auto');
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  type Row = VehicleListRow;
  const rows: Row[] = [];
  let declared: number | null = null;
  let pages = 0;
  for (let p = 1; p <= 100; p++) {
    if (p > 1) await sleep(PAGE_DELAY_MS);
    const r = await getTextPatient(`${origin}/api/filtered-vehicle-list?${params.toString()}&pag=${p}&pageSize=500`, { headers: { Accept: 'application/json' } });
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    let d: { pagesCount?: number; totalItems?: number; vehicleList?: Row[] };
    try { d = JSON.parse(r.text); } catch { warnings.push(`page ${p} : réponse illisible`); break; }
    declared = declared ?? (typeof d.totalItems === 'number' ? d.totalItems : null);
    pages = p;
    let added = 0;
    for (const v of d.vehicleList ?? []) {
      const id = String(v.id);
      if (seen.has(id)) continue;
      seen.add(id); added++;
      rows.push(v);
      out.push(vehicleListRowToVehicle(v, origin));
    }
    if (added === 0 || (d.pagesCount != null && p >= d.pagesCount)) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  warnings.push(...vehicleListGaps(rows));
  return { provider: 'vehiclelistapi', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

/** Km d'une carte rswusato : « 92.535 km », ou « Km Zero » (13/11, Gruppo Ghedini : les voitures km 0 portent le mot à
 *  la place du nombre, 88 cartes sur 230 — km lu 62 %) → 0. */
export const rswKm = (t: string): number | null => (/^km\s*(?:zero|0)$/i.test(t.trim()) ? 0 : kmOf(t));
/** Identifiant rswusato : numéro final de l'adresse (« …-usato-86340/ »), sinon l'adresse (« …-km0-n218189/ »).
 *  Un numéro d'au moins 4 chiffres (22/11, Spazio Group) : WordPress ajoute « -2 », « -3 »… à une adresse déjà prise
 *  (« …-usato-a-torino-2/ ») — 17 voitures partageaient les identifiants « 2 » à « 5 », 13 étaient perdues. */
const rswId = (href: string): string => href.match(/-(\d{4,})\/?$/)?.[1] ?? href;
/** Fiche rswusato (13/11, Gruppo Ghedini) : paires « feature-label / feature-value » (Immatricolazione 01/2024,
 *  Alimentazione, Chilometraggio « 26.027 km » ou « Km Zero », Cambio « Automatico sequenziale a 6 marce ») et prix
 *  « <span class="price">23.000<span class="currency">€ » (le premier de la page : celui de la voiture). */
export function readRswDetail(html: string): DetailFields {
  const pair = (label: string) => htmlText(html.match(new RegExp(`<span class="feature-label">\\s*${label}\\s*<\\/span>\\s*<span class="feature-value"[^>]*>([^<]*)<\\/span>`, 'i'))?.[1] ?? '');
  const kmTxt = pair('Chilometraggio');
  return {
    year: yearOf(pair('Immatricolazione')), fuel: pair('Alimentazione') || null, km: kmTxt ? rswKm(kmTxt) : null,
    gearbox: gearboxOf(pair('Cambio') || null), price: euro(`${html.match(/<span class="price">([\d.]+)<span class="currency">/)?.[1] ?? ''} €`),
  };
}
// ── rswusato (Gruppo Ghedini, 04/11) : 16 cartes par page, « /usato/veicoli/page/N/ ».
async function scrapeRswUsato(url: string, firstHtml: string): Promise<DealerStockResult> {
  // Les paramètres de l'adresse (« ?orderby=km ») suivent le numéro de page : « …/page/2/?orderby=km ».
  const query = (() => { try { return new URL(url).search; } catch { return ''; } })();
  const base = url.replace(/[?#].*$/, '').replace(/\/page\/\d+\/?$/, '').replace(/\/?$/, '/');
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const span = (part: string, cls: string) => htmlText(part.match(new RegExp(`class="[^"]*\\b${cls}\\b[^"]*"[^>]*>([\\s\\S]*?)<\\/span>`))?.[1] ?? '');
  // Les détails (date, km, énergie, boîte) contiennent d'abord un <span class="icon"> : le texte vient après lui.
  // Variante Spazio (22/11) : « <span class="vehicle-detail"><span class="icon"><i class="fa-solid fa-road"></i></span>
  // 61.061 km</span> » — pas de nom de champ, l'icône le dit (fa-road km, fa-calendar année, fa-gas-pump, fa-gears).
  const detail = (part: string, cls: string, icon: string) => htmlText(part.match(new RegExp(`class="[^"]*\\b${cls}\\b[^"]*"[^>]*>\\s*<span class="icon">[\\s\\S]*?<\\/span>([^<]*)<`))?.[1]
    ?? part.match(new RegExp(`class="vehicle-detail"[^>]*>\\s*<span class="icon">\\s*<i class="[^"]*\\b(?:${icon})\\b[^"]*"><\\/i>\\s*<\\/span>([^<]*)<`))?.[1] ?? '');
  // Rend les cartes VUES, pas seulement les nouvelles (22/11, Spazio Group : dans un tri instable, une page ne montre
  // parfois que des voitures déjà lues — la lecture s'arrêtait page 27 sur 48) : seule une page vide ou absente finit.
  const parse = (html: string): number => {
    let cards = 0;
    for (const part of html.split(/<div class="card vehicle[^"]*">/).slice(1)) {
      const href = part.match(/<a href="([^"]+)"/)?.[1];
      if (!href) continue;
      cards++;
      const id = rswId(href);
      if (seen.has(id)) continue;
      const brand = span(part, 'vehicle-brand'), model = span(part, 'vehicle-model'), version = span(part, 'vehicle-version');
      const price = euro(part.match(/class="price">([\s\S]*?)<\/span>\s*<\/span>/)?.[1]?.replace(/<[^>]+>/g, '') ?? part.match(/class="price">([^<]*)/)?.[1] + ' €');
      const date = detail(part, 'vehicle-date', 'fa-calendar[\\w-]*');
      seen.add(id);
      out.push({
        external_id: id, url: href, title: [brand, model, version].filter(Boolean).join(' '), brand: brand || null, model: model || null, price,
        km: rswKm(detail(part, 'vehicle-km', 'fa-road')), year: yearOf(date), fuel: detail(part, 'vehicle-fuel', 'fa-gas-pump') || null,
        gearbox: gearboxOf(detail(part, 'vehicle-gear', 'fa-gears?|fa-cogs?') || null),
        plate: null, vin: null, body: null, image: part.match(/<img src="([^"]+)"/)?.[1] ?? null, listed_at: null,
        status: /label-venduto|Venduto/i.test(part) ? 'sold' : price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(version),
      });
    }
    return cards;
  };
  const last = Math.max(1, ...[...firstHtml.matchAll(/\/page\/(\d+)\//g)].map((m) => Number(m[1])));
  const first = await paginate(firstHtml, parse, (p) => `${base}page/${p}/${query}`, { cap: Math.min(MAX_PAGES, last + 3) });
  let pages = first.pages;
  const warnings = first.warnings;
  // LISTE COMPLÉTÉE PAR L'API WORDPRESS DU SITE (13/11, Gruppo Ghedini : 230 annoncées, 226 lues — les pages sont triées
  // par prix sans départage, les 4 MÊMES voitures n'apparaissent sur aucune page à chaque lecture, 4 autres sur deux ;
  // « orderby » est ignoré). /wp-json/wp/v2/veicoli (publique, sans clé, tri par id stable) donne toutes les fiches ;
  // celles que les pages n'ont pas montrées sont lues une à une sur leur fiche.
  let declared: number | null = null;
  const api = firstHtml.match(/<link rel="https:\/\/api\.w\.org\/" href="([^"]+)"/)?.[1];
  // LISTE D'UN SEUL TYPE (22/11, Spazio Group) : « /tipologia/usato/ » (572) et « /tipologia/km0/ » (211) sont deux
  // vitrines ; l'API rend les 783 fiches des deux types. Elle est restreinte au type de l'adresse (son numéro lu par
  // son nom) — sans quoi chaque km 0 serait « absente » de la liste des occasions et lue sur sa fiche. Type introuvable :
  // pas de vérification par l'API (un avertissement), plutôt qu'une vérification fausse.
  const tipo = (() => { try { return new URL(url).pathname.match(/\/tipologia\/([a-z0-9-]+)\/?$/)?.[1] ?? null; } catch { return null; } })();
  let scope = '';
  if (api && tipo) {
    const r = await getTextPatient(`${api}wp/v2/veicoli_tipologia?slug=${tipo}&_fields=id`, { headers: { accept: 'application/json' } });
    let id: number | null = null;
    try { id = r.status === 200 ? num((JSON.parse(r.text) as Array<{ id?: number }>)[0]?.id) : null; } catch { id = null; }
    if (id == null) warnings.push(`API WordPress : type « ${tipo} » introuvable (HTTP ${r.status}) — liste non vérifiée`);
    else scope = `&veicoli_tipologia=${id}`;
    await sleep(PAGE_DELAY_MS);
  }
  if (api && (!tipo || scope)) {
    let missing: Array<{ link: string; title: string }> = [];
    let listed = 0;
    for (let p = 1; p <= 30; p++) {
      const r = await getTextPatient(`${api}wp/v2/veicoli?per_page=100&page=${p}&orderby=id&order=asc&_fields=link,title${scope}`, { headers: { accept: 'application/json' } });
      if (r.status !== 200) { if (p === 1) warnings.push(`API WordPress des fiches : HTTP ${r.status} — liste non vérifiée`); break; }
      let arr: Array<{ link?: string; title?: { rendered?: string } }>;
      try { arr = JSON.parse(r.text); } catch { warnings.push('API WordPress des fiches : réponse illisible'); break; }
      if (!Array.isArray(arr) || arr.length === 0) break;
      listed += arr.length;
      for (const x of arr) if (x.link && !seen.has(rswId(x.link))) missing.push({ link: x.link, title: htmlText(unesc(x.title?.rendered ?? '')) });
      if (arr.length < 100) break;
      await sleep(PAGE_DELAY_MS);
    }
    if (listed > 0) declared = listed;
    // AUTRES TRIS DU SITE (22/11, Spazio Group : 307 voitures lues sur 572 dans l'ordre par défaut, 482 par date — les ex
    // æquo changent de page —, 572 sur 572 par kilométrage). Quand relire la liste coûte moins que lire les absentes une
    // à une (plus de voitures absentes que de pages, ou plus que les 60 fiches d'un relevé), elle est relue dans les tris
    // que propose sa liste déroulante (« orderby » : km, prix, date), et les lectures sont réunies.
    for (const o of ['km', 'price-up', 'date'].filter((x) => firstHtml.includes(`<option value="${x}"`))) {
      if (missing.length <= Math.min(60, last)) break;
      const q = new URLSearchParams(query.replace(/^\?/, '')); q.set('orderby', o);
      await sleep(PAGE_DELAY_MS);
      const r1 = await getTextPatient(`${base}?${q}`);
      if (r1.status !== 200) { warnings.push(`tri « ${o} » : HTTP ${r1.status}`); continue; }
      const before = out.length;
      const again = await paginate(r1.text, parse, (p) => `${base}page/${p}/?${q}`, { cap: Math.min(MAX_PAGES, last + 3) });
      pages += again.pages;
      warnings.push(...again.warnings.map((w) => `tri « ${o} » : ${w}`), `liste relue dans le tri « ${o} » : ${out.length - before} voiture(s) de plus`);
      missing = missing.filter((m) => !seen.has(rswId(m.link)));
    }
    for (const m of missing.slice(0, 60)) {
      await sleep(DETAIL_DELAY_MS);
      const r = await getTextPatient(m.link);
      if (r.status !== 200) continue;
      const d = readRswDetail(r.text);
      // Titre de l'API : « ALFA ROMEO Tonale 1.6 ti 130cv tct6 Diesel usato » → sans l'état ni l'énergie finale.
      let title = m.title.replace(/\s+(?:usato|km0|nuovo|aziendale)$/i, '');
      if (d.fuel && title.toLowerCase().endsWith(` ${d.fuel.toLowerCase()}`)) title = title.slice(0, -d.fuel.length - 1);
      const { brand, model } = splitTitle(title);
      seen.add(rswId(m.link));
      out.push({
        external_id: rswId(m.link), url: m.link, title, brand, model, price: d.price ?? null, km: d.km ?? null, year: d.year ?? null,
        fuel: d.fuel ?? null, gearbox: d.gearbox ?? null, plate: null, vin: null, body: null, image: null, listed_at: null,
        status: d.price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(title),
      });
    }
    if (missing.length) warnings.push(`${missing.length} voiture(s) absente(s) des pages de liste (tri instable du site) : lue(s) sur leur fiche${missing.length > 60 ? ' (60 au plus par relevé)' : ''}`);
  }
  return { provider: 'rswusato', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── cardveicolo (Centroauto VT, 22/11) : site Next.js, cartes rendues côté serveur. Les classes portent l'empreinte du
//    module CSS (« CardVeicolo-module__ZRArIW__card »), changée à chaque mise en ligne du site : seule la partie stable
//    est lue. « /ricerca-auto » = tout le stock (occasions, km 0, neuves : le type est dans l'adresse de la fiche),
//    « /ricerca-auto/usate » les occasions seules ; « 116 auto trovate », 24 par page, « ?pagina=N ».
/** Une carte cardveicolo : titre, « 2021 · 108.688 km · Gasolio · Manuale » (année, km, énergie, boîte — chacun
 *  reconnu à sa forme, pas à sa place : une neuve n'a ni année ni km), « Sede di Viterbo », prix « 20.900 € ». */
export function parseCardVeicolo(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.split(/<article class="CardVeicolo-module__[\w-]+__card[^"]*">/).slice(1)) {
    const href = part.match(/<a [^>]*href="([^"]+)"/)?.[1];
    if (!href) continue;
    const cls = (name: string, tag: string) => htmlText((part.match(new RegExp(`<${tag} class="[^"]*CardVeicolo-module__[\\w-]+__${name}\\b[^"]*">([\\s\\S]*?)<\\/${tag}>`))?.[1] ?? '').replace(/<!--[\s\S]*?-->/g, ''));
    const title = cls('titolo', 'h3');
    const toks = cls('dati', 'p').split('·').map((x) => x.trim()).filter(Boolean);
    const kmTok = toks.find((x) => /\d\s*km$/i.test(x)) ?? null;
    const yearTok = toks.find((x) => /^(19|20)\d{2}$/.test(x)) ?? null;
    const rest = toks.filter((x) => x !== kmTok && x !== yearTok);
    const gearTok = rest.find((x) => /^(manuale|automatic[oa]|sequenziale|robotizzat[oa]|semiautomatic[oa])\b/i.test(x)) ?? null;
    const fuel = rest.find((x) => x !== gearTok) ?? null;
    const price = euro(htmlText(part.match(/class="[^"]*PrezzoVeicolo-module__[\w-]+__cifra[^"]*">([\s\S]*?)<\/strong>/)?.[1] ?? ''));
    const kind = href.match(/\/ricerca-auto\/(usate|nuove|km0)\//)?.[1] ?? null;
    const badges = part.match(/__badges">([\s\S]*?)<\/div>/)?.[1] ?? '';
    const { brand, model } = splitTitle(title);
    const img = part.match(/<img [^>]*src="\/_next\/image\?url=([^&"]+)/)?.[1];
    out.push({
      external_id: href.match(/-([a-z]?\d+)\/?$/)?.[1] ?? href, url: href.startsWith('http') ? href : origin + href, title, brand, model, price,
      km: kmOf(kmTok), year: num(yearTok), fuel, gearbox: gearboxOf(gearTok), plate: null, vin: null,
      body: kind === 'nuove' ? 'neuve en stock' : kind === 'km0' ? 'km 0' : null,
      image: img ? decodeURIComponent(img) : null, listed_at: null,
      status: /vendut/i.test(badges) ? 'sold' : /prenotat|riservat/i.test(badges) ? 'reserved' : price == null ? 'price_on_request' : null,
      currency: 'EUR', power_ch: powerFromText(title), location: cls('sede', 'p').replace(/^Sede di\s*/i, '') || null,
    });
  }
  return out;
}
async function scrapeCardVeicolo(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const declared = num(htmlText(firstHtml.match(/__conteggio">([\s\S]*?)<\/p>/)?.[1]?.replace(/<!--[\s\S]*?-->/g, '') ?? '').match(/^(\d[\d.]*)\s*auto trovat/i)?.[1]?.replace(/\./g, ''));
  const parse = (html: string): number => {
    let added = 0;
    for (const v of parseCardVeicolo(html, origin)) { if (seen.has(v.external_id)) continue; seen.add(v.external_id); out.push(v); added++; }
    return added;
  };
  const u = new URL(url); u.searchParams.delete('pagina');
  const pageUrl = (p: number) => { const x = new URL(u.toString()); x.searchParams.set('pagina', String(p)); return x.toString(); };
  const last = Math.max(1, ...[...firstHtml.matchAll(/[?&](?:amp;)?pagina=(\d+)/g)].map((m) => Number(m[1])));
  const { pages, warnings } = await paginate(firstHtml, parse, pageUrl, { cap: Math.min(MAX_PAGES, last + 2) });
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'cardveicolo', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── youcan (Gruppo Di.Ba., 23/11) : site de l'agence You-Can.it (pied de page « by You-Can.it »), cartes « annuncio »
//    rendues côté serveur : marque et modèle (h3), version, détails reconnus à leur icône (« 20.255 chilometri »,
//    « Ibrida/Benzina », « Cambio sequenziale », « 03/2025 », « Suv »), prix « 105.990 € » ; une bannière publicitaire
//    « annuncio-banner » s'intercale entre les cartes (écartée) ; « 865 auto trovate - Pagina 1 di 44 », « ?pag=N ».
export function parseYoucan(html: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.split(/<div class="annuncio\b/).slice(1)) {
    const cls = part.match(/^[^"]*"/)?.[0] ?? '';
    if (/annuncio-banner/.test(part.slice(0, 200)) || /banner/.test(cls)) continue;
    const href = (part.match(/location\.href='([^']+)'/)?.[1] ?? part.match(/<a class="details" href="([^"]+)"/)?.[1] ?? '').trim();
    const id = href.match(/\/(\d+)(?:[?#]|$)/)?.[1] ?? part.match(/data-attr="(\d+)"/)?.[1];
    if (!href || !id) continue;
    const head = htmlText(part.match(/<h3>([\s\S]*?)<\/h3>/)?.[1] ?? '');
    const version = htmlText(part.match(/<span class="versione">([\s\S]*?)<\/span>/)?.[1] ?? '');
    const info = (icon: string) => htmlText(part.match(new RegExp(`<i class="[^"]*\\b(?:${icon})\\b[^"]*"><\\/i>([^<]*)<`))?.[1] ?? '');
    const km = num(info('fa-road').match(/(\d[\d.]*)\s*(?:chilometri|km)/i)?.[1]?.replace(/\./g, ''));
    // Le dernier montant du bloc prix (un prix barré de promotion le précéderait).
    const amounts = [...htmlText(part.match(/<span class="prezzofinale[^"]*">([\s\S]*?)<\/span>/)?.[1] ?? '').matchAll(/(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?\s*€/g)];
    const price = amounts.length ? euro(`${amounts[amounts.length - 1][1]} €`) : null;
    const kind = htmlText(part.match(/<span class="cerchio-gruppo[^"]*">([^<]*)</)?.[1] ?? '');
    const { brand, model } = splitTitle(head);
    out.push({
      external_id: id, url: href, title: [head, version].filter(Boolean).join(' '), brand, model, price, km,
      year: yearOf(info('fa-calendar(?:-check|-day|-alt)?')), fuel: info('fa-gas-pump') || null, gearbox: gearboxOf(info('fa-cogs?|fa-gears?') || null),
      plate: null, vin: null, body: [info('fa-car-side'), /km\s*0/i.test(kind) ? 'km 0' : /nuov/i.test(kind) ? 'neuve en stock' : ''].filter(Boolean).join(' · ') || null,
      image: part.match(/<img src="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: /vendut/i.test(kind) ? 'sold' : /prenotat/i.test(kind) ? 'reserved' : price == null ? 'price_on_request' : null,
      currency: 'EUR', power_ch: powerFromText(version),
    });
  }
  return out;
}
async function scrapeYoucan(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const head = htmlText(firstHtml.match(/<span class="descrizione">([\s\S]*?)<\/span>/)?.[1] ?? '');
  const declared = num(head.match(/(\d[\d.]*)\s*auto trovat/i)?.[1]?.replace(/\./g, ''));
  const last = num(head.match(/Pagina\s+\d+\s+di\s+(\d+)/i)?.[1]) ?? 1;
  const parse = (html: string): number => {
    let cards = 0;
    for (const v of parseYoucan(html)) { cards++; if (seen.has(v.external_id)) continue; seen.add(v.external_id); out.push(v); }
    return cards;
  };
  const u = new URL(url); u.searchParams.delete('pag');
  const pageUrl = (p: number) => { const x = new URL(u.toString()); x.searchParams.set('pag', String(p)); return x.toString(); };
  const { pages, warnings } = await paginate(firstHtml, parse, pageUrl, { cap: Math.min(MAX_PAGES, last + 1) });
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'youcan', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── ibilista (Autoingros / Gruppo Intergea, 23/11) : site de l'éditeur IBI (logos « loghiqr.ibi.it »), cartes
//    « thmb_veicolo » : marque, modèle, version, champs NOMMÉS (Chilometri, Immatricolazione, Alimentazione, Cambio),
//    prix « prezzo_esposto », ville dans l'adresse de la fiche (« /auto/usato/asti/…/u2739675/ ») ; 12 par page. Le site
//    ne publie pas de total : la dernière page est dans « MaxPage », l'adresse des pages est celle de ses propres liens
//    (« ?FiltroTipologia=usato&Ordinamento=0&page=N » — le filtre du type doit suivre).
export function parseIbiLista(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.split(/<a class="thmb_veicolo\b/).slice(1)) {
    const href = part.match(/^[^>]*href="([^"]+)"/)?.[1];
    if (!href) continue;
    const field = (label: string) => htmlText(part.match(new RegExp(`<strong>\\s*${label}\\s*<\\/strong>\\s*<span>([^<]*)<\\/span>`, 'i'))?.[1] ?? '');
    const brandRaw = htmlText(part.match(/<strong class="[^"]*\bmarca\b[^"]*">([\s\S]*?)<\/strong>/)?.[1] ?? '');
    const brand = brandRaw ? brandRaw.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase()).replace(/^Bmw$/, 'BMW').replace(/^Mg$/, 'MG').replace(/^Ds$/, 'DS') : null;
    const model = htmlText(part.match(/<span class="modello">([\s\S]*?)<\/span>/)?.[1] ?? '') || null;
    const version = htmlText(part.match(/<span class="allestimento[^"]*">([\s\S]*?)<\/span>/)?.[1] ?? '');
    const amounts = [...htmlText(part.match(/class="[^"]*\bprezzo_esposto\b[^"]*">([\s\S]*?)<\/p>/)?.[1] ?? '').matchAll(/(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?\s*€/g)];
    const price = amounts.length ? euro(`${amounts[amounts.length - 1][1]} €`) : null;
    const kind = href.match(/^\/auto\/([a-z0-9]+)\//)?.[1] ?? '';
    out.push({
      // Numéro de la fiche : « u2739675 » (occasion), « n2668936 » (neuve, société) — lettre comprise, les deux séries se chevauchent.
      external_id: href.match(/\/([a-z]\d+)\/?$/)?.[1] ?? href, url: href.startsWith('http') ? href : origin + href,
      title: [brand, model, version].filter(Boolean).join(' '), brand, model, price, km: kmOf(field('Chilometri')), year: yearOf(field('Immatricolazione')),
      // « Assente » (pas de boîte : électrique, hybride à train épicycloïdal) n'est pas une boîte.
      fuel: field('Alimentazione') || null, gearbox: gearboxOf(field('Cambio').replace(/^(assente|-+|n\.?d\.?)$/i, '') || null), plate: null, vin: null,
      // Type dans l'adresse : « usato », « km0 », « nuovo », « aziendale » (voiture de société / démonstration).
      body: /km0|km-0|kmzero/.test(kind) ? 'km 0' : /nuov/.test(kind) ? 'neuve en stock' : /aziendal/.test(kind) ? 'démonstration' : null,
      image: part.match(/<img class="picture[^"]*" src="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(version),
      location: (href.match(/^\/auto\/[a-z0-9]+\/([a-z0-9-]+)\//)?.[1] ?? '').replace(/-/g, ' ').replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase()) || null,
    });
  }
  return out;
}
async function scrapeIbiLista(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const parse = (html: string): number => {
    let cards = 0;
    for (const v of parseIbiLista(html, origin)) { cards++; if (seen.has(v.external_id)) continue; seen.add(v.external_id); out.push(v); }
    return cards;
  };
  const last = num(firstHtml.match(/id="MaxPage" value="(\d+)"/)?.[1]) ?? 1;
  // Modèle d'adresse : un lien de page du site (« …&amp;page=2 »), le numéro remplacé.
  const tpl = unesc(firstHtml.match(/class="flx_itm\s+ricerca_page_button" href="([^"]*[?&](?:amp;)?page=)\d+"/)?.[1] ?? '');
  const pageUrl = (p: number) => (tpl ? new URL(tpl + p, origin).toString() : (() => { const x = new URL(url); x.searchParams.set('page', String(p)); return x.toString(); })());
  const { pages, warnings } = await paginate(firstHtml, parse, pageUrl, { cap: Math.min(MAX_PAGES, last) });
  if (pages < last) warnings.push(`${pages} page(s) lue(s) sur ${last} annoncée(s)`);
  return { provider: 'ibilista', total: out.length, declared: null, vehicles: out, pages, warnings };
}

/** Fin d'une chaîne JS « "…" » commençant à `i` (indice du guillemet ouvrant) : indice du guillemet fermant. */
const jsStringEnd = (t: string, i: number): number => { let j = i + 1; while (j < t.length && t[j] !== '"') j += t[j] === '\\' ? 2 : 1; return j; };
/** Accolade / crochet fermant qui répond à celui ouvert en `i`, chaînes sautées ; -1 si absent. */
function jsMatch(t: string, i: number): number {
  let depth = 0;
  for (let j = i; j < t.length; j++) {
    const c = t[j];
    if (c === '"') { j = jsStringEnd(t, j); continue; }
    if (c === '{' || c === '[' || c === '(') depth++;
    else if (c === '}' || c === ']' || c === ')') { depth--; if (depth === 0) return j; }
  }
  return -1;
}
/**
 * ÉTAT NUXT 2 LU SANS L'EXÉCUTER (23/11, Intergea Nord-Est). La page porte
 * « window.__NUXT__=(function(a,b,c,…){ …corps… }(1,"Diesel",null,…)) » : les valeurs répétées sont des paramètres de
 * la fonction, données en arguments à la fin. Rend le corps et la valeur de chaque paramètre (les littéraux : chaînes,
 * nombres, vrai / faux / nul ; un objet, un tableau ou « Array(3) » en argument restent inconnus). Aucun code du site
 * n'est exécuté (une page téléchargée n'est qu'une donnée).
 */
export function nuxt2State(html: string): { body: string; vars: Map<string, unknown> } | null {
  const i = html.indexOf('window.__NUXT__=(function(');
  if (i < 0) return null;
  const pOpen = i + 'window.__NUXT__=(function('.length;
  const pClose = html.indexOf(')', pOpen);
  const params = html.slice(pOpen, pClose).split(',').map((x) => x.trim());
  const bOpen = html.indexOf('{', pClose);
  const bClose = jsMatch(html, bOpen);
  if (bOpen < 0 || bClose < 0 || html[bClose + 1] !== '(') return null;
  const aClose = jsMatch(html, bClose + 1);
  if (aClose < 0) return null;
  const args = html.slice(bClose + 2, aClose);
  const vals: unknown[] = [];
  for (let j = 0; j < args.length;) {
    while (j < args.length && /[\s,]/.test(args[j])) j++;
    if (j >= args.length) break;
    const c = args[j];
    if (c === '"') { const e = jsStringEnd(args, j); try { vals.push(JSON.parse(args.slice(j, e + 1))); } catch { vals.push(undefined); } j = e + 1; continue; }
    if (c === '{' || c === '[') { j = jsMatch(args, j) + 1 || args.length; vals.push(undefined); continue; }
    const m = args.slice(j).match(/^(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?|true|false|null|void 0|undefined|[A-Za-z_$][\w$.]*(?:\([^()]*\))?)/);
    if (!m) { vals.push(undefined); j = args.indexOf(',', j) < 0 ? args.length : args.indexOf(',', j) + 1; continue; }
    const tok = m[1];
    vals.push(/^-?\d/.test(tok) ? Number(tok) : tok === 'true' ? true : tok === 'false' ? false : tok === 'null' ? null : undefined);
    j += tok.length;
  }
  const vars = new Map<string, unknown>();
  params.forEach((p, k) => vars.set(p, vals[k]));
  return { body: html.slice(bOpen + 1, bClose), vars };
}
/** Objets de l'état Nuxt 2 qui contiennent la clé `key` (une voiture par « serialNumber ») : le texte de chacun. */
export function nuxt2Objects(body: string, key: string): string[] {
  const out: string[] = [];
  let from = 0;
  for (;;) {
    const k = body.indexOf(`${key}:`, from);
    if (k < 0) break;
    // Accolade ouvrante de l'objet qui contient la clé (en remontant, chaînes et objets voisins sautés).
    let depth = 0, j = k;
    while (--j >= 0) {
      const c = body[j];
      if (c === '"') { let q = j - 1; while (q >= 0 && !(body[q] === '"' && body[q - 1] !== '\\')) q--; j = q; continue; }
      if (c === '}' || c === ']') depth++;
      else if (c === '{' || c === '[') { if (depth === 0) break; depth--; }
    }
    const end = j >= 0 ? jsMatch(body, j) : -1;
    if (j < 0 || end < 0) { from = k + key.length; continue; }
    out.push(body.slice(j, end + 1));
    from = end + 1;
  }
  return out;
}
/** Valeur de la PREMIÈRE clé `key` d'un objet de l'état Nuxt 2 : littéral, ou paramètre résolu. */
export function nuxt2Value(obj: string, key: string, vars: Map<string, unknown>): unknown {
  const m = obj.match(new RegExp(`[{,]${key}:("(?:[^"\\\\]|\\\\.)*"|-?\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?|[A-Za-z_$][\\w$]*)`));
  if (!m) return undefined;
  const v = m[1];
  if (v.startsWith('"')) { try { return JSON.parse(v); } catch { return undefined; } }
  if (/^-?\d/.test(v)) return Number(v);
  if (v === 'true' || v === 'false') return v === 'true';
  if (v === 'null') return null;
  return vars.get(v);
}
// ── nuxtvehicles (Intergea Nord-Est, 23/11) : 1 426 occasions, 15 par page, « ?page=N », « 1426 risultati di ricerca ».
//    Chaque voiture de l'état : serialNumber (numéro de l'adresse « /auto/<slug> »), marque, modèle, version, prix
//    affiché (« displayPrice » ; « marketPrice » = prix barré), km, date d'immatriculation, énergie, boîte, chevaux,
//    VIN, plaque, ville du site, type (usato / km0 / nuovo), date de création de l'annonce.
export function nuxtVehicles(html: string, origin: string): DealerVehicle[] {
  const st = nuxt2State(html);
  if (!st) return [];
  const out: DealerVehicle[] = [];
  const str = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim() : null);
  const nb = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'string' && /^\d+(\.\d+)?$/.test(x) ? Number(x) : null);
  for (const o of nuxt2Objects(st.body, 'serialNumber')) {
    const v = (k: string) => nuxt2Value(o, k, st.vars);
    const id = str(v('serialNumber')), slug = str(v('slug'));
    if (!id || !slug) continue;
    // Version parfois préfixée de la marque et du modèle (« AUDI A6 ALLROAD QUATTRO ») : ils ne sont pas répétés au titre.
    const brand = str(v('brand')), model = str(v('model'));
    const version = (str(v('version')) ?? '').replace(new RegExp(`^${(brand ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+`, 'i'), '') || null;
    const reg = str(v('registrationDate'));
    const kind = (str(v('realType')) ?? str(v('type')) ?? '').toLowerCase();
    const price = priceOrNull(nb(v('displayPrice')) ?? nb(v('price')));
    const created = str(v('createdAt'));
    out.push({
      external_id: id, url: `${origin}/auto/${slug}`, title: [brand, version && model && !version.toLowerCase().startsWith(model.toLowerCase()) ? `${model} ${version}` : version ?? model].filter(Boolean).join(' '),
      brand, model, price, km: nb(v('mileageKm')), year: yearOf(reg) ?? nb(v('computedVehicleYear')), fuel: str(v('fuelType')), gearbox: gearboxOf(str(v('gearType'))),
      plate: str(v('plate')), vin: /^[A-HJ-NPR-Z0-9]{17}$/.test(str(v('vin')) ?? '') ? str(v('vin')) : null, body: /km\s*0|km0/.test(kind) ? 'km 0' : /nuov|new/.test(kind) ? 'neuve en stock' : null,
      image: str(v('imageUrl')), listed_at: created && /^\d{4}-\d{2}-\d{2}/.test(created) ? created : null,
      status: price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: nb(v('hp')), location: str(v('venueTown')),
    });
  }
  return out;
}
async function scrapeNuxtVehicles(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const declared = num(htmlText(firstHtml).match(/(\d[\d.]*)\s*risultati di ricerca/i)?.[1]?.replace(/\./g, ''));
  const parse = (html: string): number => {
    let cards = 0;
    for (const v of nuxtVehicles(html, origin)) { cards++; if (seen.has(v.external_id)) continue; seen.add(v.external_id); out.push(v); }
    return cards;
  };
  const per = Math.max(1, nuxtVehicles(firstHtml, origin).length);
  const last = declared ? Math.ceil(declared / per) : 1;
  const u = new URL(url); u.searchParams.delete('page');
  const pageUrl = (p: number) => { const x = new URL(u.toString()); x.searchParams.set('page', String(p)); return x.toString(); };
  const { pages, warnings } = await paginate(firstHtml, parse, pageUrl, { cap: Math.min(MAX_PAGES, last + 2) });
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'nuxtvehicles', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── autoit (Danemark, 23/11 : clients S.E.J. Biler et Pedersen & Nielsen / autohus.dk) : sites Umbraco de l'éditeur
//    AutoIT (photos « imageapisecure.autoit.dk », formulaire « ait-search »), cartes « vehicle-card » : marque et modèle
//    (h2), version (« Avant 2,0 TFSI … S Tronic 190HK Stc 7g Aut. »), « 126.000 km », année, énergie (« Benzin », « El »,
//    « Plug-in hybrid (Benzin / El) »), prix « Kontant 189.900 kr. » (couronnes : gardé en DKK) ou « Ring for pris »,
//    étiquettes « Solgt », « Demo », « Engros ». « 356 Resultater », 24 par page (« side=N ») ; la taille de page
//    (« antal=N ») portée au total rend tout le stock en une requête (vérifié le 23/11 : 356 voitures d'autohus.dk).
const dkStatus = (t: string): DealerVehicleStatus | null => (/\bsolgt\b/i.test(t) ? 'sold' : /\breserveret\b/i.test(t) ? 'reserved' : /\bp[åa] vej\b|\bkommer snart\b/i.test(t) ? 'expected' : null);
export function parseAutoIt(html: string, origin: string, currency: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const raw of html.split(/<div class="card\b[^"]*\bvehicle-card\b[^"]*"/).slice(1)) {
    const end = raw.indexOf('</a>');
    // Lettres accentuées en entités hexadécimales (« Pasi&#xF3;n », « Model&#xE5;r ») décodées ; jamais < > " & (balisage intact).
    const part = (end > 0 ? raw.slice(0, end) : raw).replace(/&#x([0-9a-f]{2,5});/gi, (e: string, h: string) => (parseInt(h, 16) >= 0xa0 ? String.fromCodePoint(parseInt(h, 16)) : e));
    const href = part.match(/<a href="([^"]+)"/)?.[1];
    if (!href) continue;
    const head = htmlText(part.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? '');
    const version = htmlText(part.match(/<p class="truncate">([\s\S]*?)<\/p>/)?.[1] ?? '');
    const li = (cls: string) => htmlText(part.match(new RegExp(`<li class="icon ${cls}"[^>]*>([\\s\\S]*?)<\\/li>`))?.[1] ?? '');
    const labels = htmlText(part.match(/<div class="label-container">([\s\S]*?)<\/div>\s*<\/div>/)?.[1] ?? '');
    const cash = priceOrNull((part.match(/<dd class="cash">[\s\S]*?<span[^>]*>([\d.]+)<\/span>/)?.[1] ?? '').replace(/\./g, ''));
    // Voiture proposée en leasing : un « Kontant » de quelques milliers de couronnes n'est pas un prix de vente.
    const price = cash != null && /<dt class="leasing">/.test(part) && cash < 20_000 ? null : cash;
    const { brand, model } = splitTitle(head);
    const km = kmOf(li('icon-mileage')), year = yearOf(li('icon-model-year'));
    // Neuve en stock (autohus.dk, 96 voitures sur 356 le 23/11) : « 0 km » (ou « - ») et année « - ».
    const isNew = year == null && !km;
    out.push({
      external_id: href.match(/\/(AD\d+)\/?$/i)?.[1] ?? lastSegment(href), url: href.startsWith('http') ? href : origin + href,
      title: [head, version].filter(Boolean).join(' '), brand, model, price, currency,
      km, year, fuel: li('icon-(?:fuel|ev)') || null,
      // Boîte dans la version : « Aut. » = automatique, « 6g » sans « Aut. » = manuelle, rien (électriques) = inconnue.
      gearbox: /\baut\.?(?=\s|$)/i.test(version) ? 'Automatique' : /\b\d{1,2}g\b/i.test(version) ? 'Manuelle' : gearboxOfVersion(version),
      plate: null, vin: null,
      body: [isNew ? 'neuve en stock' : '', /\bdemo\b/i.test(labels) ? 'démonstration' : '', /\bengros\b/i.test(labels) ? 'engros (vente aux marchands)' : ''].filter(Boolean).join(' · ') || null,
      image: part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: dkStatus(labels) ?? (price == null ? 'price_on_request' : null), power_ch: powerFromText(version),
    });
  }
  return out;
}
async function scrapeAutoIt(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin, host = new URL(url).hostname;
  // Montant et devise séparés par la balise (« <span>189.900</span> kr. ») : currencyOfSite, qui attend « 189.900 kr. »,
  // ne les voit pas ; les couronnes sont danoises sauf site suédois ou norvégien.
  const currency = /<\/span>\s*kr\.?/i.test(firstHtml) ? (host.endsWith('.se') ? 'SEK' : host.endsWith('.no') ? 'NOK' : 'DKK') : currencyOfSite(url, firstHtml);
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const take = (html: string): number => {
    let cards = 0;
    for (const v of parseAutoIt(html, origin, currency)) { cards++; if (seen.has(v.external_id)) continue; seen.add(v.external_id); out.push(v); }
    return cards;
  };
  const declared = num(htmlText(firstHtml.match(/<h2[^>]*data-search-header[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? '').match(/(\d[\d.]*)/)?.[1]?.replace(/\./g, ''));
  const sizeAlias = firstHtml.match(/data-paging-page-size-alias="([a-z]+)"/i)?.[1] ?? 'antal';
  const pageAlias = firstHtml.match(/data-paging-page-number-alias="([a-z]+)"/i)?.[1] ?? 'side';
  const lastPage = num(firstHtml.match(/data-paging-total-pages="(\d+)"/)?.[1]) ?? 1;
  let pages = 1;
  take(firstHtml);
  if (declared != null && out.length < declared) {
    const all = new URL(url); all.searchParams.delete(pageAlias); all.searchParams.set(sizeAlias, String(declared + 24));
    await sleep(SITE_DELAY_MS);
    const r = await getTextPatient(all.toString());
    if (r.status === 200) { take(r.text); pages++; } else warnings.push(`stock en une page (${sizeAlias}=${declared + 24}) : HTTP ${r.status}`);
  }
  if (declared != null && out.length < declared && lastPage > 1) {
    // Repli : page après page (« side=N »), 24 par page.
    const u = new URL(url); u.searchParams.delete(sizeAlias);
    const pageUrl = (p: number) => { const x = new URL(u.toString()); x.searchParams.set(pageAlias, String(p)); return x.toString(); };
    const r = await paginate(firstHtml, take, pageUrl, { cap: Math.min(MAX_PAGES, lastPage + 1) });
    pages += r.pages - 1; warnings.push(...r.warnings);
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'autoit', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── occasionload (client Van Ekris, Toyota / Lexus, 5 sites aux Pays-Bas, 23/11) : site Tailwind + Alpine.js, photos du
//    flux DV (« media-eigenwebsiteincrementeel.export.dv.nl »), cartes « <a id="occasion-<n°>" href="…/toyota-occasions/
//    <n°>" class="card …"> » : titre (h2), version, quatre détails sans nom (année, « 64.178 km », « Handgeschakeld » /
//    « Automaat », « Marge » / « BTW »), site (« Mijdrecht »), plaque, prix « € 15.950 ». « 534 occasions gevonden »,
//    30 par page, bouton « Meer resultaten laden » (« ?page=N », dernière page dans « lastPage: 18 »). Pas d'énergie sur
//    la carte : lue par le filtre « brandstof » du site, une passe par valeur, sous le libellé du site.
export function parseOccasionLoad(html: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const raw of html.split(/<a id="occasion-/).slice(1)) {
    const id = raw.match(/^(\d+)"/)?.[1];
    const href = raw.match(/^\d+"\s+href="([^"]+)"/)?.[1];
    if (!id || !href) continue;
    const end = raw.indexOf('</a>');
    const part = end > 0 ? raw.slice(0, end) : raw;
    const head = htmlText(part.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? '');
    const version = htmlText(part.match(/<\/h2>\s*<p[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '');
    const facts = [...(part.match(/<div class="flex flex-wrap gap-4[^"]*">([\s\S]*?)<\/div>/)?.[1] ?? '').matchAll(/<span class="flex items-center gap-1">([\s\S]*?)<\/span>/g)]
      .map((m) => htmlText(m[1].replace(/<svg[\s\S]*?<\/svg>/g, ' ')));
    const foot = (part.match(/<div class="flex items-center justify-between mt-3">([\s\S]*)$/)?.[1] ?? '').replace(/<svg[\s\S]*?<\/svg>/g, ' ');
    const spans = [...foot.matchAll(/<span class="([^"]*)">([^<]*)<\/span>/g)];
    // Le dernier montant du pied de carte (un ancien prix barré le précéderait).
    const amounts = [...foot.replace(/<(\w+)[^>]*\bline-through\b[^>]*>[^<]*<\/\1>/g, ' ').matchAll(/€\s?(\d{1,3}(?:\.\d{3})+|\d{3,6})(?![\d,])/g)];
    const price = amounts.length ? priceOrNull(amounts[amounts.length - 1][1].replace(/\./g, '')) : null;
    const { brand, model } = splitTitle(head);
    const yearTxt = facts.find((f) => /^(?:19|20)\d{2}$/.test(f));
    out.push({
      external_id: id, url: href, title: [head, version].filter(Boolean).join(' '), brand, model, price, currency: 'EUR',
      km: kmOf(facts.find((f) => /\bkm\b/i.test(f))), year: yearTxt ? Number(yearTxt) : null, fuel: null,
      gearbox: gearboxOf(facts.find((f) => /handgeschakeld|handmatig|automaat|semi-?automaat/i.test(f)) ?? null),
      plate: htmlText(spans.find((s) => /\bbg-yellow-400\b/.test(s[1]))?.[2] ?? '') || null, vin: null, body: null,
      image: part.match(/<img src="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: statusFromText(facts.join(' ')) ?? (price == null ? 'price_on_request' : null), power_ch: powerFromText(version),
      location: htmlText(spans.find((s) => /\btoyota-bold\b/.test(s[1]) && /\btext-base-content\b/.test(s[1]))?.[2] ?? '') || null,
    });
  }
  return out;
}
async function scrapeOccasionLoad(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const byId = new Map<string, DealerVehicle>();
  const declared = num(htmlText(firstHtml).match(/(\d[\d.]*)\s*occasions? gevonden/i)?.[1]?.replace(/\./g, ''));
  const lastOf = (html: string) => num(html.match(/lastPage:\s*(\d+)/)?.[1]) ?? 1;
  const base = new URL(url); base.searchParams.delete('page');
  const pageUrl = (extra: Record<string, string>) => (p: number) => {
    const x = new URL(base.toString());
    for (const [k, v] of Object.entries(extra)) x.searchParams.set(k, v);
    x.searchParams.set('page', String(p));
    return x.toString();
  };
  const parse = (html: string): number => {
    let cards = 0;
    for (const v of parseOccasionLoad(html)) { cards++; if (!byId.has(v.external_id)) { byId.set(v.external_id, v); out.push(v); } }
    return cards;
  };
  const main = await paginate(firstHtml, parse, pageUrl({}), { cap: Math.min(MAX_PAGES, lastOf(firstHtml) + 1) });
  let pages = main.pages;
  const warnings = [...main.warnings];
  const sel = firstHtml.match(/<select[^>]*name="brandstof"[^>]*>([\s\S]*?)<\/select>/)?.[1] ?? '';
  const fuels = [...sel.matchAll(/<option[^>]*value="([^"]+)"[^>]*>([^<]*)</g)].map((m) => ({ code: m[1], label: htmlText(m[2]) })).filter((f) => f.code && f.label);
  if (!fuels.length) warnings.push('filtre d\'énergie « brandstof » introuvable : énergie inconnue');
  for (const f of fuels) {
    await sleep(SITE_DELAY_MS);
    const r = await getTextPatient(pageUrl({ brandstof: f.code })(1));
    if (r.status !== 200) { warnings.push(`passe énergie « ${f.label} » : HTTP ${r.status}`); continue; }
    const mark = (html: string): number => {
      let cards = 0;
      for (const v of parseOccasionLoad(html)) { cards++; const known = byId.get(v.external_id); if (known && !known.fuel) known.fuel = f.label; }
      return cards;
    };
    const pass = await paginate(r.text, mark, pageUrl({ brandstof: f.code }), { cap: Math.min(MAX_PAGES, lastOf(r.text) + 1) });
    pages += pass.pages;
    warnings.push(...pass.warnings.map((w) => `passe énergie « ${f.label} » : ${w}`));
  }
  const noFuel = out.filter((v) => !v.fuel).length;
  if (fuels.length && noFuel) warnings.push(`${noFuel} véhicule(s) sans énergie (vus dans aucune passe du filtre)`);
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'occasionload', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── easysite (client Consilcar, Belas / Sintra, Portugal, 23/11) : sites de l'éditeur portugais EasySite (photos
//    « cdn.easysite.pt/crm_<client> »), cartes « item_listagem » en microdonnées schema.org Car : sku (n° de la fiche),
//    « Peugeot Expert », version, « Novembro 2020 », « 214.079 Km », prix « 17 890 € » ; marque et modèle aussi dans
//    l'adresse (« /carros/Peugeot/Expert/1703900 »). 10 voitures sur la page ; le bouton « voir plus » du site
//    (« …/indexload.asp?…&P_num_pagina=<rang> ») tombe en erreur après 60 voitures (vérifié le 23/11). Lecture : le total
//    du compteur du site (« load_numero_resultados.asp », 519 le 23/11), puis la page de la liste avec les paramètres du
//    bouton et « P_num_pagina » pages de 10 — tout le stock en une page. Sans total lisible, pas de relevé (aucune
//    fausse disparition). Ni énergie ni boîte sur la carte : la fiche les rend (« Combustível », « Transmissão »,
//    DETAIL_READERS).
export function parseEasysite(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  const dec = (s: string | undefined) => { try { return decodeURIComponent(s ?? '').trim(); } catch { return (s ?? '').trim(); } };
  for (const raw of html.split(/class="[^"]*\bitem_listagem\b[^"]*"\s+itemscope/).slice(1)) {
    const part = raw.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ');
    const href = part.match(/<a href="([^"]+)"/)?.[1] ?? '';
    const id = part.match(/itemprop="sku">\s*(\d+)/)?.[1] ?? href.match(/\/(\d{4,})\/?$/)?.[1];
    if (!id || !href) continue;
    const segs = href.replace(/^https?:\/\/[^/]+/, '').split('/').filter(Boolean); // carros, marque, modèle, n°
    const name = htmlText(part.match(/itemprop="brand">([\s\S]*?)<\/div>/)?.[1] ?? '');
    const version = htmlText(part.match(/class="[^"]*\btexto-novidades2\b[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? '');
    const split = splitTitle(name);
    const brand = (segs.length >= 4 ? dec(segs[1]) : '') || split.brand;
    const model = (segs.length >= 4 ? dec(segs[2]) : '') || split.model;
    const price = euro(htmlText(part.match(/itemprop="price">([\s\S]*?)<\/div>/)?.[1] ?? '') || htmlText(part.match(/class="preco-novidades-inner">([\s\S]*?)<\/div>/)?.[1] ?? ''));
    const text = htmlText(part);
    out.push({
      external_id: id, url: href.startsWith('http') ? href : origin + href, title: [name, version].filter(Boolean).join(' '), brand, model, price, currency: 'EUR',
      km: kmOf(htmlText(part.match(/itemprop="mileageFromOdometer">([\s\S]*?)<\/span>/)?.[1] ?? '')),
      year: yearOf(htmlText(part.match(/itemprop="productionDate">([\s\S]*?)<\/span>/)?.[1] ?? '')), fuel: null, gearbox: gearboxOfVersion(version),
      plate: null, vin: null, body: null, image: part.match(/background-image:\s*url\(['"]?([^'")]+)['"]?\)/)?.[1] ?? null, listed_at: null,
      status: /\bvendid[oa]\b/i.test(text) ? 'sold' : /\breservad[oa]\b/i.test(text) ? 'reserved' : price == null ? 'price_on_request' : null,
      power_ch: powerFromText(version),
    });
  }
  return out;
}
/** Fiche EasySite : « Combustível » (itemprop fuelType) et « Transmissão » (Manual / Automática). */
export function readEasysiteDetail(html: string): DetailFields {
  const fuel = htmlText(html.match(/itemprop="fuelType">([\s\S]*?)<\/div>/)?.[1] ?? '') || null;
  const gb = htmlText(html.match(/caractistica_nome[^>]*>\s*Transmiss[ãa]o\s*<\/div>\s*<div[^>]*caractistica_conteudo[^>]*>([\s\S]*?)<\/div>/i)?.[1] ?? '');
  return { fuel, gearbox: gearboxOf(gb || null) };
}
/** Champs d'un formulaire tels que jQuery « .serialize() » les envoie sans choix de l'utilisateur : champs texte et
 *  cachés avec leur valeur, listes simples à leur option choisie (sinon la première) ; cases non cochées et listes
 *  multiples omises. */
export function formDefaults(html: string, formId: string): string {
  const form = html.match(new RegExp(`<form[^>]*id="${formId}"[^>]*>([\\s\\S]*?)<\\/form>`))?.[1] ?? '';
  const out = new URLSearchParams();
  for (const m of form.matchAll(/<(input|select)\b([^>]*)>([\s\S]*?)(?=<(?:input|select)\b|$)/g)) {
    const [, tag, attrs, rest] = m;
    const name = attrs.match(/\bname="([^"]+)"/)?.[1];
    if (!name) continue;
    if (tag === 'input') {
      const type = attrs.match(/\btype="([^"]+)"/)?.[1]?.toLowerCase() ?? 'text';
      if ((type === 'checkbox' || type === 'radio') && !/\bchecked\b/.test(attrs)) continue;
      if (['submit', 'button', 'file', 'image', 'reset'].includes(type)) continue;
      out.append(name, unesc(attrs.match(/\bvalue="([^"]*)"/)?.[1] ?? ''));
    } else {
      const opts = [...(rest.split('</select>')[0] ?? '').matchAll(/<option\b([^>]*)>/g)].map((o) => o[1]);
      const chosen = opts.find((o) => /\bselected\b/.test(o));
      if (/\bmultiple\b/.test(attrs) && !chosen) continue;
      const o = chosen ?? opts[0];
      out.append(name, unesc(o?.match(/\bvalue=["']([^"']*)["']/)?.[1] ?? ''));
    }
  }
  return out.toString();
}
async function scrapeEasysite(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const parse = (html: string): number => {
    let cards = 0;
    for (const v of parseEasysite(html, origin)) { cards++; if (seen.has(v.external_id)) continue; seen.add(v.external_id); out.push(v); }
    return cards;
  };
  // Paramètres de la liste, tels que le script du bouton « voir plus » les construit : '<…/indexload.asp?a=0>' + '<paramètres>'.
  const m = firstHtml.match(/url:\s*'(\/[^']*)indexload\.asp\?[^']*'\s*\+\s*'([^']*)'\s*\+\s*'&P_num_pagina='/);
  if (!m) throw new Error('paramètres de la liste (« indexload.asp ») introuvables : relevé impossible sans fausses disparitions');
  // Total du site : le compteur du moteur de recherche, appelé comme la page le fait (formulaire à ses valeurs par défaut).
  await sleep(SITE_DELAY_MS);
  const count = await getTextPatient(new URL(`${m[1]}load_numero_resultados.asp?${formDefaults(firstHtml, 'pesquisaFormListagem')}`, origin).toString());
  const declared = count.status === 200 ? num(count.text.trim().match(/^\d+$/)?.[0]) : null;
  if (declared == null) throw new Error(`total du site illisible (compteur : HTTP ${count.status}) : relevé impossible sans fausses disparitions`);
  // TOUT LE STOCK EN UNE PAGE : la page de la liste rend « P_num_pagina » pages de 10 (vérifié le 23/11 : 11 → 110
  // voitures, 61 → les 519). Le bouton « voir plus » du site, lui, s'arrête en erreur après 60 voitures.
  const all = new URL(url);
  all.search = `?${m[2].replace(/^&/, '')}&P_num_pagina=${Math.ceil(declared / 10) + 1}`;
  await sleep(SITE_DELAY_MS);
  const r = await getTextPatient(all.toString());
  if (r.status !== 200) throw new Error(`liste complète : HTTP ${r.status}`);
  parse(r.text);
  const warnings: string[] = [];
  if (out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'easysite', total: declared, declared, vehicles: out, pages: 2, warnings };
}

// ── productfilter (Bayern AutoGroup, Danemark, 25/11 : bag.dk, groupe Nic. Christiansen — BMW / MINI, avec Terminalen et
//    PreLovedCars) : la page « /brugte-biler » est rendue avec l'état de sa recherche (facettes « dealername.keyword »,
//    « propellant.keyword »…, « hits » vide) ; les voitures viennent de la route JSON publique que la page appelle :
//    « /api/product/filter?from=0&take=…&culture=da-DK&productType=Cars&dealername.keyword=<concession> » — id, make, model,
//    variant, year, « 22.000 km », propellant, gearType, « cashPrice » « 324.900 kr. » (couronnes) ou « leasingPrice »
//    (mensualité d'une voiture en leasing : pas un prix de vente), vatType (utilitaires hors TVA), isDemo, productUrl,
//    photos Bilinfo. La vitrine d'une fiche est la page filtrée sur SA concession (« ?dealername.keyword=… ») : sans
//    filtre, c'est tout le groupe (682 voitures le 25/11).
export function productFilterVehicle(h: Record<string, unknown>, origin: string, currency: string): DealerVehicle {
  const str = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : v == null ? '' : String(v));
  const cash = priceOrNull(str(h.cashPrice).replace(/\D/g, ''));
  const brand = str(h.make) || null, model = str(h.model) || null, variant = str(h.variant);
  const pics = Array.isArray(h.pictures) ? (h.pictures as unknown[]) : [];
  return {
    external_id: str(h.id), url: str(h.productUrl) ? new URL(str(h.productUrl), origin).toString() : null,
    title: [str(h.title) || [brand, model].filter(Boolean).join(' '), variant].filter(Boolean).join(' '), brand, model,
    price: cash, currency, km: kmOf(str(h.mileage)), year: num(h.year), fuel: str(h.propellant) || null,
    gearbox: gearboxOf(str(h.gearType) || null), // « Automatisk » / « Manuel »
    plate: null, vin: null,
    body: [h.isDemo === true ? 'démonstration' : '', str(h.vehicletype) === 'CV' ? 'utilitaire' : ''].filter(Boolean).join(' · ') || null,
    image: typeof pics[0] === 'string' ? (pics[0] as string) : null, listed_at: null,
    status: cash == null ? 'price_on_request' : null, power_ch: powerFromText(variant),
  };
}
async function scrapeProductFilter(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const lang = firstHtml.match(/<html[^>]*\blang="([a-z]{2})(?:-[A-Za-z]{2})?"/)?.[1] ?? 'da';
  const culture = `${lang}-${({ da: 'DK', sv: 'SE', nb: 'NO', no: 'NO', fi: 'FI', de: 'DE', nl: 'NL' } as Record<string, string>)[lang] ?? lang.toUpperCase()}`;
  const currency = /kr\./.test(firstHtml) || u.hostname.endsWith('.dk') ? (u.hostname.endsWith('.se') ? 'SEK' : u.hostname.endsWith('.no') ? 'NOK' : 'DKK') : currencyOfSite(url, firstHtml);
  const take = 100;
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const warnings: string[] = [];
  let declared: number | null = null;
  let pages = 1;
  let noVat = 0, leasing = 0;
  for (let from = 0; from < 20_000; from += take) {
    const api = new URL('/api/product/filter', u.origin);
    for (const [k, v] of u.searchParams) if (!/^(from|take)$/i.test(k)) api.searchParams.append(k, v);
    api.searchParams.set('from', String(from)); api.searchParams.set('take', String(take));
    if (!api.searchParams.has('culture')) api.searchParams.set('culture', culture);
    if (!api.searchParams.has('productType')) api.searchParams.set('productType', 'Cars');
    await sleep(SITE_DELAY_MS);
    const r = await getTextPatient(api.toString(), { headers: { Accept: 'application/json' } });
    pages++;
    if (r.status !== 200) throw new Error(`route des voitures (${api.pathname}) : HTTP ${r.status}`);
    let d: { total?: number; hits?: Array<Record<string, unknown>> };
    try { d = JSON.parse(r.text); } catch { throw new Error('route des voitures : réponse non JSON'); }
    if (declared == null) declared = typeof d.total === 'number' ? d.total : null;
    const hits = Array.isArray(d.hits) ? d.hits : [];
    for (const h of hits) {
      const v = productFilterVehicle(h, u.origin, currency);
      if (!v.external_id || seen.has(v.external_id)) continue;
      seen.add(v.external_id); out.push(v);
      if (h.vatType === 'WithoutVat') noVat++;
      if (h.priceType === 'Leasing') leasing++;
    }
    if (hits.length < take || (declared != null && out.length >= declared)) break;
  }
  if (noVat) warnings.push(`${noVat} véhicule(s) à prix hors TVA (utilitaires surtout)`);
  if (leasing) warnings.push(`${leasing} voiture(s) proposée(s) en leasing seulement : pas de prix de vente`);
  if (!u.searchParams.toString()) warnings.push('vitrine sans filtre de concession : tout le groupe est lu');
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'productfilter', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── carsgrid (Caripo Biler, Horsens, Danemark, 25/11 : partenaire BMW) : tout le stock sur une page « /p/brugte-biler »,
//    cartes « <a href="/c/brugte-biler/<titre>-<n°>" class="… car car--used card"> » : titre à la danoise (« BMW i4
//    eDrive40 Gran Coupé EL M-Sport 340HK 5d Aut. »), prix « kr. 439.900 » (couronnes). Ni km ni année sur la carte : la
//    fiche (« used-car-facts » : Modelår, Kilometer, Brændstof) les rend (DETAIL_READERS). Énergie et boîte lues d'abord
//    dans le titre (« EL », « Plugin-hybrid » ; « Aut. » = automatique, « 6g » sans « Aut. » = manuelle).
export function parseCarsGrid(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const m of html.matchAll(/<a href="([^"]+)" class="[^"]*\bcar car--used card\b[^"]*">([\s\S]*?)<\/a>/g)) {
    const href = m[1], part = m[2];
    const id = href.match(/-(\d{4,})\/?$/)?.[1];
    if (!id) continue;
    const title = htmlText(part.match(/<h3>([\s\S]*?)<\/h3>/)?.[1] ?? '');
    const price = priceOrNull((part.match(/class="price">\s*kr\.?\s*([\d.]+)/i)?.[1] ?? '').replace(/\./g, ''));
    const { brand, model } = splitTitle(title);
    const tags = htmlText([...part.matchAll(/<span class="tag[^"]*">([^<]*)<\/span>/g)].map((t) => t[1]).join(' '));
    out.push({
      external_id: id, url: new URL(href, origin).toString(), title, brand, model, price, currency: 'DKK', km: null, year: null,
      fuel: /\bEL\b/.test(title) ? 'El' : /plug-?in[- ]?hybrid/i.test(title) ? 'Plug-in hybrid' : /\bhybrid\b/i.test(title) ? 'Hybrid' : null, // sinon la fiche
      gearbox: /\baut\.?(?=\s|$)/i.test(title) ? 'Automatique' : /\b\d{1,2}g\b/i.test(title) ? 'Manuelle' : gearboxOfVersion(title),
      plate: null, vin: null, body: null, image: part.match(/<img src="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: dkStatus(tags) ?? (price == null ? 'price_on_request' : null), power_ch: powerFromText(title),
    });
  }
  return out;
}
/** Fiche carsgrid (Caripo) : « used-car-facts » — Modelår, Kilometer, Brændstof (et Gear quand il y est). */
export function readUsedCarFactsDetail(html: string): DetailFields {
  const fact = (label: string) => htmlText(html.match(new RegExp(`used-car-facts__caption">\\s*${label}\\s*<\\/div>([^<]*)<`, 'i'))?.[1] ?? '');
  const km = fact('Kilometer');
  return {
    km: /\d/.test(km) ? num(km.replace(/\D/g, '')) : null, year: yearOf(fact('Modelår') || fact('Årgang')),
    fuel: fact('Brændstof') || null, gearbox: gearboxOf(fact('Gear') || fact('Gearkasse') || null),
  };
}
// ── nextcars (Jan Nygaard AS, BMW / MINI, Danemark, 25/11) : Next.js à composants serveur — le stock est dans la charge
//    « self.__next_f.push([1, "…"]) » de la page « /brugte-biler », props du composant « UsedCarOverview » : « "cars":[{
//    "card":{ id, href, title, subtitle "El · 2025 · 39.000 km.", price, location:{ name }, images, badge }, CashPrice,
//    Mileage, Year, make, modelSeries, powertrain, CreatedDate "06-10-2026 10:59:17" }] » — tout le stock du groupe
//    (4 sites) en une page, avec le site de chaque voiture et sa date de mise en ligne. Lu sans rien exécuter.
export function nextCarsList(html: string): Array<Record<string, unknown>> {
  const txt = [...html.matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g)].map((m) => { try { return JSON.parse(`"${m[1]}"`) as string; } catch { return ''; } }).join('');
  const i = txt.indexOf('"cars":[{"card":');
  if (i < 0) return [];
  const start = txt.indexOf('[', i);
  const end = jsMatch(txt, start);
  if (end < 0) return [];
  try { return JSON.parse(txt.slice(start, end + 1)) as Array<Record<string, unknown>>; } catch { return []; }
}
export function nextCarVehicle(c: Record<string, unknown>, origin: string, currency: string): DealerVehicle {
  const card = (c.card ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' && v !== '$undefined' ? v.replace(/\s+/g, ' ').trim() : '');
  const title = str(card.title);
  const { brand: tBrand, model } = splitTitle(title);
  const sub = str(card.subtitle).split('·').map((x) => x.trim());
  const price = priceOrNull(str(c.CashPrice)) ?? priceOrNull(str(card.price).replace(/\D/g, ''));
  const created = str(c.CreatedDate).match(/^(\d{2})-(\d{2})-(\d{4})[ T](\d{2}):(\d{2})/);
  const loc = (card.location ?? {}) as Record<string, unknown>;
  const imgs = Array.isArray(card.images) ? (card.images as unknown[]) : [];
  return {
    external_id: str(card.id), url: str(card.href) ? new URL(str(card.href), origin).toString() : null, title,
    brand: str(c.make) || tBrand, model, price, currency, km: num(str(c.Mileage)) ?? kmOf(sub[2]), year: num(str(c.Year)) ?? yearOf(sub[1]),
    fuel: sub[0] || str(c.powertrain) || null,
    // « aut. » dans le titre ; une hybride rechargeable (« Plug-in hybrid » du sous-titre) n'existe qu'en automatique.
    gearbox: /\baut\.?(?=\s|$)/i.test(title) ? 'Automatique' : gearboxOfVersion(`${title} ${sub[0] ?? ''}`),
    plate: null, vin: null, body: str(card.badge) || null, image: typeof imgs[0] === 'string' ? (imgs[0] as string) : null,
    listed_at: created ? `${created[3]}-${created[2]}-${created[1]}T${created[4]}:${created[5]}:00` : null,
    status: price == null ? 'price_on_request' : null, power_ch: powerFromText(title), location: str(loc.name) || null,
  };
}
async function scrapeNextCars(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const currency = u.hostname.endsWith('.dk') ? 'DKK' : currencyOfSite(url, firstHtml);
  const seen = new Set<string>();
  const vehicles = nextCarsList(firstHtml).map((c) => nextCarVehicle(c, u.origin, currency)).filter((v) => v.external_id && (seen.has(v.external_id) ? false : (seen.add(v.external_id), true)));
  const declared = num(htmlText(firstHtml).match(/(\d+)\s*biler fundet/i)?.[1]);
  const warnings = declared != null && vehicles.length < declared ? [`${vehicles.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`] : [];
  if (!vehicles.length) warnings.push('liste « cars » du composant « UsedCarOverview » introuvable');
  return { provider: 'nextcars', total: declared ?? vehicles.length, declared, vehicles, pages: 1, warnings };
}
async function scrapeCarsGrid(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const seen = new Set<string>();
  const vehicles = parseCarsGrid(firstHtml, origin).filter((v) => (seen.has(v.external_id) ? false : (seen.add(v.external_id), true)));
  return { provider: 'carsgrid', total: vehicles.length, declared: null, vehicles, pages: 1, warnings: vehicles.length ? [] : ['aucune carte « car--used » sur la page'] };
}
// ── sucars (Kallenhard, Gorinchem, BMW / MINI, Pays-Bas, 25/11) : WordPress, extension « su-cars » — la page « /voorraad/ »
//    charge un fichier public « /app/uploads/app-vehicles-nl.json?v=<n> » (adresse dans data-json-url) : « items » = tout le
//    stock. Chaque voiture : title (« BMW X3 »), short_description (« xDrive30e M-Sport - Pano - … - 2023 - 86.954 km -
//    Hybride Automaat »), fuel, transmission, price (prix affiché, BPM et TVA comprises), price_export (prix à l'export),
//    filters { brand, model (slugs, noms dans les filtres du fichier), year, mileage, vat « b » = BTW / « m » = marge,
//    status « verkocht » = vendue }, published_at (secondes). Le prix gardé est le prix affiché, comme pour les autres
//    vitrines néerlandaises ; le prix export et la TVA récupérable sont écrits dans le titre.
export function suCarsVehicles(data: unknown, origin: string): DealerVehicle[] {
  const d = (data ?? {}) as { items?: Array<Record<string, any>>; filters?: Array<Record<string, any>> }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const names = (slug: string) => new Map<string, string>((d.filters ?? []).filter((w) => w?.settings?.slug === slug).flatMap((w) => (Array.isArray(w.terms) ? w.terms : []))
    .filter((t: { slug?: unknown; name?: unknown }) => typeof t?.slug === 'string' && typeof t?.name === 'string').map((t: { slug: string; name: string }) => [t.slug, t.name] as [string, string]));
  const brands = names('brand'), models = names('model');
  const eur = (n: number) => `${Math.round(n).toLocaleString('fr-FR').replace(/\s/g, ' ')} €`;
  const out: DealerVehicle[] = [];
  for (const it of d.items ?? []) {
    const f = (it.filters ?? {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const slug = String(it.slug ?? '');
    const id = slug.match(/(\d+)\/?$/)?.[1] ?? slug;
    if (!id) continue;
    const version = String(it.short_description ?? '').split(' - ')[0].trim();
    const base = [String(it.title ?? '').trim(), version].filter(Boolean).join(' ');
    const exportPrice = priceOrNull(it.price_export);
    const price = priceOrNull(it.price);
    const status = Array.isArray(f.status) ? (f.status as unknown[]).map(String) : [];
    const brand = brands.get(String(f.brand ?? '')) ?? splitTitle(base).brand;
    out.push({
      external_id: id, url: typeof it.link === 'string' ? it.link : `${origin}/voorraad/${slug}/`,
      title: `${base}${f.vat === 'b' ? ' · TVA récupérable' : ''}${exportPrice != null && exportPrice !== price ? ` · prix export ${eur(exportPrice)}` : ''}`,
      brand, model: models.get(String(f.model ?? '')) ?? splitTitle(base).model, price, currency: 'EUR',
      km: num(f.mileage), year: num(f.year), fuel: typeof it.fuel === 'string' && it.fuel ? it.fuel : null, gearbox: gearboxOf(typeof it.transmission === 'string' ? it.transmission : null),
      plate: null, vin: null, body: null, image: (it.image && typeof it.image['768px'] === 'string' ? it.image['768px'] : null),
      listed_at: num(it.published_at) ? new Date(num(it.published_at)! * 1000).toISOString() : null,
      status: status.includes('verkocht') ? 'sold' : price == null ? 'price_on_request' : null, power_ch: powerFromText(version),
    });
  }
  return out;
}
async function scrapeSuCars(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const json = firstHtml.match(/data-json-url="([^"]*\/app-vehicles-[a-z]{2}\.json[^"]*)"/)?.[1];
  if (!json) return { provider: 'sucars', total: null, declared: null, vehicles: [], pages: 0, warnings: ['data-json-url introuvable'] };
  const r = await getTextPatient(new URL(json.replace(/&amp;/g, '&'), origin).toString(), { headers: { accept: 'application/json', referer: url } });
  if (r.status !== 200) return { provider: 'sucars', total: null, declared: null, vehicles: [], pages: 1, warnings: [`fichier du stock : HTTP ${r.status}`] };
  let data: unknown;
  try { data = JSON.parse(r.text); } catch { return { provider: 'sucars', total: null, declared: null, vehicles: [], pages: 1, warnings: ['fichier du stock illisible'] }; }
  const seen = new Set<string>();
  const vehicles = suCarsVehicles(data, origin).filter((v) => (seen.has(v.external_id) ? false : (seen.add(v.external_id), true)));
  return { provider: 'sucars', total: vehicles.length, declared: vehicles.length, vehicles, pages: 1, warnings: vehicles.length ? [] : ['fichier du stock vide'] };
}
// ── attityde (Ejvind Nielsen, Hobro, Danemark, 26/11 : partenaire BMW) : site Umbraco (agence Attityde). La page « /biler/ »
//    n'affiche qu'une partie du stock (20 voitures sur 67 le 26/11) ; son formulaire de recherche (id="searchForm",
//    x-data="search(<id>, '<culture>', …)") poste « Search » et « Sort » à « /api/search/cars?id=<id>&culture=<culture> »,
//    qui renvoie toutes les cartes : « <a class="relative z-10 block h-full bg-muted" href="/biler/<slug>-<n°>"> » (n° de 32
//    chiffres hexadécimaux ou code court « drmmnjspahv »),
//    h3 marque et modèle, version, trois « span » (année, énergie, « 136.000 km »), h5 « DKK 199.900,- » (« Kontantpris »)
//    ou « Solgt ». Boîte : « aut. », « DSG », « S-tr. » de la version, sinon la fiche (« Geartype : Automatgear »).
export function parseAttityde(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const m of html.matchAll(/<a class="relative z-10 block h-full bg-muted" href="(\/biler\/[^"]*?-([0-9a-z]{8,}))">([\s\S]*?)<\/a>/g)) {
    const [, href, id, card] = m;
    const head = htmlText(hexDecode(card.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? ''));
    const version = htmlText(hexDecode(card.match(/<\/h3>\s*<span[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? ''));
    const title = [head, version].filter(Boolean).join(' ');
    const { brand, model } = splitTitle(head);
    const facts = [...card.matchAll(/<span class="(?:whitespace-nowrap|line-clamp-1)">\s*([^<]*?)\s*<\/span>/g)].map((f) => htmlText(hexDecode(f[1])));
    const priceText = htmlText(card.match(/<h5[^>]*>([\s\S]*?)<\/h5>/)?.[1] ?? '');
    const price = priceOrNull((priceText.match(/DKK\s*([\d.]+)/)?.[1] ?? '').replace(/\./g, ''));
    const tags = [...card.matchAll(/<span class="px-2\.5[^"]*">([^<]*)<\/span>/g)].map((t) => htmlText(t[1])).join(' ');
    out.push({
      external_id: id, url: new URL(href, origin).toString(), title, brand, model, price, currency: 'DKK',
      km: kmOf(facts.find((f) => /km/i.test(f))), year: yearOf(facts.find((f) => /^(?:19|20)\d{2}$/.test(f)) ?? ''),
      fuel: facts.find((f) => !/km|^\d{4}$/i.test(f)) || null,
      gearbox: /\baut\.?(?=\s|$)|\bDSG\b|\bS-?tr(?:onic|\.)/i.test(version) ? 'Automatique' : gearboxOfVersion(version),
      plate: null, vin: null, body: null, image: unesc(card.match(/<img[^>]*\ssrc="([^"]+)"/)?.[1] ?? '') || null, listed_at: null,
      status: dkStatus(`${tags} ${priceText}`) ?? (price == null ? 'price_on_request' : null), power_ch: powerFromText(version),
    });
  }
  return out;
}
/** Fiche attityde (Ejvind Nielsen) : « Geartype » (Automatgear / Manuelt gear). */
export function readGeartypeDetail(html: string): DetailFields {
  const g = htmlText(html.match(/opacity-70">\s*Geartype\s*<\/div>\s*<span>([^<]*)<\/span>/i)?.[1] ?? '');
  return { gearbox: /automat/i.test(g) ? 'Automatique' : /manuel/i.test(g) ? 'Manuelle' : null };
}
async function scrapeAttityde(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const form = firstHtml.match(/id="searchForm"\s+x-data="search\((\d+),\s*'([a-z]{2}-[A-Z]{2})'/);
  const declared = num(htmlText(firstHtml).match(/Vi har i øjeblikket\s*(\d+)\s*biler/i)?.[1]);
  let html = firstHtml;
  let pages = 1;
  if (form) {
    const r = await getTextPatient(`${origin}/api/search/cars?id=${form[1]}&culture=${form[2]}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', referer: url }, body: 'Search=&Sort=Date' });
    pages++;
    if (r.status === 200) html = r.text;
  }
  const seen = new Set<string>();
  const vehicles = parseAttityde(html, origin).filter((v) => (seen.has(v.external_id) ? false : (seen.add(v.external_id), true)));
  const warnings: string[] = [];
  if (html === firstHtml) warnings.push('recherche du site (« /api/search/cars ») non lue : seules les voitures de la page');
  if (declared != null && vehicles.length < declared) warnings.push(`${vehicles.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  if (!vehicles.length) warnings.push('aucune carte de voiture');
  return { provider: 'attityde', total: declared ?? vehicles.length, declared, vehicles, pages, warnings };
}
// ── fluidcards (Arne Poulsen, Herning, Danemark, 26/11 : partenaire BMW) : tout le stock dans la page « /biler-til-salg/ »,
//    cartes « <a href="/biler-til-salg/<slug>-<n°>" class="relative flex flex-col …"> » : h3 marque et modèle, version, trois
//    cases étiquetées « Modelår », « Drivmiddel », « Km », prix dans le bouton (« DKK 375.000,- » ou « Solgt »).
export function parseFluidCards(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const m of html.matchAll(/<a href="(\/biler-til-salg\/[^"]*?-([0-9a-z]{8,}))"\s+class="relative flex flex-col[^"]*">([\s\S]*?)<\/a>/g)) {
    const [, href, id, card] = m;
    const head = htmlText(hexDecode(card.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? ''));
    const version = htmlText(hexDecode(card.match(/<\/h3>\s*<span[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? ''));
    const label = (l: string) => htmlText(hexDecode(card.match(new RegExp(`opacity-50">\\s*${l}\\s*<\\/div>([^<]*)<`, 'i'))?.[1] ?? ''));
    const priceText = htmlText(card.match(/<button[^>]*>([\s\S]*?)<\/button>/)?.[1] ?? '');
    const price = priceOrNull((priceText.match(/DKK\s*([\d.]+)/)?.[1] ?? '').replace(/\./g, ''));
    const tags = [...card.matchAll(/<div class="px-2 py-1[^"]*">([^<]*)<\/div>/g)].map((t) => htmlText(t[1])).join(' ');
    const { brand, model } = splitTitle(head);
    out.push({
      external_id: id, url: new URL(href, origin).toString(), title: [head, version].filter(Boolean).join(' '), brand, model, price, currency: 'DKK',
      km: num(label('Km').replace(/\D/g, '')), year: yearOf(label('Modelår')), fuel: label('Drivmiddel') || null,
      gearbox: /\baut\.?(?=\s|$)/i.test(version) ? 'Automatique' : gearboxOfVersion(version),
      plate: null, vin: null, body: null, image: unesc(card.match(/<img[^>]*\ssrc="([^"]+)"/)?.[1] ?? '') || null, listed_at: null,
      status: dkStatus(`${tags} ${priceText}`) ?? (price == null ? 'price_on_request' : null), power_ch: powerFromText(version),
    });
  }
  return out;
}
async function scrapeFluidCards(url: string, firstHtml: string): Promise<DealerStockResult> {
  const seen = new Set<string>();
  const vehicles = parseFluidCards(firstHtml, new URL(url).origin).filter((v) => (seen.has(v.external_id) ? false : (seen.add(v.external_id), true)));
  return { provider: 'fluidcards', total: vehicles.length, declared: null, vehicles, pages: 1, warnings: vehicles.length ? [] : ['aucune carte de voiture'] };
}
// ── datavehicle (Jens Winther, Roskilde, Danemark, 26/11 : partenaire BMW / MINI) : « /biler/ », données Auto IT ; chaque
//    carte « <a href="…/koeretoejer/<marque>/<slug>/<n°>/" data-vehicle data-make data-fuel data-new data-sold data-price
//    data-km data-year> » porte ses valeurs en attributs ; h2 modèle + version.
export function parseDataVehicle(html: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const m of html.matchAll(/<a href="([^"]+)"([^>]*\sdata-vehicle[^>]*)>([\s\S]*?)<\/a>/g)) {
    const [, href, attrs, card] = m;
    const at = (k: string) => unesc(attrs.match(new RegExp(`\\sdata-${k}="([^"]*)"`))?.[1] ?? '');
    const id = href.match(/\/([A-Z]{2}\d{5,})\/?$/)?.[1] ?? href.replace(/\/$/, '').split('/').pop() ?? '';
    if (!id) continue;
    const make = at('make');
    const model = htmlText(hexDecode((card.match(/<h2[^>]*>([\s\S]*?)<span/)?.[1] ?? '')));
    const version = htmlText(hexDecode(card.match(/<h2[^>]*>[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? ''));
    const price = priceOrNull(at('price'));
    const sold = at('sold') === '1';
    out.push({
      external_id: id, url: href, title: [make, model, version].filter(Boolean).join(' '), brand: make || null, model: model || null, price, currency: 'DKK',
      km: num(at('km')), year: num(at('year')), fuel: at('fuel') || null,
      gearbox: /\baut\.?(?=\s|$)/i.test(version) ? 'Automatique' : gearboxOfVersion(version),
      plate: null, vin: null, body: at('new') === '1' ? 'neuve' : null, image: card.match(/<img[^>]*\ssrc="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: sold ? 'sold' : price == null ? 'price_on_request' : null, power_ch: powerFromText(version),
    });
  }
  return out;
}
async function scrapeDataVehicle(url: string, firstHtml: string): Promise<DealerStockResult> {
  const seen = new Set<string>();
  const vehicles = parseDataVehicle(firstHtml).filter((v) => (seen.has(v.external_id) ? false : (seen.add(v.external_id), true)));
  return { provider: 'datavehicle', total: vehicles.length, declared: null, vehicles, pages: 1, warnings: vehicles.length ? [] : ['aucune carte « data-vehicle »'] };
}
// ── jetbrugte (Bilhuset Haldrup, Randers et Hobro, Danemark, 26/11 : partenaire BMW) : WordPress + JetEngine, type de contenu
//    « brugte-biler », 16 par page, pages « /brugte-biler/page/N/ ». Chaque élément « jet-listing-grid__item » (data-post-id)
//    donne dans l'ordre : modèle, version, prix « 319.900,- », « Inkl. leveringsomkosting », année, type, énergie, « 167.500 km »,
//    consommation, site (« Randers SV », « Hobro »).
export function parseJetBrugte(html: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.split(/<div class="jet-listing-grid__item /).slice(1)) {
    const item = part.split(/<div class="jet-listing-grid__item /)[0];
    const id = item.match(/data-post-id="(\d+)"/)?.[1];
    const href = item.match(/href="(https?:\/\/[^"]+\/brugte-biler\/[^"]+)"/)?.[1];
    if (!id || !href) continue;
    const tokens = htmlText(hexDecode(item.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' | '))).split('|').map((t) => t.trim()).filter((t) => t && !/^jet-listing|data-post-id|^"?\s*>$/.test(t));
    const words = tokens.filter((t) => !/elementor|dcss|data-/.test(t));
    const title = words[0] ?? '';
    const priceAt = words.findIndex((t) => /^[\d.]+,-$/.test(t));
    const version = priceAt > 1 ? words.slice(1, priceAt).join(' ') : '';
    const price = priceAt >= 0 ? priceOrNull(words[priceAt].replace(/\D/g, '')) : null;
    const after = priceAt >= 0 ? words.slice(priceAt + 1) : words;
    const { brand, model } = splitTitle(title);
    const kmText = after.find((t) => /\bkm$/i.test(t) && !/km\/l/i.test(t));
    out.push({
      external_id: id, url: href, title: [title, version].filter(Boolean).join(' '), brand, model, price, currency: 'DKK',
      km: kmOf(kmText), year: yearOf(after.find((t) => /^(?:19|20)\d{2}$/.test(t)) ?? ''),
      fuel: after.find((t) => /^(el|benzin|diesel|hybrid|plug-in|benzin\s*\/\s*el|diesel\s*\/\s*el)\b/i.test(t)) ?? null,
      gearbox: /\baut\.?(?=\s|$)/i.test(version) ? 'Automatique' : gearboxOfVersion(version),
      plate: null, vin: null, body: /varebil/i.test(after.join(' ')) ? 'utilitaire' : null, image: item.match(/<img[^>]*\ssrc="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: dkStatus(item) ?? (price == null ? 'price_on_request' : null), power_ch: powerFromText(version),
      location: after.length ? after[after.length - 1] : null,
    });
  }
  return out;
}
/** Fiche jetbrugte (Haldrup) : « Kilometer », « Modelår » (ou 1re immatriculation), prix « carprice », « Automatgear ». */
export function readJetBrugteDetail(html: string): DetailFields {
  const t = htmlText(html.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' | ')).replace(/(\|\s*)+/g, '| ');
  const km = t.match(/Kilometer\s*\|\s*([\d.]+)\s*\|/)?.[1];
  const year = t.match(/Modelår\s*\|\s*((?:19|20)\d{2})\b/)?.[1] ?? t.match(/1\. reg\. dato\s*\|\s*((?:19|20)\d{2})\b/)?.[1];
  const price = html.match(/carprice[\s\S]{0,400}?<h3[^>]*>\s*([\d.]+)\s*DKK/)?.[1];
  return {
    km: km ? num(km.replace(/\./g, '')) : null, year: year ? Number(year) : null, price: price ? priceOrNull(price.replace(/\./g, '')) : null,
    fuel: t.match(/Drivmiddel\s*\|\s*([^|]+?)\s*\|/)?.[1] ?? null,
    gearbox: /Automatgear/i.test(t) ? 'Automatique' : /Manuel(?:t)? gear/i.test(t) ? 'Manuelle' : null,
  };
}
async function scrapeJetBrugte(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  for (const v of parseJetBrugte(firstHtml)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); }
  const warnings: string[] = [];
  // La page n'en montre que 16 (la suite se charge par une requête signée du site, non utilisée) : la liste complète vient de
  // l'API REST publique du type de contenu « brugte-biler » ; les voitures absentes de la page y prennent titre, lien, marque,
  // modèle, énergie et site, puis prix, km et année sur leur fiche (DETAIL_READERS).
  let declared: number | null = null;
  let pages = 1;
  const cls = (list: unknown, prefix: string) => (Array.isArray(list) ? (list as string[]) : []).find((c) => c.startsWith(prefix))?.slice(prefix.length) ?? null;
  const word = (slug: string | null) => (slug ? slug.split('-').map((w) => (w.length <= 3 && !/^(el)$/.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(' ') : null);
  for (let p = 1; p <= 20; p++) {
    const r = await getTextPatient(`${origin}/wp-json/wp/v2/brugte-biler?per_page=100&page=${p}&_fields=id,link,title,date,class_list`, { headers: { accept: 'application/json' } });
    pages++;
    if (r.status !== 200) { if (!(p > 1 && r.status === 400)) warnings.push(`API REST du site : HTTP ${r.status}`); break; }
    let list: Array<{ id?: number; link?: string; title?: { rendered?: string }; date?: string; class_list?: string[] }>;
    try { list = JSON.parse(r.text); } catch { warnings.push('API REST du site : réponse illisible'); break; }
    if (declared == null) declared = num(r.headers.get('x-wp-total'));
    for (const it of list) {
      const id = String(it.id ?? '');
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const title = htmlText(hexDecode(it.title?.rendered ?? ''));
      const split = splitTitle(title);
      out.push({
        external_id: id, url: it.link ?? null, title, brand: word(cls(it.class_list, 'maerke-')) ?? split.brand, model: word(cls(it.class_list, 'model-')) ?? split.model,
        price: null, currency: 'DKK', km: null, year: null, fuel: word(cls(it.class_list, 'drivmiddel-')), gearbox: null, plate: null, vin: null, body: null, image: null,
        listed_at: it.date ? `${it.date.slice(0, 19)}` : null, status: null, power_ch: null, location: word(cls(it.class_list, 'afdeling-')),
      });
    }
    if (list.length < 100) break;
  }
  if (!out.length) warnings.push('aucun élément « jet-listing-grid__item »');
  return { provider: 'jetbrugte', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}
// ── bilinfolist (Concept Biler, Næstved, Danemark, 26/11 : partenaire BMW) : WordPress, extension « pb-elementor-widgets »
//    « car-list » (application Vue) ; la page charge tout le stock en JSON par « /?bilinfo_generate_list » : [{ id, title, make,
//    model, year, fuel, fuel2, mileage, price, leasing, geartype « Automatisk », permalink, publishedTime « 20261125 », sold, new }].
export function bilinfoListVehicle(c: Record<string, unknown>): DealerVehicle | null {
  const str = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : typeof v === 'number' ? String(v) : '');
  const id = str(c.id);
  if (!id) return null;
  const price = c.leasing === true ? null : priceOrNull(c.price);
  const pub = str(c.publishedTime).match(/^(\d{4})(\d{2})(\d{2})$/);
  const title = str(c.title);
  return {
    external_id: id, url: str(c.permalink) || null, title, brand: str(c.make) || null, model: str(c.model) || null, price, currency: 'DKK',
    km: num(c.mileage), year: num(c.year), fuel: [str(c.fuel), str(c.fuel2)].filter(Boolean).join(' / ') || null,
    gearbox: gearboxOf(str(c.geartype) || null) ?? gearboxOfVersion(title), plate: null, vin: null, body: c.new === true ? 'neuve' : null,
    image: str(c.image) || null, listed_at: pub ? `${pub[1]}-${pub[2]}-${pub[3]}T00:00:00` : null,
    status: c.sold === true ? 'sold' : price == null ? 'price_on_request' : null, power_ch: powerFromText(title),
  };
}
async function scrapeBilinfoList(url: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const r = await getTextPatient(`${origin}/?bilinfo_generate_list`, { headers: { accept: 'application/json', 'x-requested-with': 'XMLHttpRequest', referer: url } });
  if (r.status !== 200) return { provider: 'bilinfolist', total: null, declared: null, vehicles: [], pages: 1, warnings: [`liste « bilinfo_generate_list » : HTTP ${r.status}`] };
  let list: unknown;
  try { list = JSON.parse(r.text); } catch { return { provider: 'bilinfolist', total: null, declared: null, vehicles: [], pages: 1, warnings: ['liste « bilinfo_generate_list » illisible'] }; }
  const seen = new Set<string>();
  const vehicles = (Array.isArray(list) ? (list as Array<Record<string, unknown>>) : []).map(bilinfoListVehicle).filter((v): v is DealerVehicle => !!v && (seen.has(v.external_id) ? false : (seen.add(v.external_id), true)));
  return { provider: 'bilinfolist', total: vehicles.length, declared: vehicles.length, vehicles, pages: 2, warnings: vehicles.length ? [] : ['liste vide'] };
}
// ── caritem (Hyrup & Nielsen, Lynge, Danemark, 26/11 : partenaire BMW, hyrup-nielsen.dk) : tout le stock dans la page
//    « /brugte-biler », cartes « <div class="carItemCarPage"> » : lien « /bmw-pre-owned/<n°> », h4 titre, « Årgang »,
//    « Kilometer », « Brændstof », prix « kr. 149.900,- ». Une voiture proposée en leasing n'affiche que la mensualité
//    (« kr. 995,- », sa fiche ne donne pas de prix comptant) : moins de 20 000 kr., ce n'est pas un prix de vente.
export function parseCarItem(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.split(/<div class="carItemCarPage">/).slice(1)) {
    const card = part.split(/<div class="carItemCarPage">/)[0];
    const href = card.match(/<a href="([^"]*\/(\d{5,}))"/);
    if (!href) continue;
    const title = htmlText(hexDecode(card.match(/<h4>([\s\S]*?)<\/h4>/)?.[1] ?? ''));
    const fact = (l: string) => htmlText(card.match(new RegExp(`${l}\\s*<br\\/?>\\s*<strong>([^<]*)<\\/strong>`, 'i'))?.[1] ?? '');
    const amount = num((card.match(/<div class="fakeLink">\s*kr\.\s*([\d.]+)/)?.[1] ?? '').replace(/\./g, ''));
    const price = amount != null && amount >= 20000 ? amount : null;
    const { brand, model } = splitTitle(title);
    out.push({
      external_id: href[2], url: new URL(href[1], origin).toString(), title, brand, model, price, currency: 'DKK',
      km: num(fact('Kilometer').replace(/\D/g, '')), year: yearOf(fact('Årgang')), fuel: fact('Brændstof') || null,
      gearbox: /\baut\.?(?=\s|$)/i.test(title) ? 'Automatique' : gearboxOfVersion(title),
      plate: null, vin: null, body: null, image: card.match(/data-src="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: dkStatus(card) ?? (price == null ? 'price_on_request' : null), power_ch: powerFromText(title),
    });
  }
  return out;
}
async function scrapeCarItem(url: string, firstHtml: string): Promise<DealerStockResult> {
  const seen = new Set<string>();
  const vehicles = parseCarItem(firstHtml, new URL(url).origin).filter((v) => (seen.has(v.external_id) ? false : (seen.add(v.external_id), true)));
  const lease = vehicles.filter((v) => v.price == null).length;
  const warnings = vehicles.length ? [] : ['aucune carte « carItemCarPage »'];
  if (lease) warnings.push(`${lease} voiture(s) proposée(s) en leasing seulement (mensualité affichée) : sans prix de vente`);
  return { provider: 'caritem', total: vehicles.length, declared: null, vehicles, pages: 1, warnings };
}
// ── allwheels (Belgique, 27/11 : Garage Houman, Hombeek et Rijmenam — Suzuki) : extension WordPress « All Wheels »
//    (taxonomies « aw-* », cartes « aw-vehicle »). Toutes les cartes sont dans la page ; le total est dans
//    data-wpc-total-found-posts (Filter Everything) ; pages « /page/N/ » seulement si le total dépasse les cartes lues.
//    Carte : photo « /vehicle-images/<n°>/ » (identifiant), titre h2 + version, km et 1re immatriculation (« 03/2022 »,
//    « Nieuw » = neuve), énergie, boîte, prix (« € 18.495 » ; la mensualité « Of € …/maand » est hors du prix).
export function parseAllWheels(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.replace(/<!--[\s\S]*?-->/g, '').split(/<div class="aw-vehicle">/).slice(1)) {
    const href = part.match(/href="([^"]*\/voertuigen\/[^"]+)"/)?.[1];
    if (!href) continue;
    const link = new URL(unesc(href), base); link.search = ''; link.hash = '';
    const image = part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null;
    const id = image?.match(/\/vehicle-images\/(\d+)\//)?.[1] ?? link.pathname.split('/').filter(Boolean).pop() ?? '';
    if (!id) continue;
    const head = htmlText(part.match(/<h2>([\s\S]*?)<\/h2>/)?.[1] ?? '');
    let version = htmlText(part.match(/<span class="description">([\s\S]*?)<\/span>/)?.[1] ?? '');
    if (head && version.toLowerCase().startsWith(head.toLowerCase())) version = version.slice(head.length).trim();
    const meta = part.match(/<div class="aw-vehicle-meta">([\s\S]*?)<\/div>/)?.[1] ?? '';
    const tagged = [...meta.matchAll(/<span class="mileage">([\s\S]*?)<\/span>/g)].map((m) => htmlText(m[1]));
    const plain = [...meta.matchAll(/<span>([\s\S]*?)<\/span>/g)].map((m) => htmlText(m[1])).filter(Boolean);
    const isNew = tagged.some((t) => /^nieuw$/i.test(t));
    const first = tagged.find((t) => /^\d{1,2}\/\d{4}$/.test(t));
    const box = plain.find((t) => /automa|handgeschakeld|manu|cvt/i.test(t)) ?? null;
    const fuel = plain.find((t) => t !== box) ?? null;
    const price = priceOrNull(htmlText(part.match(/<span class="price">([\s\S]*?)<\/span>/)?.[1] ?? '').replace(/^[^\d]*/, ''));
    const { brand, model } = splitTitle(head);
    const title = [head, version].filter(Boolean).join(' ');
    out.push({
      external_id: id, url: link.toString(), title, brand, model, price, currency: 'EUR',
      km: kmOf(tagged.find((t) => /km$/i.test(t))), year: first ? yearOf(first) : null, fuel, gearbox: gearboxOf(box),
      plate: null, vin: null, body: isNew ? 'neuve' : null, image: image ? new URL(unesc(image), base).toString() : null,
      listed_at: null, status: price == null ? 'price_on_request' : null, power_ch: powerFromText(version),
    });
  }
  return out;
}
async function scrapeAllWheels(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const add = (html: string) => { let n = 0; for (const v of parseAllWheels(html, url)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); n++; } return n; };
  const declared = num(firstHtml.match(/data-wpc-total-found-posts="(\d+)"/)?.[1]);
  const warnings: string[] = [];
  let pages = 1;
  add(firstHtml);
  const root = url.replace(/[?#].*$/, '').replace(/\/page\/\d+\/?$/, '').replace(/\/?$/, '/');
  for (let p = 2; p <= 40 && declared != null && out.length < declared; p++) {
    await sleep(PAGE_DELAY_MS);
    const r = await getTextPatient(`${root}page/${p}/`);
    if (r.status !== 200) { if (r.status !== 404) warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    if (add(r.text) === 0) break;
    pages = p;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'allwheels', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}
// ── jetcards (Belgique, 27/11 : GSL Groupe — GSL Motors, Proxicar, GSL Châtelineau) : WordPress + JetEngine, cartes
//    « jet-listing-grid__item » faites de widgets Elementor (titre h3, liste d'icônes « 71 ch | 83194 km | Boîte manuelle |
//    Berline | Essence | 2019 », prix « js-price », mention « tva_value »). 30 cartes par page ; total et nombre de pages
//    dans l'état de JetSmartFilters (« "jet-engine":{"default":{"found_posts":451,"max_num_pages":16 ») ; pages suivantes
//    par l'adresse publique du filtre (« ?jsf=jet-engine&pagenum=N », réglage « url_type plain » du site), sans jeton.
export function parseJetCards(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  const chunks = html.split(/class="jet-listing-grid__item jet-listing-dynamic-post-(?=\d+")/).slice(1);
  for (const raw of chunks) {
    const id = raw.match(/^(\d+)"/)?.[1];
    if (!id) continue;
    const part = raw.split(/elementor-location-footer|jet-filters-pagination|<\/main>/)[0].replace(/<svg[\s\S]*?<\/svg>/g, '');
    const href = part.match(/href="([^"]*\/vehicles\/[^"]+)"/)?.[1];
    if (!href) continue;
    const head = htmlText(part.match(/<h\d class="elementor-heading-title[^"]*">([\s\S]*?)<\/h\d>/)?.[1] ?? '');
    const before = part.split('js-price')[0];
    const items = [...before.matchAll(/<span class="elementor-icon-list-text">([\s\S]*?)<\/span>/g)].map((m) => htmlText(m[1])).filter(Boolean);
    const fuel = items.find((t) => /essence|diesel|[ée]lectri|hybrid|gpl|lpg|cng|hydrog|benzine/i.test(t)) ?? null;
    const box = items.find((t) => /bo[iî]te|automat|manuel/i.test(t)) ?? null;
    const yearT = items.find((t) => /^(19|20)\d{2}$/.test(t)) ?? null;
    const kmT = items.find((t) => /\bkm$/i.test(t)) ?? null;
    const chT = items.find((t) => /^\d+\s*ch$/i.test(t)) ?? null;
    const body = items.find((t) => ![fuel, box, yearT, kmT, chT].includes(t)) ?? null;
    const priceT = part.match(/js-price[\s\S]*?<(?:span|h\d|p) class="elementor-heading-title[^"]*">([\s\S]*?)<\/(?:span|h\d|p)>/)?.[1];
    const price = priceOrNull(htmlText(priceT ?? ''));
    const image = part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null;
    const { brand, model } = splitTitle(head);
    out.push({
      external_id: id, url: new URL(unesc(href), base).toString(), title: head, brand, model, price, currency: 'EUR',
      km: kmOf(kmT), year: yearT ? Number(yearT) : null, fuel, gearbox: gearboxOf(box), plate: null, vin: null, body,
      image: image ? new URL(unesc(image), base).toString() : null, listed_at: null,
      status: price == null ? 'price_on_request' : null, power_ch: chT ? num(chT) : null,
    });
  }
  return out;
}
async function scrapeJetCards(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const add = (html: string) => { let n = 0; for (const v of parseJetCards(html, url)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); n++; } return n; };
  const state = firstHtml.match(/"jet-engine":\{"default":\{"found_posts":(\d+),"max_num_pages":(\d+)/);
  const declared = state ? Number(state[1]) : null;
  const maxPages = state ? Math.min(Number(state[2]), 60) : 1;
  const warnings: string[] = [];
  let pages = 1;
  add(firstHtml);
  for (let p = 2; p <= maxPages; p++) {
    await sleep(PAGE_DELAY_MS);
    const u = new URL(url); u.searchParams.set('jsf', 'jet-engine'); u.searchParams.set('pagenum', String(p));
    const r = await getTextPatient(u.toString());
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    if (add(r.text) === 0) { warnings.push(`page ${p} : aucune voiture nouvelle (pagination ignorée par le site ?)`); break; }
    pages = p;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'jetcards', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}
// ── tcresults (Belgique, 27/11 : Garage Vercruyssen, Suzuki) : WordPress, bloc « tc_results » alimenté par GoCar —
//    (la « stocklist » de GoCar elle-même, gocar.be/<langue>/stocklist/<vendeur>, répond 403 au lecteur alors qu'un
//    navigateur la voit : refus respecté, pas de contournement — Van den Broecke reste sans relevé)
//    cartes « car square » : marque (h2), prix (« car-price »), version (h3), boîte et énergie en badges, lien
//    « /aanbod/<n° GoCar>/<titre> ». Km, année et puissance seulement sur la fiche : lus par readTcResultsDetail.
export function parseTcResults(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.split(/<div class="car square/).slice(1)) {
    const href = part.match(/href="(\/aanbod\/(\d+)\/[^"]*)"/);
    if (!href) continue;
    const brandH = htmlText(part.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? '');
    const version = htmlText(part.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? '');
    const badges = [...part.matchAll(/<span class="badge[^"]*">([^<]*)<\/span>/g)].map((m) => htmlText(m[1]));
    const box = badges.find((t) => /automa|manu/i.test(t)) ?? null;
    const fuel = badges.find((t) => t !== box) ?? null;
    const price = priceOrNull(htmlText(part.match(/class="car-price[^"]*">([^<]*)</)?.[1] ?? ''));
    const title = [brandH, version].filter(Boolean).join(' ');
    const { brand, model } = splitTitle(title);
    out.push({
      external_id: href[2], url: new URL(href[1], base).toString(), title, brand: brandH || brand, model, price, currency: 'EUR',
      km: null, year: null, fuel, gearbox: gearboxOf(box), plate: null, vin: null, body: null, image: null, listed_at: null,
      status: price == null ? 'price_on_request' : null, power_ch: powerFromText(version),
    });
  }
  return out;
}
export function readTcResultsDetail(html: string): DetailFields {
  const t = htmlText(html.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' | ')).replace(/(\|\s*)+/g, '| ');
  const km = t.match(/Kilometerstand\s*\|\s*([\d.\s]+?)\s*km/i)?.[1];
  const year = t.match(/Bouwjaar\s*\|\s*(?:\d{1,2}\/)?((?:19|20)\d{2})\b/i)?.[1];
  const box = t.match(/Transmissie\s*\|\s*([^|]+?)\s*\|/i)?.[1] ?? null;
  return { km: km ? num(km.replace(/[.\s]/g, '')) : null, year: year ? Number(year) : null, fuel: t.match(/Brandstof\s*\|\s*([^|]+?)\s*\|/i)?.[1] ?? null, gearbox: gearboxOf(box) };
}
async function scrapeTcResults(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  for (const v of parseTcResults(firstHtml, url)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); }
  return { provider: 'tcresults', total: out.length, declared: null, vehicles: out, pages: 1, warnings: [] };
}
// ── vehicleresult (Belgique, 27/11 : Garage Marvelle, Suzuki) : site Astro, toutes les cartes dans la page
//    (« <span id="occasion-count">48</span> résultats ») ; chaque carte « vehicle-result » porte marque, modèle, énergie,
//    année, km et prix en attributs data-* ; version, boîte et 1re immatriculation dans le texte ; fiche « /vehicules/<titre>-<n°> ».
export function parseVehicleResult(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const raw of html.split(/<div class="vehicle-result"/).slice(1)) {
    const part = raw.split('</article>')[0].replace(/<!--[\s\S]*?-->/g, '');
    const attr = (k: string) => { const v = part.match(new RegExp(`\\bdata-${k}="([^"]*)"`))?.[1]; return v == null ? null : unesc(v); };
    const href = part.match(/href="([^"]*\/vehicules\/[^"]*?-(\d+))"/);
    if (!href) continue;
    const name = htmlText(part.match(/<p class="font-wide[^"]*">([\s\S]*?)<\/p>/)?.[1] ?? '');
    const version = htmlText(part.match(/<p class="w-full truncate[^"]*"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '');
    const texts = [...part.matchAll(/>([^<>]{2,40})</g)].map((m) => htmlText(m[1]));
    const box = texts.find((t) => /^(automatique|manuelle|auto|manuel|automaat|manueel|robotis[ée]e?|s[ée]quentielle)$/i.test(t)) ?? null;
    const first = texts.find((t) => /^\d{2}\/\d{4}$/.test(t)) ?? null;
    const price = priceOrNull(attr('price'));
    const brand = attr('brand'), model = attr('model');
    const image = part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null;
    out.push({
      external_id: href[2], url: new URL(unesc(href[1]), base).toString(), title: [name || [brand, model].filter(Boolean).join(' '), version].filter(Boolean).join(' '),
      brand, model, price, currency: 'EUR', km: num(attr('mileage')), year: num(attr('year')) ?? (first ? yearOf(first) : null), fuel: attr('fuel'),
      gearbox: gearboxOf(box), plate: null, vin: null, body: null, image: image ? new URL(unesc(image), base).toString() : null, listed_at: null,
      status: price == null ? 'price_on_request' : null, power_ch: powerFromText(version),
    });
  }
  return out;
}
async function scrapeVehicleResult(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  for (const v of parseVehicleResult(firstHtml, url)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); }
  const declared = num(firstHtml.match(/<span id="occasion-count">(\d+)<\/span>/)?.[1]);
  const warnings = declared != null && out.length < declared ? [`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`] : [];
  return { provider: 'vehicleresult', total: declared ?? out.length, declared, vehicles: out, pages: 1, warnings };
}

// ── datacar (Belgique, 27/11 : Garage M. Gent, Suzuki et Honda) : toutes les voitures dans la page « /aanbod »,
//    chaque carte « <a class="car" href="/aanbod/<titre>"> » porte état (nieuw / tweedehands), marque, énergie, boîte, prix,
//    km et année en attributs data-* ; modèle (h3), version (« car-ver »). Le filtre « ?soort=… » de l'adresse est appliqué
//    par le navigateur : la page rend toujours tout le stock, neuves comprises (marquées « neuve »).
export function parseDataCar(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const raw of html.split(/<a class="car" /).slice(1)) {
    const part = raw.split('</a>')[0];
    const href = part.match(/^href="([^"]+)"/)?.[1];
    if (!href || !/\/aanbod\//.test(href)) continue;
    const attr = (k: string) => { const v = part.match(new RegExp(`\\bdata-${k}="([^"]*)"`))?.[1]; return v == null || v === '' ? null : unesc(v); };
    const brand = attr('brand');
    const model = htmlText(part.match(/<h3>([\s\S]*?)<\/h3>/)?.[1] ?? '') || null;
    const version = htmlText(part.match(/<p class="car-ver">([\s\S]*?)<\/p>/)?.[1] ?? '');
    const price = priceOrNull(attr('price'));
    const image = part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null;
    const link = new URL(unesc(href), base);
    out.push({
      external_id: link.pathname.split('/').filter(Boolean).pop() ?? href, url: link.toString(), title: [brand, model, version].filter(Boolean).join(' '),
      brand, model, price, currency: 'EUR', km: num(attr('km')), year: num(attr('year')), fuel: attr('fuel'), gearbox: gearboxOf(attr('tx')),
      plate: null, vin: null, body: /^(nieuw|neuf|neuve)$/i.test(attr('cond') ?? '') ? 'neuve' : null,
      image: image ? new URL(unesc(image), base).toString() : null, listed_at: null,
      status: /chip-(sold|verkocht)/i.test(part) ? 'sold' : /chip-(reserved|gereserveerd)/i.test(part) ? 'reserved' : price == null ? 'price_on_request' : null,
      power_ch: powerFromText(version),
    });
  }
  return out;
}
async function scrapeDataCar(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  for (const v of parseDataCar(firstHtml, url)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); }
  return { provider: 'datacar', total: out.length, declared: null, vehicles: out, pages: 1, warnings: [] };
}
// ── pagepreview (Belgique, 27/11 : Carrect Strombeek, Suzuki — groupe Carrect) : site Yappa, 12 cartes
//    « c-page-preview--vehicle » par page (« ?page=N », total « 120 resultaten ») : état (Occasie / Nieuw), marque, modèle,
//    1re immatriculation, km, énergie, boîte, prix TVA comprise ; fiche « voertuig-detail?vehicle=<n°> ».
export function parsePagePreview(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const raw of html.split(/<section class="c-page-preview c-page-preview--vehicle">/).slice(1)) {
    const part = raw.split('</section>')[0].replace(/<svg[\s\S]*?<\/svg>/g, '');
    const href = part.match(/href="([^"]*voertuig-detail\?vehicle=(\d+))"/);
    if (!href) continue;
    const tag = htmlText(part.match(/<span class="c-tag[^"]*">([\s\S]*?)<\/span>/)?.[1] ?? '');
    const brand = htmlText(part.match(/<span class="u-margin-bottom-s[^"]*">([\s\S]*?)<\/span>/)?.[1] ?? '') || null;
    const model = htmlText(part.match(/<a class="h6[^"]*"[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? '') || null;
    const lines = [...part.matchAll(/<div class="u-text-small u-color--tertiary">([\s\S]*?)<\/div>/g)].map((m) => htmlText(m[1]));
    const first = lines.find((t) => /^\d{2}\/\d{2}\/\d{4}$/.test(t)) ?? null;
    const kmT = lines.find((t) => /\bkm$/i.test(t)) ?? null;
    const box = lines.find((t) => /automa|manu/i.test(t)) ?? null;
    const fuel = lines.find((t) => t !== first && t !== kmT && t !== box) ?? null;
    const priceT = part.split(/Incl\.\s*\d+%\s*BTW/)[0].match(/€\s*([\d.]+)(?:,\d{2})?\s*<\/span>\s*(?:<span class="u-text-tiny">)?\s*$/)?.[1] ?? part.split(/Incl\.\s*\d+%\s*BTW/)[0].match(/€\s*([\d.]+)/g)?.pop()?.replace(/[^\d.]/g, '');
    const price = priceOrNull((priceT ?? '').replace(/\./g, ''));
    const image = part.match(/data-src="([^"]+)"/)?.[1] ?? null;
    out.push({
      external_id: href[2], url: new URL(unesc(href[1]), base).toString(), title: [brand, model].filter(Boolean).join(' '), brand, model, price, currency: 'EUR',
      km: kmOf(kmT), year: first ? yearOf(first) : null, fuel, gearbox: gearboxOf(box), plate: null, vin: null,
      body: /^nieuw|^neuf/i.test(tag) ? 'neuve' : null, image, listed_at: null, status: price == null ? 'price_on_request' : null, power_ch: null,
    });
  }
  return out;
}
async function scrapePagePreview(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const add = (html: string) => { let n = 0; for (const v of parsePagePreview(html, url)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); n++; } return n; };
  const declared = num(firstHtml.match(/(\d+)\s*resultaten/)?.[1]);
  const lastLinked = Math.max(1, ...[...firstHtml.replace(/&amp;/g, '&').matchAll(/[?&]page=(\d+)/g)].map((m) => Number(m[1])));
  const warnings: string[] = [];
  let pages = 1;
  const perPage = add(firstHtml);
  const cap = declared != null && perPage > 0 ? Math.min(100, Math.ceil(declared / perPage) + 1) : Math.min(100, lastLinked);
  for (let p = 2; p <= cap; p++) {
    await sleep(PAGE_DELAY_MS);
    const u = new URL(url); u.searchParams.set('page', String(p));
    const r = await getTextPatient(u.toString());
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    if (add(r.text) === 0) break;
    pages = p;
    if (declared != null && out.length >= declared) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'pagepreview', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── sdatacars (Belgique, 27/11 : DAB Groep — Garage Vander Straeten, Suzuki) : stock S-DATA (ASP.NET) du groupe,
//    cartes « <a class="card" itemtype="http://schema.org/Car"> » 16 par page (« /NL/stock/?p=N »), total « .car-count » :
//    nom, version, énergie, boîte, « 107 kw / 146 pk », km, 1re immatriculation, prix (microdonnée « price »).
//    L'étiquette « Nieuw » de la photo signale une arrivée récente, pas une voiture neuve (km et immatriculation le montrent).
export function parseSdataCars(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const raw of html.split(/<a href="(?=[^"]*\/stock\/detail\/)/).slice(1)) {
    const part = raw.split(/<\/a>\s*<\/div>/)[0];
    const href = part.match(/^([^"?]*\/stock\/detail\/[^"?]*\/(\d+))(?:\?[^"]*)?"/); // pages 2 et suivantes : « …/1583?p=2 »
    if (!href || !/itemtype="http:\/\/schema\.org\/Car"/.test(part.slice(0, 300))) continue;
    const name = htmlText(part.match(/<strong itemprop="name">([\s\S]*?)<\/strong>/)?.[1] ?? '');
    const version = htmlText(part.match(/<h4>([\s\S]*?)<\/h4>/)?.[1] ?? '');
    const specs = [...(part.match(/<div class="specs">([\s\S]*?)<\/div>/)?.[1] ?? '').matchAll(/<span[^>]*>([^<]+)</g)].map((m) => htmlText(m[1])).filter(Boolean);
    const fuel = htmlText(part.match(/itemprop='fuelType'>([^<]*)</)?.[1] ?? '') || null;
    const box = specs.find((t) => /automa|manu|halfauto/i.test(t)) ?? null;
    const kmT = specs.find((t) => /^[\d\s .]+km$/i.test(t)) ?? null;
    const first = specs.find((t) => /^\d{2}\/\d{4}$/.test(t)) ?? null;
    const pk = specs.find((t) => /pk$/i.test(t))?.match(/(\d+)\s*pk/i)?.[1];
    const price = priceOrNull(part.match(/itemprop='price' content='([\d.,]+)'/)?.[1]?.replace(/,\d+$/, ''));
    const brand = part.match(/itemprop='brand' content="([^"]+)"/)?.[1] ?? splitTitle(name).brand;
    const image = part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null;
    out.push({
      external_id: href[2], url: new URL(unesc(href[1]), base).toString(), title: [name, version].filter(Boolean).join(' '), brand, model: splitTitle(name).model,
      price, currency: 'EUR', km: kmOf(kmT), year: first ? yearOf(first) : null, fuel, gearbox: gearboxOf(box), plate: null, vin: null, body: null,
      image: image ? new URL(unesc(image), base).toString() : null, listed_at: null, status: price == null ? 'price_on_request' : null,
      power_ch: pk ? Number(pk) : powerFromText(version),
    });
  }
  return out;
}
async function scrapeSdataCars(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const add = (html: string) => { let n = 0; for (const v of parseSdataCars(html, url)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); n++; } return n; };
  const declared = num(firstHtml.match(/\$\('\.car-count'\)\.html\((\d+)\)/)?.[1]);
  const lastLinked = Math.max(1, ...[...firstHtml.matchAll(/\/stock\/\?p=(\d+)/gi)].map((m) => Number(m[1])));
  const warnings: string[] = [];
  let pages = 1;
  const perPage = add(firstHtml);
  const cap = declared != null && perPage > 0 ? Math.min(100, Math.ceil(declared / perPage) + 1) : Math.min(100, lastLinked);
  const listRoot = new URL(url).origin + (firstHtml.match(/href="(\/[A-Za-z]{2}\/stock\/)\?p=\d+"/)?.[1] ?? '/NL/stock/');
  for (let p = 2; p <= cap; p++) {
    await sleep(PAGE_DELAY_MS);
    const r = await getTextPatient(`${listRoot}?p=${p}`);
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    if (add(r.text) === 0) break;
    pages = p;
    if (declared != null && out.length >= declared) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'sdatacars', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── fwpcatalog (Belgique, 27/11 : Fast Car, La Louvière — Suzuki) : WordPress + FacetWP, type de contenu
//    « catalogue-voitures », 12 cartes par page (« /page/N/ »), total dans l'état FacetWP (« "total_rows":16 ») :
//    titre, prix TTC, Neuf / Occasion (classe « type_de_vehicule-n|o »), km, année, énergie, puissance en kW.
export function parseFwpCatalog(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const raw of html.split(/<div id="post-(?=\d+" class="post [^"]*catalogue-voitures)/).slice(1)) {
    const id = raw.match(/^(\d+)"/)?.[1];
    const part = raw.split(/<div id="post-\d+"/)[0].replace(/<svg[\s\S]*?<\/svg>|<!--[\s\S]*?-->/g, '');
    const link = part.match(/<h2 class="post-title"[^>]*>\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!id || !link) continue;
    const title = htmlText(link[2]);
    const tokens = htmlText(part.replace(/<[^>]+>/g, ' | ')).split('|').map((t) => t.trim()).filter(Boolean);
    const isNew = /\btype_de_vehicule-n\b/.test(part.slice(0, 300));
    const kmT = tokens.find((t) => /^[\d\s .]+km$/i.test(t)) ?? null;
    const yearT = tokens.find((t) => /^(19|20)\d{2}$/.test(t)) ?? null;
    const kw = tokens.find((t) => /^[\d.,]+\s*kW$/i.test(t))?.match(/([\d.,]+)/)?.[1];
    const fuel = tokens.find((t) => /^(essence|diesel|hybride|[ée]lectrique|gpl|lpg|cng|essence\/[ée]lectrique|plug-in.*)$/i.test(t)) ?? null;
    const priceT = part.match(/<p class="price">([\s\S]*?)<\/p>/)?.[1];
    const price = priceOrNull(htmlText(priceT ?? '').replace(/,\d{2}\s*€.*$/, '').replace(/[^\d]/g, ''));
    const { brand, model } = splitTitle(title.replace(/\b(\p{L})(\p{L}*)/gu, (_, a: string, b: string) => a + b.toLowerCase()));
    const image = part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null;
    out.push({
      external_id: id, url: new URL(unesc(link[1]), base).toString(), title, brand, model, price, currency: 'EUR',
      km: kmOf(kmT), year: yearT ? Number(yearT) : null, fuel, gearbox: gearboxOfVersion(title), plate: null, vin: null, body: isNew ? 'neuve' : null,
      image: image ? new URL(unesc(image), base).toString() : null, listed_at: null, status: price == null ? 'price_on_request' : null,
      power_ch: kw ? Math.round(Number(kw.replace(',', '.')) * 1.35962) : null,
    });
  }
  return out;
}
async function scrapeFwpCatalog(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const add = (html: string) => { let n = 0; for (const v of parseFwpCatalog(html, url)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); n++; } return n; };
  const declared = num(firstHtml.match(/"total_rows":(\d+)/)?.[1]);
  const totalPages = Math.min(60, num(firstHtml.match(/"total_pages":(\d+)/)?.[1]) ?? 1);
  const warnings: string[] = [];
  let pages = 1;
  add(firstHtml);
  const root = url.replace(/[?#].*$/, '').replace(/\/page\/\d+\/?$/, '').replace(/\/?$/, '/');
  for (let p = 2; p <= totalPages; p++) {
    await sleep(PAGE_DELAY_MS);
    const r = await getTextPatient(`${root}page/${p}/`);
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    if (add(r.text) === 0) break;
    pages = p;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'fwpcatalog', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── carspecs (Belgique, 27/11 : Garage Delfosse, Suzuki) : site PHP, toutes les cartes « car-card » dans la page
//    « /fr/occasions/index.php » : marque (car-title), modèle et version (car-model), année, km, énergie, boîte, prix ;
//    « Vendue » à la place du prix = vendue.
export function parseCarSpecs(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const raw of html.split(/<div class="car-card">/).slice(1)) {
    const part = raw.split(/<div class="car-card">/)[0];
    const href = part.match(/href="([^"]*\/occasions\/(\d+)\/[^"]+)"/);
    if (!href) continue;
    const make = htmlText(part.match(/<h3 class="car-title">([\s\S]*?)<\/h3>/)?.[1] ?? '');
    const rest = htmlText(part.match(/<div class="car-model">([\s\S]*?)<\/div>/)?.[1] ?? '');
    const specs = [...(part.match(/<div class="car-specs">([\s\S]*?)<\/div>/)?.[1] ?? '').matchAll(/<span[^>]*>([\s\S]*?)<\/span>/g)].map((m) => htmlText(m[1]));
    const yearT = specs.find((t) => /^(19|20)\d{2}$/.test(t)) ?? null;
    const kmT = specs.find((t) => /km$/i.test(t)) ?? null;
    const box = specs.find((t) => /manu|auto|cvt|ags/i.test(t)) ?? null;
    const fuel = specs.find((t) => t !== yearT && t !== kmT && t !== box) ?? null;
    const price = priceOrNull(htmlText(part.match(/<div class="price">([\s\S]*?)<\/div>/)?.[1] ?? '').replace(/[^\d]/g, ''));
    const cap = (t: string) => t.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase());
    const title = [make, rest].filter(Boolean).join(' ');
    const sp = splitTitle(cap(title));
    const image = part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null;
    out.push({
      external_id: href[2], url: new URL(unesc(href[1]), base).toString(), title, brand: make ? cap(make) : sp.brand, model: sp.model, price, currency: 'EUR',
      km: kmOf(kmT), year: yearT ? Number(yearT) : null, fuel: fuel ? cap(fuel) : null, gearbox: gearboxOf(box), plate: null, vin: null, body: null,
      image: image && !/noimage/i.test(image) ? new URL(unesc(image), base).toString() : null, listed_at: null,
      // Le site garde les voitures vendues dans la liste, prix remplacé par « Vendue » (13 sur 22 le 27/11).
      status: /class="sold-text"/.test(part) ? 'sold' : price == null ? 'price_on_request' : null, power_ch: powerFromText(rest),
    });
  }
  return out;
}
async function scrapeCarSpecs(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  for (const v of parseCarSpecs(firstHtml, url)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); }
  return { provider: 'carspecs', total: out.length, declared: null, vehicles: out, pages: 1, warnings: [] };
}
// ── bee2link (France, 30/11 : GEMY Automobiles, 28 sites Peugeot / Citroën / DS) : site Next.js « webapp4you / Bee2Link »,
//    page « résultats » (« "pageType":"CAR_RESULT" ») sans voiture dans le HTML ; la page interroge l'API GraphQL publique
//    du site (POST « /graphql », requête « searchVehicles », SANS jeton ni clé — le jeton n'existe que pour un client
//    connecté à son espace). Le filtre vient de la page elle-même (catégories « USED », « DISPLAY », types de véhicules,
//    domaine du site) ; 100 voitures par requête (la page en demande 17). Fiche : « /vehicules/occasion/<n°>-<modèle>-<version> ».
export const BEE2LINK_QUERY = 'query searchVehicles($pagination: PaginatedQuery, $filter: VehicleSearchFilter, $domain: String) { searchVehicle(pagination: $pagination, filter: $filter, domain: $domain) { vehicles { id bee2linkId type price energy transmission registrationDate mileage brand model1 model2 groupModel2 version finish releaseYear sellCategory photos { url template } } total } }';
export function bee2linkBody(domain: string, sellCategory: string[], type: string[], offset: number, limit: number): string {
  return JSON.stringify({ operationName: 'searchVehicles', query: BEE2LINK_QUERY, variables: {
    filter: { ...(sellCategory.length ? { sellCategory } : {}), ...(type.length ? { type } : {}), carDealerDomain: domain }, pagination: { offset, limit }, domain } });
}
const B2L_ENERGY: Record<string, string> = { UNLEADED: 'Essence', PETROL: 'Essence', DIESEL: 'Diesel', ELECTRIC: 'Électrique', HYBRID: 'Hybride', PLUGIN_HYBRID: 'Hybride rechargeable', PLUG_IN_HYBRID: 'Hybride rechargeable', LPG: 'GPL', CNG: 'GNV', HYDROGEN: 'Hydrogène' };
export function bee2linkVehicle(it: Record<string, any>, origin: string): DealerVehicle | null { // eslint-disable-line @typescript-eslint/no-explicit-any
  const id = String(it?.bee2linkId ?? it?.id ?? '').trim();
  if (!id) return null;
  const str = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
  const cap = (t: string) => t.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase());
  // Marques en capitales dans l'API : sigles gardés (DS, BMW, MG, BYD, KGM), Citroën avec son tréma.
  const rawBrand = str(it.brand);
  const brand = !rawBrand ? null : /^citro[eë]n$/i.test(rawBrand) ? 'Citroën' : rawBrand.length <= 3 ? rawBrand.toUpperCase() : cap(rawBrand);
  // Modèles en capitales : mots de 4 lettres ou plus remis en minuscules (« C3 AIRCROSS » → « C3 Aircross »), sigles et
  // chiffres gardés (« DS 7 », « CLIO V » → « Clio V »).
  const modelRaw = str(it.model2) || str(it.groupModel2) || str(it.model1);
  const model = modelRaw.replace(/\p{Lu}{4,}/gu, (w) => w[0] + w.slice(1).toLowerCase());
  const version = str(it.version), finish = str(it.finish);
  const price = priceOrNull(it.price);
  const reg = str(it.registrationDate);
  const box = str(it.transmission);
  const photos = Array.isArray(it.photos) ? it.photos as Array<{ url?: string; template?: string | null }> : [];
  const photo = photos.find((x) => x?.template === '2') ?? photos.find((x) => x?.template === '1') ?? photos[0];
  const display = str(it.sellCategory) === 'DISPLAY';
  return {
    external_id: id, url: `${origin}/vehicules/occasion/${id}-${encodeURIComponent(`${modelRaw}-${version}`)}`,
    title: [brand && !model.toLowerCase().startsWith(`${brand.toLowerCase()} `) ? brand : null, model || null, version, finish && !version.toLowerCase().includes(finish.toLowerCase()) ? finish : null].filter(Boolean).join(' ') + (display ? ' · démonstration' : ''),
    brand, model: model || null, price, currency: 'EUR', km: num(it.mileage),
    year: /^\d{4}-/.test(reg) ? Number(reg.slice(0, 4)) : num(it.releaseYear), fuel: B2L_ENERGY[str(it.energy)] ?? (str(it.energy) || null),
    gearbox: box === 'MANUAL' ? 'Manuelle' : /AUTO|SEQUENTIAL|ROBOT|CVT|DCT/.test(box) ? 'Automatique' : gearboxOfVersion(version),
    plate: null, vin: null, body: str(it.sellCategory) === 'NEW' ? 'neuve' : null, image: typeof photo?.url === 'string' ? photo.url : null,
    listed_at: null, status: price == null ? 'price_on_request' : null, power_ch: powerFromText(version),
  };
}
async function scrapeBee2link(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  let next: any = null; // eslint-disable-line @typescript-eslint/no-explicit-any
  try { next = JSON.parse(firstHtml.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? 'null'); } catch { /* illisible : défauts ci-dessous */ }
  const props = next?.props?.pageProps ?? {};
  const domain = String(props?.websiteVariables?.baseDomain ?? new URL(url).hostname);
  // Le composant « résultats de recherche » de la page porte son propre filtre (catégories de vente, types de véhicules).
  const comps = (props?.pageData?.template?.sections ?? []).flatMap((s: any) => (s?.columns ?? []).flatMap((c: any) => c?.components ?? [])); // eslint-disable-line @typescript-eslint/no-explicit-any
  const res = comps.find((c: any) => c?.type === 'SEARCH_RESULTS')?.data?.result ?? {}; // eslint-disable-line @typescript-eslint/no-explicit-any
  const sellCategory: string[] = Array.isArray(res.vehicleSellCategories) && res.vehicleSellCategories.length ? res.vehicleSellCategories : ['USED'];
  const type: string[] = Array.isArray(res.vehicleTypes) ? res.vehicleTypes : [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  let declared: number | null = null;
  let pages = 1;
  const LIMIT = 100;
  for (let offset = 0; offset < 6000; offset += LIMIT) {
    const r = await getTextPatient(`${origin}/graphql`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', referer: url }, body: bee2linkBody(domain, sellCategory, type, offset, LIMIT) });
    pages++;
    if (r.status !== 200) { warnings.push(`API du site : HTTP ${r.status}`); break; }
    let d: any; // eslint-disable-line @typescript-eslint/no-explicit-any
    try { d = JSON.parse(r.text); } catch { warnings.push('API du site : réponse illisible'); break; }
    if (Array.isArray(d?.errors) && d.errors.length) { warnings.push(`API du site : ${String(d.errors[0]?.message ?? 'erreur').slice(0, 120)}`); break; }
    const sv = d?.data?.searchVehicle;
    if (declared == null) declared = num(sv?.total);
    const items = Array.isArray(sv?.vehicles) ? sv.vehicles : [];
    for (const it of items) { const v = bee2linkVehicle(it, origin); if (v && !seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); } }
    if (items.length < LIMIT || (declared != null && out.length >= declared)) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'bee2link', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}
// ── ponukacms (Slovaquie, 30/11 : FINAL-CD, Peugeot / Citroën / DS / Opel, 7 sites) : site maison, 12 cartes par page dans
//    le HTML, pages suivantes par l'adresse « ?s=N » (la page s'en sert elle-même pour l'historique), total « <span
//    id="cars_count"> 38 vozidiel</span> ». Carte : titre, « Automat » si automatique, « / 500 km / 8/2026 / 96 kW / 130 PS /
//    Diesel / Prievidza » (km, 1re immatriculation, puissance, énergie, site), prix TTC « s DPH » ; « Možný odpočet DPH » = TVA
//    récupérable. La boîte manuelle n'est pas écrite : laissée inconnue, sauf si la version la dit.
export function parsePonukaCms(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const raw of html.replace(/<svg[\s\S]*?<\/svg>/g, '').split(/<div class="fc-contwrap /).slice(1)) {
    const part = raw.split(/<div class="fc-contwrap |<\/article>/)[0];
    const href = part.match(/href="([^"]*\/ponuka\/(\d+)-[^"]+)"/);
    if (!href) continue;
    const title = htmlText(part.match(/<h5[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? '');
    const line = part.match(/<p class="mar-b-d5 small">([\s\S]*?)<\/p>/)?.[1] ?? '';
    const auto = /<span class="hb-06">\s*Automat/i.test(line);
    const bits = htmlText(line.replace(/<span[\s\S]*?<\/span>/g, ' ')).split('/').map((t) => t.trim()).filter(Boolean);
    const kmT = bits.find((t) => /\bkm$/i.test(t)) ?? null;
    const first = bits.find((t) => /^\d{1,2}\/\d{4}$/.test(t)) ?? null; // « 8/2026 » : coupé par le split sur « / » → recomposé ci-dessous
    const date = line.match(/(\d{1,2})\/((?:19|20)\d{2})/);
    const ps = bits.find((t) => /\bPS$/i.test(t))?.match(/(\d+)/)?.[1];
    const fuel = bits.find((t) => /benz|naft|diesel|hybrid|elektr|lpg|cng|plug/i.test(t)) ?? null;
    const priceT = part.match(/<span class="bold big[^"]*">([\s\S]*?)<span class="xsmall">\s*s DPH/i)?.[1];
    const price = priceOrNull(htmlText(priceT ?? '').replace(/[^\d]/g, ''));
    const vat = /Možný odpočet DPH/i.test(part);
    const { brand, model } = splitTitle(title);
    const image = part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null;
    out.push({
      external_id: href[2], url: new URL(unesc(href[1]), base).toString(), title: `${title}${vat ? ' · TVA récupérable' : ''}`, brand, model, price, currency: 'EUR',
      km: kmOf(kmT), year: date ? Number(date[2]) : first ? yearOf(first) : null, fuel, gearbox: auto ? 'Automatique' : gearboxOfVersion(title),
      plate: null, vin: null, body: null, image, listed_at: null, status: price == null ? 'price_on_request' : null, power_ch: ps ? Number(ps) : powerFromText(title),
    });
  }
  return out;
}
async function scrapePonukaCms(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const add = (html: string) => { let n = 0; for (const v of parsePonukaCms(html, url)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); n++; } return n; };
  const declared = num(firstHtml.match(/<span id="cars_count">\s*(\d+)/)?.[1]);
  const warnings: string[] = [];
  let pages = 1;
  const perPage = add(firstHtml);
  const cap = declared != null && perPage > 0 ? Math.min(100, Math.ceil(declared / perPage) + 1) : 30;
  for (let p = 2; p <= cap && (declared == null || out.length < declared); p++) {
    await sleep(PAGE_DELAY_MS);
    const u = new URL(url); u.searchParams.set('s', String(p));
    const r = await getTextPatient(u.toString());
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    if (add(r.text) === 0) break;
    pages = p;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'ponukacms', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}
// ── avaggw (Allemagne et Autriche, 30/11 : concessions Opel / Peugeot / Citroën du groupe AVAG — Zschernitz, Hübner,
//    Autohaus Dresden, Auto Center Chemnitz, Wickenhäuser, Nau, Eisner, AV NÖ) : bourse VO commune des sites AVAG (extension
//    TYPO3 « user_avaggwboerse »), cartes « vehicle-box » rendues dans la page, sans jeton. 60 voitures par page avec
//    « user_avaggwboerse_pi1[entries_per_page]=60 » (lien proposé par le site), pages « seite=N », le filtre de site
//    « user_avaggwboerse_pi1[loc]=<n°> » de l'adresse est gardé (un seul site par adresse ; sans filtre : tous les sites de la
//    concession). Total : « 163 Fahrzeuge anzeigen ». Carte : n° (« <a name="v5690689"> »), titre complet (alt de la photo),
//    « Unser Hauspreis » 10.290,-, puis état / km / 1re immatriculation MM/AAAA / kW (PS) / énergie / boîte / couleur.
export function parseAvagGw(html: string, pageUrl: string): DealerVehicle[] {
  const base = html.match(/<base href="([^"]+)"/)?.[1] ?? new URL(pageUrl).origin;
  const root = base.replace(/\/?$/, '/');
  const out: DealerVehicle[] = [];
  for (const raw of html.split(/<div class="[^"]*\bvehicle-box\b[^"]*">/).slice(1)) {
    const part = raw.split(/<div class="[^"]*\bvehicle-box\b[^"]*">/)[0];
    const id = part.match(/<a name="v(\d+)"/)?.[1];
    const href = part.match(/href="([^"?]*\/fahrzeug\/[^"?]+\.html)(?:\?[^"]*)?"/)?.[1]; // pages 2 et suivantes : « ….html?seite=2 »
    if (!id || !href) continue;
    const alt = htmlText(part.match(/<img[^>]+alt="([^"]*)"/)?.[1] ?? '');
    const head = htmlText(part.match(/gwsearchresult-headline">\s*<a[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? '');
    const title = alt.length >= head.length ? alt : head;
    const lis = [...(part.match(/<ul class="vehicle-info">([\s\S]*?)<\/ul>/)?.[1] ?? '').matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => htmlText(m[1])).filter(Boolean);
    const state = lis[0] ?? '';
    const kmT = lis.find((t) => /\bkm$/i.test(t)) ?? null;
    const first = lis.find((t) => /^\d{2}\/\d{4}$/.test(t)) ?? null;
    const ps = lis.find((t) => /\bkW\b/i.test(t))?.match(/\((\d+)\s*PS\)/i)?.[1];
    const box = lis.find((t) => /schalt|automat|getriebe|dsg|cvt/i.test(t)) ?? null;
    const fuel = lis.find((t) => /benzin|diesel|elektr|hybrid|erdgas|autogas|lpg|cng|wasserstoff/i.test(t)) ?? null;
    const price = priceOrNull(part.match(/class="gwsearchresult-price-price">([^<]*)</)?.[1]);
    const { brand, model } = splitTitle(title);
    const img = part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null;
    out.push({
      external_id: id, url: new URL(unesc(href), root).toString(), title, brand, model, price, currency: 'EUR',
      km: kmOf(kmT), year: first ? yearOf(first) : null, fuel, gearbox: gearboxOf(box), plate: null, vin: null,
      body: /^neuwagen$/i.test(state) ? 'neuve' : null, image: img ? new URL(unesc(img), root).toString() : null, listed_at: null,
      status: price == null ? 'price_on_request' : null, power_ch: ps ? Number(ps) : powerFromText(title),
    });
  }
  return out;
}
async function scrapeAvagGw(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const add = (html: string) => { let n = 0; for (const v of parseAvagGw(html, url)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); n++; } return n; };
  const totalOf = (html: string) => num(html.match(/(\d[\d.]*)\s*(?:<[^>]+>\s*)*Fahrzeuge?\s*(?:<[^>]+>\s*)*anzeigen/)?.[1]?.replace(/\./g, ''));
  const warnings: string[] = [];
  // Première page à 60 voitures (la page par défaut en montre 10) : même filtre de site que l'adresse de la fiche.
  const pageUrl = (p: number) => { const u = new URL(url); u.searchParams.set('user_avaggwboerse_pi1[entries_per_page]', '60'); if (p > 1) u.searchParams.set('seite', String(p)); else u.searchParams.delete('seite'); return u.toString(); };
  let first = firstHtml;
  const r1 = await getTextPatient(pageUrl(1));
  if (r1.status === 200) first = r1.text; else warnings.push(`page 1 (60 par page) : HTTP ${r1.status}, page par défaut gardée`);
  const declared = totalOf(first);
  let pages = 1;
  const perPage = add(first);
  const cap = declared != null && perPage > 0 ? Math.min(150, Math.ceil(declared / perPage) + 1) : 50;
  for (let p = 2; p <= cap && (declared == null || out.length < declared); p++) {
    await sleep(PAGE_DELAY_MS);
    const r = await getTextPatient(pageUrl(p));
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    if (add(r.text) === 0) break;
    pages = p;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'avaggw', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}
// ── redsuzuki (Espagne, 30/11 : concessions Suzuki — mini-sites officiels « <concession>.redsuzuki.es » de Suzuki Ibérica,
//    63 mini-sites dont 30 avec des occasions) : toutes les voitures sont dans le HTML de « /vehiculos-ocasion-suzuki » (sans
//    « ?marca= » : toutes marques), sans pagination ; total « <span id="counter">54</span> ». Carte « <div data-marca
//    data-motor data-precio data-km class="vo-item"> » : marque (h2), modèle et version (p), « Combustible: GASOLINA »,
//    « Matriculado: 28/05/2024 », « Kilómetros: 15.500 », « P.V.P. 17.900,00€ », lien « /vehiculos-ocasion-suzuki/<slug> »
//    Le slug (modèle + date d'immatriculation) ne suffit pas : des voitures de flotte identiques le partagent (Romakuruma,
//    30/11 : 54 voitures, 33 slugs) → identifiant « slug-km », numéroté s'il se répète. Une page vide (« counter » 0) est
//    reconnue : 0 voiture, pas un site inconnu. La boîte n'est écrite ni sur la carte ni sur la fiche : lue dans la version
//    (AGS, AUTO, CVT, AT…), sinon inconnue.
const redSuzukiGearbox = (v: string): string | null =>
  /\b(AGS|AUTO|AUT|AUTOM[AÁ]TICO|\d?AT|CVT|DCT|DSG)\b/i.test(v) ? 'Automatique' : /\b(MANUAL|\dMT)\b/i.test(v) ? 'Manuelle' : gearboxOfVersion(v);
export function parseRedSuzuki(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  const seen = new Map<string, number>();
  for (const part of html.split(/<div data-marca="/).slice(1)) {
    const href = part.match(/href="([^"]*\/vehiculos-ocasion-suzuki\/([a-z0-9][a-z0-9-]*))"/i);
    if (!href) continue;
    const brand = hgBrand(htmlText(part.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? '') || (part.match(/^([^"]*)"/)?.[1] ?? ''));
    const line = htmlText(part.match(/<h2[^>]*>[\s\S]*?<\/h2>\s*<p[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '').replace(/\s+/g, ' ').trim();
    const version = line.replace(/\p{Lu}{4,}/gu, (w) => (/^(MHEV|PHEV|FHEV|TDCI|CRDI|TFSI|GTDI|ECVT|ALLGRIP)$/.test(w) ? w : w[0] + w.slice(1).toLowerCase()));
    const title = [brand, version].filter(Boolean).join(' ');
    const field = (label: string) => htmlText(part.match(new RegExp(`${label}:?\\s*</span>\\s*<span[^>]*>([^<]*)<`, 'i'))?.[1] ?? '').trim() || null;
    const fuelRaw = field('Combustible');
    const reg = field('Matriculado');
    const price = priceOrNull(part.match(/data-precio="(\d+)"/)?.[1]);
    const km = num(part.match(/data-km="(\d+)"/)?.[1]) ?? num((field('Kil[oó]metros') ?? '').replace(/\D/g, '') || null);
    const image = part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null;
    const key = `${href[2]}-${km ?? 'x'}`;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    out.push({
      external_id: n === 1 ? key : `${key}-${n}`, url: new URL(unesc(href[1]), base).toString(), title, brand, model: splitTitle(title).model, price, currency: 'EUR',
      km, year: yearOf(reg), fuel: fuelRaw ? fuelRaw.charAt(0) + fuelRaw.slice(1).toLowerCase() : null, gearbox: redSuzukiGearbox(line),
      plate: null, vin: null, body: null, image, listed_at: null, status: price == null ? 'price_on_request' : null, power_ch: powerFromText(line),
    });
  }
  return out;
}
async function scrapeRedSuzuki(url: string, firstHtml: string): Promise<DealerStockResult> {
  const vehicles = parseRedSuzuki(firstHtml, url);
  const declared = num(firstHtml.match(/<span\s+id="counter">\s*(\d+)/)?.[1]);
  const warnings: string[] = [];
  if (declared != null && vehicles.length < declared) warnings.push(`${vehicles.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'redsuzuki', total: declared ?? vehicles.length, declared, vehicles, pages: 1, warnings };
}
// ── infomotori (Italie, 30/11 : Gruppo Farina, concessions Suzuki de Campanie — Pozzuoli, Marcianise ; site ASP.NET) :
//    cartes « <div class="car-item " id="<n°>"> » rendues par le serveur, 6 par page, pages « ?orderby=lastupdatedown&page=N »
//    (liens du paginateur), total dans l'onglet actif « Usate <span class="badge">393</span> ». Carte : « model » (marque +
//    modèle), « version », liste « Carrozzeria / Alimentazione / Chilometraggio / Immatricolazione (7/2023) / Cambio /
//    Potenza (101 CV (74 kW)) », prix final « price final » (le barré est l'ancien prix), plaque « data-plate ».
export function parseInfomotori(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.split(/<div class="car-item " id="/).slice(1)) {
    const id = part.match(/^(\d+)"/)?.[1];
    const href = part.match(/<a href="([^"]*\/ricerca-auto\/[^"]*-(\d+))"/);
    if (!id || !href) continue;
    const head = htmlText(part.match(/<span class="model">([\s\S]*?)<\/span>/)?.[1] ?? '').trim();
    const version = htmlText(part.match(/<span class="version">([\s\S]*?)<\/span>/)?.[1] ?? '').trim();
    const { brand, model } = splitTitle(head);
    const rest = model && version.toLowerCase().startsWith(model.toLowerCase()) ? version : [model, version].filter(Boolean).join(' ');
    const title = [brand, rest].filter(Boolean).join(' ');
    const feat = (label: string) => htmlText(part.match(new RegExp(`<span>${label}</span>([\\s\\S]*?)</span>`, 'i'))?.[1] ?? '').trim() || null;
    const price = priceOrNull(euro(part.match(/class="[^"]*\bprice final\b[^"]*">([\s\S]*?)<small|class="[^"]*\bprice final\b[^"]*">([^<]*)</)?.slice(1).find(Boolean) ?? ''));
    const reg = feat('Immatricolazione');
    const state = htmlText(part.match(/<span class="label-[a-z]+"[^>]*>\s*<span>([^<]*)<\/span>/)?.[1] ?? '').toLowerCase();
    out.push({
      external_id: id, url: new URL(unesc(href[1]), base).toString(), title, brand, model, price, currency: 'EUR',
      km: kmOf(feat('Chilometraggio')), year: yearOf(reg), fuel: feat('Alimentazione'), gearbox: gearboxOf(feat('Cambio')) ?? gearboxOfVersion(version),
      plate: part.match(/data-plate="([A-Z0-9]{5,8})"/)?.[1] ?? null, vin: null, body: /nuov/.test(state) ? 'neuve' : feat('Carrozzeria'),
      image: (() => { const i = part.match(/data-src="([^"]+)"/)?.[1]; return i ? new URL(unesc(i), base).toString() : null; })(),
      listed_at: null, status: price == null ? 'price_on_request' : null, power_ch: powerFromText(feat('Potenza')),
    });
  }
  return out;
}
async function scrapeInfomotori(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const add = (html: string) => { let n = 0; for (const v of parseInfomotori(html, url)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); n++; } return n; };
  const kind = new URL(url).pathname.match(/\/ricerca-auto\/(usate|km0|nuove)/)?.[1] ?? 'usate';
  const declared = num(firstHtml.match(new RegExp(`href="[^"]*/ricerca-auto/${kind}/?"[^>]*>[^<]*<span class="badge">(\\d+)<`))?.[1]);
  const warnings: string[] = [];
  let pages = 1;
  const perPage = add(firstHtml);
  // Lien du paginateur (« …/ricerca-auto/usate?orderby=lastupdatedown&page=2 ») : on garde son adresse, on change le numéro.
  const link = unesc(firstHtml.match(/href="([^"]*\/ricerca-auto\/[a-z0-9]+\?[^"]*\bpage=)\d+"/)?.[1] ?? '');
  const cap = declared != null && perPage > 0 ? Math.min(200, Math.ceil(declared / perPage) + 1) : 100;
  for (let p = 2; link && p <= cap && (declared == null || out.length < declared); p++) {
    await sleep(PAGE_DELAY_MS);
    const r = await getTextPatient(new URL(`${link}${p}`, url).toString());
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    if (add(r.text) === 0) break;
    pages = p;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'infomotori', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}
// ── vcardauto (Italie, 30/11 : Pieffe Auto Group — concessions Suzuki des Abruzzes et des Marches ; site maison) : cartes
//    « <article class="vcard  " data-code="wyy742"> » (classes variables) rendues par le serveur, 20 par page ; pages « /auto/?condizione=usato&
//    pagina=N » (liens du paginateur). Carte : marque (« vcard__make ») + modèle (titre), version, specs « 04/2023 · 45.650 km ·
//    Benzina · Manuale », prix « price__value », site « vcard__where », pastilles « Usato / Km 0 / Nuovo ». Pas de total écrit.
export function parseVcardAuto(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.split(/<article class="vcard\b[^"]*" data-code="/).slice(1)) {
    const code = part.match(/^([a-z0-9]+)"/)?.[1];
    const href = part.match(/<a class="vcard__link" href="([^"]+)"/)?.[1];
    if (!code || !href) continue;
    const brand = htmlText(part.match(/<span class="vcard__make">([\s\S]*?)<\/span>/)?.[1] ?? '').trim() || null;
    const model = htmlText(part.match(/<h3 class="vcard__title">[\s\S]*?<\/span>([\s\S]*?)<\/h3>/)?.[1] ?? '').trim() || null;
    const version = htmlText(part.match(/<p class="vcard__version">([\s\S]*?)<\/p>/)?.[1] ?? '').trim();
    const specs = [...(part.match(/<ul class="vcard__specs">([\s\S]*?)<\/ul>/)?.[1] ?? '').matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => htmlText(m[1]).trim());
    const date = specs.find((t) => /^\d{1,2}\/(?:19|20)\d{2}$/.test(t)) ?? null;
    const kmT = specs.find((t) => /\bkm$/i.test(t)) ?? null;
    const box = specs.find((t) => /manual|automat|sequenzial|robotizzat/i.test(t)) ?? null;
    const fuel = specs.find((t) => t !== date && t !== kmT && t !== box) ?? null;
    const badges = (part.match(/<ul class="badges"[\s\S]*?<\/ul>/)?.[0] ?? '').toLowerCase();
    const price = priceOrNull(euro(htmlText(part.match(/<strong class="price__value">([\s\S]*?)<\/strong>/)?.[1] ?? '')));
    const title = [brand, model, version].filter(Boolean).join(' ');
    const image = part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null;
    out.push({
      external_id: code, url: new URL(unesc(href), base).toString(), title, brand, model, price, currency: 'EUR',
      km: kmOf(kmT), year: yearOf(date), fuel, gearbox: gearboxOf(box) ?? gearboxOfVersion(version),
      plate: null, vin: null, body: /badge--nuov/.test(badges) ? 'neuve' : null, image: image ? new URL(unesc(image), base).toString() : null,
      listed_at: null, status: price == null ? 'price_on_request' : null, power_ch: powerFromText(version),
      location: htmlText(part.match(/<span class="vcard__where">([\s\S]*?)<\/span>/)?.[1] ?? '').trim() || null,
    });
  }
  return out;
}
async function scrapeVcardAuto(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const add = (html: string) => { let n = 0; for (const v of parseVcardAuto(html, url)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); n++; } return n; };
  const warnings: string[] = [];
  let pages = 1;
  add(firstHtml);
  // Paginateur « /auto/?condizione=usato&pagina=12 » : on garde l'adresse, on change le numéro ; dernier numéro = borne.
  const links = [...firstHtml.matchAll(/href="([^"]*(?:[?&]|&amp;)pagina=)(\d+)"/g)];
  const prefix = links[0] ? unesc(links[0][1]) : '';
  const last = Math.min(100, Math.max(0, ...links.map((m) => Number(m[2]))));
  for (let p = 2; prefix && p <= last; p++) {
    await sleep(PAGE_DELAY_MS);
    const r = await getTextPatient(new URL(`${prefix}${p}`, url).toString());
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    if (add(r.text) === 0) break;
    pages = p;
  }
  return { provider: 'vcardauto', total: out.length, declared: null, vehicles: out, pages, warnings };
}
// ── kaiscars (Estonie, 30/11 : Topauto — concessions Suzuki de Tallinn Kristiine et Rocca, Pärnu, Jõhvi ; stock VO commun du
//    groupe) : cartes « <div class="car" onclick="document.location='…/kasutatud-autod?car_id=31518'"> » rendues par le serveur,
//    60 par page, pages « ?page=N » à partir de 0, total « Kokku autosid: 83 ». Carte : titre (h2, marque en tête), ligne
//    « 07.2024, hall metallik, automaat, bensiin, esivedu, odomeetri näit: 55 328 km », prix « newPrice » (« oldPrice » barré).
export function parseKaisCars(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.split(/<div class="car" onclick="document\.location='/).slice(1)) {
    const link = part.match(/^([^']*[?&]car_id=(\d+))'/);
    if (!link) continue;
    const title = htmlText(part.match(/<h2>([\s\S]*?)<\/h2>/)?.[1] ?? '').replace(/\s+/g, ' ').trim();
    const info = htmlText(part.match(/<div class="overalInfo">\s*<div>([\s\S]*?)<\/div>/)?.[1] ?? '').replace(/\s+/g, ' ').trim();
    const bits = info.split(',').map((t) => t.trim());
    const date = info.match(/\b\d{1,2}\.((?:19|20)\d{2})\b/);
    const box = bits.find((t) => /^(automaat|manuaal|poolautomaat)/i.test(t)) ?? null;
    const fuel = bits.find((t) => /bensiin|diisel|h[üu]briid|elekter|gaas|lpg|cng|pistikh/i.test(t)) ?? null;
    const price = priceOrNull(euro(htmlText(part.match(/<div class="newPrice">([\s\S]*?)<\/div>/)?.[1] ?? part.match(/<div class="price[^"]*">([\s\S]*?)<\/div>/)?.[1] ?? '')));
    const { brand, model } = splitTitle(title);
    const image = part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null;
    out.push({
      external_id: link[2], url: new URL(unesc(link[1]), base).toString(), title, brand: hgBrand(brand), model, price, currency: 'EUR',
      km: kmOf(info.match(/(\d[\d\s]*)\s*km/i)?.[0] ?? null), year: date ? Number(date[1]) : null, fuel, gearbox: gearboxOf(box) ?? gearboxOfVersion(title),
      plate: null, vin: null, body: null, image, listed_at: null, status: price == null ? 'price_on_request' : null, power_ch: powerFromText(title),
    });
  }
  return out;
}
async function scrapeKaisCars(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const add = (html: string) => { let n = 0; for (const v of parseKaisCars(html, url)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); n++; } return n; };
  const declared = num(firstHtml.match(/Kokku autosid:\s*(\d+)/)?.[1]);
  const warnings: string[] = [];
  let pages = 1;
  const perPage = add(firstHtml);
  const cap = declared != null && perPage > 0 ? Math.min(50, Math.ceil(declared / perPage)) : 20;
  for (let p = 1; p < cap && (declared == null || out.length < declared); p++) {
    await sleep(PAGE_DELAY_MS);
    const u = new URL(url); u.searchParams.set('page', String(p));
    const r = await getTextPatient(u.toString());
    if (r.status !== 200) { warnings.push(`page ${p + 1} : HTTP ${r.status}`); break; }
    if (add(r.text) === 0) break;
    pages = p + 1;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'kaiscars', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}
// ── bdtcards (Danemark, 30/11 : 28 concessions Suzuki sur « Biltorvet Web » d'AutoIT — extension WordPress
//    « autoit-dealer-tools ») : les 24 premières cartes « vehicleCard » sont dans la page ; les suivantes viennent du bouton
//    « Indlæs flere » : POST {restUrl}autoit-dealer-tools/v1/vehiclesearch/search_paging, corps « action=vehicle_search_paging&
//    currentPage=N&start=24·N&limit=24 » (N = 1, 2… jusqu'à data-amount-of-pages − 1), réponse = chaîne JSON du HTML des cartes.
//    Public, sans clé ni nonce (le script du site fait la même chose) ; robots.txt n'interdit que « ?bdt_actiontype= ».
//    Carte : lien « …/<marque>/<slug>/AD<n°>/ », « make-model », « variant », « Kontantpris » en couronnes, Årgang, KM,
//    Drivmiddel ; étiquettes « Solgt » (vendue), « Fabriksny » (neuve). La boîte n'est écrite que dans la version (« Aut. », CVT…).
export function parseBdtCards(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.split(/<div class="vehicleCard\b/).slice(1)) {
    const href = part.match(/<a href="([^"]*\/(AD\d+)\/?)"/);
    if (!href) continue;
    const head = htmlText(part.match(/<span class="make-model">([\s\S]*?)<\/span>/)?.[1] ?? '').trim();
    const variant = htmlText(part.match(/<span class="variant">([\s\S]*?)<\/span>/)?.[1] ?? '').trim();
    // « vehicleParamValue electricIcon » sur les électriques (30/11).
    const param = (label: string) => htmlText(part.match(new RegExp(`<span class="vehicleParamValue[^"]*">([^<]*)</span>\\s*<span class="vehicleParamLabel">${label}</span>`, 'i'))?.[1] ?? '').trim() || null;
    const labels = [...part.matchAll(/<span class="vehicleLabel ([^"]*)">/g)].map((m) => m[1].toLowerCase());
    const priceT = htmlText(part.match(/<span class="price[^"]*primary-price-card">([\s\S]*?)<\/span>/)?.[1] ?? '');
    const price = priceOrNull(priceT.replace(/[^\d]/g, ''));
    const { brand, model } = splitTitle(head);
    const title = [head, variant].filter(Boolean).join(' ');
    const kmT = param('KM');
    out.push({
      external_id: href[2], url: new URL(unesc(href[1]), base).toString(), title, brand, model, price, currency: 'DKK',
      km: kmT != null ? num(kmT.replace(/[^\d]/g, '')) : null, year: yearOf(param('Årgang')), fuel: param('Drivmiddel'),
      gearbox: /\baut\.?(\s|$)/i.test(variant) ? 'Automatique' : gearboxOfVersion(variant),
      plate: null, vin: null, body: labels.some((l) => /fabriksny/.test(l)) ? 'neuve' : null, image: part.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null,
      listed_at: null, status: labels.some((l) => /solgt/.test(l)) ? 'sold' : labels.some((l) => /reserveret/.test(l)) ? 'reserved' : price == null ? 'price_on_request' : null,
      power_ch: powerFromText(variant),
    });
  }
  return out;
}
async function scrapeBdtCards(url: string, firstHtml: string): Promise<DealerStockResult> {
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const add = (html: string) => { let n = 0; for (const v of parseBdtCards(html, url)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); n++; } return n; };
  add(firstHtml);
  const warnings: string[] = [];
  const btn = firstHtml.match(/<button[^>]*id="paging-button"[^>]*>/)?.[0] ?? '';
  const attr = (k: string) => num(btn.match(new RegExp(`data-${k}="(\\d+)"`))?.[1]);
  const amount = Math.min(60, attr('amount-of-pages') ?? 1), limit = attr('limit') ?? 24;
  const rest = unesc(firstHtml.match(/ajax_config = \{"restUrl":"([^"]+)"/)?.[1]?.replace(/\\\//g, '/') ?? `${new URL(url).origin}/wp-json/`);
  let pages = 1;
  for (let n = attr('current-page') ?? 1; n < amount; n++) {
    await sleep(PAGE_DELAY_MS);
    const body = new URLSearchParams({ action: 'vehicle_search_paging', currentPage: String(n), start: String(n * limit), limit: String(limit) }).toString();
    const r = await getTextPatient(`${rest}autoit-dealer-tools/v1/vehiclesearch/search_paging`, { method: 'POST', body, headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8', accept: 'application/json' } });
    if (r.status !== 200) { warnings.push(`page ${n + 1} : HTTP ${r.status}`); break; }
    let html = '';
    try { html = String(JSON.parse(r.text)); } catch { warnings.push(`page ${n + 1} : réponse illisible`); break; }
    if (add(html) === 0) break;
    pages = n + 1;
  }
  return { provider: 'bdtcards', total: out.length, declared: null, vehicles: out, pages, warnings };
}
// ── rsausedcar (Norvège, 30/11 : RSA BIL — groupe de l'importateur Suzuki, 11 agences) : la page « /brukte-biler » est une
//    appli Next.js sans voiture dans le HTML ; elle lit l'API publique du site, GET /api/usedcar?sort=0&offset=N&hits=24
//    (Accept: application/json ; robots.txt : « Allow: / ») → { documentList: { numberOfHits, documents: [...] } }, données
//    Wayke. Une fiche par agence : la vitrine porte « ?branch=RSA+BIL+Oslo », repris tel quel dans l'appel (sans lui : tout
//    le groupe). ATTENTION, « mileage » est en mil norvégiens (10 km) : le compteur vrai est « odometerReading.value »
//    (unité « Kilometer ») — 30/11 : mileage 9031, odometerReading 90 316 km. Fiche : /brukte-biler/<id>.
interface RsaDoc {
  _id?: string; id?: string; title?: string; salesName?: string; manufacturer?: string; modelSeries?: string; modelYear?: number; price?: number;
  mileage?: number; odometerReading?: { unit?: string; value?: number }; fuelType?: string; gearboxType?: string; registrationNumber?: string;
  status?: string; itemPublished?: string; deductibleVat?: boolean; position?: { city?: string }; branches?: Array<{ name?: string }>;
  featuredImage?: { files?: Array<{ formats?: Array<{ format?: string; url?: string }> }> };
}
export function rsaVehicle(d: RsaDoc, origin: string): DealerVehicle | null {
  const id = d._id ?? d.id;
  if (!id) return null;
  const odo = d.odometerReading;
  const km = odo?.value != null && /kilomet/i.test(odo.unit ?? '') ? num(odo.value) : d.mileage != null ? num(d.mileage * 10) : null;
  const price = priceOrNull(d.price);
  const title = (d.title ?? [d.manufacturer, d.salesName ?? d.modelSeries].filter(Boolean).join(' ')).trim();
  const formats = d.featuredImage?.files?.[0]?.formats ?? [];
  return {
    external_id: id, url: `${origin}/brukte-biler/${id}`, title: `${title}${d.deductibleVat ? ' · TVA récupérable' : ''}`, brand: d.manufacturer ?? null,
    model: d.modelSeries ?? null, price, currency: 'NOK', km, year: num(d.modelYear), fuel: d.fuelType ?? null, gearbox: gearboxOf(d.gearboxType ?? null),
    plate: d.registrationNumber ?? null, vin: null, body: null, image: (formats.find((f) => f.format === '770x514') ?? formats[0])?.url ?? null,
    listed_at: d.itemPublished ? new Date(d.itemPublished).toISOString() : null, location: d.position?.city ?? d.branches?.[0]?.name ?? null,
    status: /sold|solgt/i.test(d.status ?? '') ? 'sold' : /reserv/i.test(d.status ?? '') ? 'reserved' : price == null ? 'price_on_request' : null,
    power_ch: powerFromText(d.salesName ?? title),
  };
}
async function scrapeRsaUsedCar(url: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const branch = u.searchParams.get('branch');
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const warnings: string[] = [];
  let declared: number | null = null, pages = 0;
  for (let offset = 0; offset < 5000; offset += 24) {
    if (offset) await sleep(PAGE_DELAY_MS);
    const q = new URLSearchParams({ sort: '0', offset: String(offset), hits: '24' });
    if (branch) q.set('branch', branch);
    const r = await getTextPatient(`${u.origin}/api/usedcar?${q}`, { headers: { accept: 'application/json' } });
    if (r.status !== 200) { warnings.push(`page ${pages + 1} : HTTP ${r.status}`); break; }
    let j: { documentList?: { numberOfHits?: number; documents?: RsaDoc[] } };
    try { j = JSON.parse(r.text); } catch { warnings.push(`page ${pages + 1} : réponse illisible`); break; }
    declared = num(j.documentList?.numberOfHits) ?? declared;
    const docs = j.documentList?.documents ?? [];
    pages++;
    let n = 0;
    for (const d of docs) { const v = rsaVehicle(d, u.origin); if (v && !seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); n++; } }
    if (n === 0 || (declared != null && out.length >= declared)) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'rsausedcar', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}
// ── initialdatafi (Finlande, 30/11 : Auto Bassadone — Espoo, Turku, Vantaa, Tampere ; groupe de l'importateur Suzuki) : la
//    page « /vaihtoautot » porte TOUT le stock du groupe dans « window.__INITIAL_DATA__ = {…} », clé « products » (765
//    voitures le 30/11 ; Id = immatriculation, Make, ModelSerie, Model (version), ModelUrl, Price, Kilometrage, ModelYear,
//    DrivingForce, Transmission, Location, BodyType, ProductParameters.FirstRegistrationDate). Une seule requête, sans clé ;
//    robots.txt autorise /vaihtoautot. Une fiche par site : la vitrine porte « ?sijainti=<ville> » (paramètre lu par ADA
//    seulement — le site l'ignore et rend tout), les voitures des autres villes sont écartées. Fiche : /vaihtoautot/<ModelUrl>.
interface FiProduct {
  Id?: string; Make?: string; ModelSerie?: string; Model?: string; ModelUrl?: string; Price?: number; Kilometrage?: number; ModelYear?: number;
  DrivingForce?: string; Transmission?: string; Location?: string; BodyType?: string; CoverImage?: string; ProductParameters?: { FirstRegistrationDate?: string };
}
export function parseInitialDataFi(html: string, base: string): DealerVehicle[] {
  const m = html.match(/window\.__INITIAL_DATA__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/);
  if (!m) return [];
  let data: { products?: FiProduct[] };
  try { data = JSON.parse(m[1]); } catch { return []; }
  const origin = new URL(base).origin;
  const out: DealerVehicle[] = [];
  for (const p of data.products ?? []) {
    if (!p.Id) continue;
    const version = (p.Model ?? '').replace(/\s*\/\s*/g, ' / ').replace(/[\s/]+$/, '').trim();
    const title = [p.Make, p.ModelSerie, version].filter(Boolean).join(' ');
    const price = priceOrNull(p.Price);
    const first = p.ProductParameters?.FirstRegistrationDate;
    out.push({
      external_id: p.Id, url: p.ModelUrl ? `${origin}/vaihtoautot/${p.ModelUrl}` : null, title, brand: p.Make ?? null, model: p.ModelSerie ?? null, price, currency: 'EUR',
      km: num(p.Kilometrage), year: num(p.ModelYear) ?? yearOf(first), fuel: p.DrivingForce ?? null, gearbox: /ei tietoa/i.test(p.Transmission ?? '') ? gearboxOfVersion(version) : gearboxOf(p.Transmission ?? null),
      plate: /^[A-ZÅÄÖ]{1,3}-\d{1,3}$/.test(p.Id) ? p.Id : null, vin: null, body: p.BodyType ?? null,
      image: p.CoverImage ? `https://res.cloudinary.com/dpv5wcflq/image/upload/${p.CoverImage}` : null,
      listed_at: null, location: p.Location ?? null, status: price == null ? 'price_on_request' : null, power_ch: powerFromText(version),
    });
  }
  return out;
}
async function scrapeInitialDataFi(url: string, firstHtml: string): Promise<DealerStockResult> {
  const where = (new URL(url).searchParams.get('sijainti') ?? '').trim().toLowerCase();
  const all = parseInitialDataFi(firstHtml, url);
  const vehicles = where ? all.filter((v) => (v.location ?? '').toLowerCase() === where) : all;
  const warnings: string[] = [];
  if (where && !vehicles.length && all.length) warnings.push(`aucune voiture à « ${where} » sur ${all.length} (villes : ${[...new Set(all.map((v) => v.location))].join(', ')})`);
  return { provider: 'initialdatafi', total: vehicles.length, declared: vehicles.length, vehicles, pages: 1, warnings };
}
// ── bytbilap (Suède, 30/11 : concessions Suzuki sur l'« Accesspaket » de Bytbil / Blocket — extension WordPress
//    « triggerfish-bytbil-accesspaket ») : la page porte sa configuration « "apiUrl":"https://<site>/wp-json/accesspackage/v1" » ;
//    GET {apiUrl}/cars rend TOUT le stock en un tableau JSON (title, id, permalink, publishedDate, data.make / model /
//    modelRaw / modelYear / milage / price.value / fuel / gearBox / regNo / isNew / bodyType / enginePower). Sans clé.
//    « milage » est en mil suédois (10 km : le site affiche « 6 533 mil ») ; « enginePower » en kW. Une API hébergée chez
//    « *.accesspaket.bytbilcms.com » n'est PAS lue : son robots.txt interdit tout.
interface BytbilCar {
  id?: string | number; title?: string; permalink?: string; publishedDate?: string;
  data?: { make?: string; model?: string; modelRaw?: string; modelYear?: number; milage?: number | string; price?: { value?: number }; fuel?: string; gearBox?: string;
           regNo?: string; regNoHidden?: boolean; isNew?: boolean; bodyType?: string; enginePower?: number; images?: Array<{ url?: string } | string> };
}
export function bytbilVehicle(c: BytbilCar): DealerVehicle | null {
  const d = c.data ?? {};
  const id = c.id != null ? String(c.id) : null;
  if (!id) return null;
  const price = priceOrNull(d.price?.value);
  const mil = num(d.milage);
  const img = d.images?.[0];
  return {
    external_id: id, url: c.permalink ?? null, title: (c.title ?? [d.make, d.modelRaw ?? d.model].filter(Boolean).join(' ')).trim(), brand: d.make ?? null, model: d.model ?? null,
    price, currency: 'SEK', km: mil != null ? mil * 10 : null, year: num(d.modelYear), fuel: d.fuel ?? null, gearbox: gearboxOf(d.gearBox ?? null) ?? gearboxOfVersion(d.modelRaw),
    plate: d.regNo && !d.regNoHidden ? d.regNo : null, vin: null, body: d.isNew ? 'neuve' : d.bodyType ?? null,
    image: typeof img === 'string' ? img : img?.url ?? null, listed_at: c.publishedDate ? new Date(c.publishedDate).toISOString() : null,
    status: price == null ? 'price_on_request' : null, power_ch: d.enginePower ? Math.round(d.enginePower * 1.36) : powerFromText(d.modelRaw),
  };
}
async function scrapeBytbilAp(url: string, firstHtml: string): Promise<DealerStockResult> {
  const api = unesc(firstHtml.match(/"apiUrl":"(https?:[^"]+accesspackage\\?\/v1)"/)?.[1]?.replace(/\\\//g, '/') ?? '');
  const warnings: string[] = [];
  if (!api) return { provider: 'bytbilap', total: 0, declared: null, vehicles: [], pages: 0, warnings: ['adresse de l\'API introuvable dans la page'] };
  if (/\.bytbilcms\.com$/i.test(new URL(api).hostname)) {
    return { provider: 'bytbilap', total: 0, declared: null, vehicles: [], pages: 0, warnings: [`API hébergée chez ${new URL(api).hostname} : robots.txt interdit tout, non lue`] };
  }
  await sleep(PAGE_DELAY_MS);
  const r = await getTextPatient(`${api}/cars`, { headers: { accept: 'application/json' } });
  if (r.status !== 200) return { provider: 'bytbilap', total: 0, declared: null, vehicles: [], pages: 1, warnings: [`API : HTTP ${r.status}`] };
  let cars: BytbilCar[] = [];
  try { const j = JSON.parse(r.text); cars = Array.isArray(j) ? j : []; } catch { warnings.push('réponse de l\'API illisible'); }
  const vehicles = cars.map(bytbilVehicle).filter((v): v is DealerVehicle => !!v);
  return { provider: 'bytbilap', total: vehicles.length, declared: cars.length, vehicles, pages: 1, warnings };
}
// ── suzukide (Allemagne, 30/11 : « Fahrzeugbörse » officielle des concessions Suzuki — haendler.suzuki.de, 457 portails dont
//    284 avec du stock) : la page « /<concession>/beratung-und-kauf/fahrzeugboerse » est une appli Vue sans voiture dans le HTML ;
//    elle lit l'API publique du même domaine, sans clé ni jeton (robots.txt : tout autorisé) :
//    1) GET /cms/api/delivery/de/GLOBAL/page?url=<adresse de la page> → body.portal.id ;
//    2) GET /cms/api/delivery/car-dealer-info?id=<portal.id> → id (n° de concession Suzuki, 6 chiffres) ;
//    3) POST /cms/api/delivery/vehicle-data {"currentPage":N,"merchantId":"<n°>","makeId":{"selected":["all"]}} → { items (12 par page ; tableau, ou objet
//       indexé à partir de la page 2), filter.results }.
//    Voiture : listingId, offerType (USED, DEMO, PRE_REGISTERED, ANNUAL_REGISTRATION, NEW), make, model, modelVersion, mileage,
//    firstRegistrationDate, primaryFuelTypeId.name, transmission (Manuell / Automatik), power (kW), prices[0].price (TTC,
//    taxDeductible = TVA récupérable). Fiche : <page>?hId=<listingId>, comme le site. Serveur lent (~2 s par appel).
interface SuzukiDeCar {
  listingId?: number | string; offerType?: string; make?: string; model?: string; modelVersion?: string; mileage?: number; firstRegistrationDate?: string;
  fuelCategory?: string; primaryFuelTypeId?: { name?: string }; transmission?: string; power?: number; image?: string; priceOnRequest?: boolean;
  prices?: Array<{ price?: string | number; currency?: string; taxDeductible?: boolean }>;
}
export function suzukiDeVehicle(c: SuzukiDeCar, page: string): DealerVehicle | null {
  if (c.listingId == null) return null;
  const id = String(c.listingId);
  const pr = c.prices?.[0];
  const price = c.priceOnRequest ? null : priceOrNull(pr?.price != null ? Math.round(Number(pr.price)) : null);
  const offer = String(c.offerType ?? '').toUpperCase();
  const tag = offer === 'DEMO' ? ' · démonstration' : offer === 'PRE_REGISTERED' ? ' · immatriculation 0 km' : '';
  const title = [c.make, c.model, c.modelVersion].filter(Boolean).join(' ').trim();
  return {
    external_id: id, url: `${page}?hId=${id}`, title: `${title}${tag}${pr?.taxDeductible ? ' · TVA récupérable' : ''}`, brand: c.make ?? null, model: c.model ?? null,
    price, currency: pr?.currency ?? 'EUR', km: num(c.mileage), year: yearOf(c.firstRegistrationDate), fuel: c.primaryFuelTypeId?.name ?? c.fuelCategory ?? null,
    gearbox: gearboxOf(c.transmission ?? null) ?? gearboxOfVersion(c.modelVersion), plate: null, vin: null, body: offer === 'NEW' ? 'neuve' : null,
    image: c.image ?? null, listed_at: null, status: price == null ? 'price_on_request' : null, power_ch: c.power ? Math.round(c.power * 1.36) : powerFromText(c.modelVersion),
  };
}
async function scrapeSuzukiDe(url: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const page = `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
  const warnings: string[] = [];
  const getJson = async (path: string, init?: RequestInit) => {
    await sleep(PAGE_DELAY_MS);
    const r = await getTextPatient(`${u.origin}${path}`, { ...init, headers: { accept: 'application/json', ...(init?.headers as Record<string, string> | undefined) } });
    if (r.status !== 200) throw new Error(`HTTP ${r.status} sur ${path.split('?')[0]}`);
    return JSON.parse(r.text);
  };
  // Portail sans page « fahrzeugboerse » dans le CMS (30/11 : Gerhards, Helmering — la page répond 404) : le n° de portail se
  // lit sur la racine « /<concession> », l'API des voitures fonctionne quand même.
  const root = `${u.origin}/${u.pathname.split('/').filter(Boolean)[0] ?? ''}`;
  const pageJson = await getJson(`/cms/api/delivery/de/GLOBAL/page?url=${encodeURIComponent(page)}`)
    .catch(() => (root !== page ? getJson(`/cms/api/delivery/de/GLOBAL/page?url=${encodeURIComponent(root)}`) : null));
  const portalId = pageJson?.body?.portal?.id;
  if (portalId == null) throw new Error('portail de la concession introuvable (page inconnue de haendler.suzuki.de)');
  const info = await getJson(`/cms/api/delivery/car-dealer-info?id=${encodeURIComponent(String(portalId))}`);
  const merchantId = info?.id;
  if (!merchantId) throw new Error(`n° de concession introuvable pour le portail ${portalId}`);
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  let declared: number | null = null, pages = 0;
  for (let n = 1; n <= 60; n++) {
    // « makeId: all » : toutes les marques de la concession, pas seulement Suzuki (enquête du 30/11 : 15 → 69 voitures chez 033342).
    const j = await getJson('/cms/api/delivery/vehicle-data', { method: 'POST', body: JSON.stringify({ currentPage: n, merchantId: String(merchantId), makeId: { selected: ['all'] } }), headers: { 'content-type': 'application/json' } });
    declared = num(j?.filter?.results) ?? declared;
    const items: SuzukiDeCar[] = Array.isArray(j?.items) ? j.items : j?.items && typeof j.items === 'object' ? Object.values(j.items) : [];
    pages = n;
    let added = 0;
    for (const c of items) { const v = suzukiDeVehicle(c, page); if (v && !seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); added++; } }
    if (added === 0 || (declared != null && out.length >= declared)) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'suzukide', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}
// ── bytbilhandlare (Suède, 01/12, Channing : « apprends les vitrines en Suède, j'ai l'impression qu'on ne les apprend
//    pas ») : 32 des 41 concessions suédoises de la Carte n'étaient jamais lues. Leur site charge le stock chez
//    « <nom>.accesspaket.bytbilcms.com » (robots.txt : « Disallow: / », jamais lu) ou sur une plateforme sans lecteur
//    (Swapi, Wayke, Frontspace, Nextlease…). Le MÊME stock est publié par la concession sur sa page Bytbil.com
//    « www.bytbil.com/handlare/<nom>-<n°> » (robots.txt de bytbil.com : /handlare et les annonces autorisés ; /api/, /car/
//    interdits, jamais appelés), rendue côté serveur : « <strong>102</strong> fordon », 24 cartes par page, pages
//    « ?DealerIds%5B0%5D=<n°>&…&Page=N » (lien du site réutilisé). Carte : titre « Peugeot 308 1.6 BlueHDi 120hk Automat… »,
//    « 2017 | 12 504 mil | VÄSTERÅS » (mil suédois = 10 km ; lieu = agence), prix TTC « 109 900 kr » (puis « … kr exkl.
//    moms » : HT, ignoré), ancienneté de l'annonce (« Igår », « 3 dagar », « 2 veckor »). Les offres de LEASING
//    (« Operationell leasing », « Privatleasing 7 559 kr/mån ») ne sont pas du stock à vendre : écartées — leur mensualité
//    passerait pour un prix. Boîte et énergie : lues dans le titre seulement quand il les dit (« Automat », « DSG »,
//    « Plug-in Hybrid », « 77.4 kWh », « xDrive20d »…), sinon inconnues. 0 mil = neuve ; « transportbil » = utilitaire.
const bytbilDecode = (s: string) => htmlText(s.replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16))));
/** Boîte dite dans un titre suédois : « Automat », « Aut », « Manuell », sinon les sigles connus (DSG, DCT, CVT, PHEV…). */
export function seTitleGearbox(title: string): string | null {
  if (/\b(automat|automatisk|aut)\b/i.test(title)) return 'Automatique';
  if (/\bmanuell\b/i.test(title)) return 'Manuelle';
  return gearboxOfVersion(title);
}
/** Énergie dite dans un titre (libellés suédois, comme le lecteur bytbilap) : rechargeable, électrique, hybride, diesel,
 *  essence — dans cet ordre (une rechargeable dit aussi « Hybrid » et ses kWh) ; rien de sûr → null. */
export function seTitleFuel(title: string): string | null {
  const t = ` ${title} `;
  if (/\b(plug-?in|phev|laddhybrid|e-?hybrid)\b/i.test(t)) return 'Laddhybrid';
  if (/\d\s?kwh\b/i.test(t) || /\b(elbil|ev\d?|bev|e-?tron|electric|elektrisk|id\.\s?\d)\b/i.test(t)) return 'El';
  if (/\b(hybrid|hev|mhev|elhybrid)\b/i.test(t)) return 'Hybrid';
  if (/\b(diesel|tdi|dci|cdi|crdi|hdi|bluehdi|tdci|d-?4d|multijet|jtdm?|\d{2,3}d|[xs]drive\d{2}d|d[2-5])\b/i.test(t)) return 'Diesel';
  if (/\b(bensin|e?tsi|tfsi|tce|puretech|t-?gdi|thp|multiair|boosterjet|ecoboost|vti|mpi|fsi)\b/i.test(t)) return 'Bensin';
  return null;
}
/** Ancienneté d'une annonce Bytbil (« Idag », « Igår », « 3 dagar », « 1 vecka », « 2 veckor », « 1 månad », « 5 timmar »)
 *  → date de mise en ligne, au jour près (minuit UTC). Libellé inconnu → null. */
export function bytbilAgeDate(label: string, now = Date.now()): string | null {
  const t = label.trim().toLowerCase();
  let days: number | null = null;
  if (/^idag\b/.test(t) || /^\d+\s*(min|minut|minuter|timme|timmar)\b/.test(t)) days = 0;
  else if (/^igår/.test(t)) days = 1;
  else {
    const m = t.match(/^(\d+)\s*(dagar|dag|veckor|vecka|månader|månad|år)/);
    if (m) days = Number(m[1]) * ({ dag: 1, dagar: 1, vecka: 7, veckor: 7, månad: 30, månader: 30, år: 365 } as Record<string, number>)[m[2]];
  }
  if (days == null) return null;
  const d = new Date(now - days * 86_400_000);
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
}
/** Cartes d'une page concessionnaire Bytbil.com. `leasing` : offres de leasing écartées sur cette page. */
export function parseBytbilHandlare(html: string, now = Date.now()): { vehicles: DealerVehicle[]; leasing: number } {
  const vehicles: DealerVehicle[] = [];
  let leasing = 0;
  for (const part of html.split('<li class="result-list-item').slice(1)) {
    const id = part.match(/data-model-id="(\d+)"/)?.[1];
    const a = part.match(/<h3 class="uk-text-truncate car-list-header hidden-small-and-below">\s*<a href="([^"]+)">([\s\S]*?)<\/a>/)
      ?? part.match(/<h3 class="uk-text-truncate car-list-header[^"]*">\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!id || !a) continue;
    const title = bytbilDecode(a[2]);
    const info = bytbilDecode(part.match(/<p class="uk-text-truncate">([\s\S]*?)<\/p>/)?.[1] ?? '').split('|').map((x) => x.trim());
    const priceText = bytbilDecode(part.match(/<span class="price-container">([\s\S]*?)<\/span>\s*<\/div>/)?.[1] ?? '');
    if (/leasing|\/\s*mån|per månad/i.test(`${title} ${priceText}`)) { leasing++; continue; }
    const price = priceOrNull(num(priceText.match(/(\d[\d\s\u00a0]*)\s*kr\b/)?.[1]?.replace(/[\s\u00a0]/g, '')));
    const year = num(info.find((x) => /^(19|20)\d{2}$/.test(x)));
    const milTxt = info.find((x) => /\bmil$/i.test(x));
    const mil = milTxt != null ? num(milTxt.replace(/[^\d]/g, '')) : null;
    const km = mil != null ? mil * 10 : null;
    const place = info.find((x) => x && !/^(19|20)\d{2}$/.test(x) && !/\bmil$/i.test(x)) ?? null;
    const age = bytbilDecode(part.match(/<p class="hidden-small-and-below">\s*([^<]*?)\s*<\/p>/)?.[1] ?? '');
    const img = part.match(/background-image:\s*url\(([^)]+)\)/)?.[1] ?? null;
    const { brand, model } = splitTitle(title);
    const fuel = seTitleFuel(title);
    vehicles.push({
      external_id: id, url: new URL(a[1], 'https://www.bytbil.com').toString(), title, brand, model,
      price, currency: 'SEK', km, year, fuel, gearbox: seTitleGearbox(title) ?? (fuel === 'El' ? 'Automatique' : null), // électrique : sans boîte manuelle
      plate: null, vin: null, body: km === 0 ? 'neuve' : /\/transportbil-/.test(a[1]) ? 'utilitaire' : null,
      image: img, listed_at: age ? bytbilAgeDate(age, now) : null, status: price == null ? 'price_on_request' : null,
      power_ch: powerFromText(title), location: place ? place.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, sp: string, c: string) => sp + c.toUpperCase()) : null,
    });
  }
  return { vehicles, leasing };
}
async function scrapeBytbilHandlare(url: string, firstHtml: string, onProgress?: StockProgress): Promise<DealerStockResult> {
  const declared = num(firstHtml.match(/<span class="number"><strong>([\d\s\u00a0]+)<\/strong> fordon<\/span>/)?.[1]?.replace(/[\s\u00a0]/g, ''));
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  let leasing = 0;
  const add = (html: string) => {
    const r = parseBytbilHandlare(html);
    leasing += r.leasing;
    let n = 0;
    for (const v of r.vehicles) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); n++; }
    return n + r.leasing;
  };
  const warnings: string[] = [];
  let pages = 1;
  const perPage = add(firstHtml);
  // Lien de page du site lui-même (« …?DealerIds%5B0%5D=3408&…&Page=2… ») : on n'y change que le numéro.
  const pager = unesc(firstHtml.match(/href="(\/handlare\/[^"?]+\?[^"]*DealerIds%5B0%5D=\d+[^"]*Page=\d+[^"]*)"/)?.[1] ?? '');
  const lastPage = declared != null && perPage > 0 ? Math.min(MAX_PAGES, Math.ceil(declared / 24)) : 1;
  if (lastPage > 1 && !pager) warnings.push('lien de page introuvable : première page seulement');
  for (let p = 2; pager && p <= lastPage; p++) {
    await sleep(SITE_DELAY_MS);
    const r = await getTextPatient(new URL(pager.replace(/([?&]Page=)\d+/, `$1${p}`), 'https://www.bytbil.com').toString());
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    if (add(r.text) === 0) break;
    pages = p;
    onProgress?.(pages, out.length, lastPage);
  }
  if (leasing) warnings.push(`${leasing} offre(s) de leasing écartée(s) (mensualité, pas un prix de vente)`);
  const forSale = declared != null ? declared - leasing : null;
  if (forSale != null && out.length < forSale) warnings.push(`${out.length} véhicule(s) lu(s) pour ${forSale} annoncé(s)`);
  return { provider: 'bytbilhandlare', total: out.length, declared: forSale, vehicles: out, pages, warnings };
}
/** Libellé ramené à une clé (« Rok výroby » → « rok vyroby ») : sans accents, minuscules. */
const labelKey = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
/** « VÄXJÖ » / « KARLSKRONA » → « Växjö » / « Karlskrona ». */
const placeCase = (t: string | null | undefined): string | null => (t ? t.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, sp: string, c: string) => sp + c.toUpperCase()) : null);

// ── facetwpcars (Tchéquie, 02/12, Channing : « apprends à lire cette vitrine sur la carte https://uhcar.cz/prodej-aut/autobazar/ ») :
//    UH CAR (Hodonín, Staré Město — prospects à acheteurs VO certifiés), WordPress et FacetWP. Les cartes
//    « <article class="car__container"> » sont dans la page, 12 par page ; total et nombre de pages dans « FWP_JSON »
//    (preload_data.settings.pager) ; la page N est rendue par le serveur à l'adresse « ?_paged=N ». Jamais l'API
//    « /wp-json/facetwp/v1/refresh », qui demande le jeton « nonce » de la page. Carte : lien « …-id-<n°>/ », marque et modèle
//    (« car__title »), version (« car__sub-title »), icônes « Rok výroby », « Najeto » (km), « Převodovka », « Palivo », « Výkon »
//    (kW) ; prix « Cena » ou « Cena s DPH » (TVA récupérable) en couronnes tchèques ; « Připravujeme » / « V transportu » = à venir.
export function parseFacetWpCars(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const a of html.match(/<article class="car__container">[\s\S]*?<\/article>/g) ?? []) {
    const href = a.match(/<a class="car" href="([^"]+)"/)?.[1];
    if (!href) continue;
    const id = href.match(/-id-(\d+)\/?$/)?.[1] ?? href.replace(/\/+$/, '').split('/').pop() ?? href;
    const make = htmlText(a.match(/<h2 class="car__title">([\s\S]*?)<\/h2>/)?.[1] ?? '');
    const version = htmlText(a.match(/<div class="car__sub-title">([\s\S]*?)<\/div>/)?.[1] ?? '');
    const icons = new Map<string, string>();
    for (const m of a.matchAll(/alt="([^"]+)"[^>]*>\s*<div class="car__icon-text">([\s\S]*?)<\/div>/g)) icons.set(labelKey(htmlText(m[1])), htmlText(m[2]));
    const labels = [...a.matchAll(/class="floating-label floating-label--([a-z0-9-]+)"/g)].map((m) => m[1]);
    const priceText = htmlText(a.match(/<span class="car__price-text">([\s\S]*?)<\/span>/)?.[1] ?? '');
    const price = priceOrNull(num(htmlText(a.match(/<span class="car__price">([\s\S]*?)<\/span>/)?.[1] ?? '')));
    const vat = /\bs DPH\b/i.test(priceText) || labels.includes('odpocet-dph');
    const kw = num(icons.get('vykon'));
    const { brand, model } = splitTitle(make);
    out.push({
      external_id: id, url: new URL(unesc(href), base).toString(), title: `${[make, version].filter(Boolean).join(' ')}${vat ? ' · TVA récupérable' : ''}`, brand, model,
      price, currency: 'CZK', km: num(icons.get('najeto')), year: num(icons.get('rok vyroby')?.match(/\b(19|20)\d{2}\b/)?.[0]),
      fuel: icons.get('palivo') ?? null, gearbox: gearboxOf(icons.get('prevodovka') ?? null) ?? gearboxOfVersion(version), plate: null, vin: null, body: null,
      image: a.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: labels.some((l) => /^(pripravujeme|v-transportu)$/.test(l)) ? 'expected' : price == null ? 'price_on_request' : null,
      power_ch: kw ? Math.round(kw * 1.36) : powerFromText(version),
    });
  }
  return out;
}
async function scrapeFacetWpCars(url: string, firstHtml: string, onProgress?: StockProgress): Promise<DealerStockResult> {
  const pager = firstHtml.match(/"pager":\{[^{}]*\}/)?.[0] ?? '';
  const declared = num(pager.match(/"total_rows":(\d+)/)?.[1]);
  const lastPage = Math.min(MAX_PAGES, num(pager.match(/"total_pages":(\d+)/)?.[1]) ?? 1);
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const add = (html: string) => { let n = 0; for (const v of parseFacetWpCars(html, url)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); n++; } return n; };
  const warnings: string[] = [];
  let pages = 1;
  add(firstHtml);
  for (let p = 2; p <= lastPage; p++) {
    await sleep(SITE_DELAY_MS);
    const r = await getTextPatient(withParam(url, '_paged', String(p)));
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    if (add(r.text) === 0) { warnings.push(`page ${p} : aucune voiture nouvelle, lecture arrêtée`); break; }
    pages = p;
    onProgress?.(pages, out.length, lastPage);
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'facetwpcars', total: out.length, declared, vehicles: out, pages, warnings };
}

// ── niteacars (Suède, 02/12, Channing : « fais les 5 fiches restantes » — Torvalla Bil, extension WordPress
//    « nitea-cars-in-stock ») : la page ne porte aucune voiture ; son appli Vue lit
//    GET /wp-content/plugins/nitea-cars-in-stock/api/cars/get.php?showAll=true&showType=model&condition=<used|new> — public,
//    sans clé ni jeton ; robots.txt du site n'interdit que /wp-admin/. Réponse : data = toutes les voitures (295 occasions le
//    02/12), filter_data.facilities = les agences. Voiture : ID, post_name, title, brand.slug, facility (agence), price.cash_regular
//    / cash_campaign (prix de campagne quand il est plus bas), specs.model_year / mileage (en mil : × 10, comme le site l'affiche)
//    / fuel_type / gearbox / registration_number, condition, created, meta.exkl_moms (TVA récupérable), meta.bodytype. Fiche :
//    /bilar-i-lager/<marque>/<post_name>. Conditions = celles du bloc de la page (« defaultConditions », ici les occasions) ;
//    une fiche par agence avec le filtre du site lui-même, « ?anlaggningar=<agence>,<agence> ».
interface NiteaCar {
  ID?: number | string; post_name?: string; title?: string; brand?: { name?: string; slug?: string }; facility?: { name?: string; slug?: string };
  price?: { cash_regular?: number; cash_campaign?: number; is_leasing?: boolean }; condition?: string; created?: string;
  specs?: { model?: string; model_year?: string | number; mileage?: number | string; fuel_type?: string; gearbox?: string; registration_number?: string };
  meta?: { bodytype?: string; exkl_moms?: number | string; is_leasing?: string | boolean }; images?: Array<{ url?: string; src?: string }>;
}
export function niteaVehicle(c: NiteaCar, origin: string): DealerVehicle | null {
  if (c.ID == null) return null;
  const sp = c.specs ?? {};
  const regular = priceOrNull(c.price?.cash_regular), campaign = priceOrNull(c.price?.cash_campaign);
  const price = campaign != null && (regular == null || campaign < regular) ? campaign : regular;
  const mil = num(sp.mileage);
  const isNew = c.condition === 'new' || (mil != null && mil < 50); // règle du site : moins de 50 mil = neuve
  const vat = String(c.meta?.exkl_moms ?? '0') === '1';
  const title = (c.title ?? '').replace(/\s+/g, ' ').trim();
  const { brand, model } = splitTitle(title);
  return {
    external_id: String(c.ID), url: c.post_name && c.brand?.slug ? `${origin}/bilar-i-lager/${c.brand.slug}/${c.post_name}` : null,
    title: `${title}${vat ? ' · TVA récupérable' : ''}`, brand: c.brand?.name ?? brand, model: sp.model ?? model,
    price, currency: 'SEK', km: mil != null ? mil * 10 : null, year: num(sp.model_year), fuel: sp.fuel_type ?? null,
    gearbox: gearboxOf(sp.gearbox ?? null) ?? gearboxOfVersion(title), plate: sp.registration_number ?? null, vin: null,
    body: isNew ? 'neuve' : c.meta?.bodytype ?? null, image: c.images?.[0]?.url ?? c.images?.[0]?.src ?? null,
    listed_at: c.created ? new Date(`${c.created.replace(' ', 'T')}Z`).toISOString() : null,
    status: price == null ? 'price_on_request' : null, power_ch: powerFromText(title), location: c.facility?.name ?? null,
  };
}
async function scrapeNiteaCars(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const props = firstHtml.match(/const vueProps = (\{[\s\S]*?\});/)?.[1] ?? '';
  const list = (k: string): string[] => { try { const v = JSON.parse(props.match(new RegExp(`"${k}":(\\[[^\\]]*\\])`))?.[1] ?? '[]'); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } };
  const conditions = list('defaultConditions');
  const facilities = new Set([...(u.searchParams.get('anlaggningar') ?? '').split(','), ...list('defaultFacilitySlugs')].map((x) => x.trim()).filter(Boolean));
  const q = new URLSearchParams({ showAll: 'true', showType: 'model' });
  if (conditions.length === 1) q.set('condition', conditions[0]); else for (const c of conditions) q.append('conditions[]', c);
  await sleep(SITE_DELAY_MS);
  const r = await getTextPatient(`${u.origin}/wp-content/plugins/nitea-cars-in-stock/api/cars/get.php?${q.toString()}`, { headers: { accept: 'application/json' } });
  if (r.status !== 200) return { provider: 'niteacars', total: 0, declared: null, vehicles: [], pages: 1, warnings: [`API : HTTP ${r.status}`] };
  let all: NiteaCar[] = [];
  try { const j = JSON.parse(r.text) as { success?: boolean; data?: NiteaCar[] }; all = Array.isArray(j.data) ? j.data : []; } catch { /* rien */ }
  const cars = facilities.size ? all.filter((c) => facilities.has(c.facility?.slug ?? '')) : all;
  const vehicles = cars.map((c) => niteaVehicle(c, u.origin)).filter((v): v is DealerVehicle => !!v);
  const warnings = facilities.size ? [`agence(s) ${[...facilities].join(', ')} : ${vehicles.length} voitures sur ${all.length} du site`] : [];
  if (!all.length) warnings.push('réponse de l\'API vide ou illisible');
  return { provider: 'niteacars', total: vehicles.length, declared: cars.length, vehicles, pages: 1, warnings };
}

// ── kbcards (Suède, 02/12 : Kronobergs Bilaffär (Växjö, Ljungby) et Laholms Bilaffär — boutique « Frontspace », gabarit « kb ») :
//    les cartes « <a class="kb-card" href="/bilar-i-lager/<année>-<marque>-<modèle>-<n°>"> » sont dans la page, 12 par page ; la
//    suite vient du défilement infini « data-next="?page=N" » (la même page, rendue par le serveur) ; total « <span
//    class="kb-count">251 fordon</span> ». robots.txt interdit /api/, ?q=, ?sort=, ?attr. et les sous-pages « /bilar-i-lager/*/ » :
//    rien de cela n'est lu. Carte : titre, prix « 279 200 SEK », « Årtal », « Mil » (× 10), « Bränsle », « Finns i » (agence) ;
//    boîte lue dans le titre.
export function parseKbCards(html: string, base: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const m of html.matchAll(/<a class="kb-card" href="([^"]+)">([\s\S]*?)<\/a>/g)) {
    const href = unesc(m[1]), c = m[2];
    const id = href.match(/-(\d{5,})\/?$/)?.[1] ?? href.replace(/\/+$/, '').split('/').pop() ?? href;
    const title = htmlText(c.match(/<h2 class="kb-card__title">([\s\S]*?)<\/h2>/)?.[1] ?? '') || unesc(c.match(/data-title="([^"]*)"/)?.[1] ?? '');
    const specs = new Map<string, string>();
    for (const s2 of c.matchAll(/<p class="l">([^<]*)<\/p>\s*<p class="v">([^<]*)<\/p>/g)) specs.set(labelKey(unesc(s2[1])), htmlText(s2[2]));
    // Prix soldé : « kb-price__value is-sale » (234 500), l'ancien barré « kb-price__old » (244 600) n'est pas pris.
    const price = priceOrNull(num(htmlText(c.match(/<p class="kb-price__value(?:\s[^"]*)?">([\s\S]*?)<\/p>/)?.[1] ?? '')));
    const mil = num(specs.get('mil'));
    const badges = [...c.matchAll(/class="kb-card__badge[^"]*"[^>]*>([^<]*)</g)].map((b) => b[1].trim().toLowerCase()).join(' ');
    const fuelRaw = specs.get('bransle') ?? null;
    const { brand, model } = splitTitle(title);
    out.push({
      external_id: id, url: new URL(href, base).toString(), title, brand, model, price, currency: 'SEK', km: mil != null ? mil * 10 : null,
      year: num(specs.get('artal') ?? specs.get('arsmodell')), fuel: fuelRaw ? fuelRaw.charAt(0).toUpperCase() + fuelRaw.slice(1) : null,
      gearbox: gearboxOf(specs.get('vaxellada') ?? null) ?? seTitleGearbox(title), plate: null, vin: null, body: mil === 0 ? 'neuve' : null,
      image: c.match(/<img class="kb-slider__img" src="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: /såld/.test(badges) ? 'sold' : /reserv/.test(badges) ? 'reserved' : price == null ? 'price_on_request' : null,
      power_ch: powerFromText(title), location: specs.get('finns i') ?? null,
    });
  }
  return out;
}
async function scrapeKbCards(url: string, firstHtml: string, onProgress?: StockProgress): Promise<DealerStockResult> {
  const declared = num(firstHtml.match(/<span class="kb-count">([\d\s\u00a0]+) fordon<\/span>/)?.[1]);
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const add = (html: string, base: string) => { let n = 0; for (const v of parseKbCards(html, base)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); n++; } return n; };
  const warnings: string[] = [];
  let pages = 1;
  add(firstHtml, url);
  let next = firstHtml.match(/data-next="([^"]+)"/)?.[1] ?? null;
  let pageUrl = url;
  const lastPage = declared != null ? Math.min(MAX_PAGES, Math.ceil(declared / 12) + 1) : MAX_PAGES;
  while (next && pages < lastPage) {
    pageUrl = new URL(unesc(next), pageUrl).toString();
    await sleep(SITE_DELAY_MS);
    const r = await getTextPatient(pageUrl);
    if (r.status !== 200) { warnings.push(`page ${pages + 1} : HTTP ${r.status}`); break; }
    if (add(r.text, pageUrl) === 0) break;
    pages++;
    onProgress?.(pages, out.length, declared != null ? Math.ceil(declared / 12) : null);
    next = r.text.match(/data-next="([^"]+)"/)?.[1] ?? null;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'kbcards', total: out.length, declared, vehicles: out, pages, warnings };
}

// ── sitevehicles (Suède, 02/12 : Karlskrona Bilcenter — site Next.js d'un éditeur de sites de concession) : TOUT le stock du site
//    est dans la page, dans le flux du serveur « self.__next_f.push([1,"…"]) » : tableau « siteVehicles » (titre, marque,
//    « priceAmount » en couronnes, « mileage » « 13 330 mil » et attributes.mileageKm, année, boîte, énergie, puissance,
//    immatriculation, isNew, isVat, publishedDate, location, vehicleType). La section de la page dit ce qu'elle montre
//    (« vehicleTypes »: ["MC","Car"] sur /bilar) : seuls ces types-là sont gardés — pas les camions et utilitaires des autres pages.
interface SiteVehicle {
  id?: string | number; href?: string; title?: string; brand?: string; year?: string | number; mileage?: string; price?: string; priceAmount?: number | null;
  isLeasing?: boolean; isNew?: boolean; isVat?: boolean; location?: string; registrationNumber?: string; gearBox?: string; fuel?: string; enginePower?: string;
  bodyType?: string; vehicleType?: string; imageSrc?: string; publishedDate?: string; sourceDealerCode?: string | null;
  attributes?: { hp?: number | null; mileageKm?: number | null; year?: number | null; priceSek?: number | null; totalWeightKg?: number | null };
}
/** UTILITAIRE LÉGER (04/12, Channing : « ajoute les utilitaires » — Karlskrona Bilcenter : sur 185 « véhicules de transport »,
 *  152 camions (Volvo FH / FM, Scania, Iveco 7,2 t…) et une trentaine de remorques, bennes et grues ; 3 utilitaires de 3,5 t).
 *  Gardé : 3,5 t au plus quand le poids est connu ; sinon un modèle d'utilitaire connu (Transit, Sprinter, Daily 35…). Écarté :
 *  tracteur, porteur, remorque, carrosserie seule — et, dans le doute, un titre qui ne dit pas un utilitaire. */
const HEAVY_TRUCK = /\b(FH|FM|FMX|FL|FE)\d*\b|\b(Scania|DAF|Actros|Arocs|Atego|Axor|TGX|TGS|TGM|TGL)\b|\b[468]x[246]\b|dragbil|lastväxlar|tippkärra|tippvagn|kranflak|kranbil|maskinflak|schaktflak|containerjigg|kranskopa|axlad|släp|trailer|påhängsvagn|garagebärgare/i;
const LIGHT_VAN = /\b(Transit|Tourneo|Transporter|Crafter|Caddy|Multivan|Sprinter|Vito|Citan|Doblo|Ducato|Fiorino|Scudo|Talento|Master|Trafic|Kangoo|Boxer|Partner|Expert|Jumper|Jumpy|Berlingo|Proace|Hiace|Vivaro|Movano|Combo|NV200|NV300|NV400|Primastar|Interstar|Townstar|eDeliver|Deliver|Daily)\b/i;
export function isLightCommercial(title: string, weightKg?: number | null): boolean {
  if (weightKg != null && weightKg > 0) return weightKg <= 3500;
  const daily = title.match(/\bDaily\s+(\d{2})[A-Z]/i);
  if (daily) return Number(daily[1]) <= 35; // « 35S14 » = 3,5 t ; « 72C18 » = 7,2 t
  if (HEAVY_TRUCK.test(title)) return false;
  return LIGHT_VAN.test(title);
}
/** Flux Next.js d'une page (chaînes de « self.__next_f.push([1,"…"]) » mises bout à bout). */
export function nextFlight(html: string): string {
  let out = '';
  for (const m of html.matchAll(/self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g)) {
    try { const a = JSON.parse(m[1]) as unknown[]; if (typeof a[1] === 'string') out += a[1]; } catch { /* morceau non JSON */ }
  }
  return out;
}
/** Tableaux JSON qui suivent « "<clé>":[ » dans un texte (crochets comptés, chaînes respectées). */
function jsonArraysAfter(text: string, key: string): unknown[][] {
  const out: unknown[][] = [];
  for (const m of text.matchAll(new RegExp(`"${key}":\\[`, 'g'))) {
    const i = (m.index ?? 0) + m[0].length - 1;
    let depth = 0, inStr = false, esc = false;
    for (let j = i; j < text.length; j++) {
      const ch = text[j];
      if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') inStr = true;
      else if (ch === '[') depth++;
      else if (ch === ']' && --depth === 0) { try { out.push(JSON.parse(text.slice(i, j + 1)) as unknown[]); } catch { /* illisible */ } break; }
    }
  }
  return out;
}
export function parseSiteVehicles(html: string, url: string): { vehicles: DealerVehicle[]; kept: string[]; total: number; heavy: number } {
  const flight = nextFlight(html);
  const arrays = jsonArraysAfter(flight, 'siteVehicles').filter((a) => a.length && typeof a[0] === 'object' && a[0] !== null && 'priceAmount' in (a[0] as object));
  const all = (arrays.sort((x, y) => y.length - x.length)[0] ?? []) as SiteVehicle[];
  let kept: string[] = [], dealers: string[] = [];
  try { kept = JSON.parse(flight.match(/"vehicleTypes":(\[[^\]]*\])/)?.[1] ?? '[]') as string[]; } catch { kept = []; }
  // La section peut aussi se limiter à un vendeur source (04/12 : /lastbilar = « mellstorsas-tf » seulement).
  try { dealers = JSON.parse(flight.match(/"sourceDealerCodes":(\[[^\]]*\])/)?.[1] ?? '[]') as string[]; } catch { dealers = []; }
  const origin = new URL(url).origin;
  const vehicles: DealerVehicle[] = [];
  let heavy = 0;
  for (const x of all) {
    if (x.id == null || (kept.length && !kept.includes(String(x.vehicleType)))) continue;
    if (dealers.length && !dealers.includes(String(x.sourceDealerCode ?? ''))) continue;
    if (x.isLeasing && !x.priceAmount) continue; // mensualité seule : pas un prix de vente
    const title = (x.title ?? '').replace(/\s+/g, ' ').trim();
    if (x.vehicleType === 'TransportVehicle' && !isLightCommercial(title, x.attributes?.totalWeightKg)) { heavy++; continue; }
    const price = priceOrNull(x.priceAmount ?? x.attributes?.priceSek);
    const km = x.attributes?.mileageKm ?? (x.mileage ? (num(x.mileage) ?? 0) * 10 || null : null);
    vehicles.push({
      external_id: String(x.id), url: x.href ? `${origin}${x.href}` : null, title: `${title}${x.isVat ? ' · TVA récupérable' : ''}`,
      brand: x.brand ?? splitTitle(title).brand, model: splitTitle(title).model, price, currency: 'SEK', km,
      year: num(x.attributes?.year ?? x.year), fuel: x.fuel || null, gearbox: gearboxOf(x.gearBox || null) ?? seTitleGearbox(title),
      plate: x.registrationNumber || null, vin: null, body: x.isNew ? 'neuve' : x.vehicleType === 'TransportVehicle' ? 'utilitaire' : x.vehicleType === 'Camper' ? 'camping-car' : x.bodyType || null,
      image: x.imageSrc ?? null, listed_at: x.publishedDate ? new Date(x.publishedDate).toISOString() : null,
      status: price == null ? 'price_on_request' : null, power_ch: x.attributes?.hp ?? powerFromText(x.enginePower ?? title), location: placeCase(x.location),
    });
  }
  return { vehicles, kept, total: all.length, heavy };
}
function scrapeSiteVehicles(url: string, firstHtml: string): DealerStockResult {
  const r = parseSiteVehicles(firstHtml, url);
  const warnings = r.kept.length ? [`page limitée aux types ${r.kept.join(', ')} : ${r.vehicles.length} véhicules sur ${r.total} du site`] : [];
  if (r.heavy) warnings.push(`${r.heavy} poids lourd(s), remorque(s) ou carrosserie(s) écarté(s) : seuls les utilitaires légers (3,5 t au plus) sont pris`);
  if (!r.total) warnings.push('tableau « siteVehicles » introuvable dans la page');
  return { provider: 'sitevehicles', total: r.vehicles.length, declared: r.vehicles.length, vehicles: r.vehicles, pages: 1, warnings };
}
// ── suzukinl (concessions Suzuki des Pays-Bas, 27/11) : la page « occasions » d'une concession sur suzuki.nl
//    (« /auto/dealers/<n°>/<nom>/occasions/ ») porte un composant « Occasion » avec l'adresse de l'API publique de Suzuki
//    (data-prop-occasion-api-url, POST JSON sans clé ni jeton) et le n° de la concession (data-prop-dealer). Corps :
//    { facets: { ClientId: { values: [n°] } }, limit, sort, start } → { count, items[] } ; chaque voiture : id.carId, brand,
//    model, type (version), fuelTypeName, transmissionName, mileage, year, priceOnline, taxDeductible, licensePlate, vin,
//    specifications.powerHp, isSold, isNew, createdDate. Fiche : « /auto/occasions/<carId>/ » (lien des cartes de la page).
//    Un seul lecteur pour toutes les concessions Suzuki néerlandaises dont le site propre n'est pas lisible.
export function suzukiNlVehicle(it: Record<string, any>): DealerVehicle | null { // eslint-disable-line @typescript-eslint/no-explicit-any
  const id = String(it?.id?.carId ?? '').trim();
  if (!id) return null;
  const str = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
  const base = [str(it.brand), str(it.model), str(it.type)].filter(Boolean).join(' ');
  const price = priceOrNull(it.priceOnline) ?? priceOrNull(it.price);
  return {
    external_id: id, url: `https://www.suzuki.nl/auto/occasions/${id}/`, title: `${base}${it.taxDeductible === true ? ' · TVA récupérable' : ''}`,
    brand: str(it.brand) || null, model: str(it.model) || null, price, currency: 'EUR',
    km: num(it.mileage), year: num(it.year), fuel: str(it.fuelTypeName) || null, gearbox: gearboxOf(str(it.transmissionName) || null),
    plate: str(it.licensePlate) || null, vin: str(it.vin) || null, body: it.isNew === true ? 'neuve' : null,
    image: Array.isArray(it.imageUrls) && typeof it.imageUrls[0] === 'string' ? it.imageUrls[0] : null,
    listed_at: str(it.createdDate) ? new Date(str(it.createdDate)).toISOString() : null,
    status: it.isSold === true ? 'sold' : it.isReserved === true ? 'reserved' : price == null ? 'price_on_request' : null,
    power_ch: num(it?.specifications?.powerHp) ?? powerFromText(str(it.type)),
  };
}
async function scrapeSuzukiNl(url: string, firstHtml: string): Promise<DealerStockResult> {
  const dealer = firstHtml.match(/data-prop-dealer="(\d+)"/)?.[1];
  const api = unesc(firstHtml.match(/data-prop-occasion-api-url="([^"]+)"/)?.[1] ?? '');
  if (!dealer || !/^https:\/\/api\.prd\.suzuki\.nl\//.test(api)) return { provider: 'suzukinl', total: null, declared: null, vehicles: [], pages: 1, warnings: ['n° de concession ou adresse de l\'API absents de la page'] };
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const warnings: string[] = [];
  let declared: number | null = null;
  let pages = 1;
  const LIMIT = 100;
  for (let start = 0; start < 5000; start += LIMIT) {
    const body = JSON.stringify({ facets: { ClientId: { values: [dealer] } }, limit: LIMIT, sort: 'price-asc', start });
    const r = await getTextPatient(api, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', referer: url }, body });
    pages++;
    if (r.status !== 200) { warnings.push(`API Suzuki : HTTP ${r.status}`); break; }
    let d: { count?: number; items?: Array<Record<string, unknown>> };
    try { d = JSON.parse(r.text); } catch { warnings.push('API Suzuki : réponse illisible'); break; }
    if (declared == null) declared = num(d.count);
    const items = Array.isArray(d.items) ? d.items : [];
    for (const it of items) { const v = suzukiNlVehicle(it); if (v && !seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); } }
    if (items.length < LIMIT || (declared != null && out.length >= declared)) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'suzukinl', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}
// ── bilinfo (Danemark, 25/11 : Meiniche, Holstebro, et Procar, Køge — partenaires BMW) : stock au format Bilinfo (la base
//    des annonces danoises), soit dans le module « Brugtbilsmodulet » (la page de la vitrine charge « /bbm/<guid>.js », puis
//    « /bbm/bbm.app.js?guid=<guid> », qui porte « $scope.data = {"ApiVersion":"3","Vehicles":[…]} »), soit écrit dans la
//    page (« vehiclesArr=[{…}] », WordPress de Procar). Chaque voiture : Id, Make, Model, Variant, Price, PriceType
//    (RetailPrice ; Leasing = pas de prix de vente ; RetailPriceWithoutTax = hors TVA), Mileage, Year, Propellant
//    (+ SecondaryPropellant), GearType A / M, Effect (ch), Vin, Pictures, CreatedDate « 02-12-2025 10:58:45 ».
export function bilinfoList(text: string): Array<Record<string, unknown>> {
  const at = (re: RegExp, field: string | null): Array<Record<string, unknown>> => {
    const m = re.exec(text);
    if (!m) return [];
    const start = m.index + m[0].length - 1;
    const end = jsMatch(text, start);
    if (end < 0) return [];
    try { const d = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown> | unknown[]; const list = field ? (d as Record<string, unknown>)[field] : d; return Array.isArray(list) ? (list as Array<Record<string, unknown>>) : []; } catch { return []; }
  };
  const fromModule = at(/\$scope\.data\s*=\s*\{(?="ApiVersion")/, 'Vehicles');
  return fromModule.length ? fromModule : at(/vehiclesArr\s*=\s*\[(?=\{"Id":)/, null);
}
export function bilinfoVehicle(c: Record<string, unknown>, origin: string, listUrl: string, detailLinks = false): DealerVehicle | null {
  const str = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : typeof v === 'number' ? String(v) : '');
  const id = str(c.Id);
  if (!id) return null;
  const priceType = str(c.PriceType);
  const price = /leasing/i.test(priceType) ? null : priceOrNull(str(c.Price)) ?? priceOrNull(str(c.CashPrice));
  const created = str(c.CreatedDate).match(/^(\d{2})-(\d{2})-(\d{4})[ T](\d{2}):(\d{2})/);
  const fuel = [str(c.Propellant), str(c.SecondaryPropellant)].filter(Boolean).join(' / ') || null;
  const pics = Array.isArray(c.Pictures) ? (c.Pictures as unknown[]) : [];
  const source = str(c.VehicleSourceId);
  const title = [str(c.Make), str(c.Model), str(c.Variant)].filter(Boolean).join(' ');
  return {
    external_id: id,
    // Fiche d'une voiture : « /bil-detaljer?id=<VehicleSourceId> » quand la page en porte les liens (Procar) ; sinon la liste.
    url: detailLinks && source ? `${origin}/bil-detaljer?id=${encodeURIComponent(source)}` : `${listUrl.split('#')[0]}#${id}`,
    title: `${title}${/WithoutTax/i.test(priceType) ? ' · prix hors TVA' : ''}`, brand: str(c.Make) || null, model: str(c.Model) || null,
    price, currency: 'DKK', km: num(str(c.Mileage)), year: num(str(c.Year)), fuel,
    gearbox: str(c.GearType) === 'A' ? 'Automatique' : str(c.GearType) === 'M' ? 'Manuelle' : gearboxOfVersion(title),
    plate: null, vin: str(c.Vin) || null, body: /varebil|van/i.test(str(c.Type)) ? 'utilitaire' : /^true$/i.test(str(c.New)) ? 'neuve' : null,
    image: typeof pics[0] === 'string' ? (pics[0] as string) : null,
    listed_at: created ? `${created[3]}-${created[2]}-${created[1]}T${created[4]}:${created[5]}:00` : null,
    // « SoldAge » : jours depuis la vente ; -1 = pas vendue (26/11, Meiniche : les 14 voitures du module portent -1).
    status: (str(c.SoldAge) !== '' && Number(str(c.SoldAge)) >= 0) || c.DeletedDate != null ? 'sold' : price == null ? 'price_on_request' : null, power_ch: num(str(c.Effect)),
  };
}
async function scrapeBilinfo(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  let list = bilinfoList(firstHtml);
  const detailLinks = list.length > 0 && /\/bil-detaljer\?id=/.test(firstHtml);
  let pages = 1;
  if (!list.length) {
    const src = firstHtml.match(/id="usedcarsmodule"\s+src="([^"]*\/bbm\/([0-9a-f-]{36})\.js)"/i);
    if (!src) return { provider: 'bilinfo', total: null, declared: null, vehicles: [], pages: 1, warnings: ['ni « vehiclesArr » ni module « usedcarsmodule » dans la page'] };
    const app = new URL(`/bbm/bbm.app.js?guid=${src[2]}`, new URL(src[1], url)).toString();
    const r = await getTextPatient(app, { headers: { referer: url } });
    pages++;
    if (r.status !== 200) return { provider: 'bilinfo', total: null, declared: null, vehicles: [], pages, warnings: [`module Brugtbilsmodulet : HTTP ${r.status}`] };
    list = bilinfoList(r.text);
  }
  // UNE VOITURE, DEUX ANNONCES (Procar, 25/11 : la même BMW M240i en leasing et à la vente hors TVA, même VehicleSourceId) :
  // comptée une fois, sous l'annonce qui a un prix de vente (à égalité, le plus petit numéro).
  const byCar = new Map<string, DealerVehicle>();
  for (const c of list) {
    const v = bilinfoVehicle(c, origin, url, detailLinks);
    if (!v) continue;
    const key = String(c.VehicleSourceId ?? '').trim() || v.external_id;
    const prev = byCar.get(key);
    if (!prev || (prev.price == null && v.price != null) || ((prev.price == null) === (v.price == null) && v.external_id < prev.external_id)) byCar.set(key, v);
  }
  const vehicles = [...byCar.values()];
  const warnings = vehicles.length ? [] : ['liste Bilinfo vide ou illisible'];
  if (list.length > vehicles.length) warnings.push(`${list.length - vehicles.length} annonce(s) en double (même voiture, autre forme de vente) : comptée(s) une fois`);
  const noPrice = vehicles.filter((v) => v.price == null).length;
  if (noPrice) warnings.push(`${noPrice} voiture(s) sans prix de vente (proposée(s) seulement en leasing, ou prix non publié)`);
  return { provider: 'bilinfo', total: vehicles.length, declared: vehicles.length, vehicles, pages, warnings };
}
// ── carclicked (Sand-Jensen Automobiler, Silkeborg, Danemark, 25/11 : partenaire BMW) : page « /bilsoegning/ » (ASP.NET,
//    Alpine) — 48 cartes par page « <a data-event="carClicked" data-url="<slug>-<id>" href="/bilsoegning/<slug>-<id>"> » :
//    marque (« tagline »), titre h3 (« BMW M5 4,4 Touring xDrive aut. »), prix « 1.849.900 kr. », et en microdonnées
//    modelDate (année), mileageFromOdometer (km), fuelType (« El », « Benzin / El »). « Viser 1–48 af 117 biler » = total.
//    Les liens de page (« Gå til side N ») portent le filtre de la page (sans les utilitaires) : on les suit tels quels.
const hexDecode = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
export function parseCarClicked(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.split(/<a data-event="carClicked"/).slice(1)) {
    const card = part.split('</article>')[0];
    const href = card.match(/\shref="([^"]+)"/)?.[1];
    const slug = card.match(/data-url="([^"]+)"/)?.[1] ?? href?.split('/').filter(Boolean).pop();
    if (!href || !slug) continue;
    const title = htmlText(hexDecode(card.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? ''));
    const tagline = htmlText(hexDecode(card.match(/class="tagline">([^<]*)</)?.[1] ?? ''));
    const { brand, model } = splitTitle(title);
    const price = priceOrNull((card.match(/display-x-small[^>]*>\s*([\d.]+)\s*kr\./)?.[1] ?? '').replace(/\./g, ''));
    const tags = htmlText(hexDecode([...card.split(/carTileSwiper/)[0].matchAll(/<p>([^<]*)<\/p>/g)].map((t) => t[1]).join(' ')));
    out.push({
      external_id: slug.split('-').pop() || slug, url: new URL(hexDecode(href).replace(/&amp;/g, '&'), origin).toString(), title,
      brand: tagline || brand, model, price, currency: 'DKK',
      km: num(card.match(/itemprop="value">\s*(\d+)\s*</)?.[1]), year: yearOf(card.match(/itemprop="modelDate">\s*([^<]*)</)?.[1] ?? ''),
      fuel: htmlText(hexDecode(card.match(/itemprop="fuelType">([^<]*)</)?.[1] ?? '')) || null,
      // « aut. », « PDK », « Tiptr. » (Porsche) = automatique ; une électrique l'est aussi (evGearbox à l'enregistrement).
      gearbox: /\baut\.?(?=\s|$)|\bPDK\b|\btiptr\b/i.test(title) ? 'Automatique' : gearboxOfVersion(title),
      plate: null, vin: null, body: null, image: unesc(card.match(/<img[^>]*\ssrc="([^"]+)"/)?.[1] ?? '') || null, listed_at: null,
      status: dkStatus(tags) ?? (price == null ? 'price_on_request' : null), power_ch: powerFromText(title),
    });
  }
  return out;
}
async function scrapeCarClicked(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const declared = num(htmlText(firstHtml).match(/Viser\s+\d+\s*[–-]\s*\d+\s+af\s+(\d[\d.]*)\s+biler/i)?.[1]?.replace(/\./g, ''));
  const links = new Map<number, string>();
  const parse = (html: string): number => {
    for (const m of html.matchAll(/href="([^"]*[?&](?:amp;)?page=(\d+)[^"]*)"/g)) {
      const p = Number(m[2]);
      if (!links.has(p)) links.set(p, new URL(hexDecode(m[1]).replace(/&amp;/g, '&'), origin).toString());
    }
    let added = 0;
    for (const v of parseCarClicked(html, origin)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); added++; }
    return added;
  };
  const cap = declared ? Math.min(MAX_PAGES, Math.ceil(declared / 48) + 1) : MAX_PAGES;
  const fallback = (p: number) => { const x = new URL(url); x.searchParams.set('pageSize', '48'); x.searchParams.set('page', String(p)); return x.toString(); };
  const { pages, warnings } = await paginate(firstHtml, parse, (p) => links.get(p) ?? fallback(p), { cap });
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  if (!out.length) warnings.push('aucune carte « carClicked » sur la page');
  return { provider: 'carclicked', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── eveho (VPN Autos, 05/11) : 1 461 voitures, 23 par page, « ?page=N ».
async function scrapeEveho(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const declared = num(firstHtml.match(/(\d[\d\s ]*)\s*résultats?/)?.[1]?.replace(/[\s ]/g, ''));
  const parse = (html: string): number => {
    let added = 0;
    for (const part of html.split(/class="component-single-vehicle"/).slice(1)) {
      const href = part.match(/<a href="([^"]+)" class="single-vehicle/)?.[1] ?? part.match(/<a href="(\/voiture-[^"]+)"/)?.[1];
      if (!href) continue;
      const id = href.split('-').pop()?.replace(/\W/g, '') || href;
      added++; // cartes vues (pas seulement nouvelles) : une 2e lecture dans un autre tri ne doit pas s'arrêter sur une page déjà connue
      if (seen.has(id)) continue;
      const brandBlock = part.match(/class="brand[^"]*"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '';
      const model = htmlText(brandBlock.match(/class="model[^"]*"[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '');
      const brand = htmlText(brandBlock.replace(/<span[\s\S]*?<\/span>/, ''));
      const version = htmlText(part.match(/class="version[^"]*"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '');
      const price = euro(htmlText(part.match(/class="price[^"]*"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? ''));
      const kmYear = [...part.matchAll(/filedKmYear[^"]*"[^>]*>([\s\S]*?)<\/span>/g)].map((m) => htmlText(m[1]));
      const other = [...part.matchAll(/otherFields[^"]*"[^>]*>([\s\S]*?)<\/span>/g)].map((m) => htmlText(m[1]).replace(/\s*-\s*$/, ''));
      const fuel = other.find((x) => /essence|diesel|hybride|électrique|electrique|gpl|gnv/i.test(x)) ?? null;
      const gear = other.find((x) => /manuelle|automatique|auto\b|séquentielle/i.test(x)) ?? null;
      seen.add(id);
      out.push({
        external_id: id, url: href.startsWith('http') ? href : origin + href, title: [brand, model, version].filter(Boolean).join(' '),
        brand: brand ? brand.charAt(0).toUpperCase() + brand.slice(1) : null, model: model || null, price,
        km: kmOf(kmYear.find((x) => /km/i.test(x))), year: num(kmYear.map((x) => x.match(/\b((?:19|20)\d{2})\b/)?.[1]).find(Boolean)),
        fuel, gearbox: gearboxOf(gear), plate: null, vin: null, body: null,
        image: (part.match(/<img src="([^"]+)"/)?.[1] ?? '').replace(/^\/_ipx\/[^/]+\//, '') || null, listed_at: null,
        status: price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(version),
        location: htmlText(part.match(/class="location[^"]*"[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '') || null,
      });
    }
    return added;
  };
  const last = Math.max(1, ...[...firstHtml.matchAll(/[?&]page=(\d+)/g)].map((m) => Number(m[1])));
  // Tri par date de publication imposé : le tri par prix de l'URL n'est pas stable d'une page à l'autre
  // (1 393 lues sur 1 461 le 05/11, doublons entre pages) ; par date : 1 461 / 1 461.
  // Le paramètre « page » doit être LE DERNIER de l'adresse (fiche VPN Angers 05/11 : « ?page=2&pdv_name=… » rendait
  // la page 1, « ?pdv_name=…&page=2 » la bonne) : on le retire puis on le rajoute en fin.
  // AUCUN TRI N'EST STABLE SEUL (05/11) : par prix, les ex æquo changent de page ; par date, pareil sur une agence
  // (194 lues sur 294). La RÉUNION de deux lectures (prix croissant puis prix décroissant) donne le compte juste
  // (294 / 294 sur Angers, 1 461 / 1 461 sur le réseau) ; par date en troisième lecture s'il en manque encore.
  // Le paramètre « page » doit être LE DERNIER de l'adresse (« ?page=2&pdv_name=… » rendait la page 1).
  const u = new URL(url); u.searchParams.delete('page');
  const pageUrl = (sort: string, p: number) => { const x = new URL(u.toString()); x.searchParams.set('sort', sort); x.searchParams.append('page', String(p)); return x.toString(); };
  const allPages = Math.max(last, 1);
  seen.clear(); out.length = 0;
  let pages = 0;
  const warnings: string[] = [];
  for (const sort of ['order_asc=price', 'order_desc=price', 'order_desc=date_publication']) {
    if (sort === 'order_desc=date_publication' && (declared == null || out.length >= declared)) break;
    const first = await getTextPatient(pageUrl(sort, 1));
    if (first.status !== 200) { warnings.push(`tri ${sort} : HTTP ${first.status}`); continue; }
    const cap = Math.min(MAX_PAGES, Math.max(allPages, ...[...first.text.matchAll(/[?&]page=(\d+)/g)].map((m) => Number(m[1]))) + 3);
    const r = await paginate(first.text, parse, (p) => pageUrl(sort, p), { cap });
    pages += r.pages; warnings.push(...r.warnings);
    if (declared != null && out.length >= declared) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'eveho', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── autopalace (Auto Palace Bratislava, 18/11, Channing : « apprends cette vitrine dans la carte avec la pagination »)
//    CMS maison « locator version2 » : cartes <div class="cell slice-N item …">, lien /ponuka-vozidiel/<slug>-<vin>-<id>,
//    prix « Zvýhodnená cena » (sinon « Cenníková cena »), tags registration (« 12/2025 » ou « nové vozidlo »),
//    mileage, fuel, power (« 285 kW (388 PS) »), vin ; « Počet záznamov: N », 15 par page, pages « /page:N » ; un
//    « dataLayer_<id> » par carte donne marque et modèle (« BMW radu 3 » = Série 3). La boîte n'est que sur la fiche
//    (« Prevodovka: Automatická »), lue par DETAIL_READERS. La liste « jazdené » du site mêle neufs, démos et occasions.
//    19/11 (les dix sites BMW de Slovaquie, même CMS) : la page de liste d'un site est celle de son GROUPE — une concession
//    = « …/jazdene-vozidla/sklad:<n°> » ; trois cartes promotionnelles (bloc « row list inPopup ») en tête de chaque page ne
//    sont pas la liste (« 43 lues pour 35 annoncées » à Trnava) ; lieu « stockName » (BA, TT, ZA, TN, KE, PO…) ; étiquettes
//    « Rezervované » = réservée, « Predané » = vendue.
const AUTOPALACE_SITES: Record<string, string> = { BA: 'Bratislava', TT: 'Trnava', ZA: 'Žilina', TN: 'Trenčín', KE: 'Košice', PO: 'Prešov', NR: 'Nitra', BB: 'Banská Bystrica', DS: 'Dunajská Streda' };
/**
 * ESTORIK (21/11, Channing : « ajoute dans la carte ce revendeur avec un scrappe quotidien de la vitrine :
 * https://espaceh.fr/fr/vehicules/occasion avec pagination »). Plateforme de sites de concessions (seau S3
 * « estorik-platform ») : la page porte data-category (la catégorie VO), data-page-size et data-detail-page ; le
 * navigateur appelle /cms/front/request/products?categories[]=…&pageNumber=…&pageSize=… et reçoit total_count et
 * products (brand, name = modèle, url, category = carrosserie, prices, images, featureValues : version, kilometer,
 * year, mise-en-circulation, energy, gearbox, power, chassis, color, soumis-tva…). Lu par pages de 100, politesse
 * du site respectée (getTextPatient). Fiche : <detail>/<marque>/<url>/<id>. Date de mise en ligne : <lastmod> du
 * plan du site par fiche, comme Auto Palace (en ligne au moins depuis).
 */
async function scrapeEstorik(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const cat = firstHtml.match(/data-category="(\d+)"/)?.[1] ?? null;
  const detail = (firstHtml.match(/data-detail-page="([^"]+)"/)?.[1] ?? '/fr/vehicule/occasion').replace(/\/+$/, '');
  const PAGE = 100;
  let declared: number | null = null;
  let pages = 0;
  type Feature = { feature?: { name?: string } | null; value?: unknown };
  type Product = {
    id?: number | string; name?: string; url?: string; status?: string; brand?: { name?: string } | null; category?: { name?: string } | null;
    prices?: Array<{ amount?: unknown; startDate?: string | null; endDate?: string | null }>; images?: Array<{ externalUrl?: string | null; url?: string | null }>; featureValues?: Feature[];
  };
  const slug = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  for (let p = 1; p <= MAX_PAGES; p++) {
    const q = new URLSearchParams();
    if (cat) q.append('categories[]', cat);
    q.set('pageNumber', String(p)); q.set('pageSize', String(PAGE)); q.append('orders[]', 'created_at#desc');
    const r = await getTextPatient(`${origin}/cms/front/request/products?${q.toString()}`, { headers: { accept: 'application/json' } });
    if (r.status !== 200) { warnings.push(`API produits : HTTP ${r.status} à la page ${p}`); break; }
    let data: { total_count?: unknown; products?: Product[] };
    try { data = JSON.parse(r.text) as typeof data; } catch { warnings.push(`API produits : réponse illisible à la page ${p}`); break; }
    pages++;
    declared ??= num(data.total_count);
    const products = Array.isArray(data.products) ? data.products : [];
    for (const pr of products) {
      const id = String(pr.id ?? '');
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const feats = Array.isArray(pr.featureValues) ? pr.featureValues : [];
      const fv = (k: string): string => { const v = feats.find((x) => x?.feature?.name === k)?.value; return v == null ? '' : String(v).trim(); };
      const brand = (pr.brand?.name ?? '').trim() || null;
      const model = (pr.name ?? '').trim() || null;
      const version = fv('version');
      const title = [brand, model, version].filter(Boolean).join(' ');
      // Le prix du jour : une ligne sans dates, sinon celle dont la période couvre aujourd'hui, sinon la première.
      const today = new Date().toISOString().slice(0, 10);
      const prices = Array.isArray(pr.prices) ? pr.prices : [];
      const cur = prices.find((x) => !x.startDate && !x.endDate) ?? prices.find((x) => x.startDate && x.endDate && x.startDate.slice(0, 10) <= today && x.endDate.slice(0, 10) >= today) ?? prices[0];
      const price = priceOrNull(cur?.amount);
      const gb = fv('gearbox');
      const gearbox = !gb ? null : /manu/i.test(gb) ? 'Manuelle' : /auto|robot|dsg|dkg|embray|s[ée]quent|steptronic|cvt/i.test(gb) ? 'Automatique' : gb;
      const mec = fv('mise-en-circulation').match(/(\d{2})-(\d{2})-(\d{4})/);
      const year = num(fv('year')) ?? (mec ? Number(mec[3]) : null);
      const power = num(version.match(/\b(\d{2,3})\s?ch\b/i)?.[1]) ?? num(fv('power'));
      const vin = fv('chassis').replace(/[^A-Z0-9]/gi, '').toUpperCase();
      const img = (Array.isArray(pr.images) ? pr.images : []).map((i) => i.externalUrl || i.url).find(Boolean) ?? null;
      out.push({
        external_id: id, url: `${origin}${detail}/${slug(brand ?? 'vehicule')}/${pr.url || slug(model ?? '')}/${id}`, title, brand, model,
        price, km: num(fv('kilometer')), year, fuel: fv('energy') || null, gearbox, plate: null, vin: vin.length === 17 ? vin : null,
        body: (pr.category?.name ?? '').trim() || null, image: img && /^https?:/.test(img) ? img : img ? origin + img : null, listed_at: null,
        status: price == null ? 'price_on_request' : pr.status && !/publish/i.test(pr.status) ? 'reserved' : null, currency: 'EUR', power_ch: power, location: null,
      });
    }
    if (products.length < PAGE || (declared != null && out.length >= declared)) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  // Date de mise en ligne : <lastmod> par fiche dans le plan du site (dernière modification = en ligne au moins depuis).
  try {
    const sm = await getTextPatient(`${origin}/sitemap.xml`);
    if (sm.status === 200) {
      const byId = new Map<string, string>();
      const esc = detail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      for (const m of sm.text.matchAll(new RegExp(`<loc>[^<]*${esc}/[^<]*/(\\d+)</loc>\\s*<lastmod>(\\d{4}-\\d{2}-\\d{2})`, 'g'))) byId.set(m[1], m[2]);
      const today = new Date().toISOString().slice(0, 10);
      let dated = 0;
      for (const v of out) { const d = byId.get(v.external_id); if (d && d < today) { v.listed_at = `${d}T00:00:00Z`; dated++; } }
      if (dated) warnings.push(`date de mise en ligne : ${dated} fiche(s) datée(s) par le plan du site (dernière modification = en ligne au moins depuis)`);
    }
  } catch { /* plan du site indisponible : première vue par ADA */ }
  return { provider: 'estorik', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

async function scrapeAutopalace(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const declared = num(firstHtml.match(/Po[čc]et z[áa]znamov:\s*<span>(\d+)/)?.[1]);
  const base = url.replace(/\/page:\d+/, '').replace(/\/+$/, '');
  const pageUrl = (p: number) => (p <= 1 ? base : `${base}/page:${p}`);
  const tagOf = (part: string, k: string) => htmlText(part.match(new RegExp(`class="tag ${k}">([\\s\\S]*?)(?=<div class="tag |</div>\\s*</div>)`))?.[1] ?? '');
  const parse = (page: string): number => {
    let added = 0;
    const html = page.replace(/<div class="row list inPopup">[\s\S]*?(?=<div class="row list(?! inPopup))/, ''); // cartes promotionnelles
    for (const part of html.split(/<div class="cell slice-\d+ item/).slice(1)) {
      const href = part.match(/<a href="(\/ponuka-vozidiel\/[^"]+)"/)?.[1];
      if (!href) continue;
      // Numéro = fin de l'adresse (« …-49717 ») ; neuves « …-66713-neue-klasse » : « klasse » prenait toutes les iX3 sous un
      // seul numéro (19/11, MD-Bavaria : 144 lues pour 158) → le numéro de la carte (« car-id », celui du dataLayer). Les
      // numéros déjà en base (fin d'adresse avec un chiffre) ne changent pas.
      const tail = href.split('-').pop() ?? href;
      const id = /\d/.test(tail) ? tail : part.match(/car-id="(\d+)"/)?.[1] ?? part.match(/dataLayer_(\w+)_onClickEvent/)?.[1] ?? href;
      added++;
      if (seen.has(id)) continue;
      const title = htmlText(part.match(/<h2>\s*<a[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? '');
      const layer = page.match(new RegExp(`const dataLayer_${id} = \\{([\\s\\S]*?)\\};`))?.[1] ?? '';
      const layerOf = (k: string) => layer.match(new RegExp(`${k}: '([^']*)'`))?.[1]?.trim() ?? '';
      // dataLayer absent (neufs) ou marque « unknown » (MINI, VW) : le titre fait foi.
      const layerBrand = layerOf('item_brand');
      const brand = (layerBrand && !/unknown/i.test(layerBrand) ? layerBrand : title.split(/\s+/)[0]) || null;
      const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      let model = layerOf('item_category').replace(new RegExp(`^${esc(brand ?? '')}\\s+`, 'i'), '').trim();
      if (!model || /unknown/i.test(model)) model = title.replace(new RegExp(`^${esc(brand ?? '')}\\s+`, 'i'), '').split(/\s+/)[0] ?? '';
      // « radu 3 » (slovaque) = Série 3 ; un code BMW « 218d », « 530e », « M135i » dit sa Série ; « M3 », « X3 », « iX » restent.
      model = model.replace(/^radu\s+(\d)$/i, 'Série $1').replace(/^M?([1-8])\d{2}[a-z]{0,3}$/i, 'Série $1');
      const price = euro(part.match(/class="row action">[\s\S]*?class="cell large value">([^<]+)</)?.[1] ?? '')
        ?? euro(part.match(/class="row price[^"]*">[\s\S]*?class="cell value">([^<]+)</)?.[1] ?? '');
      const reg = tagOf(part, 'registration');
      const year = num(reg.match(/\b((?:19|20)\d{2})\b/)?.[1]);
      const power = tagOf(part, 'power');
      const ps = num(power.match(/\((\d{2,3})\s*PS\)/i)?.[1]) ?? (num(power.match(/(\d{2,3})\s*kW/i)?.[1]) != null ? Math.round(Number(power.match(/(\d{2,3})\s*kW/i)![1]) * 1.35962) : null);
      const vin = tagOf(part, 'vin').replace(/[^A-Z0-9]/gi, '').toUpperCase() || null;
      const stickers = [...part.slice(0, 3000).matchAll(/<span class="sticker [^"]*">([^<]*)<\/span>/g)].map((m) => htmlText(m[1]));
      const site = htmlText(part.match(/<div class="stockName">([^<]*)<\/div>/)?.[1] ?? '').toUpperCase();
      seen.add(id);
      out.push({
        external_id: id, url: origin + href, title, brand, model: model || null, price,
        km: kmOf(tagOf(part, 'mileage')), year, fuel: tagOf(part, 'fuel') || null, gearbox: null,
        plate: null, vin: vin && vin.length === 17 ? vin : null, body: null,
        image: (() => { const i = part.match(/<img src="([^"]+)"/)?.[1]; return i ? (i.startsWith('http') ? i : origin + i) : null; })(), listed_at: null,
        status: stickers.some((x) => /^predan/i.test(x)) ? 'sold' : stickers.some((x) => /^rezervovan/i.test(x)) ? 'reserved' : price == null ? 'price_on_request' : null,
        currency: 'EUR', power_ch: ps, location: AUTOPALACE_SITES[site] ?? (site || null),
      });
    }
    return added;
  };
  const last = Math.max(1, ...[...firstHtml.matchAll(/\/page:(\d+)"/g)].map((m) => Number(m[1])));
  const r = await paginate(firstHtml, parse, pageUrl, { cap: Math.min(MAX_PAGES, last + 2) });
  if (declared != null && out.length < declared) r.warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  // DATE DE MISE EN LIGNE (18/11, Channing : « on n'a pas les dates de mise en ligne ? ») : ni la carte ni la fiche ne
  // la donnent, mais le plan du site porte un <lastmod> PAR FICHE véhicule (de septembre à aujourd'hui, pas une
  // régénération uniforme). C'est une date de dernière modification : la voiture est en ligne AU MOINS depuis —
  // prise comme mise en ligne quand elle est dans le passé (l'âge n'est jamais surestimé), sinon première vue par ADA.
  try {
    const sm = await getTextPatient(`${origin}/sitemap.xml`);
    if (sm.status === 200) {
      const byId = new Map<string, string>();
      for (const m of sm.text.matchAll(/<loc>[^<]*\/ponuka-vozidiel\/[^<]*-(\d+)<\/loc>\s*<lastmod>(\d{4}-\d{2}-\d{2})/g)) byId.set(m[1], m[2]);
      const today = new Date().toISOString().slice(0, 10);
      let dated = 0;
      for (const v of out) { const d = byId.get(v.external_id); if (d && d < today) { v.listed_at = `${d}T00:00:00Z`; dated++; } }
      if (dated) r.warnings.push(`date de mise en ligne : ${dated} fiche(s) datée(s) par le plan du site (dernière modification = en ligne au moins depuis)`);
    }
  } catch { /* plan du site indisponible : première vue par ADA */ }
  return { provider: 'autopalace', total: declared ?? out.length, declared, vehicles: out, pages: r.pages, warnings: r.warnings };
}

// ── autosphere (Emil Frey France / Autosphère, 18/11) : la liste vient de l'API du site « /api/stock/vehicles »
//    (JSON Elasticsearch que la page appelle elle-même, sans clé) : marque, modèle, version, prix, km, année, énergie,
//    boîte, immatriculation, VIN, ville. Les paramètres de l'adresse de la fiche ADA sont repris tels quels :
//    « /recherche » = tout le réseau (16 758 le 13/11, dont 4 200 de concessions partenaires) ;
//    « /recherche?dealer_brand=Mercedes » = les concessions Mercedes du groupe (912 le 18/11) ; « ?dealer_id=MER022 » = une seule.
type AsData = { sku?: string; brand?: string | null; model?: string | null; version?: string | null; price?: number | null; mileage?: number | null; year?: string | number | null; fuel_type?: string | null; gears_type?: string | null; license_number?: string | null; serial_number?: string | null; city?: string | null; seo_card?: string | null; seo_title?: string | null; images?: { m?: string[] } | null };
export function parseAutosphereApi(json: string, origin: string): { total: number | null; vehicles: DealerVehicle[] } {
  let d: { total?: number; results?: Array<{ _data?: AsData }> };
  try { d = JSON.parse(json); } catch { return { total: null, vehicles: [] }; }
  const vehicles: DealerVehicle[] = [];
  for (const hit of d.results ?? []) {
    const v = hit._data;
    if (!v?.sku) continue;
    const price = priceOrNull(v.price);
    vehicles.push({
      external_id: v.sku, url: v.seo_card && v.seo_title ? `${origin}/${v.seo_card}/${v.seo_title}` : null,
      title: [v.brand, v.model, v.version].filter(Boolean).join(' '), brand: v.brand ?? null, model: v.model ?? null,
      price, km: num(v.mileage), year: num(v.year), fuel: v.fuel_type ?? null, gearbox: gearboxOf(v.gears_type ?? null),
      plate: v.license_number ?? null, vin: v.serial_number ?? null, body: null, image: v.images?.m?.[0] ?? null, listed_at: null,
      status: price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(v.version ?? ''), location: v.city ?? null,
    });
  }
  return { total: typeof d.total === 'number' ? d.total : null, vehicles };
}
export async function scrapeAutosphere(url: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const scope = new URLSearchParams();
  for (const [k, v] of u.searchParams) if (!/^(page|from|size|sortField|sortDirection)$/.test(k)) scope.set(k, v);
  if (!scope.has('internal_type')) scope.set('internal_type', 'vo,vd');
  const SIZE = 500;
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const warnings: string[] = [];
  let declared: number | null = null;
  let pages = 0;
  // Deux lectures au besoin (prix croissant puis décroissant) : un tri à ex æquo peut déplacer une voiture d'une page
  // à l'autre entre deux appels ; la réunion des deux lectures rattrape (même règle qu'eveho).
  for (const dir of ['asc', 'desc']) {
    for (let from = 0; pages < 200; from += SIZE) {
      if (pages > 0) await sleep(PAGE_DELAY_MS);
      const q = new URLSearchParams(scope);
      q.set('sortField', 'price'); q.set('sortDirection', dir); q.set('size', String(SIZE));
      if (from > 0) q.set('from', String(from));
      const r = await getTextPatient(`${u.origin}/api/stock/vehicles?${q.toString()}`, { headers: { Accept: 'application/json' } });
      if (r.status !== 200) { warnings.push(`API du site (${dir}, à partir de ${from}) : HTTP ${r.status}`); break; }
      const { total, vehicles } = parseAutosphereApi(r.text, u.origin);
      declared = declared ?? total;
      pages++;
      for (const v of vehicles) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); }
      if (vehicles.length < SIZE || (total != null && from + SIZE >= total)) break;
    }
    if (declared == null || out.length >= declared) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'autosphere', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── carsearchwp (Auto Brass, 18/11) : WordPress + extension « car-search-plugin » ; la liste vient de l'API REST du
//    site, POST « /wp-json/car-search/v1/list-vehicles » (appelée par la page sans clé ni nonce), qui rend les cartes
//    HTML, 100 au plus par appel (« limit » / « offset ») ; total dans « meta.total ». Marques : « countvalues ».
export function parseCarSearchCards(html: string, makes: string[] = []): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  const byLength = [...makes].sort((a, b) => b.length - a.length);
  for (const part of html.split(/<div class="car-search-list-card">/).slice(1)) {
    const link = part.match(/<a class="car-search-list-card-link" href="([^"]+)" data-carid="([^"]+)"/); // « 21310 », « B2LDTD83LR »
    if (!link) continue;
    const title = htmlText(part.match(/<h2 class="car-search-list-card-title">([\s\S]*?)<\/h2>/)?.[1] ?? '');
    const details = [...part.matchAll(/car-search-list-card-detail-text">([\s\S]*?)<\/p>/g)].map((m) => htmlText(m[1]));
    const date = details.find((x) => /^(\d{2}\.)?\d{4}$/.test(x)) ?? null;
    const kmText = details.find((x) => /\d\s*km$/i.test(x)) ?? null;
    const powerText = details.find((x) => /\bkW\b|\bch\b/.test(x)) ?? null;
    const gearText = details.find((x) => /bo[iî]te|automati|manuel/i.test(x)) ?? null;
    const fuel = details.find((x) => /essence|diesel|hybride|électrique|electrique|gpl|gnv|éthanol|ethanol|hydrog/i.test(x)) ?? details.find((x) => x !== date && x !== kmText && x !== powerText && x !== gearText && !/l\/100|g\/km/.test(x)) ?? null;
    const price = euro(htmlText(part.match(/car-search-list-card-price">([\s\S]*?)<\/div>/)?.[1] ?? ''));
    const statusText = htmlText((part.match(/car-search-list-card-status-subcontainer">([\s\S]*?)<\/span>\s*<\/div>/)?.[1] ?? '').replace(/<svg[\s\S]*?<\/svg>/g, ''));
    // Marque : libellé du site (« DS Automobiles », « Land Rover »…) en tête du titre, sinon règle générale.
    const make = byLength.find((m) => title.toLowerCase().startsWith(m.toLowerCase() + ' '));
    const sp = make ? { brand: make, model: splitTitle(`X ${title.slice(make.length).trim()}`).model } : splitTitle(title);
    out.push({
      external_id: link[2], url: link[1], title, brand: sp.brand, model: sp.model, price, km: kmOf(kmText), year: yearOf(date),
      fuel, gearbox: gearboxOf(gearText), plate: null, vin: null, body: null,
      image: part.match(/<img class="car-search-list-card-image"\s+src="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: statusFromText(statusText) ?? (price == null ? 'price_on_request' : null), currency: 'EUR',
      power_ch: num(powerText?.match(/\((\d+)\s*ch\)/)?.[1]) ?? powerFromText(title),
      location: htmlText(part.match(/car-search-list-card-subtitle">([\s\S]*?)<\/span>/)?.[1] ?? '') || null,
    });
  }
  return out;
}
export async function scrapeCarSearchWp(url: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const api = `${origin}/wp-json/car-search/v1`;
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  let makes: string[] = [];
  let declared: number | null = null;
  try {
    const c = await getTextPatient(`${api}/countvalues`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ fields: [], where: [], good_deal_mode: false }) });
    const d = JSON.parse(c.text) as { meta?: { total?: number }; data?: { make?: Array<{ label?: string }> } };
    makes = (d.data?.make ?? []).map((m) => String(m.label ?? '').trim()).filter(Boolean);
    declared = typeof d.meta?.total === 'number' ? d.meta.total : null;
  } catch { warnings.push('liste des marques illisible (countvalues)'); }
  const LIMIT = 100;
  let pages = 0;
  for (const ranking of ['asc', 'desc']) {
    for (let offset = 0; pages < 300; offset += LIMIT) {
      await sleep(PAGE_DELAY_MS);
      const r = await getTextPatient(`${api}/list-vehicles`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        // Tri prix + « localcode » (n° interne) : sans second critère, les ex æquo de prix changent de page (13/11 : 2 doublons
        // entre les pages 1 et 2 triées par prix seul, 0 avec le second critère).
        body: JSON.stringify({ fields: [], restrict: [], where: [], order: [{ field: 'customerprice', ranking }, { field: 'localcode', ranking: 'asc' }], limit: LIMIT, offset, good_deal_mode: false }),
      });
      // SiteGround (hébergeur d'Auto Brass) répond par intermittence HTTP 202 + « sg-captcha: challenge » (défi anti-robot,
      // 13/11 et 18/11) : on s'arrête en le disant, sans contournement ; la lecture partielle est signalée plus bas.
      if (r.status === 202 && r.headers.get('sg-captcha')) { warnings.push(`défi anti-robot SiteGround (HTTP 202, sg-captcha) à l'offset ${offset} : lecture interrompue`); break; }
      if (r.status !== 200) { warnings.push(`API du site (offset ${offset}) : HTTP ${r.status}`); break; }
      let d: { html?: string; meta?: { total?: number } };
      try { d = JSON.parse(r.text); } catch { warnings.push(`API du site (offset ${offset}) : réponse illisible`); break; }
      declared = declared ?? (typeof d.meta?.total === 'number' ? d.meta.total : null);
      pages++;
      const cards = parseCarSearchCards(String(d.html ?? ''), makes);
      for (const v of cards) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); }
      if (cards.length < LIMIT || (declared != null && offset + LIMIT >= declared)) break;
    }
    if (declared == null || out.length >= declared) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'carsearchwp', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── stocklisting (Groupe Sellens, De Willermin, 18/11) : site ASP.NET maison, 24 cartes par page rendues côté serveur,
//    « ?page=N » (les autres paramètres de l'adresse — « TypeEnum=2 » chez De Willermin — sont gardés), total « data-nb »
//    ou « N Résultats ». Le lien porte marque, modèle et version (« /stock-<groupe>/vehicules-occasions/S16E1340406?
//    marque=…&modele=…&version=… ») ; la carte donne site, km, énergie, prix et, selon le site, boîte et date.
//    Entités hexadécimales (&#x202F; &#x20AC; &#xE9;) : décodées ici, htmlText ne lit que les décimales.
const hexText = (s: string) => htmlText(s.replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16))));
const STOCK_FUEL = /^(essence|diesel|hybride|électrique|electrique|gpl|gnv|e85|ethanol|éthanol|hydrog[eè]ne|bioéthanol|superéthanol|hybride rechargeable|micro-hybride|mild hybrid)/i;
export function parseStockListingCards(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const m of html.matchAll(/<a class="stock-listing--card[^"]*" href="([^"]+)">([\s\S]*?)<\/a>/g)) {
    const href = m[1].replace(/&amp;/g, '&');
    const inner = m[2];
    const u = new URL(href, origin);
    const id = u.pathname.split('/').filter(Boolean).pop() ?? '';
    if (!/^S\d+E\d+$/.test(id)) continue;
    const head = hexText(inner.match(/class="card-info--marque[^"]*">([\s\S]*?)<\/h2>/)?.[1] ?? '');
    const version = hexText(inner.match(/class="card-info--modele[^"]*">([\s\S]*?)<\/h3>/)?.[1] ?? '') || u.searchParams.get('version') || '';
    const brandQ = (u.searchParams.get('marque') ?? '').trim();
    const modelQ = (u.searchParams.get('modele') ?? u.searchParams.get('vehicule') ?? '').trim();
    const brand = brandQ || splitTitle(head).brand;
    const model = modelQ || (brand && head.toLowerCase().startsWith(brand.toLowerCase()) ? head.slice(brand.length).trim() : splitTitle(head).model) || null;
    const metaBlock = inner.match(/class="card-meta-list">([\s\S]*?)<\/ul>/)?.[1] ?? '';
    const items = [...metaBlock.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x) => ({ icon: x[1].match(/class="bi bi-([a-z-]+)"/)?.[1] ?? '', text: hexText(x[1]) }));
    const site = hexText(inner.match(/class="veh-site">[\s\S]*?<div class="h6">([\s\S]*?)<\/div>/)?.[1] ?? '') || items.find((x) => x.icon === 'geo-alt')?.text || null;
    const texts = items.filter((x) => x.icon !== 'geo-alt').map((x) => x.text);
    const kmText = texts.find((x) => /\d\s*km$/i.test(x)) ?? null;
    const dateText = texts.find((x) => /^(\d{2}\/)?(19|20)\d{2}$/.test(x)) ?? null;
    const gearText = texts.find((x) => /^(automatique|manuelle|auto|séquentielle|robotisée)/i.test(x)) ?? null;
    const fuel = texts.find((x) => STOCK_FUEL.test(x)) ?? null;
    const powerText = texts.find((x) => /^\d+\s*ch$/i.test(x)) ?? null;
    const price = euro(hexText(inner.match(/class="card-prices--main[^"]*">([\s\S]*?)<\/div>/)?.[1] ?? ''));
    const title = [brand, model, version].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    out.push({
      external_id: id, url: origin + u.pathname, title, brand: brand || null, model, price, km: kmOf(kmText), year: yearOf(dateText),
      fuel, gearbox: gearboxOf(gearText), plate: null, vin: null, body: null,
      image: inner.match(/<img data-src="(https?:[^"]+)"/)?.[1] ?? null, listed_at: null,
      status: price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: num(powerText?.match(/\d+/)?.[0]) ?? powerFromText(version), location: site,
    });
  }
  return out;
}
export async function scrapeStockListing(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const declared = num(firstHtml.match(/data-nb="(\d+)"/)?.[1] ?? hexText(firstHtml.match(/(\d[\d\s ]*)\s*R[ée]sultats?/)?.[1] ?? '').replace(/\s/g, ''));
  const last = Math.max(1, ...[...firstHtml.matchAll(/class="bouton-page[^"]*"[^>]*data-page="(\d+)"/g)].map((m) => Number(m[1])));
  const parse = (html: string): number => {
    let added = 0;
    for (const v of parseStockListingCards(html, origin)) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); added++; }
    return added;
  };
  let pages = 1;
  const warnings: string[] = [];
  // La page enregistrée peut être « ?page=3 » : on repart toujours de la page 1.
  const firstIsPage1 = !/[?&]page=(?!1(?:&|$))\d+/.test(url);
  if (firstIsPage1) parse(firstHtml);
  const cap = Math.min(MAX_PAGES * 2, last + 2);
  for (let p = firstIsPage1 ? 2 : 1; p <= cap; p++) {
    await sleep(PAGE_DELAY_MS);
    const r = await getTextPatient(withParam(url, 'page', String(p)));
    if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
    const added = parse(r.text);
    if (added > 0) pages = p;
    if (added === 0 || (declared != null && out.length >= declared)) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'stocklisting', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}
/** Fiche détail stocklisting (De Willermin : la carte ne donne ni boîte ni, parfois, l'année) : JSON-LD « Car »
 *  (vehicleTransmission, fuelType, vehicleModelDate), sinon le tableau « Caractéristiques » (Boîte | Manuelle). */
export function readStockListingDetail(html: string): DetailFields {
  type LdCar = { '@type'?: string; vehicleTransmission?: string; fuelType?: string; vehicleModelDate?: string; productionDate?: string; mileageFromOdometer?: { value?: unknown } };
  let car: LdCar | null = null;
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const d = JSON.parse(m[1]) as { '@graph'?: LdCar[] } & LdCar;
      car = car ?? (d['@type'] === 'Car' ? d : (d['@graph'] ?? []).find((x) => x['@type'] === 'Car') ?? null);
    } catch { /* bloc JSON-LD cassé : on passe au suivant */ }
  }
  const toks = htmlTokens((html.match(/Caract[ée]ristiques[\s\S]{0,8000}/)?.[0] ?? '').replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16))));
  const pairs = pairsOf(toks, /^(Boîte|Énergie|kilométrage|1ère mise en circulation)$/i);
  return {
    gearbox: gearboxOf(car?.vehicleTransmission ?? pairs.get('boîte') ?? null), fuel: car?.fuelType ?? pairs.get('énergie') ?? null,
    km: num(car?.mileageFromOdometer?.value) ?? num(pairs.get('kilométrage')?.replace(/\s/g, '')),
    // Année de 1re mise en circulation (productionDate « 2017-05-23 ») avant l'année-modèle (vehicleModelDate « 2027 » sur une MG 2026).
    year: yearOf(car?.productionDate ?? pairs.get('1ère mise en circulation') ?? null) ?? num(car?.vehicleModelDate),
  };
}

// ── sfxlisting (SCALA, 18/11) : WordPress + extension « scala-flux » (flux openflex) ; cartes « sfx-card », 12 par page ;
//    les pages suivantes ne viennent qu'en AJAX signé par un nonce WordPress (refusé sans : HTTP 403 « -1 ») → non
//    utilisé. Le serveur relit les filtres de l'adresse : « ?sfx_orderby=prix_asc&sfx_prix_min=N » rend les 12 voitures
//    les moins chères à partir de N (N INCLUS, mesuré le 13/11 : 1 107 = 10 sous 10 990 € + 1 097 à partir de 10 990 €).
//    Lecture « par clé » : chaque page repart du plus haut prix lu ; si les 12 voitures sont au même prix, ce prix est
//    départagé par le km (« sfx_prix_max=N&sfx_orderby=km_asc&sfx_km_min=K »). Énergie et boîte sont dans l'adresse
//    de la fiche (/vehicule/occasion/<ville>/<marque>/<modèle>/<énergie>/<boîte>/<n° openflex>/).
export function parseSfxCards(html: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.split(/<article class="sfx-card" data-id="/).slice(1)) {
    const postId = part.match(/^(\d+)"/)?.[1];
    const href = part.match(/<a class="sfx-card-link" href="([^"]+)"/)?.[1];
    if (!postId || !href) continue;
    const segs = new URL(href).pathname.split('/').filter(Boolean); // vehicule, occasion, ville, marque, modèle, énergie, boîte, n°
    // Identifiant : le n° openflex en fin d'adresse (stable), sinon le n° d'article WordPress (data-id).
    const id = /^\d+$/.test(segs[segs.length - 1] ?? '') ? segs[segs.length - 1] : postId;
    const slug = (i: number) => { const s = segs[segs.length - 1 - i]; return s && s !== 'autre' ? decodeURIComponent(s) : null; };
    const brand = htmlText(part.match(/class="sfx-card-marque">([\s\S]*?)<\/h3>/)?.[1] ?? '') || null;
    const modelBlock = part.match(/class="sfx-card-modele">([\s\S]*?)<\/div>/)?.[1] ?? '';
    const model = htmlText(modelBlock.replace(/<span class="sfx-card-finition">[\s\S]*?<\/span>/, '')) || null;
    const finition = htmlText(modelBlock.match(/<span class="sfx-card-finition">([\s\S]*?)<\/span>/)?.[1] ?? '');
    const version = htmlText(part.match(/class="sfx-card-version">([\s\S]*?)<\/div>/)?.[1] ?? '');
    const price = euro(htmlText(part.match(/class="sfx-card-prix">([\s\S]*?)<\/div>/)?.[1] ?? ''));
    const fuelSlug = slug(2), gearSlug = slug(1);
    out.push({
      external_id: id, url: href, title: [brand, model, version, finition].filter(Boolean).join(' '), brand, model, price,
      km: kmOf(htmlText(part.match(/class="sfx-card-km">([\s\S]*?)<\/span>/)?.[1] ?? '')), year: yearOf(htmlText(part.match(/class="sfx-card-annee">([\s\S]*?)<\/span>/)?.[1] ?? '')),
      fuel: fuelSlug ? fuelSlug.charAt(0).toUpperCase() + fuelSlug.slice(1).replace(/-/g, ' ') : null, gearbox: gearboxOf(gearSlug),
      plate: null, vin: null, body: null, image: part.match(/<img src="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(version), location: slug(5),
    });
  }
  return out;
}
export async function scrapeSfxListing(url: string, firstHtml: string): Promise<DealerStockResult> {
  const base = new URL(url);
  for (const k of [...base.searchParams.keys()]) if (/^sfx_(orderby|prix_min|prix_max|km_min|km_max)$/.test(k)) base.searchParams.delete(k);
  const declared = num(firstHtml.match(/sfx-count-number">\s*(\d+)/)?.[1]);
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const warnings: string[] = [];
  let requests = 0;
  const page = async (params: Record<string, string>): Promise<{ count: number | null; cards: DealerVehicle[] } | null> => {
    const u = new URL(base.toString());
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    if (requests++ > 0) await sleep(PAGE_DELAY_MS);
    const r = await getTextPatient(u.toString());
    if (r.status !== 200) { warnings.push(`${u.search} : HTTP ${r.status}`); return null; }
    return { count: num(r.text.match(/sfx-count-number">\s*(\d+)/)?.[1]), cards: parseSfxCards(r.text) };
  };
  const take = (cards: DealerVehicle[]) => { for (const v of cards) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); } };
  const PER = 12;
  // Ex æquo de prix (plus de 12 voitures au même prix) : départage par le km, même principe.
  const tiePrice = async (p: number) => {
    let kmMin = 0;
    for (let guard = 0; guard < 60; guard++) {
      const r = await page({ sfx_orderby: 'km_asc', sfx_prix_min: String(p), sfx_prix_max: String(p), ...(kmMin > 0 ? { sfx_km_min: String(kmMin) } : {}) });
      if (!r) return;
      take(r.cards);
      if (r.cards.length < PER) return;
      const kms = r.cards.map((c) => c.km ?? -1);
      const maxKm = Math.max(...kms);
      if (maxKm <= kmMin) { warnings.push(`plus de ${PER} voitures à ${p} € et ${kmMin} km : lecture partielle de ce prix`); return; }
      kmMin = maxKm;
    }
  };
  let min: number | null = null;
  for (let guard = 0; guard < 2000; guard++) {
    const r = await page({ sfx_orderby: 'prix_asc', ...(min != null ? { sfx_prix_min: String(min) } : {}) });
    if (!r) break;
    take(r.cards);
    if (r.cards.length < PER) break;
    const prices = r.cards.map((c) => c.price).filter((p): p is number => p != null);
    if (prices.length === 0) { warnings.push('page sans prix lisible : lecture interrompue'); break; }
    const maxP = Math.max(...prices);
    if (min != null && maxP <= min) { await tiePrice(min); min = min + 1; continue; }
    min = maxP;
  }
  // Voitures sans prix (exclues dès qu'un prix minimum est posé) : comptées par différence avec le total annoncé.
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'sfxlisting', total: declared ?? out.length, declared, vehicles: out, pages: requests, warnings };
}

/** Fiche détail sfxlisting (SCALA) : bloc « vehicule-info » (prix, « 54 500 km | 2023 ») et liste « vehicule-details »
 *  (énergie, boîte, « Depuis le 05/10/2023 »). Sert aux quelques cartes sans année. */
export function readSfxDetail(html: string): DetailFields {
  const info = html.match(/<div class="vehicule-info">([\s\S]*?)<div class="et_pb_module/)?.[1] ?? '';
  const meta = htmlText(info.match(/<div class="meta">([\s\S]*?)<\/div>/)?.[1] ?? '');
  const items = [...(html.match(/<ul class="vehicule-details">([\s\S]*?)<\/ul>/)?.[1] ?? '').matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => htmlText(m[1]));
  const since = items.find((x) => /^Depuis le \d{2}\/\d{2}\/\d{4}$/i.test(x)) ?? null;
  return {
    price: euro(htmlText(info.match(/<div class="prix">([\s\S]*?)<\/div>/)?.[1] ?? '')), km: kmOf(meta),
    year: yearOf(meta.split('|')[1] ?? null) ?? yearOf(since), fuel: items.find((x) => /essence|diesel|hybride|[ée]lectrique|gpl|gnv|e85|éthanol/i.test(x)) ?? null,
    gearbox: gearboxOf(items.find((x) => /^(automatique|manuelle|auto|manu)/i.test(x)) ?? null),
  };
}

// ── infinit (Le Bon Plan Auto / Groupe Maurin, 18/11) : site React (Vite) rendu dans le navigateur ; la liste vient de
//    l'API PUBLIQUE de l'éditeur Infinit, « multipost-public.app.infinit.cc/api/public/inventory/profiles/<profil> »
//    (GET, sans clé ni jeton : le profil est l'identifiant public du garage, écrit en clair dans le script du site, comme
//    un numéro de concession). 100 par page, « total » et « pages » dans la réponse.
type InfItem = { id?: string; reference?: string | null; make?: string | null; model?: string | null; trim?: string | null; title?: string | null; price_cents?: number | null; registration_date?: string | null; manufacture_year?: number | null; fuel?: string | null; transmission?: string | null; odometer?: { value?: number | null; unit?: string | null } | null; body_type?: string | null; engine_power?: number | null; photo_urls?: string[] | null; site_name?: string | null; created_at?: string | null; is_in_transit?: boolean | null; status?: string | null };
const infSlug = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export function parseInfinitInventory(json: string, siteOrigin: string): { total: number | null; pages: number | null; vehicles: DealerVehicle[] } {
  let d: { items?: InfItem[]; total?: number; pages?: number };
  try { d = JSON.parse(json); } catch { return { total: null, pages: null, vehicles: [] }; }
  const vehicles: DealerVehicle[] = [];
  for (const it of d.items ?? []) {
    if (!it.id) continue;
    const price = it.price_cents != null && it.price_cents > 0 ? Math.round(it.price_cents / 100) : null;
    // Adresse de la fiche, construite comme le site (oT) : /voitures-occasions/<marque>/<modèle>/<finition>-<id>.
    const model = String(it.model ?? '').trim();
    const trim = String(it.trim ?? '').trim();
    const trimSlug = infSlug(model && trim.toLowerCase().startsWith(model.toLowerCase()) ? trim.slice(model.length) : trim) || infSlug(trim);
    const km = it.odometer?.value ?? null;
    vehicles.push({
      external_id: it.id, url: `${siteOrigin}/voitures-occasions/${infSlug(it.make) || 'vehicule'}/${infSlug(it.model) || 'modele'}/${trimSlug ? `${trimSlug}-${it.id}` : it.id}`,
      title: it.title ?? [it.make, it.model, it.trim].filter(Boolean).join(' '), brand: it.make ?? null, model: it.model ?? null, price,
      km: km != null ? Math.round(/mile/i.test(it.odometer?.unit ?? '') ? km * 1.609 : km) : null,
      year: it.manufacture_year ?? yearOf(it.registration_date ?? null), fuel: it.fuel ?? null, gearbox: gearboxOf(it.transmission ?? null),
      plate: null, vin: null, body: it.body_type ?? null, image: it.photo_urls?.[0] ?? null, listed_at: it.created_at ?? null,
      status: it.is_in_transit ? 'expected' : price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: it.engine_power ?? powerFromText(trim), location: it.site_name ?? null,
    });
  }
  return { total: typeof d.total === 'number' ? d.total : null, pages: typeof d.pages === 'number' ? d.pages : null, vehicles };
}
/** Profil Infinit lu dans le script principal du site (la littérale UUID qui précède le test « .infinitsite.com »). */
export function infinitProfileOf(js: string): string | null {
  if (!/multipost-public\.app\.infinit\.cc/.test(js)) return null;
  const at = js.indexOf('.infinitsite.com');
  const before = at > 0 ? js.slice(Math.max(0, at - 600), at) : '';
  return [...before.matchAll(/"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"/g)].pop()?.[1] ?? null;
}
export async function scrapeInfinit(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  const script = firstHtml.match(/<script type="module" crossorigin src="(\/assets\/index-[\w-]+\.js)">/)?.[1];
  const js = script ? await getTextPatient(origin + script) : null;
  const profile = js && js.status === 200 ? infinitProfileOf(js.text) : null;
  if (!profile) return { provider: 'infinit', total: null, declared: null, vehicles: [], pages: 0, warnings: ['site React sans API Infinit reconnue dans son script : vitrine non lue'] };
  const api = `https://multipost-public.app.infinit.cc/api/public/inventory/profiles/${profile}`;
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  let declared: number | null = null;
  let pages = 0;
  for (let p = 1; p <= 200; p++) {
    await sleep(PAGE_DELAY_MS);
    const r = await getTextPatient(`${api}?page=${p}&size=100&order_by=-created_at`, { headers: { Accept: 'application/json' } });
    if (r.status !== 200) { warnings.push(`API Infinit page ${p} : HTTP ${r.status}`); break; }
    const { total, pages: last, vehicles } = parseInfinitInventory(r.text, origin);
    declared = declared ?? total;
    pages = p;
    for (const v of vehicles) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); }
    if (vehicles.length === 0 || (last != null && p >= last)) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'infinit', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── pxcamm (Autopark Innsbruck, AT, 30/11) : site WordPress dont la bourse est le widget « AMM v3 » de pixelconcept
//    (cdn.dein.auto/pxc-amm-3), rendu dans le navigateur. La page porte <div id="am-marketplace" apikey="…"
//    apiurl="https://api.pixel-base.de/marketplace/v3-<n>/"> : la clé est l'identifiant public du widget, envoyé par tout
//    visiteur (comme le profil Infinit), pas un secret. Le widget lit GET <apiurl>vehicles/?apikey=…&culture=en-US&take=…
//    &skip=…&orderby=Price&orderdir=asc → { items, total } ; chaque voiture est STRUCTURÉE (marque, modèle, version, VIN,
//    km, kW/ch, énergie en « groups », boîte en « groups », 1re immatriculation, prix TTC + devise + « sur demande »,
//    réservation, type (neuve / démo / occasion), site, photo). Fiche : ?pxc-view=vehicle-details&slug=…&vehicle-id=<id>.
//    Périmètre : tout ce que la bourse affiche sans filtre (30/11 : 756 = 454 occasions et démos + 302 neuves).
type PxcNamed = { id?: number; name?: string | null; groups?: string[] | null } | null | undefined;
type PxcDate = { date?: string | null; dateString?: string | null } | null | undefined;
type PxcItem = {
  id?: number; manufacturer?: PxcNamed; model?: PxcNamed; modelExtension?: string | null; vin?: string | null; mileage?: number | null;
  kw?: number | null; hp?: number | null; fuel?: PxcNamed; gearbox?: PxcNamed; body?: PxcNamed; previousUsageType?: PxcNamed;
  dateOfFirstRegistration?: PxcDate; pluginHybrid?: boolean | null; hasReservation?: boolean | null;
  consumerPrice?: { totalPrice?: number | null; currency?: string | null; priceOnRequest?: boolean | null } | null;
  contact?: { name?: string | null; town?: string | null } | null; mediaItems?: Array<{ downloadUrl?: string | null; type?: string | null }> | null;
};
const PXC_FUEL: Record<string, string> = { gasoline: 'Essence', diesel: 'Diesel', elektro: 'Électrique', hybrid: 'Hybride', gas: 'GPL', hydrogen: 'Hydrogène' };
const pxcSlug = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/** Clé et adresse d'API du widget, lues dans la page (attributs du conteneur ; l'adresse aussi sur le script de chargement). */
export function pxcAmmConfig(html: string): { apikey: string; apiurl: string } | null {
  const div = html.match(/<div[^>]*id="am-marketplace"[^>]*>/)?.[0] ?? '';
  const apikey = div.match(/\bapikey="([^"]+)"/)?.[1] ?? null;
  const apiurl = div.match(/\bapiurl="([^"]+)"/)?.[1] ?? html.match(/<script[^>]*src="https?:\/\/cdn\.dein\.auto\/pxc-amm[^"]*"[^>]*\bapi-url="([^"]+)"/)?.[1] ?? null;
  return apikey && apiurl ? { apikey, apiurl: apiurl.replace(/\/+$/, '') + '/' } : null;
}
/** Page JSON de l'API pixelconcept → véhicules (fonction pure). `pageUrl` = adresse de la bourse, sans ses paramètres. */
export function parsePxcAmmPage(json: string, pageUrl: string): { total: number | null; vehicles: DealerVehicle[] } {
  let d: { items?: PxcItem[]; total?: number };
  try { d = JSON.parse(json); } catch { return { total: null, vehicles: [] }; }
  const vehicles: DealerVehicle[] = [];
  for (const it of d.items ?? []) {
    if (it.id == null) continue;
    const brand = it.manufacturer?.name?.trim() || null;
    const model = it.model?.name?.trim() || null;
    const version = (it.modelExtension ?? '').replace(/\s+/g, ' ').trim();
    const title = [brand, model, version].filter(Boolean).join(' ');
    const cp = it.consumerPrice;
    const onRequest = cp?.priceOnRequest === true;
    const price = onRequest ? null : priceOrNull(cp?.totalPrice);
    const fuelGroup = (it.fuel?.groups ?? [])[0] ?? '';
    const fuel = it.pluginHybrid && fuelGroup === 'hybrid' ? 'Hybride rechargeable' : PXC_FUEL[fuelGroup] ?? (it.fuel?.name?.trim() || null);
    const gearGroup = (it.gearbox?.groups ?? [])[0] ?? '';
    const gearbox = gearGroup === 'automatic' ? 'Automatique' : gearGroup === 'manual' ? 'Manuelle' : fuelGroup === 'elektro' ? 'Automatique' : gearboxOf(it.gearbox?.name);
    const u = new URL(pageUrl); u.search = ''; u.hash = '';
    u.searchParams.set('pxc-view', 'vehicle-details'); u.searchParams.set('slug', pxcSlug(title) || String(it.id)); u.searchParams.set('vehicle-id', String(it.id));
    const hp = num(it.hp), kw = num(it.kw);
    vehicles.push({
      external_id: String(it.id), url: u.toString(), title, brand, model, price,
      km: it.mileage != null && it.mileage >= 0 ? Math.round(it.mileage) : null,
      year: yearOf(it.dateOfFirstRegistration?.date ?? it.dateOfFirstRegistration?.dateString ?? null),
      fuel, gearbox, plate: null, vin: it.vin?.trim() || null, body: it.body?.name?.trim() || null,
      image: it.mediaItems?.find((m) => !m.type || /image/i.test(m.type))?.downloadUrl ?? null, listed_at: null,
      status: it.hasReservation ? 'reserved' : price == null ? 'price_on_request' : null,
      currency: cp?.currency?.trim() || 'EUR',
      power_ch: hp != null && hp > 0 ? Math.round(hp) : kw != null && kw > 0 ? Math.round(kw * 1.36) : powerFromText(version),
      location: it.contact?.town?.trim() || it.contact?.name?.trim() || null,
    });
  }
  return { total: typeof d.total === 'number' ? d.total : null, vehicles };
}
export async function scrapePxcAmm(url: string, firstHtml: string): Promise<DealerStockResult> {
  const cfg = pxcAmmConfig(firstHtml);
  if (!cfg) return { provider: 'pxcamm', total: null, declared: null, vehicles: [], pages: 0, warnings: ['widget pixelconcept sans clé ni adresse d\'API dans la page : vitrine non lue'] };
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const warnings: string[] = [];
  let declared: number | null = null;
  let pages = 0;
  const TAKE = 100;
  for (let skip = 0, guard = 0; guard < 200; guard++) {
    if (pages > 0) await sleep(PAGE_DELAY_MS);
    const r = await getTextPatient(`${cfg.apiurl}vehicles/?apikey=${encodeURIComponent(cfg.apikey)}&culture=en-US&orderby=Price&orderdir=asc&take=${TAKE}&skip=${skip}`, { headers: { Accept: 'application/json' } });
    if (r.status !== 200) { warnings.push(`API pixelconcept (skip=${skip}) : HTTP ${r.status}`); break; }
    const { total, vehicles } = parsePxcAmmPage(r.text, url);
    declared = declared ?? total;
    pages++;
    let fresh = 0;
    for (const v of vehicles) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); fresh++; }
    if (vehicles.length === 0 || fresh === 0 || (declared != null && out.length >= declared)) break;
    skip += vehicles.length;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'pxcamm', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── acaicms (Domingo Alonso Ocasión, Canaries, 18/11) : CMS « Acai » de Coco Solution. La liste est rendue côté
//    serveur, 21 cartes triées par prix croissant (à prix égal : km décroissant), et la page annonce le compte du
//    filtre courant (window.COUNT_LISTADO_MODELOS). « Ver más » passe par /hooks/getModelList/ avec un jeton
//    (X-Hooks-Token lu dans la page) : INTERDIT. Mais la page honore les filtres d'URL « precio_final=min,max » et
//    « kilometros=min,max » : on lit tout par un CURSEUR DE PRIX (fenêtre [p, ∞[ qui repart du prix de la 21e carte),
//    et, quand plus de 21 voitures ont le même prix, par un curseur de km à ce prix. Sans jeton, sans clé.
//    Périmètre : le catalogue entier « /coches/ ». Les pages SEO (« /ocasion/ », « /km-0/ », « /ocasion/tenerife/ »)
//    portent un filtre maison (tags_del_vehiculo) qui ne se combine PAS avec la fenêtre de prix (18/11 : /ocasion/
//    annonce 1 153, /ocasion/?precio_final=0,9999999 en annonce 1 234, motos comprises) ; sur /coches/ les deux
//    comptes concordent. Les pages d'île ne filtrent rien (/ocasion/tenerife/ = /ocasion/ = /ocasion/las-palmas/).
const ACAI_FUEL = /gasolin|gasoil|di[eé]sel|el[eé]ctric|h[ií]brid|enchufable|\bglp\b|\bgnc\b|\bgas\b|hidr[oó]geno|etanol/i;
const ACAI_GEAR = /manual|autom|dsg|cvt|secuencial|sin caja|robotizad|embrague/i;
const acaiSlug = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/** Boîte « Sin definir » sur la carte ET sur la fiche (Škoda Scala d79de, 18/11) : lue dans la version quand elle
 *  la dit (« DSG7 », « Manual 5 vel. », « MT6 », « AT8 »…) ; une électrique est à rapport unique (automatique). */
function acaiGearFromVersion(version: string, fuel: string | null): string | null {
  if (/\b(dsg\d?|dct\d?|edc|eat\d?|e-?cvt|cvt|s[- ]?tronic|steptronic|tiptronic|autom[aá]tic[oa]?|at\d|aut\.?)\b/i.test(version)) return 'Automatique';
  if (/\b(manual|mt\d|\d\s?vel\.?)\b/i.test(version)) return 'Manuelle';
  if (fuel && /el[eé]ctric/i.test(fuel)) return 'Automatique';
  return null;
}
/** Cartes d'une page de liste Acai → véhicules (fonction pure). */
export function parseAcaiCards(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.split(/class="cursor-pointer click-a-child"/).slice(1)) {
    const head = part.match(/<h3 class="ignore_toc"><a[^>]*href="([^"]+)"[^>]*>\s*<span[^>]*>([^<]*)<\/span>\s*<strong[^>]*>([^<]*)<\/strong>/);
    if (!head) continue;
    const path = head[1].replace(/^https?:\/\/[^/]+/, '');
    const id = path.replace(/^\/+|\/+$/g, ''); // « citroen/c1-puretech-82cv-feel-5-puertas-658bb » (le suffixe seul, 5 hexa, n'est pas unique)
    if (!id) continue;
    const brandSlug = path.split('/').filter(Boolean)[0] ?? '';
    const label = htmlText(head[2]); // « CITROËN C3 », « HONDA MOTOS PCX », « SUZUKI »
    const version = htmlText(head[3]); // « C3 PureTech 83 S&S Feel Pack »
    // Marque = les premiers mots du libellé dont le slug vaut le 1er segment du lien (« HONDA MOTOS » ↔ /honda-motos/).
    const words = label.split(' ').filter(Boolean);
    let n = 0;
    for (let i = 1; i <= words.length && !n; i++) if (acaiSlug(words.slice(0, i).join(' ')) === brandSlug) n = i;
    if (!n) n = 1;
    const brand = words.slice(0, n).join(' ') || null;
    const model = words.slice(n).join(' ') || version.split(' ')[0] || null;
    // Ligne « 2017 | 107854 KM | Gasolina | MANUAL » (km ou boîte parfois absents : motos, électriques).
    const specs = [...(part.match(/<div class="flex flex-wrap[^"]*">([\s\S]*?)<\/div>/)?.[1] ?? '').matchAll(/<span[^>]*>([^<]*)<\/span>/g)]
      .map((m) => htmlText(m[1])).filter(Boolean);
    const fuel = specs.find((s) => ACAI_FUEL.test(s)) ?? null;
    const gearRaw = specs.find((s) => ACAI_GEAR.test(s) && !ACAI_FUEL.test(s)) ?? null; // « Sin definir » → null
    const gearbox = gearRaw == null ? acaiGearFromVersion(version, fuel) : /sin caja/i.test(gearRaw) ? 'Automatique' : gearboxOf(gearRaw);
    const price = euro(htmlText(part.match(/<strong class="text-blue-400[^"]*">([\s\S]*?)<\/strong>/)?.[1] ?? '')); // prix comptant (« Financiado » ignoré)
    const startsWithModel = model != null && version.toLowerCase().startsWith(model.toLowerCase());
    out.push({
      external_id: id, url: origin + '/' + id + '/',
      title: (startsWithModel ? [brand, version] : [brand, model, version]).filter(Boolean).join(' '),
      brand, model, price, km: kmOf(specs.find((s) => /^\d[\d.\s]*\s*km$/i.test(s))), year: num(specs.find((s) => /^(19|20)\d{2}$/.test(s))),
      fuel, gearbox, plate: null, vin: null, body: null,
      image: part.match(/data-src="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: price == null ? 'price_on_request' : null, currency: 'EUR', power_ch: powerFromText(version),
    });
  }
  return out;
}
/** Compte annoncé par le site pour le filtre de la page (« 1872 » sur /coches/ le 18/11). */
export const acaiCount = (html: string): number | null => num(html.match(/window\.COUNT_LISTADO_MODELOS\s*=\s*(\d+)/)?.[1]);
async function scrapeAcai(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  let pages = 1;
  // Fail-open : une coupure réseau (« other side closed ») est reprise une fois, puis rend la lecture partielle (HTTP 0).
  const get = async (u: string): Promise<{ status: number; text: string }> => {
    for (let attempt = 0; attempt < 2; attempt++) {
      await sleep(attempt ? 3000 : 350); pages++;
      try { return await getTextPatient(u); } catch (e) { if (attempt) warnings.push(`${u} : ${e instanceof Error ? e.message : String(e)}`); }
    }
    return { status: 0, text: '' };
  };
  // Catalogue entier : « /coches/ » sans filtre maison (voir plus haut) ; une page SEO y est ramenée, en le disant.
  const catalog = `${origin}/coches/`;
  let html = firstHtml;
  if (new URL(url).pathname !== '/coches/' || new URL(url).search) {
    const r = await get(catalog);
    if (r.status !== 200 || acaiCount(r.text) == null) return { provider: 'acaicms', total: null, declared: null, vehicles: [], pages, warnings: [`catalogue ${catalog} illisible (HTTP ${r.status})`] };
    warnings.push(`page ${new URL(url).pathname} : filtres du site non combinables avec la fenêtre de prix — lecture du catalogue entier ${catalog}`);
    html = r.text;
  }
  const declared = acaiCount(html);
  const add = (h: string): DealerVehicle[] => {
    const cards = parseAcaiCards(h, origin);
    for (const v of cards) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); }
    return cards;
  };
  const windowUrl = (price: string, km?: string) => `${catalog}?precio_final=${encodeURIComponent(price)}${km ? `&kilometros=${encodeURIComponent(km)}` : ''}`;
  const first = add(html);
  if (declared != null && first.length >= declared) return { provider: 'acaicms', total: declared, declared, vehicles: out, pages, warnings };
  const TOP = 9_999_999;
  let lo = 0;
  for (let guard = 0; guard < 600; guard++) {
    const r = await get(windowUrl(`${lo},${TOP}`));
    if (r.status !== 200) { warnings.push(`fenêtre de prix ≥ ${lo} € : HTTP ${r.status} — relevé partiel`); break; }
    const count = acaiCount(r.text);
    if (lo === 0 && count != null && declared != null && count !== declared) warnings.push(`le site annonce ${declared} voitures mais ${count} dans la fenêtre de prix complète`);
    const cards = add(r.text);
    if (count == null || cards.length === 0 || count <= cards.length) break; // le reste tenait sur cette page : fini
    const pmax = Math.max(...cards.map((c) => c.price ?? 0));
    if (pmax > lo) { lo = pmax; continue; } // la fenêtre suivante repart du prix de la dernière carte (doublons écartés)
    // Plus de 21 voitures au prix « lo » : à ce prix le site trie par km décroissant → curseur de km.
    let kmHi = TOP;
    for (let g = 0; g < 200; g++) {
      const r2 = await get(windowUrl(`${lo},${lo}`, `0,${kmHi}`));
      if (r2.status !== 200) { warnings.push(`prix ${lo} €, km ≤ ${kmHi} : HTTP ${r2.status} — relevé partiel`); break; }
      const c2 = acaiCount(r2.text);
      const cards2 = add(r2.text);
      if (c2 == null || cards2.length === 0 || c2 <= cards2.length) break;
      const kmin = Math.min(...cards2.map((c) => c.km ?? 0));
      if (kmin < kmHi) kmHi = kmin;
      else { warnings.push(`${c2} voitures à ${lo} € et ${kmin} km : au-delà de 21, non distinguables par l'adresse`); break; }
    }
    lo += 1;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'acaicms', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── carmarketb2c (Ayvens France, 18/11) : boutique VO grand public d'Ayvens (Angular rendu serveur, mêmes pages
//    pour tous les pays : /fr-fr/, /de-de/, /es-es/…). La page catalogue embarque dans <script id="app-root-state">
//    la réponse COMPLÈTE de l'API du site (« …/rms/carmarket/b2c/vehicleads?…&financeModes=cash » : count + items)
//    — 451/451 en France, 274/274 en Allemagne, 556/556 en Espagne. Une seule requête, aucune clé : id, marque,
//    modèle, version, année, km, énergie, boîte, carrosserie, plaque (reference), photo, mise en ligne, réservé,
//    prix comptant TTC. (Le site pro « Ayvens Carmarket », aldcarmarket.com, exige un compte : non lu.)
interface CmItem {
  id?: string | number; make?: string; model?: string; version?: string; modelYear?: number; firstRegistrationYear?: number;
  mileageValue?: number; mileageUnit?: string; bodyType?: string; gearBoxType?: string; fuelType?: string; location?: string;
  reference?: string; pictureUrl?: string; startDateUtc?: string; isReserved?: boolean; status?: string;
  financeData?: Array<{ financeMode?: string; price?: number; currency?: string }>;
}
/** État Angular (TransferState) : « &q; » = guillemet, « &a; » = &, « &s; » = ', « &l; » / « &g; » = < / >. */
function carmarketState(html: string): Record<string, unknown> | null {
  const raw = html.match(/<script id="(?:app-root-state|ng-state|serverApp-state)" type="application\/json">([\s\S]*?)<\/script>/)?.[1];
  if (!raw) return null;
  for (const txt of [raw, raw.replace(/&(a|q|s|l|g);/g, (_, c: string) => ({ a: '&', q: '"', s: "'", l: '<', g: '>' } as Record<string, string>)[c])]) {
    try { return JSON.parse(txt) as Record<string, unknown>; } catch { /* forme suivante */ }
  }
  return null;
}
const CM_BODY: Record<string, string> = { berl: 'Berline', suv: 'SUV', break: 'Break', st_wagon: 'Break', fourg: 'Fourgon', monos: 'Monospace', micro: 'Citadine', cabri: 'Cabriolet', coupe: 'Coupé' };
// « Start/Stop » → « Start-Stop », « - xDrive30e » → « -xDrive30e », « Série » → « Serie » (liens vérifiés FR 48/48, DE 48/48, ES 48/48).
const cmSlug = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/\//g, ' ').replace(/[^A-Za-z0-9 -]/g, '').trim().replace(/[\s-]+/g, '-');
/** Fonction pure : page catalogue → annoncé + véhicules (mode « cash » = achat comptant, « leasing » = LLD). */
export function parseCarmarketCatalog(html: string, pageUrl: string): { declared: number | null; vehicles: DealerVehicle[]; complete: boolean } | null {
  const state = carmarketState(html);
  if (!state) return null;
  const u = new URL(pageUrl);
  const mode = u.searchParams.get('financetype') === 'leasing' ? 'leasing' : 'cash';
  const culture = u.pathname.split('/').filter(Boolean)[0] ?? 'fr-fr';
  const lists = Object.entries(state).filter(([k, v]) => /\/carmarket\/b2c\/vehicleads\?/.test(k) && v && typeof v === 'object' && Array.isArray((v as { items?: unknown }).items)) as Array<[string, { count?: number; items: CmItem[] }]>;
  if (!lists.length) return null;
  // La réponse filtrée sur le mode de la page d'abord, sinon la plus grande (puis filtre sur le mode).
  const [, list] = lists.find(([k]) => k.includes(`financeModes=${mode}`)) ?? lists.sort((a, b) => (b[1].count ?? 0) - (a[1].count ?? 0))[0];
  const vehicles: DealerVehicle[] = [];
  for (const it of list.items) {
    const fin = (it.financeData ?? []).find((f) => f.financeMode === mode);
    if (!fin || it.id == null) continue;
    const id = String(it.id);
    const make = it.make ?? '';
    const model = it.model ?? '';
    const version = it.version ?? '';
    const price = typeof fin.price === 'number' && fin.price > 0 ? Math.round(fin.price) : null;
    const km = typeof it.mileageValue === 'number' ? Math.round(/mi/i.test(it.mileageUnit ?? '') ? it.mileageValue * 1.609 : it.mileageValue) : null;
    const status: DealerVehicleStatus | null = it.isReserved ? 'reserved' : it.status && it.status !== 'onsale' ? 'sold' : price == null ? 'price_on_request' : null;
    vehicles.push({
      external_id: id, url: `${u.origin}/${culture}/car/${cmSlug(make)}/${cmSlug(model)}/${cmSlug(version) || '-'}/${id}?financetype=${mode}`,
      title: [make, model, version].filter(Boolean).join(' '), brand: make || null, model: model || null,
      price, km, year: it.firstRegistrationYear ?? it.modelYear ?? null,
      fuel: it.fuelType ?? null, gearbox: gearboxOf(it.gearBoxType ?? null),
      plate: /[A-Z]/i.test(it.reference ?? '') && /\d/.test(it.reference ?? '') ? it.reference! : null, vin: null, // DE : « 350518268 » = référence interne, pas une plaque
      body: it.bodyType ? (CM_BODY[it.bodyType.toLowerCase()] ?? it.bodyType) : null, image: it.pictureUrl ?? null,
      listed_at: it.startDateUtc ? new Date(it.startDateUtc).toISOString() : null, status,
      currency: fin.currency ?? 'EUR', power_ch: powerFromText(version), location: it.location ?? null,
    });
  }
  const declared = typeof list.count === 'number' ? list.count : null;
  return { declared, vehicles, complete: declared == null || list.items.length >= declared };
}
async function scrapeCarmarketB2c(url: string, firstHtml: string): Promise<DealerStockResult> {
  let html = firstHtml;
  // Une fiche pointée sur l'accueil du pays : on lit son catalogue « achat comptant ».
  if (!/\/catalog\b/.test(new URL(url).pathname)) {
    const lang = new URL(url).pathname.split('/').filter(Boolean)[0] ?? 'fr-fr';
    url = `${new URL(url).origin}/${lang}/catalog?financetype=cash`;
    await sleep(350);
    try { html = (await getTextPatient(url)).text; } catch { html = ''; }
  }
  const r = parseCarmarketCatalog(html, url);
  if (!r) return { provider: 'carmarketb2c', total: null, declared: null, vehicles: [], pages: 1, warnings: ['état de la page (app-root-state) illisible ou sans liste de véhicules'] };
  const warnings: string[] = [];
  if (!r.complete) warnings.push(`la page n'embarque que ${r.vehicles.length} véhicule(s) sur ${r.declared} annoncé(s) — relevé partiel`);
  return { provider: 'carmarketb2c', total: r.declared ?? r.vehicles.length, declared: r.declared, vehicles: r.vehicles, pages: 1, warnings };
}

// ── dtcvm « vm-next » sans liste (Bennie Wilmink, 18/11) : même plugin voorraad de Powerkraut / DTC Media que Bochane,
//    Wassink, Zeeuw & Zeeuw, Kooijman, mais en version « next » pure : /voorraad/ n'est qu'un gabarit Vue vide
//    (« vm-c-results », v-cloak), sans initialHits ni #nextVoorraad / seoListingFilters. Les voitures y arrivent de
//    l'API ESP de DTC Media appelée avec une clé publique de la page : INTERDIT ici. Mais le plugin publie le plan
//    de site « voorraad-sitemap.xml » (une fiche par voiture, toutes sortes), et chaque fiche, rendue côté serveur,
//    porte un JSON-LD « Car » complet (marque, modèle, prix, km, année, énergie, boîte, carrosserie, puissance,
//    vendeur) ; le <title> dit la sorte (« … Occasion €23.400,- … », « Nieuw … », « Demo »).
//    Identifiant = numéro final de l'adresse = voertuignr_hexon du lecteur classique (vérifié sur Bochane, 5 / 5).
type LdCar = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** Fiche détail vm-next → véhicule + sorte (« occasion », « nieuw », « demo »). Fonction pure. */
export function parseDtcVmNextDetail(html: string, url: string): { vehicle: DealerVehicle; soort: string | null } | null {
  let car: LdCar | null = null;
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const d = JSON.parse(m[1]) as LdCar;
      const list: LdCar[] = Array.isArray(d) ? d : Array.isArray(d['@graph']) ? d['@graph'] : [d];
      car = list.find((x) => x && (x['@type'] === 'Car' || (Array.isArray(x['@type']) && x['@type'].includes('Car')))) ?? null;
    } catch { /* bloc suivant */ }
    if (car) break;
  }
  if (!car) return null;
  const pageTitle = (html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '').trim();
  const cond = String(car.offers?.itemCondition ?? '');
  const soort = /\bOccasion\b/i.test(pageTitle) ? 'occasion' : /\bDemo\b/i.test(pageTitle) ? 'demo' : /^Nieuw\b/i.test(pageTitle) ? 'nieuw'
    : /UsedCondition/.test(cond) ? 'occasion' : /NewCondition/.test(cond) ? 'nieuw' : null;
  const id = url.match(/-(\d{6,})\/?(?:[?#].*)?$/)?.[1] ?? (car.sku ? String(car.sku) : url);
  const mileage = car.mileageFromOdometer ?? {};
  const kmRaw = num(mileage.value);
  const power = car.vehicleEngine?.enginePower ?? {};
  const pw = num(power.value);
  const price = priceOrNull(car.offers?.price);
  const name = String(car.name ?? '').replace(/\s*\|\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const img = Array.isArray(car.image) ? car.image[0] : car.image;
  return {
    soort,
    vehicle: {
      external_id: id, url: String(car.url ?? url), title: name, brand: car.brand?.name ?? null, model: car.model ? String(car.model) : null,
      price, km: kmRaw == null ? null : Math.round(/SMI/i.test(String(mileage.unitCode ?? '')) ? kmRaw * 1.609 : kmRaw),
      year: num(car.productionDate) ?? num(car.vehicleModelDate) ?? num(String(car.dateVehicleFirstRegistered ?? '').slice(0, 4)),
      fuel: car.vehicleEngine?.fuelType ?? car.fuelType ?? null, gearbox: gearboxOf(car.vehicleTransmission ?? null),
      plate: null, vin: car.vehicleIdentificationNumber ?? null, body: car.bodyType ?? null,
      image: typeof img === 'string' ? img : img?.contentUrl ?? null, listed_at: null,
      status: statusFromText(/verkocht|gereserveerd/i.test(pageTitle) ? pageTitle : null) ?? (price == null ? 'price_on_request' : null),
      currency: car.offers?.priceCurrency ?? 'EUR',
      power_ch: pw == null ? null : /KWT/i.test(String(power.unitCode ?? '')) ? Math.round(pw * 1.35962) : Math.round(pw), // N12 = ch (PS)
      location: car.offers?.seller?.name ?? null,
    },
  };
}
/** Sortes demandées : « soort[]=occasion » de l'adresse, sinon les filtres initiaux de la page (sans lire la clé). */
function vmNextSoorts(url: string, html: string): Set<string> {
  const u = new URL(url);
  const fromUrl = [...u.searchParams.entries()].filter(([k]) => /^soort(\[\d*\])?$/.test(k)).map(([, v]) => v.toLowerCase());
  if (fromUrl.length) return new Set(fromUrl);
  try {
    const f = JSON.parse(html.match(/"initialFilters":(\{[^{}]*\})/)?.[1] ?? '{}') as { soort?: unknown };
    if (Array.isArray(f.soort)) return new Set(f.soort.map((x) => String(x).toLowerCase()));
  } catch { /* pas de filtre */ }
  return new Set();
}
async function scrapeDtcVmNext(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  const soorts = vmNextSoorts(url, firstHtml);
  // Plans de site du plugin : l'index Yoast d'abord (voorraad-sitemap.xml, voorraad-sitemap2.xml…), sinon le plan direct.
  let maps: string[] = [];
  const safeGet = async (u: string): Promise<{ status: number; text: string }> => {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) await sleep(3000);
      try { return await getTextPatient(u); } catch { /* reprise une fois */ }
    }
    return { status: 0, text: '' };
  };
  const idx = await safeGet(`${origin}/sitemap_index.xml`);
  if (idx.status === 200) maps = [...idx.text.matchAll(/<loc>([^<]*voorraad-sitemap\d*\.xml)<\/loc>/g)].map((m) => m[1].trim());
  if (!maps.length) maps = [`${origin}/voorraad-sitemap.xml`];
  const locs: string[] = [];
  for (const sm of maps) {
    await sleep(350);
    const r = await safeGet(sm);
    if (r.status !== 200) { warnings.push(`plan de site ${sm} : HTTP ${r.status}`); continue; }
    for (const m of r.text.matchAll(/<loc>([^<]+)<\/loc>/g)) if (/\/voorraad\/.+-\d{6,}\/?$/.test(m[1].trim())) locs.push(m[1].trim());
  }
  const unique = [...new Set(locs)];
  if (!unique.length) return { provider: 'dtcvm', total: null, declared: null, vehicles: [], pages: 1, warnings: [...warnings, 'vitrine « vm-next » : plan de site sans fiche de véhicule'] };
  const cap = Math.min(unique.length, 2500);
  if (cap < unique.length) warnings.push(`plan de site : ${unique.length} fiches, ${cap} lues (plafond) — relevé partiel`);
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const bySoort = new Map<string, number>();
  let failed = 0;
  for (const loc of unique.slice(0, cap)) {
    await sleep(350);
    const r = await safeGet(loc);
    if (r.status === 404 || r.status === 410) continue; // fiche retirée depuis la génération du plan
    if (r.status !== 200) { failed++; if (failed <= 5) warnings.push(`fiche ${loc} : HTTP ${r.status}`); continue; }
    const d = parseDtcVmNextDetail(r.text, loc);
    if (!d) { failed++; if (failed <= 5) warnings.push(`fiche ${loc} : pas de JSON-LD Car`); continue; }
    bySoort.set(String(d.soort), (bySoort.get(String(d.soort)) ?? 0) + 1);
    if (soorts.size && (!d.soort || !soorts.has(d.soort))) continue;
    if (seen.has(d.vehicle.external_id)) continue;
    seen.add(d.vehicle.external_id); out.push(d.vehicle);
  }
  if (failed) warnings.push(`${failed} fiche(s) illisible(s) : relevé partiel, les disparus de ce relevé sont à vérifier`);
  warnings.push(`vitrine « vm-next » lue par le plan de site : ${unique.length} fiches (${[...bySoort].map(([k, n]) => `${k} ${n}`).join(', ')}), ${out.length} retenues (${soorts.size ? [...soorts].join(' + ') : 'toutes sortes'})`);
  // Pas de total annoncé sans la clé de l'API : le compte de la sorte demandée dans le plan de site en tient lieu.
  return { provider: 'dtcvm', total: out.length, declared: failed ? null : out.length, vehicles: out, pages: 1 + maps.length + cap, warnings };
}

// ── audaris (J.W. Handelsgesellschaft, www.jwhg.tech, 14/11) : vitrine « Webdesign by audaris.de » — la page
//    /angebote/ ne contient AUCUNE voiture : le widget widget-showroom-cms.audaris.de les charge depuis l'API publique
//    d'audaris, sans clé ni compte (preuve 14/11 : GET …/v1/clients/2682/website-vehicles?website=<id>&limit=500 → 200,
//    « total »: 784 ; sans le paramètre website → HTTP 500). Le client (client_id) et le site (audaris_id) sont dans
//    `let defaultSettings = {"audaris_id":"…","client_id":2682,…,"showroomPath":"/angebote/","detailUrlMode":…}`.
//    Chaque véhicule : marque, modèle, version (title), km, 1re immatriculation, énergie (engineType), boîte
//    (gearboxType), prix, VIN, n° interne, photos, date de création. 500 par page (« skip »), tri stable par date de
//    création (paramètres « sort[0][field] » comme le widget ; un tri en JSON est ignoré par l'API).
const AUDARIS_API = 'https://api.x.aks-prod.audaris.net/v1';
const AUDARIS_FUEL: Record<string, string> = {
  DIESEL: 'Diesel', PETROL: 'Benzin', PETROL_E10: 'Benzin', PETROL_SUPER: 'Benzin', PETROL_SUPER_PLUS: 'Benzin',
  ELECTRIC: 'Elektro', HYBRID_PETROL: 'Hybrid (Benzin/Elektro)', HYBRID_PETROL_E10: 'Hybrid (Benzin/Elektro)',
  HYBRID_DIESEL: 'Hybrid (Diesel/Elektro)', LPG: 'Autogas (LPG)', CNG: 'Erdgas (CNG)', HYDROGEN: 'Wasserstoff',
};
interface AudarisConfig { clientId: number; websiteId: string; showroomPath: string; urlMode: string }
export function audarisConfig(html: string): AudarisConfig | null {
  const m = html.match(/defaultSettings\s*=\s*(\{"audaris_id":"[0-9a-f]{24}","client_id":\d+[\s\S]*?\});\s*\n/);
  let s: Record<string, unknown> | null = null;
  if (m) { try { s = JSON.parse(m[1]) as Record<string, unknown>; } catch { s = null; } }
  // Repli : les deux identifiants seuls (le JSON complet peut évoluer).
  const websiteId = String(s?.audaris_id ?? html.match(/"audaris_id":"([0-9a-f]{24})"/)?.[1] ?? '');
  const clientId = num(s?.client_id ?? html.match(/"client_id":(\d+)/)?.[1]);
  if (!websiteId || clientId == null) return null;
  return { clientId, websiteId, showroomPath: String(s?.showroomPath ?? '/angebote/').replace(/\/?$/, '/'), urlMode: String(s?.detailUrlMode ?? 'VEHICLE_ID') };
}
type AudarisAd = {
  audaris_id?: string; vehicle?: { audaris_id?: string }; manufacturerName?: string; modelName?: string; title?: string;
  mileage?: number | null; registration?: string | null; engineType?: string | null; fuels?: string[] | null; gearboxType?: string | null;
  price?: number | null; priceConsumer?: number | null; priceOnRequest?: boolean | null; vin?: string | null; numberPlate?: string | null;
  internalNumber?: string | null; vehicleClientInternalNumber?: string | null; enginePower?: number | null; categories?: string[] | null;
  images?: Array<{ full?: string }> | null; vehicleCreatedAt?: string | null; isInStock?: boolean | null; reservedUntil?: string | null;
  usageState?: string | null; locationName?: string | null; numberOfGears?: number | null;
};
/** Adresse de la fiche, construite comme le widget (route « /angebote/:marque/:marque-modèle-titre/:numéro/ »). */
function audarisUrl(origin: string, cfg: AudarisConfig, a: AudarisAd): string {
  const vid = a.vehicle?.audaris_id ?? a.audaris_id ?? '';
  const number = cfg.urlMode === 'INTERNAL_NUMBER' ? a.internalNumber : cfg.urlMode === 'VEHICLE_CLIENT_INTERNAL_NUMBER' ? a.vehicleClientInternalNumber : cfg.urlMode === 'VIN' ? a.vin : vid;
  const dash = (s: string | undefined) => String(s ?? '').replace(/[^a-zA-Z0-9]+/g, '-');
  const words = String(a.title ?? '').split(/[^a-zA-Z0-9]+/).filter(Boolean).reduce((acc, w) => (acc.length < 20 ? `${acc}-${w}` : acc), '');
  const make = dash(a.manufacturerName);
  const path = `${cfg.showroomPath}${make.toLowerCase()}/${`${make}-${dash(a.modelName)}${words}`.toLowerCase()}/${encodeURIComponent(number || vid)}/`;
  return `${origin}${path}${number ? '' : `?vId=${vid}`}`;
}
/** Une annonce de l'API audaris → véhicule ADA (fonction pure). */
export function audarisToVehicle(a: AudarisAd, origin: string, cfg: AudarisConfig): DealerVehicle | null {
  const id = a.vehicle?.audaris_id ?? a.audaris_id;
  if (!id) return null;
  const raw = a.priceOnRequest ? null : priceOrNull(a.price ?? a.priceConsumer);
  const price = raw != null ? Math.round(raw) : null; // l'API rend des flottants (« 82989.9999999996 » pour 82 990 €)
  const fuelKey = String(a.engineType ?? '').toUpperCase();
  const fuel = AUDARIS_FUEL[fuelKey] ?? (fuelKey ? fuelKey.toLowerCase() : (a.fuels ?? []).join(' / ').toLowerCase() || null);
  const status: DealerVehicleStatus | null = a.reservedUntil ? 'reserved' : a.isInStock === false ? 'expected' : price == null ? 'price_on_request' : null;
  const kw = num(a.enginePower);
  return {
    external_id: id, url: audarisUrl(origin, cfg, a), title: [a.manufacturerName, a.modelName, a.title].filter(Boolean).join(' '),
    brand: a.manufacturerName ?? null, model: a.modelName ?? null, price, currency: 'EUR',
    km: num(a.mileage), year: num(String(a.registration ?? '').slice(0, 4)), fuel,
    // Électrique sans boîte renseignée (3 sur 784 le 14/11, « numberOfGears »: 1) : réducteur à un rapport = automatique.
    gearbox: gearboxOf(a.gearboxType ?? null) ?? (fuelKey === 'ELECTRIC' || a.numberOfGears === 1 ? 'Automatique' : null),
    plate: a.numberPlate || null, vin: a.vin || null, body: (a.categories ?? [])[0]?.split('\u001e').pop()?.toLowerCase() ?? null,
    image: a.images?.[0]?.full ?? null, listed_at: a.vehicleCreatedAt ? new Date(a.vehicleCreatedAt).toISOString() : null, status,
    power_ch: kw != null ? Math.round(kw * 1.35962) : null, location: a.locationName ?? null,
  };
}
async function scrapeAudaris(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const cfg = audarisConfig(firstHtml);
  if (!cfg) return { provider: 'audaris', total: null, declared: null, vehicles: [], pages: 1, warnings: ['configuration audaris (client_id / audaris_id) introuvable dans la page'] };
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const LIMIT = 500;
  let declared: number | null = null;
  let pages = 0;
  for (let skip = 0; pages < 100; skip += LIMIT) {
    if (pages > 0) await sleep(SITE_DELAY_MS);
    const api = `${AUDARIS_API}/clients/${cfg.clientId}/website-vehicles?website=${encodeURIComponent(cfg.websiteId)}&skip=${skip}&limit=${LIMIT}`
      + '&sort%5B0%5D%5Bfield%5D=vehicleCreatedAt&sort%5B0%5D%5Border%5D=ASC';
    const r = await getTextPatient(api, { headers: { accept: 'application/json', origin, referer: url } });
    if (r.status !== 200) { warnings.push(`API audaris (décalage ${skip}) : HTTP ${r.status}`); break; }
    let d: { total?: number; data?: AudarisAd[] };
    try { d = JSON.parse(r.text); } catch { warnings.push(`API audaris (décalage ${skip}) : réponse illisible`); break; }
    pages++;
    declared = declared ?? num(d.total);
    let added = 0;
    for (const a of d.data ?? []) {
      const v = audarisToVehicle(a, origin, cfg);
      if (!v || seen.has(v.external_id)) continue;
      seen.add(v.external_id); out.push(v); added++;
    }
    if (added === 0 || (d.data ?? []).length < LIMIT || (declared != null && out.length >= declared)) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'audaris', total: declared ?? out.length, declared, vehicles: out, pages: Math.max(1, pages), warnings };
}

// ── kleynvans (Kleyn Vans / Bestelbus.nl, Vuren, 14/11) : site maison du groupe Kleyn (bestelbus.nl, kleynvans.com,
//    camionette.eu — kleynvans.nl ne répond plus : HTTP 522 de Cloudflare). Page « /nl/voorraad » : 30 cartes
//    <div class="vehicle-card …" data-price="9450"> (titre, Nr., Soort, Carrosserievorm, Registratiejaar « 2022-2 »,
//    KM stand, Versnellingsbak, Motor capaciteit « 101 PK », prix EUR « Excl. BTW »), total « data-resultscount="605" ».
//    Pages suivantes : GET /nl/load-more-results?facet=<filtres>&page=N → JSON { result_count, vehicleCards (HTML des
//    mêmes cartes), nextPage } (route lue dans data-route, sans clé). L'ÉNERGIE n'est PAS sur la carte : elle est lue
//    par le filtre du site — une lecture par valeur du filtre « filters.drivetrain.fuel_type » (diesel 560,
//    elektrisch 29, benzine 10, aardgas 2 le 14/11) ; un véhicule dans deux filtres (4 : Transit Custom PHEV ×3,
//    Multivan « Hybride » — elektrisch ET benzine) est un hybride ; hors de tous (8 sur 605 : arrivages pas encore
//    inspectés, « Brandstof : - » sur la fiche) il reste sans énergie.
export function parseKleynCards(html: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  const meta = (card: string, key: string): string | null => {
    const m = card.match(new RegExp(`meta-item--${key}">\\s*<span class="vehicle-card__meta-label">[^<]*</span>\\s*<span class="vehicle-card__meta-value">([\\s\\S]*?)</span>`));
    return m ? htmlText(m[1]) || null : null;
  };
  for (const card of html.split(/<div class="vehicle-card(?:\s[^"]*)?"(?=[\s>])/).slice(1)) {
    const link = card.match(/<a href="([^"]*\/voertuig\/gegevens\/(\d+)\/[^"]*)" class="vehicle-card__title"[^>]*>([\s\S]*?)<\/a>/);
    if (!link) continue; // bloc publicitaire inséré entre les cartes
    const [, href, id, rawTitle] = link;
    const title = htmlText(rawTitle);
    // « OPEL - COMBO 1.5 » (texte alternatif de la photo) : la marque avant « - », le modèle = mots sans chiffre qui suivent.
    const alt = unesc(card.match(/class="vehicle-card__image[^"]*"[^>]*\balt="([^"]*)"/)?.[1] ?? card.match(/\balt="([^"]* - [^"]*)"/)?.[1] ?? '');
    const [brandRaw, rest = ''] = alt.includes(' - ') ? [alt.split(' - ')[0], alt.split(' - ').slice(1).join(' - ')] : [title.split(/\s+/)[0], title.split(/\s+/).slice(1).join(' ')];
    const words = rest.split(/\s+/).filter(Boolean);
    const modelWords = words.slice(0, Math.max(1, words.findIndex((w) => /\d/.test(w)) === -1 ? words.length : words.findIndex((w) => /\d/.test(w))));
    const eur = card.match(/currency--eur">\s*<span class="price\s*" data-price="(\d+)"/)?.[1] ?? card.match(/^[^>]*data-price="(\d+)"/)?.[1];
    const price = priceOrNull(eur);
    const ribbon = htmlText(card.match(/class="vehicle-card__ribbon">([\s\S]*?)<\/span>/)?.[1] ?? '');
    const hp = meta(card, 'engine-capacity-hp');
    out.push({
      external_id: id, url: unesc(href), title, brand: brandRaw || null, model: modelWords.join(' ') || null, price, currency: 'EUR',
      km: kmOf(meta(card, 'mileage')), year: yearOf(meta(card, 'registration-year')), fuel: null, gearbox: gearboxOf(meta(card, 'gearbox-kind')),
      plate: null, vin: null, body: meta(card, 'specification') ?? meta(card, 'kind'),
      image: card.match(/data-original="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: statusFromText(ribbon) ?? (price == null ? 'price_on_request' : null),
      power_ch: num(hp?.match(/(\d+)\s*PK/i)?.[1]) ?? powerFromText(title),
    });
  }
  return out;
}
async function scrapeKleynVans(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  const declared = num(firstHtml.match(/data-resultscount="(\d+)"/)?.[1]);
  const route = unesc(firstHtml.match(/data-route="([^"]*\/load-more-results)"/)?.[1] ?? `${origin}/nl/load-more-results`);
  // Filtres de l'adresse enregistrée (« /nl/voorraad?facet=make:FORD » ou « /nl/voorraad/make:FORD ») gardés tels quels.
  const u = new URL(url);
  const baseFacets = [u.searchParams.get('facet'), ...(u.pathname.match(/\/voorraad\/(.+)$/)?.[1]?.split('/') ?? [])].filter(Boolean).join(';');
  const loadMore = (facet: string, page: number, sort?: string) => `${route}?facet=${[baseFacets, facet].filter(Boolean).join(';')}${sort ? `&${sort}` : ''}&page=${page}`;
  // Une lecture complète d'un filtre : cartes de toutes les pages (30 par page) ; rend null si une page échoue.
  const readAll = async (facet: string, firstCards: DealerVehicle[] | null, sort?: string): Promise<{ cards: DealerVehicle[]; pages: number } | null> => {
    const cards: DealerVehicle[] = [];
    const ids = new Set<string>();
    let count: number | null = null;
    let pages = 0;
    for (let p = 1; p <= 200; p++) {
      let got: DealerVehicle[];
      if (p === 1 && firstCards) got = firstCards;
      else {
        await sleep(SITE_DELAY_MS);
        const r = await getTextPatient(loadMore(facet, p, sort), { headers: { accept: 'application/json', 'x-requested-with': 'XMLHttpRequest', referer: url } });
        if (r.status !== 200) { warnings.push(`${facet || sort || 'liste'} page ${p} : HTTP ${r.status}`); return null; }
        let d: { result_count?: number; vehicleCards?: string };
        try { d = JSON.parse(r.text); } catch { warnings.push(`${facet || sort || 'liste'} page ${p} : réponse illisible`); return null; }
        count = count ?? num(d.result_count);
        got = parseKleynCards(d.vehicleCards ?? '');
      }
      pages = p;
      let added = 0;
      for (const v of got) if (!ids.has(v.external_id)) { ids.add(v.external_id); cards.push(v); added++; }
      const expected = facet ? count : declared;
      if (added === 0 || got.length < 30 || (expected != null && cards.length >= expected)) break;
    }
    return { cards, pages };
  };
  // RÉUNION DES LECTURES (18/11 : 624 voitures distinctes pour 625 annoncées en une lecture — une voiture ajoutée ou
  // retirée pendant la lecture décale les pages) : liste, puis les lectures par énergie (elles rendent les mêmes
  // cartes), puis, s'il en manque encore, la liste triée par prix (« sort[price]=asc », tri du site).
  const byId = new Map<string, DealerVehicle>();
  const merge = (cards: DealerVehicle[]) => { for (const v of cards) if (!byId.has(v.external_id)) byId.set(v.external_id, v); };
  const all = await readAll('', parseKleynCards(firstHtml));
  if (!all) return { provider: 'kleynvans', total: declared, declared, vehicles: [], pages: 1, warnings };
  merge(all.cards);
  let pages = all.pages;
  // ÉNERGIE PAR LE FILTRE DU SITE : une lecture par valeur (« elektrisch », « diesel »…).
  const fuels = [...new Set([...firstHtml.matchAll(/name="filters\.drivetrain\.fuel_type"\s+value="([^"]+)"/g)].map((m) => m[1]))];
  const fuelOf = new Map<string, string[]>();
  for (const f of fuels) {
    const r = await readAll(`filters.drivetrain.fuel_type:${f}`, null);
    if (!r) continue;
    pages += r.pages;
    for (const v of r.cards) fuelOf.set(v.external_id, [...(fuelOf.get(v.external_id) ?? []), f.charAt(0).toUpperCase() + f.slice(1)]);
    merge(r.cards);
  }
  if (declared != null && byId.size < declared) {
    const r = await readAll('', null, 'sort[price]=asc');
    if (r) { pages += r.pages; merge(r.cards); }
  }
  const vehicles = [...byId.values()];
  for (const v of vehicles) {
    const fs = fuelOf.get(v.external_id) ?? [];
    // Deux filtres à la fois (elektrisch + benzine) = hybride ; « PHEV » dans le titre = hybride rechargeable.
    v.fuel = fs.length > 1 ? `${/\bphev\b|plug-?in/i.test(v.title) ? 'Plug-in hybride' : 'Hybride'} (${fs.join('/')})` : fs[0] ?? null;
    // Utilitaire 100 % électrique sans boîte affichée : réducteur à un rapport = automatique.
    if (v.gearbox == null && v.fuel === 'Elektrisch') v.gearbox = 'Automatique';
  }
  const noFuel = vehicles.filter((v) => v.fuel == null).length;
  if (fuels.length === 0) warnings.push('filtre d\'énergie introuvable sur la page : énergie inconnue');
  else if (noFuel) warnings.push(`${noFuel} véhicule(s) sans énergie publiée par le site (arrivages pas encore inspectés, remorques)`);
  warnings.push('Prix affichés hors TVA (« Excl. BTW »).');
  if (declared != null && vehicles.length < declared) warnings.push(`${vehicles.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'kleynvans', total: declared ?? vehicles.length, declared, vehicles, pages, warnings };
}

// ── ocasionplus (OcasionPlus, ES, 14/11) : réseau de 110 concessions, 14 000 voitures — lu UNE concession à la fois.
//    La page de stock d'une concession est « /coches-segunda-mano?v2&dealer=OPLUS_BARCELONA_MAQUINISTA » (lien « Ver
//    los coches de este centro » de sa fiche « /concesionarios/barcelona-maquinista »). Next.js « app router » : les
//    voitures ne sont pas dans __NEXT_DATA__ mais dans le flux RSC de la page (self.__next_f.push([1,"…"])) :
//    "vehicleList":{"data":[20 voitures],"page":{"number":1,"total":11,"size":20,"totalSize":209}} — marque, modèle,
//    version, prix comptant (price.cash ; « withFinancing » = prix conditionné à un financement, non retenu), km,
//    date d'immatriculation, énergie, boîte (« AUTO » / « MANUAL »), CV, statut (« RESERVADO »), concession.
//    Pages « &page=N » à partir de 2 (pages 2 et 11 rendues côté serveur ; « &page=1 » = HTTP 404, prouvé 14/11).
//    AUCUN TRI N'EST STABLE SEUL (des voitures publiées le même jour glissent d'une page à l'autre) : réunion des
//    lectures « orderBy=lowerPublished », puis « lowerPrice », puis « higherKm » jusqu'au total annoncé (18/11 : la
//    1re lecture seule manquait des voitures sur les trois concessions ; avec la 2e, 205/205, 216/216, 140/140).
//    L'adresse enregistrée peut être la fiche de la concession (la clé OPLUS_… y est lue) ; l'accueil du site (tout le
//    réseau) est refusé : il faut la page d'une concession.
/** Texte du flux RSC d'une page Next.js (« app router ») : les morceaux self.__next_f.push([1,"…"]) décodés et mis bout à bout. */
export function nextFlightText(html: string): string {
  let s = '';
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g)) {
    try { s += JSON.parse(`"${m[1]}"`) as string; } catch { /* morceau illisible : ignoré */ }
  }
  return s;
}
/** L'objet JSON qui commence à `start` (accolade ouvrante), lu en suivant les accolades hors chaînes. */
export function jsonObjectAt(s: string, start: number): unknown {
  if (s[start] !== '{') return null;
  let depth = 0; let inStr = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) { if (ch === '\\') i++; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) { try { return JSON.parse(s.slice(start, i + 1)); } catch { return null; } }
  }
  return null;
}
type OplusCar = {
  id?: string; carPlate?: string; slug?: string; status?: string; brand?: string; model?: string; bodyStyle?: string; publicationDate?: string;
  description?: { short?: string }; dealer?: { shortname?: string; salesforceKey?: string };
  price?: { cash?: number | null; withoutFinancing?: number | null; withFinancing?: number | null };
  images?: Array<{ thumb?: string }>;
  characteristics?: { kms?: number | null; registrationDate?: string | null; engine?: { cv?: number | null; fuel?: string | null; transmission?: string | null } };
};
/** Voitures et pagination d'une page de stock OcasionPlus (fonction pure). */
export function parseOcasionPlus(html: string, origin: string): { vehicles: DealerVehicle[]; page: { number: number; total: number; size: number; totalSize: number } | null } {
  const s = nextFlightText(html);
  const at = s.indexOf('"vehicleList":{');
  const list = at >= 0 ? jsonObjectAt(s, at + '"vehicleList":'.length) as { data?: OplusCar[]; page?: { number: number; total: number; size: number; totalSize: number } } | null : null;
  const vehicles: DealerVehicle[] = [];
  for (const c of list?.data ?? []) {
    const id = c.id ?? c.carPlate;
    if (!id) continue;
    const price = priceOrNull(c.price?.cash ?? c.price?.withoutFinancing);
    const e = c.characteristics?.engine;
    vehicles.push({
      external_id: id, url: c.slug ? `${origin}/coches-segunda-mano/${c.slug}` : null,
      title: c.description?.short ?? [c.brand, c.model].filter(Boolean).join(' '), brand: c.brand ?? null, model: c.model ?? null,
      price, currency: 'EUR', km: num(c.characteristics?.kms), year: num(String(c.characteristics?.registrationDate ?? '').slice(0, 4)),
      fuel: e?.fuel ?? null, gearbox: gearboxOf(e?.transmission ?? null), plate: c.carPlate ?? null, vin: null, body: c.bodyStyle ?? null,
      image: c.images?.[0]?.thumb ?? null, listed_at: c.publicationDate ?? null,
      status: /reserv/i.test(c.status ?? '') ? 'reserved' : /vendid|sold/i.test(c.status ?? '') ? 'sold' : price == null ? 'price_on_request' : null,
      power_ch: num(e?.cv), location: c.dealer?.shortname ?? null,
    });
  }
  return { vehicles, page: list?.page ?? null };
}
async function scrapeOcasionPlus(url: string, firstHtml: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  // La concession : dans l'adresse (« dealer=OPLUS_… »), sinon dans la fiche de la concession (lien « Ver los coches »).
  const dealer = new URL(url).searchParams.get('dealer') ?? firstHtml.match(/\/coches-segunda-mano\?v2&(?:amp;)?dealer=(OPLUS_[A-Z0-9_]+)/)?.[1] ?? null;
  if (!dealer) throw new Error('adresse OcasionPlus sans concession (accueil = tout le réseau, 14 000 voitures) : mettre la page de la concession, par ex. https://www.ocasionplus.com/concesionarios/barcelona-maquinista');
  const stockUrl = `${origin}/coches-segunda-mano?v2&dealer=${encodeURIComponent(dealer)}`;
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  let declared: number | null = null;
  let pages = 0;
  for (const orderBy of ['lowerPublished', 'lowerPrice', 'higherKm']) {
    if (declared != null && out.length >= declared) break;
    let last = 1;
    for (let p = 1; p <= Math.min(last, 200); p++) {
      await sleep(SITE_DELAY_MS); // la page d'adresse vient d'être lue sur ce même site
      // « &page=1 » rend HTTP 404 (prouvé 14/11) : la page 1 n'a pas de paramètre « page ».
      const sorted = withParam(stockUrl, 'orderBy', orderBy);
      const r = await getTextPatient(p === 1 ? sorted : withParam(sorted, 'page', String(p)));
      if (r.status !== 200) { warnings.push(`tri ${orderBy}, page ${p} : HTTP ${r.status}`); break; }
      const { vehicles, page } = parseOcasionPlus(r.text, origin);
      pages++;
      if (!page) { warnings.push(`tri ${orderBy}, page ${p} : liste « vehicleList » absente`); break; }
      declared = declared ?? page.totalSize;
      last = page.total;
      for (const v of vehicles) if (!seen.has(v.external_id)) { seen.add(v.external_id); out.push(v); }
      if (vehicles.length === 0 || out.length >= page.totalSize) break;
    }
  }
  const agencies = new Set(out.map((v) => v.location).filter(Boolean));
  if (agencies.size > 1) warnings.push(`plusieurs agences dans la liste de ${dealer} : ${[...agencies].join(', ')}`);
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'ocasionplus', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── autralis (Van Mossel Dendermonde / Mertens, BE, 14/11) : vitrine Gatsby de la plateforme belge Autralis
//    (« dealersite/stock », fonds digitalexperience.b-cdn.net) — PAS la plateforme de Van Mossel NL (datamotive). Le
//    site www.garage-mertens.be (→ www.vanmossel-mertens.be, Drupal) n'a qu'une sélection ; le stock d'occasions est sur
//    stock.vanmossel-mertens.be/nl/aanbod-wagens/ (ancien hôte stock.garage-mertens.be redirigé), page vide (squelette)
//    remplie par l'API GraphQL publique du même hôte, sans clé : « /graphql », requête vehiclesV3 (marque, modèle,
//    version, 1re immatriculation, km, énergie, boîte, prix TTC, vendu / réservé, agence). Lue en GET (l'ancien hôte
//    redirige en 301 : un POST y serait changé en GET par la redirection et échouerait), 100 par page, curseur
//    « after », tri stable par clé primaire (orderBy: ["pk"]). Trois agences : Dendermonde, Lokeren, Sint-Niklaas.
type AutralisNode = {
  url?: string; pk?: string; reference?: string; identification?: string; vin?: string; make?: string; model?: string; modelFamily?: string;
  version?: string; firstRegistrationYear?: number | null; mileage?: number | null; body?: string | null; fuel?: string | null;
  gearbox?: string | null; price?: number | null; sold?: boolean | null; reserved?: boolean | null; kw?: number | null; hp?: number | null;
  images?: unknown; dealer?: { name?: string | null } | null;
};
/** Un nœud vehiclesV3 → véhicule ADA (fonction pure). */
export function autralisToVehicle(n: AutralisNode, origin: string): DealerVehicle | null {
  const id = n.reference ?? n.pk;
  if (!id) return null;
  const price = priceOrNull(n.price);
  // Version « VOLKSWAGEN Tiguan 1.5TSI Life… » (marque et modèle répétés) ou « 30TFSI S line… » (sans eux) : le titre
  // est toujours marque + modèle + version, sans doublon.
  const make = n.make ? n.make.charAt(0) + n.make.slice(1).toLowerCase() : null; // « VOLKSWAGEN » → « Volkswagen »
  let version = String(n.version ?? '').trim();
  if (make && version.toLowerCase().startsWith(make.toLowerCase() + ' ')) version = version.slice(make.length + 1).trim();
  const model = n.model ?? n.modelFamily ?? null;
  const withModel = model && !version.toLowerCase().startsWith(model.toLowerCase()) ? `${model} ${version}` : version;
  const img = Array.isArray(n.images) ? n.images[0] : null;
  return {
    external_id: String(id), url: n.url ? `${origin}${n.url}` : null, title: [make, withModel.trim()].filter(Boolean).join(' '),
    brand: make, model, price, currency: 'EUR', km: num(n.mileage), year: num(n.firstRegistrationYear),
    // Électrique sans boîte (20 sur 391 le 18/11, toutes « Elektrisch ») : réducteur à un rapport = automatique.
    fuel: n.fuel ?? null, gearbox: gearboxOf(n.gearbox ?? null) ?? (/elektri|electri/i.test(n.fuel ?? '') ? 'Automatique' : null), plate: null, vin: n.vin || null, body: n.body ?? null,
    image: typeof img === 'string' ? img : (img as { url?: string } | null)?.url ?? null, listed_at: null,
    status: n.sold ? 'sold' : n.reserved ? 'reserved' : price == null ? 'price_on_request' : null,
    power_ch: num(n.hp) ?? (num(n.kw) != null ? Math.round((num(n.kw) as number) * 1.35962) : null), location: n.dealer?.name ?? null,
  };
}
async function scrapeAutralis(url: string): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  const FIELDS = 'url pk reference identification vin make model modelFamily version firstRegistrationYear mileage body fuel gearbox price sold reserved kw hp images dealer { name }';
  let declared: number | null = null;
  let after: string | null = null;
  let pages = 0;
  for (; pages < 100;) {
    await sleep(SITE_DELAY_MS); // la page de liste vient d'être lue sur ce même hôte
    const q = `{ vehiclesV3(first: 100, orderBy: ["pk"]${after ? `, after: ${JSON.stringify(after)}` : ''}) { totalCount pageInfo { hasNextPage endCursor } edges { node { ${FIELDS} } } } }`;
    // « accept-language: nl » exact (comme le site) : avec la valeur par défaut du relevé (« nl,en;q=0.8,fr;q=0.6 »),
    // l'API rend énergie et boîte à null et des liens sans « /nl/aanbod-wagens » (prouvé 18/11 : 391 voitures, 0 énergie).
    const r = await getTextPatient(`${origin}/graphql?query=${encodeURIComponent(q)}`, { headers: { accept: 'application/json', 'accept-language': 'nl' } });
    if (r.status !== 200) { warnings.push(`API GraphQL (page ${pages + 1}) : HTTP ${r.status}`); break; }
    let d: { data?: { vehiclesV3?: { totalCount?: number; pageInfo?: { hasNextPage?: boolean; endCursor?: string }; edges?: Array<{ node?: AutralisNode }> } }; errors?: Array<{ message?: string }> };
    try { d = JSON.parse(r.text); } catch { warnings.push(`API GraphQL (page ${pages + 1}) : réponse illisible`); break; }
    const conn = d.data?.vehiclesV3;
    if (!conn) { warnings.push(`API GraphQL : ${d.errors?.[0]?.message ?? 'réponse sans vehiclesV3'}`); break; }
    pages++;
    declared = declared ?? num(conn.totalCount);
    let added = 0;
    for (const e of conn.edges ?? []) {
      const v = e.node ? autralisToVehicle(e.node, origin) : null;
      if (!v || seen.has(v.external_id)) continue;
      seen.add(v.external_id); out.push(v); added++;
    }
    after = conn.pageInfo?.endCursor ?? null;
    if (!conn.pageInfo?.hasNextPage || !after || added === 0) break;
  }
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'autralis', total: declared ?? out.length, declared, vehicles: out, pages: Math.max(1, pages), warnings };
}

// ── carlution (Autohaus Keller, www.toyota-keller.de/fahrzeugbestand, 14/11) : CMS automobile Carlution (script
//    carlution.biz/assets/js/core.js). La page n'a que des gabarits (« data-text="make_public" ») : le bloc
//    <div class="_cl_marketplace" data-uuid="3|list"> se remplit par un GET sur la racine du site avec les en-têtes
//    « clv4: init|paginate », « needed: {"items":true,…} », « uuid: 3|list » et q=<paramètres de l'adresse> (« page=N »).
//    Réponse JSON sans clé : { items: {"0":{…},…}, pagination: { total_items: 350, total_pages: 30, … } } — marque, modèle,
//    version, prix « 18.450 », km « 26.652 », EZ « 04/2023 », énergie « Hybrid (Benzin) », boîte « Automatik », PS,
//    agence, lien. Il faut le cookie de session (PHPSESSID) posé par la page de liste : sans lui, HTTP 500 (prouvé 14/11).
//    12 par page. AUCUN TRI N'EST STABLE SEUL (18/11 : tri par défaut « newest desc », 346 voitures distinctes sur 347
//    annoncées en 29 pages — un ex æquo a glissé d'une page à l'autre) : réunion de lectures « newest desc »,
//    « price asc », « mileage asc » jusqu'au compte annoncé, comme eveho. Neuves (« Neufahrzeug », sans EZ) : année
//    de construction (« construction ») publiée par le site.
type CarlutionItem = {
  id?: string; link?: string; make_public?: string; model_public?: string; model_extended?: string; price?: string | number | null;
  mileage?: string | number | null; ez?: string | null; firstRegistration?: string | null; construction?: string | null; condition_string?: string | null;
  fuel_string?: string | null; gearbox_string?: string | null; power_hp?: string | number | null; store?: string | null; img?: string | null; category?: string | null;
};
/** Un véhicule de l'API Carlution → véhicule ADA (fonction pure). */
export function carlutionToVehicle(it: CarlutionItem, origin: string): DealerVehicle | null {
  if (!it.id) return null;
  const price = priceOrNull(it.price);
  return {
    external_id: String(it.id), url: it.link ? new URL(it.link, origin).toString() : null,
    title: [it.make_public, it.model_public, it.model_extended].filter(Boolean).join(' '), brand: it.make_public ?? null, model: it.model_public ?? null,
    price, currency: 'EUR', km: num(it.mileage), year: yearOf(it.ez) ?? num(String(it.firstRegistration ?? '').slice(0, 4) || null) ?? num(it.construction),
    fuel: it.fuel_string ?? null, gearbox: gearboxOf(it.gearbox_string ?? null), plate: null, vin: null, body: it.category ?? null,
    image: it.img ? new URL(it.img, origin).toString() : null, listed_at: null, status: price == null ? 'price_on_request' : null,
    power_ch: num(it.power_hp), location: it.store ?? null,
  };
}
async function scrapeCarlution(url: string, firstHtml: string, firstHeaders?: Headers): Promise<DealerStockResult> {
  const origin = new URL(url).origin;
  const warnings: string[] = [];
  // Le bloc « liste » (un site peut aussi porter un carrousel « top_offers »).
  const uuids = [...firstHtml.matchAll(/data-uuid="([^"]+)"/g)].map((m) => unesc(m[1]));
  const uuid = uuids.find((s) => /\|list$/.test(s)) ?? uuids[0];
  if (!uuid) return { provider: 'carlution', total: null, declared: null, vehicles: [], pages: 1, warnings: ['bloc _cl_marketplace (data-uuid) introuvable'] };
  // Cookie de session de la page de liste (en-têtes de la première lecture, sinon une relecture de la page).
  let cookies = (firstHeaders?.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
  if (!cookies) {
    await sleep(SITE_DELAY_MS);
    const again = await getTextPatient(url);
    cookies = (again.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
  }
  const own = new URL(url).searchParams; own.delete('page');
  const out: DealerVehicle[] = [];
  const seen = new Set<string>();
  let declared: number | null = null;
  let pages = 0;
  let unregistered = 0;
  for (const sort of [own.get('sort') ?? '', 'price asc', 'mileage asc']) {
    if (declared != null && out.length >= declared) break;
    let last = 1;
    for (let p = 1; p <= Math.min(last, 400); p++) {
      await sleep(SITE_DELAY_MS);
      const q = new URLSearchParams(own);
      if (sort) q.set('sort', sort); else q.delete('sort');
      if (p > 1) q.set('page', String(p));
      const r = await getTextPatient(`${origin}/?q=${encodeURIComponent(q.toString())}`, {
        headers: { accept: 'application/json', 'x-requested-with': 'XMLHttpRequest', referer: url, cookie: cookies, clv4: p === 1 ? 'init' : 'paginate', needed: '{"items":true,"pagination":true,"pageFilter":false}', uuid },
      });
      if (r.status !== 200) { warnings.push(`tri « ${sort || 'du site'} », page ${p} : HTTP ${r.status}${cookies ? '' : ' (pas de cookie de session)'}`); break; }
      let d: { items?: Record<string, CarlutionItem> | CarlutionItem[]; pagination?: { total_items?: number; total_pages?: number } };
      try { d = JSON.parse(r.text); } catch { warnings.push(`tri « ${sort || 'du site'} », page ${p} : réponse illisible`); break; }
      pages++;
      declared = declared ?? num(d.pagination?.total_items);
      last = num(d.pagination?.total_pages) ?? last;
      const items = Object.values(d.items ?? {});
      for (const it of items) {
        const v = carlutionToVehicle(it, origin);
        if (!v || seen.has(v.external_id)) continue;
        seen.add(v.external_id); out.push(v);
        if (!it.ez && it.construction) unregistered++;
      }
      if (items.length === 0 || (declared != null && out.length >= declared)) break;
    }
  }
  if (unregistered) warnings.push(`${unregistered} voiture(s) neuve(s) sans immatriculation (EZ) : année = année de construction publiée par le site`);
  if (declared != null && out.length < declared) warnings.push(`${out.length} véhicule(s) lu(s) pour ${declared} annoncé(s)`);
  return { provider: 'carlution', total: declared ?? out.length, declared, vehicles: out, pages, warnings };
}

// ── dasweltauto (Das WeltAuto, Hongrie, 19/11 nuit) : vitrine d'occasions de TOUT le réseau Volkswagen Group d'un pays
//    de Porsche Holding (dasweltauto.hu ; même plateforme Porsche Informatik ailleurs : .at, .cz, .sk, .si, .hr…) — VW,
//    Audi, Škoda, SEAT, CUPRA, utilitaires VW et les reprises d'autres marques. Page Angular rendue serveur (« ng-state ») ;
//    la liste vient de l'API publique que la page appelle elle-même, sans clé ni cookie :
//    /api/locales/<xx_XX>/vehicles/search/?dealerId=<n° de concession>&pageSize=100&page=N (100 au plus, pages à partir de
//    1, total dans « count »). Adresse de la fiche ADA : la page de la concession « /haendler/<nom>/<n°>/s » (ou
//    « /gruppe/<nom>/<groupe>/<n°>/s », « /s?dealerId=<n°> ») ; sans n° de concession, refus (tout le pays n'est pas UNE
//    vitrine). Chaque voiture : prix TTC (forints sur .hu), km, 1re immatriculation, énergie, boîte, puissance, VIN,
//    carrosserie, couleur, réservé, flotte, garantie, historique des prix — tenu depuis le 30/09/2026 : sa plus ancienne
//    date = « en ligne au moins depuis » (jamais une date plus récente que la vraie). TVA récupérable : une lecture
//    « pretaxDeductible=true » (filtre du site) en plus, notée dans le titre comme ailleurs.
const DWA_CURRENCY: Record<string, string> = { hu: 'HUF', cs: 'CZK', pl: 'PLN', ro: 'RON', bg: 'BGN' };
type DwaItem = {
  id?: { dealerIdNumber?: number; fiveDigitsVehicleId?: string; vehicleIdNumber?: number };
  imageUrls?: string[] | null; price?: number | null; powerPs?: number | null; powerKw?: number | null; modelVariant?: string | null;
  mileage?: number | null; registration?: string | null; dealer?: { name?: string | null; city?: string | null } | null; fleetVehicle?: boolean | null;
  brand?: string | null; nameLabel?: string | null; ldJsonExtra?: { colorTextNew?: string | null } | null; reserved?: boolean | null;
  fuelText?: string | null; bodyType?: string | null; transmission?: string | null; gearTypeText?: string | null; vin?: string | null;
  warranty?: string | null; priceHistory?: Array<{ changedAt?: string | null; price?: number | null }> | null;
};
/** Origine, langue de l'API (« hu_HU »), n° de concession et groupe de l'adresse de la fiche. */
export function dwaConfig(url: string, html: string): { origin: string; locale: string; dealerId: string | null; groupId: string | null } {
  const u = new URL(url);
  const tld = u.hostname.split('.').pop() ?? '';
  const locale = html.match(/\/api\/locales\/([a-z]{2}_[A-Z]{2})\//)?.[1] ?? `${tld}_${tld.toUpperCase()}`;
  // Groupe : « /gruppe/hu_walter/HU_WALTER/849/s » (identifiant de groupe en lettres, puis n° de la PAGE du groupe).
  const g = u.pathname.match(/\/gruppe\/[^/]+\/([^/]+)\/(\d+)(?:\/|$)/);
  const m = u.pathname.match(/\/haendler\/[^/]+\/(\d+)(?:\/|$)/);
  return { origin: u.origin, locale, dealerId: m?.[1] ?? g?.[2] ?? u.searchParams.get('dealerId') ?? u.searchParams.get('dealerPageId'),
    groupId: m ? null : g?.[1] ?? u.searchParams.get('dealerGroupId') };
}
/** Énergie : le libellé du site ; « Egyéb » (autre, 45 % des fiches du centre de l'importateur) → lue dans la version. */
export const dwaFuel = (fuel: string | null | undefined, variant: string): string | null => {
  const f = (fuel ?? '').trim();
  if (f && !/^(egy[ée]b|other|in[ée]|ostatn[ée]|sonstige|ostalo|drugo)$/i.test(f)) return f;
  if (/\b(e-?hybrid|plug-?in|phev)\b/i.test(variant)) return 'Plug-in hybrid';
  if (/\b(e-tron|e-up!?|e-golf|id\.\s?\d|ivv?|iv|elroq|enyaq|born|tavascan|electric)\b/i.test(variant)) return 'Elektro';
  if (/\bTDI\b/i.test(variant)) return 'Diesel';
  if (/\bTGI\b/i.test(variant)) return 'CNG';
  if (/\b(TFSI|TSI|MPI|FSI)\b/i.test(variant)) return 'Benzin';
  return null;
};
/** Boîte écrite dans la version, quand le site n'en publie pas (19/11, Slovaquie : 13 voitures sur 417) : « 6G », « 6-G »
 *  (6 rapports, « Gang ») = manuelle ; « 7DSG », « DS7 » (DSG 7 rapports, sauf chez la marque DS) = automatique. */
export const dwaGearOfVariant = (variant: string, brand?: string | null): string | null =>
  /\d?DSG\d?\b/i.test(variant) || (!/^ds\b/i.test(brand ?? '') && /\bDS[67]\b/i.test(variant)) ? 'Automatique' : /\b[5-7]-?G\b/i.test(variant) ? 'Manuelle' : null;
/** Boîte : « Automata, DSG, Tiptronic » ; « Sebességváltó » (« boîte de vitesses », sans plus) = manuelle. */
export const dwaGear = (t: string | null | undefined): string | null =>
  !t ? null : /automat|dsg|tiptronic|s ?tronic|cvt/i.test(t) ? 'Automatique' : /sebess[ée]gv[áa]lt[óo]|manu[áa]l|k[ée]zi|schalt|manu/i.test(t) ? 'Manuelle' : t;
export function dwaToVehicle(it: DwaItem, origin: string, currency: string, vat?: Set<string>): DealerVehicle | null {
  const d = it.id?.dealerIdNumber;
  const v = it.id?.fiveDigitsVehicleId ?? (it.id?.vehicleIdNumber != null ? String(it.id.vehicleIdNumber).padStart(5, '0') : null);
  if (d == null || !v) return null;
  const id = `${d}${v}`;                               // = adresse publique « /vehicle/<id> » et API « /vehicles/<id>/detail »
  const brand = it.brand?.trim() || null;
  const variant = (it.modelVariant ?? '').trim();
  const base = brand && variant && !variant.toLowerCase().startsWith(brand.toLowerCase()) ? `${brand} ${variant}` : variant || [brand, it.nameLabel].filter(Boolean).join(' ');
  const price = priceOrNull(it.price);
  const since = (it.priceHistory ?? []).map((p) => p.changedAt).filter((x): x is string => !!x && !Number.isNaN(Date.parse(x))).sort()[0];
  const kw = num(it.powerKw);
  return {
    external_id: id, url: `${origin}/vehicle/${id}`, title: vat?.has(id) ? `${base} · TVA récupérable` : base, brand,
    model: it.nameLabel?.trim() || splitTitle(base).model, price, currency, km: num(it.mileage), year: num(String(it.registration ?? '').slice(0, 4)),
    fuel: dwaFuel(it.fuelText, variant), gearbox: dwaGear(it.transmission ?? it.gearTypeText) ?? gearboxOfVersion(variant) ?? dwaGearOfVariant(variant, brand), plate: null, vin: it.vin?.trim() || null,
    body: [it.bodyType, it.ldJsonExtra?.colorTextNew, it.fleetVehicle ? 'ex-flotte' : null, it.warranty === 'DASWELTAUTO' ? 'garantie Das WeltAuto' : null].filter(Boolean).join(' · ') || null,
    image: it.imageUrls?.[0] ?? null, listed_at: since ? new Date(since).toISOString() : null,
    status: it.reserved ? 'reserved' : price == null ? 'price_on_request' : null,
    power_ch: num(it.powerPs) ?? (kw != null ? Math.round(kw * 1.35962) : null),
    location: [it.dealer?.name, it.dealer?.city].filter(Boolean).join(', ') || null,
  };
}
async function scrapeDasWeltAuto(url: string, firstHtml: string): Promise<DealerStockResult> {
  const { origin, locale, dealerId, groupId } = dwaConfig(url, firstHtml);
  if (!dealerId) throw new Error('adresse Das WeltAuto sans n° de concession (attendu : …/haendler/<nom>/<n°>/s ou ?dealerId=<n°>) : la recherche de tout le pays n\'est pas la vitrine d\'une concession');
  const currency = DWA_CURRENCY[locale.slice(0, 2)] ?? 'EUR';
  // Page de GROUPE (19/11, Slovaquie : « /gruppe/porscheinterauto/PIA/1015/s ») : 1015 est le n° de la page du groupe,
  // pas d'une concession — « dealerId=1015 » rendait une recherche élargie, 0 voiture ; « dealerGroupId=PIA&dealerPageId=1015 »
  // rend les 168 voitures des trois concessions du groupe. En Hongrie (groupes d'une concession), même résultat qu'avant.
  const scope = groupId ? `dealerGroupId=${encodeURIComponent(groupId)}&dealerPageId=${encodeURIComponent(dealerId)}` : `dealerId=${encodeURIComponent(dealerId)}`;
  const warnings: string[] = [];
  let pages = 0;
  const readAll = async (query: string): Promise<{ items: DwaItem[]; count: number | null; ok: boolean }> => {
    const items: DwaItem[] = [];
    let count: number | null = null;
    for (let p = 1; p <= 60; p++) {
      await sleep(SITE_DELAY_MS);
      const r = await getTextPatient(`${origin}/api/locales/${locale}/vehicles/search/?${scope}&pageSize=100&page=${p}${query}`, { headers: { accept: 'application/json' } });
      if (r.status !== 200) { warnings.push(`API Das WeltAuto (${query || 'liste'}), page ${p} : HTTP ${r.status}`); return { items, count, ok: false }; }
      let d: { count?: number; pruned?: boolean; resultListPage?: { content?: DwaItem[] } };
      try { d = JSON.parse(r.text); } catch { warnings.push(`API Das WeltAuto (${query || 'liste'}), page ${p} : réponse illisible`); return { items, count, ok: false }; }
      pages++;
      count = count ?? num(d.count);
      // RECHERCHE ÉLARGIE (19/11) : sans résultat, l'API relâche les filtres (« pruned »: true, « count »: 0) et rend
      // d'autres voitures — prises telles quelles, toutes les voitures d'une concession devenaient « TVA récupérable »,
      // et une concession sans occasion aurait reçu celles d'une autre. Réponse élargie = aucun résultat ; et seules
      // les voitures de LA concession sont gardées.
      if (d.pruned || count === 0) { count = 0; break; }
      const got = (d.resultListPage?.content ?? []).filter((it) => groupId != null || String(it.id?.dealerIdNumber ?? '') === dealerId);
      items.push(...got);
      if ((d.resultListPage?.content ?? []).length < 100 || (count != null && items.length >= count)) break;
    }
    return { items, count, ok: true };
  };
  const byId = new Map<string, DwaItem>();
  const keyOf = (it: DwaItem) => (it.id?.dealerIdNumber != null && it.id?.fiveDigitsVehicleId ? `${it.id.dealerIdNumber}${it.id.fiveDigitsVehicleId}` : null);
  const first = await readAll('&sortBy=price&sortAscending=true');
  for (const it of first.items) { const k = keyOf(it); if (k && !byId.has(k)) byId.set(k, it); }
  const declared = first.count;
  // Des prix égaux peuvent glisser d'une page à l'autre : il en manque → second tri (les plus récentes), réunis.
  if (declared != null && byId.size < declared) {
    const second = await readAll('&sortBy=recent&sortAscending=false');
    for (const it of second.items) { const k = keyOf(it); if (k && !byId.has(k)) byId.set(k, it); }
  }
  const vat = new Set<string>();
  if (byId.size > 0) {
    const v = await readAll('&pretaxDeductible=true');
    for (const it of v.items) { const k = keyOf(it); if (k) vat.add(k); }
  }
  const vehicles = [...byId.values()].map((it) => dwaToVehicle(it, origin, currency, vat)).filter((x): x is DealerVehicle => !!x);
  if (declared != null && vehicles.length < declared) warnings.push(`${vehicles.length} voiture(s) lue(s) pour ${declared} annoncée(s)`);
  const unknownFuel = vehicles.filter((x) => !x.fuel).length;
  if (unknownFuel) warnings.push(`${unknownFuel} voiture(s) sans énergie publiée (« Egyéb » et version muette)`);
  return { provider: 'dasweltauto', total: declared ?? vehicles.length, declared, vehicles, pages, warnings };
}

// ── pewneauto (Toyota Central Europe, Hongrie, 19/11 nuit) : plateformes de marque de Toyota Hongrie, moteur polonais
//    « pewneauto » (photos panel.pewneauto.pl), trois hôtes au même gabarit : toyotaminositetthasznalt.hu (occasions toutes
//    marques des concessions Toyota), toyotaszalonautok.hu (neuves en stock), lexusselect.hu (occasions Lexus). Adresse de
//    la fiche ADA : « /ajanlatok/station-id/<n° de station> » (une concession ; sans station, refus : tout le réseau n'est
//    pas UNE vitrine). Pages « ?strona=N » de 20 cartes, rendu serveur, sans clé ; total dans le <title> (« - 155
//    ajánlat ») ; une station vide affiche « 0 ajánlat » sans élargir (vérifié le 18/11). Carte <div class="o-bx"
//    offer-id> : marque / modèle, version, concession, année, km, énergie, cylindrée, prix brut (Ft). Boîte : la version
//    (CVT, Automata, DSG…), une hybride Toyota / Lexus (toujours e-CVT), sinon la fiche (« Váltó », DETAIL_READERS).
//    « ÁFÁS » (TVA récupérable) dans la version ou les étiquettes : noté dans le titre. Pas de date de mise en ligne publiée.
//    Slovaquie (19/11) : usedcars.toyota.sk (occasions, même gabarit), nove.toyota.sk (neuves, gabarit récent : nom et
//    version dans o-bx__header__name, lieu sur la photo, liste « Rok výroby / Najazdené km / Druh paliva / Prevodovka /
//    Výkon ») ; chemins « /ponuky/station-id/<n°> » et « /ponuka/… », total « N ponúk », prix en euros, « Odpočet DPH » =
//    TVA récupérable.
const PEWNE_PER = 20;
const pewneGear = (version: string, brand: string | null, fuel: string | null): string | null =>
  gearboxOfVersion(version)
  // « 8AT », « 6-MT » : nombre de rapports collé (Slovaquie, 19/11).
  ?? (/\b(automata|multidrive|e-?cvt|cvt|dct|dsg|edc|eat\d?|at|a\/t|s-?tronic|steptronic|tiptronic)\b|\b\d-?at\b/i.test(version) ? 'Automatique'
    : /\b(manu[áa]lis|k[ée]zi|mt|m\/t|6mt|5mt)\b|\b\d-?mt\b/i.test(version) ? 'Manuelle'
    : /^(toyota|lexus)$/i.test(brand ?? '') && /hibrid|hybrid/i.test(`${fuel ?? ''} ${version}`) && !/plug-?in|phev/i.test(`${fuel ?? ''} ${version}`) ? 'Automatique' : null);
export function parsePewneCards(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const card of html.split(/<div class="o-bx"(?=[ >])/).slice(1)) {
    const href = card.match(/<a href="(\/(?:ajanlat|ponuka)\/[^"]+)"/)?.[1];
    const id = card.match(/offer-id="(\d+)"/)?.[1] ?? card.match(/data-used_car_id="(\d+)"/)?.[1] ?? href?.match(/\/(\d+)\/?$/)?.[1];
    if (!id) continue;
    // Gabarit récent (neuves slovaques) : nom, version, liste libellé / valeur, lieu sur la photo.
    const recent = /o-bx__header__name__title/.test(card);
    const spec = new Map<string, string>();
    for (const m of card.matchAll(/<b>([^<]{2,30})<\/b>\s*<span>([\s\S]*?)<\/span>/g)) spec.set(htmlText(m[1]).toLowerCase(), htmlText(m[2]));
    const t = card.match(/<strong>([^<]+)<\/strong><\/a>\s*<span>([^<]*)<\/span>/);
    const makeModel = htmlText(recent ? card.match(/o-bx__header__name__title[^>]*>([^<]+)<\/a>/)?.[1] ?? '' : t?.[1] ?? '');
    const version = htmlText(recent ? card.match(/o-bx__header__name__subtitle">([^<]*)</)?.[1] ?? '' : t?.[2] ?? '');
    const info = card.match(/<div class="o-bx__info">([\s\S]*?)<\/ul>/)?.[1] ?? '';
    const dealer = htmlText(recent ? card.match(/o-bx__image__location[\s\S]*?<strong>([^<]+)<\/strong>/)?.[1] ?? '' : info.match(/<b>([^<]+)<\/b>/)?.[1] ?? '') || null;
    const items = [...info.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => htmlText(m[1]));
    // <strong class="color-hybrid"> sur une partie des cartes
    const fuel = (recent ? spec.get('druh paliva') : htmlText(info.match(/<li>\s*<strong[^>]*>([^<]+)<\/strong>\s*<\/li>/)?.[1] ?? '')) || null;
    const year = recent ? yearOf(spec.get('rok výroby')) : num(items.find((x) => /^(19|20)\d{2}$/.test(x)) ?? null);
    const km = recent ? kmOf(spec.get('najazdené km')) : num(items.find((x) => /\bkm$/i.test(x))?.replace(/\D/g, '') ?? null);
    const priceTxt = recent ? card.match(/<div class="o-bx__price">[\s\S]*?<strong>([\d\s  ]+)(Ft|€)/) : card.match(/retail-price">[\s\S]*?<strong>([\d\s  ]+)(Ft|€)\s*<\/strong>/);
    const price = priceOrNull((priceTxt?.[1] ?? '').replace(/[\s  ]/g, ''));
    const tags = recent ? [...card.matchAll(/o-bx__header__extras__tag[^"]*">([^<]+)</g)].map((m) => htmlText(m[1])).join(' ') : htmlText(card.match(/<div class="o-bx__tags">([\s\S]*?)<\/div>/)?.[1] ?? '');
    const { brand, model } = splitTitle(makeModel);
    // « ÁFÁS! », « ÁFA-s! » : \b ne voit pas de limite de mot devant « Á » (lettre hors ASCII) → limites en lettres Unicode.
    // « Odpočet DPH » (SK).
    const vat = /(^|[^\p{L}])[áa]f[áa]-?s([^\p{L}]|$)|[áa]fa ?27|[áa]fa visszaig|odpo[čc]et dph/iu.test(`${version} ${tags}`);
    const title = `${makeModel} ${version}`.trim();
    const gear = spec.get('prevodovka') ?? '';
    const kw = num(spec.get('výkon')?.match(/(\d{2,3})\s*kW/i)?.[1]);
    out.push({
      external_id: id, url: href ? `${origin}${href}` : null, title: vat ? `${title} · TVA récupérable` : title, brand, model,
      price, currency: priceTxt?.[2] === '€' ? 'EUR' : 'HUF', km, year, fuel,
      gearbox: (/automat|cvt|dsg|dct/i.test(gear) ? 'Automatique' : /manu/i.test(gear) ? 'Manuelle' : null) ?? pewneGear(version, brand, fuel), plate: null, vin: null,
      body: tags || null, image: card.match(/<img src="([^"]+)"/)?.[1] ?? null, listed_at: null,
      status: statusFromText(tags) ?? (/foglalt|lefoglalt|rezervovan/i.test(tags) ? 'reserved' : /predan/i.test(tags) ? 'sold' : price == null ? 'price_on_request' : null),
      power_ch: kw != null ? Math.round(kw * 1.35962) : powerFromText(version), location: dealer,
    });
  }
  return out;
}
/** Total annoncé dans le <title> : « - 155 ajánlat » (HU), « - 48 ponúk », « 1 ponuka », « 3 ponuky » (SK). */
export const pewneDeclared = (html: string): number | null => {
  const m = html.match(/<title>[^<]*?(\d[\d\s ]*)\s*(?:aj[áa]nlat|pon[úu]k)/);
  return m ? Number(m[1].replace(/\D/g, '')) : null;
};
/** Fiche « /ajanlat/<modèle>/<n°> » : liste libellé / valeur (« Váltó », « Üzemanyagtípus », « Első forgalomba helyezés dátuma »…). */
export function readPewneDetail(html: string): { gearbox?: string | null; fuel?: string | null; km?: number | null; year?: number | null } {
  const spec = new Map<string, string>();
  for (const m of html.replace(/<script[\s\S]*?<\/script>/g, ' ').matchAll(/<(?:li|tr|div)[^>]*>\s*<(?:span|th|dt|small|p)[^>]*>([^<]{2,40})<\/(?:span|th|dt|small|p)>\s*<(?:span|td|dd|strong|b|p)[^>]*>([^<]{1,80})</g)) {
    const k = htmlText(m[1]).toLowerCase(); const v = htmlText(m[2]);
    if (!spec.has(k) && v && v !== '-') spec.set(k, v);
  }
  // Hongrie : « Váltó », « Üzemanyagtípus », « Futásteljesítmény » ; Slovaquie : « Prevodovka », « Typ paliva »,
  // « Najazdené kilometre », « Dátum prvej registrácie » (09-09-2022), « Rok výroby ».
  const gear = spec.get('váltó') ?? spec.get('sebességváltó') ?? spec.get('prevodovka') ?? '';
  const reg = spec.get('első forgalomba helyezés dátuma') ?? spec.get('dátum prvej registrácie') ?? '';
  return {
    gearbox: !gear ? null : /automat|cvt|dsg|dct/i.test(gear) ? 'Automatique' : /manu|kézi/i.test(gear) ? 'Manuelle' : gear,
    fuel: spec.get('üzemanyagtípus') ?? spec.get('typ paliva') ?? spec.get('druh paliva') ?? null,
    km: kmOf(spec.get('futásteljesítmény') ?? spec.get('najazdené kilometre') ?? spec.get('najazdené km')),
    year: yearOf(reg) ?? num(spec.get('gyártási év') ?? spec.get('rok výroby') ?? null),
  };
}
async function scrapePewne(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const sm = u.pathname.match(/\/(ajanlatok|ponuky)\/station-id\/(\d+)/);
  if (!sm) throw new Error('adresse pewneauto sans station (attendu : …/ajanlatok/station-id/<n°> ou …/ponuky/station-id/<n°>) : tout le réseau Toyota n\'est pas la vitrine d\'une concession');
  const base = `${u.origin}/${sm[1]}/station-id/${sm[2]}`;
  const warnings: string[] = [];
  const declared = pewneDeclared(firstHtml);
  const byId = new Map<string, DealerVehicle>();
  let pages = 0;
  const last = declared != null ? Math.ceil(declared / PEWNE_PER) : 100;
  for (let p = 1; p <= Math.min(Math.max(last, 1), 100); p++) {
    let html = p === 1 && !u.searchParams.has('strona') ? firstHtml : null;
    if (html == null) {
      await sleep(SITE_DELAY_MS);
      const r = await getTextPatient(p === 1 ? base : `${base}?strona=${p}`);
      if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
      html = r.text;
    }
    pages++;
    const cards = parsePewneCards(html, u.origin);
    let added = 0;
    for (const v of cards) if (!byId.has(v.external_id)) { byId.set(v.external_id, v); added++; }
    if (cards.length === 0 || added === 0 || (declared != null && byId.size >= declared)) break;
  }
  const vehicles = [...byId.values()];
  if (declared != null && vehicles.length < declared) warnings.push(`${vehicles.length} voiture(s) lue(s) pour ${declared} annoncée(s)`);
  const noGear = vehicles.filter((v) => !v.gearbox).length;
  if (noGear) warnings.push(`${noGear} boîte(s) absente(s) de la version : lues sur la fiche (DETAIL_READERS, 200 par nuit)`);
  return { provider: 'pewneauto', total: declared ?? vehicles.length, declared, vehicles, pages, warnings };
}

// ── vwgmarket (place de marché des neuves du groupe VW, Hongrie, 19/11 nuit) : azonnalelviheto.volkswagen.hu / .audi.hu /
//    .vwh.hu / .skoda.hu (Porsche Informatik) — neuves en stock et véhicules de démonstration de chaque concession. Adresse
//    de la fiche ADA : le mode concession « /d-<n°>/search ». Les données sont celles de la page, au format « turbo-stream »
//    de React Router (« /d-<n°>/search.data?size=100 », sans clé) : un tableau aplati où chaque objet renvoie à ses
//    valeurs par indice (décodé par turboStreamDecode). 100 voitures au plus par requête, pas de pagination ; au-delà, la
//    liste est découpée par les filtres du site (« stock-cars=true » / « test-drive=true », puis « mg=<gamme> », vérifiés
//    le 19/11 en Hongrie et en Slovaquie) ; encore trop longue : relevé déclaré partiel (aucune voiture marquée disparue).
//    La liste d'une concession contient aussi les voitures « stockées par l'importateur » (montrées chez toutes) et
//    parfois celles d'autres concessions : seules celles de LA concession sont gardées. Page de groupe « /g-<groupe>/search »
//    (Galimex, Slovaquie) : les voitures de ses concessions, sans celles de l'importateur. Concession sans page pour la
//    marque : renvoi vers la recherche nationale (« SingleFetchRedirect ») = échec du relevé, rien marqué disparu. Prix brut
//    en centimes (÷ 100), énergie, boîte, année de fabrication, puissance, couleur, démonstration / stock, TVA récupérable.
/** Décodeur « turbo-stream » (React Router) : tableau aplati, objets aux clés « _<indice> », valeurs par indice. */
export function turboStreamDecode(arr: unknown[]): unknown {
  const memo = new Map<number, unknown>();
  const special: Record<number, unknown> = { [-1]: null, [-2]: null, [-3]: null, [-4]: 0, [-5]: null, [-6]: null, [-7]: null };
  const at = (i: unknown): unknown => {
    if (typeof i !== 'number') return i;
    if (i < 0) return special[i] ?? null;
    if (memo.has(i)) return memo.get(i);
    const v = arr[i];
    if (Array.isArray(v)) {
      if (v.length && typeof v[0] === 'string' && /^[DPZYREMSBW]$/.test(v[0])) { const r = v[0] === 'D' ? v[1] : null; memo.set(i, r); return r; }
      const o: unknown[] = []; memo.set(i, o);
      for (const x of v) o.push(at(x));
      return o;
    }
    if (v && typeof v === 'object') {
      const o: Record<string, unknown> = {}; memo.set(i, o);
      for (const [k, vi] of Object.entries(v as Record<string, unknown>)) o[k.startsWith('_') ? String(arr[Number(k.slice(1))]) : k] = at(vi);
      return o;
    }
    memo.set(i, v);
    return v;
  };
  return at(0);
}
type VwgmCar = {
  id?: string; mileageKm?: number | null; brand?: string | null; model?: { name?: string | null; groupName?: string | null; year?: number | null } | null;
  flagData?: { stockVehicle?: boolean; testDrive?: boolean; storedByImporter?: boolean; vatDeductible?: boolean; reservedOnline?: boolean; usedVehicle?: boolean } | null;
  colorData?: { exterior?: { name?: string | null } | null } | null;
  technicalData?: { combinedFuelGroupName?: string | null; gearName?: string | null; manufacturingYear?: number | null; power?: { powerHp?: number | null } | null; driveName?: string | null } | null;
  priceData?: { display?: { currency?: string | null; gross?: number | null } | null } | null;
  images?: { sorted?: Array<{ sources?: Array<{ url?: string }> }> } | null;
  patchedDealer?: { internetDealerId?: string | null; name?: string | null } | null;
};
// « LNF » (Slovaquie) = utilitaires VW, comme « VWN » en Hongrie : le nom du site de la marque dans le pays.
const VWGM_BRAND: Record<string, string> = { VW: 'Volkswagen', VWN: 'Volkswagen Haszongépjármű', LNF: 'Volkswagen Užitkové vozidlá', AUDI: 'Audi', SKODA: 'Škoda', SEAT: 'SEAT', CUPRA: 'CUPRA', PORSCHE: 'Porsche' };
type VwgmFilter = { id?: string; sections?: Array<{ id?: string; items?: Array<{ code?: unknown; count?: number }> }> };
/** Voitures, pagination et gammes (filtre « mg » du site, avec leur nombre) d'une réponse « search.data » (fonction pure). */
export function parseVwgMarket(text: string): { cars: VwgmCar[]; page: { total?: number; size?: number } | null; groups: Array<{ code: string; count: number }>; redirect: boolean } {
  const first = text.split('\n').find((l) => l.trim().startsWith('['));
  if (!first) return { cars: [], page: null, groups: [], redirect: false };
  let arr: unknown[];
  try { arr = JSON.parse(first) as unknown[]; } catch { return { cars: [], page: null, groups: [], redirect: false }; }
  if (Array.isArray(arr[0]) && arr[0][0] === 'SingleFetchRedirect') return { cars: [], page: null, groups: [], redirect: true };
  const d = turboStreamDecode(arr) as Record<string, { data?: { resultList?: Array<{ type?: string; car?: VwgmCar }>; page?: { total?: number; size?: number }; filters?: VwgmFilter[] } }>;
  const data = d?.['routes/search/search.route']?.data;
  const mg = (data?.filters ?? []).flatMap((f) => f?.sections ?? []).find((x) => x?.id === 'mg');
  const groups = (mg?.items ?? []).filter((i) => typeof i?.code === 'string' && (i.count ?? 0) > 0).map((i) => ({ code: i.code as string, count: i.count ?? 0 }));
  return { cars: (data?.resultList ?? []).filter((x) => x?.type === 'car' && x.car).map((x) => x.car as VwgmCar), page: data?.page ?? null, groups, redirect: false };
}
/** Boîte : « Kézi 5 fokozatú » (HU), « 6-st. » (6-stupňová, SK) = manuelle ; « DSG 7-st. », « S-tronic 6-st. », « Tiptronic »,
 *  « Automatická » et « Elek.ovlád.mechanick » (Multivan eHybrid) = automatique. */
export const vwgmGear = (g: string | null | undefined): string | null =>
  !g ? null : /dsg|automat|tiptronic|s[ -]?tronic|cvt|e-?gear|elek\.?\s?ovl/i.test(g) ? 'Automatique' : /k[ée]zi|manu|\b\d-st\b/i.test(g) ? 'Manuelle' : g;
const dropLead = (s: string, w: string | null | undefined): string => (w && s.toLowerCase().startsWith(`${w.toLowerCase()} `) ? s.slice(w.length + 1) : s);
export function vwgmToVehicle(c: VwgmCar, origin: string): DealerVehicle | null {
  if (!c.id) return null;
  const name = (c.model?.name ?? '').trim();
  // CUPRA vendue sous le code « SEAT » (Slovaquie : « SEAT » + « CUPRA Formentor … ») : la marque est CUPRA.
  const brand = VWGM_BRAND[/^cupra\b/i.test(name) ? 'CUPRA' : (c.brand ?? '').toUpperCase()] ?? c.brand ?? null;
  const f = c.flagData ?? {};
  const gross = num(c.priceData?.display?.gross);
  const price = gross != null && gross > 0 ? Math.round(gross / 100) : null;   // fillér → forints, centimes → euros
  const base = brand && name.toLowerCase().startsWith(`${brand.toLowerCase()} `) ? name : [brand, name].filter(Boolean).join(' ');
  // Gamme : « Nové Audi A6 Avant » → « A6 Avant », « CUPRA Formentor » → « Formentor », « Nový Golf » → « Golf ».
  const group = dropLead(dropLead((c.model?.groupName ?? '').trim().replace(/^(nov[éýáa]|új)\s+/i, ''), brand), brand?.split(' ')[0]);
  return {
    external_id: c.id, url: `${origin}/search/car/${encodeURIComponent(c.id)}`, title: f.vatDeductible ? `${base} · TVA récupérable` : base,
    brand, model: group || splitTitle(base).model, price, currency: c.priceData?.display?.currency ?? 'HUF',
    km: num(c.mileageKm), year: num(c.technicalData?.manufacturingYear) ?? num(c.model?.year), fuel: c.technicalData?.combinedFuelGroupName ?? null,
    gearbox: vwgmGear(c.technicalData?.gearName),
    plate: null, vin: null, body: [f.testDrive ? 'démonstration' : f.stockVehicle ? 'neuve en stock' : null, c.colorData?.exterior?.name, c.technicalData?.driveName].filter(Boolean).join(' · ') || null,
    image: c.images?.sorted?.[0]?.sources?.[0]?.url ?? null, listed_at: null,
    status: f.reservedOnline ? 'reserved' : price == null ? 'price_on_request' : null, power_ch: num(c.technicalData?.power?.powerHp),
    location: c.patchedDealer?.name ?? null,
  };
}
async function scrapeVwgMarket(url: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const id = u.pathname.match(/\/d-(\d+)\//)?.[1] ?? u.searchParams.get('dealer')?.match(/id:(\d+)/)?.[1];
  const group = id ? null : u.pathname.match(/\/g-([\w-]+)\//)?.[1] ?? null;
  if (!id && !group) throw new Error('adresse de la place de marché sans concession (attendu : …/d-<n°>/search ou …/g-<groupe>/search) : le stock national n\'est pas la vitrine d\'une concession');
  const dealer = id?.padStart(5, '0');
  const path = id ? `/d-${Number(id)}` : `/g-${group}`;
  const lang = /\.sk$/.test(u.hostname) ? 'sk-SK,sk;q=0.9' : 'hu-HU,hu;q=0.9';
  const warnings: string[] = [];
  let pages = 0;
  const read = async (filter: string) => {
    await sleep(SITE_DELAY_MS);
    const r = await getTextPatient(`${u.origin}${path}/search.data?size=100${filter}`, { headers: { accept: '*/*', 'accept-language': lang } });
    // Renvoi React Router : HTTP 202 et charge « SingleFetchRedirect » (vérifié le 19/11).
    if (r.status !== 200 && r.status !== 202) throw new Error(`place de marché${filter ? ` (${filter.slice(1)})` : ''} : HTTP ${r.status}`);
    pages++;
    const p = parseVwgMarket(r.text);
    if (p.redirect) throw new Error('la place de marché renvoie vers la recherche nationale : pas de page pour cette concession (marque non vendue ?) — relevé abandonné, rien marqué disparu');
    return p;
  };
  const first = await read('');
  if (!first.page) return { provider: 'vwgmarket', total: null, declared: null, vehicles: [], pages, warnings: ['réponse « search.data » illisible (format turbo-stream changé ?)'] };
  const byId = new Map<string, VwgmCar>();
  const add = (cs: VwgmCar[]) => { for (const c of cs) if (c.id && !byId.has(c.id)) byId.set(c.id, c); };
  add(first.cars);
  const total = first.page.total ?? first.cars.length;
  let complete = first.cars.length >= total;
  if (!complete) {
    // Plus de 100 voitures : la place de marché ne pagine pas → découpe par les filtres du site (neuves en stock, démonstration),
    // puis par gamme quand une moitié dépasse encore 100.
    complete = true;
    for (const flag of ['&stock-cars=true', '&test-drive=true']) {
      const sub = await read(flag);
      add(sub.cars);
      if (sub.cars.length >= (sub.page?.total ?? sub.cars.length)) continue;
      for (const g of sub.groups) {
        const one = await read(`${flag}&mg=${encodeURIComponent(g.code)}`);
        add(one.cars);
        if ((one.page?.total ?? 0) > one.cars.length) { complete = false; warnings.push(`gamme « ${g.code} » (${flag.slice(1)}) : ${one.page?.total} voitures, ${one.cars.length} servies`); }
      }
    }
    if (byId.size < total) complete = false;
  }
  const cars = [...byId.values()];
  const own = cars.filter((c) => !c.flagData?.storedByImporter && (group != null || (c.patchedDealer?.internetDealerId ?? '').padStart(5, '0') === dealer));
  const vehicles = own.map((c) => vwgmToVehicle(c, u.origin)).filter((v): v is DealerVehicle => !!v);
  const imported = cars.filter((c) => c.flagData?.storedByImporter).length;
  if (imported) warnings.push(`${imported} voiture(s) stockée(s) par l'importateur (montrées chez toutes les concessions) : non comptées`);
  // Découpe insuffisante : relevé partiel déclaré (aucune disparition marquée).
  if (!complete) warnings.push(`liste de ${total} voitures, ${byId.size} lues malgré la découpe par filtres : relevé partiel`);
  return { provider: 'vwgmarket', total: vehicles.length, declared: complete ? vehicles.length : total, vehicles, pages, warnings };
}

// ── bmwused (occasions BMW / MINI Hongrie, 19/11 nuit) : « BMW használtautó-kereső » (ajanlatok.bmw.hu/hasznalt, même
//    annonces sur ajanlatok.mini.hu) — les occasions de toutes les concessions BMW / MINI du pays. Adresse de la fiche ADA :
//    « /hasznalt/?perm_dealer_id=<n°> » (le site pose alors un cookie de concession ; sans n°, refus : le pays entier n'est
//    pas UNE vitrine). Lecture par l'API JSON publique que la page appelle, sans clé : POST /hasznalt/api/v1/ems/<bmw-used-
//    hu_HU>/search, corps {"$match":{"dealer":n°},"$skip":k,"$limit":100}, total dans $count.$total ; un filtre vide rend 0
//    (pas de recherche élargie, vérifié le 18/11). Chaque voiture : prix TTC (forints), TVA récupérable, km, 1re
//    immatriculation, énergie, boîte, VIN, puissance, couleur, garantie (mois), réservation, campagnes, DATE DE MISE EN LIGNE.
//    Slovaquie (19/11, bezcakania.bmw.sk/jazdene, même application) : chemin « /jazdene/ », index « bmw-used-sk_SK » (absent
//    de la page de la concession : déduit du pays), fiche « /jazdene/vyhladavanie/detail/<id> », euros, gamme « BMW radu 3 ».
const BMW_USED_LOCALE: Record<string, { ems: string; detail: string; currency: string }> = {
  hu: { ems: 'hu_HU', detail: 'kereses/reszletek', currency: 'HUF' },
  sk: { ems: 'sk_SK', detail: 'vyhladavanie/detail', currency: 'EUR' },
};
type BmwUsedLocale = { root: string; detail: string; currency: string };
type BmwUsedItem = {
  id?: number | string; vin17?: string | null; title?: string | null; brand?: { label?: string } | null; series?: { label?: string } | null;
  bodyType?: { label?: string } | null; productionYear?: number | null; registration?: string | null; mileage?: number | null;
  fuel?: { label?: string } | null; powerHP?: number | null; transmission?: { label?: string } | null; color?: { label?: string } | null;
  warranty?: number | null; vatReclaimable?: boolean | null; transactionalPrice?: number | null; reserved?: boolean | null;
  reservationStatus?: string | null; campaigns?: Array<{ text?: string }> | null; created?: string | null; dealer?: { id?: number; name?: string; city?: string } | null;
};
export function bmwUsedToVehicle(it: BmwUsedItem, origin: string, loc: BmwUsedLocale = { root: '/hasznalt', detail: 'kereses/reszletek', currency: 'HUF' }): DealerVehicle | null {
  if (it.id == null) return null;
  const price = priceOrNull(it.transactionalPrice);
  const title = (it.title ?? '').trim() || [it.brand?.label, it.series?.label].filter(Boolean).join(' ');
  // Gamme : « 3 » (HU), « BMW radu 3 » (SK) = Série 3 ; « BMW X », « BMW i », « BMW M » (SK) → le modèle du titre (X1, i4, M3).
  const series = (it.series?.label ?? '').trim().replace(/^(bmw|mini)\s+/i, '');
  const serie = series.match(/^(?:radu\s+)?(\d)$/i)?.[1];
  const model = serie ? `Série ${serie}` : /^[a-z]$/i.test(series) ? title.match(/^(?:BMW|MINI)\s+([A-Za-z]{1,2}\d{0,3}[a-z]{0,2})\b/)?.[1] ?? series : series || splitTitle(title).model;
  const gear = it.transmission?.label ?? '';
  return {
    external_id: String(it.id), url: `${origin}${loc.root}/${loc.detail}/${it.id}`, title: it.vatReclaimable ? `${title} · TVA récupérable` : title,
    brand: it.brand?.label ?? splitTitle(title).brand, model,
    price, currency: loc.currency, km: num(it.mileage), year: num(String(it.registration ?? '').slice(0, 4)) ?? num(it.productionYear),
    // « Hibrid (elektromos/benzines) », « Hybrid (elektrina/benzín) » sur une BMW « 225e / 330e / xDrive50e » = hybride
    // RECHARGEABLE (BMW n'a pas d'hybride simple).
    fuel: /h[iy]brid/i.test(it.fuel?.label ?? '') && /\b\d{2,3}e\b|xdrive\d{2}e\b/i.test(title) ? `Plug-in ${it.fuel?.label}` : it.fuel?.label ?? null,
    gearbox: !gear ? null : /automat|steptronic|dkg|dct/i.test(gear) ? 'Automatique' : /manu|k[ée]zi/i.test(gear) ? 'Manuelle' : gear,
    plate: null, vin: it.vin17 || null,
    body: [it.bodyType?.label, it.color?.label, it.warranty ? `garantie ${it.warranty} mois` : null, ...(it.campaigns ?? []).map((c) => c.text)].filter(Boolean).join(' · ') || null,
    image: null, listed_at: it.created && !Number.isNaN(Date.parse(it.created)) ? new Date(it.created).toISOString() : null,
    status: it.reserved || (it.reservationStatus ?? '').trim() ? 'reserved' : price == null ? 'price_on_request' : null,
    power_ch: num(it.powerHP), location: [it.dealer?.name, it.dealer?.city].filter(Boolean).join(', ') || null,
  };
}
// ── Autriche (23/11, bmw-boerse.at / mini-boerse.at, « BMW Premium Selection Börse », 3 824 occasions) : même famille
//    d'application, version 2 — route « /api/v2/ems/search » à la racine (pas d'index « bmw-used-… » : /api/v1/… répond
//    404), page reconnue à « data-endpoint="/api/v2/" ». La liste n'a NI énergie NI boîte NI VIN NI date de mise en
//    ligne : énergie et boîte sont lues par les filtres du site (« engine » B / D / E / H, « transmission » A / S —
//    chaque voiture dans une seule classe : chez BMW Wien, centre VO, 101 + 62 + 19 + 18 = 200 et A = 200, S = 0, vérifié
//    le 23/11 ; une valeur inconnue rend 0, pas tout). Prix TTC en euros, puissance en ch, 1re immatriculation.
type BmwBoerseItem = {
  id?: number | string; title?: string | null; newVehicle?: boolean | null; power?: number | null; registration?: string | null;
  mileage?: number | null; price?: number | null; warranty?: number | null; campaignText?: string | null; dealer?: { id?: number; name?: string; city?: string } | null;
};
export function bmwBoerseToVehicle(it: BmwBoerseItem, origin: string, fuel: string | null, gearbox: string | null): DealerVehicle | null {
  if (it.id == null) return null;
  const price = priceOrNull(it.price);
  const title = (it.title ?? '').trim();
  const { brand, model: m } = splitTitle(title);
  // « BMW 320d Touring », « BMW M340i » = Série 3, comme les sites hongrois et slovaques (« 3 », « BMW radu 3 »).
  const serie = /^bmw$/i.test(brand ?? '') ? (m ?? '').match(/^M?(\d)\d{2}[a-z]{0,2}$/i)?.[1] : undefined;
  return {
    external_id: String(it.id), url: `${origin}/suche/details/${it.id}`, title, brand, model: serie ? `Série ${serie}` : m,
    price, currency: 'EUR', km: num(it.mileage), year: num(String(it.registration ?? '').slice(0, 4)),
    // Classe « Hybrid » sur une « 330e », « xDrive50e » = hybride rechargeable (BMW n'a pas d'hybride simple), comme en Hongrie.
    fuel: fuel === 'Hybrid' && /\b\d{2,3}e\b|xdrive\d{2}e\b/i.test(title) ? 'Plug-in Hybrid' : fuel,
    gearbox, plate: null, vin: null,
    body: [it.newVehicle ? 'neuve / démonstration' : null, it.warranty ? `garantie ${it.warranty} mois` : null, (it.campaignText ?? '').trim().slice(0, 120) || null].filter(Boolean).join(' · ') || null,
    image: null, listed_at: null, status: price == null ? 'price_on_request' : null,
    power_ch: num(it.power), location: [it.dealer?.name, it.dealer?.city].filter(Boolean).join(', ') || null,
  };
}
async function scrapeBmwBoerse(u: URL, dealer: number): Promise<DealerStockResult> {
  const api = `${u.origin}/api/v2/ems/search`;
  const warnings: string[] = [];
  let pages = 0;
  // Toutes les voitures d'un filtre (pages de 100) ; null si l'API refuse.
  const all = async (match: Record<string, unknown>): Promise<{ list: BmwBoerseItem[]; total: number | null } | null> => {
    const list: BmwBoerseItem[] = [];
    let total: number | null = null;
    for (let skip = 0; skip < 5000; skip += 100) {
      await sleep(SITE_DELAY_MS);
      const r = await getTextPatient(api, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ $match: match, $skip: skip, $limit: 100 }) });
      if (r.status !== 200) { warnings.push(`API BMW (${JSON.stringify(match)}, décalage ${skip}) : HTTP ${r.status}`); return null; }
      let d: { $list?: BmwBoerseItem[]; $count?: { $total?: number } };
      try { d = JSON.parse(r.text); } catch { warnings.push(`API BMW (${JSON.stringify(match)}) : réponse illisible`); return null; }
      pages++;
      total = total ?? num(d.$count?.$total);
      const got = d.$list ?? [];
      list.push(...got.filter((it) => it.dealer?.id == null || it.dealer.id === dealer));
      if (got.length < 100 || (total != null && list.length >= total)) break;
    }
    return { list, total };
  };
  const main = await all({ dealer });
  if (!main) throw new Error('bourse BMW : liste de la concession illisible');
  const fuelOf = new Map<string, string>(), gearOf = new Map<string, string>();
  for (const [code, label] of [['D', 'Diesel'], ['B', 'Benzin'], ['E', 'Elektro'], ['H', 'Hybrid']]) {
    const r = await all({ dealer, engine: code });
    for (const it of r?.list ?? []) fuelOf.set(String(it.id), label);
  }
  for (const [code, label] of [['A', 'Automatique'], ['S', 'Manuelle']]) {
    const r = await all({ dealer, transmission: code });
    for (const it of r?.list ?? []) gearOf.set(String(it.id), label);
  }
  const byId = new Map<string, DealerVehicle>();
  for (const it of main.list) { const v = bmwBoerseToVehicle(it, u.origin, fuelOf.get(String(it.id)) ?? null, gearOf.get(String(it.id)) ?? null); if (v && !byId.has(v.external_id)) byId.set(v.external_id, v); }
  const vehicles = [...byId.values()];
  const declared = main.total;
  const noFuel = vehicles.filter((v) => !v.fuel).length, noGear = vehicles.filter((v) => !v.gearbox).length;
  if (noFuel || noGear) warnings.push(`classes du site : ${noFuel} voiture(s) sans énergie, ${noGear} sans boîte`);
  if (declared != null && vehicles.length < declared) warnings.push(`${vehicles.length} voiture(s) lue(s) pour ${declared} annoncée(s)`);
  return { provider: 'bmwused', total: declared ?? vehicles.length, declared, vehicles, pages, warnings };
}
async function scrapeBmwUsed(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const dealer = num(u.searchParams.get('perm_dealer_id') ?? u.searchParams.get('dealer'));
  if (dealer == null) throw new Error('adresse des occasions BMW sans concession (attendu : …/hasznalt/?perm_dealer_id=<n°>, …/jazdene/?perm_dealer_id=<n°> ou …/suche/?perm_dealer_id=<n°>) : tout le pays n\'est pas la vitrine d\'une concession');
  if (/data-endpoint="\/api\/v2\/"/.test(firstHtml)) return scrapeBmwBoerse(u, dealer);
  const tld = u.hostname.split('.').pop() ?? 'hu';
  const country = BMW_USED_LOCALE[tld] ?? BMW_USED_LOCALE.hu;
  const loc: BmwUsedLocale = { root: u.pathname.match(/^\/[^/]+/)?.[0] ?? '/hasznalt', detail: country.detail, currency: country.currency };
  const ems = firstHtml.match(/\/ems\/([a-z]+-used-[a-z]{2}_[A-Z]{2})\//)?.[1] ?? `${/mini/.test(u.hostname) ? 'mini' : 'bmw'}-used-${country.ems}`;
  const api = `${u.origin}${loc.root}/api/v1/ems/${ems}/search`;
  const warnings: string[] = [];
  const byId = new Map<string, DealerVehicle>();
  let declared: number | null = null;
  let pages = 0;
  for (let skip = 0; pages < 50; skip += 100) {
    await sleep(SITE_DELAY_MS);
    const r = await getTextPatient(api, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ $match: { dealer }, $skip: skip, $limit: 100 }) });
    if (r.status !== 200) { warnings.push(`API BMW (décalage ${skip}) : HTTP ${r.status}`); break; }
    let d: { $list?: BmwUsedItem[]; $count?: { $total?: number } };
    try { d = JSON.parse(r.text); } catch { warnings.push(`API BMW (décalage ${skip}) : réponse illisible`); break; }
    pages++;
    declared = declared ?? num(d.$count?.$total);
    const got = (d.$list ?? []).filter((it) => it.dealer?.id == null || it.dealer.id === dealer);
    for (const it of got) { const v = bmwUsedToVehicle(it, u.origin, loc); if (v && !byId.has(v.external_id)) byId.set(v.external_id, v); }
    if ((d.$list ?? []).length < 100 || (declared != null && byId.size >= declared)) break;
  }
  const vehicles = [...byId.values()];
  if (declared != null && vehicles.length < declared) warnings.push(`${vehicles.length} voiture(s) lue(s) pour ${declared} annoncée(s)`);
  return { provider: 'bmwused', total: declared ?? vehicles.length, declared, vehicles, pages, warnings };
}

// ── kiaosp (Kia Online Sales Platform, Hongrie, 19/11 nuit) : « Vidd haza készletről » (kia.com/hu/buy-my-kia/piacter) —
//    les neuves en stock de toutes les concessions Kia du pays (≈ 370), une carte par voiture avec son VIN et le code de sa
//    concession dans le lien (« piacter-ajanlat/?vhvin=<VIN>&dealerId=C26VAHG… »). Le site ne filtre pas par concession (un
//    « dealerId » d'adresse est ignoré, vérifié le 18/11 ; le rayon autour d'un code postal mêlerait les concessions de
//    Budapest) : la liste nationale (fragment « aggregationlist.allOffersResults », 24 par page, pages « page=N », total
//    « N Ajánlatot talált ») est lue UNE fois et gardée 30 min en mémoire, chaque fiche n'en garde que sa concession.
//    Adresse de la fiche ADA : « …/piacter-lista/?dealerId=<code> ». Liste nationale incomplète = échec du relevé (rien de
//    marqué disparu). Prix TTC (« áfával együtt ») en forints, modèle et finition, moteur et énergie, boîte (« MT » =
//    manuelle), VIN ; neuves : km 0, année non publiée — année-modèle lue dans le VIN (vinModelYear).
const KIA_OSP_FRAGMENT = '/hu/buy-my-kia/piacter/piacter-lista/_jcr_content/contents_1/aggregationlist.allOffersResults/';
/** Année-modèle codée au 10e caractère du VIN (Kia, Hyundai : tous marchés ; PAS Mercedes, dont le VIN européen n'en a
 *  pas). Le code revient tous les 30 ans (A = 1980 ou 2010, 1 = 2001 ou 2031) : l'année la plus récente qui ne dépasse
 *  pas l'an prochain (un modèle 2027 est vendu dès 2026). Vérifié le 19/11 sur 662 Kia d'autres vitrines avec VIN et
 *  année de mise en circulation : même année 486, un an de plus 121 (modèle de l'année suivante), un an de moins 47. */
export function vinModelYear(vin: string | null | undefined, now = new Date()): number | null {
  const i = 'ABCDEFGHJKLMNPRSTVWXY123456789'.indexOf(String(vin ?? '').toUpperCase().charAt(9));
  if (!vin || vin.length !== 17 || i < 0) return null;
  const y = 2010 + i;
  return y <= now.getUTCFullYear() + 1 ? y : y - 30;
}
const kiaOspCache = new Map<string, { at: number; cars: Array<{ dealerId: string; v: DealerVehicle }>; total: number | null }>();
export function parseKiaOspCards(html: string, origin: string): Array<{ dealerId: string; v: DealerVehicle }> {
  const out: Array<{ dealerId: string; v: DealerVehicle }> = [];
  for (const card of html.split('class="carColItemArea"').slice(1)) {
    const link = card.match(/href="(\/hu\/buy-my-kia\/piacter\/piacter-ajanlat\/\?vhvin=([A-Z0-9]+)&(?:amp;)?dealerId=([A-Z0-9]+)[^"]*)"/);
    if (!link) continue;
    const [, href, vin, dealerId] = link;
    const model = htmlText(card.match(/<strong class="veName">([^<]*)/)?.[1] ?? '');
    const trim = htmlText(card.match(/<span class="veTrim">([^<]*)<\/span>/)?.[1] ?? '');
    const engine = htmlText(card.match(/<li class="engine">([\s\S]*?)<\/li>/)?.[1] ?? '');
    const gear = htmlText(card.match(/<li class="transmission">([\s\S]*?)<\/li>/)?.[1] ?? '');
    const price = priceOrNull((card.match(/<span class="price">([\d\s ]+)Ft<\/span>/)?.[1] ?? '').replace(/[\s ]/g, ''));
    const fuel = engine.match(/\(([^,()]+),/)?.[1]?.trim() || null;
    const title = ['Kia', model, trim, engine.split('(')[0].trim()].filter(Boolean).join(' ');
    out.push({ dealerId, v: {
      external_id: vin, url: `${origin}${unesc(href)}`, title, brand: 'Kia', model: model || null, price, currency: 'HUF', km: 0, year: vinModelYear(vin), fuel,
      gearbox: !gear ? null : /\bMT\b|manu/i.test(gear) ? 'Manuelle' : /\b(AT|DCT|e-?DCT|IVT|CVT)\b|automat/i.test(gear) ? 'Automatique' : gear,
      plate: null, vin, body: ['neuve en stock', htmlText(card.match(/<li class="color">[\s\S]*?alt="([^"]*)"/)?.[1] ?? '')].filter(Boolean).join(' · '),
      image: null, listed_at: null, status: price == null ? 'price_on_request' : null, power_ch: num(engine.match(/(\d+)\s*LE\b/)?.[1]),
      location: htmlText(card.match(/([^<>|]*(?:Kft\.?|Zrt\.?)[^<>|]*)/)?.[1] ?? '') || null,
    } });
  }
  return out;
}
async function kiaOspNational(origin: string): Promise<{ cars: Array<{ dealerId: string; v: DealerVehicle }>; total: number | null; pages: number }> {
  const hit = kiaOspCache.get(origin);
  if (hit && Date.now() - hit.at < 30 * 60_000) return { cars: hit.cars, total: hit.total, pages: 0 };
  const cars: Array<{ dealerId: string; v: DealerVehicle }> = [];
  let total: number | null = null; let last = 1; let pages = 0;
  for (let p = 1; p <= Math.min(last, 60); p++) {
    await sleep(SITE_DELAY_MS);
    const r = await getTextPatient(`${origin}${KIA_OSP_FRAGMENT}?dealerDistanceFrom=0&dealerDistanceTo=500&postalCode=1037&size=24&page=${p}`);
    if (r.status !== 200) throw new Error(`liste nationale Kia, page ${p} : HTTP ${r.status} — relevé abandonné (rien marqué disparu)`);
    pages++;
    if (p === 1) {
      total = num(r.text.match(/<em>(\d+)\s*<\/em>\s*Ajánlatot talált/)?.[1]);
      last = num(r.text.match(/id="pagerBottom"[^>]*max="(\d+)"/)?.[1]) ?? (total != null ? Math.ceil(total / 24) : 1);
    }
    const got = parseKiaOspCards(r.text, origin);
    for (const c of got) if (!cars.some((x) => x.v.external_id === c.v.external_id)) cars.push(c);
    if (got.length === 0) break;
  }
  if (total != null && cars.length < total * 0.95) throw new Error(`liste nationale Kia incomplète (${cars.length} lues pour ${total}) — relevé abandonné (rien marqué disparu)`);
  kiaOspCache.set(origin, { at: Date.now(), cars, total });
  return { cars, total, pages };
}
async function scrapeKiaOsp(url: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const dealerId = u.searchParams.get('dealerId') ?? u.searchParams.get('dealer');
  if (!dealerId || !/^[A-Z0-9]{6,}$/.test(dealerId)) throw new Error('adresse Kia sans code de concession (attendu : …/piacter-lista/?dealerId=C26VAHG…) : le stock national n\'est pas la vitrine d\'une concession');
  const nat = await kiaOspNational(u.origin);
  const vehicles = nat.cars.filter((c) => c.dealerId === dealerId).map((c) => c.v);
  const warnings = [`liste nationale Kia : ${nat.cars.length} voitures${nat.total != null ? ` pour ${nat.total} annoncées` : ''}${nat.pages ? '' : ' (lue il y a moins de 30 min)'} ; ${vehicles.length} de la concession ${dealerId}`];
  return { provider: 'kiaosp', total: vehicles.length, declared: vehicles.length, vehicles, pages: Math.max(1, nat.pages), warnings };
}

// ── pappas (Pappas Auto Magyarország, 19/11 nuit) : site du groupe (Pimcore, rendu serveur) — occasions, neuves et
//    démonstration de ses concessions (Mercedes-Benz, Kia, …). Adresse de la fiche ADA : la liste filtrée par site et
//    catégorie (« /hasznaltauto/szemelyautok?location[]=<n°>&conditionCategory[]=group_used ») ; pages « page=N » de 36 ;
//    total « N jármű » ; un filtre vide affiche « 0 jármű » (vérifié le 18/11). Carte <section class="vehicle-teaser"> :
//    marque modèle, version, 1re immatriculation (MM/AAAA), énergie, km, carrosserie, puissance, couleur, prix (le DERNIER
//    montant : prix barré « Listaár » et remise à part). Boîte : pas sur la carte → fiche (« Váltó típusa », DETAIL_READERS).
export function parsePappasCards(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const m of html.matchAll(/<section class="vehicle-teaser[\s\S]*?<\/section>/g)) {
    const s = m[0];
    const href = s.match(/href="(\/[a-z-]+\/[a-z-]+\/[^"]*?\/(\d{9,})-[^"]*)"/);
    if (!href) continue;
    const makeModel = htmlText(s.match(/vehicle-teaser__content-title[^>]*>\s*<span>([^<]+)<\/span>/)?.[1] ?? '');
    const version = htmlText(s.match(/vehicle-teaser__name">([\s\S]*?)<\/div>/)?.[1] ?? '');
    const detail = s.split('vehicle-teaser__content-detail')[1]?.split('vehicle-teaser__content-bottom')[0] ?? '';
    const toks = [...detail.matchAll(/<span>\s*([^<]*?)\s*<\/span>/g)].map((x) => htmlText(x[1])).filter(Boolean);
    const date = toks.find((t) => /^\d{2}\/\d{4}$/.test(t));
    const km = toks.find((t) => /km$/i.test(t));
    const power = toks.find((t) => /\bkW\b|\bLE\b/.test(t));
    const fuel = toks.find((t) => /benzin|d[ií]zel|elektromos|hibrid|g[áa]z|lpg|cng|hidrog/i.test(t)) ?? null;
    const prices = [...s.matchAll(/class="vehicle-teaser__price text-nowrap">\s*([\d\s ]+)Ft/g)].map((x) => x[1]);
    const price = priceOrNull((prices[prices.length - 1] ?? '').replace(/[\s ]/g, ''));
    const badges = htmlText(s.match(/vehicle-teaser__content-badges">([\s\S]*?)<\/div>/)?.[1] ?? '');
    const bottom = htmlText(s.split('vehicle-teaser__content-bottom')[1] ?? '');
    const { brand, model } = splitTitle(makeModel);
    const title = [makeModel, version].filter(Boolean).join(' ');
    const vat = /visszaig[ée]nyelhet/i.test(bottom);
    out.push({
      external_id: href[2], url: `${origin}${href[1]}`, title: vat ? `${title} · TVA récupérable` : title, brand, model,
      price, currency: 'HUF', km: km ? num(km.replace(/\D/g, '')) : null, year: date ? num(date.slice(3)) : null, fuel,
      gearbox: gearboxOfVersion(version), plate: null, vin: null,
      body: [toks.filter((t) => t !== date && t !== km && t !== power && t !== fuel).join(' · '), badges].filter(Boolean).join(' · ') || null,
      image: null, listed_at: null, status: statusFromText(badges) ?? (/foglalt/i.test(badges) ? 'reserved' : price == null ? 'price_on_request' : null),
      power_ch: num(power?.match(/(\d+)\s*LE/)?.[1]) ?? powerFromText(version), location: null,
    });
  }
  return out;
}
export const pappasDeclared = (html: string): number | null =>
  /Nincsenek a keresési feltételeknek megfelelő járművek/.test(html) && !/<section class="vehicle-teaser/.test(html) ? 0 : num(html.match(/(\d[\d\s\u00a0]*)\s*jármű/)?.[1]?.replace(/\D/g, '') ?? null);
/** Fiche Pappas : liste <dt>/<dd> (« Váltó típusa », « Évjárat », « Futásteljesítmény », « Üzemanyag »). */
export function readPappasDetail(html: string): { gearbox?: string | null; fuel?: string | null; km?: number | null; year?: number | null } {
  const spec = new Map<string, string>();
  for (const m of html.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)) { const k = htmlText(m[1]).toLowerCase(); if (!spec.has(k)) spec.set(k, htmlText(m[2])); }
  const gear = spec.get('váltó típusa') ?? spec.get('váltó') ?? '';
  return {
    gearbox: !gear ? null : /automat/i.test(gear) ? 'Automatique' : /manu|k[ée]zi/i.test(gear) ? 'Manuelle' : gear,
    fuel: spec.get('üzemanyag') ?? spec.get('üzemanyag típusa') ?? null, km: kmOf(spec.get('futásteljesítmény') ?? spec.get('kilométeróra állás')),
    year: yearOf(spec.get('évjárat') ?? spec.get('első forgalomba helyezés') ?? null),
  };
}
async function scrapePappas(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  if (!u.searchParams.getAll('location[]').length) throw new Error('adresse Pappas sans site (attendu : …?location[]=<n°>&conditionCategory[]=…) : tout le groupe n\'est pas la vitrine d\'une concession');
  const warnings: string[] = [];
  const declared = pappasDeclared(firstHtml);
  const byId = new Map<string, DealerVehicle>();
  let pages = 0;
  const last = declared != null ? Math.ceil(declared / 36) : 50;
  for (let p = 1; p <= Math.min(Math.max(last, 1), 60); p++) {
    let html = p === 1 && !u.searchParams.has('page') ? firstHtml : null;
    if (html == null) {
      await sleep(SITE_DELAY_MS);
      const r = await getTextPatient(withParam(url, 'page', String(p)));
      if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
      html = r.text;
    }
    pages++;
    const cards = parsePappasCards(html, u.origin);
    let added = 0;
    for (const v of cards) if (!byId.has(v.external_id)) { byId.set(v.external_id, v); added++; }
    if (cards.length === 0 || added === 0 || (declared != null && byId.size >= declared)) break;
  }
  const vehicles = [...byId.values()];
  if (declared != null && vehicles.length < declared) warnings.push(`${vehicles.length} voiture(s) lue(s) pour ${declared} annoncée(s)`);
  if (vehicles.some((v) => !v.gearbox)) warnings.push('boîte absente de la carte : lue sur la fiche (DETAIL_READERS, 200 par nuit)');
  return { provider: 'pappas', total: declared ?? vehicles.length, declared, vehicles, pages, warnings };
}

// ── Groupes de concessions hongrois (19/11 nuit) : aides communes « hg… » ────────────────────────────────────────────
/** Texte replié : sans accents, minuscules, blancs simples (« Győr » → « gyor », « ÁFÁS » → « afas »). */
const hgFold = (s: string | null | undefined): string => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
/** MOT ENTIER dans un texte replié : « gyor » trouve « 9012 Győr, Mérföldkő u. 1. » mais pas « Sopron Győri út 42. ». */
const hgHasWord = (text: string | null | undefined, word: string): boolean => {
  const w = hgFold(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return !!w && new RegExp(`(^|[^a-z0-9])${w}([^a-z0-9]|$)`).test(hgFold(text));
};
/** Prix en forints d'un texte : « 14 499 000 Ft », « 9.849.000 Ft », « 11 690 000 Ft +27% ÁFA » / « + ÁFA » = prix HORS TAXE
 *  (net : converti en TTC × 1,27 ; la voiture est à TVA récupérable). */
export function hgPrice(text: string | null | undefined): { price: number | null; net: boolean } {
  const t = String(text ?? '').replace(/[\u00a0\u202f]/g, ' ');
  const m = t.match(/(\d{1,3}(?:[ .]\d{3})+|\d{4,})\s*(?:Ft|HUF)\b/i);
  if (!m) return { price: null, net: false };
  const n = Number(m[1].replace(/[ .]/g, ''));
  const net = /\+\s*(?:\d{1,2}\s*%\s*)?áfa/i.test(t);
  return { price: n > 0 ? (net ? Math.round(n * 1.27) : n) : null, net };
}
/** Boîte d'un LIBELLÉ hongrois : « Automata (7 fokozatú) sebességváltó », « Fokozatmentes automata », « Szekvenciális »,
 *  « automata », « Manuális (6 fokozatú) sebességváltó », « kézi ». */
export const hgGear = (t: string | null | undefined): string | null => {
  const s = hgFold(t);
  if (!s) return null;
  if (/automat|fokozatmentes|szekvencialis|robotiz|tiptronic|steptronic|s-?tronic|\bdsg\b|\bdct\b|\bcvt\b|e-?cvt|\bivt\b|\d?g-?tronic/.test(s)) return 'Automatique';
  if (/manualis|\bkezi\b|\bmt\b/.test(s)) return 'Manuelle';
  return null;
};
/** Boîte d'une DÉSIGNATION (« 9G-TRONIC », « 7G-DCT », « SPEEDSHIFT », « 140T AT SW », « (Automata) », « DCT », « MT ») —
 *  en majuscules pour « AT » / « MT » (jamais « at » dans un mot hongrois). */
export const hgGearTitle = (t: string | null | undefined): string | null => {
  const s = String(t ?? '');
  const v = gearboxOfVersion(s);
  if (v) return v;
  if (/\b\d?G-?TRONIC\b|SPEEDSHIFT|\bDKG\b|\bIVT\b|\bDCT\d?\b|\bDSG\b|\bCVT\b|steptronic|tiptronic|s-tronic|\(automata\)|\bautomata\b|\bAut\.?\)/i.test(s) || /\bAT\d?\b/.test(s)) return 'Automatique';
  if (/\bMT\d?\b/.test(s) || /\bmanuális\b/i.test(s)) return 'Manuelle';
  return null;
};
/** Une électrique n'a pas de boîte à choisir (rapport unique) : comparée comme une automatique (cf. evGearbox). */
const hgEvGear = (fuel: string | null): string | null => (fuelFamily(fuel) === 'electric' ? 'Automatique' : null);
/** Énergie : le libellé du site (« Benzin », « Dízel », « Benzin/elektromos », « Elektromos », « Hibrid »), « Plug-in … »
 *  quand la désignation dit rechargeable (« Plug-in hybrid », « PHEV », « e-Hybrid », BYD « DM-i », Mercedes « 300 e » /
 *  « 300 de », « EQ Power ») ; sans libellé, lue dans la désignation seulement quand elle est sans ambiguïté. */
export const hgFuel = (fuel: string | null | undefined, title: string | null | undefined): string | null => {
  const raw = String(fuel ?? '').trim();
  const f = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : '';
  const t = String(title ?? '');
  const said = /plug-?in|\bphev\b|e-?hybrid|\bdm-?i\b/i.test(t);                 // rechargeable écrit en toutes lettres
  const mb = /\b\d{3} ?d?e\b|eq ?power/i.test(t);                               // Mercedes « 300 e », « 300 de », « EQ Power »
  if (f && !/^(-|egy[ée]b|nincs megadva|n\/a)$/i.test(f)) {
    const fam = fuelFamily(f);
    if (/plug/i.test(f)) return f;
    if (fam === 'hybrid' && (said || mb)) return `Plug-in ${f}`;
    // « E 300 de … Plug-in hybrid » annoncée « Dízel » par le site : rechargeable, moteur diesel.
    if ((fam === 'diesel' || fam === 'petrol') && said) return `Plug-in hibrid (${f})`;
    return f;
  }
  if (said || mb) return 'Plug-in hibrid';
  if (/\b(full ?hybrid|hybrid|hibrid|mhev)\b/i.test(t)) return 'Hibrid';
  if (/\b(elektromos|electric|e-tron|bev)\b|\d+(?:[.,]\d)?\s?kwh\b|\bEV\d?\b|\bEQ[ABCES]\b/i.test(t)) return 'Elektromos';
  if (/\b(tdi|cdi|crdi|dci|hdi|bluehdi|d-4d|jtd|multijet|ecoblue|diesel|dízel)\b|\b\d{3} ?d\b/i.test(t)) return 'Dízel';
  if (/\b(tsi|tfsi|tce|t-?gdi|gdi|mpi|puretech|ecoboost|vvt-?i|benzin)\b/i.test(t)) return 'Benzin';
  return null;
};
/** TVA récupérable : « ÁFA-s », « Áfás! », « /ÁFÁS/ », « ÁFA-ÁS », « ÁFA visszaigényelhető », prix « + ÁFA », « Nettó: … Ft »,
 *  « Nettó 12.590.000 », « nettó 17.1M » (prix net affiché = voiture vendue avec TVA) ; jamais « nem áfás » / « áfamentes ». */
export const hgVat = (text: string | null | undefined): boolean => {
  const s = hgFold(text);
  if (/nem afa|afa ?-?mentes/.test(s)) return false;
  return /(^|[^a-z])afa-?a?s([^a-z]|$)|afa-? ?visszaig|\+\s*(\d{1,2}\s*%\s*)?afa|(^|[^a-z])netto([^a-z]|$)/.test(s);
};
/** Statut d'une annonce hongroise : « Eladva » / « Elkelt » (vendue), « Foglalt » / « Lefoglalva » (réservée), « Gyártás
 *  alatt » / « Szállítás alatt » / « Beérkezés alatt » (pas encore livrée) ; mots entiers (jamais « foglaltak »). */
const hgStatus = (text: string | null | undefined, price: number | null): DealerVehicleStatus | null => {
  const s = hgFold(text);
  if (/(^|[^a-z])(eladva|elkelt)([^a-z]|$)/.test(s)) return 'sold';
  if (/(^|[^a-z])(foglalt|lefoglalva|lefoglalt)([^a-z]|$)/.test(s)) return 'reserved';
  if (/gyartas alatt|szallitas alatt|beerkezes alatt/.test(s)) return 'expected';
  return price == null ? 'price_on_request' : null;
};
const HG_BRANDS: Record<string, string> = {
  'MERCEDES-BENZ': 'Mercedes-Benz', 'MERCEDES BENZ': 'Mercedes-Benz', 'MERCEDES-AMG': 'Mercedes-AMG', 'MERCEDES-MAYBACH': 'Mercedes-Maybach',
  VOLKSWAGEN: 'Volkswagen', VW: 'Volkswagen', SKODA: 'Škoda', 'ŠKODA': 'Škoda', KIA: 'Kia', 'LAND ROVER': 'Land Rover', 'ALFA ROMEO': 'Alfa Romeo',
  CITROEN: 'Citroën', 'CITROËN': 'Citroën', SSANGYONG: 'SsangYong', MINI: 'MINI', SEAT: 'SEAT', CUPRA: 'CUPRA', BMW: 'BMW', BYD: 'BYD', MG: 'MG',
  KGM: 'KGM', DS: 'DS', DFSK: 'DFSK', LEXUS: 'Lexus', 'MERCEDES': 'Mercedes-Benz',
};
/** Marque lisible : « MERCEDES-BENZ » → « Mercedes-Benz », « OPEL » → « Opel », « BMW » reste « BMW », « Kia » inchangé. */
export const hgBrand = (b: string | null | undefined): string | null => {
  const s = String(b ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const k = s.toUpperCase();
  if (HG_BRANDS[k]) return HG_BRANDS[k];
  if (s !== k) return s;
  return s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_: string, a: string, c: string) => a + c.toUpperCase());
};
/** Puissance : « 225 kW, 306 LE », « 476LE (350 KW) » → chevaux (LE = lóerő) ; sinon les kW. */
const hgPower = (t: string | null | undefined): number | null => num(String(t ?? '').match(/(\d{2,4})\s*LE\b/)?.[1]) ?? powerFromText(t);
/** Adresse « slug » d'une désignation (« SUZUKI SX4 1.5 GLX » → « suzuki-sx4-1-5-glx »). */
const hgSlug = (s: string): string => hgFold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/**
 * FICHE « EXPORT HASZNALTAUTO » (19/11) : les sites de groupes hongrois reprennent les annonces de hasznaltauto.hu et
 * affichent, sur la fiche, des paires libellé / valeur (JP Auto <td>Km. óra állás:</td><td>23 587 km</td> ; MBM et Leier
 * « Km. óra állás | 390 000 km », « Sebességváltó | Automata (9 fokozatú tiptronic) sebességváltó » ; Petrányi « Futott
 * km-ek | 120.261 km », « Váltó | Manuális », « Meghajtás | Benzin » ; JP Auto neuves « Futott km: | 45489 »,
 * « Sebesség váltó: | automata », « Üzembehelyezés: | 2022.11.11 » ; « Alvázszám » = VIN). Première occurrence de chaque
 * libellé (les menus n'en contiennent pas). Rend km, boîte, énergie, année et VIN (le VIN n'est enregistré que si le noyau
 * le prend : voir la retouche 6 de l'intégration).
 */
export function readHgSpecDetail(html: string): DetailFields & { vin?: string | null } {
  const tokens = htmlTokens(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, ' '));
  const spec = new Map<string, string>();
  for (let i = 0; i + 1 < tokens.length; i++) {
    const k = hgFold(tokens[i]).replace(/[:\s]+$/, '');
    if (k.length <= 40 && !spec.has(k)) spec.set(k, tokens[i + 1].trim());
  }
  const get = (...keys: string[]): string | null => keys.map((k) => spec.get(k)).find((v) => v != null && v !== '' && v !== '-') ?? null;
  const kmTxt = get('km. ora allas', 'km ora allas', 'futott km-ek', 'futott km', 'futott', 'kilometerora allas', 'futasteljesitmeny');
  const fuel = get('uzemanyag', 'meghajtas');
  const vin = (get('alvazszam', 'alvazszam (vin)', 'vin', 'vin szam') ?? '').replace(/\s/g, '').toUpperCase();
  return {
    km: kmTxt && /\d/.test(kmTxt) && !/^\d{4}[./]/.test(kmTxt) ? num(kmTxt.replace(/\D/g, '')) : null,
    gearbox: hgGear(get('sebessegvalto', 'sebesseg valto', 'valto', 'valto tipusa')),
    fuel: fuel && fuelFamily(fuel) ? fuel : null,
    year: yearOf(get('gyartasi ev', 'evjarat', 'elso forgalomba helyezes', 'elso forgalomba helyezes datuma', 'forgalomba helyezes', 'uzembehelyezes')),
    vin: /^[A-HJ-NPR-Z0-9]{17}$/.test(vin) ? vin : null,
  };
}

// ── jpauto (JP Auto = Jász-Plasztik Autócentrum Kft. : Mercedes-Benz, Kia, Suzuki, Mazda, BYD ; 19/11 nuit) — deux vitrines
//    rendues serveur, sans clé :
//    • OCCASIONS d'un site : « /hasznalt-auto/hasznaltautok-<ville> » (budapest = Fót M0-M3, jaszbereny, nyiregyhaza,
//      veszprem, eger, kecskemet), toutes marques, tableau de 10 lignes par page « ?page=N » (au-delà de la dernière page
//      le site rend la page 1 : arrêt sur le total « Találatok száma: N » et sur une page sans nouveauté). Ligne : titre
//      (annonce reprise de hasznaltauto : son code « hirdeteskod » est l'identifiant), prix (et prix promo), 1re
//      immatriculation AAAA/MM, puissance, énergie ; « Nettó: … Ft » dans le titre = TVA récupérable. Km, boîte et VIN
//      sont sur la fiche « ?hirdeteskod=<code> » (DETAIL_READERS ; VIN : retouche 6).
//    • NEUVES / DÉMONSTRATION d'une marque sur un site : « /auto-kereso/?marka=<kia|mercedes-benz…>&telephely=<services
//      du site> » (le service de la marque : « veszprem-kia-ertekesites », « budapest-mercedes-benz-szemelygepjarmu-
//      ertekesites|budapest-mercedes-benz-transzporter-ertekesites » ; un service d'une autre marque rend 0 ; ADRESSE COURTE :
//      au-delà d'environ 225 caractères le serveur répond HTTP 502), cartes de 24, pages « /auto-kereso//page/N?… », total
//      « Összesen: N db autó ».
//      Carte : désignation, puissance, état (Új / Rendszámos bemutató autó), km, énergie, boîte, prix (barré + remisé),
//      « ÁFA-ÁS ». Année : seulement sur la fiche des démos (« Üzembehelyezés ») ; une neuve « Legkorábban átvehető :
//      3 hónap múlva » (à commander) n'en a pas → non lue (sinon relue chaque nuit). Un telephely inconnu du moteur rend
//      « 0 db autó » SANS lieu dans les filtres affichés (« Szűrők ») : refus ; une « marka » ignorée : refus aussi.
//      Sans telephely : refus (tout le groupe n'est pas une concession). Paramètre du LECTEUR « sans_occasions=1 » : les
//      voitures que le site publie AUSSI dans sa page des occasions (démos et neuves reprises de hasznaltauto, autre
//      identifiant) sont écartées, pour la fiche dont la vitrine 1 est cette page (sinon comptées deux fois).
//    • Politesse : 1 s entre deux requêtes (site lent ; une erreur 500 / 502 / 504 passagère → deux reprises) ; la page
//      des occasions lue en vitrine 1 est gardée 30 min pour « sans_occasions » (pas relue).
const JP_USED_PER = 10;
const JP_NEW_PER = 24;
const JP_CITY: Record<string, string> = { budapest: 'Fót (Budapest M0-M3)', jaszbereny: 'Jászberény', nyiregyhaza: 'Nyíregyháza', veszprem: 'Veszprém', eger: 'Eger', kecskemet: 'Kecskemét', solymar: 'Solymár' };
export const jpUsedDeclared = (html: string): number | null => num(html.match(/Találatok száma:\s*(\d+)/)?.[1]);
export const jpNewDeclared = (html: string): number | null => num(html.match(/Összesen:\s*(\d+)\s*db autó/)?.[1]);
export function parseJpUsedRows(html: string, city: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  const table = html.match(/<table class="lista">([\s\S]*?)<\/table>/)?.[1] ?? '';
  for (const row of table.split(/<tr\b/).slice(1)) {
    const href = row.match(/<a href="([^"]*[?&](?:amp;)?hirdeteskod=(\d+))"/);
    if (!href) continue;
    const td = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
    const title = htmlText(td[2] ?? '');
    const list = hgPrice(htmlText(td[3] ?? '')), promo = hgPrice(htmlText(td[4] ?? ''));
    const price = promo.price ?? list.price;
    const reg = htmlText(td[5] ?? '');
    const sp = splitTitle(title);
    const brand = hgBrand(sp.brand);
    const named = brand && sp.brand ? `${brand}${title.slice(sp.brand.length)}` : title;
    const fuel = hgFuel(htmlText(td[7] ?? ''), title);
    const vat = hgVat(title) || list.net || promo.net;
    out.push({
      external_id: href[2], url: unesc(href[1]), title: vat ? `${named} · TVA récupérable` : named, brand, model: sp.model,
      price, currency: 'HUF', km: null, year: yearOf(reg), fuel, gearbox: hgGearTitle(title) ?? hgEvGear(fuel), plate: null, vin: null,
      body: [reg ? `1re immatriculation ${reg}` : null, promo.price != null && list.price != null && list.price > promo.price ? `prix barré ${list.price} Ft` : null].filter(Boolean).join(' · ') || null,
      image: row.match(/<img src="([^"]+)"/)?.[1] ?? null, listed_at: null, status: hgStatus(title, price),
      power_ch: hgPower(htmlText(td[6] ?? '')), location: `JP Auto ${JP_CITY[city] ?? city}`,
    });
  }
  return out;
}
export function parseJpNewCards(html: string, brand: string | null, location: string | null): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.split('<div class="product-item-row" data-url="').slice(1)) {
    const url = unesc(part.slice(0, part.indexOf('"')));
    const id = url.replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop() ?? '';
    if (!/^https?:\/\//.test(url) || !id) continue;
    // « ÚJ KIA PV5 … », « KIA K4 SW … », « Mercedes-Benz T-osztály … » : « Új » et la marque répétée ôtés (la marque est en tête).
    let name = htmlText(part.match(/<div class="name"><a[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? '').replace(/^új\s+/i, '');
    if (brand && hgFold(name).startsWith(`${hgFold(brand)} `)) name = name.slice(brand.length + 1).trim();
    const attr = new Map<string, string>();
    for (const m of part.matchAll(/icon-([a-z]+)\.svg"><\/span><span class="val">([^<]*)<\/span>/g)) attr.set(m[1], htmlText(m[2]));
    const box = part.match(/<div class="price">([\s\S]*?)<\/div>/)?.[1] ?? '';
    const strike = box.match(/<span class="strikeout">([\s\S]*?)<\/span>\s*<\/span>/);
    const old = hgPrice(htmlText(strike?.[1] ?? ''));
    const p = hgPrice(htmlText(strike ? box.replace(strike[0], ' ') : box));
    const state = attr.get('allapot') ?? '';
    const isNew = /^új$/i.test(state.trim());
    const fuel = hgFuel(attr.get('uzemanyag'), name);
    const kmTxt = attr.get('km') ?? '';
    const base = [brand, name].filter(Boolean).join(' ');
    const vat = hgVat(name) || p.net;
    out.push({
      external_id: id, url, title: vat ? `${base} · TVA récupérable` : base, brand, model: splitTitle(base).model, price: p.price, currency: 'HUF',
      // Année : non publiée sur la carte ; l'année-modèle « MY26 » de la désignation Kia, quand elle y est (19/11).
      km: /\d/.test(kmTxt) ? num(kmTxt.replace(/\D/g, '')) : isNew ? 0 : null, year: (() => { const y = num(name.match(/\bMY ?(\d{2})\b/i)?.[1]); return y != null ? 2000 + y : null; })(), fuel,
      gearbox: hgGear(attr.get('sebessegvalto')) ?? hgGearTitle(name) ?? hgEvGear(fuel), plate: null, vin: null,
      body: [isNew ? 'neuve en stock' : /bemutat/i.test(state) ? 'démonstration immatriculée' : state || null,
        old.price != null && p.price != null && old.price > p.price ? `prix catalogue ${old.price} Ft` : null].filter(Boolean).join(' · ') || null,
      image: part.match(/<img class="first"[^>]*src="([^"]+)"/)?.[1] ?? null, listed_at: null, status: hgStatus(name, p.price),
      power_ch: hgPower(attr.get('teherbiras')), location,
    });
  }
  return out;
}
/** GET poli pour jpauto.hu : 1 s entre deux requêtes (site lent) ; HTTP 500 / 502 / 504 ou connexion coupée → deux
 *  reprises (5 s puis 15 s) avant de renoncer. (Un 502 SYSTÉMATIQUE vient d'une adresse trop longue : voir plus bas.) */
const JP_DELAY_MS = 1000;
async function jpGet(url: string): Promise<{ status: number; text: string }> {
  for (let i = 0; ; i++) {
    await sleep(i === 0 ? JP_DELAY_MS : i === 1 ? 5000 : 15000);
    try {
      const r = await getTextPatient(url);
      if (![500, 502, 504].includes(r.status) || i >= 2) return r;
    } catch (e) { if (i >= 2) throw e; }
  }
}
/** Pages des occasions déjà lues (30 min) : la vitrine 2 « sans_occasions=1 » d'une fiche relit la page de sa vitrine 1. */
const jpUsedCache = new Map<string, { at: number; vehicles: DealerVehicle[]; declared: number | null }>();
/** Page des occasions d'un site JP Auto, toutes ses pages (« ?page=N » ; au-delà de la dernière, le site rend la page 1). */
async function readJpUsedList(url: string, city: string, firstHtml: string | null, warnings: string[], fromCache = false): Promise<{ vehicles: DealerVehicle[]; declared: number | null; pages: number; ok: boolean }> {
  const key = `${new URL(url).hostname.replace(/^www\./, '')}/${city}`;
  const cacheable = !new URL(url).searchParams.has('filter');          // page filtrée par marque : jamais en cache
  const hit = jpUsedCache.get(key);
  if (fromCache && cacheable && hit && Date.now() - hit.at < 30 * 60_000) return { vehicles: hit.vehicles, declared: hit.declared, pages: 0, ok: true };
  const byId = new Map<string, DealerVehicle>();
  let pages = 0, ok = true;
  let declared: number | null = firstHtml != null ? jpUsedDeclared(firstHtml) : null;
  let last = declared != null ? Math.ceil(declared / JP_USED_PER) : 1;
  for (let p = 1; p <= Math.min(Math.max(last, 1), 80); p++) {
    let html = p === 1 && firstHtml != null && !new URL(url).searchParams.has('page') ? firstHtml : null;
    if (html == null) {
      const r = await jpGet(p === 1 ? url : withParam(url, 'page', String(p)));
      if (r.status !== 200) { warnings.push(`occasions ${city}, page ${p} : HTTP ${r.status}`); ok = false; break; }
      html = r.text;
      if (declared == null) { declared = jpUsedDeclared(html); last = declared != null ? Math.ceil(declared / JP_USED_PER) : 1; }
    }
    pages++;
    let added = 0;
    for (const v of parseJpUsedRows(html, city)) if (!byId.has(v.external_id)) { byId.set(v.external_id, v); added++; }
    if (added === 0) break;                           // au-delà de la dernière page, le site rend la page 1
  }
  const vehicles = [...byId.values()];
  if (ok && cacheable && (declared == null || vehicles.length >= declared)) jpUsedCache.set(key, { at: Date.now(), vehicles, declared });
  return { vehicles, declared, pages, ok };
}
/** Premier mot de MODÈLE d'une désignation (« AMG EQE 43 4MATIC » → « eqe », « KIA K4 SW » → « k4 », « EGYEDI ÁRAS-NIRO » → « niro »). */
const JP_STOP = new Set(['kia', 'mercedes', 'benz', 'amg', 'maybach', 'uj', 'egyedi', 'aras', 'akcios', 'jp', 'auto', 'suzuki', 'mazda', 'byd', 'the', 'new']);
const jpCore = (t: string): string | null => hgFold(t).split(/[^a-z0-9+]+/).find((w) => !!w && /[a-z]/.test(w) && !JP_STOP.has(w)) ?? null;
async function scrapeJpAuto(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const warnings: string[] = [];
  const byId = new Map<string, DealerVehicle>();
  let pages = 0;
  const city = u.pathname.match(/\/hasznalt-auto\/hasznaltautok-([a-z-]+)/)?.[1];
  if (city) {
    const r = await readJpUsedList(url, city, firstHtml, warnings);
    if (r.declared != null && r.vehicles.length < r.declared) warnings.push(`${r.vehicles.length} voiture(s) lue(s) pour ${r.declared} annoncée(s)`);
    warnings.push('km, boîte (et VIN) des occasions : fiche « ?hirdeteskod= » (DETAIL_READERS)');
    return { provider: 'jpauto', total: r.declared ?? r.vehicles.length, declared: r.declared, vehicles: r.vehicles, pages: r.pages, warnings };
  }
  if (!/^\/auto-kereso\/?$/.test(u.pathname)) throw new Error('adresse JP Auto non reconnue (attendu : …/hasznalt-auto/hasznaltautok-<ville> ou …/auto-kereso/?marka=<marque>&telephely=<site>)');
  const telephely = u.searchParams.get('telephely');
  if (!telephely) throw new Error('adresse JP Auto « auto-kereso » sans telephely (attendu : …/auto-kereso/?marka=<marque>&telephely=<site>) : le stock de tout le groupe n\'est pas la vitrine d\'une concession');
  // ADRESSE COURTE (19/11) : au-delà d'environ 225 caractères, le serveur répond HTTP 502 (« telephely » de 4 services de
  // Fót + « sans_occasions=1 », ou « %7C » au lieu de « | », ou « &sorrend= ») — prendre le service de la marque
  // (« budapest-kia-ertekesites », « veszprem-mercedes-benz-ertekesites »), pas la valeur « ville » à 4 services.
  if (url.length > 215) warnings.push(`adresse de ${url.length} caractères : jpauto.hu répond HTTP 502 au-delà d'environ 225 — raccourcir « telephely » au service de la marque`);
  // Filtres appliqués par le site (« Szűrők ») : une marque qu'il ignorerait rendrait toutes les marques du site.
  const chips = [...firstHtml.matchAll(/<div class="selected-item">[\s\S]*?<\/a>([^<]+)<\/div>/g)].map((m) => htmlText(m[1]));
  const marka = u.searchParams.get('marka');
  const squash = (s: string) => hgFold(s).replace(/[\s-]/g, '');
  const brandChip = marka ? chips.find((c) => squash(c) === squash(marka)) : undefined;
  if (marka && !brandChip) throw new Error(`filtre « marka=${marka} » non appliqué par jpauto.hu (filtres affichés : ${chips.join(', ') || 'aucun'}) : la page mêlerait les marques`);
  // Un telephely inconnu du moteur (faute de frappe, service renommé, Solymár) rend « 0 db autó » SANS lieu dans les
  // filtres affichés : jamais un stock vide (tout serait marqué vendu) → refus.
  const placeChip = chips.find((c) => c !== brandChip);
  if (!placeChip) throw new Error(`telephely « ${telephely} » inconnu du moteur de jpauto.hu (aucun lieu dans les filtres affichés : ${chips.join(', ') || 'aucun'}) — prendre le service de la marque du site (ex. « veszprem-kia-ertekesites », « jaszbereny-mercedes-benz-ertekesites »)`);
  const brand = brandChip ? hgBrand(brandChip) : null;
  const cityKey = telephely.split(/[|,]/)[0].split('-')[0];
  const location = `JP Auto ${JP_CITY[cityKey] ?? placeChip}`;
  let declared = jpNewDeclared(firstHtml);
  let cardsSeen = 0, complete = false;
  const readAll = async (extra: string): Promise<void> => {
    const last = Math.min(Math.max(Math.ceil((declared ?? JP_NEW_PER) / JP_NEW_PER), 1), 40);
    for (let p = 1; p <= last; p++) {
      let html = p === 1 && !extra ? firstHtml : null;
      if (html == null) {
        const q = new URLSearchParams(u.search);
        q.delete('sans_occasions');                                   // paramètre du lecteur : jamais envoyé au site
        if (extra) q.set('sorrend', extra);
        // « | » EN CLAIR, comme les liens du site : « %7C » allonge l'adresse de 2 caractères par séparateur, et le serveur
        // répond HTTP 502 au-delà d'environ 225 caractères (19/11 : page 2 de Fót à 229 caractères refusée, à 223 servie).
        const qs = q.toString().replace(/%7C/gi, '|');
        const r = await jpGet(p === 1 ? `${u.origin}/auto-kereso/?${qs}` : `${u.origin}/auto-kereso//page/${p}?${qs}`);
        if (r.status !== 200) { warnings.push(`page ${p}${extra ? ` (tri ${extra})` : ''} : HTTP ${r.status}`); return; }
        html = r.text;
      }
      pages++;
      const cards = parseJpNewCards(html, brand, location);
      if (!extra) cardsSeen += cards.length;
      let added = 0;
      for (const v of cards) if (!byId.has(v.external_id)) { byId.set(v.external_id, v); added++; }
      if (!extra && p === last) complete = true;
      if (cards.length === 0 || (declared != null && byId.size >= declared)) { if (!extra) complete = true; return; }
      if (added === 0 && p > 1) return;
    }
  };
  await readAll('');
  // ANNONCE EN DOUBLE (19/11, Kia Eger : « Sportage … többféle színből » publiée deux fois sous la même adresse, 41 annoncées
  // pour 40 voitures) : toutes les pages lues sans manque → le total du site moins ses doublons.
  if (complete && declared != null && byId.size < declared && cardsSeen >= declared) {
    warnings.push(`${declared - byId.size} annonce(s) publiée(s) deux fois sous la même adresse : comptée(s) une fois`);
    declared = byId.size;
  }
  // Des voitures glissent d'une page à l'autre pendant la lecture (tri « népszerű ») : il en manque → second tri (prix), réunis.
  if (declared != null && byId.size < declared) await readAll('arnovekvo');
  // DÉMOS ET NEUVES AUSSI DANS LA PAGE DES OCCASIONS (19/11 : le site republie une partie de son stock sur hasznaltauto,
  // donc dans « /hasznalt-auto/hasznaltautok-<ville> » — 14 voitures sur 104 à Fót, 15 Kia sur 42 à Kecskemét, sous un
  // autre identifiant). Avec « sans_occasions=1 » (fiche dont la vitrine 1 est cette page des occasions), la page est relue
  // et chaque voiture qui y figure (même marque, même prix au forint, même mot de modèle ; une pour une) est écartée ici :
  // jamais comptée deux fois, jamais deux « ventes » pour une. Page des occasions illisible : rien d'écarté (dit).
  if (u.searchParams.get('sans_occasions') === '1') {
    const usedUrl = `${u.origin}/hasznalt-auto/hasznaltautok-${cityKey}`;
    const used = await readJpUsedList(usedUrl, cityKey, null, warnings, true);
    pages += used.pages;
    if (!used.ok || (used.declared != null && used.vehicles.length < used.declared)) warnings.push(`page des occasions ${cityKey} incomplète : aucun doublon écarté`);
    else {
      const pool = [...used.vehicles];
      let dropped = 0;
      for (const [id, v] of [...byId]) {
        const core = jpCore(v.title);
        const i = pool.findIndex((o) => v.price != null && o.price === v.price && o.brand === v.brand && !!core && hgFold(o.title).split(/[^a-z0-9+]+/).includes(core));
        if (i < 0) continue;
        pool.splice(i, 1); byId.delete(id); dropped++;
      }
      if (dropped) { warnings.push(`${dropped} voiture(s) aussi publiée(s) dans les occasions de ${cityKey} (vitrine 1) : écartée(s) ici`); if (declared != null) declared = Math.max(0, declared - dropped); }
    }
  }
  const vehicles = [...byId.values()];
  if (declared != null && vehicles.length < declared) warnings.push(`${vehicles.length} voiture(s) lue(s) pour ${declared} annoncée(s)`);
  return { provider: 'jpauto', total: declared ?? vehicles.length, declared, vehicles, pages, warnings };
}

// ── fwcars (Autentik / Hedin Automotive — Győr Mérföldkő, Sopron Orientik, Tatabánya, Mosonmagyaróvár, Csorna ; site de
//    Feki Webstudio, 19/11 nuit) : TOUT le stock du groupe est dans la page, en JSON (« window.FW = window.FWS =
//    window.FekiWebstudio = {"cars":[…]} ») : « /hu/hasznaltautok » (occasions, 173 le 18/11) et « /hu/szalonautok »
//    (neuves et voitures de salon, 270). Une requête par vitrine, sans clé (le jeton CSRF de la page n'est pas lu).
//    Concession = paramètres du LECTEUR (le site les ignore) : « site=<ville> » (mot entier du lieu de la voiture :
//    gyor, sopron, tatabanya, mosonmagyarovar, csorna — « gyor » ne prend pas « Győri út », l'adresse de Sopron et de
//    Tatabánya) et, au besoin, « marque=<kia|mercedes-benz,…> ». Sans « site » sur une page à plusieurs lieux : refus ;
//    aucune voiture au lieu demandé : refus (lieu renommé ? jamais un stock vide) ; des voitures au lieu mais aucune de la
//    marque : vrai zéro.
//    Chaque voiture (annonce reprise de hasznaltauto, son code = identifiant) : marque, modèle, version, 1re
//    immatriculation, km, énergie, boîte, puissance, couleur, état, documents, prix TTC (promo) ; « ÁFA visszaigényelhető »
//    dans les équipements = TVA récupérable. Pas de VIN ni de date de mise en ligne. Voitures sans lieu (FlashRent) :
//    comptées nulle part.
type FwCar = {
  id?: number | string; category?: string | null; brand?: string | null; model?: string | null; type?: string | null; subtitle?: string | null;
  make?: string | null; year?: string | null; date?: string | null; km?: string | null; action?: boolean | null; price?: number | string | null;
  price_huf?: number | string | null; currency?: string | null; link?: string | null; cover?: string | null; images?: string[] | null;
  fuel?: string | null; transmission?: string | null; power?: string | null; site?: string | null; status?: string | null; color?: string | null;
  paper?: string | null; normal?: string | null; extra?: string | null; base?: string | null; description?: string | null;
};
/** Voitures de la page (« … = {"cars":[…], …} ») ; null si la liste est absente ou illisible. */
export function fwCarsOf(html: string): FwCar[] | null {
  const i = html.search(/window\.FW(?:S)?\s*=\s*(?:window\.\w+\s*=\s*)*\{"cars":\[/);
  if (i < 0) return null;
  const obj = jsonObjectAt(html, html.indexOf('{"cars":[', i)) as { cars?: FwCar[] } | null;
  return Array.isArray(obj?.cars) ? obj!.cars! : null;
}
export function fwCarToVehicle(c: FwCar): DealerVehicle | null {
  if (c.id == null) return null;
  const brand = hgBrand(c.brand);
  const version = String(c.type ?? c.subtitle ?? '').trim();
  const base = [brand, version].filter(Boolean).join(' ');
  const price = priceOrNull(c.currency && c.currency.toUpperCase() !== 'HUF' ? c.price_huf : c.price);
  const vat = hgVat([version, c.normal, c.extra, c.description].filter(Boolean).join(' , '));
  const fuel = hgFuel(c.fuel, version);
  const kmTxt = String(c.km ?? '');
  return {
    external_id: String(c.id), url: c.link ?? null, title: vat ? `${base} · TVA récupérable` : base, brand,
    model: String(c.model ?? '').replace(/\+/g, ' ').trim() || splitTitle(base).model, price, currency: 'HUF',
    km: /\d/.test(kmTxt) ? num(kmTxt.replace(/\D/g, '')) : null, year: yearOf(c.year ?? c.date), fuel,
    gearbox: hgGear(c.transmission) ?? hgGearTitle(version) ?? hgEvGear(fuel), plate: null, vin: null,
    body: [c.make, c.color, c.status, c.paper, c.category && !/^személyautó$/i.test(c.category) ? c.category : null, c.action ? 'prix promotionnel' : null].filter(Boolean).join(' · ') || null,
    image: c.cover ?? c.images?.[0] ?? null, listed_at: null, status: hgStatus(c.description, price),
    power_ch: hgPower(c.power), location: (c.site ?? '').trim() || null,
  };
}
async function scrapeFwCars(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const cars = fwCarsOf(firstHtml);
  if (!cars) throw new Error('page Feki Webstudio sans liste « cars » lisible (format changé ?) — rien n\'a été lu');
  const list = (k: string) => (u.searchParams.get(k) ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const sites = list('site');
  const brands = list('marque').map((b) => hgFold(b).replace(/[\s-]/g, ''));
  const places = [...new Set(cars.map((c) => (c.site ?? '').trim()).filter(Boolean))];
  if (!sites.length && places.length > 1) throw new Error(`vitrine de groupe (${places.length} lieux : ${places.slice(0, 6).join(' ; ')}) : ajouter « ?site=<ville> » (ex. site=gyor) à l'adresse de la fiche`);
  const keep = cars.filter((c) => (!sites.length || sites.some((s) => hgHasWord(c.site, s)))
    && (!brands.length || brands.some((b) => hgFold(c.brand).replace(/[\s-]/g, '').startsWith(b))));
  const vehicles = keep.map(fwCarToVehicle).filter((v): v is DealerVehicle => !!v);
  const warnings: string[] = [];
  // AUCUNE VOITURE au lieu demandé alors que la page en a : lieu renommé ou paramètre faux — jamais un « stock vide » (tout
  // serait marqué vendu) : refus, rien n'est écrit (en vitrine 2, ses voitures du relevé précédent sont gardées). Le lieu a
  // des voitures mais aucune de la marque demandée : vrai zéro pour cette marque.
  if (vehicles.length === 0 && cars.length > 0) {
    const atPlace = sites.length ? cars.filter((c) => sites.some((s) => hgHasWord(c.site, s))).length : cars.length;
    if (atPlace === 0) throw new Error(`aucune voiture au lieu « ${sites.join(',')} » parmi ${cars.length} (lieux de la page : ${places.join(' ; ')}) : paramètre site= faux ou lieu renommé — relevé abandonné (rien marqué disparu)`);
    warnings.push(`aucune voiture ${brands.join(',')} au lieu « ${sites.join(',') || 'page'} » (${atPlace} voiture(s) d'autres marques) : stock vide pour cette marque`);
    return { provider: 'fwcars', total: 0, declared: 0, vehicles: [], pages: 1, warnings };
  }
  const noPlace = cars.filter((c) => !(c.site ?? '').trim()).length;
  if (sites.length && noPlace) warnings.push(`${noPlace} voiture(s) du groupe sans lieu publié (FlashRent…) : comptées dans aucune concession`);
  return { provider: 'fwcars', total: vehicles.length, declared: vehicles.length, vehicles, pages: 1, warnings };
}

// ── mbmauto (MBM Auto, Mercedes-Benz Miskolc / Szirmabesenyő, 19/11 nuit) : « /oldal/keszlet-p5?categoryId=<2 autos | 4
//    utilitaires>&source=<0 occasions | 1 neuves> » ; la liste vient de l'appel AJAX public de la page « GET
//    /used-car-filter » (JSON : cartes HTML, filtres, pagination ; sans clé ni cookie, mais orderColumn / orderDirection
//    obligatoires — sans eux HTTP 500, vérifié le 19/11), 36 par page « pageNumber=N » ; total = somme des compteurs
//    « Osztály (N) » des filtres. Sans categoryId dans l'adresse : toutes les catégories de la page (autos + utilitaires).
//    Carte : 1re immatriculation (AAAA/MM) ou année, énergie, puissance, désignation (sans la marque : Mercedes-Benz),
//    prix (barré + actuel ; « +27% ÁFA » = hors taxe → TTC × 1,27, TVA récupérable), « Bérelhető » (aussi en location).
//    Km des occasions et boîte (quand la désignation ne dit pas 9G-TRONIC / 7G-DCT…) : fiche (DETAIL_READERS).
const MBM_PER = 36;
/** Total d'une catégorie : somme des compteurs « A-osztály (8) » du filtre des classes (106 = 36 + 36 + 34 le 18/11). */
export const mbmDeclared = (filtersHtml: string): number | null => {
  const sel = filtersHtml.match(/<select id="classCatU"[\s\S]*?<\/select>/)?.[0] ?? '';
  const counts = [...htmlText(sel).matchAll(/\((\d+)\)/g)].map((m) => Number(m[1]));
  return counts.length ? counts.reduce((a, b) => a + b, 0) : null;
};
export function parseMbmCards(html: string, origin: string, isNew: boolean, category: string | null): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.split('<div class="col-xl-4 col-md-6 mb-lg-4 mb-3">').slice(1)) {
    const href = part.match(/<a href="([^"]+)" class="vehicle-card[^"]*"/)?.[1];
    const id = href?.match(/-c(\d+)\/?$/)?.[1];
    if (!href || !id) continue;
    const badges = [...part.matchAll(/<span class="badge badge-pill[^"]*">([^<]*)<\/span>/g)].map((m) => htmlText(m[1]));
    const name = htmlText(part.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? '');
    const after = part.slice(part.indexOf('</h3>')).replace(/<span[^>]*line-through[^>]*>[\s\S]*?<\/span>/g, ' ');
    const p = hgPrice(htmlText(after.match(/<span class="ws-nowrap ff-title[^"]*">([\s\S]*?)<\/span>/)?.[1] ?? after));
    const old = hgPrice(htmlText(part.match(/<span[^>]*line-through[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? ''));
    const date = badges.find((b) => /^(19|20)\d{2}(\/\d{2})?$/.test(b)) ?? null;
    const fuel = hgFuel(badges.find((b) => fuelFamily(b) != null && !/kW|LE\b/.test(b)) ?? null, name);
    const other = /^(BMW|AUDI|VOLKSWAGEN|VW|ŠKODA|SKODA|TOYOTA|LEXUS|KIA|HYUNDAI|OPEL|FORD|RENAULT|DACIA|PEUGEOT|CITROËN|CITROEN|VOLVO|MAZDA|NISSAN|SUZUKI|PORSCHE|LAND ROVER|JAGUAR|TESLA|BYD|MG|SEAT|CUPRA|FIAT|JEEP|HONDA|MINI)\b/i.exec(name)?.[1];
    const brand = other ? hgBrand(other) : 'Mercedes-Benz';
    const base = other ? `${brand}${name.slice(other.length)}` : `Mercedes-Benz ${name}`;
    const vat = hgVat(name) || p.net;
    out.push({
      external_id: id, url: `${origin}${href.startsWith('/') ? href : `/${href}`}`, title: vat ? `${base} · TVA récupérable` : base, brand,
      model: splitTitle(base).model, price: p.price, currency: 'HUF', km: isNew ? 0 : null, year: yearOf(date), fuel,
      gearbox: hgGearTitle(name) ?? hgEvGear(fuel), plate: null, vin: null,
      body: [category, isNew ? 'neuve' : null, /class="rent-label/.test(part) ? 'aussi en location (MBM Rent)' : null,
        old.price != null && p.price != null && old.price > p.price ? `prix barré ${old.price} Ft` : null].filter(Boolean).join(' · ') || null,
      image: part.match(/<img src="([^"]+)"/)?.[1] ?? null, listed_at: null, status: hgStatus(name, p.price),
      power_ch: hgPower(badges.find((b) => /kW|LE\b/.test(b))), location: 'MBM Auto, Szirmabesenyő (Miskolc)',
    });
  }
  return out;
}
async function scrapeMbm(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const source = u.searchParams.get('source') ?? firstHtml.match(/<input[^>]*name="ha_source"[^>]*value="([01])"[^>]*checked/)?.[1] ?? null;
  if (source !== '0' && source !== '1') throw new Error('adresse MBM sans « source » (attendu : …/oldal/keszlet-p5?categoryId=2&source=0 pour les occasions, source=1 pour les neuves)');
  const catNames = new Map<string, string>();
  for (const m of firstHtml.matchAll(/data-cat-id="(\d+)"[\s\S]{0,600}?alt="([^"]*?) - [^"]*"/g)) if (!catNames.has(m[1])) catNames.set(m[1], htmlText(m[2]));
  const asked = u.searchParams.get('categoryId');
  const cats = asked ? [asked] : [...new Set([...firstHtml.matchAll(/data-cat-id="(\d+)"/g)].map((m) => m[1]))];
  if (!cats.length) cats.push(firstHtml.match(/id="firstCategory" value="(\d+)"/)?.[1] ?? '2');
  const warnings: string[] = [];
  const byId = new Map<string, DealerVehicle>();
  let pages = 0;
  let declared: number | null = 0;
  for (const cat of cats) {
    let catDeclared: number | null = null;
    let catRead = 0;
    // TRI PAR PRIX INSTABLE (19/11 : la voiture 5957 vue en page 1 ET en page 2, une autre jamais vue — 105 / 106) : il
    // en manque → seconde lecture en ordre inverse, réunie.
    for (const direction of ['asc', 'desc']) {
      if (direction === 'desc' && (catDeclared == null || catRead >= catDeclared)) break;
      for (let p = 1; p <= 40; p++) {
        await sleep(SITE_DELAY_MS);
        const r = await getTextPatient(`${u.origin}/used-car-filter?categoryId=${encodeURIComponent(cat)}&source=${source}&orderColumn=filter_price&orderDirection=${direction}&pageLimit=${MBM_PER}&pageNumber=${p}`,
          { headers: { accept: 'application/json', 'x-requested-with': 'XMLHttpRequest' } });
        let d: { usedCars?: string; usedCarFilters?: string } | null = null;
        try { d = r.status === 200 ? JSON.parse(r.text) : null; } catch { d = null; }
        // Première page d'une catégorie illisible : son total est inconnu → relevé abandonné (sinon ses voitures seraient
        // marquées disparues) ; une page suivante en échec → relevé partiel (total connu).
        if (!d) {
          if (p === 1 && direction === 'asc') throw new Error(`liste MBM (catégorie ${cat}) : ${r.status !== 200 ? `HTTP ${r.status}` : 'réponse illisible'} — relevé abandonné (rien marqué disparu)`);
          warnings.push(`liste MBM (catégorie ${cat}, ${direction}, page ${p}) : ${r.status !== 200 ? `HTTP ${r.status}` : 'réponse illisible'}`);
          break;
        }
        pages++;
        if (p === 1 && direction === 'asc') catDeclared = mbmDeclared(d.usedCarFilters ?? '');
        const cards = parseMbmCards(d.usedCars ?? '', u.origin, source === '1', catNames.get(cat) ?? null);
        let added = 0;
        for (const v of cards) if (!byId.has(v.external_id)) { byId.set(v.external_id, v); added++; }
        catRead += added;
        if (cards.length < MBM_PER || (catDeclared != null && catRead >= catDeclared)) break;
      }
    }
    // Compteurs absents alors que des voitures sont lues : total inconnu (jamais 0).
    declared = declared == null || (catDeclared == null && catRead > 0) ? null : declared + (catDeclared ?? 0);
    if (catDeclared != null && catRead < catDeclared) warnings.push(`catégorie ${catNames.get(cat) ?? cat} : ${catRead} voiture(s) lue(s) pour ${catDeclared} annoncée(s)`);
  }
  const vehicles = [...byId.values()];
  const noGear = vehicles.filter((v) => !v.gearbox).length;
  if (source === '0' || noGear) warnings.push(`fiches (DETAIL_READERS) : km des occasions${noGear ? `, boîte de ${noGear} voiture(s)` : ''}`);
  return { provider: 'mbmauto', total: declared ?? vehicles.length, declared, vehicles, pages, warnings };
}

// ── dunaauto (Duna Autó Zrt. — Óbuda Autóváros, Budakalász (centre des occasions), Szeged ; ~30 marques ; 19/11 nuit) :
//    Symfony + composant Stimulus « stock-search » : la page rend 10 (/hasznaltauto) ou 50 (/auto-kereso) cartes et le
//    total (« counter ») ; la suite vient de « POST /auto-kereso/load » (formulaire : filtres + offset + limit + order →
//    JSON { stocks: [{ listElem: carte HTML }] }, limit=100 accepté), le compte de « POST /auto-kereso/count-result »
//    ({ success, count }) — sans clé, sans cookie. PIÈGE (18/11) : une valeur de filtre inconnue (location=99, état absent
//    du formulaire) est ignorée par la PAGE, qui rend tout le stock (488) ; count-result répond alors { success: false }.
//    Le lecteur n'accepte donc que les valeurs du formulaire de la page, appliquées par elle (option « selected »),
//    vérifie le lieu, l'état et la marque de chaque carte, et refuse si plus de 10 % des cartes sortent du filtre.
//    Paramètre propre au LECTEUR (ignoré par le site) : « statuts=1,2 » (n° vehicleStatus du formulaire : 1 Új,
//    2 Teszt, 3 Használt, 4 Beérkezés alatt, 6 Raktáron) — lire neuves + démos d'une marque sans les occasions déjà lues
//    par la vitrine du groupe (/hasznaltauto). Carte : marque, désignation (« Áfás! »), état, année, km, boîte, lieu, prix
//    (« Listaár » barré ; « + ÁFA » = hors taxe → TTC). ÉNERGIE absente des cartes → une lecture par énergie du
//    formulaire (fuelType), réunie ; boîte manquante → une lecture par boîte (shiftType). Plaque : fiche seulement.
const DUNA_LIMIT = 100;
type DunaCard = { v: DealerVehicle; badge: string; brand: string; loc: string };
type DunaSelect = { options: Map<string, string>; selected: string | null };
/** Listes déroulantes du formulaire de la page (nom → options et valeur appliquée). */
export function dunaForm(html: string): Map<string, DunaSelect> {
  const out = new Map<string, DunaSelect>();
  for (const m of html.matchAll(/<select id="[^"]*" name="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    const options = new Map<string, string>();
    let selected: string | null = null;
    for (const o of m[2].matchAll(/<option value="([^"]*)"( selected="selected")?[^>]*>([^<]*)<\/option>/g)) { options.set(o[1], htmlText(o[3])); if (o[2]) selected = o[1]; }
    if (!out.has(m[1])) out.set(m[1], { options, selected });
  }
  return out;
}
export function parseDunaCards(html: string, origin: string): DunaCard[] {
  const out: DunaCard[] = [];
  for (const part of html.split('<div class="car-card" data-id="').slice(1)) {
    const id = part.match(/^(\d+)"/)?.[1];
    const href = part.match(/<a href="(\/keszlet\/[^"]+)"/)?.[1];
    if (!id || !href) continue;
    const brandTxt = htmlText(part.match(/<div class="full-name-box">\s*<small>([^<]*)<\/small>/)?.[1] ?? '');
    const name = htmlText(part.match(/<div class="full-name-box">[\s\S]*?<p>([\s\S]*?)<\/p>/)?.[1] ?? '');
    const badge = htmlText(part.match(/<span class="badge[^"]*">([\s\S]*?)<\/span>/)?.[1] ?? '');
    const props = new Map<string, string>();
    for (const m of part.matchAll(/<strong>([^<]+?)<\/strong>([\s\S]*?)<\/small>/g)) props.set(hgFold(m[1]).replace(/:$/, ''), htmlText(m[2]));
    const loc = htmlText(part.match(/class="location-info">([\s\S]*?)<\/span>/)?.[1] ?? '');
    const box = part.match(/<h5 class="price-box"[^>]*>([\s\S]*?)<\/h5>/)?.[1] ?? '';
    const p = hgPrice(htmlText(box.match(/<div class="final-price-box">([\s\S]*?)<\/div>/)?.[1] ?? box));
    const listPrice = hgPrice(htmlText(box.match(/<div class="list-price-box">\s*<small>([\s\S]*?)<\/small>/)?.[1] ?? ''));
    const brand = hgBrand(brandTxt);
    const base = [brand, name].filter(Boolean).join(' ');
    const vat = hgVat(name) || p.net;
    const isNew = /^új$/i.test(badge);
    const kmTxt = props.get('futott') ?? '';
    out.push({ v: {
      external_id: id, url: `${origin}${href}`, title: vat ? `${base} · TVA récupérable` : base, brand, model: splitTitle(base).model,
      price: p.price, currency: 'HUF', km: /\d/.test(kmTxt) ? num(kmTxt.replace(/\D/g, '')) : isNew ? 0 : null, year: yearOf(props.get('evjarat')),
      fuel: null, gearbox: hgGear(props.get('valto')) ?? hgGearTitle(name), plate: null, vin: null,
      body: [badge === 'Teszt' ? 'démonstration' : badge === 'Új' ? 'neuve' : null, listPrice.price != null && p.price != null && listPrice.price > p.price ? `prix catalogue ${listPrice.price} Ft` : null].filter(Boolean).join(' · ') || null,
      image: (() => { const s = part.match(/<img src="(\/uploads\/[^"]+)"/)?.[1]; return s ? `${origin}${s}` : null; })(), listed_at: null,
      status: hgStatus(`${badge} ${name}`, p.price), power_ch: powerFromText(name), location: loc || null,
    }, badge, brand: brandTxt, loc });
  }
  return out;
}
async function scrapeDunaAuto(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const form = dunaForm(firstHtml);
  const status = form.get('vehicleStatus'), place = form.get('location'), make = form.get('brand');
  if (!status) throw new Error('page Duna Autó sans formulaire de recherche lisible (vehicleStatus)');
  const filters: Record<string, string> = {};
  for (const [name, f] of form) if (f.selected && name !== 'order') filters[name] = f.selected;
  // Filtres de l'adresse : chaque valeur doit être une option du formulaire ET appliquée par la page. Une valeur inconnue
  // (location=99, 19/11) fait disparaître la liste « location » du formulaire et rend tout le stock (488, marque comprise).
  for (const [k, v] of u.searchParams) {
    if (!['location', 'brand', 'model', 'fuelType', 'vehicleStatus', 'shiftType', 'discountType', 'minimumPrice', 'maximumPrice'].includes(k)) continue;
    const f = form.get(k);
    if (!f || !f.options.has(v) || f.selected !== v) throw new Error(`filtre « ${k}=${v} » inconnu ou non appliqué par dunaauto.hu : la page l'ignore et rendrait tout le stock (piège vu le 18/11) — valeurs du formulaire : ${f ? [...f.options].filter(([x]) => x).map(([x, l]) => `${x} = ${l}`).join(', ') : `liste « ${k} » absente`}`);
  }
  const statuts = (u.searchParams.get('statuts') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const s of statuts) if (!status.options.has(s)) throw new Error(`statuts=${s} : état absent du formulaire de dunaauto.hu (${[...status.options].filter(([x]) => x).map(([x, l]) => `${x} = ${l}`).join(', ')})`);
  if (statuts.length) delete filters.vehicleStatus;
  const order = form.get('order')?.selected ?? '1';
  const groups: Array<Record<string, string>> = statuts.length ? statuts.map((s) => ({ ...filters, vehicleStatus: s })) : [filters];
  const warnings: string[] = [];
  let pages = 0;
  const post = async (path: string, fields: Record<string, string>) => {
    await sleep(SITE_DELAY_MS);
    return getTextPatient(`${u.origin}${path}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8', accept: 'application/json', 'x-requested-with': 'XMLHttpRequest' }, body: new URLSearchParams(fields).toString() });
  };
  const loadAll = async (fields: Record<string, string>): Promise<DunaCard[] | null> => {
    const cards: DunaCard[] = [];
    for (let offset = 0; offset < 5000; offset += DUNA_LIMIT) {
      const r = await post('/auto-kereso/load', { ...fields, order, limit: String(DUNA_LIMIT), offset: String(offset) });
      let d: { success?: boolean; stocks?: Array<{ listElem?: string }> } = {};
      try { d = JSON.parse(r.text); } catch { /* illisible */ }
      if (r.status !== 200 || !d.success) { warnings.push(`/auto-kereso/load (${new URLSearchParams(fields)}, décalage ${offset}) : ${r.status !== 200 ? `HTTP ${r.status}` : 'refusé'}`); return null; }
      pages++;
      for (const s of d.stocks ?? []) cards.push(...parseDunaCards(s.listElem ?? '', u.origin));
      if ((d.stocks ?? []).length < DUNA_LIMIT) break;
    }
    return cards;
  };
  // Total annoncé : le compteur de la page (ses filtres) ; par état demandé : count-result (refus = valeur inconnue).
  let declared: number | null = statuts.length ? 0 : num(firstHtml.match(/data-components--stock-search-target="counter"[^>]*>\s*(\d+)/)?.[1]);
  if (statuts.length) for (const g of groups) {
    const r = await post('/auto-kereso/count-result', g);
    let d: { success?: boolean; count?: number } = {};
    try { d = JSON.parse(r.text); } catch { /* illisible */ }
    if (r.status !== 200 || !d.success || typeof d.count !== 'number') throw new Error(`/auto-kereso/count-result (${new URLSearchParams(g)}) : ${r.status !== 200 ? `HTTP ${r.status}` : 'refusé'} — filtre non appliqué, relevé abandonné`);
    declared = (declared ?? 0) + d.count;
  }
  const label = (sel: DunaSelect | undefined, v: string | undefined) => (v && sel ? sel.options.get(v) ?? null : null);
  const byId = new Map<string, DunaCard>();
  let foreign = 0;
  for (const g of groups) {
    const cards = await loadAll(g);
    if (!cards) continue;                        // total annoncé connu : lecture partielle déclarée, rien marqué disparu
    const wantLoc = label(place, g.location), wantBrand = label(make, g.brand), wantState = label(status, g.vehicleStatus);
    for (const c of cards) {
      const ok = (!wantLoc || hgFold(c.loc) === hgFold(wantLoc)) && (!wantBrand || hgFold(c.brand) === hgFold(wantBrand))
        && (!wantState || !/^(új|teszt|használt)$/i.test(wantState) || hgFold(c.badge) === hgFold(wantState));
      if (!ok) { foreign++; continue; }
      if (!byId.has(c.v.external_id)) byId.set(c.v.external_id, c);
    }
  }
  if (foreign > 0) {
    if (foreign > 0.1 * (foreign + byId.size)) throw new Error(`${foreign} carte(s) hors du filtre demandé (lieu, marque ou état) sur ${foreign + byId.size} : filtre ignoré par le site — relevé abandonné (rien marqué disparu)`);
    warnings.push(`${foreign} carte(s) hors du filtre demandé écartée(s)`);
  }
  // ÉNERGIE (et boîte manquante) : une lecture par valeur du formulaire, sur les filtres de la vitrine (avec « statuts » :
  // lieu / marque, tous états — une lecture par énergie au lieu d'une par énergie et par état).
  const base: Record<string, string> = { ...filters };
  const passes = async (field: string, values: Array<[string, string]>, set: (c: DunaCard, label: string) => void) => {
    for (const [val, lab] of values) {
      const got = await loadAll({ ...base, [field]: val });
      if (!got) { warnings.push(`lecture « ${field}=${val} » échouée : ${lab} non attribué`); continue; }
      for (const c of got) { const own = byId.get(c.v.external_id); if (own) set(own, lab); }
    }
  };
  const all = [...byId.values()];
  if (all.length && !filters.fuelType && all.length <= 1500) {
    await passes('fuelType', [...(form.get('fuelType')?.options ?? [])].filter(([v]) => v), (c, lab) => { c.v.fuel = c.v.fuel ?? lab; });
  } else if (filters.fuelType) for (const c of all) c.v.fuel = label(form.get('fuelType'), filters.fuelType);
  if (all.some((c) => !c.v.gearbox) && !filters.shiftType && form.get('shiftType')) {
    await passes('shiftType', [...(form.get('shiftType')?.options ?? [])].filter(([v]) => v), (c, lab) => { c.v.gearbox = c.v.gearbox ?? hgGear(lab); });
  }
  const vehicles = all.map((c) => ({ ...c.v, fuel: hgFuel(c.v.fuel, c.v.title), gearbox: c.v.gearbox ?? hgEvGear(c.v.fuel) }));
  const noFuel = vehicles.filter((v) => !v.fuel).length;
  if (noFuel) warnings.push(`${noFuel} voiture(s) sans énergie (aucune lecture par énergie ne l'a rendue)`);
  if (declared != null && vehicles.length < declared) warnings.push(`${vehicles.length} voiture(s) lue(s) pour ${declared} annoncée(s)`);
  return { provider: 'dunaauto', total: declared ?? vehicles.length, declared, vehicles, pages, warnings };
}

// ── schiller (Schiller Autó Család, Budapest IV. Váci út 119/C — « Schiller Használtautó » ; neuves BYD, Geely, Škoda,
//    Toyota, Lexus ; 19/11 nuit) : site TanStack rendu côté client ; la liste vient de l'API tRPC publique que la page
//    appelle (adresse « API_URL » de la configuration de la page — une adresse, pas une clé) : GET <api>/carListing.public
//    .search?input={"json":{"condition":"USED"|"SHOWROOM","sort":…,"pagination":{"pageIndex":N,"pageSize":100}}} →
//    listings + pagination.total. « /hasznalt-autok/ » = occasions (USED, 163 le 18/11), « /uj-autok-keszletrol/ » =
//    neuves en stock (SHOWROOM, 119). Paramètre du lecteur « marka=<skoda|toyota|…> » (brandKey de l'API, vérifié sur
//    chaque annonce). Annonces reprises de hasznaltauto (« hexCode » = code d'annonce = identifiant). Chaque annonce :
//    marque, modèle, version, année, km, énergie, boîte, carrosserie, puissance (kW), prix (et prix remisé), TVA
//    (vatPercent = 27 → TVA récupérable). VIN, couleur, 1re immatriculation : fiche « /hasznalt-autok/<slug>-<code>/ ».
type SchillerListing = {
  id?: string; hexCode?: string | number; condition?: string; make?: string | null; model?: string | null; variant?: string | null;
  year?: number | null; mileageKm?: number | null; fuel?: string | null; transmission?: string | null; transmissionType?: string | null;
  bodyType?: string | null; powerKw?: number | null; price?: number | null; discountPrice?: number | null; vatPercent?: number | null;
  currency?: string | null; powertrain?: string | null; brandKey?: string | null; subtitle?: string | null; imageUrl?: string | null;
};
const SCHILLER_PATH: Record<string, string> = { USED: 'hasznalt-autok', SHOWROOM: 'uj-autok-keszletrol' };
const SCHILLER_POWERTRAIN: Record<string, string> = { PETROL: 'Benzin', DIESEL: 'Dízel', ELECTRIC: 'Elektromos', HYBRID: 'Hibrid', PHEV: 'Plug-in hibrid', PLUGIN_HYBRID: 'Plug-in hibrid', LPG: 'LPG/benzin', CNG: 'CNG' };
export function schillerToVehicle(it: SchillerListing, siteOrigin: string): DealerVehicle | null {
  if (it.hexCode == null || it.hexCode === '') return null;
  const brand = hgBrand(it.make);
  // « EGYÉB » (= autre : modèle absent de la liste de hasznaltauto) n'est pas un modèle : retiré de la désignation.
  const other = /^egy[ée]b$/i.test((it.model ?? '').trim());
  const variant = String(it.variant ?? it.model ?? '').trim().replace(/^egy[ée]b\s+/i, '');
  const base = [brand, variant].filter(Boolean).join(' ');
  const price = priceOrNull(it.discountPrice ?? it.price);
  const vat = (it.vatPercent ?? 0) > 0 || hgVat(variant);
  const fuel = hgFuel(it.fuel ?? SCHILLER_POWERTRAIN[(it.powertrain ?? '').toUpperCase()] ?? null, variant);
  const tt = (it.transmissionType ?? '').toUpperCase();
  const kw = num(it.powerKw);
  return {
    external_id: String(it.hexCode), url: `${siteOrigin}/${SCHILLER_PATH[it.condition ?? 'USED'] ?? 'hasznalt-autok'}/${hgSlug(`${it.make ?? ''} ${variant}`)}-${it.hexCode}/`,
    title: vat ? `${base} · TVA récupérable` : base, brand, model: (!other && (it.model ?? '').trim()) || splitTitle(base).model, price, currency: 'HUF',
    km: num(it.mileageKm) ?? (it.condition === 'SHOWROOM' ? 0 : null), year: num(it.year), fuel,
    gearbox: tt === 'MANUAL' ? 'Manuelle' : tt && tt !== 'UNKNOWN' ? 'Automatique' : hgGear(it.transmission) ?? hgGearTitle(variant) ?? hgEvGear(fuel),
    plate: null, vin: null,
    body: [it.bodyType, it.condition === 'SHOWROOM' ? 'neuve en stock' : null, it.discountPrice != null && it.price != null && it.price > it.discountPrice ? `prix barré ${it.price} Ft` : null].filter(Boolean).join(' · ') || null,
    image: it.imageUrl ?? null, listed_at: null, status: price == null ? 'price_on_request' : null,
    power_ch: kw != null ? Math.round(kw * 1.35962) : powerFromText(variant), location: it.condition === 'USED' ? 'Schiller Használtautó, Budapest IV. Váci út 119/C' : null,
  };
}
async function scrapeSchiller(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  // La LISTE seulement (« /hasznalt-autok/ », « /en/hasznalt-autok/ ») : une fiche « /hasznalt-autok/<slug>-<code>/ » ou
  // l'accueil (qui portent aussi la configuration de l'API) ne sont pas une vitrine.
  const condition = /^\/(?:[a-z]{2}\/)?uj-autok-keszletrol\/?$/.test(u.pathname) ? 'SHOWROOM' : /^\/(?:[a-z]{2}\/)?hasznalt-autok\/?$/.test(u.pathname) ? 'USED' : null;
  if (!condition) throw new Error('adresse Schiller qui n\'est pas une liste (attendu : https://schiller.hu/hasznalt-autok/ ou …/uj-autok-keszletrol/)');
  const api = firstHtml.match(/"API_URL":"(https:\/\/[^"]+\/api\/trpc)"/)?.[1] ?? `https://api.${u.hostname.replace(/^www\./, '')}/api/trpc`;
  const brandKey = (u.searchParams.get('marka') ?? '').trim().toLowerCase() || null;
  const warnings: string[] = [];
  const byId = new Map<string, DealerVehicle>();
  let declared: number | null = null;
  let pages = 0;
  const readAll = async (sort: string): Promise<void> => {
    for (let p = 0; p < 30; p++) {
      await sleep(SITE_DELAY_MS);
      const input = { json: { condition, sort, pagination: { pageIndex: p, pageSize: 100 }, ...(brandKey ? { brandKey } : {}) } };
      const r = await getTextPatient(`${api}/carListing.public.search?input=${encodeURIComponent(JSON.stringify(input))}`, { headers: { accept: 'application/json' } });
      if (r.status !== 200) { warnings.push(`API Schiller (${sort}, page ${p}) : HTTP ${r.status}`); return; }
      let d: { result?: { data?: { json?: { listings?: SchillerListing[]; pagination?: { total?: number } } } } };
      try { d = JSON.parse(r.text); } catch { warnings.push(`API Schiller (${sort}, page ${p}) : réponse illisible`); return; }
      pages++;
      const j = d.result?.data?.json;
      declared = declared ?? num(j?.pagination?.total);
      const list = j?.listings ?? [];
      for (const it of list) {
        if (brandKey && (it.brandKey ?? hgSlug(it.make ?? '')) !== brandKey) continue;   // filtre de marque vérifié
        const v = schillerToVehicle(it, u.origin);
        if (v && !byId.has(v.external_id)) byId.set(v.external_id, v);
      }
      if (list.length < 100 || (declared != null && byId.size >= declared)) return;
    }
  };
  await readAll('PRICE_ASC');
  if (declared != null && byId.size < declared) await readAll('CREATED_DESC');   // prix égaux qui glissent d'une page à l'autre
  const vehicles = [...byId.values()];
  if (declared === 0 && brandKey) { warnings.push(`aucune annonce pour marka=${brandKey} : marque inconnue de l'API ? — total laissé inconnu`); declared = null; }
  if (declared != null && vehicles.length < declared) warnings.push(`${vehicles.length} voiture(s) lue(s) pour ${declared} annoncée(s)`);
  return { provider: 'schiller', total: declared ?? vehicles.length, declared, vehicles, pages, warnings };
}

// ── petranyi (Petrányi Autó, Budapest : Kia Üllői út, Ford, Nissan, MG, BYD, Omoda / Jaecoo ; 19/11 nuit) : site maison
//    rendu serveur. Occasions « /kinalat/hasznalt-autok/?store=<n° du site> » (1052 = Üllői út, la concession Kia ;
//    1056 Kerepesi út, 1046 Budaörsi út, 1060 Mázsa tér), neuves en stock « /kinalat/keszlet/?store=<n°> » ou
//    « /kinalat/<marque>-keszlet/ » (kia-keszlet : tout le stock Kia du groupe, y compris « Gyártás alatt » / « Szállítás
//    alatt » = pas encore livrées). Pages « …/oldalN?… » (11 occasions, 12 ou 24 neuves par page). PAS DE TOTAL sur la
//    page (le compteur du filtre passe par une API à clé : interdite) → total = cartes de toutes les pages ; une page en
//    échec = relevé déclaré partiel. Un « store » inconnu rend 0 (vérifié) ; le lieu de chaque occasion est vérifié.
//    Carte : marque modèle, prix (barré à part ; « + ÁFA » = hors taxe → TTC), boîte, lieu, année, moteur + énergie,
//    garantie, étiquettes. Km des occasions : fiche (DETAIL_READERS).
export function parsePetranyiCards(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const m of html.matchAll(/<article class="vehicle-item vehicle-item--(used|new)">([\s\S]*?)<\/article>/g)) {
    const isNew = m[1] === 'new';
    const a = m[2];
    const link = a.match(/<h2>\s*<a href="([^"]+)">([\s\S]*?)<\/a>/);
    if (!link) continue;
    const href = link[1];
    const id = href.replace(/\/+$/, '').split('/').pop() ?? '';
    const name = htmlText(link[2]).replace(/^új\s+/i, '');            // « Új Kia Stonic Gold » : « Új » (neuve) n'est pas la marque
    const priceP = a.match(/<header class="header">[\s\S]*?<p>([\s\S]*?)<\/p>/)?.[1] ?? '';
    const p = hgPrice(htmlText(priceP.replace(/<del>[\s\S]*?<\/del>/g, ' ')));
    const old = hgPrice(htmlText(priceP.match(/<del>([\s\S]*?)<\/del>/)?.[1] ?? ''));
    const items = new Map<string, string>();
    for (const li of a.matchAll(/<use xlink:href="#icon-([a-z-]+)"><\/use>\s*<\/svg>([\s\S]*?)<\/li>/g)) items.set(li[1], htmlText(li[2]));
    const badges = [...a.matchAll(/<span class="badge[^"]*">([\s\S]*?)<\/span>/g)].map((x) => htmlText(x[1])).filter(Boolean);
    const engine = items.get('cog') ?? '';
    const fuelTxt = engine.replace(/^[\d.,]+\s*l\s*/i, '').trim();
    const fuel = hgFuel(fuelFamily(fuelTxt) ? fuelTxt : null, `${name} ${engine}`);
    const loc = items.get('location') ?? null;
    const sp = splitTitle(name);
    const vat = hgVat(`${name} ${htmlText(priceP)} ${badges.join(' ')}`) || p.net;
    out.push({
      external_id: id, url: `${origin}${href}`, title: vat ? `${name} · TVA récupérable` : name, brand: hgBrand(sp.brand), model: sp.model,
      price: p.price, currency: 'HUF', km: isNew ? 0 : null, year: num(items.get('calendar')?.match(/\b(19|20)\d{2}\b/)?.[0]), fuel,
      gearbox: hgGear(items.get('transmission')) ?? hgGearTitle(name) ?? hgEvGear(fuel), plate: null, vin: null,
      body: [isNew ? 'neuve en stock' : null, engine || null, items.get('shield') ? `garantie ${items.get('shield')}` : null, ...badges,
        old.price != null && p.price != null && old.price > p.price ? `prix barré ${old.price} Ft` : null].filter(Boolean).join(' · ') || null,
      image: (() => { const s = a.match(/<img src="([^"]+)"/)?.[1]; return s ? (s.startsWith('/') ? `${origin}${s}` : s) : null; })(), listed_at: null,
      status: hgStatus(`${loc ?? ''} ${badges.join(' ')}`, p.price), power_ch: powerFromText(name), location: loc,
    });
  }
  return out;
}
async function scrapePetranyi(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const path = u.pathname.replace(/\/oldal\d+\/?$/, '/').replace(/\/?$/, '/');
  const isUsed = /\/hasznalt-autok\/$/.test(path);
  const store = u.searchParams.get('store');
  const warnings: string[] = [];
  let storeName: string | null = null;
  if (store) {
    const sel = firstHtml.match(/<select name="store" id="store"[^>]*>([\s\S]*?)<\/select>/)?.[1] ?? '';
    const opt = [...sel.matchAll(/<option value="(\d*)"( selected)?>([^<]*)<\/option>/g)].find((o) => o[1] === store);
    if (sel && (!opt || !opt[2])) throw new Error(`store=${store} inconnu ou non appliqué par petranyiauto.hu (sites : ${[...sel.matchAll(/<option value="(\d+)"[^>]*>([^<]*)/g)].map((o) => `${o[1]} = ${htmlText(o[2])}`).join(', ')})`);
    storeName = opt ? htmlText(opt[3]) : null;
  }
  const last = Math.min(Math.max(1, ...[...firstHtml.matchAll(/\/oldal(\d+)/g)].map((m) => Number(m[1]))), 60);
  const byId = new Map<string, DealerVehicle>();
  let pages = 0, failed = false, perPage = 0, lastCount = 0, foreign = 0;
  for (let p = 1; p <= last; p++) {
    let html = p === 1 && !/\/oldal\d+\/?$/.test(u.pathname) ? firstHtml : null;
    if (html == null) {
      await sleep(SITE_DELAY_MS);
      const r = await getTextPatient(`${u.origin}${p === 1 ? path : `${path}oldal${p}`}${u.search}`);
      if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); failed = true; break; }
      html = r.text;
    }
    pages++;
    const cards = parsePetranyiCards(html, u.origin);
    if (p === 1) perPage = cards.length;
    lastCount = cards.length;
    for (const v of cards) {
      if (isUsed && storeName && hgFold(v.location) !== hgFold(storeName)) { foreign++; continue; }
      if (!byId.has(v.external_id)) byId.set(v.external_id, v);
    }
    if (cards.length === 0) break;
  }
  // Cartes présentes mais aucune lue : gabarit changé — jamais un « stock vide » → refus.
  const articles = (firstHtml.match(/<article class="vehicle-item vehicle-item--(?:used|new)">/g) ?? []).length;
  if (articles > 0 && byId.size === 0 && foreign === 0) throw new Error(`${articles} carte(s) sur la page de petranyiauto.hu, aucune lisible (gabarit changé ?) — relevé abandonné (rien marqué disparu)`);
  if (foreign) {
    if (foreign > 0.1 * (foreign + byId.size)) throw new Error(`${foreign} occasion(s) d'un autre site que « ${storeName} » : filtre store ignoré — relevé abandonné (rien marqué disparu)`);
    warnings.push(`${foreign} occasion(s) d'un autre site écartée(s)`);
  }
  const vehicles = [...byId.values()];
  // Pas de total publié : complet = toutes les pages lues ; sinon au moins (pages − 1) pages pleines + 1 → relevé partiel
  // (moins de 95 % du « total »), aucune voiture marquée disparue.
  const declared = failed ? Math.max(vehicles.length + 1, (last - 1) * perPage + 1) : vehicles.length;
  if (failed) warnings.push(`relevé incomplet : ${vehicles.length} voiture(s) lue(s), au moins ${declared} en ligne (${last} page(s), ${lastCount} carte(s) sur la dernière lue)`);
  if (isUsed) warnings.push('km des occasions : fiche (DETAIL_READERS)');
  return { provider: 'petranyi', total: declared, declared, vehicles, pages, warnings };
}

// ── leierauto (Leier Autó Kft., Győr Szauter F. út 9 — BMW, MINI, Hyundai, Geely ; Škoda à Pápa ; 19/11 nuit) :
//    WordPress (thème « leierauto ») ; TOUTES les occasions du groupe sur UNE page « /hasznalt-autok/ » (84 le 18/11),
//    cartes <article class="used-vehicle-card"> reprises de hasznaltauto (« hirdeteskod » = code d'annonce = identifiant) :
//    marque, prix, désignation, énergie, km, puissance, 1re immatriculation ; lieu dans l'adresse de la carte
//    (« ?hirdetes=hasznalt-bmw-gyor » : les 84 sont à Győr le 18/11, aucune à Pápa). Filtre du site « gyartmany=<MARQUE> »
//    (vérifié sur chaque carte) ; paramètre du LECTEUR « telephely=<gyor|papa> » (lieu de la carte ; aucune carte au lieu
//    demandé = refus, jamais un stock vide). Boîte : désignation (DCT, Steptronic…), sinon fiche (« Sebességváltó »,
//    DETAIL_READERS). Total = cartes de la page (pas de compteur ; aucune carte lisible = refus).
const LEIER_CITY: Record<string, string> = { gyor: 'Győr', papa: 'Pápa' };
export function parseLeierCards(html: string, base: string): Array<DealerVehicle & { place: string | null }> {
  const out: Array<DealerVehicle & { place: string | null }> = [];
  for (const part of html.split('<article class="used-vehicle-card">').slice(1)) {
    const a = part.split('</article>')[0].replace(/<svg[\s\S]*?<\/svg>/g, '');
    const href = unesc(a.match(/<a href="([^"]*hirdeteskod=(\d+)[^"]*)"/)?.[1] ?? '');
    const code = href.match(/hirdeteskod=(\d+)/)?.[1];
    if (!code) continue;
    const place = href.match(/hirdetes=[^&]*-([a-z]+)(?:&|$)/)?.[1] ?? null;
    const brandRaw = htmlText(a.match(/<div class="brand">([\s\S]*?)<\/div>/)?.[1] ?? '');
    const p = hgPrice(htmlText(a.match(/<div class="price">([\s\S]*?)<\/div>/)?.[1] ?? ''));
    const type = htmlText(a.match(/<div class="used-vehicle-type">([\s\S]*?)<\/div>/)?.[1] ?? '');
    const toks = [...a.matchAll(/<span class="used-vehicle-icon-text">([^<]*)<\/span>/g)].map((m) => htmlText(m[1]));
    const kmTxt = toks.find((t) => /\bkm$/i.test(t)) ?? '';
    const power = toks.find((t) => /\bkW\b|\bLE\b/.test(t)) ?? null;
    const date = toks.find((t) => /^(19|20)\d{2}(\/\d{2})?$/.test(t)) ?? null;
    const fuelTxt = toks.find((t) => t !== kmTxt && t !== power && t !== date && fuelFamily(t) != null) ?? null;
    const brand = hgBrand(brandRaw);
    const title = [brand, type].filter(Boolean).join(' ');
    const fuel = hgFuel(fuelTxt, type);
    const vat = hgVat(type) || p.net;
    out.push({
      external_id: code, url: `${base}${href.startsWith('?') ? href : `?${href.replace(/^.*\?/, '')}`}`, title: vat ? `${title} · TVA récupérable` : title, brand,
      model: splitTitle(title).model, price: p.price, currency: 'HUF', km: /\d/.test(kmTxt) ? num(kmTxt.replace(/\D/g, '')) : null, year: yearOf(date), fuel,
      gearbox: hgGearTitle(type) ?? hgEvGear(fuel), plate: null, vin: null, body: date ? `1re immatriculation ${date}` : null,
      image: a.match(/<img src="([^"]+)"/)?.[1] ?? null, listed_at: null, status: hgStatus(type, p.price),
      power_ch: hgPower(power), location: place ? `Leier Autó ${LEIER_CITY[place] ?? place}` : null, place,
    });
  }
  return out;
}
async function scrapeLeier(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const base = `${u.origin}${u.pathname.replace(/\/?$/, '/')}`;
  const cards = parseLeierCards(firstHtml, base);
  const place = (u.searchParams.get('telephely') ?? '').trim().toLowerCase() || null;
  const make = (u.searchParams.get('gyartmany') ?? '').trim();
  const warnings: string[] = [];
  let off = 0;
  const keep = cards.filter((c) => {
    if (make && hgFold(c.brand).replace(/[\s-]/g, '') !== hgFold(make).replace(/[\s-]/g, '')) { off++; return false; }
    return !place || c.place === place;
  });
  if (off) {
    if (off > 0.1 * cards.length) throw new Error(`gyartmany=${make} ignoré par leierauto.hu (${off} carte(s) d'une autre marque) — relevé abandonné`);
    warnings.push(`${off} carte(s) d'une autre marque écartée(s)`);
  }
  const vehicles: DealerVehicle[] = keep.map(({ place: _p, ...v }) => v);
  // Pas de compteur sur la page : aucune carte lue = page changée ou vide par erreur, jamais un « stock vide » (tout serait
  // marqué vendu) → refus ; un « telephely » sans aucune carte (Pápa le 19/11) → refus aussi (rien n'est écrit).
  if (cards.length === 0) throw new Error('aucune carte « used-vehicle-card » lisible sur leierauto.hu (page changée ?) — relevé abandonné (rien marqué disparu)');
  if (vehicles.length === 0) throw new Error(`aucune occasion pour telephely=${place ?? '—'} gyartmany=${make || '—'} parmi ${cards.length} (lieux des cartes : ${[...new Set(cards.map((c) => c.place))].join(', ')}) — relevé abandonné (rien marqué disparu)`);
  const noGear = vehicles.filter((v) => !v.gearbox).length;
  if (noGear) warnings.push(`${noGear} boîte(s) absente(s) de la désignation : lues sur la fiche (DETAIL_READERS)`);
  return { provider: 'leierauto', total: vehicles.length, declared: vehicles.length, vehicles, pages: 1, warnings };
}

// ═══ SLOVAQUIE (19/11, nuit) : six vitrines de marque / de groupe ════════════════════════════════════════════════════
//    skodastock (neuves Škoda), kiaihned (neuves Kia), autobazareu (pages vendeur autobazar.eu), hedin (Hedin Automotive),
//    kiaused (occasions Kia certifiées), todosjazdene (groupe Todos). Une fiche Carte = une concession : chaque lecteur
//    exige le filtre de LA concession dans l'adresse, vérifie que le site l'a appliqué (jamais la liste du pays prise pour
//    une concession) et déclare le total annoncé (`declared`) pour qu'un relevé incomplet ne marque rien disparu.

// ── skodastock (stock neuf Škoda, Slovaquie, 19/11) : application « Skladové vozidlá » de Škoda Auto (K2NG, bid 654,
//    www.skoda-auto.sk/apps/stock) — neuves et démonstrations des concessions Škoda du pays (≈ 1 960 le 19/11, 64
//    concessions). Adresse de la fiche ADA : la page de la concession « /apps/stock/<654-n°>/carSearch » (titre « Skladové
//    vozidlá Škoda - <concession> », réglages window.SCUC : dealer « 654-n° », bid, culture). Données : l'API JSON publique
//    que l'application appelle, sans clé : /apps/stock/<bid>/<culture>/api/search?Dealers=<654-n°>&PageNo=N (12 par page ;
//    PageSize et un tri inconnu sont refusés (HTTP 400) ; total results.pageInfo.resultsCount). PIÈGE (vérifié le 19/11) :
//    un identifiant mal formé (« 29637 »), inconnu (654-99999) ou sans stock est IGNORÉ et l'API rend la liste NATIONALE →
//    chaque voiture est contrôlée (dealer.id) et une liste nationale fait échouer le relevé (rien marqué disparu). Ne pas
//    envoyer CarType (l'application bascule seule N↔U quand il ne donne rien). Une concession sans voiture en stock rend une
//    page 404 (relevé en échec, rien marqué disparu). Par voiture : prix TTC (salePrice, EUR) et prix catalogue, VIN, année
//    (1re immatriculation d'une démo, sinon fabrication, sinon année-modèle), km (neuve sans compteur publié : 0), énergie,
//    boîte, puissance (kW), carrosserie, couleur, transmission, démonstration, réservée, disponibilité. Pas de date de mise
//    en ligne, pas de TVA récupérable publiée (facette « VatReportable » toujours 0). Filtre facultatif de l'adresse, transmis
//    tel quel à l'API : « ?DemoCar=dealer_stock » (neuves seules) ou « demo_car » (démonstrations seules) — vérifié le 19/11
//    (Galanta : 109 = 97 + 12) ; utile quand les démonstrations de la concession sont déjà lues ailleurs (ŠkodaPlus).
type SkStockCar = {
  id?: string; vin?: string | null; type?: string | null; title?: string | null; model?: string | null; marketingName?: string | null; manufactury?: string | null;
  modelBody?: string | null; bodyworkName?: string | null; plate?: string | null; image?: string | null; businessModel?: string | null;
  salePrice?: { unit?: string | null; value?: number | null } | null; listPrice?: { unit?: string | null; value?: number | null } | null;
  mileage?: { unit?: string | null; value?: string | number | null } | null; modelYear?: number | null; productionDate?: string | null; initialReg?: string | null;
  availableFrom?: string | null; availableFromDate?: string | null; isImporterCar?: boolean | null; isDemoCar?: boolean | null; isReserved?: boolean | null;
  technicalData?: { motor?: { value?: number | null } | null; fuel?: string | null; gear?: string | null; engineName?: string | null; engineShortName?: string | null; transmissionName?: string | null; drive?: string | null } | null;
  colors?: { exterior?: { text?: string | null } | null } | null; dealer?: { id?: string | null; name?: string | null; city?: string | null; street?: string | null } | null; ownerDealerId?: string | null;
};
/** Réglages de la page (window.SCUC) : API de recherche et concession (« 654-n° ») — sinon le chemin « /apps/stock/<654-n°>/… ». */
export function skodaStockConfig(url: string, html: string): { api: string; base: string; dealer: string | null; demo: string | null } {
  const u = new URL(url);
  const route = html.match(/"webAppRoute":"([a-z/]+)"/)?.[1] ?? 'apps/stock';
  const bid = html.match(/"bid":"(\d+)"/)?.[1] ?? '654';
  const culture = html.match(/"culture":"([a-z]{2}-[A-Z]{2})"/)?.[1] ?? 'sk-SK';
  const q = u.searchParams.get('Dealers') ?? '';
  const dealer = html.match(/"dealer":"(\d+-\d+)"/)?.[1] ?? u.pathname.match(/\/apps\/stock\/(\d+-\d+)(?:\/|$)/)?.[1] ?? (/^\d+-\d+$/.test(q) ? q : null);
  const demo = u.searchParams.get('DemoCar');
  return { api: `${u.origin}/${route}/${bid}/${culture}/api/search`, base: `${u.origin}/${route}`, dealer, demo: demo === 'dealer_stock' || demo === 'demo_car' ? demo : null };
}
export function skodaStockToVehicle(c: SkStockCar, base: string, dealer: string): DealerVehicle | null {
  if (!c.id) return null;
  const td = c.technicalData ?? {};
  const brand = (c.manufactury ?? '').trim() || 'Škoda';
  const model = (c.model ?? c.marketingName ?? '').trim() || null;
  // Puissance : celle du nom du moteur (« 1.5 TSI m-HEV 110,00 kW ») d'abord — « motor » ne donne que le moteur électrique
  // 48 V d'une m-HEV (9 kW, vérifié le 19/11) ; « motor » en secours.
  const kw = num(td.engineName?.match(/(\d+(?:[.,]\d+)?)\s*kW\s*$/i)?.[1]) ?? num(td.motor?.value);
  const engine = (td.engineShortName ?? '').trim() || (td.engineName ?? '').replace(/\s*[\d.,]+\s*kW\s*$/i, '').trim();
  const title = [brand, model, c.title, engine, kw != null ? `${Math.round(kw)} kW` : null, td.transmissionName].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  const price = priceOrNull(c.salePrice?.value) ?? priceOrNull(c.listPrice?.value);
  const list = priceOrNull(c.listPrice?.value);
  const demo = !!c.isDemoCar || c.businessModel === 'demo_car';
  const km = num(c.mileage?.value);
  // Pas encore livrée : date de disponibilité future (« availableFrom » vide, vérifié le 19/11 : 5 voitures chez Auto Lamač).
  const later = !!c.availableFromDate && Date.parse(c.availableFromDate) > Date.now() && !/^immediately$/i.test(c.availableFrom ?? '');
  return {
    external_id: c.id, url: `${base}/${dealer}/carDetail/${encodeURIComponent(c.id)}`, title, brand, model,
    price, currency: (c.salePrice?.unit ?? 'EUR').toUpperCase(), km: km ?? (c.type === 'N' && !demo ? 0 : null),
    year: (/^\d{4}-\d{2}/.test(c.initialReg ?? '') ? num(String(c.initialReg).slice(0, 4)) : null) ?? num(String(c.productionDate ?? '').slice(0, 4)) ?? num(c.modelYear),
    fuel: td.fuel?.trim() || null, gearbox: gearboxOf(td.gear ?? td.transmissionName ?? null), plate: c.plate?.trim() || null, vin: c.vin?.trim() || null,
    body: [demo ? 'démonstration' : c.type === 'N' ? 'neuve en stock' : null, c.bodyworkName ?? c.modelBody, c.colors?.exterior?.text, td.drive,
      list != null && price != null && list > price ? `prix catalogue ${list} €` : null, c.isImporterCar ? 'stock importateur' : null].filter(Boolean).join(' · ') || null,
    image: c.image ?? null, listed_at: null,
    status: c.isReserved ? 'reserved' : later ? 'expected' : price == null ? 'price_on_request' : null,
    power_ch: kw != null ? Math.round(kw * 1.35962) : null,
    location: [c.dealer?.name, c.dealer?.street].filter(Boolean).join(', ') || null,
  };
}
async function scrapeSkodaStock(url: string, firstHtml: string): Promise<DealerStockResult> {
  const { api, base, dealer, demo } = skodaStockConfig(url, firstHtml);
  if (!dealer) throw new Error('adresse du stock Škoda sans concession (attendu : …/apps/stock/<654-n°>/carSearch) : le stock national n\'est pas la vitrine d\'une concession');
  const warnings: string[] = [];
  const own = new Map<string, SkStockCar>();
  let declared: number | null = null;
  let pageCount = 1, pages = 0, others = 0;
  const mine = (c: SkStockCar) => c.dealer?.id === dealer || c.ownerDealerId === dealer;
  const readPass = async (): Promise<boolean> => {
    for (let p = 1; p <= Math.min(pageCount, 60); p++) {
      await sleep(SITE_DELAY_MS);
      const r = await getTextPatient(`${api}?Dealers=${encodeURIComponent(dealer)}${demo ? `&DemoCar=${demo}` : ''}&PageNo=${p}`, { headers: { accept: 'application/json' } });
      if (r.status !== 200) { warnings.push(`API du stock Škoda, page ${p} : HTTP ${r.status}`); return false; }
      let d: { results?: { cars?: SkStockCar[]; pageInfo?: { pageCount?: number; resultsCount?: number } }; criteria?: { criterias?: { Dealers?: { possibleItems?: Array<{ key?: string; number?: number }> } } } };
      try { d = JSON.parse(r.text); } catch { warnings.push(`API du stock Škoda, page ${p} : réponse illisible`); return false; }
      pages++;
      const cars = d.results?.cars ?? [];
      if (p === 1) {
        // FILTRE IGNORÉ = liste NATIONALE (vérifié le 19/11) : jamais prise pour la concession, rien marqué disparu.
        if (cars.some((c) => !mine(c))) {
          const n = (d.criteria?.criterias?.Dealers?.possibleItems ?? []).find((x) => x.key === dealer)?.number ?? 0;
          throw new Error(`API du stock Škoda : filtre « Dealers=${dealer} » ignoré, liste nationale de ${d.results?.pageInfo?.resultsCount ?? '?'} voitures reçue (${n ? `la concession en compte ${n} au pays` : 'la concession n\'a plus aucune voiture au stock national, ou son n° est inconnu'}) — relevé abandonné, rien marqué disparu`);
        }
        declared = num(d.results?.pageInfo?.resultsCount);
        pageCount = num(d.results?.pageInfo?.pageCount) ?? 1;
      }
      for (const c of cars) {
        if (!mine(c)) { others++; continue; }
        if (c.id && !own.has(c.id)) own.set(c.id, c);
      }
      if (cars.length === 0) break;
    }
    return true;
  };
  let ok = await readPass();
  // Pas de tri stable proposé (un tri inconnu → HTTP 400) : une voiture peut glisser d'une page à l'autre pendant la
  // lecture → il en manque : seconde passe, réunie.
  if (ok && declared != null && own.size < declared) ok = await readPass();
  const vehicles = [...own.values()].map((c) => skodaStockToVehicle(c, base, dealer)).filter((v): v is DealerVehicle => !!v);
  if (others) warnings.push(`${others} voiture(s) d'une autre concession dans la liste filtrée : écartée(s)`);
  if (declared != null && vehicles.length < declared) warnings.push(`${vehicles.length} voiture(s) lue(s) pour ${declared} annoncée(s)${ok ? '' : ' (lecture interrompue)'}`);
  return { provider: 'skodastock', total: declared ?? vehicles.length, declared, vehicles, pages, warnings };
}

// ── kiaihned (neuves Kia en stock, Slovaquie, 19/11) : www.kiaihned.sk (Kia Sales Slovakia, Laravel + Inertia) — les
//    neuves de l'importateur (« Sklad importéra », ≈ 2 180) et des concessions Kia du pays (≈ 760 chez 30 concessions).
//    Adresse de la fiche ADA : « /vozidla?predajca=<libellé exact du filtre du site> » (« Hedin Automotive (Košice) »,
//    « Motorr Martin, s.r.o. »…) ; sans libellé, ou « Sklad importéra », refus (le pays / l'importateur n'est pas la vitrine
//    d'une concession). La page porte son état en JSON (<script data-page="app" type="application/json">, props.cars :
//    30 par page, « strana=N », meta.total) ; sans clé ni en-tête Inertia. Un libellé inconnu rend 0 voiture (vérifié le
//    19/11) : 0 lu = relevé non concluant (declared null : rien marqué disparu — libellé changé ?). Les voitures de
//    l'importateur sont écartées ; une liste qui mêle plusieurs concessions (filtre ignoré) fait échouer le relevé. Par
//    voiture : VIN, modèle, finition, moteur, transmission (« M5 / M6 » manuelles ; « 6DCT / 7DCT / 8DCT », « A6 »,
//    « AMT5 » automatiques ; électrique : automatique), année-modèle, énergie, puissance (kW), prix TTC, remise et prix
//    catalogue, couleur, démonstration, concession et adresse. Neuve : km 0 (démonstration : inconnu). Pas de date de mise
//    en ligne ni de réservation publiées.
type KiaIhnedCar = {
  vin?: string | null; model_name?: string | null; version_name?: string | null; engine_power_kw?: string | number | null; fuel_type?: string | null;
  price?: string | number | null; discount?: number | null; msrp?: string | number | null; image?: string | null; url?: string | null; is_demo?: number | boolean | null;
  dealer_name?: string | null; dealer_location?: string | null; is_importer_car?: boolean | null; external_color_name?: string | null; spec_summary?: string | null;
};
/** État Inertia d'une page de liste kiaihned.sk (fonction pure). */
export function kiaIhnedPage(html: string): { cars: KiaIhnedCar[]; total: number | null; last: number; url: string | null } | null {
  const m = html.match(/<script data-page="app" type="application\/json">([\s\S]*?)<\/script>/);
  if (!m) return null;
  let d: { url?: string; props?: { cars?: { data?: KiaIhnedCar[]; meta?: { total?: number; last_page?: number } } } };
  try { d = JSON.parse(m[1]); } catch { return null; }
  const c = d.props?.cars;
  if (!c) return null;
  return { cars: c.data ?? [], total: num(c.meta?.total), last: num(c.meta?.last_page) ?? 1, url: d.url ?? null };
}
/** Boîte d'un « spec_summary » Kia (« 1,0 T-GDi | FWD | M6 | Model 2026 ») : M5 / M6 / MT manuelles ; DCT, A6, AT, AMT, IVT, CVT automatiques. */
export const kiaSpecGear = (spec: string, fuel: string | null): string | null => {
  const toks = spec.split('|').map((x) => x.trim().toUpperCase());
  if (toks.some((t) => /^(?:M\d|\d?MT\d?)$/.test(t))) return 'Manuelle';
  if (toks.some((t) => /^(?:\d?DCT\d?|A\d|\d?AT\d?|AMT\d?|E?IVT|E?CVT)$/.test(t))) return 'Automatique';
  return /^(ev|elektr|electr)/i.test(fuel ?? '') ? 'Automatique' : null; // électrique : un seul rapport (« Bezstupňová redukčná »)
};
export function kiaIhnedToVehicle(c: KiaIhnedCar): DealerVehicle | null {
  const vin = (c.vin ?? '').trim();
  if (!vin) return null;
  const spec = c.spec_summary ?? '';
  const toks = spec.split('|').map((x) => x.trim()).filter(Boolean);
  const engine = toks[0] && !/^(FWD|AWD|RWD|4WD)$/i.test(toks[0]) && !/^model/i.test(toks[0]) ? toks[0] : null;
  const gearTok = toks.find((t) => /^(?:M\d|\d?MT\d?|\d?DCT\d?|A\d|\d?AT\d?|AMT\d?|E?IVT|E?CVT)$/i.test(t)) ?? null;
  const model = (c.model_name ?? '').trim() || null;
  const fuel = (c.fuel_type ?? '').trim() || null;
  const price = priceOrNull(c.price);
  const msrp = priceOrNull(c.msrp);
  const demo = !!Number(c.is_demo ?? 0);
  const kw = num(c.engine_power_kw);
  return {
    external_id: vin, url: c.url ?? null, title: ['Kia', model, engine, gearTok, c.version_name].filter(Boolean).join(' '), brand: 'Kia', model,
    price, currency: 'EUR', km: demo ? null : 0, year: num(spec.match(/Model\s*((?:19|20)\d{2})/i)?.[1]), fuel, gearbox: kiaSpecGear(spec, fuel),
    plate: null, vin, body: [demo ? 'démonstration' : 'neuve en stock', c.external_color_name, toks.find((t) => /^(FWD|AWD|RWD|4WD)$/i.test(t)),
      msrp != null && price != null && msrp > price ? `prix catalogue ${msrp} €` : null].filter(Boolean).join(' · ') || null,
    image: c.image ?? null, listed_at: null, status: price == null ? 'price_on_request' : null,
    power_ch: kw != null && kw > 0 ? Math.round(kw * 1.35962) : null, location: [c.dealer_name, c.dealer_location].filter(Boolean).join(', ') || null,
  };
}
async function scrapeKiaIhned(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const label = (u.searchParams.get('predajca') ?? '').trim();
  if (!label) throw new Error('adresse kiaihned.sk sans concession (attendu : …/vozidla?predajca=<libellé du filtre>) : le stock national n\'est pas la vitrine d\'une concession');
  if (/^sklad import/i.test(label)) throw new Error('« Sklad importéra » est le stock de l\'importateur (Kia Sales Slovakia), pas la vitrine d\'une concession');
  const first = kiaIhnedPage(firstHtml);
  if (!first) throw new Error('page kiaihned.sk sans état Inertia lisible (<script data-page="app">) : format changé ?');
  if (!/[?&]predajca=/.test(first.url ?? '')) throw new Error('kiaihned.sk : le site n\'a pas appliqué le filtre de concession (adresse rendue sans « predajca ») — relevé abandonné');
  const warnings: string[] = [];
  const byVin = new Map<string, DealerVehicle>();
  const names = new Set<string>();
  let importer = 0, pages = 0;
  const take = (cars: KiaIhnedCar[]) => {
    let added = 0;
    for (const c of cars) {
      if (c.is_importer_car) { importer++; continue; }
      if (c.dealer_name) names.add(c.dealer_name.trim());
      const v = kiaIhnedToVehicle(c);
      if (v && !byVin.has(v.external_id)) { byVin.set(v.external_id, v); added++; }
    }
    return added;
  };
  const total = first.total;
  const last = Math.min(Math.max(first.last, 1), 40);
  for (let p = 1; p <= last; p++) {
    let page = p === 1 && !u.searchParams.has('strana') ? first : null;
    if (!page) {
      await sleep(SITE_DELAY_MS);
      const r = await getTextPatient(withParam(url, 'strana', String(p)));
      if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); break; }
      page = kiaIhnedPage(r.text);
      if (!page) { warnings.push(`page ${p} : état Inertia illisible`); break; }
    }
    pages++;
    const added = take(page.cars);
    if (page.cars.length === 0 || added === 0 || (total != null && byVin.size >= total)) break;
  }
  // Filtre ignoré (liste du pays) : voitures de l'importateur ou de plusieurs concessions → rien n'est pris.
  if (importer > 0 || names.size > 1) throw new Error(`kiaihned.sk : la liste « ${label} » mêle ${names.size} concession(s)${importer ? ` et ${importer} voiture(s) de l'importateur` : ''} — filtre ignoré, relevé abandonné (rien marqué disparu)`);
  const vehicles = [...byVin.values()];
  if (total === 0) {
    warnings.push(`0 voiture pour « ${label} » : stock vide, ou libellé de concession changé sur kiaihned.sk (un libellé inconnu rend 0) — relevé non concluant, rien marqué disparu`);
    return { provider: 'kiaihned', total: 0, declared: null, vehicles, pages, warnings };
  }
  if (total != null && vehicles.length < total) warnings.push(`${vehicles.length} voiture(s) lue(s) pour ${total} annoncée(s)`);
  return { provider: 'kiaihned', total: total ?? vehicles.length, declared: total, vehicles, pages, warnings };
}

// ── autobazareu (autobazar.eu, Slovaquie, 19/11) : place de marché ; la vitrine d'une concession y est sa PAGE VENDEUR
//    « /predajca/<utilisateur>/ » (Next.js rendu serveur : __NEXT_DATA__ → props.pageProps.initialFirmList = { data : 10
//    annonces, total }, seller ; pages « ?page=N »). Toute autre page du site (accueil, annuaire « /predajcovia-aut/ »,
//    fiche) est refusée ; elles portent aussi un JSON-LD ItemList de Car : détection AVANT la règle « datamotive », qui
//    lisait 0 voiture. Sans clé, pas de page de défi (HTTP 200 le 19/11). Par annonce : titre, marque, modèle, prix TTC
//    (priceCurrent, prix barré à part), km, année (1re immatriculation), énergie, boîte, puissance (kW), VIN, carrosserie,
//    transmission, état (30923 neuve, 30924 occasion, 30925 démonstration — libellés « conditionValue » des fiches),
//    réservée (extra « abm_is_reserved »), informations (31708 « Možný odpočet DPH » → TVA récupérable ; 31686 « Kúpené v
//    SR » / 31687 « Dovezené », 1er propriétaire, sans accident, carnet, garantie — décodées sur 4 fiches le 19/11), lieu.
//    Seules les voitures (catégorie 30900, libellée « Osobné vozidlá » ou parfois « Personal cars ») et les utilitaires
//    ≤ 3,5 t (30901), et les voitures anciennes (« Veterány »), sont gardés ; motos (30907), pièces, pneus… écartés et
//    retirés du total. PAGINATION INSTABLE
//    (vérifié le 19/11 : Auto Lamač, 226 lignes servies sur 23 pages pour 226 annonces, dont 6 en double — 6 jamais
//    montrées, à chaque passe) : s'il en manque, relecture par fenêtres de prix (« priceFrom » / « priceTo », filtres de la
//    page vendeur appliqués par le serveur, bornes incluses) d'au plus 8 annonces connues chacune. La page vendeur
//    ne filtre pas l'état : paramètre d'adresse lu par le LECTEUR (le site l'ignore, vérifié le 19/11) « ?stav=pouzivane »,
//    « nove », « predvadzacie » (plusieurs : « pouzivane,predvadzacie ») — pour ne pas compter deux fois les neuves d'une
//    concession déjà lues sur la plateforme de la marque. La date de mise en ligne n'est que sur la fiche (« createdAt ») :
//    readAutobazarDetail (DETAIL_READERS).
type AbeuAd = {
  id?: string; title?: string | null; sefName?: string | null; category?: number | null; categoryValue?: string | null; brandValue?: string | null; carModelValue?: string | null;
  bodyworkValue?: string | null; fuelValue?: string | null; gearboxValue?: string | null; driveValue?: string | null; condition?: number | null;
  mileage?: number | null; yearValue?: string | null; monthValue?: string | null; enginePower?: number | null; price?: number | null; priceCurrent?: number | null;
  finalPrice?: number | null; vehicleInStock?: boolean | null; additionalInformation?: number[] | null; vin?: string | null;
  extra?: Array<{ name?: string; iValue?: number | null }> | null; location?: { name?: string | null } | null;
  image?: { previewUrls?: Record<string, string> | null } | null; user?: { username?: string | null; displayName?: string | null } | null;
};
const ABEU_VAT = 31708;
const ABEU_INFO: Record<number, string> = { 31686: 'kúpené v SR', 31687: 'dovezené', 31691: '1. majiteľ', 31690: 'nehavarované', 31692: 'servisná knižka', 31694: 'v záruke', 31695: 'úplná servisná história' };
const ABEU_CONDITION: Record<number, string> = { 30923: 'neuve', 30924: 'occasion', 30925: 'démonstration' };
const ABEU_STAV: Record<string, number> = { nove: 30923, pouzivane: 30924, predvadzacie: 30925 };
const ABEU_CATEGORIES = new Set([30900, 30901]); // osobné vozidlá, úžitkové vozidlá do 3,5 t
/** État Next.js d'une page autobazar.eu (fonction pure). */
export function abeuState(html: string): { page: string | null; slug: string | null; seller: { username?: string; displayName?: string; offer?: { count?: number } } | null; ads: AbeuAd[] | null; total: number | null } | null {
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  let d: { page?: string; query?: { slug?: string }; props?: { pageProps?: { seller?: { username?: string; displayName?: string; offer?: { count?: number } } | null; initialFirmList?: { data?: AbeuAd[]; total?: number } | null } } };
  try { d = JSON.parse(m[1]); } catch { return null; }
  const pp = d.props?.pageProps;
  return { page: d.page ?? null, slug: d.query?.slug ?? null, seller: pp?.seller ?? null, ads: pp?.initialFirmList?.data ?? null, total: num(pp?.initialFirmList?.total) };
}
export function abeuToVehicle(a: AbeuAd, origin: string): DealerVehicle | null {
  if (!a.id) return null;
  const info = a.additionalInformation ?? [];
  const title = (a.title ?? '').trim() || [a.brandValue, a.carModelValue].filter(Boolean).join(' ');
  const price = priceOrNull(a.priceCurrent) ?? priceOrNull(a.finalPrice) ?? priceOrNull(a.price);
  const before = priceOrNull(a.price);
  const kw = num(a.enginePower);
  const cond = ABEU_CONDITION[a.condition ?? -1] ?? null;
  const reserved = (a.extra ?? []).some((x) => x.name === 'abm_is_reserved' && Number(x.iValue) === 1);
  return {
    external_id: a.id, url: a.sefName ? `${origin}/detail/${a.sefName}/${a.id}/` : null, title: info.includes(ABEU_VAT) ? `${title} · TVA récupérable` : title,
    brand: a.brandValue?.trim() || splitTitle(title).brand, model: a.carModelValue?.trim() || splitTitle(title).model,
    price, currency: 'EUR', km: num(a.mileage) ?? (cond === 'neuve' ? 0 : null), year: num(a.yearValue), fuel: a.fuelValue?.trim() || null,
    gearbox: gearboxOf(a.gearboxValue ?? null) ?? gearboxOfVersion(title), plate: null, vin: a.vin?.trim() || null,
    body: [cond, a.bodyworkValue, a.driveValue, a.vehicleInStock ? 'skladom' : null, ...info.map((i) => ABEU_INFO[i]).filter(Boolean),
      before != null && price != null && before > price ? `prix barré ${before} €` : null].filter(Boolean).join(' · ') || null,
    image: a.image?.previewUrls?.record_premium ?? a.image?.previewUrls?.record_preview ?? null, listed_at: null,
    status: reserved ? 'reserved' : price == null ? 'price_on_request' : null,
    power_ch: kw != null && kw > 0 ? Math.round(kw * 1.35962) : powerFromText(title), location: a.location?.name ?? null,
  };
}
/** Fiche « /detail/<sef>/<id>/ » : date de mise en ligne (« createdAt »), km, année, prix — __NEXT_DATA__ → advertisement. */
export function readAutobazarDetail(html: string): DetailFields & { listed_at?: string | null } {
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return {};
  let a: { createdAt?: string; mileage?: number | null; yearValue?: string | null; priceCurrent?: number | null; gearboxValue?: string | null; fuelValue?: string | null } | undefined;
  try { a = (JSON.parse(m[1]) as { props?: { pageProps?: { advertisement?: typeof a } } }).props?.pageProps?.advertisement; } catch { return {}; }
  if (!a) return {};
  return {
    listed_at: a.createdAt && !Number.isNaN(Date.parse(a.createdAt)) ? new Date(a.createdAt).toISOString() : null,
    km: num(a.mileage), year: num(a.yearValue), price: priceOrNull(a.priceCurrent), gearbox: gearboxOf(a.gearboxValue ?? null), fuel: a.fuelValue ?? null,
  };
}
async function scrapeAutobazarEu(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const st = abeuState(firstHtml);
  if (!st || st.page !== '/predajca/[slug]') throw new Error('adresse autobazar.eu qui n\'est pas une page vendeur (attendu : https://www.autobazar.eu/predajca/<utilisateur>/) : l\'accueil, l\'annuaire ou une fiche ne sont pas la vitrine d\'une concession');
  if (!st.seller || st.ads == null) throw new Error(`vendeur autobazar.eu introuvable (« ${st.slug ?? '?'} ») : page vendeur sans liste d'annonces`);
  const user = (st.seller.username ?? st.slug ?? '').toLowerCase();
  const warnings: string[] = [];
  const stav = (u.searchParams.get('stav') ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  const bad = stav.filter((x) => !(x in ABEU_STAV));
  if (bad.length) throw new Error(`autobazar.eu : état « ${bad.join(', ')} » inconnu dans « stav » (attendu : pouzivane, nove, predvadzacie)`);
  const keep = new Set(stav.map((x) => ABEU_STAV[x]));
  const declaredRaw = st.total ?? num(st.seller.offer?.count);
  const kept = new Map<string, DealerVehicle>();
  const seen = new Set<string>();
  const priceOf = new Map<string, number>();
  let skipped = 0, foreign = 0, pages = 0;
  const skippedWhy = new Map<string, number>();
  const take = (ads: AbeuAd[]) => {
    let added = 0;
    for (const a of ads) {
      if (!a.id || seen.has(a.id)) continue;
      seen.add(a.id); added++;
      const pr = priceOrNull(a.priceCurrent) ?? priceOrNull(a.price);
      if (pr != null) priceOf.set(a.id, pr);
      if (a.user?.username && a.user.username.toLowerCase() !== user) { foreign++; continue; }
      const car = (a.category != null ? ABEU_CATEGORIES.has(a.category) : /osobn|úžitkov|uzitkov|personal|commercial/i.test(a.categoryValue ?? 'osobné')) || /veter[aá]n/i.test(a.categoryValue ?? '');
      const why = !car ? (a.categoryValue ?? `catégorie ${a.category}`)                                                  // motos, pièces, remorques…
        : keep.size && !keep.has(a.condition ?? -1) ? (ABEU_CONDITION[a.condition ?? -1] ?? 'état ?') : null;            // état écarté (« stav »)
      if (why) { skipped++; skippedWhy.set(why, (skippedWhy.get(why) ?? 0) + 1); continue; }
      const v = abeuToVehicle(a, u.origin);
      if (v) kept.set(v.external_id, v);
    }
    return added;
  };
  const last = Math.min(Math.max(declaredRaw != null ? Math.ceil(declaredRaw / 10) : 50, 1), 100);
  const pass = async () => {
    for (let p = 1; p <= last; p++) {
      let ads: AbeuAd[] | null = p === 1 && pages === 0 && !u.searchParams.has('page') ? st.ads : null;
      if (ads == null) {
        await sleep(SITE_DELAY_MS);
        // Page 1 SANS « page » : « ?page=1 » rend une 404 (vérifié le 19/11).
        const pu = new URL(url);
        if (p === 1) pu.searchParams.delete('page'); else pu.searchParams.set('page', String(p));
        const r = await getTextPatient(pu.toString());
        if (r.status !== 200) { warnings.push(`page ${p} : HTTP ${r.status}`); return; }
        const s = abeuState(r.text);
        if (!s || s.ads == null) { warnings.push(`page ${p} : liste illisible`); return; }
        ads = s.ads;
      }
      pages++;
      if (take(ads) === 0 && p > 1 && ads.length === 0) return;
      if (declaredRaw != null && seen.size >= declaredRaw) return;
    }
  };
  await pass();
  // Il en manque (pagination instable du site, voir plus haut) : fenêtres de prix d'au plus 8 annonces connues, chacune lue
  // en entier (au plus 4 pages), jusqu'à avoir vu le total annoncé.
  if (declaredRaw != null && seen.size < declaredRaw && seen.size > 0) {
    const before = seen.size;
    const prices = [...priceOf.values()].sort((a, b) => a - b);
    const windows: Array<[number, number | null]> = [];
    let lo = 0;
    for (let i = 7; i < prices.length; i += 8) if (prices[i] >= lo) { windows.push([lo, prices[i]]); lo = prices[i] + 1; }
    windows.push([lo, null]);
    for (const [from, to] of windows) {
      for (let p = 1; p <= 4; p++) {
        const wu = new URL(url);
        wu.searchParams.delete('page');
        if (from > 0) wu.searchParams.set('priceFrom', String(from));
        if (to != null) wu.searchParams.set('priceTo', String(to));
        if (p > 1) wu.searchParams.set('page', String(p));
        await sleep(SITE_DELAY_MS);
        const r = await getTextPatient(wu.toString());
        if (r.status !== 200) { warnings.push(`fenêtre de prix ${from}–${to ?? '∞'} € : HTTP ${r.status}`); break; }
        const s = abeuState(r.text);
        if (!s || s.ads == null) break;
        pages++;
        take(s.ads);
        if (s.ads.length < 10 || (s.total != null && p * 10 >= s.total)) break;
      }
      if (seen.size >= declaredRaw) break;
    }
    warnings.push(`pagination instable du site : ${seen.size - before} annonce(s) retrouvée(s) par ${windows.length} fenêtre(s) de prix`);
  }
  if (foreign) warnings.push(`${foreign} annonce(s) d'un autre vendeur dans la page : écartée(s)`);
  if (skipped) warnings.push(`${skipped} annonce(s) écartée(s) et retirée(s) du total (${[...skippedWhy.entries()].map(([k, n]) => `${k} ${n}`).join(', ')}) : hors voitures / utilitaires${keep.size ? ` ou hors de l'état demandé (${stav.join(', ')})` : ''}`);
  // Total annoncé : celui du site, moins ce que le lecteur écarte lui-même (seulement si toute la liste a été vue).
  const declared = declaredRaw == null ? null : seen.size >= declaredRaw ? declaredRaw - skipped - foreign : declaredRaw;
  const vehicles = [...kept.values()];
  if (declared != null && vehicles.length < declared) warnings.push(`${vehicles.length} voiture(s) lue(s) pour ${declared} annoncée(s)`);
  return { provider: 'autobazareu', total: declared ?? vehicles.length, declared, vehicles, pages, warnings };
}

// ── hedin (Hedin Automotive Slovakia, ex-Motor-Car, 19/11) : vitrine du groupe (≈ 1 945 voitures : Mercedes-Benz, Kia, MG…
//    neuves, démonstrations, occasions ; Orchard « MotorCarGroup.CarsCatalog »). Adresse de la fiche ADA : la page du site
//    filtrée « /vozidla?Zdroj=queryString&Typ=Osobné|Úžitkové&Status=Jazdené vozidlá&Predajca=<n°> » (ou « Mesto=<n°>;<n°> »
//    pour un site à deux n° — Tuhovská : 4 Mercedes-Benz + 45 Kia ; « Status » facultatif). Sans n° de site, refus (tout le
//    groupe n'est pas la vitrine d'une concession) ; un n° absent du sélecteur « predajca » de la page est refusé (un n°
//    inconnu rendrait 0). La liste vient du formulaire que la page poste elle-même, sans jeton : POST
//    /MotorCarGroup.CarsCatalog/ExtendedFilter/DisplayFilteredCarsCatalogPage (FilterData[…], tri « datum_pridania »,
//    PageNumber), 20 cartes par page, totaux #CarsFilteredCount / #CarsPageCount. Carte : marque, modèle et version, état
//    (neuve / occasion / démonstration), énergie, km, 1re immatriculation (M/AAAA), prix TTC (prix barré à part), lien.
//    TVA récupérable : une passe « FilterData[MoznyOdpocetDph]=true » ; boîte : passes « Prevodovka » Automatická /
//    Manuálna (vérifiées le 19/11 : 383 / 390 TVA, 356 + 16 boîtes à Tuhovská) ; reste : fiche (DETAIL_READERS — VIN,
//    puissance et couleur n'y sont que sur la fiche). Pas de date de mise en ligne publiée (le tri du site la suit).
export function hedinFilter(url: string): { single: string | null; ids: string[]; typ: string[]; status: string[]; fuel: string[]; gear: string[]; vat: boolean } {
  const u = new URL(url);
  const split = (k: string, sep: RegExp) => (u.searchParams.get(k) ?? '').split(sep).map((x) => x.trim()).filter(Boolean);
  const single = /^\d+$/.test(u.searchParams.get('Predajca') ?? '') ? u.searchParams.get('Predajca') : null;
  const typ = split('Typ', /\|/);
  return { single, ids: split('Mesto', /;/).filter((x) => /^\d+$/.test(x)), typ: typ.length ? typ : ['Osobné', 'Úžitkové'], status: split('Status', /\|/), fuel: split('Palivo', /\|/), gear: split('Prevodovka', /\|/), vat: u.searchParams.get('OdpocetDph') === '1' };
}
const hedinBrand = (b: string): string => b.split(/([\s-]+)/).map((w) => (/^[\s-]+$/.test(w) ? w : w === 'KIA' ? 'Kia' : w.length <= 3 ? w : w.charAt(0) + w.slice(1).toLowerCase())).join('');
/** Cartes d'une page de résultats Hedin (fonction pure) ; `card` = texte brut de la carte (étiquettes). */
export function parseHedinCards(html: string, origin: string): DealerVehicle[] {
  const out: DealerVehicle[] = [];
  for (const part of html.split('<div class="results-car"').slice(1)) {
    const card = part.split(/<div class="cars-watchdog"/)[0];
    const href = card.match(/window\.open\('(\/vozidla\/[a-z-]+\/([^'/]+))'/i);
    if (!href) continue;
    const brandRaw = htmlText(card.match(/<div class="car-info-name">\s*<span>([^<]*)<\/span>/)?.[1] ?? '');
    const full = htmlText(card.match(/<div class="car-info-name">\s*<span>[^<]*<\/span>([\s\S]*?)<\/div>/)?.[1] ?? '');
    const lis = [...(card.match(/<div class="car-info-basic">([\s\S]*?)<\/ul>/)?.[1] ?? '').matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => htmlText(m[1])).filter(Boolean);
    const state = lis.find((x) => /vozidl/i.test(x)) ?? null;
    const kmTxt = lis.find((x) => /\bkm$/i.test(x)) ?? null;
    const reg = lis.find((x) => /^\d{1,2}\/(?:19|20)\d{2}$/.test(x)) ?? null;
    const fuel = lis.find((x) => x !== state && x !== kmTxt && x !== reg) ?? null;
    const price = priceOrNull(card.match(/<div class="price-total">\s*<span data-format="price">(\d+)<\/span>/)?.[1]);
    const before = priceOrNull(card.match(/<div class="price-original">\s*<span data-format="price">(\d+)<\/span>/)?.[1]);
    const text = htmlText(card);
    const pretty = hedinBrand(brandRaw.toUpperCase());
    const brand = /^mercedes/i.test(pretty) ? 'Mercedes-Benz' : pretty || null;
    // Reprises : le nom répète parfois la marque (« Audi A6 » sous « AUDI ») — retirée du nom.
    const name = pretty && full.toLowerCase().startsWith(`${pretty.toLowerCase()} `) ? full.slice(pretty.length).trim() : full;
    const title = [pretty, name].filter(Boolean).join(' ');
    const kind = /^nov/i.test(state ?? '') ? 'neuve' : /^jazden/i.test(state ?? '') ? 'occasion' : /^predv/i.test(state ?? '') ? 'démonstration' : state;
    out.push({
      external_id: href[2].toLowerCase(), url: `${origin}${href[1]}`, title, brand,
      model: name.match(/^trieda\s+\S+/i)?.[0] ?? (name.split(/\s+/)[0] || null),
      price, currency: 'EUR', km: kmTxt ? num(kmTxt.replace(/\D/g, '')) : kind === 'neuve' ? 0 : null, year: reg ? num(reg.slice(-4)) : null,
      fuel, gearbox: gearboxOfVersion(name), plate: null, vin: null,
      body: [kind, before != null && price != null && before > price ? `prix barré ${before} €` : null].filter(Boolean).join(' · ') || null,
      image: card.match(/<img src="([^"]+)" class="photo-actual"/)?.[1] ? `${origin}${card.match(/<img src="([^"]+)" class="photo-actual"/)![1]}` : null,
      listed_at: null, status: /\bpredan/i.test(text) ? 'sold' : /rezerv/i.test(text) ? 'reserved' : price == null ? 'price_on_request' : null,
      power_ch: powerFromText(name), location: null,
    });
  }
  return out;
}
const hedinCount = (html: string, id: string): number | null => num(html.match(new RegExp(`id="${id}" value="(\\d+)"`))?.[1]);
/** Fiche Hedin « /vozidla/<typ>/<id> » : « Typ prevodovky », « Počet najazdených km », « Prvé prihlásenie », « Typ paliva ». */
export function readHedinDetail(html: string): DetailFields {
  const spec = new Map<string, string>();
  for (const m of html.matchAll(/<span class="info-data-title">([^<]+)<\/span>\s*<strong>([\s\S]*?)<\/strong>/g)) { const k = htmlText(m[1]).toLowerCase(); if (!spec.has(k)) spec.set(k, htmlText(m[2])); }
  return { gearbox: gearboxOf(spec.get('typ prevodovky') ?? null), km: kmOf(spec.get('počet najazdených km')), year: yearOf(spec.get('prvé prihlásenie')), fuel: spec.get('typ paliva') ?? null };
}
async function scrapeHedin(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const f = hedinFilter(url);
  const sites = f.single ? [f.single] : f.ids;
  if (!sites.length) throw new Error('adresse Hedin sans site (attendu : …/vozidla?Zdroj=queryString&…&Predajca=<n°> ou Mesto=<n°>;<n°>) : tout le groupe n\'est pas la vitrine d\'une concession');
  const warnings: string[] = [];
  // n° de site : ceux du sélecteur « predajca » de la page (un n° inconnu rend 0 voiture : refus plutôt que « stock vide »).
  const options = new Map<string, string>();
  const sel = firstHtml.match(/<select[^>]*id="predajca"[^>]*>([\s\S]*?)<\/select>/)?.[1] ?? '';
  for (const m of sel.matchAll(/<option value="(\d+)"[^>]*>([^<]*)<\/option>/g)) options.set(m[1], htmlText(m[2]));
  if (options.size) {
    const unknown = sites.filter((s) => !options.has(s));
    if (unknown.length) throw new Error(`Hedin : n° de site inconnu (${unknown.join(', ')}) — absent du sélecteur « predajca » de la page (${[...options.entries()].map(([k, v]) => `${k} ${v}`).join(' ; ')})`);
  } else warnings.push('sélecteur des sites absent de la page : n° de site non vérifié');
  const location = sites.map((s) => options.get(s) ?? `site ${s}`).join(' + ');
  const api = `${u.origin}/MotorCarGroup.CarsCatalog/ExtendedFilter/DisplayFilteredCarsCatalogPage`;
  let pages = 0;
  const read = async (extra: Array<[string, string]>, label: string): Promise<{ list: DealerVehicle[]; filtered: number | null; all: number | null; ok: boolean }> => {
    const list: DealerVehicle[] = [];
    let filtered: number | null = null, all: number | null = null, last = 1;
    for (let p = 1; p <= Math.min(last, 60); p++) {
      const body = new URLSearchParams();
      for (const t of f.typ) body.append('FilterData[Typ][]', t);
      for (const s of f.status) body.append('FilterData[Status][]', s);
      if (f.single) body.append('FilterData[Predajca]', f.single); else for (const s of f.ids) body.append('FilterData[Mesto][]', s);
      for (const x of f.fuel) body.append('FilterData[DruhPaliva][]', x);
      for (const x of f.gear) body.append('FilterData[Prevodovka][]', x);
      if (f.vat) body.append('FilterData[MoznyOdpocetDph]', 'true');
      for (const [k, v] of extra) body.append(k, v);
      body.append('SortField', 'datum_pridania'); body.append('SortDirection', 'desc'); body.append('PageNumber', String(p));
      await sleep(SITE_DELAY_MS);
      const r = await getTextPatient(api, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8', 'x-requested-with': 'XMLHttpRequest', referer: `${u.origin}/vozidla` }, body: body.toString() });
      if (r.status !== 200) { warnings.push(`liste Hedin (${label}), page ${p} : HTTP ${r.status}`); return { list, filtered, all, ok: false }; }
      pages++;
      if (p === 1) {
        filtered = hedinCount(r.text, 'CarsFilteredCount'); all = hedinCount(r.text, 'CarsCount');
        last = hedinCount(r.text, 'CarsPageCount') ?? 1;
        if (filtered == null) { warnings.push(`liste Hedin (${label}) : totaux absents de la réponse`); return { list, filtered, all, ok: false }; }
      }
      const cards = parseHedinCards(r.text, u.origin);
      list.push(...cards);
      if (cards.length === 0) break;
    }
    return { list, filtered, all, ok: true };
  };
  const main = await read([], 'liste');
  // Filtre de site ignoré : la liste du groupe entier (le plus grand site, Tuhovská 4 + 45, en a ≈ 26 %) → refus.
  if (main.filtered != null && main.all != null && main.all > 100 && main.filtered > main.all * 0.6) throw new Error(`Hedin : ${main.filtered} voitures sur ${main.all} pour le site ${sites.join(';')} — filtre de site ignoré ? relevé abandonné (rien marqué disparu)`);
  const byId = new Map<string, DealerVehicle>();
  for (const v of main.list) if (!byId.has(v.external_id)) byId.set(v.external_id, { ...v, location });
  const declared = main.filtered;
  if (byId.size > 0) {
    const vat = await read([['FilterData[MoznyOdpocetDph]', 'true']], 'TVA récupérable');
    if (vat.ok && (vat.filtered ?? 0) <= (declared ?? 0)) for (const v of vat.list) { const x = byId.get(v.external_id); if (x && !/TVA récupérable/.test(x.title)) x.title = `${x.title} · TVA récupérable`; }
    else if (vat.ok) warnings.push(`passe « TVA récupérable » incohérente (${vat.filtered} pour ${declared}) : ignorée`);
    if (!f.gear.length) {
      for (const [g, label] of [['Automatická', 'Automatique'], ['Manuálna', 'Manuelle']] as const) {
        const pass = await read([['FilterData[Prevodovka][]', g]], `boîte ${g}`);
        if (pass.ok && (pass.filtered ?? 0) < (declared ?? 0) + 1) for (const v of pass.list) { const x = byId.get(v.external_id); if (x) x.gearbox = label; }
      }
    }
  }
  const vehicles = [...byId.values()];
  if (declared != null && vehicles.length < declared) warnings.push(`${vehicles.length} voiture(s) lue(s) pour ${declared} annoncée(s)`);
  const noGear = vehicles.filter((v) => !v.gearbox).length;
  if (noGear) warnings.push(`${noGear} boîte(s) non classée(s) par le filtre du site : lues sur la fiche (DETAIL_READERS)`);
  return { provider: 'hedin', total: declared ?? vehicles.length, declared, vehicles, pages, warnings };
}

// ── kiaused (occasions Kia certifiées « Kia Used Car Locator », 19/11) : application used-cars.kia.eu (Kia Europe, Nuxt),
//    embarquée par kia.com (« /sk/jazdene-vozidla/stock-locator-used/ ») — 87 occasions chez 15 concessions slovaques le
//    19/11. Adresse de la fiche ADA : « https://www.kia.com/sk/jazdene-vozidla/stock-locator-used/?eddsId=<n°> » (n° du
//    localisateur Kia ; « dealerGroupId=<n°> » pour un groupe). Lecture par l'API JSON publique de l'application, sans clé
//    (les clés de carte Woosmap / Google de la page ne servent pas) : GET used-cars.kia.eu/ucl-bff/api/v1/catalogue/
//    getListingsWithFilters?language=sk&country=SK&eddsId=<n°>&page=N (pages à partir de 0, 12 par page, total
//    pageDetailsDto.totalResults) ; un n° inconnu rend 0 (vérifié le 19/11) ; chaque voiture est contrôlée (dealer.eddsId).
//    Par voiture : VIN, titre et version, prix TTC (prix HT « priceNet » → TVA récupérable), km, 1re immatriculation,
//    énergie, boîte, puissance, carrosserie, couleur, garantie, certification Kia, DATE DE PUBLICATION (68 / 87), statut.
const KIA_UCL_LOCALE: Record<string, { language: string; country: string; currency: string }> = {
  sk: { language: 'sk', country: 'SK', currency: 'EUR' }, hu: { language: 'hu', country: 'HU', currency: 'HUF' }, pl: { language: 'pl', country: 'PL', currency: 'PLN' },
  at: { language: 'de', country: 'AT', currency: 'EUR' }, de: { language: 'de', country: 'DE', currency: 'EUR' }, it: { language: 'it', country: 'IT', currency: 'EUR' },
  fr: { language: 'fr', country: 'FR', currency: 'EUR' }, nl: { language: 'nl', country: 'NL', currency: 'EUR' },
};
const KIA_UCL_FUEL: Record<string, string> = { PETROL: 'Benzín', DIESEL: 'Nafta', ELECTRIC: 'Elektrina', HYBRID: 'Hybrid', PLUG_IN_HYBRID: 'Plug-in hybrid', MILD_HYBRID: 'Mild hybrid (benzín)', LPG: 'LPG', CNG: 'CNG' };
type KiaUclCar = {
  id?: string; listingId?: string | null; vin?: string | null; title?: string | null; subTitle?: string | null; price?: string | number | null; priceNet?: string | number | null;
  fuelType?: string | null; transmission?: string | null; mileage?: { mileage?: string | number | null } | null; enginePowerKw?: number | null; enginePowerHp?: number | null;
  model?: string | null; publishDate?: string | null; firstRegistrationDate?: string | null; warrantyUntil?: string | null; isKiaCertified?: boolean | null;
  bodyType?: string | null; color?: string | null; status?: string | null; tags?: string[] | null; numberPlate?: string | null; dealerNotes?: string | null;
  thumbnails?: Array<{ mainImage?: boolean; url?: { jpg?: string } }> | null;
  dealer?: { name?: string | null; eddsId?: string | null; dealerGroupId?: string | null; address?: { city?: string | null; street?: string | null } | null } | null;
};
export function kiaUclToVehicle(c: KiaUclCar, code: string, currency: string): DealerVehicle | null {
  const id = (c.vin ?? '').trim() || c.listingId || c.id;
  if (!id) return null;
  const title = [c.title, c.subTitle].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  const price = priceOrNull(c.price);
  const net = priceOrNull(c.priceNet);
  const kw = num(c.enginePowerKw);
  const st = `${c.status ?? ''} ${(c.tags ?? []).join(' ')}`;
  const img = (c.thumbnails ?? []).find((t) => t.mainImage)?.url?.jpg ?? c.thumbnails?.[0]?.url?.jpg ?? null;
  return {
    external_id: id, url: c.id ? `https://used-cars.kia.eu/${code}/detail/${c.id}` : null,
    title: net != null && price != null && net < price ? `${title} · TVA récupérable` : title, brand: 'Kia', model: splitTitle(title).model,
    price, currency, km: num(c.mileage?.mileage), year: num(String(c.firstRegistrationDate ?? '').slice(0, 4)),
    fuel: KIA_UCL_FUEL[(c.fuelType ?? '').toUpperCase()] ?? c.fuelType ?? null,
    gearbox: /^auto/i.test(c.transmission ?? '') ? 'Automatique' : /^manu/i.test(c.transmission ?? '') ? 'Manuelle' : null,
    plate: c.numberPlate?.trim() || null, vin: c.vin?.trim() || null,
    body: [c.bodyType, c.color, c.isKiaCertified ? 'certifiée Kia' : null, c.warrantyUntil ? `garantie jusqu'au ${c.warrantyUntil}` : null, c.dealerNotes?.trim()].filter(Boolean).join(' · ') || null,
    image: img, listed_at: c.publishDate && !Number.isNaN(Date.parse(c.publishDate)) ? new Date(c.publishDate).toISOString() : null,
    status: /sold|predan/i.test(st) ? 'sold' : /reserv|rezerv/i.test(st) ? 'reserved' : price == null ? 'price_on_request' : null,
    power_ch: num(c.enginePowerHp) ?? (kw != null ? Math.round(kw * 1.35962) : null),
    location: [c.dealer?.name, c.dealer?.address?.city].filter(Boolean).join(', ') || null,
  };
}
async function scrapeKiaUsed(url: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const edds = (u.searchParams.get('eddsId') ?? '').trim();
  const group = (u.searchParams.get('dealerGroupId') ?? '').trim();
  if (!/^\d{6,}$/.test(edds) && !/^\d{6,}$/.test(group)) throw new Error('adresse Kia Used Car Locator sans concession (attendu : …/stock-locator-used/?eddsId=<n°> ou ?dealerGroupId=<n°>) : le stock national n\'est pas la vitrine d\'une concession');
  const code = u.pathname.match(/^\/([a-z]{2}(?:-[a-z]{2})?)\//)?.[1] ?? 'sk';
  const loc = KIA_UCL_LOCALE[code] ?? KIA_UCL_LOCALE.sk;
  const filter = /^\d{6,}$/.test(edds) ? `eddsId=${edds}` : `dealerGroupId=${group}`;
  const mine = (c: KiaUclCar) => (/^\d{6,}$/.test(edds) ? c.dealer?.eddsId === edds : c.dealer?.dealerGroupId === group);
  const warnings: string[] = [];
  const byId = new Map<string, DealerVehicle>();
  let declared: number | null = null, pages = 0, last = 1;
  for (let p = 0; p < Math.min(last, 40); p++) {
    await sleep(SITE_DELAY_MS);
    const r = await getTextPatient(`https://used-cars.kia.eu/ucl-bff/api/v1/catalogue/getListingsWithFilters?language=${loc.language}&country=${loc.country}&${filter}&page=${p}`, { headers: { accept: 'application/json' } });
    if (r.status !== 200) { warnings.push(`API Kia Used Car Locator, page ${p} : HTTP ${r.status}`); break; }
    let d: { vehicles?: KiaUclCar[]; pageDetailsDto?: { totalResults?: number; pageSize?: number } };
    try { d = JSON.parse(r.text); } catch { warnings.push(`API Kia Used Car Locator, page ${p} : réponse illisible`); break; }
    pages++;
    const cars = d.vehicles ?? [];
    if (p === 0) {
      declared = num(d.pageDetailsDto?.totalResults);
      last = declared != null ? Math.ceil(declared / Math.max(1, num(d.pageDetailsDto?.pageSize) ?? 12)) : 40;
    }
    // Filtre ignoré (liste du pays) : une seule voiture d'une autre concession suffit à refuser le relevé.
    const alien = cars.filter((c) => !mine(c));
    if (alien.length) throw new Error(`API Kia Used Car Locator : ${alien.length} voiture(s) d'une autre concession pour « ${filter} » — filtre ignoré, relevé abandonné (rien marqué disparu)`);
    for (const c of cars) { const v = kiaUclToVehicle(c, code, loc.currency); if (v && !byId.has(v.external_id)) byId.set(v.external_id, v); }
    if (cars.length === 0 || (declared != null && byId.size >= declared)) break;
  }
  const vehicles = [...byId.values()];
  if (declared != null && vehicles.length < declared) warnings.push(`${vehicles.length} voiture(s) lue(s) pour ${declared} annoncée(s)`);
  return { provider: 'kiaused', total: declared ?? vehicles.length, declared, vehicles, pages, warnings };
}

// ── todosjazdene (vitrine du groupe Todos, Slovaquie, 19/11) : todosjazdene.sk (Laravel + Inertia) — occasions, neuves et
//    démonstrations des pobočky Todos (Škoda, Toyota, Peugeot, CUPRA… ; ≈ 750 voitures). Adresse de la fiche ADA : la
//    liste filtrée par pobočka « /ponuka?branch[0]=<n°> » (toutes catégories) ou « /ponuka/jazdene?branch[0]=<n°> »
//    (occasions) ; sans pobočka, refus (tout le groupe n'est pas la vitrine d'une concession) ; une pobočka absente de la
//    liste du site (props.branches) est refusée (un n° inconnu rend 0, vérifié le 19/11) ; un filtre ignoré (autant de
//    voitures que sans filtre) fait échouer le relevé. Une voiture peut figurer sous deux pobočky (le site la rattache aux
//    deux : Toyota de Trenčín Peugeot listées sous Trenčín Toyota). L'état de la page est dans
//    <div id="app" data-page="…"> (JSON échappé) : props.cars = pagination Laravel (12 par page, « page=N », total). Par
//    voiture : titre et version, prix et prix remisé, 1re immatriculation (jj/mm/aaaa), TVA récupérable, vendue (« sold »: 1,
//    encore affichée SANS prix : statut « sold »), catégories (Jazdené / Nové / Predvádzacie…). Énergie et boîte : relues par les filtres du site (« fuel[0]=<id> »,
//    « transmission[0]=<id> », listes props.filterOptions — vérifiés le 19/11 : 27 essence et 18 manuelles sur 100 à
//    Ružomberok) ; km : fiche « /ponuka/<id>/<slug> » (DETAIL_READERS ; VIN et puissance y sont aussi). Pas de date de
//    mise en ligne publiée.
type TodosCar = {
  id?: number; price?: string | number | null; price_sale?: string | number | null; registration?: string | null; registration_year?: string | null;
  vat_deduction?: boolean | null; image?: string | null; sold?: number | boolean | null; sold_visible?: boolean | null; title_url?: string | null; title?: string | null;
  lang?: { desc?: string | null } | null; categories?: Array<{ lang?: { title?: string | null } | null }> | null; features_lang?: Array<{ feature_id?: number }> | null;
};
type TodosOption = { id?: number; label?: string | null; lang?: { title?: string | null } | null };
/** JSON d'un attribut HTML (data-page) : entités de htmlspecialchars, « &amp; » en dernier. */
const attrJson = (s: string): unknown => JSON.parse(s.replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
/** État Inertia d'une page todosjazdene.sk (fonction pure). */
export function todosState(html: string): { component: string | null; cars: TodosCar[] | null; total: number | null; last: number; branches: Array<{ id?: number; city?: string | null; address?: string | null; lang?: { title?: string | null } | null }>; fuel: TodosOption[]; transmission: TodosOption[]; car: Record<string, unknown> | null } | null {
  const m = html.match(/<div id="app" data-page="([^"]*)"/);
  if (!m) return null;
  let d: { component?: string; props?: { cars?: { data?: TodosCar[]; total?: number; last_page?: number }; branches?: Array<{ id?: number; city?: string | null; address?: string | null; lang?: { title?: string | null } | null }>; filterOptions?: { fuel?: TodosOption[]; transmission?: TodosOption[] }; car?: Record<string, unknown> } };
  try { d = attrJson(m[1]) as typeof d; } catch { return null; }
  const p = d.props ?? {};
  return { component: d.component ?? null, cars: p.cars?.data ?? null, total: num(p.cars?.total), last: num(p.cars?.last_page) ?? 1, branches: p.branches ?? [], fuel: p.filterOptions?.fuel ?? [], transmission: p.filterOptions?.transmission ?? [], car: p.car ?? null };
}
export function todosToVehicle(c: TodosCar, origin: string, location: string | null): DealerVehicle | null {
  if (c.id == null) return null;
  const base = (c.title ?? '').trim();
  const { brand, model } = splitTitle(base);
  let desc = (c.lang?.desc ?? '').replace(/\s+/g, ' ').trim();
  // « Škoda Octavia » + « Octavia Combi Extra… » / « Toyota Corolla cross 1.8 CVT… » : la version ne répète pas le titre.
  for (const lead of [base, model ?? '', brand ?? '']) if (lead && desc.toLowerCase().startsWith(lead.toLowerCase())) { desc = desc.slice(lead.length).trim(); break; }
  const title = [base, desc].filter(Boolean).join(' ');
  const price = priceOrNull(c.price_sale) ?? priceOrNull(c.price);
  const before = priceOrNull(c.price);
  const cats = (c.categories ?? []).map((x) => x.lang?.title?.trim()).filter((x): x is string => !!x);
  const feats = new Set((c.features_lang ?? []).map((x) => x.feature_id));
  // « sold »: 1 = vendue, encore affichée (sans prix) ; « sold_visible » seul n'est que le réglage d'affichage (19/11 :
  // 6 Lexus de démonstration en vente avec sold 0, sold_visible true).
  const sold = Number(c.sold ?? 0) === 1 || c.sold === true;
  // Neuve (catégorie « Nové » sans « Predvádzacie ») : 0 km ; occasion et démonstration : km de la fiche (DETAIL_READERS).
  const isNew = cats.some((x) => /^nov/i.test(x)) && !cats.some((x) => /^predv|^jazden/i.test(x));
  return {
    external_id: String(c.id), url: `${origin}/ponuka/${c.id}/${c.title_url ?? ''}`.replace(/\/$/, ''), title: c.vat_deduction ? `${title} · TVA récupérable` : title,
    brand, model, price, currency: 'EUR', km: isNew ? 0 : null, year: num(c.registration_year) ?? yearOf(c.registration ?? null), fuel: null,
    gearbox: feats.has(18) ? 'Automatique' : feats.has(17) ? 'Manuelle' : gearboxOfVersion(desc) ?? (/\bautomat|\bDSG\b|\bCVT\b|\bDCT\b|\bAT\d?\b/i.test(desc) ? 'Automatique' : /\bmanu[áa]l|\bMT\d?\b|\d\s?MT\b/i.test(desc) ? 'Manuelle' : null),
    plate: null, vin: null, body: [...cats, before != null && price != null && before > price ? `prix barré ${before} €` : null].filter(Boolean).join(' · ') || null,
    image: c.image ?? null, listed_at: null, status: sold ? 'sold' : price == null ? 'price_on_request' : null, power_ch: powerFromText(desc), location,
  };
}
/** Fiche « /ponuka/<id>/<slug> » : km (mileage), énergie (fuel_lang), boîte (transmission_lang), 1re immatriculation, prix. */
export function readTodosDetail(html: string): DetailFields {
  const car = todosState(html)?.car as { mileage?: number | null; registration?: string | null; price?: string | null; price_sale?: string | null; fuel_lang?: { title?: string | null } | null; transmission_lang?: { title?: string | null } | null } | null | undefined;
  if (!car) return {};
  return { km: num(car.mileage), fuel: car.fuel_lang?.title ?? null, gearbox: gearboxOf(car.transmission_lang?.title ?? null), year: yearOf(car.registration ?? null), price: priceOrNull(car.price_sale) ?? priceOrNull(car.price) };
}
async function scrapeTodosJazdene(url: string, firstHtml: string): Promise<DealerStockResult> {
  const u = new URL(url);
  const branchKeys = [...u.searchParams.keys()].filter((k) => /^branch\[\d*\]$/.test(k));
  const branches = branchKeys.flatMap((k) => u.searchParams.getAll(k)).filter((x) => /^\d+$/.test(x));
  if (!branches.length) throw new Error('adresse todosjazdene.sk sans pobočka (attendu : …/ponuka?branch[0]=<n°>) : tout le groupe Todos n\'est pas la vitrine d\'une concession');
  const st = todosState(firstHtml);
  if (!st || st.cars == null) throw new Error('page todosjazdene.sk sans liste Inertia lisible (<div id="app" data-page>) : format changé, ou adresse qui n\'est pas une liste « /ponuka »');
  const known = new Map(st.branches.filter((b) => b.id != null).map((b) => [String(b.id), b]));
  if (known.size) {
    const unknown = branches.filter((b) => !known.has(b));
    if (unknown.length) throw new Error(`todosjazdene.sk : pobočka inconnue (${unknown.join(', ')}) — absente de la liste du site (${[...known.entries()].map(([k, b]) => `${k} ${b.lang?.title ?? b.city ?? ''}`).join(' ; ')})`);
  }
  const location = branches.map((b) => { const x = known.get(b); return x ? [x.lang?.title, x.address, x.city].filter(Boolean).join(', ') : `pobočka ${b}`; }).join(' + ');
  const warnings: string[] = [];
  let pages = 0;
  const read = async (extra: Array<[string, string]>, first: ReturnType<typeof todosState> | null, label: string): Promise<{ cars: TodosCar[]; total: number | null; ok: boolean }> => {
    const out: TodosCar[] = [];
    let total: number | null = null, last = 1;
    for (let p = 1; p <= Math.min(last, 60); p++) {
      let s = p === 1 ? first : null;
      if (!s) {
        const x = new URL(url);
        for (const [k, v] of extra) x.searchParams.set(k, v);
        x.searchParams.set('page', String(p));
        await sleep(SITE_DELAY_MS);
        const r = await getTextPatient(x.toString());
        if (r.status !== 200) { warnings.push(`liste Todos (${label}), page ${p} : HTTP ${r.status}`); return { cars: out, total, ok: false }; }
        s = todosState(r.text);
        if (!s || s.cars == null) { warnings.push(`liste Todos (${label}), page ${p} : état illisible`); return { cars: out, total, ok: false }; }
      }
      pages++;
      if (p === 1) { total = s.total; last = s.last; }
      out.push(...s.cars);
      if (s.cars.length === 0) break;
    }
    return { cars: out, total, ok: true };
  };
  const main = await read([], u.searchParams.has('page') ? null : st, 'liste');
  // Contrôle du filtre : la même liste SANS pobočka (même chemin) doit en compter davantage — sinon le site a ignoré le
  // filtre et rend le groupe entier. La fiche d'une voiture ne peut pas servir de preuve : une voiture peut être rattachée à
  // deux pobočky (19/11 : des Toyota de « Todos Trenčín Peugeot », Bratislavská 1789, listées aussi sous « Todos Trenčín
  // Toyota », Belá 7387 ; la 5 « Ružomberok Škoda/Toyota » rend aussi la 8 cachée « Ružomberok Toyota », même adresse).
  if (main.total != null && main.total > 0 && known.size > 1) {
    const all = new URL(url);
    for (const k of branchKeys) all.searchParams.delete(k);
    all.searchParams.delete('page');
    await sleep(SITE_DELAY_MS);
    const r = await getTextPatient(all.toString());
    const t = r.status === 200 ? todosState(r.text)?.total ?? null : null;
    pages++;
    if (t != null && main.total >= t) throw new Error(`todosjazdene.sk : ${main.total} voitures pour la pobočka ${branches.join(' / ')}, autant que tout le groupe (${t}) — filtre ignoré, relevé abandonné (rien marqué disparu)`);
    if (t == null) warnings.push(`liste de contrôle sans pobočka illisible (HTTP ${r.status}) : filtre de pobočka non vérifié`);
  }
  const byId = new Map<string, DealerVehicle>();
  for (const c of main.cars) { const v = todosToVehicle(c, u.origin, location); if (v && !byId.has(v.external_id)) byId.set(v.external_id, v); }
  const declared = main.total;
  // Énergie et boîte : une passe par valeur des filtres du site (chaque passe ne rend que ses voitures : peu de pages).
  if (byId.size > 0) {
    const passes: Array<[string, TodosOption, 'fuel' | 'gearbox']> = [
      ...(u.searchParams.has('fuel[0]') ? [] : st.fuel.map((o) => ['fuel[0]', o, 'fuel'] as [string, TodosOption, 'fuel'])),
      ...(u.searchParams.has('transmission[0]') ? [] : st.transmission.map((o) => ['transmission[0]', o, 'gearbox'] as [string, TodosOption, 'gearbox'])),
    ];
    for (const [key, o, field] of passes) {
      if (o.id == null) continue;
      const label = (o.label ?? o.lang?.title ?? '').trim();
      const pass = await read([[key, String(o.id)]], null, `${key}=${o.id}`);
      if (!pass.ok || (pass.total ?? 0) > (declared ?? 0)) continue; // filtre ignoré : la passe rendrait tout
      for (const c of pass.cars) {
        const v = byId.get(String(c.id));
        if (!v) continue;
        if (field === 'fuel') v.fuel = label || v.fuel;
        else v.gearbox = gearboxOf(label) ?? v.gearbox;
      }
    }
  }
  const vehicles = [...byId.values()];
  if (declared != null && vehicles.length < declared) warnings.push(`${vehicles.length} voiture(s) lue(s) pour ${declared} annoncée(s)`);
  if (vehicles.length) warnings.push('km (et VIN, puissance) seulement sur la fiche : lus par DETAIL_READERS (200 par relevé)');
  return { provider: 'todosjazdene', total: declared ?? vehicles.length, declared, vehicles, pages, warnings };
}

export async function fetchDealerStock(url: string, onProgress?: StockProgress): Promise<DealerStockResult> {
  const first = await getTextPatient(url); // 04/11 : MotorK (Sofibrie, SIPA) répond 429 dès la première page après une rafale
  // 30/11 : le portail Suzuki allemand (haendler.suzuki.de) répond 404 sur la page « fahrzeugboerse » de certaines concessions
  // tout en servant la même appli Vue, et son API rend bien leurs voitures (Gerhards 1, Helmering 2) : lue quand même.
  if (first.status !== 200 && !(first.status === 404 && detectDealerProvider(first.text) === 'suzukide')) throw new Error(`page du stock : HTTP ${first.status}`);
  const provider = detectDealerProvider(first.text);
  if (!provider) {
    const title = first.text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, ' ').trim() ?? null;
    const hints = siteHints(first.text);
    throw new UnknownDealerSiteError(
      `site vitrine non reconnu (ni ${PROVIDERS_KNOWN.join(', ni ')})${hints.length ? ` — indices : ${hints.join(', ')}` : ''}`,
      { host: new URL(url).hostname, url, title, hints },
    );
  }
  if (provider === 'kamux') return scrapeKamux(url);
  if (provider === 'openflex') return scrapeOpenflex(url, first.text);
  if (provider === 'autopolis') return scrapeAutopolis(url, first.text);
  if (provider === 'webspark') return scrapeWebspark(url, first.text);
  if (provider === 'catalogpager') return scrapeCatalogPager(url, first.text);
  if (provider === 'flexicar') return scrapeFlexicar(url);
  if (provider === 'interstrip') return scrapeInterstrip(url, first.text);
  if (provider === 'shopware') return scrapeShopware(url, first.text);
  if (provider === 'wpcarsync') return scrapeWpcarsync(url, first.text);
  if (provider === 'divivoertuig') return scrapeDiviVoertuig(url, first.text);
  if (provider === 'carwp') return scrapeCarWp(url, first.text);
  if (provider === 'regeljelease') return scrapeRegeljelease(url, first.text);
  if (provider === 'vgrf') return scrapeVgrf(url, first.text);
  if (provider === 'yooflex') return scrapeYooflex(url, first.text);
  if (provider === 'dutchvans') return scrapeDutchvans(url, first.text);
  if (provider === 'vehiclelistapi') return scrapeVehicleListApi(url);
  if (provider === 'rswusato') return scrapeRswUsato(url, first.text);
  if (provider === 'cardveicolo') return scrapeCardVeicolo(url, first.text);
  if (provider === 'youcan') return scrapeYoucan(url, first.text);
  if (provider === 'ibilista') return scrapeIbiLista(url, first.text);
  if (provider === 'nuxtvehicles') return scrapeNuxtVehicles(url, first.text);
  if (provider === 'autoit') return scrapeAutoIt(url, first.text);
  if (provider === 'occasionload') return scrapeOccasionLoad(url, first.text);
  if (provider === 'easysite') return scrapeEasysite(url, first.text);
  if (provider === 'productfilter') return scrapeProductFilter(url, first.text);
  if (provider === 'carsgrid') return scrapeCarsGrid(url, first.text);
  if (provider === 'carclicked') return scrapeCarClicked(url, first.text);
  if (provider === 'sucars') return scrapeSuCars(url, first.text);
  if (provider === 'bilinfo') return scrapeBilinfo(url, first.text);
  if (provider === 'attityde') return scrapeAttityde(url, first.text);
  if (provider === 'fluidcards') return scrapeFluidCards(url, first.text);
  if (provider === 'datavehicle') return scrapeDataVehicle(url, first.text);
  if (provider === 'jetbrugte') return scrapeJetBrugte(url, first.text);
  if (provider === 'bilinfolist') return scrapeBilinfoList(url);
  if (provider === 'caritem') return scrapeCarItem(url, first.text);
  if (provider === 'suzukinl') return scrapeSuzukiNl(url, first.text);
  if (provider === 'allwheels') return scrapeAllWheels(url, first.text);
  if (provider === 'jetcards') return scrapeJetCards(url, first.text);
  if (provider === 'tcresults') return scrapeTcResults(url, first.text);
  if (provider === 'vehicleresult') return scrapeVehicleResult(url, first.text);
  if (provider === 'datacar') return scrapeDataCar(url, first.text);
  if (provider === 'pagepreview') return scrapePagePreview(url, first.text);
  if (provider === 'sdatacars') return scrapeSdataCars(url, first.text);
  if (provider === 'fwpcatalog') return scrapeFwpCatalog(url, first.text);
  if (provider === 'carspecs') return scrapeCarSpecs(url, first.text);
  if (provider === 'bee2link') return scrapeBee2link(url, first.text);
  if (provider === 'ponukacms') return scrapePonukaCms(url, first.text);
  if (provider === 'avaggw') return scrapeAvagGw(url, first.text);
  if (provider === 'bytbilhandlare') return scrapeBytbilHandlare(url, first.text, onProgress);
  if (provider === 'facetwpcars') return scrapeFacetWpCars(url, first.text, onProgress);
  if (provider === 'niteacars') return scrapeNiteaCars(url, first.text);
  if (provider === 'kbcards') return scrapeKbCards(url, first.text, onProgress);
  if (provider === 'sitevehicles') return scrapeSiteVehicles(url, first.text);
  if (provider === 'redsuzuki') return scrapeRedSuzuki(url, first.text);
  if (provider === 'infomotori') return scrapeInfomotori(url, first.text);
  if (provider === 'vcardauto') return scrapeVcardAuto(url, first.text);
  if (provider === 'kaiscars') return scrapeKaisCars(url, first.text);
  if (provider === 'bdtcards') return scrapeBdtCards(url, first.text);
  if (provider === 'rsausedcar') return scrapeRsaUsedCar(url);
  if (provider === 'initialdatafi') return scrapeInitialDataFi(url, first.text);
  if (provider === 'bytbilap') return scrapeBytbilAp(url, first.text);
  if (provider === 'suzukide') return scrapeSuzukiDe(url);
  if (provider === 'nextcars') return scrapeNextCars(url, first.text);
  if (provider === 'eveho') return scrapeEveho(url, first.text);
  if (provider === 'autopalace') return scrapeAutopalace(url, first.text);
  if (provider === 'estorik') return scrapeEstorik(url, first.text);
  if (provider === 'acaicms') return scrapeAcai(url, first.text);
  if (provider === 'carmarketb2c') return scrapeCarmarketB2c(url, first.text);
  if (provider === 'dasweltauto') return scrapeDasWeltAuto(url, first.text);
  if (provider === 'pewneauto') return scrapePewne(url, first.text);
  if (provider === 'vwgmarket') return scrapeVwgMarket(url);
  if (provider === 'bmwused') return scrapeBmwUsed(url, first.text);
  if (provider === 'kiaosp') return scrapeKiaOsp(url);
  if (provider === 'pappas') return scrapePappas(url, first.text);
  if (provider === 'skodastock') return scrapeSkodaStock(url, first.text);
  if (provider === 'kiaihned') return scrapeKiaIhned(url, first.text);
  if (provider === 'autobazareu') return scrapeAutobazarEu(url, first.text);
  if (provider === 'hedin') return scrapeHedin(url, first.text);
  if (provider === 'kiaused') return scrapeKiaUsed(url);
  if (provider === 'todosjazdene') return scrapeTodosJazdene(url, first.text);
  if (provider === 'audaris') return scrapeAudaris(url, first.text);
  if (provider === 'kleynvans') return scrapeKleynVans(url, first.text);
  if (provider === 'ocasionplus') return scrapeOcasionPlus(url, first.text);
  if (provider === 'autralis') return scrapeAutralis(url);
  if (provider === 'carlution') return scrapeCarlution(url, first.text, first.headers);
  if (provider === 'autosphere') return scrapeAutosphere(url);
  if (provider === 'carsearchwp') return scrapeCarSearchWp(url);
  if (provider === 'stocklisting') return scrapeStockListing(url, first.text);
  if (provider === 'sfxlisting') return scrapeSfxListing(url, first.text);
  if (provider === 'infinit') return scrapeInfinit(url, first.text);
  if (provider === 'pxcamm') return scrapePxcAmm(url, first.text);
  if (provider === 'jpauto') return scrapeJpAuto(url, first.text);
  if (provider === 'fwcars') return scrapeFwCars(url, first.text);
  if (provider === 'mbmauto') return scrapeMbm(url, first.text);
  if (provider === 'dunaauto') return scrapeDunaAuto(url, first.text);
  if (provider === 'schiller') return scrapeSchiller(url, first.text);
  if (provider === 'petranyi') return scrapePetranyi(url, first.text);
  if (provider === 'leierauto') return scrapeLeier(url, first.text);
  if (provider === 'jetlisting') return scrapeJetListing(url, first.text);
  if (provider === 'gatsbyvehicles') return scrapeGatsbyVehicles(url);
  if (provider === 'dvnl') return scrapeDv(url, first.text);
  if (provider === 'dvapi') return scrapeDvApi(url, first.text);
  if (provider === 'datamotive') return scrapeDatamotive(url, first.text, onProgress);
  if (provider === 'dtcvm') return scrapeDtcVm(url, first.text);
  if (provider === 'carcards') return scrapeCarCards(url, first.text);
  if (provider === 'autrado') return scrapeAutrado(url, first.text);
  if (provider === 'carzilla') return scrapeCarzilla(url, first.text);
  if (provider === 'cfdnext') return scrapeCfdnext(url, first.text);
  if (provider === 'hexon') return scrapeHexon(url, first.text);
  if (provider === 'listerpage') return scrapeListerpage(url, first.text);
  if (provider === 'cmsms') return scrapeCmsms(url, first.text);
  if (provider === 'dmapi') return scrapeDmApi(url, first.text);
  if (provider === 'cartelcaw') return scrapeCartelCaw(url, first.text);
  return scrapeAutodata(url, first.text, first.headers);
}

/** RELEVÉS LAISSÉS « EN COURS » (03/11) : un redémarrage du worker (déploiement) tue la lecture en vol et la
 *  ligne restait « running » pour toujours (BYMYCAR 16/10). Au démarrage, toute ligne en cours depuis plus de
 *  2 h est marquée échouée, en le disant. */
export async function failStaleStockRuns(): Promise<void> {
  const sb = supabase as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const cutoff = new Date(Date.now() - 2 * 3600_000).toISOString();
  const { data, error } = await sb.from('network_stock_runs').update({ status: 'failed', error: 'interrompu : le worker a redémarré pendant le relevé (déploiement) — relance-le', finished_at: new Date().toISOString() })
    .eq('status', 'running').lt('started_at', cutoff).select('id');
  if (error) console.warn('[DEALER_STOCK] relevés interrompus : lecture impossible —', error.message);
  else if ((data ?? []).length) console.warn(`[DEALER_STOCK] ${(data ?? []).length} relevé(s) laissé(s) « en cours » par un redémarrage marqué(s) interrompu(s)`);
}

export interface DealerStockSummary {
  provider: DealerProvider; total: number; newCount: number; goneCount: number; priceChanges: number; pages: number; warnings: string[]; runId: string | null;
}

/** VITRINE PARTAGÉE (03/11, Channing : « partage le relevé entre les fiches avec la même vitrine ») : même hôte
 *  (sans www), même chemin, mêmes paramètres = même stock. BYMYCAR : quatre fiches (Villeneuve-Loubet, Noisy,
 *  Paris, Toulon), un seul site du groupe. */
export function showcaseKey(url: string | null | undefined): string | null {
  try {
    const u = new URL(String(url ?? '').trim());
    if (!/^https?:$/.test(u.protocol)) return null;
    return `${u.hostname.toLowerCase().replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '').toLowerCase()}${u.search}`;
  } catch { return null; }
}
/** Les autres fiches de la carte qui pointent sur la même vitrine. */
export async function showcaseSiblings(contactId: string, url: string): Promise<Array<{ id: string; name: string }>> {
  const key = showcaseKey(url);
  if (!key) return [];
  const sb = supabase as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const host = key.split('/')[0];
  // 30/11 : par pages — un portail d'importateur (une adresse par concession, même hôte) peut porter plus de 500 fiches.
  const { data } = await pageAll<{ id: string; name: string; website: string | null }>((from, to) => sb.from('network_contacts').select('id,name,website').ilike('website', `%${host}%`).order('id').range(from, to), 20_000);
  return ((data ?? []) as Array<{ id: string; name: string; website: string | null }>)
    .filter((c) => c.id !== contactId && showcaseKey(c.website) === key)
    .map((c) => ({ id: c.id, name: c.name }));
}

/** Ce qu'une fiche détail rend : un champ absent ou null = inconnu (jamais un écrasement d'une valeur connue). */
export interface DetailFields { gearbox?: string | null; fuel?: string | null; km?: number | null; year?: number | null; price?: number | null; listed_at?: string | null }
export type DetailField = keyof DetailFields;
/** Un lecteur de fiche : les champs qu'il sait rendre (un véhicule n'est relu que si l'un d'eux manque), et la lecture. */
export interface DetailReader { fields: DetailField[]; read: (html: string) => DetailFields; /** fiches lues au plus par relevé pour ce lecteur (site qui limite le débit) */ max?: number }
/** UNE ÉLECTRIQUE N'A PAS DE BOÎTE MANUELLE (18/11, Bony : 9 électriques neuves sur 24 annoncées « Manuelle » par le
 *  site — Scénic, R5, Mégane E-Tech, Spring) : rapport unique, comparée comme une automatique. */
// 19/11 : une électrique SANS boîte publiée l'est aussi (rapport unique, aucune électrique à boîte manuelle) — 138 voitures
// de SIPA et Bony restaient sans boîte.
export const evGearbox = (gearbox: string | null, fuel: string | null): string | null =>
  fuelFamily(fuel) === 'electric' && (!gearbox || gearboxFamily(gearbox) === 'manual') ? 'Automatique' : gearbox;
/** Un prix inférieur à ce ratio du nouveau prix lu était une lecture fausse (remise, mensualité), pas un prix (18/11). */
export const MISREAD_PRICE_RATIO = 0.35;
/** Relevé partiel (18/11) : moins de 95 % du total que le site annonce — aucune voiture n'est alors marquée disparue. */
export const isPartialRead = (read: number, declared: number | null): boolean => declared != null && declared > 0 && read < declared * 0.95;

/** IDENTIFIANTS TOUS CHANGÉS (18/11, Bierschneider : refonte du site, carzilla → cfdnext, aucun numéro commun entre
 *  les 6 360 voitures de l'ancien site et les 6 426 du nouveau). Sans reprise, le premier relevé sur la nouvelle
 *  adresse marquait tout l'ancien stock « disparu » — 6 360 fausses ventes dans les palmarès — et tout le nouveau
 *  « nouveau ». Règle : quand moins de 5 % des voitures en stock en base sont revues sous leur numéro (relevé complet,
 *  au moins 20 voitures connues), chaque voiture connue est cherchée dans la nouvelle lecture, sans ambiguïté
 *  (une seule de chaque côté) : par le VIN ; puis, pour une occasion (≥ 1 000 km), par marque + km + année ; puis par
 *  le début du titre + le prix, km à 5 % près quand les deux le donnent. Preuve sur Bierschneider (13/11 → 18/11) :
 *  4 364 occasions retrouvées par marque + km + année, toutes à moins de 15 % de prix ; 1 077 de plus par titre +
 *  prix. Une voiture retrouvée garde sa ligne (première vue, historique des prix) sous son nouveau numéro ; les
 *  autres sortent normalement (ventes entre deux relevés, ou neuves identiques indiscernables). Fonction pure. */
export type ChangedIdRow = { external_id: string; brand?: string | null; title?: string | null; km?: number | null; year?: number | null; price?: number | null; vin?: string | null };
export const CHANGED_IDS_RATIO = 0.05;
export function matchChangedIds(known: ChangedIdRow[], vehicles: DealerVehicle[]): Map<string, string> {
  const out = new Map<string, string>();
  const taken = new Set<string>();
  const brandKey = (b: string | null | undefined) => { const s = (b ?? '').toLowerCase().replace(/[^a-z]/g, ''); return ({ vw: 'volkswagen', mercedes: 'mercedesbenz' } as Record<string, string>)[s] ?? s; };
  const titleKey = (t: string | null | undefined) => (t ?? '').replace(/·.*$/, '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30);
  type Row = ChangedIdRow | DealerVehicle;
  const tier = (key: (r: Row) => string | null, agree?: (r: ChangedIdRow, v: DealerVehicle) => boolean) => {
    const left = known.filter((r) => !out.has(r.external_id));
    const fresh = vehicles.filter((v) => !taken.has(v.external_id));
    const count = (xs: Row[]) => { const m = new Map<string, number>(); for (const x of xs) { const k = key(x); if (k) m.set(k, (m.get(k) ?? 0) + 1); } return m; };
    const nOld = count(left), nNew = count(fresh);
    const byKey = new Map<string, DealerVehicle>();
    for (const v of fresh) { const k = key(v); if (k && nNew.get(k) === 1) byKey.set(k, v); }
    for (const r of left) {
      const k = key(r);
      const v = k && nOld.get(k) === 1 ? byKey.get(k) : undefined;
      if (!v || (agree && !agree(r, v))) continue;
      out.set(r.external_id, v.external_id); taken.add(v.external_id);
    }
  };
  tier((r) => (r.vin && r.vin.length >= 11 ? r.vin.toUpperCase() : null));
  tier((r) => ((r.km ?? 0) >= 1000 && r.year ? `${brandKey(r.brand)}|${r.km}|${r.year}` : null));
  tier((r) => (r.price && titleKey(r.title).length >= 12 ? `${titleKey(r.title)}|${r.price}` : null),
    (r, v) => r.km == null || v.km == null || Math.abs(r.km - v.km) <= Math.max(50, r.km * 0.05));
  return out;
}
/** Fiches lues au plus par relevé (le reste au relevé suivant, nouveaux d'abord) et pause entre deux fiches d'un site. */
export const DETAIL_MAX_PER_RUN = 200;
const DETAIL_DELAY_MS = 350;
/** Boîte de la fiche DMD (13/11) : « Boîte de vitesse : Manuelle / Auto Séquent. / Rob Double Embray ». */
export function readDmdDetail(html: string): DetailFields {
  const v = unesc(html.match(/Bo[iî]te de vitesses?<\/span>\s*<span>([^<]+)<\/span>/i)?.[1] ?? '').trim();
  // « Rob Double Embray » (robotisée à double embrayage, DMD 13/11) = automatique.
  return { gearbox: gearboxFr(v) }; // « A Var Continu » (variateur) = Automatique, comme Rob Double / Simple Embray
}
/**
 * ENRICHISSEMENT PAR FICHE DÉTAIL (14/11, mission « 100 % des vitrines lues, et lues en entier ») — généralise la
 * boîte lue sur la fiche DMD du 13/11 : pour un lecteur dont la liste ne donne pas tout, la fiche de chaque véhicule
 * rend ce qui manque (boîte, énergie, km, année, prix). Nouveaux véhicules d'abord, DETAIL_MAX_PER_RUN fiches par
 * relevé, une à la fois avec une pause, jamais par Zyte ; une valeur lue n'écrase jamais une valeur de la liste.
 */
/** Boîte de la fiche Auto Palace (18/11) : « Prevodovka: » / « Automatická » ou « Manuálna ». */
export function readAutopalaceDetail(html: string): DetailFields {
  const v = htmlText(html.match(/Prevodovka:<\/div>\s*<div class="cell">([^<]+)</i)?.[1] ?? '');
  return { gearbox: /manu/i.test(v) ? 'Manuelle' : /auto/i.test(v) ? 'Automatique' : v || null };
}
/** Fiche autodata « /occasions-kopen/<id>-<titre> » (13/11, Krimpenerwaard : la carte de la liste n'a que titre, prix,
 *  « 69.968 km - 2019 ») : « <li>Brandstof<strong>Benzine</strong></li> », Transmissie, Tellerstand, Bouwjaar ; repli sur
 *  le bandeau « <h6>Brandstof</h6><h5>Benzine</h5> » (kmstand, « Transmissie: ») ; prix « <em>€ </em>16.945,- ». */
export function readAutodataDetail(html: string): DetailFields {
  const li = (label: string) => htmlText(html.match(new RegExp(`<li>\\s*${label}\\s*<strong>([\\s\\S]*?)<\\/strong>`, 'i'))?.[1] ?? '');
  const head = (label: string) => htmlText(html.match(new RegExp(`<h6>\\s*${label}:?\\s*<\\/h6>\\s*<h5>([\\s\\S]*?)<\\/h5>`, 'i'))?.[1] ?? '');
  const kmTxt = li('Tellerstand') || head('kmstand');
  return {
    fuel: li('Brandstof') || head('Brandstof') || null,
    gearbox: gearboxOf(li('Transmissie') || head('Transmissie') || null),
    km: /\d/.test(kmTxt) ? num(kmTxt.replace(/[^\d]/g, '')) : null,
    year: yearOf(li('Bouwjaar') || head('Bouwjaar')),
    price: euro(htmlText(html.match(/class="aanbod-product-price">\s*<h3>([\s\S]*?)<\/h3>/)?.[1] ?? '')),
  };
}
/** Fiche openflex (18/11, Vikings) : <ul class="grille-3 caracteristiques"> avec <li class="km">102666 km</li>,
 *  <li class="boite">Boîte automatique</li>, <li class="carburant">Essence / Courant Electrique</li>,
 *  <li class="date">30-09-2020</li> ; prix <span class="prixspan">22 990€</span>. */
export function readOpenflexDetail(html: string): DetailFields {
  const ul = html.match(/<ul class="grille-3 caracteristiques">([\s\S]*?)<\/ul>/)?.[1] ?? '';
  const li = (c: string) => htmlText(ul.match(new RegExp(`<li class="${c}">([\\s\\S]*?)<\\/li>`))?.[1] ?? '') || null;
  const boite = li('boite'), fuel = li('carburant');
  return {
    gearbox: !boite ? null : /automati/i.test(boite) ? 'Automatique' : /manuel/i.test(boite) ? 'Manuelle' : boite,
    fuel: fuel && /\/.*lectri/i.test(fuel) ? `Hybride ${fuel}` : fuel,
    km: num(li('km')?.replace(/km/i, '').replace(/[\s .]/g, '')),
    year: num(li('date')?.match(/\b((?:19|20)\d{2})\b/)?.[1]),
    price: priceOrNull((html.match(/<span class="prixspan">([^<]*)<\/span>/)?.[1] ?? '').replace(/[^\d]/g, '')),
  };
}
export const DETAIL_READERS: Partial<Record<DealerProvider, DetailReader>> = {
  catalogpager: { fields: ['gearbox'], read: readDmdDetail },
  openflex: { fields: ['gearbox', 'fuel'], read: readOpenflexDetail },
  // autodata : la liste donne prix, km, année ; la fiche donne l'énergie et la boîte (km / année en secours).
  autodata: { fields: ['fuel', 'gearbox', 'km', 'year'], read: readAutodataDetail },
  // cmsms (Louwman) : secours seulement — la boîte vient des passes filtrées « Transmissie » de la liste.
  cmsms: { fields: ['gearbox'], read: readCmsmsDetail },
  // dmapi (Pon) : secours seulement — l'API Datamotive rend énergie, km, année, boîte.
  dmapi: { fields: ['gearbox', 'fuel', 'km', 'year'], read: readDatamotiveDetail },
  autopalace: { fields: ['gearbox'], read: readAutopalaceDetail },
  stocklisting: { fields: ['gearbox', 'year'], read: readStockListingDetail },
  sfxlisting: { fields: ['year'], read: readSfxDetail },
  // autrado (Autexx, MFH) : km et année des rares voitures que le moteur de recherche n'a pas données ; jamais le prix
  // (Autexx le réserve aux comptes connectés : « Nach Login »).
  autrado: { fields: ['km', 'year'], read: (html) => readAutradoDetail(html) },
  // wpcarsync (Voets) : secours du filtre « Kraftstoff » du site.
  wpcarsync: { fields: ['fuel'], read: readWpcarsyncDetail },
  // cfdnext (Bierschneider) : km des neuves (la liste n'en donne pas, la fiche dit « 10 km ») ; jamais l'année d'une neuve.
  cfdnext: { fields: ['km'], read: readCfdnextDetail },
  // pewneauto (Toyota Hongrie) : la boîte que la version ne dit pas (« Váltó » de la fiche).
  pewneauto: { fields: ['gearbox'], read: readPewneDetail },
  // pappas (Hongrie) : la boîte n'est pas sur la carte (« Váltó típusa » de la fiche).
  pappas: { fields: ['gearbox'], read: readPappasDetail },
  // hedin (Slovaquie) : la boîte que les passes « Prevodovka » du site n'ont pas classée (« Typ prevodovky » de la fiche),
  // l'énergie des reprises dont la carte ne la dit pas (« Typ paliva »).
  hedin: { fields: ['gearbox', 'fuel'], read: readHedinDetail },
  // todosjazdene (Slovaquie) : km (seulement sur la fiche) ; énergie et boîte en secours des passes filtrées de la liste.
  todosjazdene: { fields: ['km', 'fuel', 'gearbox'], read: readTodosDetail },
  // autobazareu (Slovaquie) : DATE DE MISE EN LIGNE de l'annonce (« createdAt », seulement sur la fiche) — demande
  // `listed_at` dans DetailFields (la plus ancienne date connue est gardée à l'enregistrement) ; 40 fiches au plus par
  // relevé (`max`) : le proxy du site répond 503 après ≈ 55 requêtes rapprochées (vérifié le 19/11).
  autobazareu: { fields: ['listed_at'], read: readAutobazarDetail, max: 40 },
  // Groupes hongrois (19/11) : la fiche « export hasznaltauto » rend ce que la liste ne donne pas.
  jpauto: { fields: ['km', 'gearbox'], read: readHgSpecDetail },          // occasions : km + boîte (neuves : sur la carte)
  mbmauto: { fields: ['km', 'gearbox'], read: readHgSpecDetail },          // occasions : km ; boîte hors « 9G-TRONIC »
  petranyi: { fields: ['km', 'gearbox'], read: readHgSpecDetail },         // occasions : km
  leierauto: { fields: ['gearbox'], read: readHgSpecDetail },              // boîte absente de la désignation
  // easysite (Consilcar, 23/11) : énergie et boîte, absentes de la carte (« Combustível », « Transmissão » de la fiche).
  easysite: { fields: ['fuel', 'gearbox'], read: readEasysiteDetail },
  // carsgrid (Caripo, 25/11) : km, année et énergie, absents de la carte (« used-car-facts » de la fiche).
  carsgrid: { fields: ['km', 'year', 'fuel'], read: readUsedCarFactsDetail },
  // attityde (Ejvind Nielsen, 26/11) : la boîte, quand la version ne la dit pas (« Geartype » de la fiche).
  attityde: { fields: ['gearbox'], read: readGeartypeDetail },
  // jetbrugte (Haldrup, 26/11) : prix, km, année des voitures que la page ne montre pas (liste complète par l'API REST).
  jetbrugte: { fields: ['price', 'km', 'year', 'gearbox'], read: readJetBrugteDetail },
  // Vercruyssen (27/11) : le site répond 429 dès la 4ᵉ requête rapprochée (liste + 3 fiches au premier relevé) → 3 fiches par
  // relevé, nouvelles d'abord ; les autres se complètent aux relevés suivants (valeurs connues gardées en base).
  tcresults: { fields: ['km', 'year', 'fuel', 'gearbox'], read: readTcResultsDetail, max: 3 },
};

/** Relève le stock d'une concession de la carte et le compare au relevé précédent. Avec `prefetched` (vitrine
 *  partagée), la lecture du site est réutilisée : seul l'enregistrement et le diff sont faits pour cette fiche. */
export async function runDealerStock(contactId: string, url: string, submittedBy: string, prefetched?: DealerStockResult): Promise<DealerStockSummary> {
  const sb = supabase as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const startedAt = new Date().toISOString();
  // started_at = LE MÊME instant que first_seen_at / last_seen_at des véhicules
  // (constat Louwman 06/10 : 230 nouveaux en base, « 0 » à l'écran — la base
  // posait started_at 80 ms APRÈS le startedAt des véhicules, et l'écran
  // compare « première vue ≥ début du relevé »).
  const { data: run, error: runErr } = await sb.from('network_stock_runs').insert({ contact_id: contactId, url, status: 'running', submitted_by: submittedBy, started_at: startedAt }).select('id').single();
  if (runErr) throw new Error(/does not exist|schema cache/i.test(runErr.message) ? 'SQL du 30/09 (network_stock_*) à coller.' : runErr.message);
  const runId = (run as { id: string }).id;
  try {
    zyteCallsThisRun = 0;
    // PROGRESSION dans la ligne du relevé (03/11) : pages et véhicules lus, au plus toutes les 5 s — la fenêtre
    // de la carte les affiche pendant un relevé long, et un relevé sans progression depuis longtemps se voit.
    let lastProgressAt = 0;
    const onProgress: StockProgress = (pages, vehicles) => {
      if (Date.now() - lastProgressAt < 5000) return;
      lastProgressAt = Date.now();
      void sb.from('network_stock_runs').update({ pages, total: vehicles }).eq('id', runId);
    };
    const stock: DealerStockResult = prefetched ? { ...prefetched, warnings: [...prefetched.warnings] } : await fetchDealerStock(url, onProgress);
    // SECONDE VITRINE (12/11, Channing : « les concessions ont plusieurs vitrines, ici des utilitaires ») : lue
    // après la première, ses véhicules cumulés dans le même stock (un identifiant déjà pris est préfixé par son
    // hôte). Si elle ne se lit pas, ses véhicules du relevé précédent ne sont PAS marqués disparus.
    const keepHosts: string[] = [];
    const providerOf = new Map<string, DealerProvider>(); // véhicules de la vitrine 2 → leur lecteur
    if (!prefetched) {
      const { data: c2 } = await sb.from('network_contacts').select('website2').eq('id', contactId).maybeSingle();
      const url2 = String((c2 as { website2?: string | null } | null)?.website2 ?? '').trim();
      if (/^https?:\/\//i.test(url2) && showcaseKey(url2) !== showcaseKey(url)) {
        const host2 = (() => { try { return new URL(url2).hostname; } catch { return url2; } })();
        try {
          const s2 = await fetchDealerStock(url2, onProgress);
          const ids = new Set(stock.vehicles.map((v) => v.external_id));
          // MÊME VOITURE SUR LES DEUX VITRINES (19/11, Slovaquie : la page autobazar.eu d'une concession reprend les neuves et
          // démonstrations de son stock neuf Škoda — Todos Bratislava : 47 VIN communs sur 82 et 47) : comptée une fois, sous
          // la vitrine 1 ; le total annoncé de la vitrine 2 en est diminué.
          const vins = new Set(stock.vehicles.map((v) => (v.vin ?? '').trim().toUpperCase()).filter((x) => x.length >= 11));
          let twins = 0;
          for (const v of s2.vehicles) {
            if (v.vin && vins.has(v.vin.trim().toUpperCase())) { twins++; continue; }
            const v2 = ids.has(v.external_id) ? { ...v, external_id: `${host2}:${v.external_id}` } : v;
            stock.vehicles.push(v2);
            providerOf.set(v2.external_id, s2.provider);
          }
          stock.pages += s2.pages;
          if (stock.declared != null && s2.declared != null) stock.declared += s2.declared - twins;
          stock.warnings.push(`vitrine 2 (${host2}) : ${s2.vehicles.length} véhicules lus (${s2.provider})${twins ? `, dont ${twins} déjà sur la vitrine 1 (même VIN) : comptés une fois` : ''}`, ...s2.warnings.map((w) => `vitrine 2 : ${w}`));
        } catch (e) {
          keepHosts.push(host2);
          stock.warnings.push(`vitrine 2 non lue (${url2}) : ${e instanceof Error ? e.message : String(e)} — ses véhicules du relevé précédent sont gardés`);
        }
      }
    }
    const currencies = prefetched ? [] : [...new Set(stock.vehicles.map((v) => (v.currency ?? 'EUR').toUpperCase()).filter((c) => c !== 'EUR'))];
    if (currencies.length > 0) {
      const fx = await getFxRates();
      for (const c of currencies) {
        const r = fx.rates[c];
        stock.warnings.push(r
          ? `Prix en ${c} sur le site — affichés convertis en € au taux BCE du ${fx.date} (1 € = ${r.toLocaleString('fr-FR', { maximumFractionDigits: 4 })} ${c})${fx.source === 'fallback' ? ' — taux de repli, BCE injoignable' : ''}`
          : `Prix en ${c} sur le site — devise sans taux connu, affichés tels quels`);
      }
    }
    if (!prefetched && zyteCallsThisRun > 0) stock.warnings.push(`${zyteCallsThisRun} page(s) lue(s) via Zyte (site protégé par Cloudflare) — relevé payant`);
    // GARDE-FOU (01/10, constat Van Mossel : reconnu « datamotive », 0
    // véhicule) : un relevé vide sur un site reconnu n'est pas un stock vide,
    // c'est une lecture ratée — on n'écrit rien et on ne marque rien disparu.
    // Seul un total 0 annoncé par le site lui-même vaut stock vide (BYMYCAR
    // 02/10 : total inconnu replié sur 0 → le garde-fou se taisait).
    if (stock.vehicles.length === 0 && stock.declared !== 0) {
      const saved = await recordLearningCase({
        kind: 'dealer_scan_empty', key: new URL(url).hostname, url, link: '/carte', actor: 'dev', contactId, submittedBy,
        title: `Relevé vide sur un site reconnu : ${new URL(url).hostname} (${stock.provider})`,
        detail: { provider: stock.provider, warnings: stock.warnings, pages: stock.pages },
      });
      throw new Error(`relevé vide alors que le site est reconnu (${stock.provider})${stock.warnings.length ? ` — ${stock.warnings.join(' ; ')}` : ''} : rien n'a été écrit ni marqué disparu${saved ? ' — cas enregistré dans la boîte à apprendre' : ''}`);
    }
    // Prix précédents : pour compter les changements et garder price_prev.
    // Historique des prix (SQL du 01/10 soir) : lu s'il existe, sinon reconstruit
    // depuis price_prev / price — la lecture ne doit jamais bloquer le relevé.
    type Prev = { external_id: string; brand?: string | null; title?: string | null; vin?: string | null; url?: string | null; gone_at?: string | null; gearbox?: string | null; fuel?: string | null; km?: number | null; year?: number | null; price: number | null; price_prev: number | null; first_seen_at: string; listed_at?: string | null; price_first?: number | null; price_history?: Array<{ at: string; price: number }> | null };
    // PAR PAGES DE 1 000 (constat Channing 02/10 : « deuxième relevé Louwman,
    // aucun véhicule disparu ») : PostgREST ne rend jamais plus de 1 000
    // lignes. Le relevé précédent lu tronqué → 2 904 véhicules connus pris
    // pour nouveaux, first_seen_at et historique des prix écrasés.
    const readPrev = async (cols: string): Promise<{ rows: Prev[]; error: string | null }> => {
      const rows: Prev[] = [];
      for (let from = 0; ; from += 1000) {
        const r = await sb.from('network_stock_vehicles').select(cols).eq('contact_id', contactId).order('external_id').range(from, from + 999);
        if (r.error) return { rows, error: r.error.message as string };
        const batch = (r.data ?? []) as Prev[];
        rows.push(...batch);
        if (batch.length < 1000 || rows.length >= 100_000) break;
      }
      return { rows, error: null };
    };
    let prevRows: Prev[] | null = null;
    {
      const full = await readPrev('external_id, brand, title, vin, url, gone_at, gearbox, fuel, km, year, price, price_prev, first_seen_at, listed_at, price_first, price_history');
      if (full.error) prevRows = (await readPrev('external_id, brand, title, vin, url, gone_at, gearbox, fuel, km, year, price, price_prev, first_seen_at, listed_at')).rows;
      else prevRows = full.rows;
    }
    const prev = new Map<string, Prev>(((prevRows ?? []) as Prev[]).map((r) => [r.external_id, r]));
    // NUMÉROS TOUS CHANGÉS (18/11, Bierschneider : refonte du site, aucun numéro commun) : les voitures connues sont
    // retrouvées sous leur nouveau numéro avant l'enregistrement (voir matchChangedIds) — sinon tout l'ancien stock
    // sortait en « ventes » et tout le nouveau entrait en « nouveautés ». Relevé complet seulement.
    {
      const seenIds = new Set(stock.vehicles.map((v) => v.external_id));
      const known = ((prevRows ?? []) as Prev[]).filter((r) => !r.gone_at && !keepHosts.some((h) => (r.url ?? '').includes(h)));
      const common = known.filter((r) => seenIds.has(r.external_id)).length;
      if (known.length >= 20 && common < known.length * CHANGED_IDS_RATIO && !isPartialRead(stock.vehicles.length, stock.declared)) {
        const pairs = matchChangedIds(known.filter((r) => !seenIds.has(r.external_id)), stock.vehicles.filter((v) => !prev.has(v.external_id)));
        let moved = 0;
        for (const [oldId, newId] of pairs) {
          const { error } = await sb.from('network_stock_vehicles').update({ external_id: newId }).eq('contact_id', contactId).eq('external_id', oldId);
          if (error) continue;
          const p = prev.get(oldId);
          if (p) { prev.delete(oldId); prev.set(newId, { ...p, external_id: newId }); }
          moved++;
        }
        const msg = `Numéros de la vitrine tous changés (${common} voiture(s) sur ${known.length} revue(s) sous son numéro : refonte ou changement de plateforme) — ${moved} retrouvée(s) sous leur nouveau numéro (VIN, marque + km + année, ou titre + prix), première vue et historique des prix gardés ; ${known.length - common - moved} sans correspondance sortent de la vitrine.`;
        stock.warnings.push(msg);
        console.warn(`[DEALER_STOCK] ${url} : ${msg}`);
      }
    }
    // FICHES DÉTAIL (14/11) : les véhicules dont un champ que la fiche sait rendre manque à la fois dans la liste et en
    // base, nouveaux d'abord ; chaque véhicule avec le lecteur de sa vitrine (vitrine 2 comprise).
    {
      const missing = (v: DealerVehicle, r: DetailReader) => { const p = prev.get(v.external_id); return r.fields.some((f) => v[f] == null && (p?.[f] ?? null) == null); };
      const queue = stock.vehicles
        .map((v) => ({ v, r: DETAIL_READERS[providerOf.get(v.external_id) ?? stock.provider] }))
        .filter((x): x is { v: DealerVehicle; r: DetailReader } => !!x.r && !!x.v.url && missing(x.v, x.r))
        .sort((a, b) => Number(prev.has(a.v.external_id)) - Number(prev.has(b.v.external_id)));
      // PLAFOND PAR LECTEUR ET ARRÊT SUR REFUS (19/11, autobazar.eu : son proxy répond 503 après ≈ 55 requêtes rapprochées) :
      // un lecteur de fiche peut limiter ses lectures par relevé (`max`) ; au premier 429 / 503 d'un hôte, plus aucune fiche
      // de cet hôte n'est demandée pendant ce relevé (le reste au relevé suivant, nouveaux d'abord).
      const perReader = new Map<DetailReader, number>();
      const batch = queue.filter((x) => { const n = perReader.get(x.r) ?? 0; if (x.r.max != null && n >= x.r.max) return false; perReader.set(x.r, n + 1); return true; }).slice(0, DETAIL_MAX_PER_RUN);
      const refused = new Set<string>();
      let read = 0, filled = 0;
      for (const { v, r } of batch) {
        const host = (() => { try { return new URL(v.url!).hostname; } catch { return ''; } })();
        if (refused.has(host)) continue;
        try {
          const page = await getText(v.url!, undefined, { noZyte: true });
          if (page.status === 429 || page.status === 503) { refused.add(host); stock.warnings.push(`Fiches détail : ${host} refuse (HTTP ${page.status}) — arrêt pour ce relevé, reprise au suivant.`); continue; }
          if (page.status === 200) {
            read++;
            const got = r.read(page.text);
            for (const f of r.fields) {
              if (v[f] != null || got[f] == null) continue;
              (v as unknown as Record<DetailField, unknown>)[f] = got[f];
              filled++;
            }
          }
        } catch { /* fiche illisible : ses champs restent inconnus, le relevé continue */ }
        await sleep(DETAIL_DELAY_MS);
      }
      if (batch.length) {
        const fields = [...new Set(batch.flatMap((x) => x.r.fields))].join(', ');
        const rest = queue.length - batch.length;
        console.warn(`[DEALER_STOCK] fiches détail : ${read} lue(s) sur ${batch.length}, ${filled} valeur(s) complétée(s) (${fields}) — ${stock.provider}${rest ? ` ; ${rest} au prochain relevé` : ''}`);
        if (rest > 0) stock.warnings.push(`Fiches détail : ${read} lues ce relevé (${fields}) ; ${rest} véhicule(s) à compléter aux prochains relevés.`);
        if (read < batch.length) stock.warnings.push(`Fiches détail : ${batch.length - read} fiche(s) illisible(s) sur ${batch.length} — champs laissés inconnus.`);
      }
    }
    let newCount = 0, priceChanges = 0;
    // MÊMES CLÉS SUR TOUTES LES LIGNES (constat Channing 01/10 : « null value
    // in column first_seen_at »). Un upsert groupé prend l'union des clés du
    // lot : une clé absente sur une ligne y vaut null. Hier les lots étaient
    // homogènes (tout nouveau, puis tout connu) ; au premier lot MIXTE, les
    // véhicules connus recevaient first_seen_at = null. On pose donc
    // explicitement first_seen_at (gardée) et price_prev (gardée ou nouvelle).
    const rows = stock.vehicles.map((v) => {
      const p = prev.get(v.external_id);
      if (!p) newCount++;
      const before = p?.price ?? null;
      // PRIX MAL LU CORRIGÉ (18/11, Van Mossel : la règle de carte du 13/11 prenait la REMISE « Jouw korting: € 6.565 »
      // pour le prix — 171 voitures de 2022 et plus à moins de 10 000 €). Un prix qui fait plus que tripler d'un relevé à
      // l'autre n'est pas une hausse : c'était l'ancien qui était faux (remise, mensualité de leasing…). Il sort de
      // l'historique (premier prix compris) et ne compte pas comme un changement de prix.
      const misread = !!p && before != null && before > 0 && v.price != null && before < v.price * MISREAD_PRICE_RATIO;
      const changed = !!p && before != null && v.price != null && before !== v.price && !misread;
      if (changed) priceChanges++;
      // MOUVEMENTS DE PRIX (01/10, demande Channing : « enregistrer pour
      // chaque véhicule les baisses, pour voir à la vente s'ils ont dû
      // baisser »). price_first = premier prix vu ; price_history = chaque
      // prix daté, du premier au courant. Ligne sans historique (relevés
      // d'avant le SQL) : reconstruit depuis price_prev / price.
      const seeded: Array<{ at: string; price: number }> = p?.price_history?.length ? [...p.price_history]
        : p ? [
          ...(p.price_prev != null && p.price_prev > 0 ? [{ at: p.first_seen_at, price: p.price_prev }] : []),
          ...(p.price != null && p.price > 0 ? [{ at: p.first_seen_at, price: p.price }] : []),
        ] : [];
      const history = misread ? seeded.filter((x) => x.price >= v.price! * MISREAD_PRICE_RATIO) : [...seeded];
      if (v.price != null && v.price > 0 && (history.length === 0 || history[history.length - 1].price !== v.price)) history.push({ at: startedAt, price: v.price });
      const priceFirst = misread ? history[0]?.price ?? null : p?.price_first ?? history[0]?.price ?? null;
      return {
        contact_id: contactId, external_id: v.external_id, url: v.url, title: v.title, brand: v.brand, model: v.model,
        // Une liste qui ne donne pas un champ n'efface jamais la valeur connue (14/11) ; un prix absent parce que le
        // site le dit (« sur demande », « bientôt ») reste absent.
        price: v.price ?? (v.status === 'price_on_request' || v.status === 'expected' ? null : p?.price ?? null),
        price_prev: changed ? before : misread ? null : (p?.price_prev ?? null),
        km: v.km ?? p?.km ?? null, year: v.year ?? p?.year ?? null, fuel: v.fuel ?? p?.fuel ?? null, gearbox: evGearbox(v.gearbox ?? p?.gearbox ?? null, v.fuel ?? p?.fuel ?? null),
        // Date de mise en ligne : la plus ANCIENNE connue (18/11, Auto Palace : le plan du site date une fiche jusqu'à sa
        // prochaine modification, puis plus rien — une date lue un jour ne s'efface pas, et une date plus ancienne gagne).
        plate: v.plate, vin: v.vin, body: v.body, image: v.image, listed_at: [v.listed_at, p?.listed_at].filter((d): d is string => !!d).sort()[0] ?? null,
        first_seen_at: p?.first_seen_at ?? startedAt, last_seen_at: startedAt, gone_at: null, last_run_id: runId,
        status: v.status, price_first: priceFirst, price_history: history,
        // Devise du site (06/10) : prix gardés tels quels, conversion à l'affichage.
        currency: v.currency ?? 'EUR',
        // Puissance (02/11) : structurée par l'adaptateur, sinon lue dans le titre. Colonne absente = retirée (strip).
        power_ch: v.power_ch ?? powerFromText(v.title),
      };
    });
    // Colonnes récentes (status 01/10, price_first / price_history 01/10 soir) :
    // tant que leur SQL n'est pas collé, on écrit sans elles — le relevé
    // passe, la colonne attend la migration. La colonne absente est lue dans
    // le message PostgREST, retirée de toutes les lignes, et on réessaie.
    const dropped = new Set<string>();
    const strip = (r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).filter(([k]) => !dropped.has(k)));
    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200) as Array<Record<string, unknown>>;
      let error: { message: string } | null = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        ({ error } = await sb.from('network_stock_vehicles').upsert(chunk.map(strip), { onConflict: 'contact_id,external_id' }));
        const missing = error && /schema cache|does not exist/i.test(error.message) ? error.message.match(/'([a-z_]+)' column/)?.[1] ?? error.message.match(/column "?([a-z_]+)"? /)?.[1] : null;
        if (!missing || dropped.has(missing)) break;
        dropped.add(missing);
        stock.warnings.push(`colonne ${missing} absente (SQL ${missing === 'power_ch' ? 'du 02/11 (stock_puissance)' : 'du 01/10'} à coller) : non enregistrée`);
      }
      if (error) throw new Error(`écriture des véhicules : ${error.message}`);
    }
    // Disparus : vus avant, absents de ce relevé, pas encore marqués.
    // RELEVÉ PARTIEL (18/11, Emil Frey lu à 153, 541 puis 1 562 voitures sur ≈ 4 500 annoncées : des milliers de faux
    // « disparus », que les palmarès de vente prenaient pour des ventes ; Hecquet 194 / 286 : 72) : quand le relevé a lu
    // moins de 95 % du stock que le site annonce lui-même, rien n'est marqué disparu — les voitures non revues gardent
    // leur état jusqu'au prochain relevé complet.
    const partial = isPartialRead(stock.vehicles.length, stock.declared);
    let goneCount = 0;
    if (partial) {
      stock.warnings.push(`Relevé partiel : ${stock.vehicles.length} voitures lues pour ${stock.declared} annoncées par le site — aucune voiture marquée disparue.`);
    } else {
      // DISPARUE = PAS VUE PAR CE RELEVÉ (19/11) : la règle « vue avant le départ de ce relevé » ne suffit pas quand deux
      // relevés de la même fiche se croisent — passage de rattrapage après un déploiement et « Relever maintenant » partis
      // à la même seconde : le premier parti réécrit « vue le » avec son heure, plus ancienne, et le second marquait
      // disparues les 92 voitures de BMW Lion Car qu'il venait de voir. Une voiture n'est marquée disparue que si son
      // numéro n'est pas dans CE relevé.
      const seenIds = new Set(stock.vehicles.map((v) => v.external_id));
      const candidates: Array<{ external_id: string }> = [];
      for (let o = 0; ; o += 1000) {
        let q = sb.from('network_stock_vehicles').select('external_id').eq('contact_id', contactId).is('gone_at', null).lt('last_seen_at', startedAt);
        for (const h of keepHosts) q = q.not('url', 'ilike', `%${h}%`);
        const { data: page, error: candErr } = await q.order('external_id', { ascending: true }).range(o, o + 999);
        if (candErr) throw new Error(`lecture des voitures non revues : ${candErr.message}`);
        candidates.push(...((page ?? []) as Array<{ external_id: string }>));
        if ((page ?? []).length < 1000) break;
      }
      // Clé unique de la table : (fiche, numéro) — la mise à jour ne touche que cette fiche.
      const goneIds = candidates.filter((r) => !seenIds.has(r.external_id)).map((r) => r.external_id);
      for (let i = 0; i < goneIds.length; i += 200) {
        const { error: goneErr } = await sb.from('network_stock_vehicles').update({ gone_at: startedAt, gone_run_id: runId })
          .eq('contact_id', contactId).is('gone_at', null).in('external_id', goneIds.slice(i, i + 200));
        if (goneErr) throw new Error(`marquage des disparues : ${goneErr.message}`);
      }
      goneCount = goneIds.length;
      if (candidates.length > goneIds.length) stock.warnings.push(`${candidates.length - goneIds.length} voiture(s) vue(s) par ce relevé réécrite(s) par un autre relevé de la même fiche, en même temps : gardée(s) (non marquées disparues)`);
    }
    await sb.from('network_stock_runs').update({ status: 'done', provider: stock.provider, total: stock.vehicles.length, new_count: newCount, gone_count: goneCount, price_changes: priceChanges, pages: stock.pages, warnings: stock.warnings, finished_at: new Date().toISOString() }).eq('id', runId);
    await sb.from('network_contacts').update({ stock_total: stock.vehicles.length }).eq('id', contactId);
    // Un relevé réussi ferme seul les cas « vitrine inconnue » / « relevé vide » de cet hôte.
    const host = new URL(url).hostname;
    void resolveLearningCase('dealer_site_unknown', host, `relevé réussi (${stock.provider}, ${stock.vehicles.length} véhicules)`);
    void resolveLearningCase('dealer_scan_empty', host, `relevé réussi (${stock.provider}, ${stock.vehicles.length} véhicules)`);
    console.warn(`[DEALER_STOCK] ${url} : ${stock.provider}, ${stock.vehicles.length} véhicules (${newCount} nouveaux, ${goneCount} disparus, ${priceChanges} prix changés) — ${submittedBy}`);
    // VITRINE PARTAGÉE (03/11) : les autres fiches sur le même site reçoivent le MÊME relevé (enregistrement et
    // diff par fiche, une seule lecture du site). Un échec sur une fiche sœur ne défait pas celui-ci.
    if (!prefetched) {
      const siblings = await showcaseSiblings(contactId, url).catch(() => []);
      for (const sib of siblings) {
        try {
          const shared: DealerStockResult = { ...stock, warnings: [...stock.warnings, `relevé partagé : même vitrine, lue une fois (${siblings.length + 1} fiches)`] };
          await runDealerStock(sib.id, url, `${submittedBy} · vitrine partagée`, shared);
        } catch (e) { console.warn(`[DEALER_STOCK] vitrine partagée → ${sib.name} : ${e instanceof Error ? e.message : String(e)}`); }
      }
      if (siblings.length) stock.warnings.push(`relevé partagé avec ${siblings.length} autre(s) fiche(s) sur la même vitrine : ${siblings.map((x) => x.name).join(', ')}`);
    }
    return { provider: stock.provider, total: stock.vehicles.length, newCount, goneCount, priceChanges, pages: stock.pages, warnings: stock.warnings, runId };
  } catch (e) {
    let msg = e instanceof Error ? e.message : String(e);
    if (e instanceof DealerSiteBlockedError) {
      const saved = await recordLearningCase({
        kind: 'dealer_site_blocked', key: e.site.host, url: e.site.url, link: '/carte', actor: 'dev', contactId, submittedBy,
        title: `Vitrine protégée (${e.site.guard}) : ${e.site.host}`,
        detail: { guard: e.site.guard, hint: 'lecture directe refusée (403) ; Zyte n\'a pas rendu la page ou n\'est pas disponible' },
      });
      msg += saved ? ' — cas enregistré dans la boîte à apprendre' : '';
    }
    if (e instanceof UnknownDealerSiteError) {
      const saved = await recordLearningCase({
        kind: 'dealer_site_unknown', key: e.site.host, url: e.site.url, link: '/carte', actor: 'dev', contactId, submittedBy,
        title: `Vitrine non reconnue : ${e.site.host}`,
        detail: { pageTitle: e.site.title, hints: e.site.hints, providersKnown: PROVIDERS_KNOWN },
      });
      msg += saved ? ' — vitrine enregistrée dans la boîte à apprendre (Centre de vérité → À apprendre) pour la traiter ensemble' : ' — boîte à apprendre indisponible (SQL du 01/10 à coller)';
    }
    await sb.from('network_stock_runs').update({ status: 'failed', error: msg.slice(0, 500), finished_at: new Date().toISOString() }).eq('id', runId);
    console.warn(`[DEALER_STOCK] ${url} : échec — ${msg}`);
    throw new Error(msg);
  }
}

