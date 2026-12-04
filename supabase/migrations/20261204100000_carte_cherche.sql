/*
  # « Cherche » sur les fiches de la Carte (04/12, Channing : « ajouter des clients à des listes de diffusion par
  marques : BMW Reiterer avec Josip, le mettre en acheteur BMW, et demain quand on aura des offres BMW, cela enverra à
  tous les acheteurs BMW »).

  Pas de listes à entretenir : la fiche porte les marques qu'elle CHERCHE, et la liste « acheteurs BMW » se calcule.
  wanted_brands :
    - null (toutes les fiches existantes) = déduit des marques qu'elle vend (nom, vitrine relevée par Dana) ;
    - '{}' = n'achète rien de connu ;
    - '{BMW,MINI}' = posé par l'équipe sur la fiche.
  Additif, idempotent. Accès : celui de la fiche.
*/
alter table public.network_contacts add column if not exists wanted_brands text[];
create index if not exists idx_network_contacts_wanted on public.network_contacts using gin (wanted_brands);
select exists (select 1 from information_schema.columns where table_name = 'network_contacts' and column_name = 'wanted_brands') as tout_est_bon;
