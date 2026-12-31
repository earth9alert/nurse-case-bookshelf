-- Members only: lock the data to signed-in accounts
-- Run once in the Supabase SQL Editor (https://app.supabase.com/project/_/sql/new), AFTER
-- turning off sign-ups and creating your own account (see README → "บัญชีผู้ใช้และความปลอดภัย").
-- Safe to run again.
--
-- Before: the app used the public (anon) key, so anyone who opened the site could read, change
-- or delete everything, and photos were public links.
-- After:
--   • anon (not signed in) gets nothing, apart from the keepalive ping
--   • every full member (private.members) reads and edits the shared data: cases, photos, roster
--     (shifts, shift_settings), surgeon notes and instrument sets (user_docs 'surgeons', 'instruments')
--   • the licence / CNEU tracker and the treadmill plan (user_docs 'license', 'workouts') are
--     each account's own
--   • any other account is a friend who was given the roster only (see friends.sql): it reads and
--     edits its own shifts and shift_settings, and nothing else
--   • the photo bucket is private (the app shows photos through short-lived signed links)
--   • each row records who changed it last (updated_by)

-- ── 0. Full members ─────────────────────────────────────────────────────────
-- An account that is not on this list is a friend: a new account never gets the shared data by
-- itself. To make someone a full member, run (with their email):
--   insert into private.members (user_id) select id from auth.users where email = 'someone@example.com';

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

-- The first run only: the accounts there are today. Later runs must not let friends in.
insert into private.members (user_id)
select u.id from auth.users u where not exists (select 1 from private.members);

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.members m where m.user_id = (select auth.uid()))
$$;
revoke all on function public.is_member() from public, anon;
grant execute on function public.is_member() to authenticated;

-- A deleted account stays signed in on its devices for up to an hour: nothing new is kept for it
create or replace function public.has_account() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users u where u.id = (select auth.uid()))
$$;
revoke all on function public.has_account() from public, anon;
grant execute on function public.has_account() to authenticated;

-- ── 1. Remove every old policy on the app's tables ──────────────────────────
do $$
declare r record;
begin
  for r in
    select policyname, tablename from pg_policies
    where schemaname = 'public' and tablename in ('cases', 'shifts', 'shift_settings', 'user_docs')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

alter table public.cases enable row level security;
alter table public.shifts enable row level security;
alter table public.shift_settings enable row level security;
alter table public.user_docs enable row level security;

revoke all on public.cases, public.shifts, public.shift_settings, public.user_docs from anon;
grant select, insert, update, delete on public.cases, public.shifts, public.shift_settings, public.user_docs to authenticated;

-- ── 2. Shared data: every full member. The roster: also each account's own ──
-- Shared rows use the nil UUID as owner (SHARED_USER_ID in src/hooks/useSupabase.ts)

create policy "members read cases" on public.cases for select to authenticated
  using (user_id::text = '00000000-0000-0000-0000-000000000000' and (select public.is_member()));
create policy "members add cases" on public.cases for insert to authenticated
  with check (user_id::text = '00000000-0000-0000-0000-000000000000' and (select public.is_member()));
create policy "members edit cases" on public.cases for update to authenticated
  using (user_id::text = '00000000-0000-0000-0000-000000000000' and (select public.is_member()))
  with check (user_id::text = '00000000-0000-0000-0000-000000000000' and (select public.is_member()));
create policy "members delete cases" on public.cases for delete to authenticated
  using (user_id::text = '00000000-0000-0000-0000-000000000000' and (select public.is_member()));

create policy "members read shifts" on public.shifts for select to authenticated
  using ((user_id = '00000000-0000-0000-0000-000000000000' and (select public.is_member())) or user_id = (select auth.uid()));
create policy "members add shifts" on public.shifts for insert to authenticated
  with check ((user_id = '00000000-0000-0000-0000-000000000000' and (select public.is_member())) or (user_id = (select auth.uid()) and (select public.has_account())));
create policy "members edit shifts" on public.shifts for update to authenticated
  using ((user_id = '00000000-0000-0000-0000-000000000000' and (select public.is_member())) or user_id = (select auth.uid()))
  with check ((user_id = '00000000-0000-0000-0000-000000000000' and (select public.is_member())) or user_id = (select auth.uid()));
create policy "members delete shifts" on public.shifts for delete to authenticated
  using ((user_id = '00000000-0000-0000-0000-000000000000' and (select public.is_member())) or user_id = (select auth.uid()));

create policy "members read shift_settings" on public.shift_settings for select to authenticated
  using ((user_id = '00000000-0000-0000-0000-000000000000' and (select public.is_member())) or user_id = (select auth.uid()));
create policy "members add shift_settings" on public.shift_settings for insert to authenticated
  with check ((user_id = '00000000-0000-0000-0000-000000000000' and (select public.is_member())) or (user_id = (select auth.uid()) and (select public.has_account())));
create policy "members edit shift_settings" on public.shift_settings for update to authenticated
  using ((user_id = '00000000-0000-0000-0000-000000000000' and (select public.is_member())) or user_id = (select auth.uid()))
  with check ((user_id = '00000000-0000-0000-0000-000000000000' and (select public.is_member())) or user_id = (select auth.uid()));

-- ── 3. Documents (full members): shared keys for all, personal keys for their owner ──

create policy "members read docs" on public.user_docs for select to authenticated
  using (
    (select public.is_member()) and (
      (user_id = '00000000-0000-0000-0000-000000000000' and key in ('surgeons', 'instruments'))
      or user_id = (select auth.uid())
    )
  );
create policy "members add docs" on public.user_docs for insert to authenticated
  with check (
    (select public.is_member()) and (
      (user_id = '00000000-0000-0000-0000-000000000000' and key in ('surgeons', 'instruments'))
      or user_id = (select auth.uid())
    )
  );
create policy "members edit docs" on public.user_docs for update to authenticated
  using (
    (select public.is_member()) and (
      (user_id = '00000000-0000-0000-0000-000000000000' and key in ('surgeons', 'instruments'))
      or user_id = (select auth.uid())
    )
  )
  with check (
    (select public.is_member()) and (
      (user_id = '00000000-0000-0000-0000-000000000000' and key in ('surgeons', 'instruments'))
      or user_id = (select auth.uid())
    )
  );

-- ── 4. Who changed it last ───────────────────────────────────────────────────

create or replace function public.stamp_updated_by() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_by := auth.uid();
  return new;
end $$;

alter table public.cases add column if not exists updated_by uuid;
alter table public.shifts add column if not exists updated_by uuid;
alter table public.shift_settings add column if not exists updated_by uuid;
alter table public.user_docs add column if not exists updated_by uuid;

drop trigger if exists stamp_updated_by on public.cases;
create trigger stamp_updated_by before insert or update on public.cases for each row execute function public.stamp_updated_by();
drop trigger if exists stamp_updated_by on public.shifts;
create trigger stamp_updated_by before insert or update on public.shifts for each row execute function public.stamp_updated_by();
drop trigger if exists stamp_updated_by on public.shift_settings;
create trigger stamp_updated_by before insert or update on public.shift_settings for each row execute function public.stamp_updated_by();
drop trigger if exists stamp_updated_by on public.user_docs;
create trigger stamp_updated_by before insert or update on public.user_docs for each row execute function public.stamp_updated_by();

-- ── 5. Photos: private bucket, full members only, images up to 10 MB ─────────────

update storage.buckets
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'case-images';

do $$
declare r record;
begin
  for r in
    select policyname from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and (coalesce(qual, '') || coalesce(with_check, '')) like '%case-images%'
  loop
    execute format('drop policy %I on storage.objects', r.policyname);
  end loop;
end $$;

create policy "members read case-images" on storage.objects for select to authenticated
  using (bucket_id = 'case-images' and (select public.is_member()));
create policy "members add case-images" on storage.objects for insert to authenticated
  with check (bucket_id = 'case-images' and (select public.is_member()));
create policy "members edit case-images" on storage.objects for update to authenticated
  using (bucket_id = 'case-images' and (select public.is_member())) with check (bucket_id = 'case-images' and (select public.is_member()));
create policy "members delete case-images" on storage.objects for delete to authenticated
  using (bucket_id = 'case-images' and (select public.is_member()));

-- ── 6. Keepalive ping for api/keep-alive.ts (daily Vercel cron) ──────────
-- Answers "true" and nothing else, so the free project is not paused without opening any data

create or replace function public.keepalive() returns boolean
language sql stable security invoker set search_path = '' as $$ select true $$;
grant execute on function public.keepalive() to anon;

-- ── Check ────────────────────────────────────────────────────────────────────
select tablename, policyname, roles, cmd from pg_policies
where (schemaname = 'public' and tablename in ('cases', 'shifts', 'shift_settings', 'user_docs'))
   or (schemaname = 'storage' and policyname like '%case-images%')
order by tablename, policyname;
