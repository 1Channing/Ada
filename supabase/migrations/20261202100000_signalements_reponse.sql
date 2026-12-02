/*
  # Signalements : réponse à l'auteur, envoyée par Ada (02/12, Channing : « fais un mail avec Ada à la personne
  qui a fait le signalement en lui disant que c'est traité »)

  - ada_feedback.resolution : le mot de l'équipe à l'auteur, saisi en cliquant « Traité » (facultatif) ;
  - ada_feedback.notified_at : posé par le worker quand le mail d'Ada est parti (ou qu'aucun compte ne porte ce nom).
  Seuls les signalements traités à partir du 02/12 sont notifiés. Idempotent.
*/
alter table public.ada_feedback add column if not exists resolution text;
alter table public.ada_feedback add column if not exists notified_at timestamptz;

select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ada_feedback' and column_name = 'notified_at') as tout_est_bon;
