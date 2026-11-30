-- 009_orders_custom_alongside.sql — specialist may add one custom meal beside an existing
-- choice in the same bed/meal slot, without cancelling that choice.
--
-- Splits the unique indexes so each slot may hold:
--   * at most one non-custom order (main or optional) — the patient/companion choice
--   * at most one custom order — added later by the specialist (or a supervisor/manager)
-- Duplicate protection for ordinary choices is unchanged: a second main or optional in
-- the same slot is still refused, whatever the name (from 2026-11-19) or under the same
-- name (every date, index 005).
--
-- Needs 005 (meal_date) and 008 (orders_unique_bed_slot). Safe to re-run. Changes no rows.
-- Stops with a clear message if a slot already has two custom or two non-custom orders
-- (should not happen under the current indexes).

do $$
declare
  n int;
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'orders' and column_name = 'meal_date'
  ) then
    raise exception '009: orders.meal_date is missing — apply 005_orders_unique_meal_slot.sql first';
  end if;

  -- Already applied: both custom indexes exist and the original two indexes exclude custom.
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
    raise notice '009: custom-alongside indexes already exist — nothing to do';
    return;
  end if;

  select count(*) into n from (
    select 1 from public.orders
    where meal_type is distinct from 'custom'
    group by department, room, bed, meal_date, meal_time, person_type, patient_name
    having count(*) > 1
  ) d;
  if n > 0 then
    raise exception '009: % non-custom slot(s) already hold more than one order under the same name. Resolve them before applying this migration.', n;
  end if;

  select count(*) into n from (
    select 1 from public.orders
    where meal_type = 'custom'
    group by department, room, bed, meal_date, meal_time, person_type, patient_name
    having count(*) > 1
  ) d;
  if n > 0 then
    raise exception '009: % custom slot(s) already hold more than one custom order under the same name. Resolve them before applying this migration.', n;
  end if;

  if exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'orders_unique_bed_slot') then
    select count(*) into n from (
      select 1 from public.orders
      where meal_date >= date '2026-11-19' and meal_type is distinct from 'custom'
      group by department, room, bed, meal_date, meal_time, person_type
      having count(*) > 1
    ) d;
    if n > 0 then
      raise exception '009: % non-custom bed slot(s) from 2026-11-19 on already hold more than one order. Resolve them before applying this migration.', n;
    end if;

    select count(*) into n from (
      select 1 from public.orders
      where meal_date >= date '2026-11-19' and meal_type = 'custom'
      group by department, room, bed, meal_date, meal_time, person_type
      having count(*) > 1
    ) d;
    if n > 0 then
      raise exception '009: % custom bed slot(s) from 2026-11-19 on already hold more than one custom order. Resolve them before applying this migration.', n;
    end if;
  end if;

  drop index if exists public.orders_unique_slot;
  create unique index orders_unique_slot
    on public.orders (department, room, bed, meal_date, meal_time, person_type, patient_name)
    where meal_type is distinct from 'custom';

  drop index if exists public.orders_unique_slot_custom;
  create unique index orders_unique_slot_custom
    on public.orders (department, room, bed, meal_date, meal_time, person_type, patient_name)
    where meal_type = 'custom';

  if exists (
    select 1 from pg_indexes where schemaname = 'public' and indexname = 'orders_unique_bed_slot'
  ) or exists (
    select 1 from pg_indexes where schemaname = 'public' and indexname = 'orders_unique_bed_slot_custom'
  ) or exists (
    -- 008 may have been applied; recreate the no-name indexes in the split form.
    select 1 from public.schema_migrations where name in ('008_orders_unique_slot_no_name.sql')
  ) then
    drop index if exists public.orders_unique_bed_slot;
    create unique index orders_unique_bed_slot
      on public.orders (department, room, bed, meal_date, meal_time, person_type)
      where meal_date >= date '2026-11-19' and meal_type is distinct from 'custom';

    drop index if exists public.orders_unique_bed_slot_custom;
    create unique index orders_unique_bed_slot_custom
      on public.orders (department, room, bed, meal_date, meal_time, person_type)
      where meal_date >= date '2026-11-19' and meal_type = 'custom';
  end if;
end $$;
