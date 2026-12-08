-- Move the licence / CNEU tracker and the treadmill plan, which were stored under the shared
-- owner, to your own account, so only you see them.
-- Run once in the Supabase SQL Editor, after secure-access.sql and after your account exists.
-- Put your sign-in email below first.

do $$
declare
  my_email text := 'YOUR-EMAIL@example.com';  -- ← your sign-in email
  owner uuid;
  moved int;
begin
  select id into owner from auth.users where email = lower(trim(my_email));
  if owner is null then
    raise exception 'No account with email %: create it first (Authentication → Users)', my_email;
  end if;

  update public.user_docs d
  set user_id = owner
  where d.user_id = '00000000-0000-0000-0000-000000000000'
    and d.key in ('license', 'workouts')
    and not exists (select 1 from public.user_docs o where o.user_id = owner and o.key = d.key);
  get diagnostics moved = row_count;
  raise notice 'Moved % document(s) to %', moved, my_email;
end $$;

select key, user_id, updated_at from public.user_docs order by key;
