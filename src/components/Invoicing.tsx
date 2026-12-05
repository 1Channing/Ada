/**
 * ONGLET FACTURATION (04/12, chantier facturation marche 2 ; Channing : « un nouvel onglet Facturation à côté de
 * Ventes… créer des factures… tenir compte des mentions légales, notamment la TVA »).
 *
 * Une facture naît d'un dossier de vente (client, véhicule, prix repris), se relit en brouillon — régime de TVA
 * suggéré et expliqué, lignes, dates, VIES pour l'intracommunautaire, la liste de ce qui manque —, puis s'ÉMET :
 * numéro FACnnn posé par la base, PDF à la charte déposé, données figées. Ensuite : voir le PDF, l'envoyer au client
 * depuis le dossier, marquer payée, annuler (jamais effacer). Réglages de l'émetteur dans le panneau du haut.
 * Facturation électronique (05/12) : « Transmettre » confie la facture à Super PDP (Factur-X, acheminement au client,
 * e-reporting) ; le statut du cycle de vie et les événements s'affichent sur la facture ; « Payée » remonte l'encaissement.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, FileText, Send, Check, X, Settings2, Loader2, ExternalLink, RefreshCw, Trash2, ShieldCheck, AlertTriangle, Zap, BookOpen } from 'lucide-react';
import { useAuth } from '../services/auth';
import {
  listSalesInvoices, listDealsForInvoicing, createDraftFromDeal, updateSalesInvoice, deleteDraftInvoice, issueInvoice, regenerateInvoicePdf, invoicePdfUrl, previewInvoicePdf,
  sendInvoiceToClient, requestVatCheck, readVatCheck, loadInvoicingConfig, saveInvoicingConfig, requestEinvoice, readSalesInvoice, cancelByCreditNote, creditedInvoice, loadInqomSalesConfig, saveInqomSalesConfig, sendInvoiceToInqom, type InqomSalesConfig, type SalesInvoiceRow, type InvoicingConfig, type DealPick,
} from '../services/salesInvoices';
import { einvoiceLabel, EINVOICE_BAD, einvoiceMissing } from '../lib/salesInvoiceEn16931';
import { REGIMES, REGIME_LABEL, REGIME_HELP, invoiceTotals, invoiceMissing, fmtEur, fmtDate, dueDateFrom, normVat, formatInvoiceNumber, type InvoiceLine } from '../lib/salesInvoices';

const STATUS_LABEL: Record<SalesInvoiceRow['status'], string> = { brouillon: 'Brouillon', emise: 'Émise', payee: 'Payée', annulee: 'Annulée' };
const STATUS_CLS: Record<SalesInvoiceRow['status'], string> = { brouillon: 'bg-slate-100 text-slate-700', emise: 'bg-amber-100 text-amber-800', payee: 'bg-emerald-100 text-emerald-800', annulee: 'bg-red-100 text-red-700 line-through' };
const input = 'w-full px-2 py-1 rounded border border-slate-300 text-sm';

export function Invoicing() {
  const { userId, email, displayName } = useAuth();
  const [rows, setRows] = useState<SalesInvoiceRow[]>([]);
  const [cfg, setCfg] = useState<InvoicingConfig | null>(null);
  const [inqom, setInqom] = useState<InqomSalesConfig>({ email: '', auto: true });
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'toutes' | SalesInvoiceRow['status']>('toutes');
  const [openId, setOpenId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [settings, setSettings] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const reload = async () => {
    const [{ rows: r, error: e1 }, { cfg: c, error: e2 }, iq] = await Promise.all([listSalesInvoices(), loadInvoicingConfig(), loadInqomSalesConfig()]);
    setRows(r); setCfg(c); setInqom(iq); setError(e1 ?? e2);
  };
  useEffect(() => { void reload(); }, []);
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(null), 4000); return () => clearTimeout(t); }, [flash]);
  const counts = useMemo(() => ({ toutes: rows.length, brouillon: rows.filter((r) => r.status === 'brouillon').length, emise: rows.filter((r) => r.status === 'emise').length, payee: rows.filter((r) => r.status === 'payee').length, annulee: rows.filter((r) => r.status === 'annulee').length }), [rows]);
  const shown = rows.filter((r) => filter === 'toutes' || r.status === filter);
  const open = rows.find((r) => r.id === openId) ?? null;
  const put = (row: SalesInvoiceRow) => setRows((cur) => cur.map((r) => (r.id === row.id ? row : r)));
  // En attente de paiement : les factures émises — un avoir n'attend aucun règlement.
  const due = rows.filter((r) => r.status === 'emise' && r.kind !== 'avoir');
  const totalDue = due.reduce((s, r) => s + (r.total_ttc ?? 0), 0);

  const create = async (d: DealPick) => {
    if (!cfg) return;
    setBusy('create');
    const r = await createDraftFromDeal(d.id, cfg, userId);
    setBusy(null);
    if (r.error || !r.row) { setError(r.error); return; }
    setRows((cur) => [r.row!, ...cur]); setOpenId(r.row.id); setPicking(false);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-4 py-3 flex items-center gap-3 flex-wrap">
        <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2"><FileText className="w-5 h-5 text-brand-ocean" /> Facturation</h2>
        <span className="text-xs text-slate-500">{due.length} émise{due.length > 1 ? 's' : ''} en attente de paiement · {fmtEur(totalDue)}{cfg ? ` · prochain numéro ${formatInvoiceNumber(cfg)}` : ''}</span>
        <div className="ml-auto flex gap-2">
          <button onClick={() => setSettings((s) => !s)} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"><Settings2 className="w-4 h-4" /> Réglages</button>
          <button onClick={() => setPicking(true)} disabled={!cfg} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg bg-brand-ocean hover:bg-brand-encre text-white disabled:opacity-50"><Plus className="w-4 h-4" /> Nouvelle facture</button>
        </div>
      </div>
      {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      {flash && <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{flash}</p>}
      {settings && cfg && <SettingsPanel cfg={cfg} inqom={inqom} onSaved={(c, iq) => { setCfg(c); setInqom(iq); setSettings(false); setFlash('Réglages enregistrés.'); }} onClose={() => setSettings(false)} />}
      {picking && <DealPicker onPick={(d) => void create(d)} onClose={() => setPicking(false)} busy={busy === 'create'} />}

      <div className="flex gap-1.5 flex-wrap">
        {(['toutes', 'brouillon', 'emise', 'payee', 'annulee'] as const).map((k) => (
          <button key={k} onClick={() => setFilter(k)} className={`text-xs rounded-full px-2.5 py-1 border ${filter === k ? 'bg-slate-800 text-white border-slate-800' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'}`}>{k === 'toutes' ? 'Toutes' : STATUS_LABEL[k]} <span className="opacity-60">{counts[k]}</span></button>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead><tr className="bg-slate-50 text-left text-xs text-slate-500">
            <th className="px-3 py-2">N°</th><th className="px-3 py-2">Date</th><th className="px-3 py-2">Client</th><th className="px-3 py-2">Véhicule</th><th className="px-3 py-2">TVA</th><th className="px-3 py-2 text-right">Net à payer</th><th className="px-3 py-2">Échéance</th><th className="px-3 py-2">Statut</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {shown.length === 0 && <tr><td colSpan={8} className="px-3 py-8 text-center text-slate-400">Aucune facture{filter !== 'toutes' ? ' dans cet état' : ' — « Nouvelle facture » part d\'un dossier de vente'}.</td></tr>}
            {shown.map((r) => (
              <tr key={r.id} onClick={() => setOpenId(r.id)} className={`cursor-pointer hover:bg-slate-50 ${openId === r.id ? 'bg-blue-50/60' : ''}`}>
                <td className="px-3 py-2 font-medium text-slate-900">{r.number ?? <span className="text-slate-400">brouillon</span>}{r.kind === 'avoir' && <span className="ml-1.5 text-[10px] font-medium rounded-full px-1.5 py-0.5 bg-violet-100 text-violet-800">avoir</span>}</td>
                <td className="px-3 py-2 text-slate-600">{fmtDate(r.issue_date)}</td>
                <td className="px-3 py-2 text-slate-800 truncate max-w-[220px]">{r.client.name || '—'}<span className="block text-xs text-slate-400">{r.client.country}</span></td>
                <td className="px-3 py-2 text-slate-600 truncate max-w-[200px]">{[r.vehicle.brand, r.vehicle.model].filter(Boolean).join(' ')}<span className="block text-xs text-slate-400">{r.vehicle.plate ?? r.vehicle.vin ?? ''}</span></td>
                <td className="px-3 py-2 text-xs text-slate-600">{REGIME_LABEL[r.regime].split(' (')[0]}</td>
                <td className="px-3 py-2 text-right font-medium text-slate-900">{r.kind === 'avoir' ? '− ' : ''}{fmtEur(r.total_ttc)}</td>
                <td className={`px-3 py-2 text-xs ${r.status === 'emise' && r.due_date && r.due_date < new Date().toISOString().slice(0, 10) ? 'text-red-600 font-medium' : 'text-slate-600'}`}>{fmtDate(r.due_date)}</td>
                <td className="px-3 py-2"><span className={`text-[11px] font-medium rounded-full px-2 py-0.5 ${STATUS_CLS[r.status]}`}>{r.kind === 'avoir' && r.status === 'emise' ? 'Émis' : STATUS_LABEL[r.status]}</span>{r.credit_note_id && <span className="block text-[10px] text-slate-500">annulée par un avoir</span>}{r.inqom_sent_at && <span className="block text-[10px] text-slate-400">Inqom {fmtDate(r.inqom_sent_at)}</span>}{r.sent_at && <span className="block text-[10px] text-slate-400">envoyée {fmtDate(r.sent_at)}</span>}{r.einvoice_id ? <span className={`block text-[10px] ${r.einvoice_status && EINVOICE_BAD.test(r.einvoice_status) ? 'text-red-600' : 'text-emerald-700'}`}>e-facture : {einvoiceLabel(r.einvoice_status)}</span> : r.einvoice_error ? <span className="block text-[10px] text-red-600">e-facture : erreur</span> : r.einvoice_requested_at ? <span className="block text-[10px] text-slate-400">e-facture : en cours…</span> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && cfg && <InvoiceEditor key={open.id} inv={open} cfg={cfg} inqom={inqom} me={{ userId, email, displayName }} onChange={put} onClose={() => setOpenId(null)} onDeleted={() => { setRows((cur) => cur.filter((r) => r.id !== open.id)); setOpenId(null); }} onFlash={setFlash} onError={setError} onIssued={() => void reload()} />}
    </div>
  );
}

function DealPicker({ onPick, onClose, busy }: { onPick: (d: DealPick) => void; onClose: () => void; busy: boolean }) {
  const [deals, setDeals] = useState<DealPick[] | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => { void listDealsForInvoicing().then(setDeals); }, []);
  const s = q.trim().toLowerCase();
  const shown = (deals ?? []).filter((d) => !s || `${d.reference ?? ''} ${d.client} ${d.vehicle}`.toLowerCase().includes(s));
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
      <div className="flex items-center gap-3">
        <h3 className="text-sm font-semibold text-slate-800">Depuis quel dossier de vente ?</h3>
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Référence, client, véhicule…" className="ml-auto px-3 py-1.5 rounded-lg border border-slate-300 text-sm w-72" />
        <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
      </div>
      {!deals ? <p className="text-sm text-slate-400 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Lecture des dossiers…</p> : (
        <ul className="divide-y divide-slate-100 max-h-80 overflow-auto border border-slate-200 rounded-lg">
          {shown.length === 0 && <li className="px-3 py-6 text-sm text-slate-400 text-center">Aucun dossier avec un prix de vente.</li>}
          {shown.slice(0, 80).map((d) => (
            <li key={d.id} className="px-3 py-2 flex items-center gap-3 text-sm hover:bg-slate-50">
              <span className="font-medium text-slate-900 w-20 shrink-0">{d.reference ?? '—'}</span>
              <span className="text-slate-700 truncate flex-1">{d.client || 'client ?'} · {d.vehicle || 'véhicule ?'}</span>
              <span className="text-slate-500 text-xs shrink-0">{fmtDate(d.transaction_date)} · {fmtEur(d.sale_price)}{d.vat_recoverable ? ' · TVA récup.' : ''}</span>
              {d.invoiced ? <span className="text-xs text-emerald-700 shrink-0">déjà : {d.invoiced}</span> : <button onClick={() => onPick(d)} disabled={busy} className="text-xs px-2 py-1 rounded-lg bg-brand-ocean text-white hover:bg-brand-encre disabled:opacity-50 shrink-0">Facturer</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SettingsPanel({ cfg, inqom, onSaved, onClose }: { cfg: InvoicingConfig; inqom: InqomSalesConfig; onSaved: (c: InvoicingConfig, iq: InqomSalesConfig) => void; onClose: () => void }) {
  const [c, setC] = useState<InvoicingConfig>(cfg);
  const [iq, setIq] = useState<InqomSalesConfig>(inqom);
  const [err, setErr] = useState<string | null>(null);
  const iss = (k: keyof InvoicingConfig['issuer'], label: string, w = '') => (
    <label className={`text-xs text-slate-600 ${w}`}>{label}<input value={c.issuer[k]} onChange={(e) => setC({ ...c, issuer: { ...c.issuer, [k]: e.target.value } })} className={`${input} mt-0.5`} /></label>
  );
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
      <div className="flex items-center"><h3 className="text-sm font-semibold text-slate-800">Réglages de facturation</h3><button onClick={onClose} className="ml-auto text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button></div>
      <div className="grid md:grid-cols-4 gap-3">
        {iss('name', 'Raison sociale')}{iss('address', 'Adresse', 'md:col-span-2')}{iss('postal_code', 'Code postal')}
        {iss('city', 'Ville')}{iss('country', 'Pays')}{iss('siren', 'SIREN')}{iss('vat_number', 'N° TVA intracommunautaire')}
        {iss('rcs', 'RCS')}{iss('capital', 'Capital social')}{iss('email', 'E-mail')}{iss('phone', 'Téléphone')}
        {iss('iban', 'IBAN', 'md:col-span-2')}{iss('bic', 'BIC')}
        <label className="text-xs text-slate-600">Préfixe<input value={c.prefix} onChange={(e) => setC({ ...c, prefix: e.target.value })} className={`${input} mt-0.5`} /></label>
        <label className="text-xs text-slate-600">Prochain numéro<input type="number" value={c.next_number} onChange={(e) => setC({ ...c, next_number: Number(e.target.value) })} className={`${input} mt-0.5`} /></label>
        <label className="text-xs text-slate-600">Délai de paiement (jours)<input type="number" value={c.payment_days} onChange={(e) => setC({ ...c, payment_days: Number(e.target.value) })} className={`${input} mt-0.5`} /></label>
      </div>
      <p className="text-[11px] text-slate-500">Le prochain numéro ne se touche qu'à la reprise d'une numérotation existante : les numéros doivent rester continus (FAC665 était le dernier du tableur le 02/12).</p>
      <div className="grid md:grid-cols-4 gap-3 items-end border-t border-slate-100 pt-3">
        <label className="text-xs text-slate-600 md:col-span-2">Boîte Inqom des ventes (dépôt des factures et avoirs)<input value={iq.email} onChange={(e) => setIq({ ...iq, email: e.target.value })} placeholder="vente.mc-export@inqombox.com" className={`${input} mt-0.5`} /></label>
        <label className="text-xs text-slate-600 flex items-center gap-2 pb-1.5"><input type="checkbox" checked={iq.auto} onChange={(e) => setIq({ ...iq, auto: e.target.checked })} /> Envoi automatique à l'émission</label>
      </div>
      <p className="text-[11px] text-slate-500">L'adresse de dépôt des ventes se lit dans Inqom (Paramètres → Collecte des documents) ; celle des achats est réglée dans Trésorerie → Achats. Le PDF part de la boîte de la personne qui émet.</p>
      {err && <p className="text-xs text-red-600">{err}</p>}
      <button onClick={() => void Promise.all([saveInvoicingConfig(c), saveInqomSalesConfig(iq)]).then(([e1, e2]) => (e1 ?? e2 ? setErr(e1 ?? e2) : onSaved(c, iq)))} className="text-sm px-3 py-1.5 rounded-lg bg-brand-ocean text-white hover:bg-brand-encre">Enregistrer</button>
    </div>
  );
}

function InvoiceEditor({ inv, cfg, inqom, me, onChange, onClose, onDeleted, onFlash, onError, onIssued }: {
  inv: SalesInvoiceRow; cfg: InvoicingConfig; inqom: InqomSalesConfig; me: { userId: string | null; email: string | null; displayName: string | null };
  onChange: (r: SalesInvoiceRow) => void; onClose: () => void; onDeleted: () => void; onFlash: (s: string) => void; onError: (s: string | null) => void; onIssued: () => void;
}) {
  const draft = inv.status === 'brouillon';
  const [busy, setBusy] = useState<string | null>(null);
  const [vies, setVies] = useState<{ pending: boolean; text: string | null }>({ pending: false, text: null });
  const [mailTo, setMailTo] = useState(inv.client.email ?? '');
  const [mailBody, setMailBody] = useState(`Bonjour,\n\nVeuillez trouver ci-joint notre ${inv.kind === 'avoir' ? 'avoir' : 'facture'} ${inv.number ?? ''} concernant ${[inv.vehicle.brand, inv.vehicle.model].filter(Boolean).join(' ')}${inv.vehicle.vin ? ` (VIN ${inv.vehicle.vin})` : ''}.\nMontant : ${fmtEur(inv.total_ttc)}, à régler par virement${inv.due_date ? ` avant le ${fmtDate(inv.due_date)}` : ''}.\n\nBien à vous,\n${me.displayName ?? ''}\nMC Export`);
  const [mailOpen, setMailOpen] = useState(false);
  const totals = invoiceTotals(inv.lines, inv.regime, inv.vat_rate);
  const missing = invoiceMissing({ regime: inv.regime, client: inv.client, vehicle: inv.vehicle, lines: inv.lines, issue_date: inv.issue_date, vies: inv.vies }, cfg.issuer);
  const save = async (patch: Parameters<typeof updateSalesInvoice>[1]) => {
    const r = await updateSalesInvoice(inv.id, patch);
    if (r.error) onError(r.error); else if (r.row) onChange(r.row);
  };
  const setClient = (k: keyof SalesInvoiceRow['client'], v: string) => void save({ client: { ...inv.client, [k]: k === 'vat_number' ? (v.trim() ? normVat(v) : null) : v } });
  const setVehicle = (k: keyof SalesInvoiceRow['vehicle'], v: string) => void save({ vehicle: { ...inv.vehicle, [k]: k === 'mileage' ? (v === '' ? null : Number(v)) : (v || null) } });
  const setLine = (i: number, patch: Partial<InvoiceLine>) => void save({ lines: inv.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const checkVies = async () => {
    if (!inv.client.vat_number) return;
    setVies({ pending: true, text: null });
    const e = await requestVatCheck(inv.client.vat_number);
    if (e) { setVies({ pending: false, text: e }); return; }
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      const r = await readVatCheck(inv.client.vat_number);
      if (r?.checked_at) {
        setVies({ pending: false, text: r.error ? `VIES indisponible : ${r.error} — réessaie dans un instant` : r.valid ? `Valide — ${r.name ?? ''} ${r.address ?? ''}`.trim() : 'INVALIDE selon VIES : ne pas facturer en intracom' });
        await save({ vies: { checked_at: r.checked_at, valid: r.valid, name: r.name, address: r.address } });
        return;
      }
    }
    setVies({ pending: false, text: 'Pas de réponse du worker en 36 s : réessaie.' });
  };
  const issue = async () => {
    if (missing.length) return;
    if (!confirm(`Émettre cette facture ? Le numéro ${formatInvoiceNumber(cfg)} sera attribué et la facture ne pourra plus être modifiée, seulement annulée.`)) return;
    setBusy('issue');
    const r = await issueInvoice(inv, cfg);
    setBusy(null);
    if (r.error) { onError(r.error); return; }
    if (r.row) {
      let row = r.row;
      if (inqom.auto && inqom.email && await toInqom(row, true)) row = { ...row, inqom_sent_at: new Date().toISOString() };
      onChange(row); onFlash(`Facture ${row.number} émise, PDF déposé${row.inqom_sent_at ? ', transmise à Inqom' : ''}.`); onIssued();
    }
  };
  const [credited, setCredited] = useState<{ number: string; issue_date: string } | null>(null);
  useEffect(() => { if (inv.kind === 'avoir') void creditedInvoice(inv).then(setCredited); }, [inv.id, inv.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  // Dépôt chez Inqom : à la demande, ou de lui-même à l'émission quand la boîte des ventes est réglée en automatique.
  const toInqom = async (row: SalesInvoiceRow, silent = false): Promise<boolean> => {
    if (!me.userId || !me.email) { if (!silent) onError('Connecte-toi avec ton adresse Google Workspace.'); return false; }
    const e = await sendInvoiceToInqom(row, inqom.email, { userId: me.userId, email: me.email, displayName: me.displayName });
    if (e) { if (!silent) onError(e); else onFlash(`${row.kind === 'avoir' ? 'Avoir' : 'Facture'} ${row.number} émis${row.kind === 'avoir' ? '' : 'e'} — non déposé${row.kind === 'avoir' ? '' : 'e'} chez Inqom : ${e}`); return false; }
    return true;
  };
  const cancel = async () => {
    if (!confirm(`Annuler la facture ${inv.number} par un avoir ?\n\nUn avoir ${formatInvoiceNumber(cfg)} du même montant (${fmtEur(totals.ttc)}) sera émis à ${inv.client.name}, PDF déposé, et la facture passera « annulée ». Une facture émise ne s'efface jamais.${inv.einvoice_id ? '\n\nLa facture a été transmise par la facturation électronique : transmets aussi l\'avoir.' : ''}`)) return;
    setBusy('cancel');
    const r = await cancelByCreditNote(inv, cfg, me.userId);
    setBusy(null);
    if (r.error) { onError(r.error); return; }
    let viaInqom = false;
    if (r.avoir && inqom.auto && inqom.email) viaInqom = await toInqom(r.avoir, true);
    onChange({ ...inv, status: 'annulee', credit_note_id: r.avoir?.id ?? null });
    onFlash(`Avoir ${r.avoir?.number} émis, facture ${inv.number} annulée${viaInqom ? ', avoir transmis à Inqom' : ''}.`);
    onIssued();
  };
  const transmit = async () => {
    const lacks = einvoiceMissing(inv.client, !inv.client.siren && !inv.client.vat_number);
    if (lacks.length) { onError(`Transmission impossible — ${lacks.join(' ; ')}. Le champ E-mail du client reste modifiable après émission : il sert à l'adressage, pas au contenu de la facture.`); return; }
    if (!confirm(`Transmettre la facture ${inv.number} par la facturation électronique ? Super PDP la convertit en Factur-X, la valide, l'achemine au client (${inv.client.name}) et déclare les données à l'administration. Irréversible.`)) return;
    setBusy('einvoice');
    const r = await requestEinvoice(inv);
    setBusy(null);
    if (r.error) { onError(r.error); return; }
    if (r.row) { onChange(r.row); onFlash('Transmission demandée : le serveur convertit, valide et dépose la facture dans les 30 s.'); }
  };
  // Transmission en cours : on relit la facture toutes les 5 s jusqu'au résultat (id Super PDP ou erreur).
  const cbs = useRef({ onChange, onError, onFlash }); cbs.current = { onChange, onError, onFlash };
  useEffect(() => {
    if (!inv.einvoice_requested_at || inv.einvoice_id || inv.einvoice_error) return;
    const t = setInterval(() => { void readSalesInvoice(inv.id).then((r) => { if (r && (r.einvoice_id || r.einvoice_error)) { cbs.current.onChange(r); if (r.einvoice_error) cbs.current.onError(`Transmission refusée : ${r.einvoice_error}`); else cbs.current.onFlash(`Facture ${r.number} transmise — ${einvoiceLabel(r.einvoice_status)}.`); } }); }, 5000);
    return () => clearInterval(t);
  }, [inv.id, inv.einvoice_requested_at, inv.einvoice_id, inv.einvoice_error]);
  const openPdf = async () => {
    if (inv.pdf_path) { const u = await invoicePdfUrl(inv.pdf_path); if (u) window.open(u, '_blank'); else onError('PDF introuvable : « Régénérer ».'); return; }
    setBusy('preview');
    try { const b = await previewInvoicePdf(inv, cfg); window.open(URL.createObjectURL(b), '_blank'); } catch (e) { onError(`Aperçu : ${e instanceof Error ? e.message : String(e)}`); }
    setBusy(null);
  };
  const send = async () => {
    if (!me.userId || !me.email) { onError('Connecte-toi avec ton adresse Google Workspace.'); return; }
    if (!mailTo.trim()) { onError('Adresse du client manquante.'); return; }
    setBusy('send');
    const e = await sendInvoiceToClient(inv, mailTo, mailBody, { userId: me.userId, email: me.email, displayName: me.displayName });
    setBusy(null);
    if (e) onError(e); else { onFlash(`Facture ${inv.number} en file d'envoi vers ${mailTo} — le serveur l'envoie dans les 20 s.`); setMailOpen(false); onChange({ ...inv, sent_at: new Date().toISOString() }); }
  };
  const field = (label: string, value: string | number | null | undefined, onBlur: (v: string) => void, type = 'text', cls = '', always = false) => (
    <label className={`text-xs text-slate-600 ${cls}`}>{label}<input type={type} defaultValue={value ?? ''} disabled={!draft && !always} onBlur={(e) => { if (e.target.value !== String(value ?? '')) onBlur(e.target.value); }} className={`${input} mt-0.5 disabled:bg-slate-50 disabled:text-slate-700`} /></label>
  );
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <h3 className="text-base font-semibold text-slate-900">{inv.number ? `${inv.kind === 'avoir' ? 'Avoir' : 'Facture'} ${inv.number}` : 'Brouillon de facture'}</h3>
        {inv.kind === 'avoir' && credited && <span className="text-xs text-slate-500">annule la facture {credited.number} du {fmtDate(credited.issue_date)}</span>}
        {inv.credit_note_id && <span className="text-xs text-slate-500">annulée par un avoir</span>}
        <span className={`text-[11px] font-medium rounded-full px-2 py-0.5 ${STATUS_CLS[inv.status]}`}>{inv.kind === 'avoir' && inv.status === 'emise' ? 'Émis' : STATUS_LABEL[inv.status]}</span>
        {inv.transaction_id && <a href={`/admin`} className="text-xs text-brand-ocean hover:underline flex items-center gap-1"><ExternalLink className="w-3 h-3" /> dossier de vente</a>}
        <div className="ml-auto flex gap-2 flex-wrap">
          <button onClick={() => void openPdf()} disabled={busy === 'preview'} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50">{busy === 'preview' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />} {inv.pdf_path ? 'Voir le PDF' : 'Aperçu PDF'}</button>
          {!draft && inv.number && <button onClick={() => { setBusy('regen'); void regenerateInvoicePdf(inv, cfg).then((e) => { setBusy(null); if (e) onError(e); else onFlash('PDF régénéré.'); }); }} disabled={busy === 'regen'} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50" title="Refaire le PDF à l'identique (même numéro, mêmes données)"><RefreshCw className="w-4 h-4" /> Régénérer</button>}
          {inv.status === 'emise' && <button onClick={() => setMailOpen((o) => !o)} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-brand-ocean bg-white text-brand-ocean hover:bg-blue-50"><Send className="w-4 h-4" /> Envoyer au client</button>}
          {!draft && inv.number && inv.status !== 'annulee' && <button onClick={() => { setBusy('inqom'); void toInqom(inv).then((ok) => { setBusy(null); if (ok) { onChange({ ...inv, inqom_sent_at: new Date().toISOString() }); onFlash(`${inv.kind === 'avoir' ? 'Avoir' : 'Facture'} ${inv.number} en file d'envoi vers Inqom.`); } }); }} disabled={busy === 'inqom'} className={`flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border bg-white hover:bg-slate-50 disabled:opacity-50 ${inv.inqom_sent_at ? 'border-slate-200 text-slate-500' : 'border-slate-300 text-slate-700'}`} title={inv.inqom_sent_at ? `Déposé chez Inqom le ${fmtDate(inv.inqom_sent_at)} — renvoyer` : 'Déposer le PDF dans la boîte Inqom des ventes'}>{busy === 'inqom' ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookOpen className="w-4 h-4" />} {inv.inqom_sent_at ? 'Inqom ✓' : 'Transmettre à Inqom'}</button>}
          {(inv.status === 'emise' || inv.status === 'payee') && inv.number && !inv.einvoice_id && <button onClick={() => void transmit()} disabled={busy === 'einvoice' || (!!inv.einvoice_requested_at && !inv.einvoice_error)} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-violet-300 bg-white text-violet-800 hover:bg-violet-50 disabled:opacity-50" title="Facturation électronique : Factur-X, acheminement au client par la plateforme agréée, e-reporting à l'administration">{busy === 'einvoice' || (inv.einvoice_requested_at && !inv.einvoice_error) ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />} {inv.einvoice_error ? 'Réessayer la transmission' : inv.einvoice_requested_at ? 'Transmission en cours…' : 'Transmettre (e-facture)'}</button>}
          {inv.status === 'emise' && inv.kind !== 'avoir' && <button onClick={() => { const d = prompt('Date du paiement (AAAA-MM-JJ)', new Date().toISOString().slice(0, 10)); if (d) void save({ status: 'payee', paid_at: new Date(d).toISOString() }); }} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"><Check className="w-4 h-4" /> Payée</button>}
          {(inv.status === 'emise' || inv.status === 'payee') && inv.kind !== 'avoir' && <button onClick={() => void cancel()} disabled={busy === 'cancel'} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-red-300 bg-white text-red-700 hover:bg-red-50 disabled:opacity-50" title="Une facture émise ne s'efface jamais : un avoir du même montant l'annule">{busy === 'cancel' ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />} Annuler par un avoir</button>}
          {draft && <button onClick={() => { if (confirm('Supprimer ce brouillon ?')) void deleteDraftInvoice(inv.id).then((e) => (e ? onError(e) : onDeleted())); }} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-red-50 hover:text-red-700"><Trash2 className="w-4 h-4" /> Supprimer</button>}
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
        </div>
      </div>
      {mailOpen && (
        <div className="border border-blue-200 bg-blue-50/50 rounded-lg p-3 space-y-2">
          <label className="text-xs text-slate-600">À<input value={mailTo} onChange={(e) => setMailTo(e.target.value)} className={`${input} mt-0.5`} /></label>
          <label className="text-xs text-slate-600">Texte<textarea value={mailBody} onChange={(e) => setMailBody(e.target.value)} rows={6} className={`${input} mt-0.5`} /></label>
          <p className="text-[11px] text-slate-500">Envoyé depuis {me.email}, PDF « Facture {inv.number}.pdf » joint, ta signature ajoutée par le serveur. Le mail se retrouve dans le dossier de vente.</p>
          <button onClick={() => void send()} disabled={busy === 'send'} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg bg-brand-ocean text-white hover:bg-brand-encre disabled:opacity-50">{busy === 'send' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Envoyer</button>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Client</p>
          {field('Raison sociale', inv.client.name, (v) => setClient('name', v))}
          {field('Adresse', inv.client.address, (v) => setClient('address', v))}
          <div className="grid grid-cols-3 gap-2">{field('Code postal', inv.client.postal_code, (v) => setClient('postal_code', v))}{field('Ville', inv.client.city, (v) => setClient('city', v), 'text', 'col-span-2')}</div>
          <div className="grid grid-cols-2 gap-2">{field('Pays', inv.client.country, (v) => setClient('country', v))}{field('SIREN / n° d\'entreprise', inv.client.siren, (v) => setClient('siren', v))}</div>
          <div className="grid grid-cols-2 gap-2">{field('N° TVA intracommunautaire', inv.client.vat_number, (v) => setClient('vat_number', v))}{field('E-mail', inv.client.email, (v) => setClient('email', v), 'text', '', true)}</div>
          {inv.client.vat_number && (
            <div className="flex items-center gap-2 text-xs">
              <button onClick={() => void checkVies()} disabled={vies.pending || !draft} className="flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50">{vies.pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />} Vérifier VIES</button>
              <span className={inv.vies?.valid === true ? 'text-emerald-700' : inv.vies?.valid === false ? 'text-red-700' : 'text-slate-500'}>{vies.text ?? (inv.vies?.checked_at ? `${inv.vies.valid ? 'Valide' : 'Invalide'} (VIES, ${fmtDate(inv.vies.checked_at)})${inv.vies.name ? ` — ${inv.vies.name}` : ''}` : 'non vérifié')}</span>
            </div>
          )}
        </div>
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Véhicule</p>
          <div className="grid grid-cols-2 gap-2">{field('Marque', inv.vehicle.brand, (v) => setVehicle('brand', v))}{field('Modèle', inv.vehicle.model, (v) => setVehicle('model', v))}</div>
          <div className="grid grid-cols-2 gap-2">{field('VIN', inv.vehicle.vin, (v) => setVehicle('vin', v))}{field('Immatriculation', inv.vehicle.plate, (v) => setVehicle('plate', v))}</div>
          <div className="grid grid-cols-2 gap-2">{field('1re mise en circulation', inv.vehicle.first_registration, (v) => setVehicle('first_registration', v), 'date')}{field('Kilométrage', inv.vehicle.mileage, (v) => setVehicle('mileage', v), 'number')}</div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide pt-2">Dates</p>
          <div className="grid grid-cols-2 gap-2">
            {field('Date de facture', inv.issue_date, (v) => void save({ issue_date: v || null, due_date: v ? dueDateFrom(v, cfg.payment_days) : inv.due_date }), 'date')}
            {field('Échéance', inv.due_date, (v) => void save({ due_date: v || null }), 'date')}
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">TVA</p>
        <div className="flex flex-wrap gap-1.5">
          {REGIMES.map((r) => <button key={r} disabled={!draft} onClick={() => void save({ regime: r })} title={REGIME_HELP[r]} className={`text-xs rounded-full px-2.5 py-1 border ${inv.regime === r ? 'bg-brand-ocean text-white border-brand-ocean' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'} disabled:opacity-70`}>{REGIME_LABEL[r]}</button>)}
        </div>
        <p className="text-xs text-slate-600">{REGIME_HELP[inv.regime]}</p>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Lignes</p>
        <table className="w-full text-sm">
          <thead><tr className="text-xs text-slate-500 text-left"><th className="py-1">Désignation</th><th className="py-1 w-16">Qté</th><th className="py-1 w-32">PU HT</th>{inv.regime === 'normale' && <th className="py-1 w-20">TVA %</th>}<th className="py-1 w-32 text-right">Total HT</th>{draft && <th className="w-8" />}</tr></thead>
          <tbody>
            {inv.lines.map((l, i) => (
              <tr key={i}>
                <td className="py-1 pr-2"><input defaultValue={l.label} disabled={!draft} onBlur={(e) => e.target.value !== l.label && setLine(i, { label: e.target.value })} className={`${input} disabled:bg-slate-50`} /></td>
                <td className="py-1 pr-2"><input type="number" defaultValue={l.qty} disabled={!draft} onBlur={(e) => Number(e.target.value) !== l.qty && setLine(i, { qty: Number(e.target.value) })} className={`${input} disabled:bg-slate-50`} /></td>
                <td className="py-1 pr-2"><input type="number" step="0.01" defaultValue={l.unit_ht} disabled={!draft} onBlur={(e) => Number(e.target.value) !== l.unit_ht && setLine(i, { unit_ht: Number(e.target.value) })} className={`${input} disabled:bg-slate-50`} /></td>
                {inv.regime === 'normale' && <td className="py-1 pr-2"><input type="number" defaultValue={l.vat_rate ?? inv.vat_rate} disabled={!draft} onBlur={(e) => setLine(i, { vat_rate: Number(e.target.value) })} className={`${input} disabled:bg-slate-50`} /></td>}
                <td className="py-1 text-right font-medium text-slate-900">{fmtEur((Number(l.qty) || 0) * (Number(l.unit_ht) || 0))}</td>
                {draft && <td className="py-1 text-right"><button onClick={() => void save({ lines: inv.lines.filter((_, j) => j !== i) })} className="text-slate-400 hover:text-red-600"><X className="w-4 h-4" /></button></td>}
              </tr>
            ))}
          </tbody>
        </table>
        {draft && <button onClick={() => void save({ lines: [...inv.lines, { label: '', qty: 1, unit_ht: 0, vat_rate: inv.vat_rate }] })} className="text-xs text-brand-ocean hover:underline flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Ajouter une ligne</button>}
        <div className="flex justify-end text-sm">
          <div className="w-72 space-y-1">
            <div className="flex justify-between text-slate-600"><span>Total HT</span><span>{fmtEur(totals.ht)}</span></div>
            <div className="flex justify-between text-slate-600"><span>TVA{inv.regime === 'normale' ? ` ${inv.vat_rate} %` : ''}</span><span>{inv.regime === 'normale' ? fmtEur(totals.vat) : 'néant'}</span></div>
            <div className="flex justify-between font-semibold text-slate-900 border-t border-slate-200 pt-1"><span>Net à payer</span><span>{fmtEur(totals.ttc)}</span></div>
          </div>
        </div>
      </div>

      {(inv.einvoice_id || inv.einvoice_error) && (
        <div className={`rounded-lg border px-3 py-2 text-xs space-y-1 ${inv.einvoice_error || (inv.einvoice_status && EINVOICE_BAD.test(inv.einvoice_status)) ? 'border-red-200 bg-red-50/60' : 'border-violet-200 bg-violet-50/40'}`}>
          <div className="flex items-center gap-2 flex-wrap">
            <Zap className="w-3.5 h-3.5 text-violet-700" />
            <span className="font-medium text-slate-800">Facturation électronique</span>
            {inv.einvoice_id ? <span className="text-slate-600">— {einvoiceLabel(inv.einvoice_status)}{inv.einvoice_sent_at ? ` · transmise le ${fmtDate(inv.einvoice_sent_at)}` : ''}{inv.paid_reported_at ? ' · encaissement déclaré' : ''}</span> : <span className="text-red-700">— {inv.einvoice_error}</span>}
            {inv.facturx_path && <button onClick={() => void invoicePdfUrl(inv.facturx_path!).then((u) => u && window.open(u, '_blank'))} className="ml-auto text-brand-ocean hover:underline flex items-center gap-1"><FileText className="w-3 h-3" /> Factur-X</button>}
          </div>
          {(inv.einvoice_events ?? []).length > 0 && (
            <ul className="text-slate-600 space-y-0.5">
              {[...(inv.einvoice_events ?? [])].reverse().map((e, i) => <li key={e.id ?? i}><span className="text-slate-400">{new Date(e.created_at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span> · {einvoiceLabel(e.status_code)}{e.reason ? ` — ${e.reason}` : ''}</li>)}
            </ul>
          )}
        </div>
      )}

      <label className="text-xs text-slate-600 block">Observations (sur la facture)<textarea defaultValue={inv.notes ?? ''} disabled={!draft} onBlur={(e) => e.target.value !== (inv.notes ?? '') && void save({ notes: e.target.value || null })} rows={2} className={`${input} mt-0.5 disabled:bg-slate-50`} /></label>

      {draft && (
        <div className="flex items-start gap-3 flex-wrap border-t border-slate-100 pt-3">
          {missing.length > 0 ? (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-start gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /><span>Émission bloquée tant qu'il manque : {missing.join(' · ')}.</span></p>
          ) : <p className="text-xs text-emerald-800">Tout y est : la facture peut être émise.</p>}
          <button onClick={() => void issue()} disabled={missing.length > 0 || busy === 'issue'} className="ml-auto flex items-center gap-1.5 text-sm px-4 py-2 rounded-lg bg-brand-ocean text-white hover:bg-brand-encre disabled:opacity-50">{busy === 'issue' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Émettre {formatInvoiceNumber(cfg)}</button>
        </div>
      )}
    </div>
  );
}
