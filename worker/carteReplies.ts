/**
 * LES RÉPONSES AUX E-MAILS DE LA CARTE (03/12, Channing : « dès qu'on a un retour / réponse par mail on puisse les
 * retrouver dans la carte ; un hub des mails envoyés via la carte, directement sur la carte »).
 *
 * Toutes les 10 minutes, pour chaque e-mail parti de la Carte depuis 30 jours (dossier_emails rattaché à une fiche,
 * fil Gmail connu), le worker relit CE fil dans la boîte de l'expéditeur (délégation domaine, droit gmail.readonly —
 * rien d'autre de la boîte n'est lu) et range ce qu'il ne connaît pas encore :
 *  - un message de la fiche → direction 'in', classé : reponse | absence | rebond | stop | antispam
 *    (même tri que les boîtes d'Ada et Dana, src/lib/agents/mail.ts) ;
 *  - un message écrit par l'expéditeur depuis Gmail lui-même (une relance à la main) → direction 'out', pour que le
 *    fil de la fiche soit complet.
 * Une vraie réponse : la fiche passe au niveau « Discussion » (le fait, comme pour Dana), et la cloche de
 * l'expéditeur sonne (user_tasks, lien vers la fiche). Les envois de la semaine sont relus au premier passage :
 * les réponses déjà arrivées sont rattrapées.
 * Sans le droit de lecture, worker_logs le dit une fois par adresse et rien ne change pour les envois.
 * Aucun contenu de mail dans les logs.
 */
import { sharedSupabase as supabase } from '../src/lib/supabaseShared';
import { mailCreds, gmailToken, GMAIL_READ_SCOPE } from './mailer';
import { headersOf, parseAddressList, stripQuoted, htmlToText, isAutoReply, isBounce, isStopRequest, isSpamChallenge, base64UrlToUtf8 } from '../src/lib/agents/mail';
import { higherLevel, relationLevelOf } from '../src/lib/network/relations';
import { contactLink } from '../src/lib/network/exchanges';

// La file des e-mails n'est pas dans les types générés : lecture non typée, comme côté front.
const db = supabase as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
const POLL_MS = 10 * 60 * 1000;
const WINDOW_DAYS = 30;
const MAX_THREADS = 300;
let running = false;
let warnedMissing = false;
let firstPass = true;
const refused = new Set<string>();

interface SentRow { id: string; contact_id: string; sender_email: string; sent_by: string | null; gmail_thread_id: string; to_email: string; subject: string }
interface GmailPart { mimeType?: string; filename?: string; headers?: Array<{ name?: string; value?: string }>; body?: { data?: string }; parts?: GmailPart[] }
interface GmailMessage { id: string; threadId: string; labelIds?: string[]; internalDate?: string; snippet?: string; payload?: GmailPart }

function textOf(part: GmailPart | undefined, acc = { text: '', html: '' }): { text: string; html: string } {
  if (!part) return acc;
  const mime = (part.mimeType ?? '').toLowerCase();
  if (!part.filename && mime === 'text/plain' && part.body?.data && !acc.text) acc.text = base64UrlToUtf8(part.body.data);
  else if (!part.filename && mime === 'text/html' && part.body?.data && !acc.html) acc.html = base64UrlToUtf8(part.body.data);
  for (const p of part.parts ?? []) textOf(p, acc);
  return acc;
}

export function startCarteReplies(): void {
  setInterval(() => void tick(), POLL_MS);
  setTimeout(() => void tick(), 45_000);
  console.log('[CARTE] lecture des réponses active (poll 10 min)');
}

async function tick(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const creds = mailCreds();
    if (!creds) return;
    const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString();
    const { data, error } = await db.from('dossier_emails')
      .select('id, contact_id, sender_email, sent_by, gmail_thread_id, to_email, subject')
      .eq('direction', 'out').eq('status', 'sent').not('contact_id', 'is', null).not('gmail_thread_id', 'is', null)
      .gte('sent_at', since).order('sent_at', { ascending: false }).limit(1000);
    if (error) {
      // Colonnes absentes (SQL du 03/12 pas encore collé) : dit une fois, réessayé à chaque passage (le collage suffit).
      if (/direction|does not exist|schema cache/i.test(error.message)) { if (!warnedMissing) { warnedMissing = true; console.warn('[CARTE] réponses non lues : colle le SQL du 03/12 (carte_echanges)'); } }
      else console.warn(`[CARTE] envois illisibles : ${error.message}`);
      return;
    }
    warnedMissing = false;
    // Un fil par (boîte, fil Gmail) : le premier envoi rencontré (le plus récent) porte la fiche.
    const threads = new Map<string, SentRow>();
    for (const r of (data ?? []) as SentRow[]) {
      const k = `${r.sender_email.toLowerCase()}|${r.gmail_thread_id}`;
      if (!threads.has(k)) threads.set(k, r);
    }
    const list = [...threads.values()].slice(0, MAX_THREADS);
    if (list.length === 0) return;
    const ids = list.map((r) => r.gmail_thread_id);
    const known = new Set<string>();
    for (let i = 0; i < ids.length; i += 100) {
      const { data: k } = await db.from('dossier_emails').select('gmail_message_id').in('gmail_thread_id', ids.slice(i, i + 100)).not('gmail_message_id', 'is', null).limit(5000);
      for (const x of (k ?? []) as Array<{ gmail_message_id: string }>) known.add(x.gmail_message_id);
    }
    const tokens = new Map<string, string>();
    let imported = 0;
    let seen = 0; // messages présents dans les fils relus (les nôtres compris) : preuve que la lecture marche
    let missing = 0;
    for (const r of list) {
      const box = r.sender_email.toLowerCase();
      if (refused.has(box)) continue;
      let token = tokens.get(box);
      if (!token) {
        try { token = await gmailToken(creds, box, GMAIL_READ_SCOPE); tokens.set(box, token); } catch (e) {
          refused.add(box);
          console.warn(`[CARTE] lecture des réponses refusée pour ${box} : ${e instanceof Error ? e.message : String(e)} — ajouter ${GMAIL_READ_SCOPE} à la délégation domaine (Google Admin)`);
          continue;
        }
      }
      try {
        const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/threads/${encodeURIComponent(r.gmail_thread_id)}?format=full`, { headers: { authorization: `Bearer ${token}` } });
        if (res.status === 404) { missing++; continue; } // fil supprimé côté Gmail
        const j = (await res.json()) as { messages?: GmailMessage[]; error?: { message?: string; status?: string } };
        if (!res.ok) {
          if (res.status === 403) { refused.add(box); console.warn(`[CARTE] lecture refusée pour ${box} (${j.error?.message ?? res.status}) — droit ${GMAIL_READ_SCOPE} à accorder`); }
          else console.warn(`[CARTE] fil ${r.gmail_thread_id} illisible (${res.status})`);
          continue;
        }
        for (const m of j.messages ?? []) {
          seen++;
          if (known.has(m.id)) continue;
          if (await importOne(r, box, m)) { known.add(m.id); imported++; }
        }
      } catch (e) {
        console.warn(`[CARTE] fil ${r.gmail_thread_id} : ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    // La première lecture après un démarrage se dit toujours (preuve que le droit de lecture marche) ; ensuite, seulement quand il y a du nouveau.
    if (imported || firstPass) console.warn(`[CARTE] ${imported} message(s) rangé(s) — ${list.length} fil(s) relu(s) dans ${tokens.size} boîte(s), ${seen} message(s) vu(s)${missing ? `, ${missing} fil(s) introuvable(s)` : ''}${refused.size ? `, ${refused.size} boîte(s) sans droit de lecture` : ''}`);
    firstPass = false;
  } finally { running = false; }
}

async function importOne(r: SentRow, box: string, m: GmailMessage): Promise<boolean> {
  const labels = m.labelIds ?? [];
  if (labels.includes('DRAFT') || labels.includes('TRASH')) return false;
  const h = headersOf(m.payload?.headers);
  const from = parseAddressList(h['from'])[0];
  if (!from?.email) return false;
  const subject = (h['subject'] ?? '').trim();
  const body = textOf(m.payload);
  const text = (body.text || htmlToText(body.html) || m.snippet || '').trim();
  const at = new Date(Number(m.internalDate) || Date.now()).toISOString();
  const rfc = (h['message-id'] ?? '').trim() || null;
  const mine = from.email.toLowerCase() === box;
  if (mine) {
    // Écrit depuis Gmail à la main : une ligne 'out' pour que le fil de la fiche soit complet.
    const { error } = await db.from('dossier_emails').insert({
      transaction_id: null, contact_id: r.contact_id, batch_id: null, kind: 'relance_contact', direction: 'out',
      to_email: parseAddressList(h['to'])[0]?.email ?? r.to_email, subject, body: stripQuoted(text), attachments: [],
      status: 'sent', sent_by: r.sent_by, sender_email: r.sender_email, sender_name: from.name || null,
      gmail_message_id: m.id, gmail_thread_id: m.threadId, rfc_message_id: rfc, sent_at: at, created_at: at,
    });
    if (error) { console.warn(`[CARTE] envoi Gmail non rangé : ${error.message}`); return false; }
    return true;
  }
  const fresh = stripQuoted(text);
  const classification = isBounce(from.email, subject, h) ? 'rebond'
    : isSpamChallenge(from.email, subject, text) ? 'antispam'
      : isAutoReply(h, subject) ? 'absence'
        : isStopRequest(fresh) ? 'stop' : 'reponse';
  const { error } = await db.from('dossier_emails').insert({
    transaction_id: null, contact_id: r.contact_id, batch_id: null, kind: 'reponse_contact', direction: 'in', classification,
    to_email: box, from_email: from.email, from_name: from.name || null, subject, body: fresh || text, attachments: [],
    status: 'received', sent_by: r.sent_by, sender_email: r.sender_email, sender_name: null,
    gmail_message_id: m.id, gmail_thread_id: m.threadId, rfc_message_id: rfc, received_at: at, created_at: at,
  });
  if (error) { console.warn(`[CARTE] réponse non rangée : ${error.message}`); return false; }
  if (classification === 'reponse' || classification === 'stop') await onReply(r, classification, from.name || from.email, subject, fresh, at);
  return true;
}

/** Une vraie réponse : niveau « Discussion » sur la fiche, cloche de l'expéditeur. Une demande d'arrêt : cloche seulement. */
async function onReply(r: SentRow, classification: 'reponse' | 'stop', who: string, subject: string, fresh: string, at: string): Promise<void> {
  const { data: c } = await db.from('network_contacts').select('id, name, relation').eq('id', r.contact_id).maybeSingle();
  const fiche = (c as { id: string; name: string; relation: string } | null) ?? null;
  const name = fiche?.name ?? who;
  if (fiche && classification === 'reponse') {
    const level = higherLevel(relationLevelOf(fiche.relation), 'discussion');
    if (level && level !== relationLevelOf(fiche.relation)) {
      const { error } = await db.from('network_contacts').update({ relation: level, updated_at: new Date().toISOString() }).eq('id', fiche.id);
      if (error) console.warn(`[CARTE] niveau « Discussion » non posé sur « ${fiche.name} » : ${error.message}`);
      else console.warn(`[CARTE] « ${fiche.name} » passe au niveau Discussion (a répondu)`);
    }
  }
  if (r.sent_by) {
    const title = classification === 'stop' ? `${name} ne souhaite plus être contacté` : `${name} a répondu`;
    const note = `${subject ? `« ${subject} »\n` : ''}${fresh.slice(0, 400)}`;
    const { error } = await db.from('user_tasks').upsert({
      assignee_id: r.sent_by, created_by: r.sent_by, key: `carte_reply:${r.contact_id}:${at}`, title: title.slice(0, 200), note: note.slice(0, 1500),
      link: contactLink(r.contact_id), due_at: new Date().toISOString(),
    }, { onConflict: 'key', ignoreDuplicates: true });
    if (error) console.warn(`[CARTE] cloche non posée : ${error.message}`);
  }
  console.warn(`[CARTE] ${classification === 'stop' ? 'demande d\'arrêt' : 'réponse'} de « ${name} » rangée dans la fiche`);
}
