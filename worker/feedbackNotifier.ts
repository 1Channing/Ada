/**
 * SIGNALEMENTS TRAITÉS → UN MOT D'ADA À L'AUTEUR (02/12, Channing : « fais un mail avec Ada à la personne qui a fait le
 * signalement en lui disant que c'est traité »). Chaque 2 min : les signalements passés « traité » depuis le 02/12, pas
 * encore notifiés. L'auteur est retrouvé par son nom d'affichage (profiles) ; son adresse par le compte ; le mail part de
 * la boîte d'Ada (délégation Gmail du domaine), avec l'en-tête interne, ou de l'adresse du destinataire si Google refuse.
 * Pas de compte à ce nom : noté, sans mail, sans insister. Réservation par mise à jour conditionnelle (notified_at IS NULL).
 */
import { sharedSupabase as supabase } from '../src/lib/supabaseShared';
import { mailCreds } from './mailer';
import { loadAgents } from './agents/store';
import { sendInternal } from './agents/internalMail';
import { feedbackDoneMail } from '../src/lib/feedbackMail';

const POLL_MS = 2 * 60_000;
const SINCE = '2026-12-02T00:00:00Z';
let running = false;
let warned = false;
type Row = { id: string; author: string; kind: string; message: string; created_at: string; resolved_at: string | null; resolved_by: string | null; resolution: string | null };
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export function startFeedbackNotifier(): void {
  if (!mailCreds()) { console.log('[SIGNALEMENT] sans GOOGLE_SERVICE_ACCOUNT_JSON — pas de mot d\'Ada aux auteurs'); return; }
  setInterval(() => void tick(), POLL_MS);
  setTimeout(() => void tick(), 45_000);
  console.log('[SIGNALEMENT] mot d\'Ada aux auteurs des signalements traités actif (poll 2 min)');
}

/** Le compte dont le nom d'affichage est celui de l'auteur (accents et casse ignorés), avec son adresse. */
async function accountOf(author: string): Promise<{ id: string; email: string; firstName: string | null } | null> {
  const want = fold(author);
  if (!want) return null;
  const { data } = await supabase.from('profiles').select('id, display_name, first_name').limit(1000);
  const hit = ((data ?? []) as Array<{ id: string; display_name: string | null; first_name: string | null }>).find((p) => fold(p.display_name ?? '') === want || fold(p.first_name ?? '') === want);
  if (!hit) return null;
  const sb = supabase as unknown as { auth: { admin: { getUserById: (id: string) => Promise<{ data: { user?: { email?: string | null } | null } | null }> } } };
  const { data: u } = await sb.auth.admin.getUserById(hit.id);
  const email = (u?.user?.email ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return { id: hit.id, email, firstName: (hit.first_name ?? '').trim() || null };
}

async function tick(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const creds = mailCreds();
    if (!creds) return;
    const { data, error } = await supabase.from('ada_feedback').select('id, author, kind, message, created_at, resolved_at, resolved_by, resolution')
      .eq('status', 'done').is('notified_at', null).gte('resolved_at', SINCE).order('resolved_at', { ascending: true }).limit(10);
    if (error) { if (!warned && !/notified_at|resolution|does not exist|schema cache/i.test(error.message)) { warned = true; console.warn(`[SIGNALEMENT] lecture impossible : ${error.message}`); } return; }
    const ada = (await loadAgents()).find((a) => a.agent === 'ada');
    for (const f of (data ?? []) as Row[]) {
      const { data: claimed } = await supabase.from('ada_feedback').update({ notified_at: new Date().toISOString() }).eq('id', f.id).is('notified_at', null).select('id');
      if (!claimed || (claimed as unknown[]).length === 0) continue;
      try {
        const acc = await accountOf(f.author);
        if (!acc) { console.warn(`[SIGNALEMENT] « ${f.author} » : aucun compte à ce nom, pas de mail`); continue; }
        const mail = feedbackDoneMail(f, acc.firstName);
        const how = ada ? await sendInternal(creds, { agent: ada.agent, mailbox: ada.mailbox, display_name: ada.display_name }, acc.email, mail, 'signalement') : 'aucune';
        console.warn(`[SIGNALEMENT] mot d'Ada envoyé à ${acc.email} (${how}) : « ${mail.subject} »`);
      } catch (e) {
        console.warn(`[SIGNALEMENT] ${f.id} : ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  } finally { running = false; }
}
