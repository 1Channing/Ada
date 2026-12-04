/**
 * ONGLET DIFFUSION D'UNE OFFRE (04/12, Channing : « plutôt qu'un pop-up, un onglet Diffusion directement, avec la
 * possibilité de choisir les clients, les types de clients, les pays… bien trier, UI simple et propre »).
 *
 * En haut, les filtres : marques de l'offre, pays, type de client, niveau de relation, recherche. En dessous, le
 * composeur de la Carte en ligne : la liste des destinataires (cochés, décideur par fiche) et le mail, un e-mail par
 * destinataire dans sa langue, Dana pour réécrire. L'audience vient des fiches qui CHERCHENT une marque de l'offre
 * (src/lib/network/wanted.ts) ; « ne plus écrire » et adresse en erreur écartées ; écrite depuis moins de 5 jours →
 * proposée décochée. Triée par pays puis par nom. Chaque envoi suit dans l'onglet Échanges de la Carte.
 */
import { useEffect, useMemo, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { GroupMailComposer } from './GroupMailModal';
import { loadNetwork, KIND_LABEL, RELATION_LABEL, relationLevelOf, type NetworkContact, type ContactKind } from '../services/network';
import { listCarteExchanges } from '../services/dossierEmails';
import { exchangeSummary, exchangeChip, type ExchangeSummary } from '../lib/network/exchanges';
import { audienceFor, brandsOfVehicles, vehiclesParagraph, RECENT_CONTACT_DAYS, type AudienceEntry } from '../lib/network/wanted';
import { directRecipient } from '../lib/network/recipients';
import { COUNTRY_NAMES } from '../data/cities';
import type { OfferVehicle } from '../lib/offers/parseSupplierFile';

const LEVELS = ['partenaire', 'discussion', 'prospect', 'donnees'] as const;

export function OfferDiffusion({ vehicles }: { vehicles: OfferVehicle[] }) {
  const [contacts, setContacts] = useState<NetworkContact[] | null>(null);
  const [sums, setSums] = useState<Map<string, ExchangeSummary>>(new Map());
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void Promise.all([loadNetwork({ withoutNotes: true }), listCarteExchanges()]).then(([n, ex]) => {
      if (!alive) return;
      if (n.error) setError(n.error);
      setContacts(n.contacts);
      const m = new Map<string, ExchangeSummary>();
      for (const [id, rows] of ex) m.set(id, exchangeSummary(rows));
      setSums(m);
    });
    return () => { alive = false; };
  }, []);

  const offerBrands = useMemo(() => brandsOfVehicles(vehicles), [vehicles]);
  const [brands, setBrands] = useState<Set<string> | null>(null); // null = toutes
  const [countries, setCountries] = useState<Set<string>>(new Set());
  const [kinds, setKinds] = useState<Set<ContactKind>>(new Set());
  const [levels, setLevels] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  useEffect(() => { setBrands(null); }, [offerBrands]);
  const activeBrands = brands ? offerBrands.filter((b) => brands.has(b)) : offerBrands;

  // L'audience de ces marques — DÉCIDEUR NOMMÉ seulement (acheteur VO, responsable VO, manager : jamais une adresse
  // générale, 04/12) —, puis les filtres de l'onglet. Les fiches sans décideur nommé sont comptées, pas listées.
  const all = useMemo(() => (contacts ? audienceFor(contacts, activeBrands, () => true, (id) => sums.get(id)) : []), [contacts, activeBrands, sums]);
  const audience = useMemo<AudienceEntry<NetworkContact>[]>(() => all.filter((a) => !a.excluded && !!directRecipient(a.c)), [all]);
  const excludedCount = useMemo(() => all.filter((a) => a.excluded && !!directRecipient(a.c)).length, [all]);
  const noDecider = useMemo(() => all.filter((a) => !directRecipient(a.c)).length, [all]);
  const q = query.trim().toLowerCase();
  const shown = useMemo(() => audience
    .filter((a) => (countries.size === 0 || countries.has(a.c.country)) && (kinds.size === 0 || kinds.has(a.c.kind)) && (levels.size === 0 || levels.has(relationLevelOf(a.c.relation) ?? 'donnees'))
      && (!q || `${a.c.name} ${a.c.city ?? ''} ${a.c.contact_name ?? ''}`.toLowerCase().includes(q)))
    .sort((x, y) => (COUNTRY_NAMES[x.c.country] ?? x.c.country).localeCompare(COUNTRY_NAMES[y.c.country] ?? y.c.country, 'fr') || x.c.name.localeCompare(y.c.name, 'fr')), [audience, countries, kinds, levels, q]);
  const count = (f: (a: AudienceEntry<NetworkContact>) => boolean) => audience.filter(f).length;
  const countryList = useMemo(() => [...new Set(audience.map((a) => a.c.country))].sort((a, b) => (COUNTRY_NAMES[a] ?? a).localeCompare(COUNTRY_NAMES[b] ?? b, 'fr')), [audience]);
  const kindList = useMemo(() => (Object.keys(KIND_LABEL) as ContactKind[]).filter((k) => audience.some((a) => a.c.kind === k)), [audience]);
  const hints = useMemo(() => new Map(shown.map((a) => { const e = sums.get(a.c.id); return [a.c.id, `cherche ${a.brands.join(', ')}${e && e.state !== 'aucun' ? ` · ${exchangeChip(e)}` : ''}`]; })), [shown, sums]);
  const unchecked = useMemo(() => new Map(shown.filter((a) => a.recent).map((a) => [a.c.id, `écrite il y a moins de ${RECENT_CONTACT_DAYS} jours : décochée, à cocher si tu veux l'inclure`])), [shown]);
  const paragraph = useMemo(() => vehiclesParagraph(vehicles.filter((v) => activeBrands.includes((v.brand ?? '').trim().toUpperCase()))), [vehicles, activeBrands]);
  const shownContacts = useMemo(() => shown.map((a) => a.c), [shown]);
  const toggle = <T,>(set: Set<T>, v: T, put: (s: Set<T>) => void) => { const n = new Set(set); if (n.has(v)) n.delete(v); else n.add(v); put(n); };
  const ON: Record<string, string> = { slate: 'bg-slate-800 text-white border-slate-800', sky: 'bg-sky-700 text-white border-sky-700' };
  const chip = (on: boolean, label: string, n: number | null, onClick: () => void, tone: 'slate' | 'sky' = 'slate') => (
    <button onClick={onClick} className={`text-xs rounded-full px-2.5 py-1 border transition-colors ${on ? ON[tone] : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'}`}>{label}{n != null && <span className="opacity-60 ml-1">{n}</span>}</button>
  );

  if (vehicles.length === 0) return <p className="px-4 py-10 text-sm text-slate-400 text-center">Aucun véhicule retenu : rien à diffuser. Retiens des véhicules dans l'onglet Sélection.</p>;
  if (!contacts) return <p className="px-4 py-10 text-sm text-slate-400 text-center flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Lecture de la Carte…</p>;
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-4 py-3 space-y-3 text-sm">
        <div className="flex items-center gap-3 flex-wrap">
          <h2 className="text-sm font-semibold text-slate-800" title="Seules les fiches avec un décideur nommé (acheteur VO, responsable VO, manager) à son adresse : jamais une adresse générale (info@, verkoop@…). Ajoute la personne sur la fiche pour l'inclure.">À qui diffuser</h2>
          <span className="text-xs text-slate-500">{shown.length} destinataire{shown.length > 1 ? 's' : ''} sur {audience.length} acheteur{audience.length > 1 ? 's' : ''} {activeBrands.join(' / ') || '—'} de la Carte{noDecider ? ` · ${noDecider} sans décideur nommé, hors diffusion` : ''}{excludedCount ? ` · ${excludedCount} écartée${excludedCount > 1 ? 's' : ''} (ne plus écrire, adresse en erreur)` : ''}{unchecked.size ? ` · ${unchecked.size} écrite${unchecked.size > 1 ? 's' : ''} cette semaine, décochée${unchecked.size > 1 ? 's' : ''}` : ''}</span>
          <div className="relative ml-auto">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nom, ville, interlocuteur…" className="pl-7 pr-7 py-1 rounded-lg border border-slate-300 text-xs w-56" />
            {query && <button onClick={() => setQuery('')} className="absolute right-1.5 top-1.5 text-slate-400 hover:text-slate-600"><X className="w-3.5 h-3.5" /></button>}
          </div>
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="grid gap-2 md:grid-cols-[110px_1fr] items-start">
          <span className="text-xs text-slate-500 pt-1">Marques</span>
          <div className="flex flex-wrap gap-1.5">{offerBrands.map((b) => chip(activeBrands.includes(b), b, null, () => { const n = new Set(activeBrands); if (n.has(b)) n.delete(b); else n.add(b); setBrands(n); }, 'sky'))}</div>
          <span className="text-xs text-slate-500 pt-1">Pays</span>
          <div className="flex flex-wrap gap-1.5">{chip(countries.size === 0, 'Tous', audience.length, () => setCountries(new Set()))}{countryList.map((iso) => chip(countries.has(iso), COUNTRY_NAMES[iso] ?? iso, count((a) => a.c.country === iso), () => toggle(countries, iso, setCountries)))}</div>
          <span className="text-xs text-slate-500 pt-1">Type de client</span>
          <div className="flex flex-wrap gap-1.5">{chip(kinds.size === 0, 'Tous', null, () => setKinds(new Set()))}{kindList.map((k) => chip(kinds.has(k), KIND_LABEL[k], count((a) => a.c.kind === k), () => toggle(kinds, k, setKinds)))}</div>
          <span className="text-xs text-slate-500 pt-1">Relation</span>
          <div className="flex flex-wrap gap-1.5">{chip(levels.size === 0, 'Toutes', null, () => setLevels(new Set()))}{LEVELS.map((l) => chip(levels.has(l), RELATION_LABEL[l], count((a) => (relationLevelOf(a.c.relation) ?? 'donnees') === l), () => toggle(levels, l, setLevels)))}</div>
        </div>
      </div>
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col min-w-0">
        <GroupMailComposer embedded contacts={shownContacts} scope={`acheteurs ${activeBrands.join(' / ')} de la Carte`} title={`Diffuser l'offre aux acheteurs ${activeBrands.join(' / ')}`}
          theme="vente" extraParagraph={paragraph} unchecked={unchecked} hints={hints} onClose={() => undefined} />
      </div>
    </div>
  );
}
