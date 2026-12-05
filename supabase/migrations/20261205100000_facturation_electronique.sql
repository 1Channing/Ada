/*
  # Facturation électronique par Super PDP (05/12, chantier facturation — marche 3 ; Channing : « c'est bon je suis
  inscrit sur Super PDP, next ? »).

  Une facture émise dans ADA peut être TRANSMISE : le worker construit la facture au modèle EN16931 (JSON), la fait
  convertir par Super PDP en Factur-X (notre PDF à la charte + le XML CII embarqué), la valide (schematrons), puis la
  dépose chez Super PDP qui l'achemine au client (annuaire / Peppol) et fait l'e-reporting à l'administration — y
  compris pour un client étranger (B2B international) ou un particulier (B2C). Les statuts du cycle de vie reviennent
  par synchronisation des événements (curseur app_config 'superpdp'). « Payée » dans ADA envoie le statut Encaissée.
  Colonnes additives sur sales_invoices ; idempotent.
*/
alter table public.sales_invoices add column if not exists einvoice_requested_at timestamptz;   -- « Transmettre » cliqué
alter table public.sales_invoices add column if not exists einvoice_id bigint;                 -- id Super PDP
alter table public.sales_invoices add column if not exists einvoice_status text;               -- dernier statut (api:* / fr:*)
alter table public.sales_invoices add column if not exists einvoice_sent_at timestamptz;
alter table public.sales_invoices add column if not exists einvoice_error text;
alter table public.sales_invoices add column if not exists einvoice_events jsonb not null default '[]'::jsonb;
alter table public.sales_invoices add column if not exists facturx_path text;                  -- admin-documents : factures/<numéro>.facturx.pdf
alter table public.sales_invoices add column if not exists paid_reported_at timestamptz;       -- statut Encaissée envoyé
create index if not exists idx_sales_invoices_einvoice on public.sales_invoices (einvoice_requested_at) where einvoice_requested_at is not null and einvoice_id is null;

insert into public.app_config (key, value) values ('superpdp', jsonb_build_object('events_cursor', 0)) on conflict (key) do nothing;

select exists (select 1 from information_schema.columns where table_name = 'sales_invoices' and column_name = 'einvoice_id') as tout_est_bon;
