/*
  # Numéros de facture à la formule exacte (05/12, Channing : « les numéros de factures exacts sont FAC000006xx…
  considère que la prochaine est 667 »). FACnnnnnnnn : préfixe + numéro sur 8 chiffres, complété de zéros
  (app_config 'invoicing'.digits, défaut 8). Prochain numéro posé à 667 → FAC00000667. Idempotent.
*/
create or replace function public.next_invoice_number()
returns text
language plpgsql security definer set search_path = public
as $$
declare n int; p text; d int;
begin
  if not (public.ada_is_mc_export() and public.ada_can_see_any('{wf:facturation}'::text[])) then raise exception 'facturation : accès refusé'; end if;
  update public.app_config set value = jsonb_set(value, '{next_number}', to_jsonb((value->>'next_number')::int + 1)), updated_at = now()
    where key = 'invoicing' returning (value->>'next_number')::int - 1, coalesce(value->>'prefix', 'FAC'), coalesce((value->>'digits')::int, 8) into n, p, d;
  if n is null then raise exception 'facturation : réglages absents (app_config.invoicing)'; end if;
  return p || lpad(n::text, d, '0');
end $$;

update public.app_config set value = value || jsonb_build_object('next_number', 667, 'digits', 8), updated_at = now() where key = 'invoicing';

select value->>'prefix' || lpad((value->>'next_number'), (value->>'digits')::int, '0') as prochain_numero from public.app_config where key = 'invoicing';
