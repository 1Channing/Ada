/*
  # Factures d'achat → Inqom : e-mail sans dossier accepté (30/11, soir)

  Première transmission réelle refusée par la base : « violates check constraint dossier_emails_rattachement »
  (un e-mail doit être rattaché à un dossier, un contact, une demande, ou être un test). L'e-mail vers l'adresse de
  dépôt Inqom (kind 'facture_achat') n'a aucun rattachement : il est ajouté à la règle. Idempotent.
*/
alter table public.dossier_emails drop constraint if exists dossier_emails_rattachement;
alter table public.dossier_emails add constraint dossier_emails_rattachement
  check (transaction_id is not null or contact_id is not null or lead_id is not null or kind in ('test', 'facture_achat'));

select (select pg_get_constraintdef(oid) from pg_constraint where conname = 'dossier_emails_rattachement') like '%facture_achat%' as tout_est_bon;
