import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, BarChart3, Archive, Plus, ExternalLink, ArrowDownRight, X, MoreVertical, AlertTriangle, CheckCircle2, ChevronRight, MessageSquare, FileText, Play, Pause, Pencil, Landmark, RotateCcw, Trophy, Receipt, Contact } from 'lucide-react';
import { readNote, agoLabel } from '../lib/noteJournal';
import { fmtPhone } from '../lib/phoneKey';
import { NegotiationsTab } from './Ventes';
import { Treasury } from '../components/Treasury';
import { loadLearnedModelsByBrand } from '../lib/offers/knownModels';
import { useOpenSpaceUnseen } from '../hooks/useOpenSpaceUnseen';
import { Administrative } from './Administrative';
import { Invoicing } from '../components/Invoicing';
import { useAuth, managerScope } from '../services/auth';
import { canSeeTab } from '../lib/appTabs';
import type { AppTabKey } from '../lib/appTabs';
import {
  DailySearch, DailyHit, UrlGap, StudyUrl, listDailySearches, saveDailySearch, deleteDailySearch, forceRunDailySearch, setDailySearchesActive, renameDailySearches,
  listAllHits, saveHitToNegotiations, dismissHit, listRefBrandModels, listKnownTrims, listSharedLeads, takeSharedLead, type SharedLead,
  checkSearchUrlCoverage, listStudyUrls, clearSearchHits, inboxToProcess,
  traceListing, type ListingTrace,
  listOrganisationArchivedNegotiations, reactivateNegotiation, type OrgArchivedNego,
} from '../services/workflow';
import { studyChecks } from '../lib/study-core/studyChecks';
import { BODY_TYPES, bodyLabel } from '../lib/study-core/bodyTypes';
import { ListingLink } from '../components/ListingLink';
import { gaspedaalSearchFallback } from '../services/listingLink';
import { loadConfidence, CONFIDENCE_LABEL, type ConfidenceRow } from '../services/truthLoop';
import { contactSeller } from '../services/contactSeller';
import { WatchesSection, WatchLeadsSection } from '../components/ProspectWatches';
import { ScoreTab } from '../components/ScoreTab';

/** Identité visuelle des places de marché — badge normalisé partout. */
const SITE_STYLE: Record<string, { label: string; bg: string; fg: string }> = {
  LEBONCOIN: { label: 'LBC', bg: '#F56B2A', fg: '#fff' },
  MARKTPLAATS: { label: 'MP', bg: '#134FA8', fg: '#fff' },
  BILBASEN: { label: 'BB', bg: '#0F766E', fg: '#fff' },
  MOBILE_DE: { label: 'MD', bg: '#E85D26', fg: '#fff' },
  AUTOSCOUT_FR: { label: 'AS24 FR', bg: '#FFCC00', fg: '#1e293b' },
  AUTOSCOUT_DE: { label: 'AS24 DE', bg: '#FFCC00', fg: '#1e293b' },
  AUTOSCOUT_NL: { label: 'AS24 NL', bg: '#FFCC00', fg: '#1e293b' },
  AUTOSCOUT_IT: { label: 'AS24 IT', bg: '#FFCC00', fg: '#1e293b' },
  AUTOSCOUT_ES: { label: 'AS24 ES', bg: '#FFCC00', fg: '#1e293b' },
  AUTOSCOUT_BE: { label: 'AS24 BE', bg: '#FFCC00', fg: '#1e293b' },
  COCHES: { label: 'CN', bg: '#E4002B', fg: '#fff' },
};

export function SiteBadge({ site }: { site: string }) {
  const s = SITE_STYLE[site] ?? { label: site, bg: '#e2e8f0', fg: '#334155' };
  return (
    <span
      className="inline-flex items-center rounded font-bold uppercase tracking-wide shrink-0"
      style={{ background: s.bg, color: s.fg, fontSize: '9px', padding: '2px 6px' }}
    >
      {s.label}
    </span>
  );
}

/**
 * Workflow PERSONNEL (ex-Études) : chaque compte enregistre ses études
 * quotidiennes ; le worker les scrape à l'heure choisie (tri prix croissant,
 * 3 pages max) et ne remonte que les NOUVELLES annonces et les baisses.
 */

const COUNTRIES: Array<{ code: string; label: string; flag: string }> = [
  { code: 'FR', label: 'France', flag: '🇫🇷' },
  { code: 'DE', label: 'Allemagne', flag: '🇩🇪' },
  { code: 'NL', label: 'Pays-Bas', flag: '🇳🇱' },
  { code: 'DK', label: 'Danemark', flag: '🇩🇰' },
  { code: 'IT', label: 'Italie', flag: '🇮🇹' },
  { code: 'ES', label: 'Espagne', flag: '🇪🇸' },
  { code: 'BE', label: 'Belgique', flag: '🇧🇪' },
  { code: 'HU', label: 'Hongrie', flag: '🇭🇺' },
  { code: 'LT', label: 'Lituanie', flag: '🇱🇹' },
  { code: 'SE', label: 'Suède', flag: '🇸🇪' },
];
const FUELS = [
  { value: '', label: 'Toutes énergies' },
  { value: 'ESSENCE', label: 'Essence' },
  { value: 'DIESEL', label: 'Diesel' },
  { value: 'HYBRIDE', label: 'Hybride' },
  { value: 'PLUG_IN_HYBRID', label: 'Hybride rechargeable' },
  { value: 'ELECTRIQUE', label: 'Électrique' },
  { value: 'GPL', label: 'GPL' },
];

const flagOf = (code: string) => COUNTRIES.find((c) => c.code === code)?.flag ?? code;
const fmtEur = (n: number | null) => (n == null ? '—' : `${n.toLocaleString('fr-FR')} €`);

type Tab = 'searches' | 'results' | 'archives' | 'negotiations' | 'sales' | 'contacts' | 'facturation' | 'tresorerie' | 'score';

/** /ventes → Négociations, /admin → Ventes, /tresorerie → Trésorerie, /leads → Résultats (anciens chemins, mêmes onglets). */
const tabFromPath = (p: string): Tab | null => (p === '/ventes' ? 'negotiations' : p === '/admin' ? 'sales' : p === '/contacts' ? 'contacts' : p === '/facturation' ? 'facturation' : p === '/tresorerie' ? 'tresorerie' : p === '/leads' ? 'results' : null);

export function Workflow() {
  const { allowedTabs, isAdmin } = useAuth();
  // Pastille « nouveautés Open space » sur l'onglet Négociations (21/09).
  const openSpaceNew = useOpenSpaceUnseen();
  // Négociations et Ventes vivent ici depuis le 05/09 (demande Channing),
  // à la suite des études ; depuis le 07/09 chaque onglet a son droit (Équipe).
  const see = (k: AppTabKey) => canSeeTab(allowedTabs, isAdmin, k);
  const tabs = [
    ...(see('wf:etudes') ? [{ id: 'searches' as Tab, label: 'Études quotidiennes', icon: CalendarClock }] : []),
    ...(see('wf:resultats') ? [{ id: 'results' as Tab, label: 'Résultats', icon: BarChart3 }] : []),
    ...(see('wf:negociations') ? [{ id: 'negotiations' as Tab, label: 'Négociations', icon: MessageSquare }] : []),
    ...(see('wf:ventes') ? [{ id: 'sales' as Tab, label: 'Ventes', icon: FileText }] : []),
    // CONTACTS et FACTURATION (04/12) : à côté des Ventes, chacun son droit (Équipe).
    ...(see('wf:contacts') ? [{ id: 'contacts' as Tab, label: 'Contacts', icon: Contact }] : []),
    ...(see('wf:facturation') ? [{ id: 'facturation' as Tab, label: 'Facturation', icon: Receipt }] : []),
    // Trésorerie (02/10) : relevés de compte, frais, marge réelle — admin seulement.
    ...(isAdmin ? [{ id: 'tresorerie' as Tab, label: 'Trésorerie', icon: Landmark }] : []),
    // Score (30/10, Channing) : les agents d'une organisation de prospection voient vite les stats des autres.
    // 09/11 : « tout le monde y a accès, tout le monde voit les scores de tout le monde » — plus de condition.
    { id: 'score' as Tab, label: 'Score', icon: Trophy },
    // Archives (30/10, Channing : « juste l'icône, tout à droite, comme une option »).
    ...(see('wf:archives') ? [{ id: 'archives' as Tab, label: 'Archives', icon: Archive, iconOnly: true, right: true }] : []),
  ];
  // Premier onglet : les études, sinon les Négociations (un compte de prospection
  // a Archives avant Négociations dans la barre, mais arrive sur ses négociations).
  const firstTab = (tabs.find((x) => x.id === 'searches') ?? tabs.find((x) => x.id === 'results') ?? tabs.find((x) => x.id === 'negotiations') ?? tabs[0])?.id ?? 'searches';
  const allowedTab = (t: Tab | null): Tab | null => (t && tabs.some((x) => x.id === t) ? t : null);
  const [tab, setTab] = useState<Tab>(() => allowedTab(tabFromPath(window.location.pathname)) ?? firstTab);
  // Navigation interne (Accueil → « Dossiers en cours », retour de l'historique
  // des ventes…) : la page reste montée, l'onglet suit le chemin.
  useEffect(() => {
    const follow = () => { const t = allowedTab(tabFromPath(window.location.pathname)); if (t) setTab(t); };
    window.addEventListener('locationchange', follow);
    window.addEventListener('popstate', follow);
    return () => { window.removeEventListener('locationchange', follow); window.removeEventListener('popstate', follow); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Un droit retiré pendant la session : l'onglet courant disparaît, on
  // retombe sur le premier permis.
  useEffect(() => { if (!tabs.some((x) => x.id === tab)) setTab(firstTab); }, [tabs.length, tab, firstTab]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Workflow</h1>
        <p className="text-slate-600 mt-2">Tes études quotidiennes, tes négociations et les ventes de l'équipe — d'une annonce repérée à l'affaire conclue.</p>
      </div>
      <div className="border-b border-slate-200">
        <nav className="flex gap-1 overflow-x-auto">
          {tabs.map(({ id, label, icon: Icon, iconOnly, right }: { id: Tab; label: string; icon: typeof Archive; iconOnly?: boolean; right?: boolean }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              title={iconOnly ? label : undefined}
              aria-label={label}
              className={`px-4 py-3 flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${right ? 'ml-auto' : ''} ${
                tab === id ? 'border-blue-500 text-blue-600' : 'border-transparent text-slate-600 hover:text-slate-700'
              }`}
            >
              <Icon size={18} />
              {!iconOnly && label}
              {id === 'negotiations' && openSpaceNew > 0 && (
                <span title={`${openSpaceNew} nouveauté${openSpaceNew > 1 ? 's' : ''} dans l'Open space`} className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold grid place-items-center">{openSpaceNew > 99 ? '99+' : openSpaceNew}</span>
              )}
            </button>
          ))}
        </nav>
      </div>
      {tab === 'searches' && see('wf:etudes') && <DailySearchesTab />}
      {tab === 'results' && see('wf:resultats') && <ResultsTab onTaken={() => { if (see('wf:negociations')) setTab('negotiations'); }} />}
      {tab === 'archives' && see('wf:archives') && <ArchivesTab />}
      {tab === 'score' && <ScoreTab />}
      {tab === 'negotiations' && see('wf:negociations') && <NegotiationsTab onPushed={() => { if (see('wf:ventes')) setTab('sales'); }} />}
      {tab === 'sales' && see('wf:ventes') && <Administrative />}
      {tab === 'contacts' && see('wf:contacts') && <Administrative contactsOnly />}
      {tab === 'facturation' && see('wf:facturation') && <Invoicing />}
      {tab === 'tresorerie' && isAdmin && <Treasury />}
    </div>
  );
}

// ── Onglet Études quotidiennes ──────────────────────────────────────────────

const EMPTY: Partial<DailySearch> = {
  label: '', source_country: 'DE', target_country: 'FR', brand: '', model: '',
  year_min: null, year_max: null, fuel: '', trim: '', trim_target: '',
  gearbox: '', power_min: null, mileage_min: null, mileage_max: null, vehicle_type: '',
  price_gap_min: 3000, price_gap_max: 10000, run_hour: 7, active: true,
};

const GEARBOXES = [
  { value: '', label: 'Toutes boîtes' },
  { value: 'AUTOMATIQUE', label: 'Automatique' },
  { value: 'MANUELLE', label: 'Manuelle' },
];

let confidencePromise: Promise<Map<string, ConfidenceRow>> | null = null;
function confidenceOnce(): Promise<Map<string, ConfidenceRow>> {
  if (!confidencePromise) confidencePromise = loadConfidence().catch(() => new Map<string, ConfidenceRow>());
  return confidencePromise;
}

function DailySearchesTab() {
  const { isManager, isAdmin, organisation, isMcExport } = useAuth();
  // MODE PROSPECTION (29/10) : le manager d'une organisation de prospection (hors MC Export) n'a que les
  // veilles par adresse — rien des études MC Export ; les admins voient les deux, les veilles en dessous.
  const watchMode = isManager && !isMcExport;
  if (watchMode) return <WatchesSection organisation={organisation} />;
  return <ClassicDailySearchesTab showWatches={isAdmin} organisation={organisation} isManager={isManager} isAdmin={isAdmin} />;
}

function ClassicDailySearchesTab({ showWatches, organisation, isManager, isAdmin }: { showWatches: boolean; organisation: string; isManager: boolean; isAdmin: boolean }) {
  const scope = managerScope();
  const [rows, setRows] = useState<DailySearch[]>([]);
  const [editing, setEditing] = useState<Partial<DailySearch> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // Sélecteurs sans faute de frappe : référentiel (marques/modèles) +
  // finitions déjà vues par ADA (source et cible séparées — noms différents).
  const [ref, setRef] = useState<{ brands: string[]; modelsByBrand: Record<string, string[]> }>({ brands: [], modelsByBrand: {} });
  const [trimsSource, setTrimsSource] = useState<string[]>([]);
  const [trimsTarget, setTrimsTarget] = useState<string[]>([]);

  // Couverture URL par étude (id → trous) — calculée à l'affichage et après
  // chaque enregistrement ; null = vérification en cours.
  const [coverage, setCoverage] = useState<Record<string, UrlGap[] | null>>({});

  const checkCoverage = (list: DailySearch[]) => {
    for (const s of list) {
      setCoverage((c) => ({ ...c, [s.id]: c[s.id] ?? null }));
      void checkSearchUrlCoverage(s).then((gaps) => setCoverage((c) => ({ ...c, [s.id]: gaps })));
    }
  };

  const reload = () => {
    listDailySearches()
      .then((list) => { setRows(list); checkCoverage(list); })
      .catch((e) => setError(String(e.message ?? e)))
      .finally(() => setLoading(false));
  };
  useEffect(reload, []);
  // Modèles proposés = RÉFÉRENTIEL (Teoalida, fenêtres d'années) ∪ modèles
  // que les SITES connaissent (taxonomie moissonnée). Constat Achille 21/09 :
  // « Aygo X » existe sur AutoScout, Marktplaats, Leboncoin et dans le MI,
  // mais Teoalida le range sous « Aygo 3e génération » — le formulaire
  // d'étude ne le proposait pas. Marques : libellés du référentiel gardés
  // tels quels (« ŠKODA » reste « ŠKODA » : les études existantes en dépendent).
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/\s+/g, ' ').trim();
  const [siteModels, setSiteModels] = useState<Record<string, string[]>>({});
  useEffect(() => {
    void listRefBrandModels().then(setRef);
    void loadLearnedModelsByBrand().then(setSiteModels).catch(() => undefined);
  }, []);
  /** Modèles vus sur les sites et absents du référentiel, pour la marque choisie. */
  const extraModels = (brand: string): string[] => {
    const refSet = new Set((ref.modelsByBrand[brand] ?? []).map(fold));
    // Facettes « autres » des sites : pas des modèles.
    return (siteModels[fold(brand)] ?? []).filter((m) => !refSet.has(fold(m)) && !/^(AUTRES?|OTHERS?|ANDERE|OVERIGE?|SONSTIGES?|ALTRI|OTROS)$/.test(m));
  };
  /** Marques connues des sites et absentes du référentiel (BYD : Teoalida ne la liste pas, 21/09). */
  const extraBrands = (): string[] => {
    const refSet = new Set(ref.brands.map(fold));
    return Object.keys(siteModels).filter((b) => !refSet.has(b) && !/^(AUTRES?|OTHERS?|ANDERE|OVERIGE?|SONSTIGES?|ALTRI|OTROS)$/.test(b) && b.length >= 2).sort();
  };

  // Suggestions de finitions dès que marque/modèle/pays changent.
  useEffect(() => {
    const b = editing?.brand ?? '';
    if (!b) { setTrimsSource([]); setTrimsTarget([]); return; }
    const m = editing?.model ?? '';
    let cancelled = false;
    // 27/11 : 400 ms après la dernière frappe (chaque lettre du modèle lançait deux lectures de 1 à 2 s).
    const t = window.setTimeout(() => {
      void listKnownTrims(b, m, editing?.source_country).then((t) => { if (!cancelled) setTrimsSource(t); });
      void listKnownTrims(b, m, editing?.target_country).then((t) => { if (!cancelled) setTrimsTarget(t); });
    }, 400);
    return () => { cancelled = true; window.clearTimeout(t); };
  }, [editing?.brand, editing?.model, editing?.source_country, editing?.target_country]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    // Contrôle de paramétrage (14/09) : ce qui est PROUVÉ vider une étude
    // arrête ou demande confirmation — avant que l'étude ne tourne à vide
    // chaque matin (Tucson 325 ch, finition cible à trois mots, Ignis hybride).
    const checks = studyChecks(editing);
    const blocks = checks.filter((c) => c.level === 'block');
    if (blocks.length) { setError(blocks.map((c) => c.text).join(' ')); return; }
    const warns = checks.filter((c) => c.level === 'warn');
    if (warns.length && !confirm(`Avant d'enregistrer :\n\n${warns.map((c) => `• ${c.text}`).join('\n\n')}\n\nEnregistrer quand même ?`)) return;
    const err = await saveDailySearch(editing as DailySearch);
    if (err) { setError(err); return; }
    setEditing(null); setError(null); reload();
  };

  const set = (patch: Partial<DailySearch>) => setEditing((s) => ({ ...s, ...patch }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="text-sm text-slate-600 flex items-center gap-3 flex-wrap">
          <span>
            {rows.length} étude{rows.length > 1 ? 's' : ''}
            {rows.length > 0 && <> · <span className="text-emerald-700 font-medium">{rows.filter((s) => s.active).length} active{rows.filter((s) => s.active).length > 1 ? 's' : ''}</span> pour le prochain passage{rows.some((s) => !s.active) ? <> · <span className="text-slate-500">{rows.filter((s) => !s.active).length} en pause</span></> : null}</>}
          </span>
          {rows.length > 1 && (
            <span className="flex items-center gap-2 text-xs">
              <button onClick={async () => { const err = await setDailySearchesActive(rows.filter((s) => s.active).map((s) => s.id), false); if (err) setError(err); reload(); }} disabled={!rows.some((s) => s.active)} className="px-2 py-1 rounded-lg border border-slate-300 text-slate-600 hover:border-slate-400 disabled:opacity-40">Tout mettre en pause</button>
              <button onClick={async () => { const err = await setDailySearchesActive(rows.filter((s) => !s.active).map((s) => s.id), true); if (err) setError(err); reload(); }} disabled={!rows.some((s) => !s.active)} className="px-2 py-1 rounded-lg border border-slate-300 text-slate-600 hover:border-slate-400 disabled:opacity-40">Tout réactiver</button>
            </span>
          )}
        </div>
        <button
          onClick={() => setEditing({ ...EMPTY })}
          className="flex items-center gap-2 bg-brand-ocean hover:bg-brand-encre text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          <Plus className="w-4 h-4" /> Nouvelle étude
        </button>
      </div>
      <p className="text-[11px] text-slate-500 -mt-2">Une étude en pause n'est pas scrapée par le passage quotidien (aucun coût Zyte) ; ses résultats, ses annonces et son historique restent, et « Lancer maintenant » marche toujours.</p>

      {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

      {editing && (
        <form onSubmit={submit} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">{editing.id ? 'Modifier l’étude' : 'Nouvelle étude quotidienne'}</h3>
            <button type="button" onClick={() => setEditing(null)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Field label="Nom (libre)">
              <input value={editing.label ?? ''} onChange={(e) => set({ label: e.target.value })} placeholder="Yaris Cross DE→FR" className={inputCls} />
            </Field>
            <Field label="Pays source">
              <select value={editing.source_country} onChange={(e) => set({ source_country: e.target.value })} className={inputCls}>
                {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.flag} {c.label}</option>)}
              </select>
            </Field>
            <Field label="Pays cible">
              <select value={editing.target_country} onChange={(e) => set({ target_country: e.target.value })} className={inputCls}>
                {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.flag} {c.label}</option>)}
              </select>
            </Field>
            <Field label="Heure du scrape">
              <select value={editing.run_hour ?? 7} onChange={(e) => set({ run_hour: Number(e.target.value) })} className={inputCls}>
                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')} h 00</option>)}
              </select>
            </Field>
            <Field label="Marque *">
              <select
                value={editing.brand ?? ''}
                onChange={(e) => set({ brand: e.target.value, model: '' })}
                required
                className={inputCls}
              >
                <option value="">— choisir —</option>
                {ref.brands.map((b) => <option key={b} value={b}>{b}</option>)}
                {extraBrands().length > 0 && (
                  <optgroup label="Vues sur les sites (hors référentiel)">
                    {extraBrands().map((b) => <option key={`site:${b}`} value={b}>{b}</option>)}
                  </optgroup>
                )}
                {editing.brand && !ref.brands.includes(editing.brand) && !extraBrands().includes(editing.brand) && <option value={editing.brand}>{editing.brand}</option>}
              </select>
            </Field>
            <Field label="Modèle">
              <select
                value={editing.model ?? ''}
                onChange={(e) => set({ model: e.target.value })}
                disabled={!editing.brand}
                className={inputCls}
              >
                <option value="">Toute la marque</option>
                {(ref.modelsByBrand[editing.brand ?? ''] ?? []).map((m) => <option key={m} value={m}>{m}</option>)}
                {extraModels(editing.brand ?? '').length > 0 && (
                  <optgroup label="Vus sur les sites (hors référentiel)">
                    {extraModels(editing.brand ?? '').map((m) => <option key={`site:${m}`} value={m}>{m}</option>)}
                  </optgroup>
                )}
                {editing.model && !(ref.modelsByBrand[editing.brand ?? ''] ?? []).includes(editing.model) && !extraModels(editing.brand ?? '').includes(editing.model) && (
                  <option value={editing.model}>{editing.model}</option>
                )}
              </select>
            </Field>
            <Field label="Année min">
              <input type="number" value={editing.year_min ?? ''} onChange={(e) => set({ year_min: e.target.value ? Number(e.target.value) : null })} placeholder="2020" className={inputCls} />
            </Field>
            <Field label="Année max">
              <input type="number" value={editing.year_max ?? ''} onChange={(e) => set({ year_max: e.target.value ? Number(e.target.value) : null })} placeholder="2026" className={inputCls} />
            </Field>
            <Field label="Kilométrage min">
              <input type="number" step={5000} value={editing.mileage_min ?? ''} onChange={(e) => set({ mileage_min: e.target.value ? Number(e.target.value) : null })} placeholder="20 000" className={inputCls} />
            </Field>
            <Field label="Kilométrage max">
              <input type="number" step={5000} value={editing.mileage_max ?? ''} onChange={(e) => set({ mileage_max: e.target.value ? Number(e.target.value) : null })} placeholder="100 000" className={inputCls} />
            </Field>
            <Field label="Boîte de vitesses">
              <select value={editing.gearbox ?? ''} onChange={(e) => set({ gearbox: e.target.value })} className={inputCls}>
                {GEARBOXES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
              </select>
            </Field>
            <Field label="Puissance min (ch)">
              <input type="number" step={10} value={editing.power_min ?? ''} onChange={(e) => set({ power_min: e.target.value ? Number(e.target.value) : null })} placeholder="150" className={inputCls} />
            </Field>
            <Field label="Motorisation">
              <select value={editing.fuel ?? ''} onChange={(e) => set({ fuel: e.target.value })} className={inputCls}>
                {FUELS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </Field>
            <Field label="Carrosserie">
              <select value={editing.vehicle_type ?? ''} onChange={(e) => set({ vehicle_type: e.target.value })} className={inputCls}>
                <option value="">Toutes carrosseries</option>
                {BODY_TYPES.map((b) => <option key={b.token} value={b.token}>{b.label}</option>)}
              </select>
            </Field>
            <Field label={`Finition pays source (${editing.source_country})`}>
              <input
                value={editing.trim ?? ''}
                onChange={(e) => set({ trim: e.target.value })}
                placeholder="GR Sport"
                list="trims-source"
                className={inputCls}
              />
              <datalist id="trims-source">
                {trimsSource.map((t) => <option key={t} value={t} />)}
              </datalist>
            </Field>
            <Field label={`Finition équivalente cible (${editing.target_country})`}>
              <input
                value={editing.trim_target ?? ''}
                onChange={(e) => set({ trim_target: e.target.value })}
                placeholder="mêmes équipements, nom local"
                list="trims-target"
                className={inputCls}
              />
              <datalist id="trims-target">
                {trimsTarget.map((t) => <option key={t} value={t} />)}
              </datalist>
            </Field>
            <Field label="Écart de prix min (€)">
              <input type="number" value={editing.price_gap_min ?? 3000} onChange={(e) => set({ price_gap_min: Number(e.target.value) || 0 })} className={inputCls} />
            </Field>
            <Field label="Écart de prix max (€)">
              <input type="number" value={editing.price_gap_max ?? 10000} onChange={(e) => set({ price_gap_max: Number(e.target.value) || 0 })} className={inputCls} />
            </Field>
          </div>
          {/* Leads partagés (29/10, agences de prospection) : le manager coche, ses commerciaux reçoivent. */}
          {(isManager || isAdmin) && (
            <label className="flex items-start gap-2 text-sm text-slate-700 bg-blue-50/60 border border-blue-100 rounded-lg px-3 py-2 cursor-pointer">
              <input type="checkbox" checked={editing.shared_leads ?? false} onChange={(e) => set({ shared_leads: e.target.checked })} className="mt-0.5 accent-brand-ocean" />
              <span className="min-w-0 flex-1">
                <span className="font-medium">Partager en leads avec {scope.length > 1 ? 'une organisation' : 'mon organisation'}</span>
                <span className="block text-xs text-slate-500">Les annonces trouvées tombent dans les Résultats de tous les commerciaux de {editing.shared_leads && scope.length > 1 ? (editing.lead_org || organisation) : organisation} ; celui qui prend un lead en négociation le fait disparaître pour les autres.</span>
                {/* MANAGER DE PLUSIEURS AGENCES (30/10) : à qui vont les leads de cette étude. */}
                {editing.shared_leads && scope.length > 1 && (
                  <select value={editing.lead_org || organisation} onChange={(e) => set({ lead_org: e.target.value === organisation ? null : e.target.value })} onClick={(e) => e.stopPropagation()} className="mt-1.5 block px-2 py-1 rounded border border-slate-300 bg-white text-sm">
                    {scope.map((o) => <option key={o} value={o}>Leads pour {o}</option>)}
                  </select>
                )}
              </span>
            </label>
          )}
          <p className="text-xs text-slate-500">
            Marques et modèles viennent du référentiel (zéro faute de frappe). Les finitions sont suggérées d'après ce qu'ADA a déjà vu dans chaque pays — les noms diffèrent d'un marché à l'autre, d'où les deux champs. L'écart compare le prix de l'annonce à la médiane du pays cible (filtrée sur la finition équivalente si renseignée) ; sans données cible, l'annonce est montrée quand même.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100">Annuler</button>
            <button type="submit" className="px-4 py-2 rounded-lg text-sm font-medium bg-brand-ocean hover:bg-brand-encre text-white transition-colors">Enregistrer</button>
          </div>
        </form>
      )}

      {loading ? <p className="text-sm text-slate-400 py-8 text-center">Chargement…</p>
        : rows.length === 0 && !editing ? (
          <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center text-slate-500 text-sm">
            Aucune étude quotidienne. Crée la première : ADA scrutera le marché chaque matin pour toi.
          </div>
        ) : (
          <GroupedSearchList
            rows={rows}
            coverage={coverage}
            onEdit={setEditing}
            onDuplicate={(s) => setEditing({ ...s, id: undefined, label: `${s.label || `${s.brand} ${s.model}`.trim()} (copie)`, last_run_at: null })}
            onChanged={reload}
            brands={ref.brands}
            modelsFor={(b) => [...(ref.modelsByBrand[b] ?? []), ...extraModels(b)]}
          />
        )}
      {showWatches && <div className="pt-6 border-t border-slate-200"><WatchesSection organisation={organisation} /></div>}
    </div>
  );
}

// ── Liste groupée par MARQUE + MODÈLE (demande Channing 30/08 : « on s'y
// perd », doublon créé faute de visuel). Accordéon : un en-tête par couple
// marque·modèle, les cartes d'étude existantes se déplient dessous — aucune
// option perdue, SearchCard inchangée. ─────────────────────────────────────

/** Signature des CRITÈRES d'une étude — deux études à signature identique
 *  sont des doublons vrais (même marché scruté deux fois), quel que soit
 *  leur nom libre. L'heure de scrape et l'écart visé n'en font pas partie :
 *  deux écarts différents sur le même marché restent le même scrape. */
function searchSignature(s: DailySearch): string {
  return [
    s.brand, s.model, s.source_country, s.target_country,
    s.year_min ?? '', s.year_max ?? '', s.fuel ?? '', s.gearbox ?? '',
    s.power_min ?? '', s.mileage_min ?? '', s.mileage_max ?? '', s.vehicle_type ?? '',
    (s.trim ?? '').trim().toUpperCase(), (s.trim_target ?? '').trim().toUpperCase(),
  ].join('|');
}

function GroupedSearchList({ rows, coverage, onEdit, onDuplicate, onChanged, brands, modelsFor }: {
  rows: DailySearch[];
  coverage: Record<string, UrlGap[] | null>;
  onEdit: (s: DailySearch) => void;
  onDuplicate: (s: DailySearch) => void;
  onChanged: () => void;
  brands: string[];
  modelsFor: (brand: string) => string[];
}) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  // Renommer une catégorie = corriger marque + modèle de toutes ses études
  // (21/09 : groupe « SKODA » chez Achille, étude créée sans modèle).
  const [rename, setRename] = useState<{ key: string; ids: string[]; brand: string; model: string; busy: boolean; error: string | null } | null>(null);
  const submitRename = async () => {
    if (!rename) return;
    setRename({ ...rename, busy: true, error: null });
    const err = await renameDailySearches(rename.ids, rename.brand, rename.model);
    if (err) { setRename({ ...rename, busy: false, error: err }); return; }
    setRename(null); onChanged();
  };

  // Groupes marque·modèle, triés alphabétiquement ; à l'intérieur, années
  // récentes d'abord puis nom — l'œil retrouve « Yaris Cross 2024 » d'un
  // geste au lieu de balayer une grille plate.
  const groups = new Map<string, DailySearch[]>();
  for (const s of rows) {
    const k = `${s.brand}${s.model ? ` ${s.model}` : ''}`.trim().toUpperCase() || '(SANS MARQUE)';
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  const keys = [...groups.keys()].sort((a, b) => a.localeCompare(b, 'fr'));
  for (const k of keys) {
    groups.get(k)!.sort((a, b) => (b.year_min ?? 0) - (a.year_min ?? 0)
      || (a.label || '').localeCompare(b.label || '', 'fr'));
  }

  // Doublons : signatures de critères identiques (voir searchSignature).
  const bySig = new Map<string, string[]>();
  for (const s of rows) bySig.set(searchSignature(s), [...(bySig.get(searchSignature(s)) ?? []), s.id]);
  const dupIds = new Set([...bySig.values()].filter((ids) => ids.length > 1).flat());

  const toggle = (k: string) => setOpen((o) => {
    const n = new Set(o);
    if (n.has(k)) n.delete(k); else n.add(k);
    return n;
  });
  // Un seul groupe : autant l'ouvrir d'office.
  const openAll = keys.length === 1 || undefined;

  return (
    <div className="space-y-2">
      {rename && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 grid place-items-center p-4" onClick={() => !rename.busy && setRename(null)}>
          <form onSubmit={(e) => { e.preventDefault(); void submitRename(); }} className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold text-slate-900">Renommer la catégorie « {rename.key} »</h3>
            <p className="text-sm text-slate-600">La catégorie, c'est la marque et le modèle des études. Le changement s'applique aux {rename.ids.length} étude{rename.ids.length > 1 ? 's' : ''} du groupe et la recherche de demain suit.</p>
            <label className="block text-xs text-slate-600">Marque
              <select value={rename.brand} onChange={(e) => setRename({ ...rename, brand: e.target.value, model: '' })} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white">
                {!brands.includes(rename.brand) && rename.brand && <option value={rename.brand}>{rename.brand}</option>}
                {brands.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </label>
            <label className="block text-xs text-slate-600">Modèle
              <select value={rename.model} onChange={(e) => setRename({ ...rename, model: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white">
                <option value="">Toute la marque</option>
                {rename.model && !modelsFor(rename.brand).includes(rename.model) && <option value={rename.model}>{rename.model}</option>}
                {modelsFor(rename.brand).map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
            {!rename.model && <p className="text-xs text-amber-700">Sans modèle, l'étude scrute toute la marque : c'est ce qui donne un groupe nommé par la marque seule.</p>}
            {rename.error && <p className="text-xs text-red-600">{rename.error}</p>}
            <div className="flex items-center gap-2 pt-1">
              <button type="submit" disabled={rename.busy || !rename.brand} className="flex-1 bg-brand-ocean hover:bg-brand-encre text-white rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50">{rename.busy ? 'Enregistrement…' : 'Renommer'}</button>
              <button type="button" onClick={() => setRename(null)} disabled={rename.busy} className="text-sm text-slate-500 hover:text-slate-700 px-3 py-2">Annuler</button>
            </div>
          </form>
        </div>
      )}
      {keys.length > 1 && (
        <div className="flex justify-end gap-3 text-xs text-slate-500">
          <button onClick={() => setOpen(new Set(keys))} className="hover:text-slate-700">Tout déplier</button>
          <button onClick={() => setOpen(new Set())} className="hover:text-slate-700">Tout replier</button>
        </div>
      )}
      {keys.map((k) => {
        const list = groups.get(k)!;
        const isOpen = openAll || open.has(k);
        const actives = list.filter((s) => s.active).length;
        const dups = list.filter((s) => dupIds.has(s.id)).length;
        const covs = list.map((s) => coverage[s.id] ?? null);
        const covPending = covs.some((c) => c === null);
        const covGaps = covs.reduce((n, c) => n + (c?.length ?? 0), 0);
        const pairs = [...new Set(list.map((s) => `${flagOf(s.source_country)}→${flagOf(s.target_country)}`))];
        return (
          // PAS d'overflow-hidden sur ce conteneur : il rognerait le menu ⋯
          // des cartes (leçon bande photo négociations 29/08) — les arrondis
          // du survol vivent sur le bouton d'en-tête lui-même.
          <div key={k} className="bg-white rounded-xl border border-slate-200 shadow-sm">
            <div className={`flex items-center gap-3 pr-4 hover:bg-slate-50 transition-colors ${isOpen ? 'rounded-t-xl' : 'rounded-xl'}`}>
              <button onClick={() => toggle(k)} className="flex-1 min-w-0 flex items-center gap-3 px-4 py-3 text-left">
                <ChevronRight className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                <span className={`font-semibold truncate ${actives === 0 ? 'text-slate-400' : 'text-slate-900'}`}>{k}</span>
                <span className="text-xs text-slate-500 shrink-0">{pairs.join(' · ')}</span>
              </button>
              <span className="flex items-center gap-2 shrink-0">
                {dups > 0 && (
                  <span title="Études aux critères STRICTEMENT identiques dans ce groupe" className="text-[11px] font-medium text-red-700 bg-red-50 border border-red-200 rounded-full px-2 py-0.5">
                    {dups} doublon{dups > 1 ? 's' : ''}
                  </span>
                )}
                {covPending ? (
                  <span title="Vérification de la couverture URL…" className="w-3 h-3 rounded-full border-2 border-slate-300 border-t-brand-ocean animate-spin" />
                ) : covGaps > 0 ? (
                  <span title="Couverture URL incomplète sur certaines études"><AlertTriangle className="w-4 h-4 text-amber-500" /></span>
                ) : (
                  <span title="Couverture URL complète sur tout le groupe"><CheckCircle2 className="w-4 h-4 text-emerald-500" /></span>
                )}
                <span className="text-xs text-slate-500">
                  {list.length} étude{list.length > 1 ? 's' : ''}{actives < list.length ? ` · ${list.length - actives} en pause` : ''}
                </span>
                {/* Renommer la catégorie = corriger marque + modèle des études du groupe. */}
                <button
                  onClick={(e) => { e.stopPropagation(); setRename({ key: k, ids: list.map((s) => s.id), brand: list[0].brand, model: list[0].model ?? '', busy: false, error: null }); }}
                  title="Renommer la catégorie (marque et modèle de toutes les études du groupe)"
                  className="p-1 rounded-lg text-slate-400 hover:text-brand-ocean hover:bg-blue-50"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                {/* Bascule du GROUPE pour le prochain passage (18/09) : tout en pause ↔ tout actif. */}
                <button
                  onClick={async (e) => { e.stopPropagation(); const err = await setDailySearchesActive(list.map((s) => s.id), actives === 0); if (err) window.alert(err); onChanged(); }}
                  title={actives === 0 ? 'Réactiver toutes les études du groupe' : 'Mettre en pause toutes les études du groupe (aucun scrape au prochain passage)'}
                  className={`flex items-center gap-1 text-[11px] px-2 py-1 rounded-full border ${actives === 0 ? 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-emerald-50 hover:text-emerald-700' : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-slate-100 hover:text-slate-600'}`}
                >
                  {actives === 0 ? <><Play className="w-3 h-3" /> en pause</> : <><Pause className="w-3 h-3" /> {actives === list.length ? 'actif' : `${actives}/${list.length} actives`}</>}
                </button>
              </span>
            </div>
            {isOpen && (
              <div className="grid md:grid-cols-2 gap-3 p-3 pt-0 border-t border-slate-100">
                {list.map((s) => (
                  <div key={s.id} className={dupIds.has(s.id) ? 'rounded-xl ring-2 ring-red-300' : undefined}>
                    {dupIds.has(s.id) && (
                      <p className="text-[11px] text-red-700 px-3 pt-1.5">Doublon : mêmes critères qu'une autre étude — garde l'une, supprime l'autre.</p>
                    )}
                    <SearchCard
                      s={s}
                      gaps={coverage[s.id] ?? null}
                      onEdit={() => onEdit(s)}
                      onDuplicate={() => onDuplicate(s)}
                      onChanged={onChanged}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function SearchCard({ s, gaps, onEdit, onDuplicate, onChanged }: {
  s: DailySearch;
  gaps: UrlGap[] | null; // null = vérification en cours
  onEdit: () => void;
  onDuplicate: () => void;
  onChanged: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const [showGaps, setShowGaps] = useState(false);
  // Liens de l'étude EN DIRECT (demande Channing 03/09) : vérifier les URLs
  // par site sans attendre des résultats — chargées au premier dépliage.
  const [showLinks, setShowLinks] = useState(false);
  const [links, setLinks] = useState<StudyUrl[] | null | undefined>(undefined);
  // Badge de confiance (brique 5, GO 03/09) : pire label parmi les sites des
  // deux pays de l'étude — une seule lecture partagée entre toutes les cartes.
  const [conf, setConf] = useState<ConfidenceRow[]>([]);
  useEffect(() => {
    confidenceOnce().then((m) => {
      const b = s.brand.toUpperCase(); const mo = (s.model ?? '').toUpperCase();
      setConf([...m.values()].filter((r) => r.brand === b && r.model === mo && (r.country === s.source_country || r.country === s.target_country)));
    });
  }, [s.brand, s.model, s.source_country, s.target_country]);
  const worst = conf.length ? conf.reduce((w, r) => (r.score < w.score ? r : w)) : null;
  const toggleLinks = () => {
    const willOpen = !showLinks;
    setShowLinks(willOpen);
    if (willOpen && links === undefined) {
      setLinks(null);
      void listStudyUrls(s).then(setLinks);
    }
  };
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menu]);

  // Navigation interne sans rechargement (étage 3) — App écoute pushState.
  const navigateTo = (path: string) => {
    window.history.pushState({}, '', path);
  };

  return (
    <div className={`bg-white rounded-xl border shadow-sm p-4 ${s.active ? 'border-slate-200' : 'border-slate-200 opacity-60'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="font-semibold text-slate-900 truncate">
              {s.label || `${s.brand} ${s.model}`.trim()}
            </p>
            {gaps === null && (
              <span title="Vérification de la couverture URL…" className="w-3 h-3 rounded-full border-2 border-slate-300 border-t-brand-ocean animate-spin shrink-0" />
            )}
            {gaps && gaps.length === 0 && (
              <span title="Couverture complète : URL générable sur tous les sites des deux pays" className="shrink-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </span>
            )}
            {worst && (
              <span
                title={conf.map((r) => `${r.site} ${r.country} : ${r.score}/100 (${CONFIDENCE_LABEL[r.label]})`).join('\n')}
                className={`text-[10px] font-medium rounded-full px-1.5 py-0.5 border shrink-0 ${worst.label === 'fiable' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : worst.label === 'a_surveiller' ? 'bg-amber-50 border-amber-200 text-amber-700' : 'bg-rose-50 border-rose-200 text-rose-700'}`}
              >
                {(() => {
                  // Le badge NOMME le maillon faible (constat Sportage 05/09 :
                  // « douteux · 6 sites » quand un seul l'était).
                  const weak = conf.filter((r) => r.label === worst.label);
                  if (weak.length === conf.length) return `${CONFIDENCE_LABEL[worst.label]} · ${conf.length} site${conf.length > 1 ? 's' : ''}`;
                  const names = weak.map((r) => `${SITE_STYLE[r.site]?.label ?? r.site} ${r.country}`).join(', ');
                  return `${CONFIDENCE_LABEL[worst.label]} : ${names} · ${conf.length - weak.length} ok`;
                })()}
              </span>
            )}
            {gaps && gaps.length > 0 && (
              <button
                title="Couverture incomplète — voir le détail"
                onClick={() => setShowGaps(!showGaps)}
                className="p-1 rounded-lg text-amber-500 hover:bg-amber-50 shrink-0"
              >
                <AlertTriangle className="w-4 h-4" />
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {flagOf(s.source_country)} → {flagOf(s.target_country)} · {s.brand}{s.model ? ` ${s.model}` : ''}
            {s.year_min || s.year_max ? ` · ${s.year_min ?? '…'}–${s.year_max ?? '…'}` : ''}
            {s.fuel ? ` · ${FUELS.find((f) => f.value === s.fuel)?.label ?? s.fuel}` : ''}
            {s.gearbox ? ` · ${GEARBOXES.find((g) => g.value === s.gearbox)?.label ?? s.gearbox}` : ''}
            {s.vehicle_type ? ` · ${bodyLabel(s.vehicle_type)}` : ''}
            {s.power_min != null ? ` · ≥ ${s.power_min} ch` : ''}
            {s.trim ? ` · « ${s.trim} »` : ''}
            {s.trim_target ? ` ≈ « ${s.trim_target} » (${s.target_country})` : ''}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Écart visé {s.price_gap_min.toLocaleString('fr-FR')}–{s.price_gap_max.toLocaleString('fr-FR')} € · scrape {String(s.run_hour).padStart(2, '0')} h 00
            {s.last_run_at ? ` · dernier passage ${new Date(s.last_run_at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ' · jamais lancé'}
            {!s.active ? ' · en pause' : ''}
          </p>
        </div>
        <div className="relative shrink-0 flex items-center gap-1" ref={menuRef}>
          {/* Bascule VISIBLE (18/09) : active ↔ en pause pour le prochain passage — plus besoin d'ouvrir le menu ⋮. */}
          <button
            onClick={async () => { const err = await setDailySearchesActive([s.id], !s.active); if (err) window.alert(err); onChanged(); }}
            title={s.active ? 'Mettre en pause : plus scrapée au passage quotidien (aucun coût Zyte), résultats conservés' : 'Réactiver pour le prochain passage'}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs border ${s.active ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-slate-100 hover:text-slate-600 hover:border-slate-200' : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200'}`}
          >
            {s.active ? <><Pause className="w-3 h-3" /> Active</> : <><Play className="w-3 h-3" /> En pause</>}
          </button>
          <button
            onClick={toggleLinks}
            title="Voir les liens de l'étude (source et cible, par site)"
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs ${showLinks ? 'bg-blue-50 text-brand-ocean' : 'text-slate-500 hover:bg-slate-100'}`}
          >
            <ExternalLink className="w-3.5 h-3.5" /> Liens
          </button>
          <button onClick={() => setMenu(!menu)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100">
            <MoreVertical className="w-4 h-4" />
          </button>
          {menu && (
            // Mobile : feuille ancrée en bas d'écran — uniquement des ajouts max-md: (inertes sur PC).
            <div className="absolute right-0 top-8 z-20 bg-white border border-slate-200 rounded-xl shadow-lg py-1 w-48 text-sm max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:w-auto max-md:z-50 max-md:rounded-t-2xl max-md:rounded-b-none max-md:shadow-2xl max-md:max-h-[70vh] max-md:overflow-y-auto max-md:py-2">
              {/* Test / urgence : le worker sonde le drapeau toutes les 30 s
                  et lance l'étude même en pause, hors heure programmée. */}
              <button
                onClick={async () => {
                  setMenu(false);
                  const err = await forceRunDailySearch(s.id);
                  window.alert(err
                    ? `Lancement impossible : ${err}`
                    : `Étude « ${s.label || s.brand} » lancée — le worker la prend sous 30 s, résultats dans l'onglet Résultats (recharge la page dans ~2 min).`);
                }}
                className="w-full text-left px-4 py-2 max-md:py-3 hover:bg-slate-50 text-emerald-700 font-medium"
              >
                Lancer maintenant
              </button>
              <button
                onClick={async () => { setMenu(false); await saveDailySearch({ ...s, active: !s.active }); onChanged(); }}
                className="w-full text-left px-4 py-2 max-md:py-3 hover:bg-slate-50 text-slate-700"
              >
                {s.active ? 'Mettre en pause' : 'Réactiver'}
              </button>
              <button onClick={() => { setMenu(false); onEdit(); }} className="w-full text-left px-4 py-2 max-md:py-3 hover:bg-slate-50 text-slate-700">
                Modifier
              </button>
              <button onClick={() => { setMenu(false); onDuplicate(); }} className="w-full text-left px-4 py-2 max-md:py-3 hover:bg-slate-50 text-slate-700">
                Dupliquer
              </button>
              <button
                onClick={async () => {
                  setMenu(false);
                  if (confirm(`Supprimer l'étude « ${s.label || s.brand} » ?`)) { await deleteDailySearch(s.id); onChanged(); }
                }}
                className="w-full text-left px-4 py-2 max-md:py-3 hover:bg-slate-50 text-red-600"
              >
                Supprimer
              </button>
            </div>
          )}
        </div>
      </div>

      {showLinks && (
        <div className="mt-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
          {links === null || links === undefined ? (
            <p className="text-xs text-slate-400">Génération des liens…</p>
          ) : (
            <div className="grid md:grid-cols-2 gap-3">
              {(['source', 'cible'] as const).map((side) => {
                const rows = links.filter((l) => l.side === side);
                const country = side === 'source' ? s.source_country : s.target_country;
                return (
                  <div key={side}>
                    <p className="text-xs font-medium text-slate-700 mb-1">
                      {flagOf(country)} {side === 'source' ? 'Source' : 'Cible'} · {country} — {side === 'source' ? 'la recherche quotidienne' : 'les données de comparaison'}
                    </p>
                    <ul className="space-y-0.5">
                      {rows.map((l) => (
                        <li key={`${l.side}|${l.site}`} className="text-xs flex items-center gap-1.5 min-w-0">
                          <span className="text-slate-500 w-28 shrink-0 truncate">{l.site}</span>
                          {l.url
                            ? <a href={l.url} target="_blank" rel="noreferrer" className="text-brand-ocean hover:underline truncate">{l.url.replace(/^https?:\/\/(www\.)?/, '')}</a>
                            : <span className="text-amber-700">mapping manquant — l'étude saute ce site</span>}
                        </li>
                      ))}
                      {rows.length === 0 && <li className="text-xs text-slate-400">aucun site connu pour ce pays</li>}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
          <p className="text-[11px] text-slate-400 mt-2">Ce sont exactement les URLs que le worker ouvre à chaque passage — ouvre-les pour vérifier les filtres en direct.</p>
        </div>
      )}

      {gaps && gaps.length > 0 && showGaps && (
        <div className="mt-3 bg-amber-50 border border-amber-200 rounded-lg p-3">
          <p className="text-xs font-medium text-amber-800 mb-1.5">
            ADA ne sait pas encore générer l'URL sur {gaps.length} site{gaps.length > 1 ? 's' : ''} — l'étude tournera sur les autres :
          </p>
          <ul className="text-xs text-amber-800 space-y-0.5 mb-2">
            {gaps.map((g) => (
              <li key={`${g.side}|${g.site}`}>
                • {g.site} ({flagOf(g.country)} pays {g.side}) : mapping {s.brand}{s.model ? ` ${s.model}` : ''} manquant
              </li>
            ))}
          </ul>
          <button
            onClick={() => navigateTo('/ingestion')}
            className="text-xs font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-lg px-3 py-1.5 transition-colors"
          >
            Compléter par ingestion →
          </button>
        </div>
      )}
    </div>
  );
}

const inputCls = 'w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-ocean/40';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      {children}
    </div>
  );
}

// ── Onglet Résultats : organisé PAR ÉTUDE, stats en tête ────────────────────

/** Médiane des 6 premières annonces (même règle que le worker). */
function median6(prices: number[]): number | null {
  const sorted = [...prices].sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const cheap = sorted.slice(0, 6);
  return cheap[Math.floor((cheap.length - 1) / 2)];
}

/** « Vérifier une annonce » (09/09) : pourquoi telle annonce est chez l'un et
 *  pas chez l'autre — une URL → chaque étude dit si elle l'a vue, avec quel
 *  statut et quel écart, ou pourquoi elle ne l'a jamais vue (critères). */
function TraceListingBox() {
  const [url, setUrl] = useState('');
  const [rows, setRows] = useState<ListingTrace[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [showUnseen, setShowUnseen] = useState(false);
  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setBusy(true); setErr(null);
    const r = await traceListing(url);
    setBusy(false);
    if (r.error) { setErr(r.error); setRows(null); } else setRows(r.rows);
  };
  const STATUS: Record<string, string> = { inbox: 'à traiter', saved: 'en négociation', dismissed: 'écartée', cleared: 'vidée' };
  const RES: Record<string, string> = { trop_chere: 'trop chère', hors_criteres: 'hors critères', plus_disponible: 'plus disponible', pas_de_deal: 'pas de deal' };
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
      <button onClick={() => setOpen((o) => !o)} className="w-full flex items-center gap-2 px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 rounded-xl">
        <ChevronRight className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-90' : ''}`} />
        <span className="font-medium">Vérifier une annonce</span>
        <span className="text-xs text-slate-400">— colle une URL : chaque étude dit si elle l'a vue, et pourquoi elle est ou non dans la boîte</span>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3">
          <form onSubmit={run} className="flex gap-2">
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.lacentrale.fr/auto-occasion-annonce-….html" className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-ocean/40" />
            <button type="submit" disabled={busy} className="px-3 py-2 rounded-lg bg-brand-ocean hover:bg-brand-encre disabled:opacity-50 text-white text-sm font-medium">{busy ? '…' : 'Tracer'}</button>
          </form>
          {err && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{err}</p>}
          {rows && rows.length === 0 && <p className="text-xs text-slate-500">Aucune étude visible.</p>}
          {rows && rows.length > 0 && rows.filter((r) => r.seen).length === 0 && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">Aucune étude n'a jamais vu cette annonce ({rows.length} étude(s) consultée(s)).</p>
          )}
          {rows && rows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="text-left text-slate-400"><th className="py-1 pr-3">Étude</th><th className="py-1 pr-3">Compte</th><th className="py-1 pr-3" title="Vue par l'ÉTUDE lors de ses passages — pas par la personne">Vue par l'étude ?</th><th className="py-1 pr-3">Statut</th><th className="py-1 pr-3">Prix · médiane · écart</th><th className="py-1 pr-3">Critères</th><th className="py-1">Dernier passage</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.filter((r) => r.seen || showUnseen).map((r) => {
                    const gapOk = r.price_gap != null && r.price_gap >= r.price_gap_min && r.price_gap <= r.price_gap_max;
                    return (
                      <tr key={r.search_id} className={r.seen ? '' : 'text-slate-400'}>
                        <td className="py-1.5 pr-3 font-medium text-slate-800">{r.search_label || `${r.brand} ${r.model}`}{!r.active && <span className="ml-1 text-[10px] text-slate-400">(en pause)</span>}</td>
                        <td className="py-1.5 pr-3">{r.owner_name}</td>
                        <td className="py-1.5 pr-3">{r.seen ? <span className="text-emerald-700 font-medium">oui</span> : 'jamais'}</td>
                        <td className="py-1.5 pr-3">{r.seen ? <>{STATUS[r.status ?? ''] ?? r.status}{r.resolution ? ` · ${RES[r.resolution] ?? r.resolution}` : r.status === 'dismissed' && r.target_median == null ? ' · médiane cible inconnue, jamais montrée' : r.status === 'dismissed' ? ' · hors écart, jamais montrée' : ''}{r.kind === 'price_drop' ? ' · baisse' : ''}</> : '—'}</td>
                        <td className="py-1.5 pr-3">{r.seen ? <>{fmtEur(r.price)}{r.previous_price != null ? ` (avant ${fmtEur(r.previous_price)})` : ''} · {r.target_median != null ? fmtEur(r.target_median) : 'médiane inconnue'} · <span className={gapOk ? 'text-emerald-700' : 'text-amber-700'}>{r.price_gap != null ? `${r.price_gap.toLocaleString('fr-FR')} €` : '—'}{r.price_gap != null && !gapOk ? ` hors [${r.price_gap_min.toLocaleString('fr-FR')}–${r.price_gap_max.toLocaleString('fr-FR')}]` : ''}</span></> : '—'}</td>
                        <td className="py-1.5 pr-3">{[r.year_min || r.year_max ? `années ${r.year_min ?? '…'}–${r.year_max ?? '…'}` : 'toutes années', r.mileage_min != null ? `≥ ${r.mileage_min.toLocaleString('fr-FR')} km` : null, r.mileage_max != null ? `≤ ${r.mileage_max.toLocaleString('fr-FR')} km` : null, r.trim ? `« ${r.trim} »` : null, `écart ${r.price_gap_min.toLocaleString('fr-FR')}–${r.price_gap_max.toLocaleString('fr-FR')} €`].filter(Boolean).join(' · ')}</td>
                        <td className="py-1.5">{r.seen && r.last_seen_at ? `vue le ${new Date(r.last_seen_at).toLocaleDateString('fr-FR')}` : r.last_run_at ? `étude passée le ${new Date(r.last_run_at).toLocaleDateString('fr-FR')}` : 'jamais passée'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {rows.some((r) => !r.seen) && (
                <button onClick={() => setShowUnseen((v) => !v)} className="text-[11px] text-brand-ocean hover:underline mt-2">
                  {showUnseen ? 'Masquer' : 'Afficher'} les {rows.filter((r) => !r.seen).length} étude(s) qui ne l'ont jamais vue
                </button>
              )}
              <p className="text-[11px] text-slate-400 mt-2">« Jamais » avec des critères compatibles = l'annonce n'était pas dans les pages scrapées de l'étude (tri prix croissant, 3 à 5 pages) ou son URL diffère selon le site. « Écartée » sans motif = mémorisée par l'étude mais JAMAIS montrée à la personne : hors écart de prix, ou médiane cible inconnue (le marché cible n'a pas donné de prix — élargis les critères cibles) ; une baisse réelle ou une médiane retrouvée la ramènera.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ResultsTab({ onTaken }: { onTaken: () => void }) {
  // Leads partagés par un collègue (29/10) : comptés pour l'état vide, affichés en tête.
  const [leadCount, setLeadCount] = useState<number | null>(null);
  const [watchLeadCount, setWatchLeadCount] = useState<number | null>(null);
  const [hits, setHits] = useState<DailyHit[]>([]);
  const [searches, setSearches] = useState<DailySearch[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  // Liens d'étude par recherche (vérification humaine) — chargés à l'ouverture.
  const [urls, setUrls] = useState<Record<string, StudyUrl[] | null>>({});

  const toggle = (s: DailySearch) => {
    const willOpen = !(open[s.id] ?? false);
    setOpen((o) => ({ ...o, [s.id]: willOpen }));
    if (willOpen && urls[s.id] === undefined) {
      setUrls((u) => ({ ...u, [s.id]: null }));
      void listStudyUrls(s).then((list) => setUrls((u) => ({ ...u, [s.id]: list })));
    }
  };

  const reload = () => {
    Promise.all([listAllHits(), listDailySearches()])
      .then(([h, s]) => { setHits(h); setSearches(s); })
      .finally(() => setLoading(false));
  };
  useEffect(reload, []);

  // Commutateur à deux positions (retour Channing 29/07 — un switch, pas une
  // case) : « À traiter » OU « Sans résultat » (vérification des marchés),
  // jamais les deux mélangés.
  const [mode, setMode] = useState<'feed' | 'empty'>('feed');

  const allGroups = useMemo(() => {
    const bySearch = new Map<string, DailyHit[]>();
    for (const h of hits) {
      (bySearch.get(h.search_id) ?? bySearch.set(h.search_id, []).get(h.search_id)!).push(h);
    }
    return searches.map((s) => {
      const all = bySearch.get(s.id) ?? [];
      // Le FEED = uniquement les annonces À TRAITER (inbox, dans l'écart).
      // Les validées vivent en Négociations (règle 29/07 : jamais re-montrées),
      // les hors-écart automatiques restent invisibles (mémoire de dédup),
      // les traitées à motif vivent aux Archives. Le non-traité S'ACCUMULE de
      // jour en jour — rien n'est écrasé. Tri PRIX CROISSANT (règle maison).
      // « À traiter » = la définition PARTAGÉE avec l'accueil (inboxToProcess) :
      // en boîte et conforme aux critères actuels de l'étude. Les deux pages
      // affichent forcément le même nombre.
      const list = inboxToProcess(all, [s])
        .sort((a, b) => (a.price ?? Number.MAX_SAFE_INTEGER) - (b.price ?? Number.MAX_SAFE_INTEGER));
      const prices = list.map((h) => h.price).filter((p): p is number => p != null);
      const latest = list.find((h) => h.target_median != null);
      return {
        search: s,
        list,
        stats: {
          count: list.length,
          fresh: list.filter((h) => h.kind === 'new').length,
          drops: list.filter((h) => h.kind === 'price_drop').length,
          // Annonces VUES par le scrape mais hors écart : la preuve qu'un
          // zéro vient du marché, pas d'un scrape en panne.
          outOfRange: all.filter((h) => h.status === 'dismissed' && !h.resolution).length,
          medianSource: median6(prices),
          medianTarget: latest?.target_median ?? null,
        },
      };
    });
  }, [hits, searches]);

  const groups = useMemo(
    () => allGroups.filter((g) => (mode === 'empty' ? g.list.length === 0 : g.list.length > 0)),
    [allGroups, mode],
  );
  const feedCount = allGroups.filter((g) => g.list.length > 0).length;
  const emptyCount = allGroups.length - feedCount;

  // Les annonces traitées à la main vivent dans l'ONGLET Archives — plus de
  // section en doublon ici (retour Channing 30/07).
  if (loading) return <p className="text-sm text-slate-400 py-8 text-center">Chargement…</p>;
  if (searches.length === 0) {
    return (
      <div className="space-y-4">
        <WatchLeadsSection onTaken={onTaken} onCount={setWatchLeadCount} />
        <LeadsSection onTaken={onTaken} onCount={setLeadCount} />
        {leadCount === 0 && watchLeadCount === 0 && (
          <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center text-slate-500 text-sm">
            Rien pour l'instant — les annonces trouvées par les études quotidiennes (les tiennes, et celles que ton manager partage) apparaîtront ici, organisées par étude.
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <WatchLeadsSection onTaken={onTaken} onCount={setWatchLeadCount} />
      <LeadsSection onTaken={onTaken} onCount={setLeadCount} />
      <TraceListingBox />
      <div className="flex justify-end">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium shadow-sm">
          <button
            onClick={() => setMode('feed')}
            className={`px-3 py-1.5 rounded-md transition-colors ${mode === 'feed' ? 'bg-brand-ocean text-white' : 'text-slate-600 hover:text-slate-900'}`}
          >
            À traiter · {feedCount}
          </button>
          <button
            onClick={() => setMode('empty')}
            className={`px-3 py-1.5 rounded-md transition-colors ${mode === 'empty' ? 'bg-brand-ocean text-white' : 'text-slate-600 hover:text-slate-900'}`}
          >
            Sans résultat · {emptyCount}
          </button>
        </div>
      </div>
      {groups.length === 0 && (
        <div className="bg-white rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500 text-sm">
          {mode === 'feed' ? 'Aucune annonce à traiter — tout est à jour.' : 'Aucune étude sans résultat — tout a trouvé.'}
        </div>
      )}
      {groups.map(({ search: s, list, stats }) => {
        const name = s.label || `${s.brand} ${s.model}`.trim();
        const spread = stats.medianTarget != null && stats.medianSource != null
          ? stats.medianTarget - stats.medianSource : null;
        const isOpen = open[s.id] ?? false;
        return (
          <div key={s.id} className="bg-white rounded-xl border border-slate-200 shadow-sm">
            {/* PAS d'overflow-hidden sur la carte : il rognait le panneau du
                menu ⋯ (constat 28/07) — l'arrondi est porté par le bouton. */}
            <div className="flex items-center pr-2">
              <button
                onClick={() => toggle(s)}
                className="flex-1 min-w-0 flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 transition-colors rounded-t-xl"
              >
                <span className={`transition-transform text-slate-400 ${isOpen ? 'rotate-90' : ''}`}>▸</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900 truncate">{name}</p>
                  <p className="text-xs text-slate-500">
                    {flagOf(s.source_country)} → {flagOf(s.target_country)}
                    {stats.count > 0 ? (
                      <> · {stats.count} annonce{stats.count > 1 ? 's' : ''} à traiter
                        {stats.drops > 0 ? ` · ${stats.drops} baisse${stats.drops > 1 ? 's' : ''}` : ''}</>
                    ) : (
                      // Étude sans résultat : le compteur hors-écart prouve que
                      // le scrape a bien vu le marché — ouvrir pour les liens.
                      <> · aucune annonce dans l'écart
                        {stats.outOfRange > 0
                          ? ` · ${stats.outOfRange} vue${stats.outOfRange > 1 ? 's' : ''} hors écart (scrape OK)`
                          : ' · rien vu au scrape — vérifier les liens ci-dessous'}</>
                    )}
                    {/* Fraîcheur de l'analyse : sans elle, un lancement forcé
                        qui range tout en « hors écart » semblait n'avoir
                        jamais tourné (constat 01/08 — le forçage avait pris
                        3 s, mais rien ne le montrait). */}
                    {s.last_run_at
                      ? ` · analysé le ${new Date(s.last_run_at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`
                      : ' · jamais analysé'}
                  </p>
                </div>
                {spread != null && (
                  <span className={`text-sm font-semibold shrink-0 ${spread > 0 ? 'text-emerald-600' : 'text-slate-500'}`}>
                    {spread > 0 ? '+' : ''}{spread.toLocaleString('fr-FR')} € d'écart médian
                  </span>
                )}
              </button>
              <ResultsGroupMenu search={s} name={name} onChanged={reload} />
            </div>

            {isOpen && (
              <>
                {/* Tableau des données importantes de l'étude */}
                <div className="px-4 pb-3">
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50">
                        <tr className="text-left text-xs text-slate-500">
                          <th className="py-2 px-3">Médiane source ({flagOf(s.source_country)})</th>
                          <th className="py-2 px-3">Médiane cible ({flagOf(s.target_country)})</th>
                          <th className="py-2 px-3">Écart médian</th>
                          <th className="py-2 px-3">Annonces trouvées</th>
                          <th className="py-2 px-3">À traiter</th>
                          <th className="py-2 px-3">Baisses</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="text-slate-800">
                          <td className="py-2 px-3 font-semibold">{fmtEur(stats.medianSource)}</td>
                          <td className="py-2 px-3 font-semibold">{fmtEur(stats.medianTarget)}</td>
                          <td className={`py-2 px-3 font-semibold ${spread != null && spread > 0 ? 'text-emerald-600' : ''}`}>
                            {spread != null ? `${spread > 0 ? '+' : ''}${spread.toLocaleString('fr-FR')} €` : '—'}
                          </td>
                          <td className="py-2 px-3 tabular-nums">{stats.count}</td>
                          <td className="py-2 px-3 tabular-nums">{stats.fresh}</td>
                          <td className="py-2 px-3 tabular-nums">{stats.drops}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    Médianes calculées sur les 6 premières annonces (prix croissant). Chaque annonce ci-dessous affiche son écart à la médiane cible.
                  </p>

                  {/* Liens de l'étude — les URLs exactes que le worker utilise, à vérifier d'un clic. */}
                  <div className="mt-2 flex items-center gap-1.5 flex-wrap text-xs">
                    <span className="text-slate-500 font-medium">Liens de l'étude :</span>
                    {urls[s.id] === null || urls[s.id] === undefined
                      ? <span className="text-slate-400">génération…</span>
                      : (urls[s.id] ?? []).map((u) => (
                        u.url
                          ? <a
                              key={`${u.side}|${u.site}`}
                              href={u.url}
                              target="_blank"
                              rel="noreferrer"
                              title={`${u.side === 'source' ? 'Pays source' : 'Pays cible'} — ${u.url}`}
                              className="inline-flex items-center gap-1 border border-slate-200 rounded-full pl-1 pr-2 py-0.5 hover:border-brand-ocean hover:bg-blue-50 transition-colors"
                            >
                              <SiteBadge site={u.site} />
                              <ExternalLink className="w-3 h-3 text-slate-400" />
                            </a>
                          : <span key={`${u.side}|${u.site}`} title="URL non générable — mapping manquant" className="inline-flex items-center gap-1 border border-amber-200 bg-amber-50 rounded-full pl-1 pr-2 py-0.5 opacity-70">
                              <SiteBadge site={u.site} />
                              <AlertTriangle className="w-3 h-3 text-amber-500" />
                            </span>
                      ))}
                  </div>
                </div>
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {list.map((h) => <HitRow key={h.id} hit={h} search={s} onChanged={reload} />)}
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * LEADS DE L'ORGANISATION (29/10, Channing : deux agences de prospection signées ; 29/10 soir : « pas
 * d'onglet à part, c'est l'onglet Résultats, pour la prospection aussi »). Les annonces « à traiter »
 * des études PARTAGÉES d'un collègue (celles que le manager a cochées), vues par tous les commerciaux de
 * l'organisation, groupées par étude, prix croissant. « Prendre en négociation » : le lead passe à mon
 * nom et disparaît pour tout le monde — pas de doublon, le tri est fait. Rien d'autre ne se décide ici
 * (pas d'écart, pas de « traitée ») : seule la prise retire un lead. Mes propres études partagées ne
 * sont pas répétées ici : elles vivent dans mes groupes de Résultats, avec leur menu complet. Relu
 * toutes les 60 s et au retour sur la page.
 */
function LeadsSection({ onTaken, onCount }: { onTaken: () => void; onCount: (n: number) => void }) {
  const { userId } = useAuth();
  const [leads, setLeads] = useState<SharedLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const reload = () => {
    listSharedLeads()
      .then((l) => { const mine = l.filter((x) => x.search.user_id !== userId); setLeads(mine); onCount(mine.length); setError(null); })
      .catch((e) => { const m = e instanceof Error ? e.message : String(e); setError(/SQL du 29\/10/.test(m) ? null : m); })
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    reload();
    const t = setInterval(reload, 60_000);
    window.addEventListener('focus', reload);
    return () => { clearInterval(t); window.removeEventListener('focus', reload); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);
  const groups = useMemo(() => {
    const by = new Map<string, { search: SharedLead['search']; list: SharedLead[] }>();
    for (const l of leads) (by.get(l.search.id) ?? by.set(l.search.id, { search: l.search, list: [] }).get(l.search.id)!).list.push(l);
    return [...by.values()].map((g) => ({ ...g, list: g.list.sort((a, b) => (a.price ?? Number.MAX_SAFE_INTEGER) - (b.price ?? Number.MAX_SAFE_INTEGER)) }))
      .sort((a, b) => (a.search.label || `${a.search.brand} ${a.search.model}`).localeCompare(b.search.label || `${b.search.brand} ${b.search.model}`));
  }, [leads]);
  const take = async (l: SharedLead) => {
    setBusy(l.id);
    const err = await takeSharedLead(l);
    setBusy(null);
    if (err) { setError(err); reload(); return; }
    setLeads((cur) => cur.filter((x) => x.id !== l.id));
    onTaken();
  };
  if (loading || (groups.length === 0 && !error)) return null;
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-sm font-semibold text-slate-700">Leads de l'organisation</h2>
        <p className="text-xs text-slate-500">Les annonces trouvées par les études partagées de ton manager, pour toute l'équipe. Celui qui prend un lead le fait disparaître pour les autres.</p>
      </div>
      {error && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{error}</p>}
      {groups.map(({ search: s, list }) => {
        const name = s.label || `${s.brand} ${s.model}`.trim();
        return (
          <div key={s.id} className="bg-white rounded-xl border border-slate-200 shadow-sm">
            <div className="px-4 py-3 border-b border-slate-100">
              <p className="font-semibold text-slate-900">{name}</p>
              <p className="text-xs text-slate-500">{flagOf(s.source_country)} → {flagOf(s.target_country)} · {list.length} lead{list.length > 1 ? 's' : ''} à prendre{s.user_id === userId ? ' · mon étude' : ''}</p>
            </div>
            <div className="divide-y divide-slate-100">
              {list.map((l) => {
                const fallback = /gaspedaal/i.test(l.listing_url) ? gaspedaalSearchFallback({ brand: s.brand, model: s.model, fuel: l.fuel || s.fuel, year: l.year, mileage: l.mileage, url: l.listing_url }) : null;
                const drop = l.kind === 'price_drop' && l.previous_price != null && l.price != null ? l.previous_price - l.price : null;
                return (
                  <div key={l.id} className="flex items-center gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {l.listing_url?.startsWith('http')
                          ? <ListingLink href={l.listing_url} fallback={fallback} className="font-medium text-slate-900 hover:text-blue-600 hover:underline truncate">{l.title || l.listing_url}</ListingLink>
                          : <span className="font-medium text-slate-900 truncate">{l.title || '(annonce)'}</span>}
                        {drop != null && <span className="inline-flex items-center gap-0.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5 shrink-0"><ArrowDownRight className="w-3 h-3" /> −{drop.toLocaleString('fr-FR')} €</span>}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 truncate flex items-center gap-1.5">
                        <span>{flagOf(l.source_country)}</span>
                        <SiteBadge site={l.site} />
                        <span>{l.year ?? '—'} · {l.mileage != null ? `${l.mileage.toLocaleString('fr-FR')} km` : '—'}{l.price_gap != null ? ` · écart cible ${l.price_gap >= 0 ? '+' : ''}${l.price_gap.toLocaleString('fr-FR')} €` : ''}</span>
                      </p>
                    </div>
                    <span className="font-semibold text-slate-900 shrink-0">{fmtEur(l.price)}</span>
                    {l.listing_url?.startsWith('http') && (
                      <ListingLink href={l.listing_url} fallback={fallback} title="Ouvrir l'annonce" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 shrink-0"><ExternalLink className="w-4 h-4" /></ListingLink>
                    )}
                    <button
                      onClick={() => void take(l)}
                      disabled={busy === l.id}
                      className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium bg-brand-ocean hover:bg-brand-encre text-white transition-colors disabled:opacity-50"
                    >
                      {busy === l.id ? '…' : 'Prendre en négociation'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Onglet Archives — UNIQUEMENT les annonces traitées (retour Channing 30/07 :
 * ni doublon avec la section des Résultats, ni bloc « Results » de l'ancien
 * moteur d'études, qui refaisait doublon avec l'onglet Résultats).
 */
const NEGO_OUTCOME_LABEL: Record<string, string> = { rdv: 'rendez-vous pris', flux: 'remise dans le flux', no_callback: 'ne pas rappeler', deleted: 'supprimée', unavailable: 'plus disponible' };

function ArchivesTab() {
  const { allowedTabs, isAdmin, organisation } = useAuth();
  // Annonces traitées : pour un compte qui a les Résultats (un compte de prospection n'en a pas).
  const hasResults = canSeeTab(allowedTabs, isAdmin, 'wf:resultats');
  const [hits, setHits] = useState<DailyHit[]>([]);
  const [searches, setSearches] = useState<DailySearch[]>([]);
  // Négociations archivées de MON organisation (12/10 soir, Channing : « chaque
  // archive appartient à son organisation ») — les miennes réactivables, celles
  // des collègues en lecture ; jamais celles d'une autre organisation.
  const [negos, setNegos] = useState<OrgArchivedNego[]>([]);
  const [showDeleted, setShowDeleted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const reload = () => {
    Promise.all([
      hasResults ? listAllHits() : Promise.resolve([] as DailyHit[]),
      hasResults ? listDailySearches() : Promise.resolve([] as DailySearch[]),
      listOrganisationArchivedNegotiations(),
    ])
      .then(([h, s, n]) => { setHits(h); setSearches(s); setNegos(n); })
      .finally(() => setLoading(false));
  };
  useEffect(reload, [hasResults]);
  const archived = useMemo(
    () => hits.filter((h) => h.status === 'dismissed' && h.resolution),
    [hits],
  );
  const deletedCount = negos.filter((n) => n.outcome === 'deleted').length;
  const shownNegos = negos.filter((n) => showDeleted || n.outcome !== 'deleted');
  return (
    <div className="space-y-6">
      {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      {loading ? <p className="text-sm text-slate-400 py-4 text-center">Chargement…</p> : (
        <>
          {hasResults && (archived.length === 0
            ? (
              <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center text-slate-500 text-sm">
                Aucune annonce archivée — les annonces marquées « traitée » depuis les Résultats arrivent ici.
              </div>
            )
            : <ArchivedHitsSection archived={archived} searches={searches} defaultOpen />)}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3 px-4 py-3 flex-wrap">
              <MessageSquare className="w-4 h-4 text-slate-400" />
              <span className="font-semibold text-slate-700">Négociations archivées</span>
              <span className="text-xs text-slate-500">
                {organisation} · {negos.length - deletedCount} — rendez-vous pris, remises dans le flux, sans rappel ou plus disponibles ; l'annonce, le numéro et la note restent connus pour repérer les doublons{deletedCount ? ` · ${deletedCount} supprimée${deletedCount > 1 ? 's' : ''}` : ''}
              </span>
              {deletedCount > 0 && (
                <label className="ml-auto flex items-center gap-2 text-xs text-slate-500">
                  <input type="checkbox" checked={showDeleted} onChange={(e) => setShowDeleted(e.target.checked)} /> voir aussi les supprimées
                </label>
              )}
            </div>
            {shownNegos.length === 0 ? (
              <p className="px-4 pb-4 text-xs text-slate-400">Aucune négociation archivée dans ton organisation — elles arrivent ici depuis le menu ⋯ d'une négociation (après l'appel, plus disponible, supprimer).</p>
            ) : (
              <div className="divide-y divide-slate-100 border-t border-slate-100">
                {shownNegos.map((a) => {
                  const note = readNote(a.notes);
                  return (
                    <div key={a.id ?? `${a.owner}|${a.listing_url}|${a.archived_at ?? ''}`} className="flex items-center gap-3 px-4 py-2 text-sm">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {a.listing_url?.startsWith('http')
                            ? <ListingLink href={a.listing_url} className="text-slate-700 hover:text-brand-ocean hover:underline truncate">{a.title}</ListingLink>
                            : <span className="text-slate-700 truncate">{a.title}</span>}
                          <span className={`text-[11px] font-medium rounded-full px-2 py-0.5 border shrink-0 ${a.outcome === 'rdv' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : a.outcome === 'no_callback' ? 'bg-rose-50 text-rose-700 border-rose-200' : a.outcome === 'flux' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                            {(a.outcome && NEGO_OUTCOME_LABEL[a.outcome]) || 'archivée'}
                          </span>
                          <span className="text-[11px] text-slate-400 shrink-0">{a.mine ? 'toi' : a.owner}</span>
                        </div>
                        <p className="text-xs text-slate-500 truncate">
                          {a.archived_at ? `le ${new Date(a.archived_at).toLocaleDateString('fr-FR')}` : ''}{a.phone ? ` · ${fmtPhone(a.phone)}` : ''}{note.text ? ` · note${note.at ? ` ${agoLabel(note.at)}` : ''} : ${note.text.split('\n')[0]}` : ''}
                        </p>
                      </div>
                      {a.id && (
                        <button onClick={async () => { const err = await reactivateNegotiation(a.id!); if (err) setError(err); else reload(); }} title="Le vendeur a rappelé, l'annonce est revenue : la remettre en cours" className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 shrink-0">
                          <RotateCcw className="w-3.5 h-3.5" /> Réactiver
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Archives des annonces traitées (demande Channing 28/07) : triées par
 * marque, modèle puis année. « Trop chère » reviendra d'elle-même dans le
 * feed sur vraie baisse de prix ; « hors critères » est définitif.
 */
function ArchivedHitsSection({ archived, searches, defaultOpen = false }: { archived: DailyHit[]; searches: DailySearch[]; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const groups = useMemo(() => {
    const byId = new Map(searches.map((s) => [s.id, s]));
    const byModel = new Map<string, { brand: string; model: string; hits: DailyHit[] }>();
    for (const h of archived) {
      const s = byId.get(h.search_id);
      const brand = (s?.brand ?? '?').toUpperCase();
      const model = (s?.model ?? '').toUpperCase();
      const key = `${brand}|${model}`;
      (byModel.get(key) ?? byModel.set(key, { brand, model, hits: [] }).get(key)!).hits.push(h);
    }
    return [...byModel.values()]
      .sort((a, b) => a.brand.localeCompare(b.brand) || a.model.localeCompare(b.model))
      .map((g) => ({
        ...g,
        hits: g.hits.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || (a.price ?? 0) - (b.price ?? 0)),
      }));
  }, [archived, searches]);

  if (archived.length === 0) return null;
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
      <button onClick={() => setOpen(!open)} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 transition-colors rounded-xl">
        <span className={`transition-transform text-slate-400 ${open ? 'rotate-90' : ''}`}>▸</span>
        <Archive className="w-4 h-4 text-slate-400" />
        <span className="font-semibold text-slate-700">Archives</span>
        <span className="text-xs text-slate-500">{archived.length} annonce(s) traitée(s) — « trop chère » revient sur baisse, « plus disponible » revient si l'annonce est revue, « hors critères » est définitif</span>
      </button>
      {open && groups.map((g) => (
        <div key={`${g.brand}|${g.model}`} className="border-t border-slate-100">
          <p className="px-4 pt-2.5 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            {g.brand}{g.model ? ` ${g.model}` : ''}
          </p>
          <div className="divide-y divide-slate-50">
            {g.hits.map((h) => (
              <div key={h.id} className="flex items-center gap-3 px-4 py-2">
                <div className="min-w-0 flex-1 flex items-center gap-2">
                  {h.listing_url?.startsWith('http')
                    ? <ListingLink href={h.listing_url} fallback={/gaspedaal/i.test(h.listing_url) ? gaspedaalSearchFallback({ brand: g.brand, model: g.model, fuel: h.fuel, year: h.year, mileage: h.mileage, url: h.listing_url }) : null} className="text-sm text-slate-700 hover:text-blue-600 hover:underline truncate">{h.title || h.listing_url}</ListingLink>
                    : <span className="text-sm text-slate-700 truncate">{h.title || '(annonce)'}</span>}
                  <SiteBadge site={h.site} />
                  <span className="text-xs text-slate-400 shrink-0">{h.year ?? '—'}</span>
                </div>
                <span className="text-sm font-medium text-slate-600 shrink-0">{fmtEur(h.price)}</span>
                <span className={`text-[11px] font-medium rounded-full px-2 py-0.5 border shrink-0 ${
                  h.resolution === 'trop_chere'
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : h.resolution === 'plus_disponible'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}>
                  {h.resolution === 'trop_chere' ? 'trop chère' : h.resolution === 'plus_disponible' ? 'plus disponible' : h.resolution === 'pas_de_deal' ? 'pas de deal' : 'hors critères'}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Ligne annonce — partagée avec la case « Nouvelles annonces » de l'accueil. */
export function HitRow({ hit, search, searchLabel, onChanged, compact }: {
  hit: DailyHit; search?: Pick<DailySearch, 'brand' | 'model' | 'fuel'>; searchLabel?: string; onChanged: () => void; compact?: boolean;
}) {
  const drop = hit.kind === 'price_drop' && hit.previous_price != null && hit.price != null
    ? hit.previous_price - hit.price : null;
  // Gaspedaal (21/10) : le lien de l'annonce ne s'ouvre plus directement → la page de résultats où elle figure.
  const fallback = /gaspedaal/i.test(hit.listing_url) && search ? gaspedaalSearchFallback({ brand: search.brand, model: search.model, fuel: hit.fuel || search.fuel, year: hit.year, mileage: hit.mileage, url: hit.listing_url }) : null;
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {hit.listing_url?.startsWith('http')
            ? <ListingLink href={hit.listing_url} fallback={fallback} className="font-medium text-slate-900 hover:text-blue-600 hover:underline truncate">{hit.title || hit.listing_url}</ListingLink>
            : <span className="font-medium text-slate-900 truncate">{hit.title || '(annonce)'}</span>}
          {drop != null && (
            <span className="inline-flex items-center gap-0.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5 shrink-0">
              <ArrowDownRight className="w-3 h-3" /> −{drop.toLocaleString('fr-FR')} €
            </span>
          )}
        </div>
        <p className="text-xs text-slate-500 mt-0.5 truncate flex items-center gap-1.5">
          <span>{flagOf(hit.source_country)}</span>
          <SiteBadge site={hit.site} />
          <span>
            {hit.year ?? '—'} · {hit.mileage != null ? `${hit.mileage.toLocaleString('fr-FR')} km` : '—'}
            {searchLabel ? ` · ${searchLabel}` : ''}
            {hit.price_gap != null ? ` · écart cible ${hit.price_gap >= 0 ? '+' : ''}${hit.price_gap.toLocaleString('fr-FR')} €` : ''}
          </span>
        </p>
      </div>
      <span className="font-semibold text-slate-900 shrink-0">{fmtEur(hit.price)}</span>
      {hit.status === 'inbox' && (
        <div className="flex items-center gap-1 shrink-0">
          {hit.listing_url?.startsWith('http') && !compact && (
            <ListingLink href={hit.listing_url} fallback={fallback} title="Ouvrir l'annonce" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"><ExternalLink className="w-4 h-4" /></ListingLink>
          )}
          <HitActionsMenu hit={hit} onChanged={onChanged} />
        </div>
      )}
      {hit.status === 'saved' && <span className="text-xs text-emerald-600 font-medium shrink-0">En négociation</span>}
    </div>
  );
}

/**
 * Menu ⋯ d'une annonce (demande Channing 28/07) : Valider → négociations ;
 * Traitée avec motif → archives (« trop chère » revient sur vraie baisse,
 * « hors critères » est définitif).
 */
function HitActionsMenu({ hit, onChanged }: { hit: DailyHit; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const resolve = async (reason: 'trop_chere' | 'hors_criteres' | 'plus_disponible') => {
    setOpen(false);
    await dismissHit(hit.id, reason);
    onChanged();
  };

  return (
    <div className="relative" ref={ref}>
      <button title="Traiter l'annonce" onClick={() => setOpen(!open)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100">
        <MoreVertical className="w-4 h-4" />
      </button>
      {open && (
        <div className="absolute right-0 top-8 z-30 bg-white border border-slate-200 rounded-xl shadow-lg py-1 w-56 text-sm max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:w-auto max-md:z-50 max-md:rounded-t-2xl max-md:rounded-b-none max-md:shadow-2xl max-md:max-h-[70vh] max-md:overflow-y-auto max-md:py-2">
          <button
            onClick={async () => { setOpen(false); await saveHitToNegotiations(hit); onChanged(); }}
            className="w-full text-left px-4 py-2 max-md:py-3 hover:bg-slate-50 text-brand-ocean font-medium"
          >
            Valider → négociations
          </button>
          <button
            onClick={async () => {
              setOpen(false);
              // Contact ASSISTÉ (05/09) : message dans la langue du pays copié,
              // annonce ouverte — l'humain colle et envoie. Jamais automatique.
              const r = await contactSeller({ title: hit.title, country: hit.source_country, url: hit.listing_url });
              if (!r.copied) prompt('Presse-papiers indisponible — copie le message :', r.message);
            }}
            className="w-full text-left px-4 py-2 max-md:py-3 hover:bg-slate-50 text-slate-700"
          >
            Contacter le vendeur <span className="text-xs text-slate-400">(message copié, annonce ouverte)</span>
          </button>
          <button onClick={() => void resolve('trop_chere')} className="w-full text-left px-4 py-2 max-md:py-3 hover:bg-slate-50 text-slate-700">
            Traitée · trop chère <span className="text-xs text-slate-400">(revient si baisse)</span>
          </button>
          <button onClick={() => void resolve('hors_criteres')} className="w-full text-left px-4 py-2 max-md:py-3 hover:bg-slate-50 text-slate-700">
            Traitée · hors critères <span className="text-xs text-slate-400">(définitif)</span>
          </button>
          <button onClick={() => void resolve('plus_disponible')} className="w-full text-left px-4 py-2 max-md:py-3 hover:bg-slate-50 text-slate-700">
            Plus disponible <span className="text-xs text-slate-400">(revient si l'annonce est revue)</span>
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Menu ⋯ d'un groupe de résultats : vider l'affichage de l'étude, avec ou
 * sans la mémoire « déjà vu ». La mémoire = les lignes daily_search_hits
 * elles-mêmes (le scrape déduplique dessus, tous statuts confondus) — les
 * garder en 'cleared' masque sans faire revenir, les supprimer remet à zéro.
 */
function ResultsGroupMenu({ search, name, onChanged }: { search: DailySearch; name: string; onChanged: () => void }) {
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menu]);

  return (
    <div className="relative shrink-0" ref={menuRef}>
      <button onClick={() => setMenu(!menu)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100">
        <MoreVertical className="w-4 h-4" />
      </button>
      {menu && (
        <div className="absolute right-0 top-8 z-20 bg-white border border-slate-200 rounded-xl shadow-lg py-1 w-72 text-sm max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:w-auto max-md:z-50 max-md:rounded-t-2xl max-md:rounded-b-none max-md:shadow-2xl max-md:max-h-[70vh] max-md:overflow-y-auto max-md:py-2">
          <button
            onClick={async () => {
              setMenu(false);
              if (confirm(`Vider les résultats de « ${name} » en GARDANT la mémoire ?\n\nLes annonces déjà apparues ne seront pas re-présentées par les prochains scrapes (sauf baisse de prix).`)) {
                await clearSearchHits(search.id, true);
                onChanged();
              }
            }}
            className="w-full text-left px-4 py-2 max-md:py-3 hover:bg-slate-50 text-slate-700"
          >
            Vider les résultats <span className="text-xs text-slate-500">(garder la mémoire)</span>
          </button>
          <button
            onClick={async () => {
              setMenu(false);
              if (confirm(`Vider les résultats de « ${name} » ET la mémoire ?\n\nLes annonces déjà apparues pourront réapparaître en nouveautés au prochain scrape.`)) {
                await clearSearchHits(search.id, false);
                onChanged();
              }
            }}
            className="w-full text-left px-4 py-2 max-md:py-3 hover:bg-slate-50 text-red-600"
          >
            Vider et oublier <span className="text-xs opacity-70">(tout peut réapparaître)</span>
          </button>
        </div>
      )}
    </div>
  );
}
