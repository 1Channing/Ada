import { useState, useEffect } from 'react';
import { Layout } from './components/Layout';
import { startCampaignWatcher } from './services/campaignRunner';
import { Home } from './pages/Home';
import { Atelier } from './pages/Atelier';
import { logPageVisit, startActivityPulse } from './services/usageLog';
import { AdminHistory } from './pages/AdminHistory';
import { IngestionHistory } from './pages/IngestionHistory';
import { MarketIntelligence } from './pages/MarketIntelligence';
import { Workflow } from './pages/Workflow';
import { Carte } from './pages/Carte';
import { Offres } from './pages/Offres';
import { Agents } from './pages/Agents';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Veille } from './pages/Veille';
import { TruthCenter } from './pages/TruthCenter';
import { Telemetrie } from './pages/Telemetrie';
import { Apprendre } from './pages/Apprendre';
import { Login, ResetPassword } from './pages/Login';
import { Equipe } from './pages/Equipe';
import { MonCompte } from './pages/MonCompte';
import { Demandes } from './pages/Demandes';
import { Statistiques } from './pages/Statistiques';
import { startAuthWatcher, useAuth, ensureProfile } from './services/auth';
import { canSeeTab, canSeeWorkflow, tabKeyOfPageKey } from './lib/appTabs';
import { supabase } from './lib/supabase';
import { loadFxRates } from './services/fxRates';

const originalPushState = window.history.pushState.bind(window.history);
window.history.pushState = function(...args) {
  originalPushState(...args);
  window.dispatchEvent(new Event('locationchange'));
};

function App() {
  const [path, setPath] = useState(window.location.pathname);
  const { ready, userId, recovering } = useAuth();

  // Session : garde d'accès — tout ADA vit derrière la connexion.
  useEffect(() => {
    startAuthWatcher();
    void loadFxRates(); // taux BCE (app_config fx_rates) pour les prix en DKK/SEK/HUF
  }, []);
  useEffect(() => {
    if (userId) void ensureProfile();
  }, [userId]);

  // Campaigns run in the worker; the watcher mirrors the DB state into the
  // store so any page shows live progress (and picks up overnight runs).
  useEffect(() => {
    if (userId) startCampaignWatcher();
  }, [userId]);

  // Journal d'usage : quelles pages servent vraiment au quotidien.
  useEffect(() => {
    void logPageVisit(path);
  }, [path]);
  // Battement de présence : le temps d'activité réel (Télémétrie, 04/09).
  useEffect(() => {
    startActivityPulse();
  }, []);

  useEffect(() => {
    const handleLocationChange = () => {
      setPath(window.location.pathname);
    };

    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('locationchange', handleLocationChange);

    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('locationchange', handleLocationChange);
    };
  }, []);

  // ── Navigation interne + KEEP-ALIVE (étage 3, validé Channing 26/08) ──────
  // Chaque page VISITÉE reste montée et simplement masquée quand une autre
  // est active : revenir sur le MI le retrouve exactement comme on l'a
  // laissé (études, filtres, radar déjà chargés), sans rechargement ni
  // nouvelle lecture serveur. /admin et /etudes sont les anciens noms de
  // /ventes et /workflow — même clé, même instance.
  const pageKeyOf = (p: string): string => {
    // Négociations et Ventes vivent dans le Workflow depuis le 05/09 — les
    // anciens chemins y mènent (l'onglet suit le chemin dans la page).
    if (p === '/admin' || p === '/ventes' || p === '/contacts' || p === '/facturation' || p === '/tresorerie') return 'workflow';
    if (p === '/admin/history') return 'admin-history';
    if (p === '/link-generator') return 'atelier-linkgen';
    if (p === '/ingestion') return 'atelier-ingestion';
    // L'ancien onglet « Apprentissage des sites » (retiré le 01/11) : son travail vit dans le Truth Center.
    if (p === '/apprentissage-sites') return 'truth';
    if (p === '/ingestion/history') return 'ingestion-history';
    if (p === '/market') return 'market';
    if (p === '/etudes' || p === '/workflow') return 'workflow';
    if (p === '/carte') return 'carte';
    if (p === '/offres') return 'offres';
    if (p === '/agents') return 'agents';
    if (p === '/veille') return 'veille';
    if (p === '/verite') return 'truth';
    if (p === '/telemetrie') return 'telemetrie';
    if (p === '/equipe') return 'equipe';
    // Mon compte (26/11) : ouvert par le nom en haut à droite, pour tout compte connecté.
    if (p === '/compte') return 'compte';
    if (p === '/demandes') return 'demandes';
    if (p === '/apprendre') return 'apprendre';
    if (p === '/statistiques') return 'stats';
    return 'home';
  };
  const renderPageFor = (key: string) => {
    switch (key) {
      case 'admin-history': return <AdminHistory />;
      case 'atelier-linkgen': return <Atelier initial="linkgen" />;
      case 'atelier-ingestion': return <Atelier initial="ingestion" />;
      case 'ingestion-history': return <IngestionHistory />;
      case 'market': return <MarketIntelligence />;
      case 'workflow': return <Workflow />;
      case 'carte': return <Carte />;
      case 'offres': return <Offres />;
      case 'agents': return <Agents />;
      case 'veille': return <Veille />;
      case 'truth': return <TruthCenter />;
      case 'telemetrie': return <Telemetrie />;
      case 'equipe': return <Equipe />;
      case 'compte': return <MonCompte />;
      case 'demandes': return <Demandes />;
      case 'apprendre': return <Apprendre />;
      case 'stats': return <Statistiques />;
      default: return <Home />;
    }
  };
  // Onglets par compte (page Équipe) : une page dont l'onglet est retiré à
  // ce compte est remplacée par l'accueil — l'URL tapée à la main comprise.
  const { allowedTabs, isAdmin, isManager, blocked } = useAuth();
  const rawKey = pageKeyOf(path);
  // Le Workflow s'ouvre si l'un de ses cinq onglets est permis ; la page
  // masque elle-même les onglets interdits. Statistiques (12/10 soir) : managers et admins.
  const gateTab = tabKeyOfPageKey(rawKey);
  const workflowOk = canSeeWorkflow(allowedTabs, isAdmin);
  const activeKey = rawKey === 'workflow' ? (workflowOk ? rawKey : 'home')
    : rawKey === 'stats' ? (isManager || isAdmin ? rawKey : 'home')
      // Demandes du site (07/11, puis 13/11) : droit « demandes » sur autorisation explicite, admins compris (gateTab).
      : gateTab && !canSeeTab(allowedTabs, isAdmin, gateTab) ? 'home' : rawKey;
  const [visited, setVisited] = useState<string[]>([activeKey]);
  useEffect(() => {
    setVisited((v) => (v.includes(activeKey) ? v : [...v, activeKey]));
  }, [activeKey]);

  if (!ready) {
    return <div className="min-h-screen bg-slate-50" />;
  }
  // Lien « mot de passe oublié » : l'écran de nouveau MDP passe avant tout
  // (la session de récupération est active — sans ce garde, l'app s'ouvrirait
  // normalement et le lien semblerait n'avoir rien fait).
  if (recovering) {
    return <ResetPassword />;
  }
  if (!userId) {
    return <Login />;
  }
  if (blocked) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-6 text-center space-y-3">
          <h1 className="text-lg font-semibold text-slate-900">Accès suspendu</h1>
          <p className="text-sm text-slate-600">Ton compte a été fermé par un administrateur. Rien n'est perdu : tes études, négociations et ventes restent dans ADA. Rapproche-toi de Channing pour le rétablir.</p>
          <button onClick={() => { void supabase.auth.signOut(); window.location.reload(); }} className="text-sm px-3 py-1.5 rounded-lg bg-slate-900 text-white">Se déconnecter</button>
        </div>
      </div>
    );
  }

  return (
    <Layout>
      {(visited.includes(activeKey) ? visited : [...visited, activeKey]).map((k) => (
        <div key={k} style={{ display: k === activeKey ? undefined : 'none' }}>
          <ErrorBoundary name={k}>{renderPageFor(k)}</ErrorBoundary>
        </div>
      ))}
    </Layout>
  );
}

export default App;
