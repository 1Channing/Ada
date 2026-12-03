/**
 * MOT D'ADA À L'AUTEUR D'UN SIGNALEMENT TRAITÉ (02/12, Channing : « fais un mail avec Ada à la personne qui a fait le
 * signalement en lui disant que c'est traité »). Texte pur, envoyé par le worker depuis la boîte d'Ada dès qu'un
 * signalement passe « traité » avec, si l'équipe l'a écrite, la réponse à l'auteur.
 */
const fdate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric' });
// Le nom et son genre : « ta suggestion … traitée », « ton problème signalé … traité » (03/12, Channing : « c'est pas ta suggestion plutôt ? »).
const KIND_LABEL: Record<string, { label: string; f: boolean }> = { probleme: { label: 'problème signalé', f: false }, suggestion: { label: 'suggestion', f: true }, question: { label: 'question', f: true } };
export function feedbackDoneMail(f: { author: string; kind: string; message: string; created_at: string; resolution: string | null; resolved_by: string | null }, firstName: string | null): { subject: string; body: string } {
  const { label: what, f: fem } = KIND_LABEL[f.kind] ?? { label: 'signalement', f: false };
  const excerpt = f.message.replace(/\s+/g, ' ').trim();
  const subject = `ADA : ${what} du ${fdate(f.created_at)} traité${fem ? 'e' : ''}`;
  const lines = [
    `Bonjour ${firstName ?? f.author},`,
    '',
    `${fem ? 'Ta' : 'Ton'} ${what} du ${fdate(f.created_at)} dans ADA a été traité${fem ? 'e' : ''}${f.resolved_by ? ` par ${f.resolved_by}` : ''} :`,
    `« ${excerpt.length > 600 ? `${excerpt.slice(0, 600)}…` : excerpt} »`,
    '',
    ...(f.resolution?.trim() ? [f.resolution.trim(), ''] : []),
    'Merci : c\'est avec ces retours qu\'ADA s\'améliore. Le bouton de signalement, en haut de chaque page, reste ouvert.',
    '',
    '— Ada',
  ];
  return { subject, body: lines.join('\n') };
}
