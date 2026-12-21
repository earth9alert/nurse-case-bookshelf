-- สำรองข้อมูลไว้ใน Supabase เอง (daily snapshots inside the database)
-- Run once in the Supabase SQL Editor (https://app.supabase.com/project/_/sql/new), after
-- secure-access.sql. Safe to run again.
--
-- Every night at 03.30 Thailand time, pg_cron copies the app's data (cases, roster, pay
-- settings, notes) into private.snapshots. A copy is only added when something changed
-- since the last one, and the newest 14 copies are kept. The private schema is not open to
-- the app or the API: only the SQL Editor (the project owner) can read it.
--
-- What it guards against: a case, a roster or notes deleted or overwritten by mistake.
-- What it does NOT cover: pictures in Storage, or losing the whole project (for that, keep a
-- file from the app's ☰ → สำรองข้อมูล now and then).

create extension if not exists pg_cron;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.snapshots (
  id bigint generated always as identity primary key,
  taken_at timestamptz not null default now(),
  digest text not null,
  data jsonb not null
);

create or replace function private.take_snapshot() returns void
language plpgsql security definer set search_path = '' as $$
declare
  d jsonb;
  h text;
begin
  d := jsonb_build_object(
    'cases', coalesce((select jsonb_agg(to_jsonb(t) order by t.user_id, t.id) from public.cases t), '[]'::jsonb),
    'shifts', coalesce((select jsonb_agg(to_jsonb(t) order by t.user_id, t.day) from public.shifts t), '[]'::jsonb),
    'shift_settings', coalesce((select jsonb_agg(to_jsonb(t) order by t.user_id) from public.shift_settings t), '[]'::jsonb),
    'user_docs', coalesce((select jsonb_agg(to_jsonb(t) order by t.user_id, t.key) from public.user_docs t), '[]'::jsonb)
  );
  -- Times of each save are left out, so a save that changed nothing adds no copy
  h := md5(regexp_replace(d::text, '"updated_at": "[^"]*"', '', 'g'));
  if h is distinct from (select s.digest from private.snapshots s order by s.id desc limit 1) then
    insert into private.snapshots (digest, data) values (h, d);
  end if;
  delete from private.snapshots s
  where s.id not in (select k.id from private.snapshots k order by k.id desc limit 14);
end $$;

revoke all on function private.take_snapshot() from public, anon, authenticated;

-- ── Every night, 03.30 Thailand time (20.30 UTC) ──────────────────────────
select cron.unschedule(j.jobid) from cron.job j where j.jobname = 'daily-snapshot';
select cron.schedule('daily-snapshot', '30 20 * * *', 'select private.take_snapshot()');

-- The first copy, now
select private.take_snapshot();

-- ── To look ────────────────────────────────────────────────────────────────
-- The copies kept, newest first:
--   select id, taken_at at time zone 'Asia/Bangkok' as taken, jsonb_array_length(data->'cases') as cases,
--          jsonb_array_length(data->'shifts') as days, pg_size_pretty(pg_column_size(data)::bigint) as size
--   from private.snapshots order by id desc;
--
-- ── To restore one table from copy N (replaces that table as it is now) ────
-- Take a fresh copy first, so today's state can be brought back too:
--   select private.take_snapshot();
-- Then, for example the roster:
--   begin;
--   delete from public.shifts;
--   insert into public.shifts
--     select * from jsonb_populate_recordset(null::public.shifts, (select data->'shifts' from private.snapshots where id = N));
--   commit;
-- The same works for cases, shift_settings and user_docs. Each phone picks the change up
-- the next time the app opens.
