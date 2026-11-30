-- =====================================================================
--  30/11/2026 : parts par recette
--  - products.nb_parts : nombre de parts d'un gâteau (4, 6, 8, 1 pour un
--    individuel). Sert à compter les parts commandées.
--  - products.recette : nom de la recette. Les formats d'une même recette
--    (ex. Poire spéculoos 4 parts et 8 parts) puisent dans les mêmes parts.
--  - productions : parts réalisées pour une recette, sur un jour ou une
--    période (ex. 200 parts de fraisier pour le 22 au 24 décembre).
--  Seulement des ajouts. Pré-remplit nb_parts et recette à partir du
--  format et du nom, sans écraser une valeur déjà saisie.
--  À lancer une fois dans Supabase > SQL Editor, avant de publier la
--  version 2026-11-30.1 de l'appli.
-- =====================================================================

-- 1. Catalogue : nombre de parts et recette
alter table public.products
  add column if not exists nb_parts integer,
  add column if not exists recette text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'products_nb_parts_positif') then
    alter table public.products add constraint products_nb_parts_positif check (nb_parts is null or nb_parts > 0);
  end if;
end $$;

-- « 4 parts », « 8 Parts », « 6 parts (24 cm) » -> 4, 8, 6
update public.products
   set nb_parts = (substring(lower(format) from '(\d+)\s*part'))::integer
 where nb_parts is null and lower(format) ~ '\d+\s*part';
-- « Individuel » -> 1 part
update public.products
   set nb_parts = 1
 where nb_parts is null and lower(format) like 'individuel%';
-- Recette = nom du gâteau, modifiable ensuite dans le catalogue
update public.products
   set recette = btrim(nom)
 where recette is null or btrim(recette) = '';

-- 2. Parts réalisées par recette
create table if not exists public.productions (
  id          uuid primary key default gen_random_uuid(),
  recette     text not null check (btrim(recette) <> ''),
  date_debut  date not null,
  date_fin    date not null,
  parts       integer not null check (parts > 0),
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint productions_periode check (date_fin >= date_debut)
);
create index if not exists productions_dates_idx on public.productions (date_debut, date_fin);

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'productions_touch') then
    create trigger productions_touch before update on public.productions
      for each row execute function public.touch_updated_at();
  end if;
end $$;

-- 3. Sécurité : même règle que les autres tables (seules les adresses de app_admins)
alter table public.productions enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'productions' and policyname = 'admin_all') then
    create policy admin_all on public.productions for all to authenticated
      using (private.is_admin()) with check (private.is_admin());
  end if;
end $$;
revoke all on public.productions from anon;
grant select, insert, update, delete on public.productions to authenticated;
