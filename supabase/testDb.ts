/** An empty Supabase-like database in memory, with this folder's SQL run on it (for the tests) */
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

export const SHARED = '00000000-0000-0000-0000-000000000000'
export const NURSE = '11111111-1111-4111-8111-111111111111'
export const FRIEND = '22222222-2222-4222-8222-222222222222'
export const OTHER = '33333333-3333-4333-8333-333333333333'

const read = (file: string) =>
  readFileSync(new URL(file, import.meta.url), 'utf8').replace(/^create extension.*$/gm, '')

/** What Supabase has before any of our files run, its default grants included */
const PLATFORM = `
  create role anon; create role authenticated; create role service_role bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create schema auth; grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, encrypted_password text, created_at timestamptz default now());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create schema storage; grant usage on schema storage to authenticated;
  create table storage.buckets (id text primary key, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id serial primary key, bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated; grant all on all sequences in schema storage to authenticated;
  insert into storage.buckets (id, public) values ('case-images', true);
  create schema cron; create table cron.job (jobid bigint, jobname text);
  create function cron.schedule(text, text, text) returns bigint language sql as 'select 1::bigint';
  create function cron.unschedule(bigint) returns boolean language sql as 'select true';
  create table public.cases (id uuid primary key default gen_random_uuid(), user_id uuid not null, data jsonb not null, updated_at timestamptz default now());
`

/** NURSE has an account before the files run, as on the real project; the friends come after */
export async function testDb(): Promise<PGlite> {
  const db = new PGlite()
  await db.exec(PLATFORM)
  await db.query('insert into auth.users (id, email) values ($1, $2)', [NURSE, 'nurse@test'])
  for (const file of ['shifts-table.sql', 'secure-access.sql', 'push-reminders.sql', 'friends.sql']) await db.exec(read(file))
  await db.query('insert into auth.users (id, email) values ($1, $2), ($3, $4)', [FRIEND, 'friend@test', OTHER, 'other@test'])
  return db
}

export const rerun = (db: PGlite, file: string) => db.exec(read(file))

/** Runs `sql` as that account would through the API; undone afterwards unless `keep` */
export async function as<T = Record<string, unknown>>(
  db: PGlite, who: string | 'anon' | 'service', sql: string, params: unknown[] = [], keep = false,
): Promise<{ rows: T[]; count: number }> {
  await db.exec('begin')
  let done = false
  try {
    const role = who === 'anon' ? 'anon' : who === 'service' ? 'service_role' : 'authenticated'
    await db.query(`select set_config('test.uid', $1, true)`, [role === 'authenticated' ? who : ''])
    await db.exec(`set local role ${role}`)
    const r = await db.query<T>(sql, params)
    done = keep
    return { rows: r.rows, count: r.affectedRows || r.rows.length }
  } finally {
    await db.exec(done ? 'commit' : 'rollback')
  }
}
