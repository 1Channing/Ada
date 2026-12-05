/*
  # Dossiers de vente reliés à leur véhicule (05/12, Channing : « seules 113 ventes sur 333 ont un véhicule avec une
  année : impossible d'analyser la marge par modèle et par année »).
  - transactions_admin.invoice_number : le n° de facture du tableur (FACxxx) dans un vrai champ, plus seulement dans
    les notes ; posé par la synchro et par le rattrapage.
  - vehicles_admin.model_year (+ model_year_deduced) : année-modèle lue au 10e caractère du VIN quand le VIN l'encode,
    à défaut de date de 1re immatriculation — toujours marquée déduite ; vin_source : d'où vient le VIN d'une fiche
    créée par ADA (banque | fyc | facture_achat ; vide = saisie à la main / carte grise).
  - app_config 'sales_vehicle_link' : demandes de simulation / d'application et rapport du worker.
  Additif, idempotent.
*/
alter table public.transactions_admin add column if not exists invoice_number text;
create index if not exists idx_transactions_admin_invoice_number on public.transactions_admin (invoice_number) where invoice_number is not null;
alter table public.vehicles_admin add column if not exists model_year integer;
alter table public.vehicles_admin add column if not exists model_year_deduced boolean not null default false;
alter table public.vehicles_admin add column if not exists vin_source text;
insert into public.app_config (key, value) values ('sales_vehicle_link', '{}'::jsonb) on conflict (key) do nothing;

select exists (select 1 from information_schema.columns where table_name = 'transactions_admin' and column_name = 'invoice_number')
   and exists (select 1 from information_schema.columns where table_name = 'vehicles_admin' and column_name = 'model_year') as tout_est_bon;
