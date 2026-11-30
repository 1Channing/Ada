/*
  # Factures d'achat dans ADA (30/11, Channing : « on passe à la facturation », marche 1 du plan :
  « les achats dans ADA — tu photographies ou déposes la facture, ADA lit fournisseur, date, montants,
  TVA et VIN, la rattache au dossier de vente, alimente la Trésorerie en temps réel, et la transmet à Inqom »).

  - purchase_invoices : une ligne par facture déposée (PDF ou photo dans admin-documents sous achats/<id>/…).
    Le worker lit la pièce (IA, modèle Haiku) et remplit fournisseur, n°, dates, HT / TVA / TTC, régime de TVA,
    catégorie de frais, VIN / plaque ; rattache au dossier de vente par le VIN ou la plaque. Statuts :
    a_lire → lue (à vérifier) → validee ; erreur quand la lecture échoue (relecture à la demande).
  - Transmission à Inqom : e-mail (file dossier_emails, kind 'facture_achat') vers l'adresse de dépôt
    rangée dans app_config 'inqom_dropbox' { "email": "…", "auto": true|false }.
  - Admin seulement (comme la Trésorerie) ; fichiers achats/ réservés aux admins.
  Additif, idempotent.
*/

create table if not exists public.purchase_invoices (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  file_path text not null,                 -- admin-documents : achats/<id>/<fichier>
  file_name text,
  content_type text,
  size_bytes integer,
  status text not null default 'a_lire' check (status in ('a_lire', 'lue', 'validee', 'erreur')),
  read_error text,
  read_at timestamptz,
  supplier_name text,
  supplier_vat text,                       -- n° de TVA intracommunautaire du fournisseur
  supplier_country text,                   -- ISO 2 lettres
  invoice_number text,
  invoice_date date,
  due_date date,
  currency text not null default 'EUR',
  amount_ht numeric,
  amount_vat numeric,
  amount_ttc numeric,
  vat_rate numeric,
  vat_regime text check (vat_regime is null or vat_regime in ('normal', 'marge', 'intra', 'export', 'autoliquidation', 'hors_champ')),
  category text,                           -- vocabulaire des lignes bancaires (achat_vehicule, logistique, facture_fournisseur…)
  vin text,
  plate text,
  vehicle_label text,
  transaction_id uuid references public.transactions_admin(id) on delete set null,
  match_how text,                          -- vin | plaque | reference | manuel
  bank_line_id uuid references public.bank_lines(id) on delete set null,
  paid_on date,
  extracted jsonb,                         -- la lecture brute de l'IA (jamais modifiée à la main)
  ai_cost_usd numeric,
  notes text,
  inqom_email_id uuid references public.dossier_emails(id) on delete set null,
  inqom_sent_at timestamptz
);
create index if not exists idx_purchase_invoices_status on public.purchase_invoices (status, created_at);
create index if not exists idx_purchase_invoices_date on public.purchase_invoices (invoice_date desc);
alter table public.purchase_invoices enable row level security;
drop policy if exists purchase_invoices_admin on public.purchase_invoices;
create policy purchase_invoices_admin on public.purchase_invoices for all to authenticated
  using ((select public.ada_is_admin()) and (select public.ada_is_mc_export()))
  with check ((select public.ada_is_admin()) and (select public.ada_is_mc_export()));

-- Fichiers achats/ : admins MC Export seulement (les autres préfixes gardent leur règle du 26/11).
create or replace function public.ada_can_see_admin_file(p_name text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select case
    when p_name like 'offres/%' then public.ada_can_see_any(array['offres'])
    when p_name like 'negotiations/%' then public.ada_can_see_any(array['wf:negociations', 'wf:ventes'])
    when p_name like 'signatures/%' then auth.uid() is not null
    when p_name like 'relances/%' then public.ada_can_see_any(array['carte', 'wf:ventes'])
    when p_name like 'achats/%' then public.ada_is_admin() and public.ada_is_mc_export()
    else public.ada_can_see_any(array['wf:ventes'])
  end;
$$;
revoke all on function public.ada_can_see_admin_file(text) from public, anon;
grant execute on function public.ada_can_see_admin_file(text) to authenticated;

-- E-mail vers Inqom (kind 'facture_achat', sans dossier ni contact) : accepté pour un admin, de son propre compte.
drop policy if exists verrou_org on public.dossier_emails;
create policy verrou_org on public.dossier_emails as restrictive for all to authenticated
  using ((select public.ada_is_mc_export()) and (
    (select public.ada_can_see_any('{wf:ventes}'::text[]))
    or (contact_id is not null and (select public.ada_can_see_any('{carte}'::text[])))
    or (lead_id is not null and (select public.ada_can_see_any('{demandes}'::text[])))
    or (kind = 'test' and transaction_id is null and sent_by = auth.uid())
    or (kind = 'facture_achat' and transaction_id is null and (select public.ada_is_admin()))))
  with check ((select public.ada_is_mc_export()) and (
    (select public.ada_can_see_any('{wf:ventes}'::text[]))
    or (contact_id is not null and (select public.ada_can_see_any('{carte}'::text[])))
    or (lead_id is not null and (select public.ada_can_see_any('{demandes}'::text[])))
    or (kind = 'test' and transaction_id is null and sent_by = auth.uid())
    or (kind = 'facture_achat' and transaction_id is null and sent_by = auth.uid() and (select public.ada_is_admin()))));

select
  exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'purchase_invoices')
  and (select prosrc like '%achats/%' from pg_proc where proname = 'ada_can_see_admin_file' limit 1)
  and exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'dossier_emails' and policyname = 'verrou_org' and qual like '%facture_achat%') as tout_est_bon;
