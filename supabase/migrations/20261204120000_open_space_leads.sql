/*
  # Leads directs dans l'Open space (04/12, signalement d'Achille : « ajouter des leads dans l'Open space sans passer
  par la case négociation parce que ça fausse mes statistiques »).

  Une annonce ajoutée DIRECTEMENT dans l'Open space est un lead pour l'équipe : elle ne compte dans les statistiques de
  personne tant que personne ne l'a prise. Celui qui la prend en devient le propriétaire (elle entre dans ses
  négociations, et dans son score à partir de là).
  - open_space_items.direct : vrai pour un lead déposé directement (faux pour une négociation partagée, comme avant).
  - org_scoreboard : les négociations liées à un lead direct encore dans l'Open space ne comptent pas.
  - take_open_space_item(item) : prendre un lead — la négociation passe au compte qui prend, le lead quitte l'Open space.
  Additif, idempotent.
*/
alter table public.open_space_items add column if not exists direct boolean not null default false;

drop function if exists public.org_scoreboard(text, timestamptz);
create function public.org_scoreboard(p_org text default null, p_since timestamptz default null)
returns table (user_id uuid, display_name text, organisation text, is_manager boolean, leads_taken bigint, negotiations bigint, rdv bigint)
language sql stable security definer set search_path = public
as $$
  with members as (
    select p.id, coalesce(nullif(trim(p.display_name), ''), 'collègue') as display_name,
           coalesce(nullif(p.organisation, ''), 'MC Export') as organisation,
           coalesce(p.is_manager, false) as is_manager
      from public.profiles p
     where not coalesce(p.blocked, false)
       and coalesce(p.score_visible, true)
       and (nullif(trim(p_org), '') is null or coalesce(nullif(p.organisation, ''), 'MC Export') = trim(p_org))
  )
  select m.id,
         m.display_name,
         m.organisation,
         m.is_manager,
         (coalesce((select count(*) from public.prospect_watch_hits h where h.taken_by = m.id and h.status = 'saved' and (p_since is null or coalesce(h.taken_at, h.first_seen_at) >= p_since)), 0)
          + coalesce((select count(*) from public.daily_search_hits d where d.taken_by = m.id and d.status = 'saved' and (p_since is null or coalesce(d.taken_at, d.first_seen_at) >= p_since)), 0))::bigint as leads_taken,
         -- 04/12 : un lead déposé directement dans l'Open space, pas encore pris, ne compte pour personne.
         (select count(*) from public.negotiations n where n.user_id = m.id and (p_since is null or n.created_at >= p_since)
            and not exists (select 1 from public.open_space_items o where o.negotiation_id = n.id and o.direct))::bigint as negotiations,
         (select count(*) from public.negotiations n where n.user_id = m.id and n.status = 'archived' and n.outcome = 'rdv' and (p_since is null or coalesce(n.archived_at, n.updated_at) >= p_since))::bigint as rdv
    from members m
   order by rdv desc, leads_taken desc, m.display_name;
$$;
revoke all on function public.org_scoreboard(text, timestamptz) from public, anon;
grant execute on function public.org_scoreboard(text, timestamptz) to authenticated;

-- Prendre un lead : la négociation devient la mienne (date d'ouverture = maintenant, pour le score), le lead quitte l'Open space.
create or replace function public.take_open_space_item(p_item uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_nego uuid; v_by uuid;
begin
  select negotiation_id, pushed_by into v_nego, v_by from public.open_space_items where id = p_item and direct;
  if v_nego is null then raise exception 'lead introuvable ou déjà pris'; end if;
  if public.organisation_of(v_by) is distinct from public.my_organisation() then raise exception 'lead d''une autre organisation'; end if;
  update public.negotiations set user_id = auth.uid(), created_at = now(), updated_at = now() where id = v_nego;
  delete from public.open_space_items where id = p_item;
  return v_nego;
end $$;
revoke all on function public.take_open_space_item(uuid) from public, anon;
grant execute on function public.take_open_space_item(uuid) to authenticated;

select exists (select 1 from information_schema.columns where table_name = 'open_space_items' and column_name = 'direct')
   and exists (select 1 from pg_proc where proname = 'take_open_space_item') as tout_est_bon;
