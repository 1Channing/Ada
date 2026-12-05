/*
  # Factures de vente → Inqom (05/12, Channing : « ces factures ne sont pas émises sur Inqom c'est ça ? »).
  Comme les achats : un e-mail avec le PDF part vers la boîte de dépôt Inqom des ventes (app_config 'inqom_ventes' :
  email + auto), à l'émission d'une facture ou d'un avoir si auto, sinon par le bouton « Transmettre à Inqom ».
  L'e-mail n'a pas de dossier : la règle de rattachement l'accepte (kind 'facture_vente_inqom'). Idempotent.
*/
alter table public.dossier_emails drop constraint if exists dossier_emails_rattachement;
alter table public.dossier_emails add constraint dossier_emails_rattachement
  check (transaction_id is not null or contact_id is not null or lead_id is not null or kind in ('test', 'facture_achat', 'facture_vente_inqom'));

alter table public.sales_invoices add column if not exists inqom_email_id uuid;
alter table public.sales_invoices add column if not exists inqom_sent_at timestamptz;

insert into public.app_config (key, value) values ('inqom_ventes', jsonb_build_object('email', '', 'auto', true)) on conflict (key) do nothing;

select (select pg_get_constraintdef(oid) from pg_constraint where conname = 'dossier_emails_rattachement') like '%facture_vente_inqom%' as tout_est_bon;
