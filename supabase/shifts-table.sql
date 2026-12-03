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
