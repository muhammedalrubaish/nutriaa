-- =============================================================================
-- 2026-11-custom-alongside.sql — Nutriaa: allow one custom meal beside an
-- existing choice in the same bed/meal slot (specialist add-on).
-- Applies db/migrations/009_orders_custom_alongside.sql on the EXISTING
-- production database, in ONE transaction.
--
--  * Splits orders_unique_slot (005) and orders_unique_bed_slot (008) so a
--    slot may hold one non-custom order AND one custom order.
--  * A second main or optional in the same slot is still refused.
--  * A second custom in the same slot is still refused.
--  * Changes no data. Safe to run more than once.
--  * Aborts and changes nothing if a slot already has two custom or two
--    non-custom orders (not expected under the current indexes).
--
-- Do NOT run this until Abdullah says «انشر». After it is applied, merge the
-- matching PR so the app uses the new rule.
--
-- How to run: Supabase dashboard → SQL Editor → paste the whole file → Run.
-- =============================================================================

begin;

set local lock_timeout = '10s';
set local statement_timeout = '120s';

do $$
declare
  n int;
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'orders' and column_name = 'meal_date'
  ) then
    raise exception 'ABORTED, nothing changed: orders.meal_date is missing — run earlier launch migrations first.';
  end if;

  if exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'orders_unique_slot_custom')
     and exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'orders_unique_bed_slot_custom')
     and exists (
       select 1 from pg_indexes
       where schemaname = 'public' and indexname = 'orders_unique_slot'
         and indexdef ilike '%meal_type%custom%'
     )
     and exists (
       select 1 from pg_indexes
       where schemaname = 'public' and indexname = 'orders_unique_bed_slot'
         and indexdef ilike '%meal_type%custom%'
     )
  then
    raise notice 'custom-alongside indexes already exist — nothing to build';
    return;
  end if;

  select count(*) into n from (
    select 1 from public.orders
    where meal_type is distinct from 'custom'
    group by department, room, bed, meal_date, meal_time, person_type, patient_name
    having count(*) > 1
  ) d;
  if n > 0 then
    raise exception 'ABORTED, nothing changed: % non-custom slot(s) already hold more than one order under the same name.', n;
  end if;

  select count(*) into n from (
    select 1 from public.orders
    where meal_type = 'custom'
    group by department, room, bed, meal_date, meal_time, person_type, patient_name
    having count(*) > 1
  ) d;
  if n > 0 then
    raise exception 'ABORTED, nothing changed: % custom slot(s) already hold more than one custom order under the same name.', n;
  end if;

  select count(*) into n from (
    select 1 from public.orders
    where meal_date >= date '2026-11-19' and meal_type is distinct from 'custom'
    group by department, room, bed, meal_date, meal_time, person_type
    having count(*) > 1
  ) d;
  if n > 0 then
    raise exception 'ABORTED, nothing changed: % non-custom bed slot(s) from 2026-11-19 on already hold more than one order.', n;
  end if;

  select count(*) into n from (
    select 1 from public.orders
    where meal_date >= date '2026-11-19' and meal_type = 'custom'
    group by department, room, bed, meal_date, meal_time, person_type
    having count(*) > 1
  ) d;
  if n > 0 then
    raise exception 'ABORTED, nothing changed: % custom bed slot(s) from 2026-11-19 on already hold more than one custom order.', n;
  end if;

  drop index if exists public.orders_unique_slot;
  create unique index orders_unique_slot
    on public.orders (department, room, bed, meal_date, meal_time, person_type, patient_name)
    where meal_type is distinct from 'custom';

  drop index if exists public.orders_unique_slot_custom;
  create unique index orders_unique_slot_custom
    on public.orders (department, room, bed, meal_date, meal_time, person_type, patient_name)
    where meal_type = 'custom';

  drop index if exists public.orders_unique_bed_slot;
  create unique index orders_unique_bed_slot
    on public.orders (department, room, bed, meal_date, meal_time, person_type)
    where meal_date >= date '2026-11-19' and meal_type is distinct from 'custom';

  drop index if exists public.orders_unique_bed_slot_custom;
  create unique index orders_unique_bed_slot_custom
    on public.orders (department, room, bed, meal_date, meal_time, person_type)
    where meal_date >= date '2026-11-19' and meal_type = 'custom';
end $$;

create table if not exists public.schema_migrations (
  name       text primary key,
  applied_at timestamptz not null default now()
);
insert into public.schema_migrations (name) values ('009_orders_custom_alongside.sql')
on conflict (name) do nothing;

commit;

select
  (select count(*) from public.orders) as orders,
  (select count(*) from pg_indexes
     where schemaname = 'public' and indexname = 'orders_unique_slot'
       and indexdef ilike '%meal_type%custom%') as slot_index_split,
  (select count(*) from pg_indexes
     where schemaname = 'public' and indexname = 'orders_unique_slot_custom') as slot_custom_index,
  (select count(*) from pg_indexes
     where schemaname = 'public' and indexname = 'orders_unique_bed_slot'
       and indexdef ilike '%meal_type%custom%') as bed_slot_index_split,
  (select count(*) from pg_indexes
     where schemaname = 'public' and indexname = 'orders_unique_bed_slot_custom') as bed_slot_custom_index,
  (select count(*) from public.schema_migrations where name = '009_orders_custom_alongside.sql') as migrations;
