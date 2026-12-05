import express from 'express';
import cors from 'cors';
import { timingSafeEqual } from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { executeStudy, scrapeSearch, reconScrape, scrapeListingDetailCard, fetchBinaryWithZyte, resolveListingLink } from './scraper';
import { runFuelEvidenceHarvest, startFuelEvidenceScheduler } from './fuelEvidence';
import { findSiteAdapterByDomain, decomposeUrl } from '../src/lib/study-core/marketplaces';
import { MAX_LISTING_PHOTOS } from '../src/lib/study-core/detailParsers';
import type { SearchCriteria } from '../src/lib/study-core/marketplaces';
import { analyzeIngestion } from '../src/lib/study-core/ingestion';
import { persistIngestionResult } from '../src/lib/linkgen/ingestion';
import { persistTaxonomyHarvest } from '../src/lib/linkgen/taxonomy';
import { writeMarketSnapshot } from '../src/services/marketData';
import { setSharedSupabase } from '../src/lib/supabaseShared';
import { startWorkerCampaign, resumeWorkerCampaigns } from './campaign';
import { refreshDashboards } from './dashboards';
import { initWorkerLogCapture } from './logStore';
import { startDailySearchScheduler } from './dailySearches';
import { startProspectWatchScheduler } from './prospectWatches';
import { startWelcomeMails } from './welcomeMails';
import { startSalesSheetSync } from './salesSheetSync';
import { startLegalWatchCollector } from './legalWatchCollector';
import { startMailer } from './mailer';
import { startReminderMailer } from './reminderMailer';
import { startSiteLeads } from './siteLeads';
import { startFyc } from './fyc';
import { startPurchaseInvoices } from './purchaseInvoices';
import { startFeedbackNotifier } from './feedbackNotifier';
import { startCarteReplies } from './carteReplies';
import { startVatChecks } from './vatChecks';
import { startSuperPdp } from './superPdp';
import { startSalesVehicleLink } from './salesVehicleLink';
import { registerAgentRoutes, startAgents } from './agents';
import { aiStatus } from './agents/claude';
import { runDealerStock, failStaleStockRuns } from './dealerStock';
import { startDealerStockScheduler } from './dealerStockScheduler';
import { startCarteRelationsScheduler } from './carteRelations';
import { getFxRates } from './fx';
import { setFxRates } from '../src/lib/study-core/business-logic';

const app = express();
const PORT = parseInt(process.env.PORT || '3001', 10);

const WORKER_SECRET = process.env.WORKER_SECRET || '';

/**
 * GARDE DES ROUTES DE TRAVAIL (11/10) : sans WORKER_SECRET, le worker
 * REFUSE (fail-closed) au lieu de tourner sans authentification — n'importe
 * qui connaissant l'URL Railway pouvait lancer des relevés (crédits Zyte) et
 * écrire des annonces en base avec la clé service. Exception volontaire pour
 * le développement local : WORKER_ALLOW_NO_SECRET=1.
 */
const ALLOW_NO_SECRET = process.env.WORKER_ALLOW_NO_SECRET === '1';
function secretMatches(provided: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(WORKER_SECRET);
  return a.length === b.length && timingSafeEqual(a, b);
}
/** true = requête autorisée ; sinon la réponse (401/503) est déjà envoyée. */
function checkWorkerSecret(req: express.Request, res: express.Response, tag: string): boolean {
  if (!WORKER_SECRET) {
    if (ALLOW_NO_SECRET) return true;
    console.error(`[${tag}] ❌ WORKER_SECRET non configuré — requête refusée (fail-closed)`);
    res.status(503).json({ error: 'Worker not configured: WORKER_SECRET is missing' });
    return false;
  }
  const raw = req.headers.authorization || req.headers['x-worker-secret'] || '';
  const header = Array.isArray(raw) ? raw[0] : raw;
  if (!secretMatches(header.replace(/^Bearer\s+/i, ''))) {
    console.error(`[${tag}] ❌ Unauthorized: Invalid or missing WORKER_SECRET`);
    res.status(401).json({ error: 'Unauthorized: Invalid or missing WORKER_SECRET' });
    return false;
  }
  return true;
}

/** Clé de segment d'une mise à jour MI : '' sans critère resserrant (ingestion
 *  nue du modèle), sinon 'mi:' + critères — chaque jeu de critères a sa
 *  propre histoire de profondeur (faux dossiers Corolla 07/09). */
function criteriaSegmentKey(c: SearchCriteria | null): string {
  if (!c) return '';
  const parts = [
    ['a', c.yearFrom], ['b', c.yearTo], ['km', c.mileage], ['t', c.trim], ['g', c.gearbox], ['p', c.minPower], ['v', c.vehicleType], ['f', c.fuel],
  ].filter(([, v]) => v != null && String(v).trim() !== '')
    .map(([k, v]) => `${k}=${String(v).trim().toLowerCase()}`);
  return parts.length ? `mi:${parts.join('&')}` : '';
}
const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

// Le worker n'est appelé que de serveur à serveur (fonctions Supabase) :
// aucun navigateur n'a à l'appeler. Origines permises seulement si listées
// dans WORKER_ALLOWED_ORIGINS (séparées par des virgules), sinon aucune.
const ALLOWED_ORIGINS = (process.env.WORKER_ALLOWED_ORIGINS || '').split(',').map((o) => o.trim()).filter(Boolean);
app.use(cors({ origin: ALLOWED_ORIGINS.length ? ALLOWED_ORIGINS : false }));
// 10 Mo : un re-scan MI de 758 annonces cochées envoie son plan entier —
// la limite par défaut (100 Ko) répondait « request entity too large »
// (constat Channing 07/09 : « Lancement impossible : Edge Function returned
// a non-2xx status code »).
app.use(express.json({ limit: '10mb' }));

app.get('/', (req, res) => {
  res.send('ok');
});

function performSelfCheck() {
  const checks = {
    singleListen: true,
    portDefined: !!PORT,
    portValue: PORT,
    nodeVersion: process.version,
  };

  return checks;
}

app.get('/health', (req, res) => {
  const selfCheck = performSelfCheck();

  res.json({
    status: 'ok',
    service: 'mc-export-worker',
    timestamp: new Date().toISOString(),
    env: {
      hasWorkerSecret: !!WORKER_SECRET,
      hasSupabaseUrl: !!SUPABASE_URL,
      hasSupabaseKey: !!SUPABASE_SERVICE_ROLE_KEY,
      hasZyteKey: !!process.env.ZYTE_API_KEY,
    },
    // Ada et Dana : clé posée, espace de travail, pause, dernier appel à l'IA (aucun secret).
    agentsAi: aiStatus(),
    selfCheck,
  });
});

/**
 * Discovery scrape for the Ingestion page: fetch + parse ONE human-pasted
 * search URL and return the raw listing sample. No business logic, no DB
 * writes — confirmation and retention happen client-side on pure study-core
 * functions. Reuses scrapeSearch (same Zyte retries/profiles as studies).
 */
// Async ingest jobs: a 'full' scrape (browser mode + pagination) can outlive
// the HTTP proxy timeout (Railway 502 while the scrape kept running and the
// result was thrown away). The scrape now runs detached; the client gets a
// jobId immediately and polls until done. In-memory store, 15-min TTL.
type IngestJob = { status: 'running' | 'done' | 'error'; payload?: unknown; message?: string; at: number };
const INGEST_JOBS = new Map<string, IngestJob>();
function purgeOldIngestJobs() {
  const cutoff = Date.now() - 15 * 60 * 1000;
  for (const [id, j] of INGEST_JOBS) if (j.at < cutoff) INGEST_JOBS.delete(id);
}

app.post('/ingest-url', async (req, res) => {
  if (!checkWorkerSecret(req, res, 'INGEST')) return;

  const { url, jobId, async: wantAsync, criteria: rawCriteria, submittedBy: rawSubmitter } = req.body ?? {};
  // Server-side pipeline: when the frontend sends the declared criteria, the
  // WORKER runs the whole ingestion (analysis + memory/journal retention +
  // market snapshot) — exactly like a 1-item campaign. The browser can close
  // the moment the job is accepted: nothing is lost.
  const criteria = (rawCriteria && typeof rawCriteria === 'object' ? rawCriteria : null) as SearchCriteria | null;
  const submittedBy = typeof rawSubmitter === 'string' && rawSubmitter.trim() ? rawSubmitter.trim() : undefined;
  const serverPipeline = !!(criteria && String(criteria.brand ?? '').trim() && String(criteria.model ?? '').trim());

  // Poll branch: return the job's current state.
  if (jobId && typeof jobId === 'string') {
    purgeOldIngestJobs();
    const job = INGEST_JOBS.get(jobId);
    if (!job) return res.status(404).json({ error: 'unknown_job', message: 'Job inconnu ou expiré (worker redémarré ?)' });
    if (job.status === 'running') return res.json({ jobStatus: 'running' });
    if (job.status === 'error') return res.json({ jobStatus: 'error', error: 'INGEST_FAILED', message: job.message });
    return res.json({ jobStatus: 'done', ...(job.payload as Record<string, unknown>) });
  }

  // MOISSON « MODÈLE × CARBURANT » (21/09) : déclenchement manuel de la
  // moisson des agrégations de sites (coches.net, Marktplaats) — même canal
  // que les autres jobs, sans URL ; jamais de Zyte sans la table en place.
  if ((req.body ?? {}).mode === 'fuel_evidence_harvest') {
    const wanted = Array.isArray((req.body ?? {}).sites) ? (req.body.sites as unknown[]).map((s) => String(s).toUpperCase()).filter((s) => ['COCHES', 'MARKTPLAATS'].includes(s)) : undefined;
    return res.json(await runFuelEvidenceHarvest(wanted && wanted.length ? wanted : undefined, submittedBy ?? 'manuel'));
  }

  if (!url || typeof url !== 'string') {
    return res.status(400).json({ error: 'Missing required parameter: url' });
  }

  // MODE LIEN D'ANNONCE (21/10) : un lien de redirection que le navigateur ne peut plus ouvrir
  // (api.gaspedaal.nl, « Access Denied ») → l'adresse de la fiche chez le vendeur. Synchrone, court.
  if ((req.body ?? {}).mode === 'resolve_link') {
    try {
      const searchUrl = typeof (req.body ?? {}).search_url === 'string' ? String(req.body.search_url) : null;
      const resolved = await resolveListingLink(url, searchUrl);
      return res.json({ url, resolved });
    } catch (e) {
      return res.json({ url, resolved: null, error: e instanceof Error ? e.message : String(e) });
    }
  }

  // MODE STOCK DE CONCESSION (carte du réseau, 30/09) : la page « aanbod »
  // d'un site vitrine reconnu → toutes ses voitures, comparées au relevé
  // précédent (nouveaux, disparus, prix). Job asynchrone, même mécanique.
  if ((req.body ?? {}).mode === 'dealer_stock') {
    const contactId = typeof (req.body ?? {}).contactId === 'string' ? String(req.body.contactId) : '';
    if (!/^[0-9a-f-]{36}$/i.test(contactId)) return res.status(400).json({ error: 'contactId requis (contact de la carte)' });
    purgeOldIngestJobs();
    const stockJobId = `stock_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    INGEST_JOBS.set(stockJobId, { status: 'running', at: Date.now() });
    res.json({ jobId: stockJobId, jobStatus: 'running' });
    void runDealerStock(contactId, url, submittedBy ?? 'carte').then(
      (summary) => INGEST_JOBS.set(stockJobId, { status: 'done', payload: { summary }, at: Date.now() }),
      (e) => INGEST_JOBS.set(stockJobId, { status: 'error', message: e instanceof Error ? e.message : String(e), at: Date.now() }),
    );
    return;
  }

  // MODE FICHE ANNONCE (négociations, 28/08) : une page de DÉTAIL — titre,
  // prix, photos. Les photos sont MIROITÉES dans le storage (le navigateur ne
  // peut pas lire les CDN des sites en CORS : impossible d'en faire un PDF
  // côté client sans copie chez nous). Job asynchrone, même mécanique.
  if ((req.body ?? {}).mode === 'listing_detail') {
    purgeOldIngestJobs();
    const detailJobId = `detail_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    INGEST_JOBS.set(detailJobId, { status: 'running', at: Date.now() });
    res.json({ jobId: detailJobId });
    (async () => {
      try {
        const card = await scrapeListingDetailCard(url);
        if (!card) throw new Error("Page d'annonce illisible (fetch en échec)");
        const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
        const folder = `negotiations/${Date.now().toString(36)}`;
        const photos: string[] = [];
        for (let i = 0; i < card.imageUrls.length && photos.length < MAX_LISTING_PHOTOS; i++) {
          try {
            // Variantes de taille AS24 : la 1920x1080 est RECONSTRUITE depuis
            // la bande de vignettes — si elle n'existe pas pour cette photo,
            // on essaie les tailles inférieures avant d'abandonner l'image.
            const primary = card.imageUrls[i];
            const candidates = /autoscout24\.net\/listing-images\/.+\/1920x1080\.jpg$/.test(primary)
              ? [primary, primary.replace(/1920x1080\.jpg$/, '1280x960.jpg'), primary.replace(/1920x1080\.jpg$/, '800x600.jpg')]
              // Leboncoin (23/09) : ad-large (1 067 × 800) demandée, ad-image
              // (613 × 460) en repli si la grande variante manque.
              : /img\.leboncoin\.fr\/.+\?rule=ad-large$/.test(primary)
                ? [primary, primary.replace(/\?rule=ad-large$/, '?rule=ad-image')]
                // Blocket (23/09) : classe 1600w demandée, `default` en repli.
                : /images\.blocketcdn\.se\/dynamic\/1600w\//.test(primary)
                  ? [primary, primary.replace('/dynamic/1600w/', '/dynamic/default/')]
                  : [primary];
            // Direct d'abord ; CDN protégé (img.leboncoin.fr / Datadome…) →
            // repli Zyte en corps binaire. Fail-open par image.
            let got: { buf: Buffer; contentType: string } | null = null;
            for (const cu of candidates) {
              try {
                const r = await fetch(cu, {
                  headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                    'Referer': new URL(url).origin,
                  },
                });
                if (r.ok) {
                  const buf = Buffer.from(await r.arrayBuffer());
                  const ct = r.headers.get('content-type')?.split(';')[0] || 'image/jpeg';
                  if (buf.length >= 5_000 && !ct.includes('html')) { got = { buf, contentType: ct }; break; }
                }
              } catch { /* cette variante rate — suivante, puis Zyte */ }
            }
            if (!got) {
              const z = await fetchBinaryWithZyte(candidates[0]);
              if (z && z.buf.length >= 5_000 && !z.contentType.includes('html')) got = z;
            }
            if (!got) continue;
            const ext = got.contentType.includes('png') ? 'png' : got.contentType.includes('webp') ? 'webp' : 'jpg';
            const path = `${folder}/photo_${String(photos.length + 1).padStart(2, '0')}.${ext}`;
            const { error: upErr } = await sb.storage.from('admin-documents').upload(path, got.buf, { contentType: got.contentType });
            if (upErr) { console.warn(`[LISTING_DETAIL] upload raté ${path}: ${upErr.message}`); continue; }
            photos.push(sb.storage.from('admin-documents').getPublicUrl(path).data.publicUrl);
          } catch { /* image ratée — fail-open, on garde les autres */ }
        }
        if (photos.length === 0 && card.imageUrls.length > 0) {
          // console.warn = visible dans worker_logs (le .log ne l'est pas).
          console.warn(`[LISTING_DETAIL] ${url} : ${card.imageUrls.length} image(s) vues sur la page, 0 téléchargée (CDN bloquant ?) — première : ${card.imageUrls[0]}`);
        }
        console.log(`[LISTING_DETAIL] ${url} → titre=${card.title ? 'oui' : 'non'} prix=${card.price ?? '—'} photos=${photos.length}/${card.imageUrls.length}`);
        INGEST_JOBS.set(detailJobId, {
          status: 'done', at: Date.now(),
          payload: { card: { title: card.title, price: card.price }, photos, sourceUrl: url },
        });
      } catch (e) {
        INGEST_JOBS.set(detailJobId, { status: 'error', message: e instanceof Error ? e.message : String(e), at: Date.now() });
      }
    })();
    return;
  }

  const adapter = findSiteAdapterByDomain(url);
  // forceRecon (04/08) : dump brut même sur un domaine AVEC adaptateur —
  // indispensable pour écrire un parseur sur PREUVE quand le site refuse
  // tout accès direct (Skelbiu 403 hors Zyte) : sans lui, impossible de
  // photographier une page taxonomie d'un site déjà intégré.
  if (!adapter || (req.body ?? {}).forceRecon === true) {
    // MODE RECONNAISSANCE (01/08) : domaine sans adaptateur = candidat à
    // l'extension du réseau. On photographie la page (données embarquées,
    // annonces lisibles, taxonomie, devise, langue) au lieu de refuser —
    // lecture seule, aucune écriture mémoire/snapshot. Voir logs [RECON].
    console.log(`[INGEST] RECON (${adapter ? 'forcé' : 'domaine sans adaptateur'}): ${url.slice(0, 140)}`);
    const dump = typeof (req.body ?? {}).dump === 'string' ? String(req.body.dump) : undefined;
    // RECON DURCI (29/08) : profil anti-bot fourni par l'appelant pour les
    // domaines SANS adaptateur (La Centrale/Datadome : le profil par défaut
    // rend une coquille de 110 Ko). Champs assainis un à un — jamais de
    // passe-plat du corps de requête vers Zyte.
    const rp = (req.body ?? {}).reconProfile as Record<string, unknown> | undefined;
    const reconProfile = rp && typeof rp === 'object' ? {
      ...(typeof rp.geolocation === 'string' && /^[A-Za-z]{2}$/.test(rp.geolocation) ? { geolocation: rp.geolocation.toUpperCase() } : {}),
      ...(rp.javascript === true ? { javascript: true } : {}),
      ...(rp.httpResponseBody === true ? { httpResponseBody: true } : {}),
      ...(typeof rp.waitSeconds === 'number' && rp.waitSeconds > 0 && rp.waitSeconds <= 15
        ? { actions: [{ action: 'waitForTimeout', timeout: rp.waitSeconds }] } : {}),
    } : undefined;
    const runRecon = async () => ({ recon: true, report: await reconScrape(url, dump, reconProfile && Object.keys(reconProfile).length ? reconProfile : undefined) });
    if (wantAsync) {
      purgeOldIngestJobs();
      const id = `rec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      INGEST_JOBS.set(id, { status: 'running', at: Date.now() });
      void runRecon().then(
        (payload) => INGEST_JOBS.set(id, { status: 'done', payload, at: Date.now() }),
        (e) => INGEST_JOBS.set(id, { status: 'error', message: e?.message ?? String(e), at: Date.now() }),
      );
      return res.json({ jobId: id, jobStatus: 'running' });
    }
    try { return res.json(await runRecon()); }
    catch (e) { return res.status(500).json({ error: 'RECON_FAILED', message: e instanceof Error ? e.message : String(e) }); }
  }

  console.log(`[INGEST] Discovery scrape site=${adapter.key} async=${!!wantAsync} serverPipeline=${serverPipeline} url=${url.slice(0, 150)}`);
  // BATTEMENT DE CŒUR dans worker_logs (21/09) : les jobs d'ingestion (mises
  // à jour MI, page Ingestion, « Où vendre ») n'y laissaient AUCUNE trace
  // avant leur premier warn — un déploiement lancé sur « worker silencieux »
  // a tué le scrape coches.net de Channing (Mokka ES, 18 h 38). Une ligne au
  // départ de chaque job : le silence du journal veut de nouveau dire repos.
  console.warn(`[INGEST] job démarré — ${adapter.key} pour ${submittedBy ?? 'inconnu'} : ${url.slice(0, 160)}`);

  const runScrape = async () => {
    // 'full' mode → up to 3 retries with per-site profile escalation; a
    // sample we memorise as certain deserves the robust path, not 'fast'.
    const result = await scrapeSearch(url, 'full');
    // Référentiel embarqué moissonné (mobile.de : marques {label,id}) —
    // persisté puis retiré des diagnostics (payload/journal légers).
    const taxo = result.diagnostics?.taxonomyHarvest;
    let taxonomyLearned = 0;
    // Bilan de moisson pour le journal : combien de codes lus, combien de
    // NOUVEAUX (« rien de nouveau » est une info — dictionnaire déjà à jour).
    let taxonomySummary: { harvested: number; learned: number; byField: Record<string, number> } | null = null;
    if (taxo?.length) {
      const taxoRes = await persistTaxonomyHarvest(adapter.key, taxo)
        .catch((e) => { console.warn(`[TAXONOMY] persistance (ingest) échouée: ${e instanceof Error ? e.message : e}`); return { learned: 0, byField: {} }; });
      taxonomyLearned = taxoRes.learned;
      taxonomySummary = { harvested: taxo.length, learned: taxoRes.learned, byField: taxoRes.byField };
      if (adapter.learnEnumValues) {
        const byField = new Map<string, Array<{ code: string; label: string }>>();
        for (const e of taxo) {
          const list = byField.get(e.field) ?? [];
          list.push({ code: e.code, label: e.label });
          byField.set(e.field, list);
        }
        for (const [field, pairs] of byField) adapter.learnEnumValues(field, pairs);
      }
      delete (result.diagnostics as Record<string, unknown>).taxonomyHarvest;
    }
    const payload: Record<string, unknown> = {
      site: adapter.key,
      country: adapter.country,
      // Sample capped at 100 listings (up to ~5 pages in full mode); descriptions
      // trimmed to keep the payload light (enough for text-based confirmation).
      listings: result.listings.slice(0, 100).map((l) => ({
        ...l,
        description: (l.description || '').slice(0, 300),
      })),
      totalCount: result.totalCount ?? null,
      error: result.error ?? null,
      errorReason: result.errorReason ?? null,
      diagnostics: result.diagnostics ?? null,
      // Taxonomie embarquée apprise pendant CE scrape (nouveaux codes) — le
      // front l'affiche, précieux en ingestion « découverte » sans modèle.
      taxonomyLearned,
      taxonomyHarvested: taxo?.length ?? 0,
      taxonomy: taxonomySummary,
    };

    // Full pipeline server-side — the retention happens HERE, browser or not.
    // The frontend sees persisted:true and skips its own writes (no doubles).
    if (serverPipeline && criteria) {
      try {
        const detectedParams = decomposeUrl(url);
        const diag = result.diagnostics as unknown as Record<string, unknown> | null;
        if (result.error && result.listings.length === 0) {
          const outcome = await persistIngestionResult({
            url, site: adapter.key, country: adapter.countryCode, criteria,
            analysis: null, sampleSize: 0, scrapeError: result.error,
            detectedParams, submittedBy, scrapeDiagnostics: diag,
            taxonomy: taxonomySummary,
          });
          payload.persisted = true;
          payload.persistOutcome = outcome;
        } else {
          const analysis = analyzeIngestion(url, criteria, result.listings, adapter);
          const outcome = await persistIngestionResult({
            url, site: adapter.key, country: adapter.countryCode, criteria,
            analysis, sampleSize: result.listings.length,
            detectedParams, submittedBy, scrapeDiagnostics: diag,
            taxonomy: taxonomySummary,
          });
          const confirmed = new Set(analysis.confirmedFields);
          // Étude SANS modèle (constat Channing 30/08 : « DK FORD Électrique »
          // → 0 annonce au MI alors que le scrape lisait 30 Ford) : « model »
          // n'est confirmable QUE s'il est demandé — un critère vide ne doit
          // jamais fermer la porte du snapshot. Même classe que la garde
          // campagne (criteria.model && …).
          const modelOk = confirmed.has('model') || !String(criteria.model ?? '').trim();
          if (confirmed.has('brand') && modelOk && result.listings.length > 0) {
            await writeMarketSnapshot({
              segment: {
                site: adapter.key, country: adapter.countryCode,
                brand: String(criteria.brand ?? '').trim().toUpperCase(),
                model: String(criteria.model ?? '').trim().toUpperCase(),
                fuel: confirmed.has('fuel') ? String(criteria.fuel ?? '').toUpperCase() : '',
                trim: confirmed.has('trim') ? String(criteria.trim ?? '').trim() : '',
              },
              listings: result.listings,
              totalCount: result.totalCount ?? null,
              sourceUrl: url,
              submittedBy,
              segmentKey: criteriaSegmentKey(criteria),
            }).catch((e) => console.warn('[INGEST] snapshot write failed:', e?.message ?? e));
          } else if (result.listings.length === 0 && String(criteria.model ?? '').trim()
            && (result.totalCount === 0 || (diag as { emptyConfirmed?: unknown } | null)?.emptyConfirmed === true)) {
            // MARCHÉ VIDE PROUVÉ PAR LE SITE (21/09, Mokka électrique 2026 NL :
            // AutoScout NL « 0 résultat », Marktplaats total 0 — deux passages,
            // et le MI montrait toujours les 21 annonces du 24/08 sans dire que
            // le dernier scan n'avait rien trouvé). Le vide est une information
            // de marché : snapshot profondeur 0, daté d'aujourd'hui — le
            // tableau montre la date du relevé et « 0 annonce ». Réservé au
            // vide PROUVÉ (total 0 lu sur la page ou marqueur du site) ; un
            // total illisible (Gaspedaal) n'écrit rien.
            await writeMarketSnapshot({
              segment: {
                site: adapter.key, country: adapter.countryCode,
                brand: String(criteria.brand ?? '').trim().toUpperCase(),
                model: String(criteria.model ?? '').trim().toUpperCase(),
                fuel: String(criteria.fuel ?? '').trim().toUpperCase(),
                trim: String(criteria.trim ?? '').trim(),
              },
              listings: [],
              totalCount: 0,
              sourceUrl: url,
              submittedBy,
              segmentKey: criteriaSegmentKey(criteria),
              verifiedEmpty: true,
            }).catch((e) => console.warn('[INGEST] snapshot (vide prouvé) write failed:', e?.message ?? e));
            console.warn(`[INGEST] marché vide prouvé par le site — snapshot profondeur 0 (${adapter.key} ${String(criteria.brand ?? '')} ${String(criteria.model ?? '')})`);
          }
          payload.persisted = true;
          payload.persistOutcome = outcome;
          console.log(`[INGEST] ✅ pipeline serveur: ${analysis.confirmedFields.length} champ(s) confirmé(s), memory=${outcome.memoryAction}`);
        }
      } catch (e) {
        // Retention failed server-side — leave persisted unset so an open
        // frontend can still do it client-side (belt and braces).
        console.warn('[INGEST] pipeline serveur échoué (le front peut persister):', e instanceof Error ? e.message : e);
      }
    }

    return payload;
  };

  if (wantAsync) {
    purgeOldIngestJobs();
    const id = `ing_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    INGEST_JOBS.set(id, { status: 'running', at: Date.now() });
    void runScrape().then(
      (payload) => INGEST_JOBS.set(id, { status: 'done', payload, at: Date.now() }),
      (e) => {
        console.error('[INGEST] Discovery scrape failed:', e);
        INGEST_JOBS.set(id, { status: 'error', message: e?.message ?? String(e), at: Date.now() });
      }
    );
    return res.json({ jobId: id, jobStatus: 'running' });
  }

  // Legacy synchronous path (kept for older frontends).
  try {
    res.json(await runScrape());
  } catch (error: any) {
    console.error('[INGEST] Discovery scrape failed:', error);
    res.status(500).json({ error: 'INGEST_FAILED', message: error?.message ?? String(error) });
  }
});

app.post('/execute-studies', async (req, res) => {
  console.log('[WORKER] ===== Execute Studies Request Received =====');
  console.log('[WORKER] Timestamp:', new Date().toISOString());

  if (!checkWorkerSecret(req, res, 'WORKER')) return;

  console.log('[WORKER] ✅ Authentication passed');

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error('[WORKER] Missing Supabase configuration');
    return res.status(500).json({
      error: 'Missing Supabase configuration',
    });
  }

  const { runId, studyIds, threshold, scrapeMode, scheduledJobId } = req.body;

  if (!runId || !studyIds || !threshold) {
    console.error('[WORKER] Missing required parameters:', { runId, studyIds, threshold });
    return res.status(400).json({
      error: 'Missing required parameters: runId, studyIds, threshold',
    });
  }

  console.log('[WORKER] Request params:', {
    runId,
    studyCount: studyIds.length,
    threshold,
    scrapeMode: scrapeMode || 'fast',
  });

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    const { data: studies, error: studiesError } = await supabase
      .from('studies_v2')
      .select('*')
      .in('id', studyIds);

    if (studiesError) {
      console.error('[WORKER] Error fetching studies:', studiesError);
      throw studiesError;
    }

    if (!studies || studies.length === 0) {
      console.error('[WORKER] No studies found');
      return res.status(404).json({
        error: 'No studies found for provided IDs',
      });
    }

    console.log(`[WORKER] ✅ Found ${studies.length} studies to process`);

    let totalNullCount = 0;
    let totalOpportunitiesCount = 0;
    let totalBlockedCount = 0;

    for (const study of studies) {
      console.log(`[WORKER] Executing study ${study.id}...`);

      try {
        const result = await executeStudy({
          study,
          runId,
          threshold,
          scrapeMode: scrapeMode || 'fast',
          supabase,
          scheduledJobId,
        });

        totalNullCount += result.nullCount;
        totalOpportunitiesCount += result.opportunitiesCount;
        if (result.status === 'TARGET_BLOCKED') {
          totalBlockedCount++;
        }

        console.log(`[WORKER] ✅ Study ${study.id} completed: ${result.status}`);
      } catch (error) {
        console.error(`[WORKER] ❌ Error executing study ${study.id}:`, error);

        const { error: insertError } = await supabase.from('study_run_results').insert([{
          run_id: runId,
          study_id: study.id,
          status: 'NULL',
          target_market_price: null,
          best_source_price: null,
          price_difference: null,
          target_stats: null,
          target_error_reason: `Execution error: ${error.message}`,
        }]);

        if (insertError) {
          console.error(`[DATABASE_ERROR] Failed to insert error result for ${study.id}:`, insertError);
        }

        totalNullCount++;
      }
    }

    await supabase
      .from('study_runs')
      .update({
        status: 'completed',
        null_count: totalNullCount,
        opportunities_count: totalOpportunitiesCount,
      })
      .eq('id', runId);

    if (scheduledJobId) {
      await supabase
        .from('scheduled_study_runs')
        .update({
          status: 'completed',
          run_id: runId,
        })
        .eq('id', scheduledJobId);
      console.log(`[WORKER] ✅ Updated scheduled_study_runs (${scheduledJobId}) to completed`);
    }

    console.log('[WORKER] ✅ All studies processed successfully');
    console.log(`[WORKER] Results: ${totalOpportunitiesCount} opportunities, ${totalNullCount} null, ${totalBlockedCount} blocked`);

    res.json({
      success: true,
      runId,
      processed: studies.length,
      results: {
        opportunities: totalOpportunitiesCount,
        null: totalNullCount,
        blocked: totalBlockedCount,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[WORKER] Fatal error:', error);

    try {
      await supabase
        .from('study_runs')
        .update({
          status: 'failed',
          error_message: error.message,
        })
        .eq('id', runId);

      if (scheduledJobId) {
        await supabase
          .from('scheduled_study_runs')
          .update({
            status: 'failed',
            last_error: error.message,
          })
          .eq('id', scheduledJobId);
      }
    } catch (updateError) {
      console.error('[WORKER] Failed to update status:', updateError);
    }

    res.status(500).json({
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * Server-side mapping campaign: plans + runs the whole loop in THIS process,
 * so it keeps going with every browser closed. Stop = the frontend flips the
 * campaign row to status='stopping' (read between items).
 */
app.post('/campaign/start', async (req, res) => {
  if (!checkWorkerSecret(req, res, 'CAMPAIGN')) return;

  const { sites, total, reinforceShare, variantShare, label, filters, deepScan, discoveryOnly, plan, dryRun } = req.body ?? {};
  if (!Array.isArray(sites) || sites.length === 0 || !total) {
    return res.status(400).json({ error: 'Missing required parameters: sites[], total' });
  }

  try {
    const result = await startWorkerCampaign({ sites, total, reinforceShare, variantShare, label, filters, deepScan, discoveryOnly: discoveryOnly === true, plan, dryRun: dryRun === true });
    // Aperçu (dryRun) : 200 avec le résumé, jamais une campagne.
    return res.status(result.started || result.dryRun ? 200 : 409).json(result);
  } catch (e: any) {
    console.error('[CAMPAIGN_WORKER] start failed:', e?.message ?? e);
    return res.status(500).json({ started: false, reason: e?.message ?? 'internal error' });
  }
});

// Ada et Dana (16/10) : retour de l'écran Google quand un admin connecte leur boîte depuis ADA.
registerAgentRoutes(app);

app.listen(PORT, "0.0.0.0", () => {
  // Version de Node en clair dans worker_logs (12/11) : pdf.js côté worker exige Node ≥ 22.13 (engines dans package.json).
  console.warn(`[BOOT] Node ${process.version} — worker démarré`);
  console.log(`[WORKER] ===== MC Export Worker Service Started =====`);
  console.log(`[WORKER] Node version: ${process.version}`);
  console.log(`[WORKER] PORT: ${PORT}`);
  console.log(`[WORKER] Listening on 0.0.0.0:${PORT}`);
  console.log('[WORKER] Environment check:', {
    hasWorkerSecret: !!process.env.WORKER_SECRET,
    hasSupabaseUrl: !!process.env.SUPABASE_URL,
    hasSupabaseKey: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
    hasZyteKey: !!process.env.ZYTE_API_KEY,
  });
  console.log(`[WORKER] Health endpoint: GET /`);
  console.log(`[WORKER] Health endpoint: GET /health`);
  console.log(`[WORKER] Execute endpoint: POST /execute-studies`);
  console.log(`[WORKER] Campaign endpoint: POST /campaign/start`);
  console.log(`[WORKER] Ready to process scheduled study runs`);

  // Shared client for the campaign engine (generator/persist/marketData).
  if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
    const client = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    // Journal technique : les warn/error partent aussi dans worker_logs.
    initWorkerLogCapture(client);
    setSharedSupabase(client as any);
    // Pick interrupted campaigns back up after a restart/deploy — ET en
    // continu : une campagne lancée PENDANT un redéploiement naît orpheline
    // (créée la seconde même du boot du 28/07 16:41, la reprise-au-boot avait
    // déjà interrogé la base → « running » que personne ne traite, stop qui
    // mouline). Le chien de garde est sans risque : heartbeat frais → passe,
    // une seule reprise par passage, 'stopping' orphelin → finalisé.
    void resumeWorkerCampaigns();
    setInterval(() => void resumeWorkerCampaigns(), 2 * 60 * 1000);
    // Études quotidiennes des comptes + branchements (tableur, veille).
    startDailySearchScheduler();
    // Veilles de prospection par adresse (29/10) : à part des études MC Export.
    startProspectWatchScheduler();
    // Mails de bienvenue des nouveaux comptes, depuis la boîte d'Ada (01/11).
    startWelcomeMails();
    startSalesSheetSync();
    startLegalWatchCollector();
    // Relevés de stock hebdomadaires des concessions de la Carte (11/10).
    startDealerStockScheduler();
    // 23/11 (Channing) : niveaux de relation de la Carte (Partenaire / Discussion / Prospect / Données) et rôle, par les faits.
    startCarteRelationsScheduler();
    void failStaleStockRuns();
    // Taux de change BCE (06/10) : au boot puis toutes les 6 h — les prix en
    // DKK/SEK/HUF (études, vitrines) sont convertis au taux du jour.
    const refreshFx = async () => { try { setFxRates((await getFxRates()).rates); } catch (e) { console.warn('[FX]', e instanceof Error ? e.message : String(e)); } };
    void refreshFx();
    setInterval(() => void refreshFx(), 6 * 60 * 60 * 1000);
    // E-mails depuis un dossier (Gmail au nom de l'expéditeur) — 29/09.
    startMailer();
    // Rappels par e-mail à l'échéance, de soi à soi (comptes du domaine) — 12/10.
    startReminderMailer();
    // Demandes du site mc-export.com : un rappel dans la cloche pour chacune — 25/10.
    startSiteLeads();
    startFyc();
    // Factures d'achat (30/11) : lecture par l'IA des pièces déposées dans Trésorerie → Achats, transmission à Inqom.
    startPurchaseInvoices();
    // Signalements traités (02/12) : un mot d'Ada à l'auteur, depuis sa boîte.
    startFeedbackNotifier();
    startCarteReplies();
    startVatChecks();
    // Facturation électronique (05/12) : transmission des factures de vente par Super PDP, statuts, encaissements.
    startSuperPdp();
    // Dossiers de vente ↔ véhicules (05/12) : simulation / rattrapage pilotés par app_config, nouveaux dossiers reliés.
    startSalesVehicleLink();
    // Boîtes d'Ada et Dana (16/10) : envois validés et synchro Gmail.
    startAgents();
    // Preuve de marché modèle × carburant : première moisson dès que la
    // table existe, puis rafraîchissement mensuel (garde 30 min).
    startFuelEvidenceScheduler();
    // Tableaux MI précalculés (étage 1) : rattrapage au boot (les scrapes
    // arrivés pendant un redéploiement n'ont pas déclenché de recalcul),
    // puis garde horaire — filet si une vague d'écriture a raté son hook.
    setTimeout(() => void refreshDashboards('boot', 0), 90_000);
    setInterval(() => void refreshDashboards('garde horaire', 55 * 60_000), 60 * 60 * 1000);
  } else {
    console.warn('[CAMPAIGN_WORKER] Supabase env missing — campaigns disabled');
  }
});
