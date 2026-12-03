/*
  # Échanges de la Carte (03/12, Channing : « quand on envoie des mails via la carte, les concessions contactées
  passent à Contacté pendant 3 jours, puis une petite relance ; un hub des mails envoyés via la carte, directement
  sur la carte ; dès qu'on a une réponse, la retrouver dans la carte ; toute l'équipe voit tout »).

  La file des e-mails (dossier_emails) porte désormais les deux sens :
  - direction 'out' (défaut, toutes les lignes existantes) : un e-mail parti d'ADA — ou envoyé à la main depuis
    Gmail dans un fil qu'ADA a ouvert (le worker le retrouve) ;
  - direction 'in' : une réponse lue par le worker dans la boîte de l'expéditeur (fils ouverts par ADA seulement),
    classée : reponse | absence | rebond | stop | antispam.
  reply_to_id : une relance envoyée sous un e-mail précédent (même fil Gmail). rfc_message_id : le Message-ID,
  pour que les réponses restent dans le fil chez le destinataire.

  Accès : inchangé — la règle verrou_org donne déjà à toute l'équipe qui voit la Carte les e-mails rattachés à une
  fiche (contact_id), quel que soit l'expéditeur. Les états (Contacté · J-n, À relancer, A répondu) se déduisent des
  dates : rien à stocker, les envois de cette semaine sont déjà dans les bonnes cases.

  Additif, idempotent.
*/

alter table public.dossier_emails add column if not exists direction text not null default 'out';
alter table public.dossier_emails add column if not exists from_email text;
alter table public.dossier_emails add column if not exists from_name text;
alter table public.dossier_emails add column if not exists received_at timestamptz;
alter table public.dossier_emails add column if not exists classification text;
alter table public.dossier_emails add column if not exists reply_to_id uuid references public.dossier_emails(id) on delete set null;
alter table public.dossier_emails add column if not exists rfc_message_id text;

create index if not exists idx_dossier_emails_contact_dir on public.dossier_emails (contact_id, direction, created_at desc) where contact_id is not null;
create index if not exists idx_dossier_emails_thread on public.dossier_emails (gmail_thread_id) where gmail_thread_id is not null;

-- Une réponse (direction 'in') se rattache à la fiche comme un envoi : la contrainte de rattachement est déjà
-- satisfaite par contact_id. Rien d'autre à ouvrir.

select
  exists (select 1 from information_schema.columns where table_name = 'dossier_emails' and column_name = 'direction')
  and exists (select 1 from information_schema.columns where table_name = 'dossier_emails' and column_name = 'reply_to_id')
  and exists (select 1 from information_schema.columns where table_name = 'dossier_emails' and column_name = 'classification') as tout_est_bon;
