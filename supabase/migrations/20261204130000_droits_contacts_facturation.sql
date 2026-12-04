/*
  # Droits « Contacts » et « Facturation » dans le Workflow (04/12, Channing : « je veux pouvoir vérifier les onglets
  auxquels ils ont droit dans le Workflow… accès aux contacts sans forcément aller dans les ventes »).

  Deux clés fines de plus dans Équipe : wf:contacts (onglet Contacts) et wf:facturation (onglet Facturation). La
  facturation (factures, VIES, PDF du bucket) lit désormais wf:facturation au lieu de wf:ventes : un compte sans ce
  droit ne voit ni ne crée de facture. Un compte « tous les onglets » (rien d'enregistré) les a ; un compte à liste
  les reçoit quand on les coche. Additif, idempotent.
*/
drop policy if exists sales_invoices_ventes on public.sales_invoices;
create policy sales_invoices_ventes on public.sales_invoices for all to authenticated
  using ((select public.ada_is_mc_export()) and (select public.ada_can_see_any('{wf:facturation}'::text[])))
  with check ((select public.ada_is_mc_export()) and (select public.ada_can_see_any('{wf:facturation}'::text[])));
drop policy if exists vat_checks_ventes on public.vat_checks;
create policy vat_checks_ventes on public.vat_checks for all to authenticated
  using ((select public.ada_is_mc_export()) and (select public.ada_can_see_any('{wf:facturation}'::text[])))
  with check ((select public.ada_is_mc_export()) and (select public.ada_can_see_any('{wf:facturation}'::text[])));

create or replace function public.next_invoice_number()
returns text
language plpgsql security definer set search_path = public
as $$
declare v jsonb; n int; p text;
begin
  if not (public.ada_is_mc_export() and public.ada_can_see_any('{wf:facturation}'::text[])) then raise exception 'facturation : accès refusé'; end if;
  update public.app_config set value = jsonb_set(value, '{next_number}', to_jsonb((value->>'next_number')::int + 1)), updated_at = now()
    where key = 'invoicing' returning (value->>'next_number')::int - 1, coalesce(value->>'prefix', 'FAC') into n, p;
  if n is null then raise exception 'facturation : réglages absents (app_config.invoicing)'; end if;
  return p || n::text;
end $$;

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
    when p_name like 'factures/%' then public.ada_is_mc_export() and public.ada_can_see_any(array['wf:facturation'])
    else public.ada_can_see_any(array['wf:ventes'])
  end;
$$;

select exists (select 1 from pg_policies where tablename = 'sales_invoices' and qual like '%wf:facturation%') as tout_est_bon;
