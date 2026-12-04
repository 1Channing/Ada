/**
 * CARTE EUROPE DU RÉSEAU (07/09/2026 — chantier réservé le 03/09, GO 07/09).
 * Exigence Channing : « UI magnifique et fluide, carte interactive (pan/zoom,
 * épingles, panneaux dépliants, filtres en direct) », pas besoin de rues.
 *
 * Choix : SVG maison — projection conique conforme de Lambert (l'Europe sans
 * l'étirement de Mercator sur la Scandinavie), géométrie des pays extraite
 * une fois (src/data/europe.json, 61 pays, chargée à la demande), pan/zoom
 * par transformation d'un seul groupe (souris, molette, tactile à deux
 * doigts), épingles à taille constante, regroupement des épingles proches
 * selon le zoom. Aucune dépendance externe à l'exécution.
 *
 * Données : services/network (tables network_contacts / _models, temps réel).
 * Édition : droit « carte:edition » (Équipe) — la base refuse sans lui.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Plus, Search, Pencil, Trash2, Crosshair, ExternalLink, Phone, Mail, X, ZoomIn, ZoomOut, Maximize2, Move, Loader2, Check, Car, ListChecks, AlertTriangle, ArrowUpRight, ArrowDownLeft, Reply, Inbox, Users } from 'lucide-react';
import { useAuth } from '../services/auth';
import { nameBrands, splitContactName } from '../lib/agents/campaignContacts';
import { CAR_BRANDS } from '../lib/agents/brands';
import { canSeeTab } from '../lib/appTabs';
import { ShowcaseModal } from '../components/ShowcaseModal';
import { GroupMailModal, type ReplyTarget } from '../components/GroupMailModal';
import { recipientOptions } from '../lib/network/recipients';
import { mergeContacts, mergeNotes, patchFromRow, type ContactRow } from '../lib/network/liveContacts';
import { listContactExchanges, listCarteExchanges, retryDossierEmail, type ContactExchange, type ExchangeLite } from '../services/dossierEmails';
import { exchangeSummary, exchangeChip, contactIdOf, EXCHANGE_COLOR, EXCHANGE_HELP, EXCHANGE_LABEL, type ExchangeSummary } from '../lib/network/exchanges';
import { wantedBrands, wantedIsDeduced, normBrand } from '../lib/network/wanted';
import { listLatestStockRuns, listLatestStockRunsFor, listRunningStockRuns, subscribeDealerScans, isDealerScanning, activeDealerScans, queueDealerScans, queuedDealerScans, cancelQueuedDealerScans, type LatestStockRun } from '../services/dealerStock';
import {
  loadNetwork, loadAllNotes, loadContactNotes, loadContactRows, loadContactModels, saveContact, deleteContact, moveContact, saveContactModels, subscribeNetwork, contactMatchesQuery,
  KIND_LABEL, RELATION_LABEL, RELATION_SUGGESTIONS, RELATION_HELP, relationLevelOf, latestAgentThread, isAiContact, AI_SOURCE_LABEL, setWantedBrands,
  type NetworkContact, type NetworkChange, type ContactInput, type ContactKind, type NetworkContactPerson } from '../services/network';
import { CITIES, COUNTRY_NAMES, COUNTRY_CENTROIDS, NETWORK_COUNTRIES, findCities, findCity } from '../data/cities';

// ── Projection : conique conforme de Lambert (Europe) ────────────────────────
const D2R = Math.PI / 180;
const PHI1 = 43 * D2R, PHI2 = 62 * D2R, PHI0 = 52 * D2R, LAM0 = 10 * D2R;
const N = Math.log(Math.cos(PHI1) / Math.cos(PHI2)) / Math.log(Math.tan(Math.PI / 4 + PHI2 / 2) / Math.tan(Math.PI / 4 + PHI1 / 2));
const F = (Math.cos(PHI1) * Math.pow(Math.tan(Math.PI / 4 + PHI1 / 2), N)) / N;
const RHO0 = F / Math.pow(Math.tan(Math.PI / 4 + PHI0 / 2), N);
const SCALE = 1500;
const W = 1000, H = 820; // espace SVG de base
function project(lat: number, lng: number): [number, number] {
  const phi = lat * D2R, lam = lng * D2R;
  const rho = F / Math.pow(Math.tan(Math.PI / 4 + phi / 2), N);
  const x = rho * Math.sin(N * (lam - LAM0));
  const y = RHO0 - rho * Math.cos(N * (lam - LAM0));
  return [W / 2 + x * SCALE, H / 2 - y * SCALE + 60];
}
function unproject(px: number, py: number): [number, number] {
  const x = (px - W / 2) / SCALE, y = (H / 2 + 60 - py) / SCALE;
  const rho = Math.sign(N) * Math.sqrt(x * x + (RHO0 - y) * (RHO0 - y));
  const theta = Math.atan2(x, RHO0 - y);
  const phi = 2 * Math.atan(Math.pow(F / rho, 1 / N)) - Math.PI / 2;
  const lam = LAM0 + theta / N;
  return [phi / D2R, lam / D2R];
}

interface CountryGeo { id: string; name: string; rings: Array<Array<[number, number]>> }
interface View { k: number; tx: number; ty: number }
// 23/11 : Partenaire (deal fait) vert, Discussion (il a répondu à Dana) bleu, Prospect (acheteur VO connu) ambre, Données gris.
// 23/11 au soir (Channing : « je veux enlever acheteur / vendeur / acheteur & vendeur — on garde juste les critères en
// dessous, une carte lisible, simple ») : l'épingle prend la couleur du niveau ; le rôle n'est plus affiché.
const RELATION_COLOR: Record<string, string> = { partenaire: '#16a34a', discussion: '#2563eb', prospect: '#f59e0b', donnees: '#94a3b8', chaud: '#ef4444', tiede: '#f59e0b', froid: '#94a3b8', nouveau: '#8b5cf6' };
/** Niveau affiché d'une fiche : son mot enregistré, les anciens mots traduits (chaud → Discussion…). */
const levelOf = (c: { relation: string }): string | null => relationLevelOf(c.relation);
/** Couleur d'une fiche sur la carte, dans la liste et la fiche : celle de son niveau (gris ardoise sans niveau posé). */
const levelColor = (c: { relation: string }): string => { const l = levelOf(c); return (l && RELATION_COLOR[l]) || '#64748b'; };
const FLAG: Record<string, string> = { FR: '🇫🇷', NL: '🇳🇱', BE: '🇧🇪', DE: '🇩🇪', DK: '🇩🇰', SE: '🇸🇪', IT: '🇮🇹', ES: '🇪🇸', HU: '🇭🇺', LT: '🇱🇹', LU: '🇱🇺', AT: '🇦🇹', CH: '🇨🇭', PL: '🇵🇱', CZ: '🇨🇿', PT: '🇵🇹', NO: '🇳🇴', FI: '🇫🇮', IE: '🇮🇪', GB: '🇬🇧', EE: '🇪🇪', LV: '🇱🇻', RO: '🇷🇴', SK: '🇸🇰', SI: '🇸🇮', HR: '🇭🇷', BG: '🇧🇬', GR: '🇬🇷', RS: '🇷🇸', MA: '🇲🇦', TR: '🇹🇷', UA: '🇺🇦', GE: '🇬🇪' };

const emptyInput = (country = 'NL'): ContactInput => ({
  name: '', kind: 'concession', role: 'vendeur', country, city: '', lat: null, lng: null,
  contact_name: '', phone: '', email: '', website: '', website2: '', relation: '', vehicle_types: '', monthly_volume: '',
  opportunity: '', margin: '', reliability: '', comment: '', notes: '', market_share: null, stock_total: null, people: [],
});

export function Carte() {
  const { allowedTabs, isAdmin, userId, displayName, email } = useAuth();
  const canEdit = canSeeTab(allowedTabs, isAdmin, 'carte:edition');

  const [geo, setGeo] = useState<CountryGeo[] | null>(null);
  const [contacts, setContacts] = useState<NetworkContact[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // STOCK DE LA VITRINE (30/09) : fenêtre avec les voitures relevées et le diff.
  // VITRINE (03/11) : une seule fenêtre par contact — stock, comparer, analyse, relevés, marché en direct.
  const [showcaseFor, setShowcaseFor] = useState<{ id: string; name: string; url: string | null; url2?: string | null; country: string | null; frequency: 'daily' | 'weekly' | 'off' | null; unreadable: string | null } | null>(null);
  const [hoverCountry, setHoverCountry] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  // Catégorie et marque (07/11, Channing : « trier par catégorie directement en plus des pays… et par marques »).
  const [kindFilter, setKindFilter] = useState<ContactKind | null>(null);
  const [brandFilter, setBrandFilter] = useState<string | null>(null);
  const [mailOpen, setMailOpen] = useState(false);
  // E-mail depuis la fiche (27/11) : la même fenêtre, pour une seule fiche.
  const [mailFor, setMailFor] = useState<NetworkContact | null>(null);
  // RELANCE DANS LE FIL (03/12) : l'e-mail précédent sous lequel la relance s'empile.
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  // ONGLET ÉCHANGES (03/12, Channing : « un petit onglet échanges au-dessus des pays avec les mails envoyés, triés par
  // ordre d'envoi, les relances à faire, les mails reçus, y répondre ») : la boîte de réception de la Carte.
  const [panelView, setPanelView] = useState<'contacts' | 'echanges'>('contacts');
  const [exchangeSub, setExchangeSub] = useState<'tous' | 'a_relancer' | 'recus' | 'contactes'>('tous');
  const [relanceAll, setRelanceAll] = useState(false);
  // 04/12 (Channing : « via l'onglet Échanges, on clique sur une fiche, on retrouve les anciens mails envoyés ») :
  // ouverte depuis l'onglet, la fiche s'ouvre sur son fil, dernier e-mail déplié.
  const [fromExchanges, setFromExchanges] = useState(false);
  // ÉCHANGES DE LA CARTE (03/12, Channing : « un hub des mails envoyés via la carte, directement sur la carte ; toute
  // l'équipe voit tout ») : les e-mails rattachés à chaque fiche (les deux sens, 90 jours), d'où l'état de la fiche
  // (Contacté · J-n, À relancer, A répondu) et les puces de la liste. Relus à la fermeture de la fenêtre d'envoi et
  // toutes les 2 minutes (le worker range les réponses toutes les 10 minutes).
  const [exchanges, setExchanges] = useState<Map<string, ExchangeLite[]>>(new Map());

  const [countryFilter, setCountryFilter] = useState<string | null>(null);
  const [relationFilter, setRelationFilter] = useState<string | null>(null);
  // Contacts ajoutés par Ada et Dana (16/10) : un filtre, et un badge « IA » sur chaque ligne.
  const [aiOnly, setAiOnly] = useState(false);
  const [editing, setEditing] = useState<ContactInput | null>(null);
  const [editModels, setEditModels] = useState<Array<{ brand: string; model: string; qty: number | null; note: string }>>([]);
  const [placing, setPlacing] = useState<'form' | string | null>(null); // 'form' = épingle du formulaire, sinon id du contact à déplacer
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);

  // ── Données ──
  // Dernier relevé réussi par contact : « 4 698 relevés le 01/10 » ≠ « 114
  // déclarés » (saisie du 07/09). Constat Channing 01/10 : les deux
  // s'affichaient pareil, « en stock », et les chiffres déclarés passaient
  // pour des mesures.
  const [lastRuns, setLastRuns] = useState<Map<string, LatestStockRun>>(new Map());
  // Relevés en cours : suivis par le service (lancés depuis cette page) ou
  // encore « running » en base (page rechargée pendant le relevé).
  const [serverRunning, setServerRunning] = useState<Map<string, { at: string }>>(new Map());
  const [, scanTick] = useState(0);
  // NOTES À LA DEMANDE (01/12) : la liste est lue sans les notes (0,94 Mo des 3,2) ; celles d'une fiche sont lues à son
  // ouverture et rangées ici, tenues à jour par le temps réel.
  const [notesById, setNotesById] = useState<Map<string, string>>(new Map());
  const allNotesLoaded = useRef(false); // toutes les notes lues (première recherche) : on garde aussi celles des fiches nouvelles
  // E-mails de la fiche relus à la fermeture de la fenêtre d'envoi (01/12 : plus relus à chaque changement de la Carte).
  const [mailTick, setMailTick] = useState(0);
  const contactsRef = useRef(contacts); contactsRef.current = contacts;
  const serverRunningRef = useRef(serverRunning); serverRunningRef.current = serverRunning;

  // FICHE PAR FICHE (01/12, Channing : « fais le correctif que tu proposes ») : chaque relevé fini touche sa fiche
  // (stock_total) et la Carte relisait alors TOUT — 3,9 Mo, fiches et neuf jours de relevés —, des centaines de fois par
  // nuit et par onglet ouvert, plus 0,7 Mo toutes les 10 s tant qu'un relevé de nuit tournait. Désormais l'événement dit
  // QUELLE fiche a changé : on relit cette fiche (une ligne), ses relevés, et ses marques si elles ont bougé — quelques Ko.
  // La ligne portée par l'événement n'est pas reprise telle quelle : elle peut omettre un texte long inchangé (voir
  // NetworkChange). Changements regroupés toutes les 0,4 s : un ajout en masse donne quelques rendus, pas 1 600.
  /** Relevés de quelques fiches, fusionnés dans ceux déjà connus. */
  const refreshRunsFor = useCallback(async (ids: string[]) => {
    if (!ids.length) return;
    const [runs, running] = await Promise.all([listLatestStockRunsFor(ids), listRunningStockRuns()]);
    if (runs) setLastRuns((prev) => { const next = new Map(prev); for (const id of ids) { const r = runs.get(id); if (r) next.set(id, r); else next.delete(id); } return next; });
    setServerRunning(running);
  }, []);
  const pendingFetch = useRef<Set<string>>(new Set()); // fiches à relire
  const pendingDeleted = useRef<Set<string>>(new Set()); // fiches supprimées
  const pendingModels = useRef<Set<string>>(new Set()); // fiches dont les marques ont changé
  const flushTimer = useRef<number | null>(null);
  const flush = useCallback(async () => {
    flushTimer.current = null;
    const deleted = pendingDeleted.current; pendingDeleted.current = new Set();
    const fetchIds = [...pendingFetch.current].filter((id) => !deleted.has(id)); pendingFetch.current = new Set();
    const modelIds = pendingModels.current; pendingModels.current = new Set();
    const patches = new Map<string, Partial<NetworkContact> | null>([...deleted].map((id) => [id, null]));
    const notes = new Map<string, string>();
    let full: ContactRow[] = [];
    if (fetchIds.length) {
      const got = await loadContactRows(fetchIds);
      if (got) {
        const seen = new Set(got.map((r) => r.id));
        for (const id of fetchIds) if (!seen.has(id)) patches.set(id, null); // supprimée entre-temps
        const known = new Set(contactsRef.current.map((c) => c.id));
        full = got.map((g) => {
          const r = patchFromRow(g as unknown as Record<string, unknown>);
          if (r.notes !== undefined) notes.set(g.id, r.notes);
          if (!known.has(g.id)) modelIds.add(g.id); // fiche nouvelle ici : ses marques aussi
          return r.patch as ContactRow;
        });
      } else for (const id of fetchIds) pendingFetch.current.add(id); // illisible : retentée au prochain changement
    }
    setContacts((prev) => mergeContacts(prev, patches, full));
    if (notes.size) setNotesById((m) => mergeNotes(m, notes, allNotesLoaded.current));
    void refreshRunsFor(full.map((c) => c.id));
    if (modelIds.size) {
      const byId = await loadContactModels([...modelIds]);
      if (byId) setContacts((prev) => { let changed = false; const next = prev.map((c) => { const m = byId.get(c.id); if (!m) return c; changed = true; return { ...c, models: m }; }); return changed ? next : prev; });
    }
  }, [refreshRunsFor]);
  const queueFlush = useCallback(() => { if (flushTimer.current == null) flushTimer.current = window.setTimeout(() => { void flush(); }, 400); }, [flush]);
  /** Fiches à relire (après une action sur elles, un relevé fini, un changement reçu…) ; `models` : leurs marques aussi. */
  const refetch = useCallback((ids: string[], models = false) => {
    for (const id of ids) { pendingFetch.current.add(id); if (models) pendingModels.current.add(id); }
    queueFlush();
  }, [queueFlush]);

  // RELECTURE COMPLÈTE : à l'ouverture et après une coupure du temps réel seulement. Une fiche changée PENDANT la lecture
  // est relue juste après (la lecture a pu la prendre avant le changement).
  const reloadSeq = useRef(0);
  const touchedDuringReload = useRef<Set<string> | null>(null);
  const reload = useCallback(async () => {
    const seq = ++reloadSeq.current;
    touchedDuringReload.current ??= new Set();
    const [r, runs, running] = await Promise.all([loadNetwork({ withoutNotes: true }), listLatestStockRuns(), listRunningStockRuns()]);
    if (seq !== reloadSeq.current) return; // une relecture plus récente est en cours : elle l'emporte
    setContacts(r.contacts);
    setLastRuns(runs);
    setServerRunning(running);
    setLoadError(r.error);
    setLoading(false);
    const touched = touchedDuringReload.current; touchedDuringReload.current = null;
    if (touched?.size) refetch([...touched], true);
  }, [refetch]);
  // Au plus une relecture complète par minute, 1,5 s après le dernier signal (10 s au plus d'attente).
  const reloadTimer = useRef<number | null>(null);
  const reloadAskedAt = useRef<number | null>(null);
  const lastAutoReload = useRef(0);
  const scheduleReload = useCallback(() => {
    const now = Date.now();
    reloadAskedAt.current ??= now;
    if (reloadTimer.current != null) window.clearTimeout(reloadTimer.current);
    const due = Math.max(Math.min(now + 1500, reloadAskedAt.current + 10_000), lastAutoReload.current + 60_000);
    reloadTimer.current = window.setTimeout(() => {
      reloadTimer.current = null; reloadAskedAt.current = null; lastAutoReload.current = Date.now();
      void reload();
    }, Math.max(0, due - now));
  }, [reload]);
  const onNetworkChange = useCallback((e?: NetworkChange) => {
    if (!e) { scheduleReload(); return; } // reconnexion : des changements ont pu être manqués
    if (e.table === 'network_contact_models') {
      const cid = typeof e.new.contact_id === 'string' ? e.new.contact_id
        : contactsRef.current.find((c) => c.models.some((m) => m.id === e.old.id))?.id;
      if (!cid) return;
      if (touchedDuringReload.current) { touchedDuringReload.current.add(cid); return; } // relue après la lecture complète
      pendingModels.current.add(cid);
      queueFlush();
      return;
    }
    const id = String((e.eventType === 'DELETE' ? e.old.id : e.new.id) ?? '');
    if (!id) return;
    if (touchedDuringReload.current) { touchedDuringReload.current.add(id); return; }
    if (e.eventType === 'DELETE') pendingDeleted.current.add(id); else pendingFetch.current.add(id);
    queueFlush();
  }, [scheduleReload, queueFlush]);

  // Relevé lancé d'ici et terminé : sa fiche et ses relevés seulement.
  const localScans = useRef<Set<string>>(new Set(activeDealerScans().map((s) => s.contactId)));
  useEffect(() => subscribeDealerScans(() => {
    scanTick((n) => n + 1);
    const now = new Set(activeDealerScans().map((s) => s.contactId));
    const done = [...localScans.current].filter((id) => !now.has(id));
    localScans.current = now;
    if (done.length) refetch(done);
  }), [refetch]);
  // Relevé « running » en base sans suivi local (relevé de nuit, autre onglet) : on relit la liste des relevés EN COURS
  // toutes les 10 s (quelques lignes) ; ceux qui viennent de finir font relire leur fiche et leurs relevés.
  useEffect(() => {
    const pending = [...serverRunning.keys()].some((id) => !isDealerScanning(id));
    if (!pending) return;
    const t = setInterval(() => {
      void listRunningStockRuns().then((running) => {
        const done = [...serverRunningRef.current.keys()].filter((id) => !running.has(id));
        setServerRunning(running);
        if (done.length) refetch(done);
      });
    }, 10_000);
    return () => clearInterval(t);
  }, [serverRunning, refetch]);
  const scanningIds = new Set<string>([...activeDealerScans().map((s) => s.contactId), ...serverRunning.keys()]);
  const queuedIds = new Set<string>(queuedDealerScans());
  // RELEVÉ GROUPÉ (13/10) : coche des vitrines dans la liste (filtrée par pays), un seul lancement.
  const [groupMode, setGroupMode] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const togglePick = useCallback((id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; }), []);
  useEffect(() => {
    void reload();
    const off = subscribeNetwork(onNetworkChange);
    return () => {
      off();
      if (flushTimer.current != null) { window.clearTimeout(flushTimer.current); flushTimer.current = null; }
      if (reloadTimer.current != null) { window.clearTimeout(reloadTimer.current); reloadTimer.current = null; }
    };
  }, [reload, onNetworkChange]);
  // Notes de la fiche ouverte : relues à chaque ouverture (quelques Ko), affichées dès qu'elles arrivent.
  useEffect(() => {
    if (!selectedId) return;
    let alive = true;
    void loadContactNotes(selectedId).then((n) => { if (alive && n != null) setNotesById((m) => (m.get(selectedId) === n ? m : new Map(m).set(selectedId, n))); });
    return () => { alive = false; };
  }, [selectedId]);
  useEffect(() => {
    void import('../data/europe.json').then((m) => setGeo((m.default ?? m) as unknown as CountryGeo[]));
  }, []);
  useEffect(() => {
    let alive = true;
    const load = () => { void listCarteExchanges().then((m) => { if (alive) setExchanges(m); }); };
    load();
    const t = setInterval(load, 120_000);
    return () => { alive = false; clearInterval(t); };
  }, [mailTick]);
  const exchangeOf = useMemo(() => {
    const m = new Map<string, ExchangeSummary>();
    for (const [id, rows] of exchanges) m.set(id, exchangeSummary(rows));
    return m;
  }, [exchanges]);
  // Les fils de l'onglet Échanges : une ligne par fiche, le dernier e-mail (envoyé ou reçu) en tête, du plus récent au
  // plus ancien.
  const threads = useMemo(() => {
    const at = (r: ExchangeLite) => Date.parse(r.direction === 'in' ? (r.received_at ?? r.created_at) : (r.sent_at ?? r.created_at)) || 0;
    // TITULAIRE DU DOSSIER (04/12, Channing : « on doit pouvoir voir les conversations des autres commerciaux, mais les
    // relances doivent être attitrées, chacun gère ses dossiers ») : celui qui a écrit en dernier (sent_by du dernier envoi).
    const out: ThreadRow[] = [];
    for (const c of contacts) {
      const rows = exchanges.get(c.id); const sum = exchangeOf.get(c.id);
      if (!rows?.length || !sum || sum.state === 'aucun') continue;
      const live = rows.filter((r) => r.status !== 'failed');
      if (live.length === 0) continue;
      const sorted = [...live].sort((a, b) => at(b) - at(a));
      const lastOut = sorted.find((r) => r.direction !== 'in' && r.status === 'sent') ?? null;
      const mine = !lastOut?.sent_by || lastOut.sent_by === userId; // un envoi sans auteur connu (ancien) : à qui veut
      out.push({ c, sum, last: sorted[0], lastIn: sorted.find((r) => r.direction === 'in') ?? null, lastOut, at: at(sorted[0]), mine, ownerName: lastOut?.sender_name ?? null });
    }
    return out.sort((a, b) => b.at - a.at);
  }, [contacts, exchanges, exchangeOf, userId]);
  // « À relancer » et « Relancer les n » : MES dossiers seulement ; ceux des autres restent visibles, étiquetés à leur nom.
  const threadCounts = useMemo(() => ({
    tous: threads.length,
    a_relancer: threads.filter((t) => t.sum.state === 'a_relancer' && t.mine).length,
    a_relancer_autres: threads.filter((t) => t.sum.state === 'a_relancer' && !t.mine).length,
    recus: threads.filter((t) => !!t.lastIn).length,
    contactes: threads.filter((t) => t.sum.state === 'contacte').length,
  }), [threads]);
  const shownThreads = useMemo(() => threads.filter((t) => exchangeSub === 'tous' || (exchangeSub === 'a_relancer' ? t.sum.state === 'a_relancer' && t.mine : exchangeSub === 'recus' ? !!t.lastIn : t.sum.state === 'contacte')), [threads, exchangeSub]);
  // LIEN PROFOND (03/12) : /carte?contact=<id> (la cloche « X a répondu », l'e-mail de rappel) ouvre la fiche.
  useEffect(() => {
    const open = () => { const id = contactIdOf(window.location.search); if (id) { setSelectedId(id); setPanelOpen(true); } };
    open();
    window.addEventListener('locationchange', open); window.addEventListener('popstate', open);
    return () => { window.removeEventListener('locationchange', open); window.removeEventListener('popstate', open); };
  }, []);

  // ── Géométrie projetée (une fois) ──
  const countryPaths = useMemo(() => {
    if (!geo) return [];
    return geo.map((c) => {
      let d = '';
      for (const ring of c.rings) {
        ring.forEach(([lng, lat], i) => {
          const [x, y] = project(lat, lng);
          d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
        });
        d += 'Z';
      }
      return { id: c.id, name: c.name, d, network: isNetworkCountry(c.name) };
    });
  }, [geo]);

  // ── Vue (pan/zoom) ──
  const svgRef = useRef<SVGSVGElement>(null);
  // `view` = vue VALIDÉE (React : regroupement des épingles, libellés). Pendant
  // un geste, la transformation est appliquée DIRECTEMENT au DOM (viewRef +
  // applyLive) sans re-rendre les 61 tracés — constat 07/09 : « la carte lag
  // énormément » sur un PC modeste, chaque mouvement de souris re-rendait la
  // géométrie entière avec son ombre portée.
  const [view, setView] = useState<View>(() => fitView());
  const viewRef = useRef(view);
  const mapGRef = useRef<SVGGElement>(null);
  const pinsGRef = useRef<SVGGElement>(null);
  const rafRef = useRef<number | null>(null);
  const commitTimer = useRef<number | null>(null);
  const applyLive = (v: View) => {
    viewRef.current = v;
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const { k, tx, ty } = viewRef.current;
      mapGRef.current?.setAttribute('transform', `translate(${tx} ${ty}) scale(${k})`);
      const pins = pinsGRef.current?.children;
      if (pins) for (const el of pins) {
        const x = Number((el as SVGGElement).dataset.x), y = Number((el as SVGGElement).dataset.y);
        (el as SVGGElement).setAttribute('transform', `translate(${x * k + tx} ${y * k + ty})`);
      }
    });
  };
  const commitView = () => { setView(viewRef.current); };
  const commitSoon = () => {
    if (commitTimer.current != null) window.clearTimeout(commitTimer.current);
    commitTimer.current = window.setTimeout(commitView, 140);
  };
  useEffect(() => { viewRef.current = view; applyLive(view); }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  const drag = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean } | null>(null);
  const pinch = useRef<{ d: number; k: number; cx: number; cy: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const downTarget = useRef<Element | null>(null);

  const svgPoint = (clientX: number, clientY: number): [number, number] => {
    const svg = svgRef.current!;
    const r = svg.getBoundingClientRect();
    // Le viewBox est ajusté en « meet » : même échelle sur les deux axes.
    const s = Math.min(r.width / W, r.height / H);
    const ox = (r.width - W * s) / 2, oy = (r.height - H * s) / 2;
    return [(clientX - r.left - ox) / s, (clientY - r.top - oy) / s];
  };
  const zoomAt = (factor: number, px: number, py: number, live = false) => {
    const v = viewRef.current;
    const k = Math.min(40, Math.max(0.8, v.k * factor));
    const f = k / v.k;
    const next = clampView({ k, tx: px - (px - v.tx) * f, ty: py - (py - v.ty) * f });
    if (live) { applyLive(next); commitSoon(); } else { viewRef.current = next; setView(next); }
  };
  // Molette et TRACKPAD (demande Antoine 07/09 : « dézoomer avec le pad
  // directement ») : écouteur natif non passif — React enregistre `wheel` en
  // passif, donc preventDefault n'agissait pas : le pincement zoomait la
  // PAGE et le défilement à deux doigts faisait défiler la page. Le pincement
  // arrive en wheel + ctrlKey avec de petits deltas : facteur renforcé.
  const zoomAtRef = useRef(zoomAt); zoomAtRef.current = zoomAt;
  const svgPointRef = useRef(svgPoint); svgPointRef.current = svgPoint;
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const [px, py] = svgPointRef.current(e.clientX, e.clientY);
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const gain = e.ctrlKey || e.metaKey ? 0.012 : 0.0015;
      zoomAtRef.current(Math.exp(-e.deltaY * unit * gain), px, py, true);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);
  const onPointerDown = (e: React.PointerEvent) => {
    svgRef.current?.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const [ax, ay] = svgPoint(a.x, a.y); const [bx, by] = svgPoint(b.x, b.y);
      pinch.current = { d: Math.hypot(bx - ax, by - ay), k: viewRef.current.k, cx: (ax + bx) / 2, cy: (ay + by) / 2 };
      drag.current = null;
      return;
    }
    const [px, py] = svgPoint(e.clientX, e.clientY);
    drag.current = { x: px, y: py, tx: viewRef.current.tx, ty: viewRef.current.ty, moved: false };
    downTarget.current = e.target as Element;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const [ax, ay] = svgPoint(a.x, a.y); const [bx, by] = svgPoint(b.x, b.y);
      const d = Math.hypot(bx - ax, by - ay);
      const k = Math.min(40, Math.max(0.8, pinch.current.k * (d / pinch.current.d)));
      const p = pinch.current;
      const v = viewRef.current; const f = k / v.k;
      applyLive(clampView({ k, tx: p.cx - (p.cx - v.tx) * f, ty: p.cy - (p.cy - v.ty) * f }));
      return;
    }
    if (!drag.current) return;
    const [px, py] = svgPoint(e.clientX, e.clientY);
    const d = drag.current;
    const dx = px - d.x, dy = py - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
    // Valeurs capturées MAINTENANT : la mise à jour React s'exécute plus tard,
    // et si le pointeur est sorti du cadre entre-temps, drag.current est déjà
    // null (plantage « reading 'tx' », 07/09).
    applyLive(clampView({ ...viewRef.current, tx: d.tx + dx, ty: d.ty + dy }));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    const wasClick = drag.current && !drag.current.moved;
    drag.current = null;
    commitView(); // fin de geste : React reprend la main (regroupement, libellés)
    if (!wasClick) return;
    if (placing) {
      const [px, py] = svgPoint(e.clientX, e.clientY);
      const v = viewRef.current;
      const [lat, lng] = unproject((px - v.tx) / v.k, (py - v.ty) / v.k);
      void placeAt(lat, lng);
      return;
    }
    const t = downTarget.current;
    downTarget.current = null;
    if (!t) return;
    const pin = t.closest('[data-pin]');
    if (pin) { const c = contacts.find((x) => x.id === pin.getAttribute('data-pin')); if (c) selectContact(c); return; }
    const cl = t.closest('[data-cluster]');
    if (cl) {
      const x = Number(cl.getAttribute('data-x')), y = Number(cl.getAttribute('data-y'));
      centerOn(...unproject(x, y), Math.min(40, viewRef.current.k * 2.2));
      return;
    }
    const land = t.closest('[data-iso]');
    if (land) pickCountry(land.getAttribute('data-iso') || null);
  };
  const centerOn = (lat: number, lng: number, k?: number) => {
    const [x, y] = project(lat, lng);
    const kk = k ?? Math.max(viewRef.current.k, 4);
    const next = clampView({ k: kk, tx: W / 2 - x * kk, ty: H / 2 - y * kk });
    viewRef.current = next; setView(next);
  };

  const placingRef = useRef(placing); placingRef.current = placing;
  // Survol : pas de re-rendu pendant un glissement (la carte défile sous le curseur).
  const hoverCountryLive = useCallback((name: string | null) => { if (!drag.current) setHoverCountry(name); }, []);
  const pickCountry = useCallback((iso: string | null) => {
    if (!iso) return;
    setCountryFilter((f) => (f === iso ? null : iso));
  }, []);

  // ── Placement (clic sur la carte) ──
  const placeAt = async (lat: number, lng: number) => {
    const la = Math.round(lat * 1000) / 1000, ln = Math.round(lng * 1000) / 1000;
    if (placing === 'form' && editing) {
      setEditing({ ...editing, lat: la, lng: ln });
      setPlacing(null);
      return;
    }
    if (placing && placing !== 'form') {
      setBusy(true);
      const err = await moveContact(placing, la, ln);
      setBusy(false);
      setPlacing(null);
      if (err) setFlash(err); else { setFlash('Épingle déplacée.'); refetch([placing]); }
    }
  };

  // ── Filtres ──
  /**
   * LES MARQUES D'UN CONTACT (24/11, Channing : « quand je clique BMW ça m'enlève les concessions BMW »). Avant, le filtre
   * ne lisait que les lignes « modèles suivis » saisies à la main (18 contacts sur 427) : les neuf BMW d'Autriche, sans
   * ligne, disparaissaient. Désormais : les marques écrites dans le nom de la fiche (« BMW / MINI (Denzel) »), plus
   * celles des lignes modèles. Comptes sous le filtre pays courant, liste alphabétique.
   */
  // Marques d'une fiche, calculées UNE fois par objet contact (27/11) : le filtre et le compteur de marques les
  // redemandaient pour les 500 fiches à chaque frappe ou changement de filtre.
  const brandCache = useRef(new WeakMap<NetworkContact, string[]>());
  const brandsOfContact = useCallback((c: NetworkContact): string[] => {
    const hit = brandCache.current.get(c);
    if (hit) return hit;
    const out = new Set<string>();
    for (const b of nameBrands(c.name, CAR_BRANDS)) out.add(b.toUpperCase());
    for (const b of c.models.map((x) => x.brand.trim().toUpperCase()).filter(Boolean)) out.add(b);
    // 04/12 : ce qu'elle CHERCHE compte aussi (filtre « Marque » = vend ou cherche).
    for (const b of wantedBrands(c)) out.add(b);
    const res = [...out]; brandCache.current.set(c, res); return res;
  }, []);
  const searchNotes = query.trim() ? notesById : null; // sans recherche, les notes ne changent pas la liste filtrée
  const filtered = useMemo(() => contacts.filter((c) =>
    (!countryFilter || c.country === countryFilter)
    && (!kindFilter || c.kind === kindFilter)
    && (!brandFilter || brandsOfContact(c).includes(brandFilter))
    && (!relationFilter || levelOf(c) === relationFilter)
    && (!aiOnly || isAiContact(c))
    && contactMatchesQuery(c, query, searchNotes?.get(c.id))), [contacts, countryFilter, kindFilter, brandFilter, relationFilter, aiOnly, query, brandsOfContact, searchNotes]);
  // RECHERCHE DANS LES NOTES (01/12) : la Carte s'ouvre sans les notes ; elles sont lues toutes, une fois, à la première
  // recherche (≈ 0,9 Mo), puis tenues à jour par le temps réel comme celles d'une fiche ouverte.
  const [allNotes, setAllNotes] = useState<'non' | 'en cours' | 'oui'>('non');
  useEffect(() => {
    if (!query.trim() || allNotes !== 'non') return;
    setAllNotes('en cours');
    void loadAllNotes().then((m) => {
      if (!m) { setAllNotes('non'); return; }
      setNotesById((prev) => { const next = new Map(m); for (const [id, v] of prev) next.set(id, v); return next; });
      allNotesLoaded.current = true;
      setAllNotes('oui');
    });
  }, [query, allNotes]);
  const kinds = useMemo(() => (Object.keys(KIND_LABEL) as ContactKind[]).filter((k) => contacts.some((c) => c.kind === k)), [contacts]);
  const brands = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of contacts) { if (countryFilter && c.country !== countryFilter) continue; for (const b of brandsOfContact(c)) m.set(b, (m.get(b) ?? 0) + 1); }
    return [...m.entries()].sort((x, y) => x[0].localeCompare(y[0], 'fr'));
  }, [contacts, countryFilter, brandsOfContact]);
  const scopeLabel = [kindFilter && KIND_LABEL[kindFilter], countryFilter && (COUNTRY_NAMES[countryFilter] ?? countryFilter), brandFilter, relationFilter && RELATION_LABEL[relationFilter], query && `« ${query} »`].filter(Boolean).join(' · ') || 'tous les contacts';
  const aiCount = useMemo(() => contacts.filter(isAiContact).length, [contacts]);
  const selected = useMemo(() => {
    const c = contacts.find((x) => x.id === selectedId);
    return c ? { ...c, notes: notesById.get(c.id) ?? c.notes } : null;
  }, [contacts, selectedId, notesById]);
  const countries = useMemo(() => [...new Set(contacts.map((c) => c.country))].sort(), [contacts]);

  // ── Épingles et regroupement (dans l'espace écran → dépend du zoom) ──
  const pins = useMemo(() => filtered.map((c) => {
    const placed = c.lat != null && c.lng != null;
    const [lat, lng] = placed ? [c.lat!, c.lng!] : (COUNTRY_CENTROIDS[c.country] ?? [50, 10]);
    const [x, y] = project(lat, lng);
    return { c, x, y, placed };
  }), [filtered]);
  const clusters = useMemo(() => {
    const out: Array<{ x: number; y: number; items: typeof pins }> = [];
    const thr = 22 / view.k; // 22 unités écran
    for (const p of pins) {
      const hit = out.find((cl) => Math.hypot(cl.x - p.x, cl.y - p.y) < thr);
      if (hit) { hit.items.push(p); hit.x = (hit.x * (hit.items.length - 1) + p.x) / hit.items.length; hit.y = (hit.y * (hit.items.length - 1) + p.y) / hit.items.length; }
      else out.push({ x: p.x, y: p.y, items: [p] });
    }
    return out;
  }, [pins, view.k]);

  // ── Édition ──
  const startCreate = () => {
    setEditing(emptyInput(countryFilter ?? 'NL'));
    setEditModels([]);
    setSelectedId(null);
    setPanelOpen(true);
  };
  const startEdit = async (c: NetworkContact) => {
    // NOTES RELUES AVANT D'ÉDITER (01/12) : la liste est lue sans elles ; un formulaire ouvert sans les notes les
    // effacerait à l'enregistrement. Illisibles → pas de formulaire, rien n'est touché.
    setBusy(true);
    const notes = await loadContactNotes(c.id);
    setBusy(false);
    if (notes == null) { setFlash('Notes de la fiche illisibles : réessaie dans un instant (rien n\'a été modifié).'); return; }
    setNotesById((m) => (m.get(c.id) === notes ? m : new Map(m).set(c.id, notes)));
    const { id, name, kind, role, country, city, lat, lng, contact_name, phone, email, website, relation, vehicle_types, monthly_volume, opportunity, margin, reliability, comment, market_share, stock_total } = c;
    setEditing({ id, name, kind, role, country, city, lat, lng, contact_name, phone, email, website, website2: c.website2 ?? '', relation, vehicle_types, monthly_volume, opportunity, margin, reliability, comment, notes, market_share, stock_total, stock_frequency: c.stock_frequency ?? 'daily', people: Array.isArray(c.people) ? c.people : [] });
    setEditModels(c.models.map((m) => ({ brand: m.brand, model: m.model, qty: m.qty, note: m.note })));
    setPanelOpen(true);
  };
  const submit = async () => {
    if (!editing) return;
    if (!editing.name.trim()) { setFlash('Le nom est requis.'); return; }
    setBusy(true);
    let e = { ...editing, name: editing.name.trim(), country: editing.country.toUpperCase() };
    // Ville sans épingle → dictionnaire ; sinon centre du pays (« à placer »).
    if ((e.lat == null || e.lng == null) && e.city) {
      const hit = findCity(e.city, e.country);
      if (hit) e = { ...e, lat: hit.lat, lng: hit.lng };
    }
    const r = await saveContact(e, userId);
    if (r.error || !r.id) { setBusy(false); setFlash(r.error ?? 'Échec.'); return; }
    const err = await saveContactModels(r.id, editModels);
    setBusy(false);
    if (err) { setFlash(err); return; }
    setFlash('Enregistré.');
    setEditing(null);
    setSelectedId(r.id);
    const savedId = r.id;
    setNotesById((m) => new Map(m).set(savedId, e.notes ?? ''));
    refetch([savedId], true);
  };
  /** INTERLOCUTEUR PRINCIPAL (27/11, Channing : « pouvoir ajouter chaque décisionnaire comme personne de contact ») : une
   *  personne de la fiche devient le contact principal (nom — rôle, e-mail, téléphone) ; l'ancien contact principal, s'il
   *  était nommé, passe dans les autres interlocuteurs. Les relances groupées écrivent alors à cette personne. */
  const promote = async (c: NetworkContact, p: NetworkContactPerson) => {
    // 01/12 : sans les notes — la fiche de la liste n'en a pas, et une copie gardée pourrait dater : on ne les réécrit pas.
    const { id, created_by: _cb, created_at: _ca, updated_at: _ua, models: _m, notes: _n, ...rest } = c; // eslint-disable-line @typescript-eslint/no-unused-vars
    const prev = splitContactName(c.contact_name);
    const others = (c.people ?? []).filter((x) => x !== p && !(x.email && p.email && x.email.toLowerCase() === p.email.toLowerCase()) && !(x.name && x.name.trim().toLowerCase() === p.name.trim().toLowerCase()));
    const keepPrev = prev.person && prev.person.trim().toLowerCase() !== p.name.trim().toLowerCase() && !others.some((x) => x.name.trim().toLowerCase() === prev.person!.trim().toLowerCase());
    const people: NetworkContactPerson[] = [
      ...(keepPrev ? [{ name: prev.person!, role: prev.role ?? '', email: c.email && c.email.toLowerCase() !== p.email.toLowerCase() ? c.email : '', phone: c.phone && c.phone !== p.phone ? c.phone : '' }] : []),
      ...others,
    ];
    setBusy(true);
    const r = await saveContact({ ...rest, id, contact_name: p.role.trim() ? `${p.name.trim()} — ${p.role.trim()}` : p.name.trim(), email: p.email || c.email, phone: p.phone || c.phone, people }, userId);
    setBusy(false);
    if (r.error) { setFlash(r.error); return; }
    setFlash(`${p.name} est maintenant l'interlocuteur principal.`);
    refetch([id]);
  };
  const remove = async (c: NetworkContact) => {
    if (!confirm(`Supprimer « ${c.name} » de la carte ?`)) return;
    setBusy(true);
    const err = await deleteContact(c.id);
    setBusy(false);
    if (err) setFlash(err); else { setFlash('Contact supprimé.'); setSelectedId(null); setContacts((prev) => prev.filter((x) => x.id !== c.id)); }
  };
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(null), 3500); return () => clearTimeout(t); }, [flash]);

  const selectContact = (c: NetworkContact, opts?: { exchanges?: boolean }) => {
    setFromExchanges(!!opts?.exchanges);
    setSelectedId(c.id);
    setEditing(null);
    if (c.lat != null && c.lng != null) centerOn(c.lat, c.lng);
    else { const [la, ln] = COUNTRY_CENTROIDS[c.country] ?? [50, 10]; centerOn(la, ln, 3); }
  };
  // Référence stable pour les lignes mémoïsées (selectContact change à chaque rendu).
  const selectContactRef = useRef(selectContact); selectContactRef.current = selectContact;
  const onRowSelect = useCallback((c: NetworkContact) => selectContactRef.current(c), []);

  // ── Rendu ──
  return (
    <div className="-mx-6 -my-8 max-md:-mx-3 h-[calc(100vh-64px)] min-h-[560px] flex max-md:flex-col overflow-hidden bg-[#eef3f8]">
      {/* ── Carte ── */}
      <div className="relative flex-1 min-w-0 min-h-[320px] select-none">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className={`w-full h-full touch-none ${placing ? 'cursor-crosshair' : drag.current ? 'cursor-grabbing' : 'cursor-grab'}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={onPointerUp}
        >
          <defs>
            <radialGradient id="sea" cx="50%" cy="40%" r="80%">
              <stop offset="0%" stopColor="#f4f8fc" />
              <stop offset="100%" stopColor="#d3dfec" />
            </radialGradient>
            <filter id="pinShadow" x="-50%" y="-50%" width="200%" height="200%">
              <feDropShadow dx="0" dy="1.2" stdDeviation="1.2" floodColor="#0f172a" floodOpacity="0.35" />
            </filter>
          </defs>
          <rect x="0" y="0" width={W} height={H} fill="url(#sea)" />
          {/* Transformations écrites depuis viewRef (vue LIVE) : un re-rendu React
              en plein geste (survol d'un pays sous le curseur) ne ramène pas la
              carte à la dernière vue validée. */}
          <g ref={mapGRef} transform={`translate(${viewRef.current.tx} ${viewRef.current.ty}) scale(${viewRef.current.k})`} style={{ willChange: 'transform' }}>
            <LandLayer paths={countryPaths} activeIso={countryFilter} onHover={hoverCountryLive} />
            {/* Noms des pays du réseau */}
            {view.k >= 1.6 && NETWORK_COUNTRIES.map((iso) => {
              const [la, ln] = COUNTRY_CENTROIDS[iso];
              const [x, y] = project(la, ln);
              return (
                <text key={iso} x={x} y={y} textAnchor="middle" fontSize={11 / view.k} fill="#5b7390" fontWeight={600} letterSpacing={0.8 / view.k} style={{ pointerEvents: 'none', textTransform: 'uppercase' }}>
                  {COUNTRY_NAMES[iso] ?? iso}
                </text>
              );
            })}
          </g>
          {/* Épingles : couche ÉCRAN (hors du groupe transformé) — taille
              constante sans mise à l'échelle, déplacées directement par
              applyLive pendant un geste. */}
          <g ref={pinsGRef}>
            {clusters.map((cl, i) => {
              const single = cl.items.length === 1 ? cl.items[0] : null;
              const isSel = single ? single.c.id === selectedId : cl.items.some((p) => p.c.id === selectedId);
              const lv = viewRef.current;
              const sx = cl.x * lv.k + lv.tx, sy = cl.y * lv.k + lv.ty;
              if (!single) {
                // Groupe d'épingles : la couleur du niveau quand toutes l'ont, sinon neutre.
                const levels = new Set(cl.items.map((p) => levelColor(p.c)));
                const color = levels.size === 1 ? [...levels][0] : '#475569';
                return (
                  <g key={`cl${i}`} data-x={cl.x} data-y={cl.y} data-cluster={i} transform={`translate(${sx} ${sy})`} className="cursor-pointer" filter="url(#pinShadow)">
                    <circle r={isSel ? 16 : 14} fill={color} stroke="#fff" strokeWidth={2.5} />
                    <text y={4.5} textAnchor="middle" fontSize={12} fontWeight={700} fill="#fff" style={{ pointerEvents: 'none' }}>{cl.items.length}</text>
                  </g>
                );
              }
              const c = single.c;
              const color = levelColor(c);
              const lvl = levelOf(c);
              return (
                <g key={c.id} data-x={single.x} data-y={single.y} data-pin={c.id} transform={`translate(${sx} ${sy})`} className="cursor-pointer">
                  {lvl === 'discussion' && <circle r={isSel ? 20 : 16} fill={color} opacity={0.18}><animate attributeName="r" values={`${isSel ? 16 : 12};${isSel ? 24 : 20};${isSel ? 16 : 12}`} dur="2.2s" repeatCount="indefinite" /></circle>}
                  <g filter="url(#pinShadow)">
                    <circle r={isSel ? 9 : 7} fill={color} stroke="#fff" strokeWidth={2} strokeDasharray={single.placed ? undefined : '2 2'} opacity={single.placed ? 1 : 0.75} />
                  </g>
                  {(view.k >= 5 || isSel) && (
                    <text x={isSel ? 13 : 11} y={4} fontSize={11} fontWeight={600} fill="#1e293b" stroke="#fff" strokeWidth={3} paintOrder="stroke" style={{ pointerEvents: 'none' }}>{c.name}</text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Survol pays */}
        {hoverCountry && !placing && (
          <div className="absolute left-4 bottom-4 text-xs font-medium text-slate-600 bg-white/85 backdrop-blur rounded-full px-3 py-1 shadow-sm pointer-events-none">{hoverCountry}</div>
        )}
        {/* Mode placement */}
        {placing && (
          <div className="absolute inset-x-0 top-3 flex justify-center pointer-events-none">
            <div className="flex items-center gap-2 text-sm font-medium text-white bg-brand-ocean rounded-full px-4 py-2 shadow-lg pointer-events-auto">
              <Crosshair className="w-4 h-4" /> Clique sur la carte pour poser l'épingle
              <button onClick={() => setPlacing(null)} className="ml-2 bg-white/20 hover:bg-white/30 rounded-full px-2 py-0.5 text-xs">Annuler</button>
            </div>
          </div>
        )}
        {/* Contrôles */}
        <div className="absolute right-3 top-3 flex flex-col gap-1">
          {[
            { icon: ZoomIn, fn: () => zoomAt(1.6, W / 2, H / 2), t: 'Zoom avant' },
            { icon: ZoomOut, fn: () => zoomAt(1 / 1.6, W / 2, H / 2), t: 'Zoom arrière' },
            { icon: Maximize2, fn: () => { const v = fitView(); viewRef.current = v; setView(v); }, t: 'Toute l’Europe' },
          ].map(({ icon: I, fn, t }) => (
            <button key={t} title={t} onClick={fn} className="w-9 h-9 grid place-items-center bg-white/90 backdrop-blur rounded-lg shadow-sm border border-slate-200 text-slate-600 hover:text-brand-ocean hover:bg-white transition-colors"><I className="w-4 h-4" /></button>
          ))}
        </div>
        {/* Légende */}
        <div className="absolute left-3 top-3 flex flex-col gap-1.5 text-[11px] text-slate-600 bg-white/85 backdrop-blur rounded-xl px-3 py-2 shadow-sm border border-slate-200">
          {RELATION_SUGGESTIONS.map((r) => (
            <button key={r} title={RELATION_HELP[r]} onClick={() => setRelationFilter((f) => (f === r ? null : r))} className={`flex items-center gap-2 rounded px-1 -mx-1 ${relationFilter === r ? 'bg-slate-100 font-semibold' : 'hover:bg-slate-50'}`}>
              <span className="w-2.5 h-2.5 rounded-full border border-white shadow" style={{ background: RELATION_COLOR[r] }} /> {RELATION_LABEL[r]}
            </button>
          ))}
        </div>
        {/* Bouton panneau (mobile) */}
        <button onClick={() => setPanelOpen((o) => !o)} className="md:hidden absolute right-3 bottom-3 bg-white rounded-full shadow-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700">
          {panelOpen ? 'Masquer la liste' : `Contacts (${filtered.length})`}
        </button>
        {flash && <div className="absolute inset-x-0 bottom-4 flex justify-center pointer-events-none"><div className="text-sm text-white bg-slate-900/90 rounded-full px-4 py-2 shadow-lg">{flash}</div></div>}
        {loading && <div className="absolute inset-0 grid place-items-center pointer-events-none"><Loader2 className="w-6 h-6 text-brand-ocean animate-spin" /></div>}
      </div>

      {/* ── Panneau ── */}
      <aside className={`w-[400px] max-md:w-full max-md:h-[46vh] shrink-0 bg-white border-l max-md:border-l-0 max-md:border-t border-slate-200 flex flex-col ${panelOpen ? '' : 'max-md:hidden'}`}>
        {editing ? (
          <ContactForm value={editing} models={editModels} onChange={setEditing} onModels={setEditModels} onPlace={() => setPlacing('form')} onCancel={() => { setEditing(null); setPlacing(null); }} onSubmit={submit} busy={busy} />
        ) : selected ? (<>
          <ContactDetail c={selected} canEdit={canEdit} busy={busy} onClose={() => setSelectedId(null)} onEdit={() => void startEdit(selected)} onMove={() => setPlacing(selected.id)} onDelete={() => remove(selected)} onFilterBrand={(b) => { setQuery(b); setSelectedId(null); }} onShowcase={() => setShowcaseFor({ id: selected.id, name: selected.name, url: selected.website, url2: selected.website2 ?? null, country: selected.country, frequency: selected.stock_frequency ?? null, unreadable: selected.showcase_unreadable ?? null })} run={lastRuns.get(selected.id)} scanning={scanningIds.has(selected.id)} onPromote={(p) => void promote(selected, p)} onMail={() => { setReplyTo(null); setMailFor(selected); }} onRelance={(r) => { setReplyTo(r); setMailFor(selected); }} exchange={exchangeOf.get(selected.id)} mailTick={mailTick} focusExchanges={fromExchanges} />
          {showcaseFor && <ShowcaseModal contactId={showcaseFor.id} name={showcaseFor.name} url={showcaseFor.url} url2={showcaseFor.url2 ?? null} country={showcaseFor.country} frequency={showcaseFor.frequency} unreadable={showcaseFor.unreadable} onClose={() => { refetch([showcaseFor.id]); setShowcaseFor(null); }} />}
        </>) : (
          <>
            <div className="p-4 border-b border-slate-100 space-y-3">
              <div className="flex items-center gap-2">
                <MapPin className="w-5 h-5 text-brand-ocean" />
                <h1 className="text-lg font-bold text-slate-900">Carte du réseau</h1>
                <span className="text-xs text-slate-400 ml-auto">{contacts.length} contacts</span>
              </div>
              {/* CONTACTS / ÉCHANGES (03/12) : l'onglet Échanges est la boîte de réception de la Carte. */}
              <div className="grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-sm">
                <button onClick={() => setPanelView('contacts')} className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 ${panelView === 'contacts' ? 'bg-white shadow-sm text-slate-900 font-medium' : 'text-slate-500 hover:text-slate-700'}`}><Users className="w-4 h-4" /> Contacts</button>
                <button onClick={() => setPanelView('echanges')} className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 ${panelView === 'echanges' ? 'bg-white shadow-sm text-slate-900 font-medium' : 'text-slate-500 hover:text-slate-700'}`} title="Les e-mails envoyés depuis la Carte par toute l'équipe, les réponses reçues, les relances à faire"><Inbox className="w-4 h-4" /> Échanges{threadCounts.tous ? <span className={`text-[11px] rounded-full px-1.5 ${threadCounts.a_relancer ? 'bg-red-100 text-red-700' : 'bg-slate-200 text-slate-600'}`}>{threadCounts.a_relancer || threadCounts.tous}</span> : null}</button>
              </div>
              {panelView === 'contacts' && (<>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nom, ville, marque ou modèle (ex. Toyota, Elroq)…" className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-ocean/40" />
                {query && <button onClick={() => setQuery('')} className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {countries.map((iso) => (
                  <button key={iso} onClick={() => setCountryFilter((f) => (f === iso ? null : iso))} className={`text-xs rounded-full px-2 py-0.5 border transition-colors ${countryFilter === iso ? 'bg-brand-ocean text-white border-brand-ocean' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'}`}>
                    {FLAG[iso] ?? ''} {COUNTRY_NAMES[iso] ?? iso} <span className="opacity-60">{contacts.filter((c) => c.country === iso).length}</span>
                  </button>
                ))}
                {aiCount > 0 && (
                  <button onClick={() => setAiOnly((v) => !v)} title="Contacts ajoutés par Ada (acheteurs) et Dana (vendeurs)" className={`text-xs rounded-full px-2 py-0.5 border transition-colors ${aiOnly ? 'bg-violet-600 text-white border-violet-600' : 'bg-violet-50 border-violet-200 text-violet-700 hover:bg-violet-100'}`}>
                    Ajoutés par IA <span className="opacity-70">{aiCount}</span>
                  </button>
                )}
                {(countryFilter || relationFilter || query || aiOnly || kindFilter || brandFilter) && (
                  <button onClick={() => { setCountryFilter(null); setRelationFilter(null); setQuery(''); setAiOnly(false); setKindFilter(null); setBrandFilter(null); }} className="text-xs text-slate-500 hover:text-slate-700 underline px-1">tout afficher</button>
                )}
              </div>
              {/* Catégories (07/11) : loueurs et leasing séparés, comptes sous le filtre pays courant. */}
              <div className="flex flex-wrap gap-1.5 items-center">
                {kinds.map((k) => { const n = contacts.filter((c) => c.kind === k && (!countryFilter || c.country === countryFilter)).length; return (
                  <button key={k} onClick={() => setKindFilter((f) => (f === k ? null : k))} className={`text-xs rounded-full px-2 py-0.5 border transition-colors ${kindFilter === k ? 'bg-slate-800 text-white border-slate-800' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'}`}>
                    {KIND_LABEL[k]} <span className="opacity-60">{n}</span>
                  </button>
                ); })}
                {brands.length > 0 && (
                  <select value={brandFilter ?? ''} onChange={(e) => setBrandFilter(e.target.value || null)} className="text-xs rounded-full px-2 py-0.5 border border-slate-300 bg-white text-slate-600" title="Contacts qui vendent ou cherchent cette marque">
                    <option value="">Marque : toutes</option>
                    {brands.map(([b, n]) => <option key={b} value={b}>{b} ({n})</option>)}
                  </select>
                )}
              </div>
              {canEdit && (
                <button onClick={startCreate} className="w-full flex items-center justify-center gap-1.5 bg-brand-ocean hover:bg-brand-encre text-white rounded-lg px-3 py-2 text-sm font-medium transition-colors"><Plus className="w-4 h-4" /> Ajouter un contact</button>
              )}
              {/* Relevé groupé des vitrines (13/10) : on coche, on lance, deux à la fois côté worker. */}
              {(() => {
                const withSite = filtered.filter((c) => !!c.website);
                const pickedHere = withSite.filter((c) => picked.has(c.id) && !scanningIds.has(c.id) && !queuedIds.has(c.id));
                const launch = () => {
                  const n = queueDealerScans(pickedHere.map((c) => ({ contactId: c.id, name: c.name, url: c.website! })), displayName || email || 'carte');
                  setPicked(new Set()); setGroupMode(false);
                  if (n === 0) alert('Rien à lancer : les vitrines cochées sont déjà en cours ou en attente.');
                };
                return (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button onClick={() => { setGroupMode((m) => !m); setPicked(new Set()); }} aria-pressed={groupMode} className={`flex items-center gap-1.5 text-xs rounded-lg px-2.5 py-1.5 border transition-colors ${groupMode ? 'bg-sky-600 text-white border-sky-600' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`} title="Cocher plusieurs vitrines de la liste et lancer leurs relevés d'un coup (deux à la fois)">
                        <ListChecks className="w-3.5 h-3.5" /> {groupMode ? 'Annuler la sélection' : 'Relevé groupé'}
                      </button>
                      {!groupMode && filtered.some((c) => !!(c.email ?? '').trim()) && (
                        <button onClick={() => setMailOpen(true)} className="flex items-center gap-1.5 text-xs rounded-lg px-2.5 py-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-50" title="Un e-mail séparé par contact de la sélection : personne ne voit les autres destinataires">
                          <Mail className="w-3.5 h-3.5" /> Relance groupée ({filtered.filter((c) => !!(c.email ?? '').trim()).length})
                        </button>
                      )}
                      {groupMode && (
                        <>
                          <button onClick={() => setPicked(new Set(withSite.map((c) => c.id)))} className="text-xs text-brand-ocean hover:underline">tout cocher ({withSite.length})</button>
                          <button onClick={launch} disabled={pickedHere.length === 0} className="ml-auto flex items-center gap-1.5 text-xs rounded-lg px-2.5 py-1.5 bg-brand-ocean hover:bg-brand-encre text-white disabled:opacity-50">
                            <Search className="w-3.5 h-3.5" /> Relever {pickedHere.length} vitrine{pickedHere.length > 1 ? 's' : ''}
                          </button>
                        </>
                      )}
                    </div>
                    {groupMode && <p className="text-[11px] text-slate-500">{countryFilter ? `${COUNTRY_NAMES[countryFilter] ?? countryFilter} : ` : ''}{withSite.length} contact{withSite.length > 1 ? 's' : ''} avec un site dans la liste. Un contact sans site ne peut pas être relevé.</p>}
                    {queuedIds.size > 0 && (
                      <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 flex items-center gap-2 flex-wrap">
                        <span>{queuedIds.size} en attente : {[...queuedIds].map((id) => contacts.find((c) => c.id === id)?.name ?? '…').join(', ')}</span>
                        <button onClick={() => { cancelQueuedDealerScans(); scanTick((n) => n + 1); }} className="ml-auto text-slate-500 hover:text-red-700 underline">annuler l'attente</button>
                      </p>
                    )}
                  </div>
                );
              })()}
              {loadError && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{loadError}</p>}
              {scanningIds.size > 0 && (
                <p className="text-xs text-sky-700 bg-sky-50 border border-sky-200 rounded-lg px-3 py-2 animate-pulse" title="Les relevés tournent sur le serveur : changer de page ou fermer la fenêtre n'interrompt rien">
                  {scanningIds.size} relevé{scanningIds.size > 1 ? 's' : ''} en cours : {[...scanningIds].map((id) => contacts.find((c) => c.id === id)?.name ?? '…').join(', ')}
                </p>
              )}
              </>)}
            </div>
            {panelView === 'echanges' ? (
              <div className="flex-1 overflow-y-auto px-4 pt-3">
                <ExchangesPanel threads={shownThreads} counts={threadCounts} sub={exchangeSub} onSub={setExchangeSub} onOpen={(c) => selectContact(c, { exchanges: true })}
                  onRelance={(c, r) => { setReplyTo(r); setMailFor(c); }} onRelanceAll={() => setRelanceAll(true)} />
              </div>
            ) : (
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {filtered.length === 0 && !loading && <p className="text-sm text-slate-400 text-center py-10">Aucun contact ne correspond.</p>}
              {filtered.map((c) => (
                <ContactRow key={c.id} c={c} groupMode={groupMode} picked={groupMode && picked.has(c.id)} scanning={scanningIds.has(c.id)} queued={queuedIds.has(c.id)} run={lastRuns.get(c.id)} exchange={exchangeOf.get(c.id)} onSelect={onRowSelect} onToggle={togglePick} />
              ))}
            </div>
            )}
          </>
        )}
      </aside>
      {mailOpen && <GroupMailModal contacts={filtered} scope={scopeLabel} onClose={() => { setMailOpen(false); setMailTick((n) => n + 1); }} />}
      {mailFor && <GroupMailModal contacts={[mailFor]} scope={`${mailFor.name} · ${COUNTRY_NAMES[mailFor.country] ?? mailFor.country}`} replyTo={replyTo} onClose={() => { setMailFor(null); setReplyTo(null); setMailTick((n) => n + 1); }} />}
      {/* RELANCE GROUPÉE DES « À RELANCER » (03/12) : modèle Relance, chaque e-mail empilé sous le précédent de sa fiche. */}
      {relanceAll && <GroupMailModal contacts={threads.filter((t) => t.sum.state === 'a_relancer' && t.mine).map((t) => t.c)} scope={`${threadCounts.a_relancer} fiche${threadCounts.a_relancer > 1 ? 's' : ''} à relancer`} theme="relance"
        replyFor={(c) => { const t = threads.find((x) => x.c.id === c.id); return t?.lastOut ? { id: t.lastOut.id } : null; }} onClose={() => { setRelanceAll(false); setMailTick((n) => n + 1); }} />}
    </div>
  );
}

/** « CHERCHE » (04/12, Channing : « le mettre en acheteur BMW, et demain quand on aura des offres BMW, cela enverra à tous
 *  les acheteurs BMW ») : les marques que la fiche achète — déduites de ce qu'elle vend tant que l'équipe n'a rien posé
 *  (« déduit »), corrigées ici d'un clic ; enregistrées aussitôt. La liste « acheteurs BMW » se calcule depuis les Offres. */
function WantedEditor({ c, canEdit }: { c: NetworkContact; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [local, setLocal] = useState<string[] | null | undefined>(undefined); // en attente du temps réel
  useEffect(() => { setLocal(undefined); setEditing(false); }, [c.id, c.wanted_brands]);
  const brands = local === undefined ? wantedBrands(c) : (local ?? wantedBrands({ ...c, wanted_brands: null }));
  const deduced = local === undefined ? wantedIsDeduced(c) : local == null;
  const save = async (next: string[] | null) => {
    setLocal(next);
    const e = await setWantedBrands(c.id, next);
    setErr(e);
  };
  const add = () => { const b = normBrand(draft); if (!b) return; setDraft(''); if (!brands.includes(b)) void save([...brands, b]); };
  return (
    <div className="text-xs">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-slate-500">Cherche :</span>
        {brands.length === 0 && <span className="text-slate-400">rien de connu</span>}
        {brands.map((b) => (
          <span key={b} className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 text-sky-800 px-2 py-0.5">{b}
            {editing && <button onClick={() => void save(brands.filter((x) => x !== b))} className="text-sky-500 hover:text-red-600" title={`Retirer ${b}`}><X className="w-3 h-3" /></button>}
          </span>
        ))}
        {deduced && brands.length > 0 && <span className="text-slate-400" title="Déduit de ce qu'elle vend (son nom, sa vitrine) : un concessionnaire BMW achète du BMW. Modifie pour poser la liste.">(déduit)</span>}
        {canEdit && !editing && <button onClick={() => setEditing(true)} className="text-brand-ocean hover:underline">modifier</button>}
        {canEdit && editing && (
          <>
            <input list="carte-brands" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder="Marque…" className="w-28 px-2 py-0.5 rounded border border-slate-300 text-xs" />
            <datalist id="carte-brands">{CAR_BRANDS.map((b) => <option key={b} value={b} />)}</datalist>
            <button onClick={add} className="text-brand-ocean hover:underline">ajouter</button>
            {!deduced && <button onClick={() => void save(null)} className="text-slate-500 hover:underline" title="Revenir aux marques déduites de ce qu'elle vend">déduire</button>}
            <button onClick={() => setEditing(false)} className="text-slate-500 hover:underline">ok</button>
          </>
        )}
      </div>
      {err && <p className="text-red-600 mt-0.5">{err}</p>}
    </div>
  );
}

/** ONGLET ÉCHANGES (03/12) : une ligne par fiche contactée depuis la Carte, le dernier e-mail en tête, du plus récent au
 *  plus ancien ; sous-filtres Tous / À relancer / Reçus / Contactés ; Relancer ou Répondre sans ouvrir la fiche ; un clic
 *  ouvre la fiche (et son fil complet) sur la carte. */
type ThreadRow = { c: NetworkContact; sum: ExchangeSummary; last: ExchangeLite; lastIn: ExchangeLite | null; lastOut: ExchangeLite | null; at: number; /** Mon dossier : c'est moi qui ai écrit en dernier (ou l'auteur est inconnu). */ mine: boolean; ownerName: string | null };
function ExchangesPanel({ threads, counts, sub, onSub, onOpen, onRelance, onRelanceAll }: {
  threads: ThreadRow[]; counts: { tous: number; a_relancer: number; a_relancer_autres: number; recus: number; contactes: number }; sub: 'tous' | 'a_relancer' | 'recus' | 'contactes';
  onSub: (s: 'tous' | 'a_relancer' | 'recus' | 'contactes') => void; onOpen: (c: NetworkContact) => void; onRelance: (c: NetworkContact, r: ReplyTarget) => void; onRelanceAll: () => void;
}) {
  const fdate = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const chip = (k: typeof sub, label: string, n: number, on: string, off: string) => (
    <button onClick={() => onSub(k)} className={`text-xs rounded-full px-2 py-0.5 border transition-colors ${sub === k ? on : off}`}>{label} <span className="opacity-70">{n}</span></button>
  );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5 items-center">
        {chip('tous', 'Tous', counts.tous, 'bg-slate-800 text-white border-slate-800', 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100')}
        {chip('a_relancer', 'Mes relances', counts.a_relancer, 'bg-red-600 text-white border-red-600', 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100')}
        {chip('recus', 'Reçus', counts.recus, 'bg-emerald-600 text-white border-emerald-600', 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100')}
        {chip('contactes', 'Contactés', counts.contactes, 'bg-amber-500 text-white border-amber-500', 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100')}
        {counts.a_relancer > 0 && <button onClick={onRelanceAll} className="ml-auto flex items-center gap-1 text-xs px-2 py-0.5 rounded-lg border border-red-300 bg-white text-red-700 hover:bg-red-50" title="Un e-mail de relance par fiche, chacun sous son e-mail précédent"><Reply className="w-3 h-3" /> Relancer les {counts.a_relancer}</button>}
      </div>
      <p className="text-[11px] text-slate-500">Les e-mails partis de la Carte, par toute l'équipe, et les réponses reçues (lues toutes les 10 minutes). Une fiche reste « Contacté » 3 jours, puis passe « À relancer » sans réponse. Chacun relance ses dossiers : celui qui a écrit en dernier.{counts.a_relancer_autres ? ` ${counts.a_relancer_autres} dossier${counts.a_relancer_autres > 1 ? 's' : ''} à relancer chez des collègues.` : ''}</p>
      <ul className="-mx-4 divide-y divide-slate-100 border-t border-slate-100">
        {threads.length === 0 && <li className="text-sm text-slate-400 text-center py-8">Rien ici pour l'instant.</li>}
        {threads.map((t) => {
          const incoming = t.last.direction === 'in';
          const who = incoming ? (t.last.from_name || t.last.from_email || '') : (t.last.sender_name || '');
          const canReply = t.mine && !!t.lastIn && (t.lastIn.classification === 'reponse' || !t.lastIn.classification) && t.sum.state !== 'stop';
          const canRelance = t.mine && !!t.lastOut && (t.sum.state === 'a_relancer' || t.sum.state === 'contacte');
          return (
            <li key={t.c.id} className="px-4 py-2.5 hover:bg-slate-50">
              <button onClick={() => onOpen(t.c)} className="w-full text-left">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0 border border-white shadow" style={{ background: levelColor(t.c) }} />
                  <span className="font-medium text-slate-900 truncate">{t.c.name}</span>
                  <span title={`${EXCHANGE_HELP[t.sum.state]}${!t.mine && t.ownerName ? ` Dossier de ${t.ownerName}.` : ''}`} className={`ml-auto text-[10px] font-semibold rounded-full px-1.5 py-0.5 shrink-0 ${t.mine ? 'text-white' : 'text-slate-600 bg-slate-100 border border-slate-200'}`} style={t.mine ? { background: EXCHANGE_COLOR[t.sum.state] } : undefined}>{exchangeChip(t.sum)}{!t.mine && t.ownerName ? ` · ${t.ownerName}` : ''}</span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                  {incoming ? <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                  <span className="shrink-0">{fdate(incoming ? (t.last.received_at ?? t.last.created_at) : (t.last.sent_at ?? t.last.created_at))}</span>
                  <span className="truncate text-slate-700" title={t.last.subject}>{t.last.subject || '(sans objet)'}</span>
                  {who && <span className="ml-auto shrink-0 truncate max-w-[110px]">{who}</span>}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">{FLAG[t.c.country] ?? ''} {t.c.city ?? ''} · {t.sum.outs} envoyé{t.sum.outs > 1 ? 's' : ''}{t.sum.ins ? ` · ${t.sum.ins} reçu${t.sum.ins > 1 ? 's' : ''}` : ''}</div>
              </button>
              {(canReply || canRelance) && (
                <div className="flex gap-1.5 mt-1.5">
                  {canReply && <button onClick={() => onRelance(t.c, { id: t.lastIn!.id, subject: t.lastIn!.subject, mode: 'reponse', to: t.lastIn!.from_email, text: t.lastIn!.body })} className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-lg border border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50"><Reply className="w-3 h-3" /> Répondre</button>}
                  {canRelance && !canReply && <button onClick={() => onRelance(t.c, { id: t.lastOut!.id, subject: t.lastOut!.subject })} className={`flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-lg border ${t.sum.state === 'a_relancer' ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}><Reply className="w-3 h-3" /> Relancer</button>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** LIGNE DE LA LISTE (27/11, « la carte rame un peu ») : mémoïsée — un geste sur la carte, un survol de pays ou un
 *  relevé qui avance ne re-rend plus les 500 lignes ; seules celles dont une donnée change se redessinent. */
const ContactRow = memo(function ContactRow({ c, groupMode, picked, scanning, queued, run, exchange, onSelect, onToggle }: {
  c: NetworkContact; groupMode: boolean; picked: boolean; scanning: boolean; queued: boolean; run: LatestStockRun | undefined; exchange?: ExchangeSummary;
  onSelect: (c: NetworkContact) => void; onToggle: (id: string) => void;
}) {
  return (
            <button onClick={() => (groupMode ? (c.website ? onToggle(c.id) : undefined) : onSelect(c))} className={`w-full text-left px-4 py-3 transition-colors ${groupMode && !c.website ? 'opacity-50 cursor-not-allowed' : 'hover:bg-slate-50'} ${groupMode && picked ? 'bg-sky-50' : ''}`}>
              <div className="flex items-center gap-2">
                {groupMode && <input type="checkbox" readOnly checked={picked} disabled={!c.website} aria-label={`Relever ${c.name}`} className="shrink-0" />}
                <span className="w-2.5 h-2.5 rounded-full shrink-0 border border-white shadow" style={{ background: levelColor(c) }} />
                <span className="font-medium text-slate-900 truncate">{c.name}</span>
                {isAiContact(c) && <span title="Ajouté par une agente IA" className="text-[10px] font-medium rounded-full px-1.5 py-0.5 bg-violet-50 text-violet-700 border border-violet-200 shrink-0">{AI_SOURCE_LABEL[c.source as 'ada' | 'dana']}</span>}
                {levelOf(c) && <span title={RELATION_HELP[levelOf(c)!]} className="ml-auto text-[10px] font-semibold uppercase tracking-wide rounded-full px-1.5 py-0.5 text-white shrink-0" style={{ background: RELATION_COLOR[levelOf(c)!] ?? '#64748b' }}>{RELATION_LABEL[levelOf(c)!]}</span>}
              </div>
              <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                <span>{FLAG[c.country] ?? ''} {c.city ?? <em className="text-amber-600 not-italic">à placer</em>}</span>
                <span>·</span><span>{KIND_LABEL[c.kind]}</span>
                <StockFigure c={c} run={run} scanning={scanning} />
                {queued && <><span>·</span><span className="text-slate-500" title="Dans la file du relevé groupé : part dès qu'une place se libère (deux à la fois)">en attente</span></>}
                {/* ÉTAT DE L'ÉCHANGE (03/12) : Contacté · J-n (orange), À relancer (rouge), A répondu (vert). */}
                {exchange && exchange.state !== 'aucun' && <><span>·</span><span title={EXCHANGE_HELP[exchange.state]} className="font-medium" style={{ color: EXCHANGE_COLOR[exchange.state] }}>{exchangeChip(exchange)}</span></>}
                {/* StockFigure rend « · n relevés le jj/mm » ou « · n déclarés », rien sans donnée. */}
              </div>
              {c.models.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {c.models.slice(0, 5).map((m) => <span key={m.id} className="text-[10px] bg-slate-100 text-slate-600 rounded px-1.5 py-0.5">{titleCase(m.brand)}{m.model ? ` ${titleCase(m.model)}` : ''}{m.qty != null ? ` · ${m.qty}` : ''}</span>)}
                  {c.models.length > 5 && <span className="text-[10px] text-slate-400">+{c.models.length - 5}</span>}
                </div>
              )}
            </button>
  );
});
// ── Couche des pays : FIGÉE (React.memo) — ne se re-rend qu'au changement du
// pays filtré ; survol en CSS, épaisseur de trait en pixels écran quel que
// soit le zoom (vector-effect), plus d'ombre portée GPU sur 250 Ko de tracés.
const LandLayer = memo(function LandLayer({ paths, activeIso, onHover }: {
  paths: Array<{ id: string; name: string; d: string; network: boolean }>;
  activeIso: string | null;
  onHover: (name: string | null) => void;
}) {
  return (
    <g
      onMouseOver={(e) => onHover((e.target as SVGElement).getAttribute('data-name'))}
      onMouseLeave={() => onHover(null)}
    >
      <style>{`.ada-land{transition:fill 120ms;stroke:#fff;stroke-width:0.8px;stroke-linejoin:round;vector-effect:non-scaling-stroke}.ada-land.net{fill:#dde9f6}.ada-land.net:hover{fill:#cfe0f3}.ada-land.oth{fill:#eceff3}.ada-land.oth:hover{fill:#e3e8ee}.ada-land.active{fill:#bcd3ec!important}`}</style>
      {paths.map((c) => {
        const iso = isoOf(c.name);
        return (
          <path key={c.id || c.name} d={c.d} data-name={c.name} data-iso={iso ?? ''}
            className={`ada-land ${c.network ? 'net' : 'oth'}${activeIso && iso === activeIso ? ' active' : ''}`} />
        );
      })}
    </g>
  );
});

// ── Détail ──────────────────────────────────────────────────────────────────
/**
 * CHIFFRE DE STOCK (01/10) : une MESURE (dernier relevé réussi, datée) ou une
 * DÉCLARATION (stock_total saisi à la main) — jamais le même mot pour les
 * deux. Rien sans donnée.
 */
function StockFigure({ c, run, chip, scanning }: { c: { stock_total: number | null; showcase_unreadable?: string | null }; run?: LatestStockRun; chip?: boolean; scanning?: boolean }) {
  // INDICATEUR DE RELEVÉ ACTIF (01/10) : visible depuis la liste et la fiche,
  // VITRINE NON LISIBLE (09/11 soir) : le signal prime sur tout le reste, la raison au survol.
  if (c.showcase_unreadable) {
    const title = `Vitrine non lisible par Ada : ${c.showcase_unreadable}`;
    return chip
      ? <span title={title} className="text-[11px] bg-orange-50 text-orange-800 border border-orange-300 rounded-full px-2 py-0.5">⚠ vitrine non lisible</span>
      : <><span>·</span><span title={title} className="text-orange-700 font-medium">⚠ vitrine non lisible</span></>;
  }
  // fenêtre fermée ou page rechargée, tant que le worker n'a pas fini.
  if (scanning) {
    const text = 'relevé en cours…';
    const title = 'ADA lit la vitrine sur le serveur ; le résultat apparaît ici à la fin, même si tu changes de page';
    return chip
      ? <span title={title} className="text-[11px] bg-sky-50 text-sky-700 border border-sky-200 rounded-full px-2 py-0.5 animate-pulse">{text}</span>
      : <><span>·</span><span title={title} className="text-sky-700 animate-pulse">{text}</span></>;
  }
  // ÉCHEC VISIBLE SUR LA LIGNE (13/10) : le dernier relevé raté, s'il est plus récent que la dernière réussite,
  // avec sa raison au survol — avant, l'échec ne se voyait que dans la fenêtre du contact.
  const failedChip = run?.failed ? (() => {
    const when = new Date(run.failed.at).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
    const title = `Relevé en échec le ${when} : ${run.failed.error ?? 'sans détail'}`;
    return chip
      ? <span title={title} className="text-[11px] bg-red-50 text-red-700 border border-red-200 rounded-full px-2 py-0.5">échec le {when}</span>
      : <><span>·</span><span title={title} className="text-red-700">échec le {when}</span></>;
  })() : null;
  if (run && run.total != null) {
    const when = new Date(run.at).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
    const text = `${run.total.toLocaleString('fr-FR')} relevés le ${when}`;
    const title = `Stock lu par ADA sur la vitrine le ${when} (${run.provider ?? 'site'})`;
    return chip
      ? <>{failedChip}<span title={title} className="text-[11px] bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full px-2 py-0.5">{text}</span></>
      : <><span>·</span><span title={title} className="text-emerald-700">{text}</span>{failedChip}</>;
  }
  if (failedChip) return failedChip;
  if (c.stock_total != null) {
    const text = `${c.stock_total.toLocaleString('fr-FR')} déclarés`;
    const title = 'Chiffre saisi à la main sur la fiche, pas relevé sur la vitrine — « Stock relevé » pour mesurer';
    return chip
      ? <span title={title} className="text-[11px] bg-slate-100 text-slate-500 rounded-full px-2 py-0.5">{text}</span>
      : <><span>·</span><span title={title} className="text-slate-400">{text}</span></>;
  }
  return null;
}

/** LE FIL DE LA FICHE (03/12, Channing : « retrouver les fils de discussion… dès qu'on a une réponse, la retrouver dans
 *  la carte ») : les e-mails partis de la Carte (par toute l'équipe, et ceux écrits à la main depuis Gmail dans ces
 *  fils), les réponses lues par le worker, dans l'ordre ; l'état en tête, et « Relancer » sous le dernier e-mail sans
 *  réponse. Relu toutes les 10 s tant qu'un envoi est en file, à la fermeture de la fenêtre d'envoi, et au temps réel
 *  de la fiche. (Remplace la liste « E-mails envoyés depuis la Carte » du 27/11.) */
function Exchanges({ contactId, refresh, summary, onRelance, canMail, autoOpen }: { contactId: string; refresh: number; summary?: ExchangeSummary; onRelance: (r: ReplyTarget) => void; canMail: boolean; autoOpen?: boolean }) {
  const { userId } = useAuth();
  const [rows, setRows] = useState<ContactExchange[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  // Depuis l'onglet Échanges : le dernier e-mail s'ouvre tout seul (04/12).
  const autoOpened = useRef<string | null>(null);
  useEffect(() => { if (autoOpen && rows[0] && autoOpened.current !== contactId) { autoOpened.current = contactId; setOpen(rows[0].id); } }, [autoOpen, rows, contactId]);
  const rowsRef = useRef(rows); rowsRef.current = rows;
  useEffect(() => {
    let alive = true;
    const load = () => { void listContactExchanges(contactId).then((r) => { if (alive) setRows(r); }); };
    load();
    const t = setInterval(() => { if (rowsRef.current.some((r) => r.status === 'queued' || r.status === 'sending')) load(); }, 10_000);
    const off = subscribeNetwork((e) => { if (!e || e.new.id === contactId || e.old.id === contactId || e.new.contact_id === contactId) load(); });
    return () => { alive = false; clearInterval(t); off(); };
  }, [contactId, refresh]);
  if (rows.length === 0) return autoOpen ? <p className="text-xs text-slate-400">Aucun e-mail échangé avec cette fiche.</p> : null;
  const chrono = [...rows].reverse();
  const lastOut = rows.find((r) => r.direction !== 'in' && r.status === 'sent') ?? null;
  const state = summary?.state ?? 'aucun';
  // Le titulaire du dossier (04/12) : celui qui a écrit en dernier. Les autres voient le fil, sans relancer ni répondre.
  const mine = !lastOut?.sent_by || lastOut.sent_by === userId;
  const canRelance = canMail && mine && !!lastOut && state !== 'stop' && state !== 'rebond';
  const fdate = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return (
    <div className={`${autoOpen ? 'border-b pb-3' : 'border-t pt-2'} border-slate-100 space-y-1.5`}>
      <div className="flex items-center gap-2 flex-wrap">
        <p className="text-[11px] font-medium text-slate-500">Échanges par e-mail{rows.length > 1 ? ` · ${rows.length}` : ''}</p>
        {state !== 'aucun' && <span className="text-[11px]" style={{ color: EXCHANGE_COLOR[state] }} title={EXCHANGE_HELP[state]}>{EXCHANGE_LABEL[state]}{(state === 'contacte' || state === 'a_relancer') && summary ? ` · J-${summary.days}` : ''}</span>}
        {!mine && lastOut?.sender_name && <span className="ml-auto text-[11px] text-slate-400" title="Celui qui a écrit en dernier relance et répond ; les autres lisent.">dossier de {lastOut.sender_name}</span>}
        {canRelance && (
          <button onClick={() => onRelance({ id: lastOut!.id, subject: lastOut!.subject })} className={`ml-auto flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-lg border ${state === 'a_relancer' ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`} title={state === 'a_relancer' ? EXCHANGE_HELP.a_relancer : 'Un nouvel e-mail dans le même fil, sous le précédent'}>
            <Reply className="w-3 h-3" /> Relancer
          </button>
        )}
      </div>
      <ul className="space-y-1 text-xs">
        {chrono.map((r) => {
          const incoming = r.direction === 'in';
          const who = incoming ? (r.from_name || r.from_email || '') : (r.sender_name || '');
          const note = incoming
            ? ({ absence: 'réponse automatique', rebond: 'e-mail revenu (adresse en erreur)', stop: 'ne souhaite plus être contacté', antispam: 'anti-spam à valider' } as Record<string, string>)[r.classification ?? ''] ?? null
            : r.status === 'failed' ? `échec : ${r.error ?? ''}` : r.status === 'sent' ? null : 'en file';
          const expanded = open === r.id;
          return (
            <li key={r.id} className={`rounded-lg border px-2 py-1.5 ${incoming ? (r.classification === 'reponse' || !r.classification ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200 bg-slate-50') : 'border-slate-200 bg-white'}`}>
              {/* ENVOI EN ÉCHEC (04/12, « le mail n'est pas parti ») : « Renvoyer » remet la ligne en file, le worker la reprend dans les 20 s. */}
              {!incoming && r.status === 'failed' && canMail && (
                <button onClick={() => void retryDossierEmail(r.id).then((err) => { if (err) alert(err); else setRows((cur) => cur.map((x) => (x.id === r.id ? { ...x, status: 'queued', error: null } : x))); })} className="float-right ml-2 flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-lg border border-red-300 bg-white text-red-700 hover:bg-red-50" title={`Échec : ${r.error ?? ''} — renvoyer le même e-mail`}><Reply className="w-3 h-3" /> Renvoyer</button>
              )}
              {incoming && (r.classification === 'reponse' || !r.classification) && canMail && mine && (
                <button onClick={() => onRelance({ id: r.id, subject: r.subject, mode: 'reponse', to: r.from_email, text: r.body })} className="float-right ml-2 flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-lg border border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50" title="Répondre dans le même fil"><Reply className="w-3 h-3" /> Répondre</button>
              )}
              <button onClick={() => setOpen(expanded ? null : r.id)} className="w-full text-left">
                <div className="flex items-center gap-1.5">
                  {incoming ? <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : r.status === 'failed' ? <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" /> : r.status === 'sent' ? <ArrowUpRight className="w-3.5 h-3.5 text-slate-500 shrink-0" /> : <Loader2 className="w-3.5 h-3.5 text-slate-400 animate-spin shrink-0" />}
                  <span className="text-slate-500 shrink-0">{fdate(incoming ? (r.received_at ?? r.created_at) : (r.sent_at ?? r.created_at))}</span>
                  <span className="text-slate-800 truncate" title={`${r.subject}${incoming ? ` ← ${r.from_email ?? ''}` : ` → ${r.to_email}`}`}>{r.subject || '(sans objet)'}</span>
                  <span className="ml-auto text-slate-400 shrink-0 truncate max-w-[130px]">{note ?? who}</span>
                </div>
              </button>
              {expanded && <pre className="whitespace-pre-wrap font-sans text-slate-700 mt-1.5 pt-1.5 border-t border-slate-200/70 max-h-64 overflow-auto">{r.body}</pre>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ContactDetail({ c, canEdit, busy, onClose, onEdit, onMove, onDelete, onFilterBrand, onShowcase, run, scanning, onPromote, onMail, onRelance, exchange, mailTick, focusExchanges }: {
  run?: LatestStockRun; scanning?: boolean; onPromote: (p: NetworkContactPerson) => void; onMail: () => void; onRelance: (r: ReplyTarget) => void; exchange?: ExchangeSummary; mailTick: number;
  /** Ouverte depuis l'onglet Échanges : le fil en tête de la fiche, dernier e-mail déplié. */
  focusExchanges?: boolean;
  c: NetworkContact; canEdit: boolean; busy: boolean; onClose: () => void; onEdit: () => void; onMove: () => void; onDelete: () => void; onFilterBrand: (b: string) => void; onShowcase: () => void;
}) {
  const rows: Array<[string, string]> = [
    ['Véhicules', c.vehicle_types], ['Volume mensuel', c.monthly_volume], ['Opportunité', c.opportunity],
    ['Marge potentielle', c.margin], ['Fiabilité', c.reliability],
    ['Relevé auto', c.website ? ({ daily: 'quotidien (1 h)', weekly: 'hebdomadaire', off: 'arrêté' } as Record<string, string>)[c.stock_frequency ?? 'daily'] : ''],
    ['Vitrine', c.showcase_unreadable ? `⚠ non lisible par Ada — ${c.showcase_unreadable}` : ''],
  ].filter((r): r is [string, string] => Boolean(r[1]));
  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-slate-100">
        <div className="flex items-start gap-2">
          <span className="w-3 h-3 mt-1.5 rounded-full shrink-0 border border-white shadow" style={{ background: levelColor(c) }} />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-slate-900 leading-tight">{c.name}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{KIND_LABEL[c.kind]} · {FLAG[c.country] ?? ''} {c.city ?? <span className="text-amber-600">à placer sur la carte</span>}{c.country ? `, ${COUNTRY_NAMES[c.country] ?? c.country}` : ''}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-3">
          {levelOf(c) && <span title={RELATION_HELP[levelOf(c)!]} className="text-[11px] font-semibold uppercase tracking-wide rounded-full px-2 py-0.5 text-white" style={{ background: RELATION_COLOR[levelOf(c)!] ?? '#64748b' }}>{RELATION_LABEL[levelOf(c)!]}</span>}
          {/* FIL DE L'AGENTE (23/11, Channing : « un raccourci vers le fil de conversation dans la campagne de Dana ») :
              le fil le plus récent rattaché à la fiche s'ouvre dans la Messagerie de l'agente. */}
          {exchange && exchange.state !== 'aucun' && <span title={EXCHANGE_HELP[exchange.state]} className="text-[11px] font-semibold rounded-full px-2 py-0.5 text-white" style={{ background: EXCHANGE_COLOR[exchange.state] }}>{exchangeChip(exchange)}</span>}
          <ThreadLink contactId={c.id} />
          {isAiContact(c) && <span className="text-[11px] font-medium rounded-full px-2 py-0.5 bg-violet-50 text-violet-700 border border-violet-200">Ajouté par {c.source === 'ada' ? 'Ada' : 'Dana'} (IA){c.ai_added_at ? ` le ${new Date(c.ai_added_at).toLocaleDateString('fr-FR')}` : ''}</span>}
          {c.market_share != null && <span className="text-[11px] bg-slate-100 text-slate-600 rounded-full px-2 py-0.5">{c.market_share.toLocaleString('fr-FR')} % du panel</span>}
          <StockFigure c={c} run={run} chip scanning={scanning} />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-sm">
        {focusExchanges && <Exchanges contactId={c.id} refresh={mailTick} summary={exchange} onRelance={onRelance} canMail={canEdit && recipientOptions(c).length > 0} autoOpen />}
        <div className="space-y-1.5">
          {c.contact_name && <p className="text-slate-800 font-medium">{c.contact_name}</p>}
          {c.phone && <a href={`tel:${c.phone.replace(/\s/g, '')}`} className="flex items-center gap-2 text-brand-ocean hover:underline"><Phone className="w-4 h-4" /> {c.phone}</a>}
          {c.email && <a href={`mailto:${c.email}`} className="flex items-center gap-2 text-brand-ocean hover:underline break-all"><Mail className="w-4 h-4 shrink-0" /> {c.email}</a>}
          {/* AUTRES INTERLOCUTEURS (08/10, signalement Achille) */}
          {Array.isArray(c.people) && c.people.length > 0 && (
            <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2">
              {c.people.map((p, i) => (
                <div key={i} className="text-sm">
                  <p className="text-slate-800 font-medium">{p.name || '—'}{p.role ? <span className="ml-1.5 text-xs font-normal text-slate-500">{p.role}</span> : null}</p>
                  {p.phone && <a href={`tel:${p.phone.replace(/\s/g, '')}`} className="flex items-center gap-2 text-brand-ocean hover:underline"><Phone className="w-4 h-4" /> {p.phone}</a>}
                  {p.email && <a href={`mailto:${p.email}`} className="flex items-center gap-2 text-brand-ocean hover:underline break-all"><Mail className="w-4 h-4 shrink-0" /> {p.email}</a>}
                  {/* 27/11 : la note de l'équipe sur cette personne (lue aussi par les agentes), et « en faire l'interlocuteur principal ». */}
                  {p.note && <p className="text-xs text-slate-600 italic">« {p.note} »{p.added_by ? <span className="not-italic text-slate-400"> — {p.added_by}</span> : null}</p>}
                  {canEdit && (p.email || p.phone) && (
                    <button onClick={() => onPromote(p)} disabled={busy} className="text-[11px] text-brand-ocean hover:underline disabled:opacity-50" title="Les relances groupées et les agentes écriront à cette personne">→ En faire l'interlocuteur principal</button>
                  )}
                </div>
              ))}
            </div>
          )}
          <WantedEditor c={c} canEdit={canEdit} />
          <div className="flex items-center gap-3 flex-wrap">
            {c.website && <a href={c.website} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-brand-ocean hover:underline"><ExternalLink className="w-4 h-4 shrink-0" /> Vitrine du stock</a>}
            {c.website2 && <a href={c.website2} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-brand-ocean hover:underline" title="Seconde vitrine, lue avec la première"><ExternalLink className="w-4 h-4 shrink-0" /> Vitrine 2</a>}
            {/* STOCK RELEVÉ PAR ADA (30/09) : la liste de leurs voitures et ce
                qui a bougé depuis le dernier relevé (vélocité, propositions). */}
            {/* VITRINE (03/11, Channing) : une seule fenêtre — stock relevé, comparer, analyse, relevés, marché en direct. */}
            <button onClick={onShowcase} className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border border-brand-ocean bg-white hover:bg-blue-50 text-brand-ocean" title="Stock relevé, comparaison avec nos ventes et nos offres, analyse, relevés, marché en direct"><Car className="w-3.5 h-3.5" /> Vitrine</button>
            {/* E-MAIL DEPUIS LA FICHE (27/11) : mail type, langue, thème, Dana, PDF — au décisionnaire de la fiche. */}
            <button onClick={onMail} disabled={recipientOptions(c).length === 0} className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border border-brand-ocean bg-white hover:bg-blue-50 text-brand-ocean disabled:opacity-50 disabled:cursor-not-allowed" title={recipientOptions(c).length ? `Écrire à ${recipientOptions(c)[0].label}` : 'Aucune adresse e-mail sur cette fiche : ajoute-la (Modifier) ou une personne avec son adresse'}><Mail className="w-3.5 h-3.5" /> E-mail</button>
          </div>
        </div>
        {rows.length > 0 && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            {rows.map(([k, v]) => <><dt key={`${k}-k`} className="text-slate-400">{k}</dt><dd key={`${k}-v`} className="text-slate-700">{v}</dd></>)}
          </dl>
        )}
        {c.comment && <p className="text-slate-700 bg-slate-50 rounded-lg px-3 py-2 text-xs leading-relaxed">{c.comment}</p>}
        {c.notes === undefined ? <p className="text-slate-400 text-xs">Notes…</p> : c.notes && <p className="text-slate-600 text-xs leading-relaxed whitespace-pre-wrap">{c.notes}</p>}
        {c.models.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5 flex items-center gap-1"><Car className="w-3.5 h-3.5" /> Marques et modèles</h3>
            <div className="space-y-0.5">
              {c.models.map((m) => (
                <button key={m.id} onClick={() => onFilterBrand(m.model ? `${m.brand} ${m.model}` : m.brand)} title="Qui d'autre suit cette marque ?" className="w-full flex items-center gap-2 text-xs rounded px-2 py-1 hover:bg-slate-50 text-left">
                  <span className="font-medium text-slate-800">{titleCase(m.brand)}{m.model ? ` ${titleCase(m.model)}` : ''}</span>
                  {m.note && <span className="text-slate-400 truncate">{m.note}</span>}
                  {m.qty != null && (
                    <span className="ml-auto flex items-center gap-1.5">
                      <span className="h-1.5 rounded-full bg-brand-ocean/70" style={{ width: `${Math.max(6, Math.min(60, m.qty * 3))}px` }} />
                      <span className="text-slate-600 tabular-nums w-6 text-right">{m.qty}</span>
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
        {!focusExchanges && <Exchanges contactId={c.id} refresh={mailTick} summary={exchange} onRelance={onRelance} canMail={canEdit && recipientOptions(c).length > 0} />}
        <p className="text-[10px] text-slate-400">Mis à jour le {new Date(c.updated_at).toLocaleDateString('fr-FR')}</p>
      </div>
      {canEdit && (
        <div className="p-3 border-t border-slate-100 flex gap-2">
          <button onClick={onEdit} disabled={busy} className="flex-1 flex items-center justify-center gap-1.5 bg-brand-ocean hover:bg-brand-encre text-white rounded-lg px-3 py-2 text-sm font-medium"><Pencil className="w-4 h-4" /> Modifier</button>
          <button onClick={onMove} disabled={busy} title="Déplacer l'épingle" className="flex items-center gap-1.5 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg px-3 py-2 text-sm"><Move className="w-4 h-4" /> Placer</button>
          <button onClick={onDelete} disabled={busy} title="Supprimer" className="flex items-center border border-slate-300 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg px-3 py-2 text-sm"><Trash2 className="w-4 h-4" /></button>
        </div>
      )}
    </div>
  );
}

// ── Formulaire ──────────────────────────────────────────────────────────────
function ContactForm({ value: v, models, onChange, onModels, onPlace, onCancel, onSubmit, busy }: {
  value: ContactInput; models: Array<{ brand: string; model: string; qty: number | null; note: string }>;
  onChange: (v: ContactInput) => void; onModels: (m: Array<{ brand: string; model: string; qty: number | null; note: string }>) => void;
  onPlace: () => void; onCancel: () => void; onSubmit: () => void; busy: boolean;
}) {
  const set = (patch: Partial<ContactInput>) => onChange({ ...v, ...patch });
  const [cityQ, setCityQ] = useState(v.city ?? '');
  const [cityOpen, setCityOpen] = useState(false);
  const suggestions = cityOpen ? findCities(cityQ, v.country) : [];
  const inp = 'w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-ocean/40';
  const label = 'block text-[11px] font-medium text-slate-500 mb-1';
  const { displayName: myName, email: myEmail } = useAuth();
  const addedBy = myName || myEmail || 'équipe';
  const countryOptions = [...NETWORK_COUNTRIES, ...Object.keys(COUNTRY_NAMES).filter((k) => !NETWORK_COUNTRIES.includes(k))];
  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-slate-100 flex items-center gap-2">
        <h2 className="text-lg font-bold text-slate-900">{v.id ? 'Modifier le contact' : 'Nouveau contact'}</h2>
        <button onClick={onCancel} className="ml-auto text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }} className="flex-1 overflow-y-auto p-4 space-y-3">
        <div>
          <label className={label}>Société *</label>
          <input value={v.name} onChange={(e) => set({ name: e.target.value })} required className={inp} placeholder="Van Mossel" />
        </div>
        <div>
          <div>
            <label className={label}>Type</label>
            <select value={v.kind} onChange={(e) => set({ kind: e.target.value as ContactKind })} className={inp}>
              {(Object.keys(KIND_LABEL) as ContactKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-[110px_1fr] gap-2">
          <div>
            <label className={label}>Pays</label>
            <select value={v.country} onChange={(e) => set({ country: e.target.value })} className={inp}>
              {countryOptions.map((k) => <option key={k} value={k}>{FLAG[k] ?? ''} {COUNTRY_NAMES[k] ?? k}</option>)}
            </select>
          </div>
          <div className="relative">
            <label className={label}>Ville</label>
            <input
              value={cityQ}
              onChange={(e) => { setCityQ(e.target.value); setCityOpen(true); set({ city: e.target.value, lat: null, lng: null }); }}
              onFocus={() => setCityOpen(true)}
              onBlur={() => setTimeout(() => setCityOpen(false), 150)}
              className={inp} placeholder="Amsterdam" autoComplete="off"
            />
            {suggestions.length > 0 && (
              <ul className="absolute z-10 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                {suggestions.map((c) => (
                  <li key={`${c.country}-${c.name}`}>
                    <button type="button" onMouseDown={() => { setCityQ(c.name); setCityOpen(false); set({ city: c.name, country: c.country, lat: c.lat, lng: c.lng }); }} className="w-full text-left px-3 py-1.5 text-sm hover:bg-slate-50">
                      {FLAG[c.country] ?? ''} {c.name} <span className="text-xs text-slate-400">{COUNTRY_NAMES[c.country] ?? c.country}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          {v.lat != null && v.lng != null
            ? <span className="flex items-center gap-1 text-emerald-700"><Check className="w-3.5 h-3.5" /> Épingle posée ({v.lat.toFixed(3)}, {v.lng.toFixed(3)})</span>
            : <span className="text-amber-700">Sans épingle : {v.city ? 'ville inconnue du dictionnaire, ' : ''}elle ira au centre du pays.</span>}
          <button type="button" onClick={onPlace} className="ml-auto flex items-center gap-1 text-brand-ocean hover:underline"><Crosshair className="w-3.5 h-3.5" /> Poser sur la carte</button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className={label}>Contact</label><input value={v.contact_name ?? ''} onChange={(e) => set({ contact_name: e.target.value })} className={inp} placeholder="Prénom Nom" /></div>
          <div><label className={label}>Téléphone / WhatsApp</label><input value={v.phone ?? ''} onChange={(e) => set({ phone: e.target.value })} className={inp} placeholder="+31 …" /></div>
        </div>
        <div><label className={label}>Email</label><input type="email" value={v.email ?? ''} onChange={(e) => set({ email: e.target.value })} className={inp} /></div>
        {/* AUTRES INTERLOCUTEURS (08/10, signalement Achille : « pour une même
            concession pouvoir ajouter plusieurs contacts ») : autant de lignes
            que de personnes, en plus du contact principal ci-dessus. */}
        <div>
          <div className="flex items-center justify-between">
            <label className={label}>Autres interlocuteurs</label>
            <button type="button" onClick={() => set({ people: [...(v.people ?? []), { name: '', role: '', phone: '', email: '', note: '', added_by: addedBy, added_at: new Date().toISOString() }] })} className="text-xs text-brand-ocean hover:underline">+ Ajouter une personne</button>
          </div>
          {(v.people ?? []).length === 0 && <p className="text-xs text-slate-400">Aucune autre personne. Le contact ci-dessus reste l'interlocuteur principal.</p>}
          <div className="space-y-1.5">
            {(v.people ?? []).map((p, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_1fr_1fr_auto] gap-1.5 items-center">
                <input value={p.name} onChange={(e) => set({ people: (v.people ?? []).map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} className={inp} placeholder="Prénom Nom" />
                <input value={p.role} onChange={(e) => set({ people: (v.people ?? []).map((x, j) => (j === i ? { ...x, role: e.target.value } : x)) })} className={inp} placeholder="Fonction (vendeur, chef des ventes…)" />
                <input value={p.phone} onChange={(e) => set({ people: (v.people ?? []).map((x, j) => (j === i ? { ...x, phone: e.target.value } : x)) })} className={inp} placeholder="+31 …" />
                <input type="email" value={p.email} onChange={(e) => set({ people: (v.people ?? []).map((x, j) => (j === i ? { ...x, email: e.target.value } : x)) })} className={inp} placeholder="email" />
                <button type="button" onClick={() => set({ people: (v.people ?? []).filter((_, j) => j !== i) })} className="text-xs text-slate-400 hover:text-red-600 px-1" title="Retirer">✕</button>
                {/* 27/11 : une note sur la personne, pour l'équipe ET les agentes (« décisionnaire achats VO, confirmé au téléphone ») — elle entre dans la mémoire d'équipe. */}
                <input value={p.note ?? ''} onChange={(e) => set({ people: (v.people ?? []).map((x, j) => (j === i ? { ...x, note: e.target.value, added_by: x.added_by ?? addedBy, added_at: x.added_at ?? new Date().toISOString() } : x)) })} className={`${inp} col-span-4`} placeholder="Note pour l'équipe et les agentes : pourquoi cette personne (décisionnaire achats VO, vu au téléphone…)" />
              </div>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <div><label className={label}>Vitrine (URL du stock)</label><input value={v.website ?? ''} onChange={(e) => set({ website: e.target.value })} className={inp} placeholder="https://…" />
            {/* SECONDE VITRINE (12/11, Channing : « ici c'est pour des utilitaires ») : lue avec la première, véhicules cumulés. */}
            <input value={v.website2 ?? ''} onChange={(e) => set({ website2: e.target.value })} className={`${inp} mt-1`} placeholder="Seconde vitrine (ex. utilitaires), optionnelle" title="Une seconde adresse de stock, lue avec la première à chaque relevé : les véhicules des deux vitrines sont cumulés" /></div>
          {/* RELEVÉ AUTOMATIQUE (03/11, Channing) : quotidien par défaut, hebdomadaire ou arrêté — lu par le worker à 1 h. */}
          <div><label className={label}>Relevé auto</label>
            <select value={v.stock_frequency ?? 'daily'} onChange={(e) => set({ stock_frequency: e.target.value as 'daily' | 'weekly' | 'off' })} className={inp} title="Relevé automatique de la vitrine par Ada, chaque nuit à 1 h">
              <option value="daily">quotidien</option><option value="weekly">hebdomadaire</option><option value="off">arrêté</option>
            </select>
          </div>
        </div>
        <div>
          <label className={label}>Relation</label>
          <div className="flex flex-wrap gap-1.5">
            {RELATION_SUGGESTIONS.map((r) => (
              <button type="button" key={r} title={RELATION_HELP[r]} onClick={() => set({ relation: relationLevelOf(v.relation) === r ? '' : r })} className={`text-xs rounded-full px-2.5 py-1 border transition-colors ${relationLevelOf(v.relation) === r ? 'text-white border-transparent' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'}`} style={relationLevelOf(v.relation) === r ? { background: RELATION_COLOR[r] } : undefined}>{RELATION_LABEL[r]}</button>
            ))}
          </div>
          {/* Ce que l'on coche (23/11) : la définition du niveau choisi ; chaque nuit, Ada relève le niveau quand les faits le
              justifient (deal dans les Ventes, réponse à Dana, acheteur VO connu) et n'abaisse jamais un niveau posé à la main. */}
          <p className="text-[11px] text-slate-500 mt-1">{relationLevelOf(v.relation) ? RELATION_HELP[relationLevelOf(v.relation)!] : 'Aucun niveau posé : Ada le calcule chaque nuit (deal dans les Ventes, réponse à Dana, acheteur VO connu).'}</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className={label}>Type de véhicules</label><input value={v.vehicle_types} onChange={(e) => set({ vehicle_types: e.target.value })} className={inp} placeholder="Hybrids / EV / LCV" /></div>
          <div><label className={label}>Volume mensuel estimé</label><input value={v.monthly_volume} onChange={(e) => set({ monthly_volume: e.target.value })} className={inp} /></div>
          <div><label className={label}>Type d'opportunité</label><input value={v.opportunity} onChange={(e) => set({ opportunity: e.target.value })} className={inp} placeholder="Units / batch" /></div>
          <div><label className={label}>Marge potentielle</label><input value={v.margin} onChange={(e) => set({ margin: e.target.value })} className={inp} /></div>
          <div><label className={label}>Fiabilité</label><input value={v.reliability} onChange={(e) => set({ reliability: e.target.value })} className={inp} /></div>
          <div><label className={label}>Stock total</label><input type="number" value={v.stock_total ?? ''} onChange={(e) => set({ stock_total: e.target.value === '' ? null : Number(e.target.value) })} className={inp} /></div>
        </div>
        <div><label className={label}>Commentaire</label><textarea value={v.comment} onChange={(e) => set({ comment: e.target.value })} className={`${inp} min-h-[60px]`} /></div>
        <div><label className={label}>Notes</label><textarea value={v.notes} onChange={(e) => set({ notes: e.target.value })} className={`${inp} min-h-[60px]`} /></div>
        <div>
          <label className={label}>Marques et modèles suivis <span className="text-slate-400 font-normal">(quantité en stock ou intérêt)</span></label>
          <div className="space-y-1.5">
            {models.map((m, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_56px_1fr_auto] gap-1">
                <input value={m.brand} onChange={(e) => onModels(models.map((x, j) => (j === i ? { ...x, brand: e.target.value } : x)))} placeholder="Marque" className={`${inp} px-2 py-1 text-xs`} />
                <input value={m.model} onChange={(e) => onModels(models.map((x, j) => (j === i ? { ...x, model: e.target.value } : x)))} placeholder="Modèle" className={`${inp} px-2 py-1 text-xs`} />
                <input type="number" value={m.qty ?? ''} onChange={(e) => onModels(models.map((x, j) => (j === i ? { ...x, qty: e.target.value === '' ? null : Number(e.target.value) } : x)))} placeholder="Qté" className={`${inp} px-2 py-1 text-xs`} />
                <input value={m.note} onChange={(e) => onModels(models.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))} placeholder="Note" className={`${inp} px-2 py-1 text-xs`} />
                <button type="button" onClick={() => onModels(models.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-600 px-1"><X className="w-4 h-4" /></button>
              </div>
            ))}
            <button type="button" onClick={() => onModels([...models, { brand: '', model: '', qty: null, note: '' }])} className="text-xs text-brand-ocean hover:underline flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Ajouter une marque / un modèle</button>
          </div>
        </div>
      </form>
      <div className="p-3 border-t border-slate-100 flex gap-2">
        <button onClick={onSubmit} disabled={busy} className="flex-1 flex items-center justify-center gap-1.5 bg-brand-ocean hover:bg-brand-encre disabled:opacity-50 text-white rounded-lg px-3 py-2 text-sm font-medium">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Enregistrer</button>
        <button onClick={onCancel} disabled={busy} className="border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg px-3 py-2 text-sm">Annuler</button>
      </div>
    </div>
  );
}

// ── Utilitaires ─────────────────────────────────────────────────────────────
/** Emprise projetée de la géométrie (boîte de découpe de l'extraction :
 *  -32…62° E, 27…75° N), échantillonnée sur son contour. */
const MAP_BBOX = (() => {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  const take = (lat: number, lng: number) => { const [x, y] = project(lat, lng); x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); };
  for (let lng = -32; lng <= 62; lng += 2) { take(27, lng); take(75, lng); }
  for (let lat = 27; lat <= 75; lat += 2) { take(lat, -32); take(lat, 62); }
  return { x1, y1, x2, y2 };
})();

/** La carte reste toujours visible : l'ÉCRAN doit garder au moins une bande
 *  de 120 unités de carte — n'importe où sur la carte, pas un point fixe
 *  (première version : le cœur de l'Allemagne devait rester à l'écran, et
 *  zoomer sur les Pays-Bas repoussait la vue vers l'Allemagne « comme au
 *  bord de quelque chose », constat Channing 08/09). Valeur non finie
 *  (zoom extrême) → vue initiale. */
function clampView(v: View): View {
  if (![v.k, v.tx, v.ty].every(Number.isFinite)) return fitView();
  const m = 120;
  // Bords de la carte à l'écran.
  const left = MAP_BBOX.x1 * v.k + v.tx, right = MAP_BBOX.x2 * v.k + v.tx;
  const top = MAP_BBOX.y1 * v.k + v.ty, bottom = MAP_BBOX.y2 * v.k + v.ty;
  let { tx, ty } = v;
  if (right < m) tx += m - right;          // la carte est partie trop à gauche
  else if (left > W - m) tx -= left - (W - m); // trop à droite
  if (bottom < m) ty += m - bottom;        // trop haut
  else if (top > H - m) ty -= top - (H - m);   // trop bas
  return { k: v.k, tx, ty };
}

function fitView(): View {
  // Cadre initial : Europe de l'Ouest et du Nord (les 10 pays du réseau).
  const [x1, y1] = project(66, -10), [x2, y2] = project(36, 28);
  const k = Math.min(W / Math.abs(x2 - x1), H / Math.abs(y2 - y1)) * 0.92;
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
  return { k, tx: W / 2 - cx * k, ty: H / 2 - cy * k };
}
const ISO_BY_NAME: Record<string, string> = {
  France: 'FR', Netherlands: 'NL', Belgium: 'BE', Germany: 'DE', Denmark: 'DK', Sweden: 'SE', Italy: 'IT', Spain: 'ES', Hungary: 'HU', Lithuania: 'LT',
  Luxembourg: 'LU', Austria: 'AT', Switzerland: 'CH', Poland: 'PL', Czechia: 'CZ', Portugal: 'PT', Norway: 'NO', Finland: 'FI', Ireland: 'IE',
  'United Kingdom': 'GB', Estonia: 'EE', Latvia: 'LV', Romania: 'RO', Slovakia: 'SK', Slovenia: 'SI', Croatia: 'HR', Bulgaria: 'BG', Greece: 'GR',
  Serbia: 'RS', Morocco: 'MA', Turkey: 'TR', Ukraine: 'UA', Georgia: 'GE',
};
const isoOf = (name: string): string | null => ISO_BY_NAME[name] ?? null;
const isNetworkCountry = (name: string): boolean => { const iso = isoOf(name); return Boolean(iso && NETWORK_COUNTRIES.includes(iso)); };
const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase()).replace(/\bBmw\b/g, 'BMW').replace(/\bMg\b/g, 'MG').replace(/\bByd\b/g, 'BYD').replace(/\bVw\b/g, 'VW');
// Le dictionnaire de villes est exporté pour les tests de placement.
export const CITY_COUNT = CITIES.length;

/** Lien vers le fil le plus récent de l'agente (Dana ou Ada) rattaché à la fiche, s'il y en a un (23/11). */
function ThreadLink({ contactId }: { contactId: string }) {
  const [thread, setThread] = useState<{ id: string; agent: string } | null>(null);
  useEffect(() => {
    let live = true;
    setThread(null);
    void latestAgentThread(contactId).then((t) => { if (live) setThread(t); });
    return () => { live = false; };
  }, [contactId]);
  if (!thread) return null;
  const who = thread.agent === 'ada' ? 'Ada' : 'Dana';
  return (
    <a href={`/agents?agente=${encodeURIComponent(thread.agent)}&fil=${encodeURIComponent(thread.id)}`} title={`Ouvrir la conversation avec ce contact dans la Messagerie de ${who}`}
      className="text-[11px] font-medium rounded-full px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100">Fil {who} →</a>
  );
}
