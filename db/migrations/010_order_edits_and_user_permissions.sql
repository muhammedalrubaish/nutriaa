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
