/*
  # Facturation des ventes (04/12, chantier facturation — marche 2 ; Channing : « un onglet Facturation à côté de
  Ventes… tenir compte des mentions légales nécessaires, notamment vis-à-vis de la TVA »).

  - sales_invoices : une facture par ligne, numérotée FACnnn à l'émission (jamais au brouillon), rattachée à un dossier
    de vente, avec son régime de TVA (marge art. 297 A, livraison intracommunautaire art. 262 ter I, exportation
    art. 262 I, TVA normale), ses lignes, ses totaux, le client et le véhicule PHOTOGRAPHIÉS au moment de l'émission
    (la facture ne change plus si la fiche change), le PDF (admin-documents : factures/<numéro>.pdf), le paiement.
  - Numérotation continue : app_config 'invoicing' (next_number, démarré à 666 — FAC665 est le dernier numéro vu
    dans les dossiers du tableur le 02/12), posée par next_invoice_number() en une seule écriture (deux émissions
    ne prennent jamais le même numéro).
  - vat_checks : vérification VIES d'un numéro de TVA (le worker interroge la Commission européenne ; le front ne
    sort pas d'ADA).
  Accès : qui voit les Ventes, dans l'organisation MC Export. Additif, idempotent.
*/

create table if not exists public.sales_invoices (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  number text unique,                               -- FAC666 — posé à l'émission
  status text not null default 'brouillon',         -- brouillon | emise | payee | annulee
  transaction_id uuid references public.transactions_admin(id) on delete set null,
  client_contact_id uuid references public.contacts(id) on delete set null,
  vehicle_id uuid references public.vehicles_admin(id) on delete set null,
  issue_date date,
  due_date date,
  regime text not null default 'marge',             -- marge | intracom | export | normale
  vat_rate numeric not null default 20,
  lines jsonb not null default '[]'::jsonb,         -- [{ label, qty, unit_ht, vat_rate }]
  total_ht numeric,
  total_vat numeric,
  total_ttc numeric,
  client jsonb not null default '{}'::jsonb,        -- photo : { name, address, postal_code, city, country, vat_number, siren, email }
  vehicle jsonb not null default '{}'::jsonb,       -- photo : { brand, model, vin, plate, first_registration, mileage }
  vies jsonb,                                       -- { checked_at, valid, name, address }
  notes text,
  pdf_path text,
  paid_at timestamptz,
  bank_line_id uuid,
  sent_at timestamptz
);
create index if not exists idx_sales_invoices_status on public.sales_invoices (status, issue_date desc);
create index if not exists idx_sales_invoices_tx on public.sales_invoices (transaction_id);
alter table public.sales_invoices enable row level security;
drop policy if exists sales_invoices_ventes on public.sales_invoices;
create policy sales_invoices_ventes on public.sales_invoices for all to authenticated
  using ((select public.ada_is_mc_export()) and (select public.ada_can_see_any('{wf:ventes}'::text[])))
  with check ((select public.ada_is_mc_export()) and (select public.ada_can_see_any('{wf:ventes}'::text[])));

-- Réglages de facturation : émetteur, prochain numéro, délai de paiement. Modifiables dans l'onglet.
insert into public.app_config (key, value)
values ('invoicing', jsonb_build_object(
  'prefix', 'FAC', 'next_number', 666, 'payment_days', 30,
  'issuer', jsonb_build_object(
    'name', 'MC EXPORT SAS', 'address', '88bis avenue Jean Boutton', 'postal_code', '49130', 'city', 'Les Ponts-de-Cé', 'country', 'France',
    'siren', '930 338 116', 'vat_number', 'FR89930338116', 'rcs', 'RCS Angers 930 338 116', 'capital', '',
    'email', 'channing@mc-export.com', 'phone', '+33 6 28 09 49 76', 'iban', '', 'bic', '')))
on conflict (key) do nothing;

-- Le prochain numéro, en une écriture : deux émissions au même instant prennent deux numéros différents.
create or replace function public.next_invoice_number()
returns text
language plpgsql security definer set search_path = public
as $$
declare v jsonb; n int; p text;
begin
  if not (public.ada_is_mc_export() and public.ada_can_see_any('{wf:ventes}'::text[])) then raise exception 'facturation : accès refusé'; end if;
  update public.app_config set value = jsonb_set(value, '{next_number}', to_jsonb((value->>'next_number')::int + 1)), updated_at = now()
    where key = 'invoicing' returning (value->>'next_number')::int - 1, coalesce(value->>'prefix', 'FAC') into n, p;
  if n is null then raise exception 'facturation : réglages absents (app_config.invoicing)'; end if;
  return p || n::text;
end $$;
revoke all on function public.next_invoice_number() from public, anon;
grant execute on function public.next_invoice_number() to authenticated;

-- Vérification VIES par le worker.
create table if not exists public.vat_checks (
  vat_number text primary key,                      -- normalisé : FR89930338116
  requested_at timestamptz not null default now(),
  checked_at timestamptz,
  valid boolean,
  name text,
  address text,
  error text
);
alter table public.vat_checks enable row level security;
drop policy if exists vat_checks_ventes on public.vat_checks;
create policy vat_checks_ventes on public.vat_checks for all to authenticated
  using ((select public.ada_is_mc_export()) and (select public.ada_can_see_any('{wf:ventes}'::text[])))
  with check ((select public.ada_is_mc_export()) and (select public.ada_can_see_any('{wf:ventes}'::text[])));

-- Les PDF des factures : factures/<numéro>.pdf, pour qui voit les Ventes.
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
    when p_name like 'factures/%' then public.ada_is_mc_export() and public.ada_can_see_any(array['wf:ventes'])
    else public.ada_can_see_any(array['wf:ventes'])
  end;
$$;

select
  exists (select 1 from information_schema.tables where table_name = 'sales_invoices')
  and exists (select 1 from information_schema.tables where table_name = 'vat_checks')
  and exists (select 1 from pg_proc where proname = 'next_invoice_number')
  and exists (select 1 from public.app_config where key = 'invoicing') as tout_est_bon;
