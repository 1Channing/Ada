/*
  # Avoirs (05/12, Channing : « quand on clique sur annuler une facture cela crée bien une facture d'avoir ? »).
  Une facture émise ne s'efface ni ne se modifie : « Annuler » émet un AVOIR (même séquence de numéros, même client,
  mêmes lignes, même régime) qui l'annule ; la facture passe « annulée » en gardant la trace de son avoir, et l'avoir
  se transmet lui aussi par la facturation électronique (type 381, référence à la facture annulée). Idempotent.
*/
alter table public.sales_invoices add column if not exists kind text not null default 'facture';          -- facture | avoir
alter table public.sales_invoices add column if not exists credits_invoice_id uuid references public.sales_invoices(id); -- sur l'avoir : la facture annulée
alter table public.sales_invoices add column if not exists credit_note_id uuid references public.sales_invoices(id);     -- sur la facture : son avoir
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'sales_invoices_kind_check') then
    alter table public.sales_invoices add constraint sales_invoices_kind_check check (kind in ('facture', 'avoir'));
  end if;
end $$;

select exists (select 1 from information_schema.columns where table_name = 'sales_invoices' and column_name = 'credit_note_id') as tout_est_bon;
