-- =============================================================================
-- 2026-12-extras-catalog.sql — Nutriaa: extras catalog for the order-entry chips.
-- Applies db/migrations/011_extras_catalog.sql on the EXISTING production database,
-- in ONE transaction.
--
--  * Creates extras_catalog (id, name_ar, name_en, active, created_by, created_at,
--    unique normalized name_ar) with RLS on and no policies.
--  * Seeds a de-duplicated list: simple extras, live meal_library optional
--    variants merged into Arabic/English pairs, and extras already stored on
--    orders. Does not rewrite any existing orders.options values.
--  * Safe to run more than once (on conflict only fills a missing name_en).
--
-- Do NOT run this until Abdullah says «انشر». Merge the matching PR only after
-- that approval. The app stays compatible if this file has not been applied yet
-- (the extras API falls back to a merged in-memory list).
--
-- How to run: Supabase dashboard → SQL Editor → paste the whole file → Run.
-- Or apply_migration on the user-Supabase-nutriaa connector (body without the
-- outer BEGIN/COMMIT and the final SELECT).
-- =============================================================================

begin;

set local lock_timeout = '10s';
set local statement_timeout = '120s';

-- 011_extras_catalog.sql
-- extras_catalog: a de-duplicated, bilingual list for the order-entry «إضافات» chips.
-- Unique on a normalized name_ar (lower, trimmed, collapsed spaces, slash and plus spacing).
-- The seed merges live meal_library optional variants and simple extras; it does not
-- rewrite any orders.options text. Safe to re-run (on conflict fills missing name_en only).
-- RLS stays on, with no policies (same as the rest of the schema).
-- Do not apply until Abdullah says «انشر».

create table if not exists extras_catalog (
  id           text primary key,
  name_ar      text not null,
  name_en      text,
  active       boolean not null default true,
  created_by   text,
  created_at   timestamptz not null default now(),
  name_ar_norm text generated always as (
    lower(btrim(
    regexp_replace(
      regexp_replace(
        regexp_replace(name_ar, '\s+', ' ', 'g'),
        '\s*/\s*', ' / ', 'g'),
      '\s*\+\s*', ' + ', 'g')
  ))
  ) stored
);

create unique index if not exists extras_catalog_name_ar_norm_uidx
  on extras_catalog (name_ar_norm);

alter table extras_catalog enable row level security;

insert into extras_catalog (id, name_ar, name_en, active, created_by)
values
  ('ex_seed_01', 'جلي', 'Jelly', true, 'seed'),
  ('ex_seed_02', 'حلى', 'Dessert', true, 'seed'),
  ('ex_seed_03', 'دجاج كاري مع الأرز + برتقال', 'Chicken curry with rice + Orange', true, 'seed'),
  ('ex_seed_04', 'دجاج كاري مع الأرز + تفاح سكري', null, true, 'seed'),
  ('ex_seed_05', 'دجاج كاري مع الأرز + موز', null, true, 'seed'),
  ('ex_seed_06', 'زبادي', 'Yogurt', true, 'seed'),
  ('ex_seed_07', 'سلطة', 'Salad', true, 'seed'),
  ('ex_seed_08', 'شاي / قهوة', 'Tea / coffee', true, 'seed'),
  ('ex_seed_09', 'شوربة', 'Soup', true, 'seed'),
  ('ex_seed_10', 'عصير طازج', 'Fresh juice', true, 'seed'),
  ('ex_seed_11', 'فاكهة', 'Fruit', true, 'seed'),
  ('ex_seed_12', 'كفته داوود باشا مع الأرز + موز', 'Daoud Pasha''s kofta with rice + Banana', true, 'seed'),
  ('ex_seed_13', 'لبن', 'Laban', true, 'seed'),
  ('ex_seed_14', 'لحم طاجن مع الأرز + برتقال', 'Tagen meat with rice + Orange', true, 'seed'),
  ('ex_seed_15', 'لحم طاجن مع الأرز + تفاح', 'Tagen meat with rice + Apple', true, 'seed'),
  ('ex_seed_16', 'ماء', 'Water', true, 'seed'),
  ('ex_seed_17', 'مكرونه باشاميل مع كراة الدجاج + برتقال', null, true, 'seed'),
  ('ex_seed_18', 'مكرونه باشاميل مع كراة الدجاج + تفاح', 'Bachamel pasta with chicken balls + Apples', true, 'seed'),
  ('ex_seed_19', 'مكرونه باشاميل مع كراة الدجاج + تفاح سكري', null, true, 'seed'),
  ('ex_seed_20', 'مكرونه باشاميل مع كراة الدجاج + موز', 'Bachamel pasta with chicken balls + Banana', true, 'seed')
on conflict (name_ar_norm) do update
  set name_en = coalesce(extras_catalog.name_en, excluded.name_en);


create table if not exists public.schema_migrations (
  name       text primary key,
  applied_at timestamptz not null default now()
);
insert into public.schema_migrations (name) values ('011_extras_catalog.sql')
on conflict (name) do nothing;

commit;

select
  (select count(*) from information_schema.tables
     where table_schema = 'public' and table_name = 'extras_catalog') as extras_catalog,
  (select count(*) from public.extras_catalog) as extras_rows,
  (select count(*) from public.extras_catalog where active) as extras_active,
  (select count(*) from public.schema_migrations where name = '011_extras_catalog.sql') as migrations;
