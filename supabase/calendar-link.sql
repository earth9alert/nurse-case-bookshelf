-- ลิงก์ปฏิทินเวร: lets the phone's calendar (and its widget) show the roster without signing in
-- Run once in the Supabase SQL Editor (https://app.supabase.com/project/_/sql/new), after
-- shifts-table.sql and secure-access.sql. Safe to run again.
--
-- Calendar apps cannot sign in, so each member can make a secret link in the app. The secret
-- (256 random bits) is kept in that member's own document (user_docs 'calendar-link'), which
-- only that account can read. api/calendar.ts passes it to the function below.
--
-- This is all the function gives out, and only for a link that exists right now:
--   • the date and the shift codes (morning / afternoon / night / off)
--   • never the extras (team, mates, swaps, cases, OT, kind of leave), pay or anything else
-- Cancelling the link in the app, or deleting the account, closes it at once.
-- The tables themselves stay closed to anon.

create or replace function public.shift_calendar(link text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (
      select jsonb_agg(jsonb_build_object('day', s.day, 'codes', s.codes) order by s.day)
      from public.shifts s
      where s.user_id = '00000000-0000-0000-0000-000000000000'
        and s.day between current_date - 45 and current_date + 400
    ),
    '[]'::jsonb
  )
  -- No row (null) for an unknown link
  where length(link) = 43
    and exists (
      select 1
      from public.user_docs d
      join auth.users u on u.id = d.user_id
      where d.key = 'calendar-link' and d.data ->> 'token' = link
    )
$$;

revoke all on function public.shift_calendar(text) from public, anon, authenticated;
grant execute on function public.shift_calendar(text) to anon;

-- Let the API see the new function straight away
notify pgrst, 'reload schema';

-- Check: an unknown link gets nothing (expected: true)
select public.shift_calendar('not-a-real-link') is null as unknown_link_gets_nothing;
