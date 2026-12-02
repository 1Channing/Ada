/**
 * LIEN VERS UNE NÉGOCIATION (02/12, signalement de Léopold : « lorsqu'un mail de rappel est envoyé, le lien devrait
 * ouvrir directement la partie Négociation, où sont les notes et le numéro du client ; aujourd'hui on arrive sur la
 * page des résultats »). Un seul endroit pour l'adresse : /ventes ouvre l'onglet Négociations, ?nego= dit laquelle
 * (notes dépliées, ligne amenée à l'écran). Partagé par le navigateur (rappels, cloche) et le worker (e-mails de rappel).
 */
export const negotiationLink = (id: string): string => `/ventes?nego=${encodeURIComponent(id)}`;
/** L'identifiant de négociation porté par une adresse (chemin + requête, ou adresse complète), sinon null. */
export function negotiationIdOf(urlOrSearch: string): string | null {
  const q = urlOrSearch.includes('?') ? urlOrSearch.slice(urlOrSearch.indexOf('?')) : urlOrSearch.startsWith('nego=') ? `?${urlOrSearch}` : '';
  const v = new URLSearchParams(q).get('nego');
  return v && /^[0-9a-f-]{8,}$/i.test(v) ? v : null;
}
/** Le lien d'un rappel tel que le mail doit l'écrire : celui du rappel, sauf s'il vaut l'ancien « /workflow » (ou rien)
 *  alors qu'une négociation est connue : on va droit à elle. */
export function reminderLink(link: string | null, negotiationId: string | null): string {
  if (negotiationId && (!link || link === '/workflow' || link === '/ventes' || link === '/')) return negotiationLink(negotiationId);
  return link ?? '/';
}
