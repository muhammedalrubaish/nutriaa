-- =============================================================================
-- 2026-11-edits-and-permissions.sql — Nutriaa: order edit history and per-user
-- permissions. Applies db/migrations/010_order_edits_and_user_permissions.sql
-- on the EXISTING production database, in ONE transaction.
--
--  * Adds users.permissions (jsonb, default {}).
--  * Adds last-edit columns on orders and the order_edits history table.
--  * Enables RLS on order_edits with no policies (same as every other table).
--  * Changes no existing rows. Safe to run more than once.
--
-- Do NOT run this until Abdullah says «انشر». Apply 009 (custom alongside)
-- first or in the same session, then this file, then merge the matching PR.
--
-- How to run: Supabase dashboard → SQL Editor → paste the whole file → Run.
-- =============================================================================

begin;

set local lock_timeout = '10s';
set local statement_timeout = '120s';

-- 010_order_edits_and_user_permissions.sql
--  * users.permissions jsonb — per-user grant/deny overrides of the role defaults.
--  * orders.updated_at / updated_by / updated_by_name / updated_by_role — last edit stamp.
--  * order_edits — every change to a saved order, with who, when, and before/after.
-- Safe to re-run. Changes no existing rows (new columns are nullable / default empty).
-- RLS stays on, with no policies (same as the rest of the schema).

alter table users
  add column if not exists permissions jsonb not null default '{}'::jsonb;

alter table orders
  add column if not exists updated_at timestamptz,
  add column if not exists updated_by text,
  add column if not exists updated_by_name text,
  add column if not exists updated_by_role text;

create table if not exists order_edits (
  id              text primary key,
  order_id        text not null references orders(id) on delete cascade,
  edited_by       text not null,
  edited_by_name  text not null,
  edited_by_role  text not null default '',
  edited_at       timestamptz not null default now(),
  changes         jsonb not null default '{}'::jsonb
);
create index if not exists order_edits_order_id_idx on order_edits (order_id, edited_at desc);

alter table order_edits enable row level security;


create table if not exists public.schema_migrations (
  name       text primary key,
  applied_at timestamptz not null default now()
);
insert into public.schema_migrations (name) values ('010_order_edits_and_user_permissions.sql')
on conflict (name) do nothing;

commit;

select
  (select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'users' and column_name = 'permissions') as users_permissions,
  (select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'orders' and column_name = 'updated_at') as orders_updated,
  (select count(*) from information_schema.tables
     where table_schema = 'public' and table_name = 'order_edits') as order_edits,
  (select count(*) from public.schema_migrations where name = '010_order_edits_and_user_permissions.sql') as migrations;
