-- แจ้งเตือนก่อนเข้าเวร (push reminders before each shift)
-- Run once in the Supabase SQL Editor (https://app.supabase.com/project/_/sql/new), after
-- secure-access.sql. Safe to run again.
--
-- How it works:
--   • each phone that turns reminders on saves its push address here (push_subscriptions),
--     only for the account that saved it
--   • every 5 minutes pg_cron asks the app (api/push-tick) to send what is due; the app's own
--     address is saved by the app the first time a full member's phone turns reminders on
--   • push_due() works out which reminders are due (from the shared roster for full members, from
--     their own for friends) and marks them sent, so none goes out twice. Only a caller with the secret below gets an answer: the secret
--     never leaves the database apart from that request

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ── Private settings: the secret and the app's address ─────────────────────
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.push_config (
  id int primary key default 1 check (id = 1),
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  app_url text
);
insert into private.push_config (id) values (1) on conflict (id) do nothing;

-- What was sent, so a reminder goes out once (kept 4 days)
create table if not exists private.push_sent (
  endpoint text not null,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (endpoint, key)
);

-- ── Each phone's push address and its choices ───────────────────────────────
create table if not exists public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%'),
  user_id uuid not null default auth.uid(),
  p256dh text not null,
  auth text not null,
  -- minutes before the shift starts; 0 = no reminder before the shift
  lead_minutes int not null default 60 check (lead_minutes between 0 and 240),
  -- a reminder at 20.00 the evening before a day with a morning or afternoon shift
  evening boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

drop policy if exists "own push read" on public.push_subscriptions;
create policy "own push read" on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "own push add" on public.push_subscriptions;
create policy "own push add" on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.has_account()));
drop policy if exists "own push edit" on public.push_subscriptions;
create policy "own push edit" on public.push_subscriptions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own push delete" on public.push_subscriptions;
create policy "own push delete" on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- ── The app saves its own address (https only) ──────────────────────────────
-- Full members only: the secret is sent to this address. A friend's phone changes nothing.
create or replace function public.push_register_app(url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if url !~ '^https://[a-z0-9.-]+(:[0-9]+)?$' then raise exception 'not an https address'; end if;
  if not public.is_member() then return; end if;
  update private.push_config set app_url = url where id = 1;
end $$;

revoke all on function public.push_register_app(text) from public, anon;
grant execute on function public.push_register_app(text) to authenticated;

-- ── Reminders due now, marked sent as they are handed out ──────────────────
-- kind 'lead': before a shift starts (not for a shift that follows straight on from another:
-- ดึก after บ่าย, เช้า after last night's ดึก). kind 'evening': 20.00 the day before.
-- Shifts are on Thai time. The roster is the shared one (nil UUID) for full members, and the
-- account's own for friends, who can also have their own shift hours (shift_settings → times).
-- What friends save is never trusted here: one bad row must not stop everyone's reminders.
create or replace function private.shift_start(times jsonb, code text) returns numeric
language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(times -> code -> 'start') = 'number' and (times -> code ->> 'start')::numeric between 0 and 30
      then (times -> code ->> 'start')::numeric
    else case code when 'morning' then 7 when 'afternoon' then 18 else 24 end
  end
$$;

drop function if exists public.push_due(text);
create function public.push_due(secret text)
returns table (endpoint text, p256dh text, auth text, kind text, day date, codes text[], lead_minutes int, cases text[], times jsonb)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  today date := (now() at time zone 'Asia/Bangkok')::date;
  shared constant uuid := '00000000-0000-0000-0000-000000000000';
begin
  if secret is distinct from (select c.secret from private.push_config c where c.id = 1) then
    raise exception 'forbidden';
  end if;
  delete from private.push_sent s where s.sent_at < now() - interval '4 days';

  return query
  with subs as (
    select p.*, case when exists (select 1 from private.members m where m.user_id = p.user_id) then shared else p.user_id end as owner
    from public.push_subscriptions p
  ),
  roster as (
    select s.user_id as owner, s.day, s.codes, s.extras, st.data -> 'times' as times
    from public.shifts s left join public.shift_settings st on st.user_id = s.user_id
    where s.user_id in (select b.owner from subs b) and s.day between today - 1 and today + 2
  ),
  work as (
    select r.owner, r.day, c.code, r.codes, private.shift_start(r.times, c.code) as start_hour
    from roster r, unnest(r.codes) as c(code)
    where c.code in ('morning', 'afternoon', 'night')
      and not (c.code = 'night' and 'afternoon' = any(r.codes))
      and not (c.code = 'morning' and exists (
        select 1 from roster y where y.owner = r.owner and y.day = r.day - 1 and 'night' = any(y.codes)))
  ),
  due as (
    select b.owner, b.endpoint, b.p256dh, b.auth, 'lead'::text as kind, w.day, w.codes, b.lead_minutes,
      'lead:' || w.day || ':' || w.code as key
    from subs b join work w on w.owner = b.owner
    where b.lead_minutes > 0
      and ((w.day + make_interval(mins => (w.start_hour * 60)::int)) at time zone 'Asia/Bangkok')
          - make_interval(mins => b.lead_minutes) between now() - interval '15 minutes' and now()
    union all
    select b.owner, b.endpoint, b.p256dh, b.auth, 'evening'::text, r.day, r.codes, b.lead_minutes,
      'evening:' || r.day
    from subs b join roster r on r.owner = b.owner
    where b.evening
      and r.codes && array['morning', 'afternoon']
      and ((r.day - 1) + interval '20 hours') at time zone 'Asia/Bangkok'
          between now() - interval '15 minutes' and now()
  ),
  fresh as (
    insert into private.push_sent (endpoint, key)
    select d.endpoint, d.key from due d
    on conflict do nothing
    returning push_sent.endpoint, push_sent.key
  )
  select d.endpoint, d.p256dh, d.auth, d.kind, d.day, d.codes, d.lead_minutes,
    -- Case names are the full members' only
    coalesce((
      select array_agg(cs.data ->> 'title')
      from public.cases cs
      where d.owner = shared
        and cs.user_id::text = shared::text
        and cs.id::text in (select jsonb_array_elements_text(
          case when jsonb_typeof(r.extras -> 'cases') = 'array' then r.extras -> 'cases' else '[]'::jsonb end))
    ), '{}'),
    r.times
  from due d
  join fresh f on f.endpoint = d.endpoint and f.key = d.key
  join roster r on r.owner = d.owner and r.day = d.day;
end $$;

revoke all on function public.push_due(text) from public, authenticated;
grant execute on function public.push_due(text) to anon;

-- A push address the phone has dropped (the push service answered "gone")
create or replace function public.push_gone(secret text, gone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if secret is distinct from (select c.secret from private.push_config c where c.id = 1) then
    raise exception 'forbidden';
  end if;
  delete from public.push_subscriptions p where p.endpoint = gone;
end $$;

revoke all on function public.push_gone(text, text) from public, authenticated;
grant execute on function public.push_gone(text, text) to anon;

-- ── Every 5 minutes: ask the app to send what is due ───────────────────────
select cron.unschedule(j.jobid) from cron.job j where j.jobname = 'push-reminders';
select cron.schedule('push-reminders', '*/5 * * * *', $job$
  select net.http_post(
    url := c.app_url || '/api/push-tick',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', c.secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  )
  from private.push_config c
  where c.id = 1 and c.app_url is not null
$job$);
