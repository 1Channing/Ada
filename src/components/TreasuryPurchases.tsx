import { useEffect, useMemo, useRef, useState } from 'react';
import { Upload, Loader2, Trash2, RefreshCw, Send, Check, ExternalLink, Save, Link2 } from 'lucide-react';
import type { BankLineRow, DealLite } from '../services/treasury';
import { useAuth } from '../services/auth';
import { CATEGORY_LABEL, type BankCategory } from '../lib/bankStatements';
import { VAT_REGIMES, STATUS_LABEL, PURCHASE_CATEGORIES, invoiceTotals, matchInvoiceDeal, type PurchaseStatus, type VatRegime } from '../lib/purchaseInvoices';
import {
  listPurchaseInvoices, uploadPurchaseInvoice, updatePurchaseInvoice, rereadPurchaseInvoice, deletePurchaseInvoice, purchaseInvoiceUrl,
  reconcilePurchases, loadInqomConfig, saveInqomConfig, sendPurchaseToInqom, type PurchaseInvoiceRow, type PurchasePatch, type InqomConfig,
} from '../services/purchaseInvoices';

/**
 * ACHATS (30/11, Channing : « on passe à la facturation », marche 1 : « les achats dans ADA »). Dépôt des factures et
 * reçus (PDF, photo), lecture par l'IA côté worker, vérification et validation ici, rattachement au dossier de vente et
 * à la ligne bancaire qui a payé, transmission à Inqom par e-mail. Les totaux (à payer, HT et TVA déductible du mois)
 * sont la trésorerie « en temps réel » demandée : engagé avant même que la banque ne l'affiche.
 */
const eur = (n: number | null | undefined, cur = 'EUR', dec = 2) => (n == null ? '—' : `${n.toLocaleString('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec })} ${cur === 'EUR' ? '€' : cur}`);
const fdate = (d: string | null | undefined) => (d ? d.split('-').reverse().join('/') : '—');
const monthLabel = (m: string) => { const [y, mo] = m.split('-'); return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(new Date(Number(y), Number(mo) - 1, 1)); };
const STATUS_CLS: Record<PurchaseStatus, string> = { a_lire: 'bg-slate-100 text-slate-700', lue: 'bg-amber-100 text-amber-800', validee: 'bg-emerald-100 text-emerald-800', erreur: 'bg-red-100 text-red-700' };
const inp = 'w-full px-2 py-1.5 rounded-lg border border-slate-300 text-sm bg-white';

export function TreasuryPurchases({ lines, deals }: { lines: BankLineRow[]; deals: DealLite[] }) {
  const { userId, email, displayName } = useAuth();
  const [rows, setRows] = useState<PurchaseInvoiceRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [month, setMonth] = useState<string>(new Date().toISOString().slice(0, 7));
  const [filter, setFilter] = useState<'tous' | PurchaseStatus | 'a_payer'>('tous');
  const [openId, setOpenId] = useState<string | null>(null);
  const [inqom, setInqom] = useState<InqomConfig>({ email: '', auto: false });
  const [inqomSaved, setInqomSaved] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const reload = async () => {
    setLoading(true);
    const r = await listPurchaseInvoices();
    setError(r.error);
    // Rapprochement bancaire à chaque ouverture : les lignes de banque sont déjà chargées par la Trésorerie.
    if (!r.error && lines.length) {
      const rec = await reconcilePurchases(r.rows, lines);
      if (rec.changed > 0) setNotice(`${rec.changed} facture(s) rapprochée(s) d'un paiement.`);
      if (rec.error) setError(rec.error);
    }
    setRows(r.rows);
    setLoading(false);
  };
  useEffect(() => { void reload(); void loadInqomConfig().then(setInqom); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Tant que des pièces sont en lecture, on relit la liste toutes les 8 s.
  useEffect(() => {
    if (!rows.some((r) => r.status === 'a_lire')) return;
    const t = setInterval(() => { void listPurchaseInvoices().then((r) => { if (!r.error) setRows(r.rows); }); }, 8_000);
    return () => clearInterval(t);
  }, [rows]);

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = [...files];
    if (fileRef.current) fileRef.current.value = '';
    const errs: string[] = [];
    for (const f of list) {
      setBusy(`Dépôt de ${f.name}…`);
      const r = await uploadPurchaseInvoice(f, userId);
      if (r.error) errs.push(r.error);
    }
    setBusy(null);
    setError(errs.length ? errs.join(' · ') : null);
    if (errs.length < list.length) setNotice(`${list.length - errs.length} pièce(s) déposée(s) : lecture en cours (20 s environ par pièce).`);
    await reload();
  };
  const patch = async (id: string, p: PurchasePatch) => {
    const e = await updatePurchaseInvoice(id, p);
    if (e) { setError(e); return; }
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } as PurchaseInvoiceRow : r)));
  };
  const remove = async (r: PurchaseInvoiceRow) => {
    if (!window.confirm(`Supprimer ${r.file_name ?? 'cette pièce'} ? La pièce est retirée du coffre d'ADA (pas d'Inqom si elle y est déjà partie).`)) return;
    const e = await deletePurchaseInvoice(r); if (e) setError(e); else { setOpenId(null); await reload(); }
  };
  const reread = async (r: PurchaseInvoiceRow) => { const e = await rereadPurchaseInvoice(r.id); if (e) setError(e); else await reload(); };
  const open = async (r: PurchaseInvoiceRow) => { const u = await purchaseInvoiceUrl(r); if (u) window.open(u, '_blank', 'noopener'); else setError('Pièce introuvable dans le coffre.'); };
  const toInqom = async (r: PurchaseInvoiceRow) => {
    if (!userId || !email) { setError('Compte connecté inconnu.'); return; }
    setBusy('Mise en file de l\'e-mail vers Inqom…');
    const e = await sendPurchaseToInqom(r, inqom.email, { userId, email, displayName: displayName || null });
    setBusy(null);
    if (e) setError(e); else { setNotice(`Pièce mise en file pour Inqom (${inqom.email}) : elle part dans la minute, de ta boîte.`); await reload(); }
  };
  const saveInqom = async () => { const e = await saveInqomConfig(inqom); setInqomSaved(e ?? 'Réglage Inqom enregistré.'); setTimeout(() => setInqomSaved(null), 4000); };

  const totals = useMemo(() => invoiceTotals(rows.map((r) => ({ ...r, is_credit_note: /avoir/i.test(r.notes ?? '') })), month), [rows, month]);
  const months = useMemo(() => { const s = new Set<string>([month]); for (const r of rows) if (r.invoice_date) s.add(r.invoice_date.slice(0, 7)); return [...s].sort().reverse(); }, [rows, month]);
  const shown = useMemo(() => rows.filter((r) => filter === 'tous' ? true : filter === 'a_payer' ? (!r.paid_on && (r.status === 'lue' || r.status === 'validee')) : r.status === filter), [rows, filter]);
  const dealOf = (id: string | null) => (id ? deals.find((d) => d.id === id) ?? null : null);
  const dealLabel = (d: DealLite | null) => (d ? `${d.reference ?? d.id.slice(0, 6)}${d.vehicle_label ? ` · ${d.vehicle_label}` : d.brand ? ` · ${d.brand} ${d.model ?? ''}` : ''}` : '—');
  const lineOf = (id: string | null) => (id ? lines.find((l) => l.id === id) ?? null : null);
  const current = openId ? rows.find((r) => r.id === openId) ?? null : null;

  const tile = (label: string, value: string, hint: string, cls = '') => (
    <div className={`rounded-xl border border-slate-200 bg-white px-4 py-3 ${cls}`} title={hint}>
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-lg font-semibold text-slate-900 tabular-nums">{value}</div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-sm text-slate-600 max-w-3xl">Dépose les factures d'achat, reçus et notes de frais (PDF ou photo). L'IA lit fournisseur, dates, montants, TVA, VIN ; ADA rattache au dossier de vente et à la ligne de banque qui a payé. Tu vérifies, tu valides, et la pièce part chez Inqom.</p>
        <div className="flex items-center gap-2">
          <input ref={fileRef} type="file" accept="application/pdf,.pdf,image/*" multiple className="hidden" onChange={(e) => void onFiles(e.target.files)} />
          <button onClick={() => fileRef.current?.click()} disabled={!!busy} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-900 text-white text-sm hover:bg-slate-800 disabled:opacity-50">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} Déposer des factures
          </button>
        </div>
      </div>
      {busy && <div className="text-sm text-slate-600 inline-flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> {busy}</div>}
      {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
      {notice && <div className="p-3 rounded-lg bg-emerald-50 text-emerald-800 text-sm">{notice}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {tile('À payer', eur(totals.toPay), `${totals.toPayCount} facture(s) lue(s) ou validée(s) sans paiement rapproché`, totals.toPay > 0 ? 'border-amber-300' : '')}
        {tile(`HT ${monthLabel(month)}`, eur(totals.monthHt), `${totals.monthCount} facture(s) datée(s) du mois`)}
        {tile(`TVA déductible ${monthLabel(month)}`, eur(totals.monthVat), 'régime « TVA déductible » seulement (ni marge, ni intracommunautaire)')}
        {tile('À vérifier', String(totals.toCheck), 'lues par l\'IA, pas encore validées', totals.toCheck > 0 ? 'border-amber-300' : '')}
      </div>

      <details className="rounded-xl border border-slate-200 bg-white p-4 text-sm" open={!inqom.email}>
        <summary className="cursor-pointer font-medium text-slate-800">Transmission à Inqom {inqom.email ? <span className="font-normal text-slate-500">· {inqom.email}{inqom.auto ? ' · automatique' : ' · à la demande'}</span> : <span className="font-normal text-amber-700">· adresse à renseigner</span>}</summary>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input value={inqom.email} onChange={(e) => setInqom({ ...inqom, email: e.target.value })} placeholder="adresse de dépôt des achats (Inqom → paramètres du dossier → E-mail d'envoi)" className={`${inp} max-w-md`} />
          <label className="inline-flex items-center gap-2 text-slate-700"><input type="checkbox" checked={inqom.auto} onChange={(e) => setInqom({ ...inqom, auto: e.target.checked })} /> Envoyer automatiquement dès la lecture</label>
          <button onClick={() => void saveInqom()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800"><Save size={14} /> Enregistrer</button>
          {inqomSaved && <span className="text-emerald-700">{inqomSaved}</span>}
        </div>
        <p className="mt-2 text-xs text-slate-500">L'e-mail part de la boîte de la personne qui a déposé la pièce : son adresse doit être dans la liste blanche d'Inqom (paramètres du dossier).</p>
      </details>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select value={month} onChange={(e) => setMonth(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white">{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select>
        {(['tous', 'a_payer', 'lue', 'validee', 'a_lire', 'erreur'] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1.5 rounded-lg ${filter === f ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
            {f === 'tous' ? `Toutes (${rows.length})` : f === 'a_payer' ? `À payer (${totals.toPayCount})` : `${STATUS_LABEL[f]} (${rows.filter((r) => r.status === f).length})`}
          </button>
        ))}
        {loading && <Loader2 size={14} className="animate-spin text-slate-400" />}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
              <th className="py-2 px-3">Date</th><th className="py-2 px-3">Fournisseur</th><th className="py-2 px-3">N°</th><th className="py-2 px-3">Nature</th>
              <th className="py-2 px-3 text-right">HT</th><th className="py-2 px-3 text-right">TVA</th><th className="py-2 px-3 text-right">TTC</th><th className="py-2 px-3">Régime</th>
              <th className="py-2 px-3">Dossier</th><th className="py-2 px-3">Payée</th><th className="py-2 px-3">Inqom</th><th className="py-2 px-3">Statut</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && <tr><td colSpan={12} className="py-6 text-center text-slate-500">{loading ? 'Chargement…' : rows.length === 0 ? 'Aucune facture déposée : commence par « Déposer des factures ».' : 'Rien dans ce filtre.'}</td></tr>}
            {shown.map((r) => (
              <tr key={r.id} onClick={() => setOpenId(r.id)} className={`border-b border-slate-100 cursor-pointer hover:bg-slate-50 ${openId === r.id ? 'bg-slate-50' : ''}`}>
                <td className="py-1.5 px-3 whitespace-nowrap">{fdate(r.invoice_date)}</td>
                <td className="py-1.5 px-3 max-w-[220px] truncate" title={r.file_name ?? ''}>{r.supplier_name ?? <span className="text-slate-400">{r.file_name}</span>}</td>
                <td className="py-1.5 px-3 whitespace-nowrap">{r.invoice_number ?? '—'}</td>
                <td className="py-1.5 px-3 whitespace-nowrap">{r.category ? CATEGORY_LABEL[r.category as BankCategory] ?? r.category : '—'}</td>
                <td className="py-1.5 px-3 text-right tabular-nums whitespace-nowrap">{eur(r.amount_ht, r.currency)}</td>
                <td className="py-1.5 px-3 text-right tabular-nums whitespace-nowrap">{eur(r.amount_vat, r.currency)}</td>
                <td className="py-1.5 px-3 text-right tabular-nums whitespace-nowrap font-medium">{eur(r.amount_ttc, r.currency)}</td>
                <td className="py-1.5 px-3 whitespace-nowrap">{VAT_REGIMES.find((x) => x.id === r.vat_regime)?.label ?? '—'}</td>
                <td className="py-1.5 px-3 max-w-[200px] truncate">{dealLabel(dealOf(r.transaction_id))}</td>
                <td className="py-1.5 px-3 whitespace-nowrap">{r.paid_on ? <span className="text-emerald-700">{fdate(r.paid_on)}</span> : (r.status === 'lue' || r.status === 'validee') ? <span className="text-amber-700">non</span> : '—'}</td>
                <td className="py-1.5 px-3 whitespace-nowrap">{r.inqom_sent_at ? <span className="text-emerald-700">envoyée</span> : '—'}</td>
                <td className="py-1.5 px-3 whitespace-nowrap"><span className={`px-2 py-0.5 rounded-full text-xs ${STATUS_CLS[r.status]}`}>{STATUS_LABEL[r.status]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {current && (
        <Editor key={current.id} row={current} deals={deals} line={lineOf(current.bank_line_id)} inqomEmail={inqom.email}
          onPatch={(p) => void patch(current.id, p)} onClose={() => setOpenId(null)} onOpen={() => void open(current)} onReread={() => void reread(current)}
          onDelete={() => void remove(current)} onInqom={() => void toInqom(current)} />
      )}
    </div>
  );
}

function Editor({ row, deals, line, inqomEmail, onPatch, onClose, onOpen, onReread, onDelete, onInqom }: {
  row: PurchaseInvoiceRow; deals: DealLite[]; line: BankLineRow | null; inqomEmail: string;
  onPatch: (p: PurchasePatch) => void; onClose: () => void; onOpen: () => void; onReread: () => void; onDelete: () => void; onInqom: () => void;
}) {
  const [d, setD] = useState<PurchaseInvoiceRow>(row);
  const [dealQuery, setDealQuery] = useState('');
  const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(/\s/g, '').replace(',', '.')));
  const field = (label: string, key: keyof PurchasePatch, type: 'text' | 'number' | 'date' = 'text') => (
    <label className="block text-xs text-slate-500">{label}
      <input type={type} value={(d[key] as string | number | null) ?? ''} onChange={(e) => setD({ ...d, [key]: type === 'number' ? num(e.target.value) : (e.target.value || null) })} className={inp} step={type === 'number' ? '0.01' : undefined} />
    </label>
  );
  const changed: PurchasePatch = {};
  for (const k of ['supplier_name', 'supplier_vat', 'supplier_country', 'invoice_number', 'invoice_date', 'due_date', 'currency', 'amount_ht', 'amount_vat', 'amount_ttc', 'vat_rate', 'vat_regime', 'category', 'vin', 'plate', 'vehicle_label', 'transaction_id', 'paid_on', 'notes'] as const) {
    if ((d[k] ?? null) !== (row[k] ?? null)) (changed as Record<string, unknown>)[k] = d[k] ?? null;
  }
  const dirty = Object.keys(changed).length > 0;
  const save = (also: PurchasePatch = {}) => onPatch({ ...changed, ...(changed.transaction_id !== undefined ? { match_how: 'manuel' } : {}), ...also });
  const suggestions = useMemo(() => {
    const q = dealQuery.trim().toLowerCase();
    if (!q) return [];
    return deals.filter((x) => `${x.reference ?? ''} ${x.vehicle_label ?? ''} ${x.brand ?? ''} ${x.model ?? ''} ${x.plate ?? ''} ${x.vin ?? ''}`.toLowerCase().includes(q)).slice(0, 8);
  }, [dealQuery, deals]);
  const auto = useMemo(() => matchInvoiceDeal(d, deals.map((x) => ({ id: x.id, reference: x.reference, plate: x.plate, vin: x.vin, notes: x.notes }))), [d, deals]);
  const deal = d.transaction_id ? deals.find((x) => x.id === d.transaction_id) ?? null : null;
  const vatOk = d.amount_ht != null && d.amount_vat != null && d.amount_ttc != null ? Math.abs(d.amount_ht + d.amount_vat - d.amount_ttc) < 0.05 : true;

  return (
    <div className="rounded-xl border border-slate-300 bg-white p-4 space-y-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-medium text-slate-900 truncate">{row.file_name ?? 'Pièce'} <span className={`ml-2 px-2 py-0.5 rounded-full text-xs ${STATUS_CLS[row.status]}`}>{STATUS_LABEL[row.status]}</span>{row.ai_cost_usd != null && <span className="ml-2 text-xs text-slate-400">lecture {row.ai_cost_usd.toFixed(3)} $</span>}</div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={onOpen} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200"><ExternalLink size={14} /> Ouvrir la pièce</button>
          <button onClick={onReread} disabled={row.status === 'a_lire'} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-50" title="Remettre en lecture par l'IA"><RefreshCw size={14} /> Relire</button>
          <button onClick={onInqom} disabled={!inqomEmail || row.status === 'a_lire'} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-50" title={inqomEmail ? `Envoyer la pièce à ${inqomEmail}` : 'Renseigne l\'adresse Inqom'}><Send size={14} /> {row.inqom_sent_at ? 'Renvoyer à Inqom' : 'Transmettre à Inqom'}</button>
          <button onClick={onDelete} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100"><Trash2 size={14} /> Supprimer</button>
          <button onClick={onClose} className="px-2.5 py-1.5 rounded-lg text-slate-500 hover:bg-slate-100">Fermer</button>
        </div>
      </div>
      {row.status === 'erreur' && row.read_error && <div className="p-2 rounded-lg bg-red-50 text-red-700">{row.read_error}</div>}
      {row.notes && <div className="p-2 rounded-lg bg-amber-50 text-amber-800">{row.notes}</div>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {field('Fournisseur', 'supplier_name')}{field('N° TVA fournisseur', 'supplier_vat')}{field('Pays (2 lettres)', 'supplier_country')}{field('N° de facture', 'invoice_number')}
        {field('Date de facture', 'invoice_date', 'date')}{field('Échéance', 'due_date', 'date')}{field('Devise', 'currency')}{field('Taux de TVA (%)', 'vat_rate', 'number')}
        {field('HT', 'amount_ht', 'number')}{field('TVA', 'amount_vat', 'number')}{field('TTC', 'amount_ttc', 'number')}
        <label className="block text-xs text-slate-500">Régime de TVA
          <select value={d.vat_regime ?? ''} onChange={(e) => setD({ ...d, vat_regime: (e.target.value || null) as VatRegime | null })} className={inp}>
            <option value="">—</option>{VAT_REGIMES.map((x) => <option key={x.id} value={x.id} title={x.hint}>{x.label}</option>)}
          </select>
        </label>
        <label className="block text-xs text-slate-500">Nature
          <select value={d.category ?? ''} onChange={(e) => setD({ ...d, category: e.target.value || null })} className={inp}>
            <option value="">—</option>{PURCHASE_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
          </select>
        </label>
        {field('VIN', 'vin')}{field('Immatriculation', 'plate')}{field('Véhicule', 'vehicle_label')}
        {field('Payée le', 'paid_on', 'date')}
        <label className="block text-xs text-slate-500 md:col-span-3">Note
          <input value={d.notes ?? ''} onChange={(e) => setD({ ...d, notes: e.target.value || null })} className={inp} />
        </label>
      </div>
      {!vatOk && <div className="text-amber-700">HT + TVA ≠ TTC : vérifie les montants.</div>}
      <div className="grid md:grid-cols-2 gap-3">
        <div className="rounded-lg border border-slate-200 p-3">
          <div className="text-xs text-slate-500 mb-1">Dossier de vente {row.match_how && <span>· rattaché par {row.match_how}</span>}</div>
          <div className="flex items-center gap-2">
            <span className="flex-1 truncate">{deal ? `${deal.reference ?? ''} ${deal.vehicle_label ?? `${deal.brand ?? ''} ${deal.model ?? ''}`}`.trim() : <span className="text-slate-400">aucun</span>}</span>
            {deal && <button onClick={() => setD({ ...d, transaction_id: null })} className="text-xs text-slate-500 hover:underline">retirer</button>}
            {!deal && auto && <button onClick={() => setD({ ...d, transaction_id: auto.id })} className="inline-flex items-center gap-1 text-xs text-emerald-700 hover:underline"><Link2 size={12} /> proposer ({auto.how})</button>}
          </div>
          <input value={dealQuery} onChange={(e) => setDealQuery(e.target.value)} placeholder="chercher un dossier (référence, plaque, VIN, modèle)" className={`${inp} mt-2`} />
          {suggestions.length > 0 && <div className="mt-1 border border-slate-200 rounded-lg divide-y">{suggestions.map((x) => <button key={x.id} onClick={() => { setD({ ...d, transaction_id: x.id }); setDealQuery(''); }} className="block w-full text-left px-2 py-1 hover:bg-slate-50 text-xs">{x.reference ?? ''} · {x.vehicle_label ?? `${x.brand ?? ''} ${x.model ?? ''}`} {x.plate ? `· ${x.plate}` : ''}</button>)}</div>}
        </div>
        <div className="rounded-lg border border-slate-200 p-3">
          <div className="text-xs text-slate-500 mb-1">Paiement</div>
          {line ? <div>{fdate(line.booked_on)} · {line.counterparty} · {eur(line.amount_out)} <span className="text-slate-400">({line.account})</span></div> : row.paid_on ? <div>Payée le {fdate(row.paid_on)} (saisi à la main)</div> : <div className="text-amber-700">Aucune ligne bancaire au même montant à ± 60 jours : facture à payer, ou relevé pas encore déposé.</div>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => save()} disabled={!dirty} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40"><Save size={14} /> Enregistrer</button>
        <button onClick={() => save({ status: 'validee' })} disabled={row.status === 'a_lire' || (row.status === 'validee' && !dirty)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40"><Check size={14} /> Valider</button>
        {row.status === 'validee' && <button onClick={() => save({ status: 'lue' })} className="text-xs text-slate-500 hover:underline">repasser « à vérifier »</button>}
      </div>
    </div>
  );
}
