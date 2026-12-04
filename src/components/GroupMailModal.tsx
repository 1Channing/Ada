/**
 * RELANCE GROUPÉE DEPUIS LA CARTE (07/11, Channing : « une fois qu'on peut trier par catégorie / pays / marques,
 * envoyer un mail à plusieurs personnes sans qu'eux puissent voir tous les mails associés, les cc »).
 *
 * Un e-mail PAR destinataire : chacun ne voit que son adresse. Les envois passent par la file d'e-mails des
 * dossiers (dossier_emails), que le worker envoie au nom de la personne connectée, un par un, avec son journal
 * (statut par destinataire ici même). Rien n'est envoyé depuis le navigateur.
 *
 * 07/11 (suite) : « ouvrir un pop avec un mail type pour chaque catégorie sélectionnée ; pour les loueurs un mail
 * type en anglais demandant les listes à jour ». La fenêtre a un onglet par catégorie présente dans la sélection,
 * chacun pré-rempli avec son modèle (loueurs : anglais ; les autres : français pour les pays francophones, anglais
 * sinon, basculable). Chaque destinataire reçoit le texte de SA catégorie, champs remplis pour lui.
 *
 * 26/11 (Channing, sur la Carte avec le Danemark coché) : huit langues (la langue proposée suit le pays des
 * destinataires), trois thèmes — Achat (leur liste), Vente (nos véhicules : lien des bonnes affaires), Relance —,
 * et des PDF joints à chaque e-mail (déposés une fois dans le storage, joints par le worker). Les modèles vivent
 * dans src/lib/mail/groupTemplates.ts. Rappel affiché : un e-mail par destinataire, expéditeur = compte connecté,
 * signature du compte (image déposée dans Mon compte + signature Gmail) ajoutée par le serveur.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { X, Mail, Loader2, Check, AlertTriangle, Paperclip, FileText, Trash2, Sparkles, Languages } from 'lucide-react';
import { useAuth } from '../services/auth';
import { recipientOptions, defaultRecipient, recipientFirstName, type RecipientOption } from '../lib/network/recipients';
import { queueGroupMailRewrite, getGroupMailTask, type GroupMailTaskResult } from '../services/agents';
import { queueContactEmail, listBatchEmails, uploadRelanceAttachment } from '../services/dossierEmails';
import { groupTemplate, replyTemplate, mailLangOfCountry, MAIL_LANGS, MAIL_LANG_LABEL, MAIL_THEMES, MAIL_THEME_LABEL, MAIL_THEME_HINT, type MailLang, type MailTheme } from '../lib/mail/groupTemplates';
import { KIND_LABEL, type NetworkContact, type ContactKind } from '../services/network';
import { COUNTRY_NAMES } from '../data/cities';
import { replySubject } from '../lib/agents/mail';

type Draft = { subject: string; body: string; lang: MailLang; theme: MailTheme; translation?: string | null; translatedOf?: string; alertes?: string[] };

/** Langue proposée : celle du pays des destinataires quand ils la partagent tous (Danemark → danois) ; anglais sinon,
 *  et toujours pour les loueurs (07/11). Modifiable dans la fenêtre. */
function defaultLang(kind: ContactKind, members: NetworkContact[]): MailLang {
  if (kind === 'loueur' || members.length === 0) return 'en';
  const langs = new Set(members.map((c) => mailLangOfCountry(c.country)));
  return langs.size === 1 ? [...langs][0] : 'en';
}

/** 27/11 (Channing : « envoyer un mail de prospection directement depuis la fiche client ») : la même fenêtre, pour une seule fiche. */
/** RELANCE DANS LE FIL (03/12, Channing : « une fois ces 3 jours passés, une petite relance possible ») : `replyTo` =
 *  l'e-mail précédent de la fiche ; la fenêtre s'ouvre sur le modèle Relance, objet « Re: … », et le worker empile
 *  l'envoi sous le premier e-mail chez le destinataire (In-Reply-To, même fil Gmail). */
export type ReplyTarget = { id: string; subject: string; /** relance (défaut) = modèle Relance ; reponse = réponse à un mail reçu. */ mode?: 'relance' | 'reponse'; /** L'adresse qui nous a écrit (réponse) : proposée en premier. */ to?: string | null; /** Le texte reçu (réponse) : Dana le lit pour répondre à ce qu'il dit. */ text?: string | null };
/** EN LIGNE (04/12, Channing : « plutôt que d'ouvrir un pop-up, un onglet Diffusion ») : le même composeur, sans voile ni
 *  fenêtre, posé dans une page ; les destinataires peuvent changer pendant qu'on écrit (filtres de l'onglet). */
export function GroupMailModal(props: Parameters<typeof GroupMailComposer>[0]) {
  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-4" onClick={props.onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[92vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <GroupMailComposer {...props} />
      </div>
    </div>
  );
}

export function GroupMailComposer({ contacts, scope, onClose, replyTo, replyFor, theme, extraParagraph, title, unchecked, hints, embedded }: {
  contacts: NetworkContact[]; scope: string; onClose: () => void; replyTo?: ReplyTarget | null;
  /** Posé dans une page (onglet Diffusion) : pas de croix, « Fermer » devient « Nouvelle diffusion », les destinataires suivent la liste reçue. */
  embedded?: boolean;
  /** Relance groupée dans les fils (03/12) : l'e-mail précédent de chaque fiche, pour que chaque relance s'empile sous le sien. */
  replyFor?: (c: NetworkContact) => { id: string } | null;
  /** Thème d'ouverture (défaut : Achat ; Relance pour la relance groupée des « à relancer »). */
  theme?: MailTheme;
  /** DIFFUSION D'UNE OFFRE (04/12) : le paragraphe « nos véhicules » glissé après la salutation ; le titre ; les fiches
   *  proposées décochées (écrites depuis peu) avec la raison, et une note sous chaque fiche (ses marques). */
  extraParagraph?: string | null;
  title?: string | null;
  unchecked?: Map<string, string>;
  hints?: Map<string, string>;
}) {
  const single = contacts.length === 1 ? contacts[0] : null;
  const { userId, email, displayName } = useAuth();
  // DESTINATAIRE = LE DÉCISIONNAIRE (27/11) : parmi l'adresse de la fiche et ses personnes, l'acheteur VO d'abord, puis le
  // responsable, puis l'interlocuteur principal ; l'adresse générale en repli ; jamais un vendeur d'office. Changeable par fiche.
  // 03/12 : pour une réponse, l'adresse qui nous a écrit passe devant (elle peut ne pas être sur la fiche).
  const options = useMemo(() => new Map(contacts.map((c) => {
    const opts = recipientOptions(c);
    const to = (replyTo?.to ?? '').trim();
    if (to && single && !opts.some((o) => o.email.toLowerCase() === to.toLowerCase())) opts.unshift({ key: 'reply', email: to, name: null, role: 'inconnu' as RecipientOption['role'], roleText: null, label: `${to} · nous a écrit`, main: false, generic: false });
    return [c.id, opts];
  })), [contacts, replyTo?.to, single]);
  const withMail = useMemo(() => contacts.filter((c) => (options.get(c.id)?.length ?? 0) > 0), [contacts, options]);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const recipientOf = (c: NetworkContact): RecipientOption | null => {
    const opts = options.get(c.id) ?? [];
    return opts.find((o) => o.key === chosen[c.id]) ?? (replyTo?.to ? opts.find((o) => o.email.toLowerCase() === replyTo.to!.toLowerCase()) ?? null : null) ?? defaultRecipient(c);
  };
  const [picked, setPicked] = useState<Set<string>>(() => new Set(withMail.filter((c) => !unchecked?.has(c.id)).map((c) => c.id)));
  // En ligne : la liste reçue change avec les filtres — une fiche qui arrive est cochée (sauf écrite depuis peu), une fiche qui part est oubliée ; les décoches de la main sont gardées.
  const known = useRef<Set<string>>(new Set(withMail.map((c) => c.id)));
  useEffect(() => {
    if (!embedded) return;
    const ids = new Set(withMail.map((c) => c.id));
    setPicked((p) => {
      const n = new Set([...p].filter((id) => ids.has(id)));
      for (const id of ids) if (!known.current.has(id) && !unchecked?.has(id)) n.add(id);
      return n;
    });
    known.current = ids;
  }, [embedded, withMail, unchecked]);
  // Un brouillon par catégorie présente, pré-rempli avec le modèle de la catégorie.
  const kinds = useMemo(() => (Object.keys(KIND_LABEL) as ContactKind[]).filter((k) => withMail.some((c) => c.kind === k)), [withMail]);
  const [drafts, setDrafts] = useState<Partial<Record<ContactKind, Draft>>>(() => {
    const d: Partial<Record<ContactKind, Draft>> = {};
    for (const k of (Object.keys(KIND_LABEL) as ContactKind[])) {
      const members = withMail.filter((c) => c.kind === k);
      if (members.length === 0) continue;
      const lang = defaultLang(k, members);
      d[k] = replyTo
        ? (replyTo.mode === 'reponse'
          ? { ...replyTemplate(lang), subject: replySubject(replyTo.subject), lang, theme: 'reponse' }
          : { ...groupTemplate('relance', k, lang), subject: replySubject(replyTo.subject), lang, theme: 'relance' })
        : { ...groupTemplate(theme ?? 'achat', k, lang), lang, theme: theme ?? 'achat' };
      // Le paragraphe de l'offre : juste après la salutation (première ligne du modèle).
      if (extraParagraph?.trim()) { const [hello, ...rest] = d[k]!.body.split('\n\n'); d[k] = { ...d[k]!, body: [hello, extraParagraph.trim(), ...rest].join('\n\n') }; }
    }
    return d;
  });
  const [tab, setTab] = useState<ContactKind | null>(kinds[0] ?? null);
  // En ligne : une catégorie qui apparaît reçoit son brouillon (modèle du thème, paragraphe de l'offre compris).
  useEffect(() => {
    if (!embedded) return;
    setDrafts((d) => {
      let next = d;
      for (const k of kinds) {
        if (next[k]) continue;
        const lang = defaultLang(k, withMail.filter((c) => c.kind === k));
        let body = groupTemplate(theme ?? 'achat', k, lang).body;
        if (extraParagraph?.trim()) { const [hello, ...rest] = body.split('\n\n'); body = [hello, extraParagraph.trim(), ...rest].join('\n\n'); }
        next = { ...next, [k]: { ...groupTemplate(theme ?? 'achat', k, lang), body, lang, theme: theme ?? 'achat' } };
      }
      return next;
    });
    setTab((t) => (t && kinds.includes(t) ? t : kinds[0] ?? null));
  }, [embedded, kinds, withMail, theme, extraParagraph]);
  const [sending, setSending] = useState(false);
  const [batch, setBatch] = useState<{ id: string; rows: Array<{ id: string; to_email: string; status: string; error: string | null }> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Suivi des envois : relu toutes les 5 s tant qu'il reste des mails en file.
  useEffect(() => {
    if (!batch) return;
    const pending = batch.rows.some((r) => r.status === 'queued' || r.status === 'sending');
    if (!pending) return;
    const t = setInterval(() => { void listBatchEmails(batch.id).then((rows) => setBatch((b) => (b ? { ...b, rows } : b))); }, 5000);
    return () => clearInterval(t);
  }, [batch]);

  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const recipients = withMail.filter((c) => picked.has(c.id));
  const firstName = (c: NetworkContact) => recipientFirstName(recipientOf(c));
  // Nom + société seulement : la signature Gmail enregistrée de l'expéditeur est ajoutée par le serveur (07/11).
  const signature = `${displayName || email || ''}\nMC Export`;
  const render = (tpl: string, c: NetworkContact) => tpl
    .replace(/\{prenom\}/gi, firstName(c)).replace(/\{societe\}/gi, c.name).replace(/\{ville\}/gi, c.city ?? '')
    .replace(/\{pays\}/gi, COUNTRY_NAMES[c.country] ?? c.country).replace(/\{signature\}/gi, signature)
    // Prénom inconnu : « Beste , » / « Hej , » / « Guten Tag , » → la salutation seule (27/11 : seuls Bonjour et Hello étaient rattrapés).
    .replace(/^([^\n{}]{2,24}?) ,(?=\s*$)/m, '$1,');
  const setDraft = (k: ContactKind, patch: Partial<Draft>) => setDrafts((d) => ({ ...d, [k]: { ...(d[k] as Draft), ...patch } }));
  const applyTemplate = (k: ContactKind, patch: { lang?: MailLang; theme?: MailTheme }) => setDrafts((d) => {
    const cur = d[k] as Draft; const lang = patch.lang ?? cur.lang; const theme = patch.theme ?? cur.theme;
    return { ...d, [k]: { ...groupTemplate(theme, k, lang), lang, theme } };
  });
  // PDF joints (26/11) : les mêmes pour tous les destinataires de la relance, déposés au moment de l'envoi.
  const [files, setFiles] = useState<File[]>([]);
  // DANA RÉÉCRIT OU TRADUIT (27/11) : une tâche de l'agente, relue toutes les 4 s ; le résultat remplace l'objet et le texte
  // de l'onglet, la traduction française s'affiche dessous. Le mail reste signé par la personne connectée.
  const [aiNote, setAiNote] = useState('');
  const [aiTask, setAiTask] = useState<{ id: string; kind: ContactKind; mode: 'reecrire' | 'traduire'; since: number } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  useEffect(() => {
    if (!aiTask) return;
    const t = setInterval(() => {
      void getGroupMailTask(aiTask.id).then((r) => {
        if (!r) return;
        if (r.status === 'terminee' && r.result) {
          const res = r.result as GroupMailTaskResult;
          setDrafts((d) => ({ ...d, [aiTask.kind]: { ...(d[aiTask.kind] as Draft), subject: res.objet, body: res.corps, translation: res.traduction_fr, translatedOf: res.corps, alertes: res.alertes ?? [] } }));
          setAiTask(null); if (aiTask.mode === 'reecrire') setAiNote('');
        } else if (r.status === 'echec' || r.status === 'annulee') { setAiError(r.error || 'Dana n\'a pas pu faire la réécriture.'); setAiTask(null); }
        else if (Date.now() - aiTask.since > 4 * 60_000) { setAiError('Dana n\'a pas répondu en 4 minutes : la tâche continue dans l\'onglet Agents, réessaie plus tard.'); setAiTask(null); }
      });
    }, 4000);
    return () => clearInterval(t);
  }, [aiTask]);
  const askDana = async (k: ContactKind, mode: 'reecrire' | 'traduire') => {
    const d = drafts[k]; if (!d) return;
    if (mode === 'reecrire' && !aiNote.trim()) { setAiError('Écris d\'abord ce que Dana doit changer.'); return; }
    setAiError(null);
    const ex = recipients.find((c) => c.kind === k) ?? withMail.find((c) => c.kind === k);
    const r = await queueGroupMailRewrite('dana', {
      objet: d.subject, corps: d.body, langue: d.lang, theme: MAIL_THEME_LABEL[d.theme], categorie: KIND_LABEL[k], signataire: displayName || email || 'Channing',
      n: recipients.filter((c) => c.kind === k).length, exemple: ex ? { societe: ex.name, prenom: firstName(ex), pays: COUNTRY_NAMES[ex.country] ?? ex.country } : null, mode,
      // 04/12 : une réponse, pas une relance — Dana lit le mail reçu et répond à ce qu'il dit.
      recu: replyTo?.mode === 'reponse' ? { de: replyTo.to ?? '', objet: replyTo.subject, texte: (replyTo.text ?? '').slice(0, 6000) } : null,
    }, aiNote, userId);
    if (r.error || !r.id) { setAiError(r.error ?? 'Demande impossible.'); return; }
    setAiTask({ id: r.id, kind: k, mode, since: Date.now() });
  };
  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const picked = [...list]; // copie : la FileList de l'input est vidée juste après (value = '')
    const bad = picked.filter((f) => !(f.type === 'application/pdf' || /\.pdf$/i.test(f.name)));
    if (bad.length) setError(`PDF seulement : ${bad.map((f) => f.name).join(', ')}`); else setError(null);
    setFiles((cur) => [...cur, ...picked.filter((f) => !bad.includes(f) && !cur.some((c) => c.name === f.name && c.size === f.size))]);
  };
  const missing = kinds.filter((k) => recipients.some((c) => c.kind === k) && (!drafts[k]?.subject.trim() || !drafts[k]?.body.trim()));

  const send = async () => {
    if (!email || !userId) { setError('Connecte-toi avec ton adresse Google Workspace : le serveur envoie en ton nom.'); return; }
    if (recipients.length === 0) { setError('Aucun destinataire coché.'); return; }
    if (missing.length) { setError(`Il manque l'objet ou le texte pour : ${missing.map((k) => KIND_LABEL[k]).join(', ')}.`); return; }
    const pj = files.length ? ` avec ${files.length} PDF joint${files.length > 1 ? 's' : ''}` : '';
    if (!confirm(single ? `Envoyer cet e-mail à ${recipientOf(single)?.email ?? ''}${pj}, depuis ${email} ?` : `Envoyer ${recipients.length} e-mail${recipients.length > 1 ? 's' : ''} séparés, un par destinataire${pj}, depuis ${email} ?`)) return;
    setSending(true); setError(null);
    const batchId = crypto.randomUUID();
    // Les PDF d'abord : un dépôt raté = rien d'envoyé (jamais un mail sans sa pièce).
    const attachments: Array<{ path: string; name: string }> = [];
    for (const f of files) {
      const up = await uploadRelanceAttachment(batchId, f);
      if (up.error || !up.attachment) { setError(up.error ?? 'Dépôt du PDF en échec.'); setSending(false); return; }
      attachments.push(up.attachment);
    }
    const rows: Array<{ id: string; to_email: string; status: string; error: string | null }> = [];
    for (const c of recipients) {
      const d = drafts[c.kind] as Draft;
      const to = recipientOf(c)?.email ?? '';
      if (!to) continue;
      const r = await queueContactEmail({ contactId: c.id, batchId, to, subject: render(d.subject, c), body: render(d.body, c), senderEmail: email, senderName: displayName || null, sentBy: userId, attachments, replyToId: replyTo?.id ?? replyFor?.(c)?.id ?? null });
      if (r.error) { setError(r.error); break; }
      rows.push({ id: r.id!, to_email: to, status: 'queued', error: null });
    }
    setSending(false);
    if (rows.length) setBatch({ id: batchId, rows });
  };
  const copyAddresses = async () => { try { await navigator.clipboard.writeText(recipients.map((c) => recipientOf(c)?.email ?? '').filter(Boolean).join(', ')); setError(null); alert(`${recipients.length} adresse${recipients.length > 1 ? 's' : ''} copiée${recipients.length > 1 ? 's' : ''} — à coller en Cci dans ta messagerie.`); } catch { setError('Copie impossible dans ce navigateur.'); } };
  const sentCount = batch ? batch.rows.filter((r) => r.status === 'sent').length : 0;
  const failedRows = batch ? batch.rows.filter((r) => r.status === 'failed') : [];
  const current = tab ? drafts[tab] : undefined;
  const previewFor = tab ? recipients.find((c) => c.kind === tab) ?? withMail.find((c) => c.kind === tab) : undefined;

  return (
    <>
        <div className="flex items-start justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2"><Mail className="w-5 h-5 text-brand-ocean" /> {title ?? (single ? (replyTo ? `${replyTo.mode === 'reponse' ? 'Réponse' : 'Relance'} à ${single.name}` : `E-mail à ${single.name}`) : 'Relance groupée')}</h2>
            {replyTo?.mode === 'reponse' && replyTo.text && (
              <details className="mt-1 text-xs text-slate-600"><summary className="cursor-pointer text-slate-500">Le mail auquel tu réponds{replyTo.to ? ` (${replyTo.to})` : ''}</summary><pre className="whitespace-pre-wrap font-sans mt-1 max-h-40 overflow-auto border border-slate-200 rounded-lg p-2 bg-slate-50">{replyTo.text}</pre></details>
            )}
            <p className="text-xs text-slate-500 mt-0.5">{scope} · {withMail.length} contact{withMail.length > 1 ? 's' : ''} avec une adresse{contacts.length > withMail.length ? ` (${contacts.length - withMail.length} sans adresse, hors envoi)` : ''}. <span className="font-medium text-slate-700">Un e-mail séparé par destinataire : personne ne voit les autres</span> (ni en copie, ni en Cci — chaque message n'a qu'une adresse). Expéditeur : <span className="font-medium text-slate-700">{email ?? '—'}</span> (le compte connecté, vérifié par le serveur). Ta signature (image de Mon compte, et signature Gmail) est ajoutée sous chaque e-mail.</p>
          </div>
          {!embedded && <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100 text-slate-500"><X className="w-5 h-5" /></button>}
        </div>
        {batch ? (
          <div className="px-5 py-4 overflow-auto space-y-3">
            <p className="text-sm text-slate-700">{sentCount} / {batch.rows.length} envoyé{sentCount > 1 ? 's' : ''}{sentCount < batch.rows.length && failedRows.length < batch.rows.length - sentCount ? ' — le serveur envoie les autres un par un (toutes les 20 s environ), tu peux fermer cette fenêtre.' : '.'}</p>
            <ul className="text-xs divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {batch.rows.map((r) => (
                <li key={r.id} className="flex items-center gap-2 px-3 py-1.5">
                  {r.status === 'sent' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : r.status === 'failed' ? <AlertTriangle className="w-3.5 h-3.5 text-red-600" /> : <Loader2 className="w-3.5 h-3.5 text-slate-400 animate-spin" />}
                  <span className="text-slate-800">{r.to_email}</span>
                  <span className="ml-auto text-slate-500">{r.status === 'sent' ? 'envoyé' : r.status === 'failed' ? `échec : ${r.error ?? ''}` : r.status === 'sending' ? 'envoi…' : 'en file'}</span>
                </li>
              ))}
            </ul>
            <button onClick={embedded ? () => setBatch(null) : onClose} className="text-sm px-3 py-1.5 rounded-lg bg-slate-900 text-white">{embedded ? 'Nouvelle diffusion' : 'Fermer'}</button>
          </div>
        ) : (
          <div className={`flex-1 min-h-0 grid md:grid-cols-[300px_1fr] ${embedded ? 'max-h-[75vh]' : ''}`}>
            <div className="border-r border-slate-200 overflow-auto p-3 space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                <span>{recipients.length} coché{recipients.length > 1 ? 's' : ''}</span>
                <span><button onClick={() => setPicked(new Set(withMail.map((c) => c.id)))} className="text-brand-ocean hover:underline">tous</button> · <button onClick={() => setPicked(new Set())} className="text-brand-ocean hover:underline">aucun</button></span>
              </div>
              {withMail.length === 0 && <p className="text-xs text-slate-500">Aucun contact de la sélection n'a d'adresse e-mail.</p>}
              {kinds.map((k) => (
                <div key={k}>
                  <p className="text-[11px] uppercase tracking-wide text-slate-400 mt-2 mb-0.5 px-2">{KIND_LABEL[k]}</p>
                  {withMail.filter((c) => c.kind === k).map((c) => (
                    <label key={c.id} className="flex items-start gap-2 text-xs rounded-lg px-2 py-1.5 hover:bg-slate-50 cursor-pointer">
                      <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} className="mt-0.5" />
                      <span className="min-w-0 flex-1"><span className="block font-medium text-slate-800 truncate">{c.name}</span>
                        <span className="block text-slate-500 truncate">{COUNTRY_NAMES[c.country] ?? c.country}{(options.get(c.id)?.length ?? 0) <= 1 ? ` · ${recipientOf(c)?.label ?? ''}` : ''}</span>
                        {hints?.get(c.id) && <span className="block text-[11px] text-slate-400 truncate">{hints.get(c.id)}</span>}
                        {unchecked?.get(c.id) && <span className="block text-[11px] text-amber-700">{unchecked.get(c.id)}</span>}
                        {(options.get(c.id)?.length ?? 0) > 1 && (
                          <select value={recipientOf(c)?.key ?? ''} onClick={(e) => e.stopPropagation()} onChange={(e) => setChosen((m) => ({ ...m, [c.id]: e.target.value }))} className="mt-0.5 w-full text-[11px] rounded border border-slate-200 bg-white text-slate-700 px-1 py-0.5" title="À qui écrire sur cette fiche">
                            {(options.get(c.id) ?? []).map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                          </select>
                        )}
                      </span>
                    </label>
                  ))}
                </div>
              ))}
            </div>
            <div className="p-4 space-y-3 overflow-auto">
              {kinds.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {kinds.map((k) => { const n = recipients.filter((c) => c.kind === k).length; return (
                    <button key={k} onClick={() => setTab(k)} className={`text-xs rounded-full px-2.5 py-1 border ${tab === k ? 'bg-slate-800 text-white border-slate-800' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'}`}>
                      {KIND_LABEL[k]} <span className="opacity-60">{n}</span>
                    </button>
                  ); })}
                </div>
              )}
              {tab && current && (<>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Mail type « {KIND_LABEL[tab]} » — modifiable, envoyé aux {recipients.filter((c) => c.kind === tab).length} contact{recipients.filter((c) => c.kind === tab).length > 1 ? 's' : ''} de cette catégorie</span>
                  <span className="flex items-center gap-1">Langue :
                    <select value={current.lang} onChange={(e) => applyTemplate(tab, { lang: e.target.value as MailLang })} className="px-1.5 py-0.5 rounded border border-slate-300 bg-white text-slate-800" title="Remplace l'objet et le texte par le modèle dans cette langue">
                      {MAIL_LANGS.map((l) => <option key={l} value={l}>{MAIL_LANG_LABEL[l]}</option>)}
                    </select>
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5" title="Le thème remplace l'objet et le texte par son modèle (modifiable ensuite)">
                  {MAIL_THEMES.filter((t) => t !== 'reponse' || replyTo?.mode === 'reponse').map((t) => (
                    <button key={t} onClick={() => applyTemplate(tab, { theme: t })} title={MAIL_THEME_HINT[t]} className={`text-xs rounded-full px-2.5 py-1 border ${current.theme === t ? 'bg-brand-ocean text-white border-brand-ocean' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'}`}>{MAIL_THEME_LABEL[t]}</button>
                  ))}
                </div>
                <label className="block text-xs text-slate-600">Objet
                  <input value={current.subject} onChange={(e) => setDraft(tab, { subject: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </label>
                <label className="block text-xs text-slate-600">Texte
                  <textarea value={current.body} onChange={(e) => setDraft(tab, { body: e.target.value })} rows={11} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </label>
                <p className="text-[11px] text-slate-500">Champs remplis pour chacun : <code>{'{prenom}'}</code> (interlocuteur), <code>{'{societe}'}</code>, <code>{'{ville}'}</code>, <code>{'{pays}'}</code>, <code>{'{signature}'}</code> (ton nom, MC Export). Ta signature en image et ta signature Gmail sont ajoutées dessous par le serveur.</p>
                <div className="rounded-lg border border-violet-200 bg-violet-50/40 p-3 space-y-2 text-xs">
                  <p className="flex items-center gap-1.5 font-medium text-slate-800"><Sparkles className="w-3.5 h-3.5 text-violet-600" /> Demander à Dana — le mail reste signé par toi ({displayName || email}), ta signature en image est ajoutée à l'envoi.</p>
                  <textarea value={aiNote} onChange={(e) => setAiNote(e.target.value)} rows={2} placeholder="Ta note pour Dana : ce qu'il faut changer, ajouter, retirer… (ex. « insiste sur les électriques, plus court, demande leurs volumes mensuels »)" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white" />
                  <div className="flex items-center gap-2 flex-wrap">
                    <button onClick={() => void askDana(tab, 'reecrire')} disabled={!!aiTask || !aiNote.trim()} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50">
                      {aiTask?.mode === 'reecrire' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />} Réécrire selon ma note
                    </button>
                    <button onClick={() => void askDana(tab, 'traduire')} disabled={!!aiTask || current.lang === 'fr'} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-violet-300 text-violet-800 bg-white hover:bg-violet-50 disabled:opacity-50" title={current.lang === 'fr' ? 'Le mail est déjà en français' : 'Dana rend la traduction française du texte, sans le changer'}>
                      {aiTask?.mode === 'traduire' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Languages className="w-3.5 h-3.5" />} Voir la traduction en français
                    </button>
                    {aiTask && <span className="text-slate-500">Dana travaille… (quelques dizaines de secondes)</span>}
                  </div>
                  {aiError && <p className="text-red-700">{aiError}</p>}
                  {(current.alertes ?? []).length > 0 && (
                    <ul className="text-amber-800 space-y-0.5">{current.alertes!.map((a, i) => <li key={i} className="flex items-start gap-1"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {a}</li>)}</ul>
                  )}
                  {current.translation && (
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                      <p className="text-slate-500 mb-1">Traduction française{current.translatedOf !== current.body ? ' (du texte avant tes dernières modifications)' : ''} :</p>
                      <pre className="whitespace-pre-wrap font-sans text-slate-700">{current.translation}</pre>
                    </div>
                  )}
                </div>
                {previewFor && (
                  <div className="text-xs rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <p className="text-slate-500 mb-1">Aperçu pour {previewFor.name} :</p>
                    <p className="font-medium text-slate-800">{render(current.subject, previewFor)}</p>
                    <pre className="whitespace-pre-wrap font-sans text-slate-700 mt-1">{render(current.body, previewFor)}</pre>
                  </div>
                )}
              </>)}
              <div className="rounded-lg border border-dashed border-slate-300 p-2.5 text-xs space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <Paperclip className="w-3.5 h-3.5 text-slate-500" />
                  <span className="text-slate-600">PDF joint{files.length > 1 ? 's' : ''} à chaque e-mail{files.length ? ` (${files.length})` : ' : aucun'}</span>
                  <label className="ml-auto cursor-pointer px-2 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-50">
                    Ajouter un PDF<input type="file" accept="application/pdf,.pdf" multiple className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
                  </label>
                </div>
                {files.map((f, i) => (
                  <div key={`${f.name}-${f.size}`} className="flex items-center gap-2 text-slate-700">
                    <FileText className="w-3.5 h-3.5 text-red-600 shrink-0" /><span className="truncate">{f.name}</span><span className="text-slate-400">{(f.size / 1_000_000).toFixed(1)} Mo</span>
                    <button onClick={() => setFiles((cur) => cur.filter((_, k) => k !== i))} className="ml-auto p-0.5 rounded hover:bg-slate-100 text-slate-500" title="Retirer"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
              {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
              <div className="flex items-center gap-2 flex-wrap">
                <button onClick={() => void send()} disabled={sending || recipients.length === 0 || missing.length > 0} className="flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg bg-brand-ocean hover:bg-brand-encre text-white disabled:opacity-50">
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />} Envoyer {recipients.length} e-mail{recipients.length > 1 ? 's' : ''}
                </button>
                <button onClick={() => void copyAddresses()} disabled={recipients.length === 0} className="text-sm px-3 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50" title="Pour écrire depuis ta messagerie, en Cci">Copier les adresses (Cci)</button>
              </div>
            </div>
          </div>
        )}
    </>
  );
}
