-- ชวนเพื่อนมาใช้ตารางเวร (friends who use the roster only)
-- Run once in the Supabase SQL Editor (https://app.supabase.com/project/_/sql/new), after
-- secure-access.sql. Safe to run again. Then deploy the function supabase/functions/friends.
--
-- How it works:
--   • a full member makes a link in the app (ตารางเวร → ชวนเพื่อนมาใช้ตารางเวร) and sends it
--   • the friend opens it and picks an email and a password; the function "friends" makes the
--     account. No email is sent, so no mail service is needed
--   • the new account is not in private.members, so secure-access.sql gives it its own roster only.
--     Members can't see a friend's roster in the app either
--   • a link works once, for 7 days. Only its hash is kept here
--   • a forgotten password: the member makes a link for that friend, who sets a new one with it

create table if not exists private.friends (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- as the member who sent the link typed it
  name text not null default '',
  joined_at timestamptz not null default now()
);

create table if not exists private.friend_links (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  name text not null default '',
  -- null: a new account; otherwise the friend who sets a new password with it
  reset_for uuid references auth.users (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz
);

create or replace function private.link_hash(code text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(code, 'UTF8')), 'hex')
$$;

create or replace function private.members_only() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'members only' using errcode = '42501'; end if;
end $$;

-- ── For full members, from the app ──────────────────────────────────────────

-- A new link; the code is only ever returned here
create or replace function public.friend_link_new(friend_name text default '', reset_for uuid default null)
returns text
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  code text := replace(gen_random_uuid()::text, '-', '');
  target uuid := friend_link_new.reset_for;
begin
  perform private.members_only();
  if target is not null then
    if exists (select 1 from private.members m where m.user_id = target)
      or not exists (select 1 from auth.users u where u.id = target) then
      raise exception 'not a friend';
    end if;
    -- The newest link for a friend is the one that counts
    delete from private.friend_links l where l.reset_for = target and l.used_at is null;
  end if;
  delete from private.friend_links l where l.expires_at < now() - interval '30 days';
  if (select count(*) from private.friend_links l where l.used_at is null and l.expires_at > now()) >= 50 then
    raise exception 'too many open links';
  end if;
  insert into private.friend_links (code_hash, name, reset_for, created_by)
  values (private.link_hash(code), left(trim(coalesce(friend_name, '')), 60), target, auth.uid());
  return code;
end $$;

-- Everyone who is not a full member (kind 'friend'), and the links still open (kind 'link')
create or replace function public.friend_list()
returns table (kind text, id uuid, name text, email text, since timestamptz, expires_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.members_only();
  return query
    select 'friend'::text, u.id, coalesce(f.name, ''), u.email::text, coalesce(f.joined_at, u.created_at), null::timestamptz
    from auth.users u left join private.friends f on f.user_id = u.id
    where not exists (select 1 from private.members m where m.user_id = u.id)
    union all
    select 'link'::text, l.id, l.name, null::text, l.created_at, l.expires_at
    from private.friend_links l
    where l.used_at is null and l.expires_at > now() and l.reset_for is null
    order by 1, 5 desc;
end $$;

create or replace function public.friend_link_cancel(link uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.members_only();
  delete from private.friend_links l where l.id = link and l.used_at is null;
end $$;

-- Takes a friend out: the account and everything it saved, all or nothing. Never a full member
create or replace function public.friend_remove(friend uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.members_only();
  if exists (select 1 from private.members m where m.user_id = friend) then
    raise exception 'not a friend';
  end if;
  delete from public.push_subscriptions p where p.user_id = friend;
  delete from public.shifts s where s.user_id = friend;
  delete from public.shift_settings s where s.user_id = friend;
  delete from public.user_docs d where d.user_id = friend;
  delete from auth.users u where u.id = friend;
end $$;

revoke all on function public.friend_link_new(text, uuid), public.friend_list(), public.friend_link_cancel(uuid),
  public.friend_remove(uuid) from public, anon;
grant execute on function public.friend_link_new(text, uuid), public.friend_list(), public.friend_link_cancel(uuid),
  public.friend_remove(uuid) to authenticated;

-- ── For the function "friends" only (service role) ─────────────────────────

-- What a link is for; no row: it does not work (any more)
create or replace function public.friend_link_look(code text)
returns table (kind text, name text, email text)
language sql stable security definer set search_path = '' as $$
  select case when l.reset_for is null then 'join' else 'reset' end, l.name, u.email::text
  from private.friend_links l left join auth.users u on u.id = l.reset_for
  where l.code_hash = private.link_hash(code) and l.used_at is null and l.expires_at > now()
    and not exists (select 1 from private.members m where m.user_id = l.reset_for)
$$;

-- Uses the link up, so two tries at once can't both have it
create or replace function public.friend_link_take(code text)
returns table (id uuid, reset_for uuid, email text)
language sql security definer set search_path = '' as $$
  update private.friend_links l set used_at = now()
  where l.code_hash = private.link_hash(code) and l.used_at is null and l.expires_at > now()
    and not exists (select 1 from private.members m where m.user_id = l.reset_for)
  returning l.id, l.reset_for, (select u.email::text from auth.users u where u.id = l.reset_for)
$$;

-- The account could not be made after all (e.g. the email is taken): the link works again
create or replace function public.friend_link_back(link uuid) returns void
language sql security definer set search_path = '' as $$
  update private.friend_links l set used_at = null where l.id = link
$$;

create or replace function public.friend_joined(link uuid, friend uuid) returns void
language sql security definer set search_path = '' as $$
  insert into private.friends (user_id, name)
  select friend, l.name from private.friend_links l where l.id = link
  on conflict (user_id) do nothing
$$;

revoke all on function public.friend_link_look(text), public.friend_link_take(text), public.friend_link_back(uuid),
  public.friend_joined(uuid, uuid) from public, anon, authenticated;
grant execute on function public.friend_link_look(text), public.friend_link_take(text), public.friend_link_back(uuid),
  public.friend_joined(uuid, uuid) to service_role;
