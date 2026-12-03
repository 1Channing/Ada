/**
 * ═══════════════════════════════════════════════════════════════════════════
 * STUDY CORE - SHARED TYPE DEFINITIONS
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * This module defines all shared types used across the unified study execution
 * pipeline. These types are used by both INSTANT and SCHEDULED study runs.
 *
 * **CRITICAL:**
 * - These types are the contract between all execution environments
 * - Changes here affect browser, Node.js, and Deno environments
 * - Keep types simple and serializable (no DOM/environment-specific types)
 *
 * ═══════════════════════════════════════════════════════════════════════════
 */

/**
 * Supported currency types
 */
export type Currency = 'EUR' | 'DKK' | 'SEK' | 'HUF' | 'UNKNOWN';

/**
 * A single scraped vehicle listing from any marketplace
 */
export interface ScrapedListing {
  title: string;
  price: number;
  currency: Currency;
  mileage: number | null;
  year: number | null;
  trim: string | null;
  listing_url: string;
  description: string;
  price_type: 'one-off' | 'per-month' | 'unknown';
  // Secondary structured attributes — OPTIONAL and additive. The study
  // pipeline never reads them; they exist so the Ingestion page can confirm
  // gearbox / power / doors / seats / color / vehicle-type from real listing
  // data. Populated where a parser can extract them (Leboncoin today), null
  // otherwise. Enum fields (gearbox/color/vehicleType) hold the human LABEL,
  // not the site's opaque URL code.
  gearbox?: string | null;
  powerDin?: number | null;
  /** Puissance lue dans le TEXTE du site (version), indicative : sert aux garde-fous d'étude, jamais aux observations (03/12). */
  powerDinText?: number | null;
  doors?: number | null;
  seats?: number | null;
  color?: string | null;
  vehicleType?: string | null;
  /** Date de MISE EN LIGNE déclarée par le site (ISO), quand la page
   *  l'expose (sondes 28/08 : Subito/Gaspedaal/MP/Jófogás/Skelbiu/LBC).
   *  Nourrit la vélocité réelle : âge du stock, durée de vie des vendues. */
  publishedAt?: string | null;
  /** ANCIEN prix AFFICHÉ par le site sur l'annonce (Leboncoin `old_price`,
   *  AutoScout « super deal » `oldSuperDealPrice`), en devise du site. Un
   *  fait déclaré, jamais une déduction : nourrit la trajectoire de prix
   *  (11/10 : « en vélocité ce qu'on est sûr uniquement »). */
  previousPrice?: number | null;
  // Structured brand/fuel labels (seller-declared), when the parser can read
  // them. More reliable than the title, which often omits the brand
  // ("Megane E-Tech" with no "Renault") or the energy. Human label, not code.
  brand?: string | null;
  fuel?: string | null;
  // Data-quality attributes: professional vs private seller (VAT implications)
  // and the price nature — Bilbasen serves "WithoutTax"/engros prices that
  // must never enter a median. Raw site labels, interpreted downstream.
  sellerType?: string | null;
  /** Modèle STRUCTURÉ déclaré par le site (Subito features /car, Gaspedaal
   *  JSON-LD `model`) — permet le post-filtre modèle quand l'URL du site n'a
   *  pas pu le poser (adaptateurs v1). Null quand le site ne le donne pas. */
  model?: string | null;
  priceType?: string | null;
  /** Code postal (ou préfixe) déclaré par le site, brut. AutoScout
   *  `location.zip`, Leboncoin `location.zipcode`, coches.net n° de province. */
  postalCode?: string | null;
  /** TERRITOIRE HORS TVA UE (21/09, décision Channing) : « Canaries (IGIC) »,
   *  « Ceuta / Melilla (IPSI) », « DOM (octroi de mer) »… Une annonce ainsi
   *  marquée n'entre NI dans une médiane NI dans un lead : prix hors régime
   *  TVA UE (achat = importation), incomparable au continent. Null = territoire
   *  TVA ordinaire ou localisation inconnue (fail-open). */
  fiscalTerritory?: string | null;
  /** Le VENDEUR PRO de l'annonce, quand la page le donne (AutoScout24 :
   *  seller + location, 17/10). Nourrit l'annuaire des concessions d'Ada
   *  (market_dealers) ; les études ne le lisent pas. */
  seller?: ListingSeller | null;
}

/** Identité d'un vendeur professionnel telle que la page d'annonces la déclare. */
export interface ListingSeller {
  /** Identifiant du vendeur sur le site (stable d'une page à l'autre). */
  id: string;
  name: string;
  contactName?: string | null;
  /** Page du garage sur le site, et page « informations légales » (souvent e-mail, site, SIREN). */
  siteUrl?: string | null;
  imprintUrl?: string | null;
  phone?: string | null;
  country?: string | null;
  zip?: string | null;
  city?: string | null;
  street?: string | null;
  /** Tous sites (17/10) : site web déclaré, coordonnées GPS de l'annonce,
   *  identifiant légal (SIREN Leboncoin…) quand la page les donne. */
  website?: string | null;
  lat?: number | null;
  lng?: number | null;
  legalId?: string | null;
}

/**
 * Study criteria for filtering and matching
 */
export interface StudyCriteria {
  brand: string;
  model: string;
  year: number;
  max_mileage: number;
  trim_text?: string | null;
}

/**
 * Market statistics computed from filtered listings
 */
export interface MarketStats {
  median_price: number;
  average_price: number;
  min_price: number;
  max_price: number;
  count: number;
  percentile_25: number;
  percentile_75: number;
}

/**
 * Result from scraping a marketplace URL
 */
export interface SearchResult {
  listings: ScrapedListing[];
  blockedByProvider?: boolean;
  blockReason?: string;
  error?: 'SCRAPER_FAILED';
  errorReason?: string;
  diagnostics?: any;
  zyteStatusCode?: number | null;
  retryCount?: number;
  extractionMethod?: string | null;
}

/**
 * Configuration for scraping operations
 */
export interface ScrapingConfig {
  apiKey: string;
  endpoint: string;
  maxRetries: number;
  retryDelays: number[];
}

/**
 * Opportunity detection result
 */
export interface OpportunityResult {
  hasOpportunity: boolean;
  targetMedianPrice: number;
  bestSourcePrice: number;
  priceDifference: number;
  interestingListings: ScrapedListing[];
}

/**
 * Complete study execution result
 */
export interface StudyExecutionResult {
  status: 'NULL' | 'OPPORTUNITIES' | 'TARGET_BLOCKED';
  targetStats: MarketStats;
  targetMedianPrice: number;
  bestSourcePrice: number | null;
  priceDifference: number | null;
  interestingListings: ScrapedListing[];
  filteredTargetCount: number;
  filteredSourceCount: number;
  rawTargetCount: number;
  rawSourceCount: number;
}

/**
 * Parameters for study execution
 */
export interface StudyExecutionParams {
  study: StudyCriteria;
  targetUrl: string;
  sourceUrl: string;
  threshold: number;
  scrapeMode: 'fast' | 'full' | 'detailed';
  scrapingConfig?: ScrapingConfig;
}
