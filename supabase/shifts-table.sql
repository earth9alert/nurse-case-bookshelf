-- ⚠️ This sets up the tables for the old open (anon) access. Run supabase/secure-access.sql
-- right after it, every time, or anyone with the site can read and change the data.
-- ตารางเวร (shift schedule) for cloud sync
-- Run once in the Supabase SQL Editor: https://app.supabase.com/project/_/sql/new
-- One row per day, so edits on different days from different devices never overwrite each other.

create table if not exists public.shifts (
  user_id uuid not null,
  day date not null,
  codes text[] not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- Allowed codes: work shifts, or 'off' (a day off marked on the roster).
-- Dropped and re-added so re-running this file upgrades an older table.
alter table public.shifts drop constraint if exists shifts_codes_valid;
alter table public.shifts add constraint shifts_codes_valid
  check (codes <@ array['morning', 'afternoon', 'night', 'off']::text[]);

alter table public.shifts enable row level security;

-- The app signs in as the anon role with a shared user id (same as the cases table)
drop policy if exists "anon read shifts" on public.shifts;
create policy "anon read shifts" on public.shifts for select to anon using (true);

drop policy if exists "anon insert shifts" on public.shifts;
create policy "anon insert shifts" on public.shifts for insert to anon with check (true);

drop policy if exists "anon update shifts" on public.shifts;
create policy "anon update shifts" on public.shifts for update to anon using (true) with check (true);

drop policy if exists "anon delete shifts" on public.shifts;
create policy "anon delete shifts" on public.shifts for delete to anon using (true);

grant select, insert, update, delete on public.shifts to anon;

-- ── Per-day extras: OT cases, PR (รับคนไข้), team ────────────────────────────
-- e.g. {"ot": 1, "pr": 2, "team": 3}
alter table public.shifts add column if not exists extras jsonb not null default '{}'::jsonb;

-- ── Pay rates and team names: one row ──────────────────────────────────────
create table if not exists public.shift_settings (
  user_id uuid primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.shift_settings enable row level security;

drop policy if exists "anon read shift_settings" on public.shift_settings;
create policy "anon read shift_settings" on public.shift_settings for select to anon using (true);

drop policy if exists "anon insert shift_settings" on public.shift_settings;
create policy "anon insert shift_settings" on public.shift_settings for insert to anon with check (true);

drop policy if exists "anon update shift_settings" on public.shift_settings;
create policy "anon update shift_settings" on public.shift_settings for update to anon using (true) with check (true);

grant select, insert, update on public.shift_settings to anon;

-- ── Small per-user documents: surgeon preference notes (key 'surgeons') ──────
create table if not exists public.user_docs (
  user_id uuid not null,
  key text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.user_docs enable row level security;

drop policy if exists "anon read user_docs" on public.user_docs;
create policy "anon read user_docs" on public.user_docs for select to anon using (true);

drop policy if exists "anon insert user_docs" on public.user_docs;
create policy "anon insert user_docs" on public.user_docs for insert to anon with check (true);

drop policy if exists "anon update user_docs" on public.user_docs;
create policy "anon update user_docs" on public.user_docs for update to anon using (true) with check (true);

grant select, insert, update on public.user_docs to anon;
