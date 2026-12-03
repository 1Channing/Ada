/**
 * LES MAILS INTERNES D'ADA (18/10) : le bilan du jour à l'équipe, le bilan
 * d'une recherche à qui l'a lancée. Depuis la boîte de l'agente (délégation
 * Gmail du domaine) ; si Google la refuse (pas encore créée), de la propre
 * adresse du destinataire. Avec l'en-tête interne : la synchro de la boîte
 * le laisse dans Gmail, hors de la Messagerie et des chiffres.
 * 03/12 (Channing : « ajoute la trace dans ADA dans sa page d'agent… sa
 * signature mail visuelle, il faut qu'elle soit présente dans ses mails ») :
 * chaque mail interne porte la signature avec logo de l'agente
 * (./signature.ts, la même que ses mails aux prospects) et laisse une ligne
 * au journal de l'agente (onglet Live), destinataire, objet et texte compris.
 * Les bilans, qui écrivent déjà leur propre ligne, passent trace=false.
 */
import { mailCreds, sendPlainMail } from '../mailer';
import { INTERNAL_HEADER } from '../../src/lib/agents/mail';
import { signatureImage } from './signature';
import { journal } from './store';

/** Le libellé de la ligne du journal, participe accordé (« Réponse … envoyée », « Bilan … envoyé »). */
export const INTERNAL_KIND_LABEL: Record<string, string> = { bilan: 'Bilan du jour envoyé', recherche: 'Bilan de recherche envoyé', signalement: 'Réponse à un signalement envoyée' };

export type MailCreds = NonNullable<ReturnType<typeof mailCreds>>;

/** Envoie, et dit d'où c'est parti ; lève une erreur si aucune des deux adresses n'est acceptée. */
export async function sendInternal(creds: MailCreds, a: { agent: string; mailbox: string; display_name: string }, to: string, mail: { subject: string; body: string }, kind: string, agentBox = true, trace = true): Promise<'agente' | 'soi'> {
  const headers = { [INTERNAL_HEADER]: kind };
  const fromName = `${a.display_name} (ADA)`;
  const img = await signatureImage(a.agent, a.display_name);
  const sig = img ? { bytes: Buffer.from(img.base64, 'base64'), type: 'image/png' } : null;
  let how: 'agente' | 'soi' = 'soi';
  if (agentBox) {
    try {
      await sendPlainMail(creds, { from: a.mailbox, fromName, to, subject: mail.subject, body: mail.body, headers, signatureImage: sig });
      how = 'agente';
    } catch { /* boîte de l'agente refusée : de la propre adresse du destinataire */ }
  }
  if (how === 'soi') await sendPlainMail(creds, { from: to, fromName, to, subject: mail.subject, body: mail.body, headers, signatureImage: sig });
  if (trace) {
    await journal({
      agent: a.agent, actor: 'systeme', kind: 'mail_interne',
      summary: `${INTERNAL_KIND_LABEL[kind] ?? 'Mail envoyé'} à ${to}${how === 'soi' ? ' (depuis sa propre adresse)' : ''} : « ${mail.subject} »`,
      details: { genre: kind, de: how === 'agente' ? a.mailbox : to, a: to, objet: mail.subject, corps: mail.body, signature_logo: !!sig },
    });
  }
  return how;
}
