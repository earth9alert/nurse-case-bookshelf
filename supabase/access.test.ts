import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, test } from 'vitest'
import { as, FRIEND, NURSE, OTHER, rerun, SHARED, testDb } from './testDb.js'

let db: PGlite
const CASE = '44444444-4444-4444-8444-444444444444'

beforeAll(async () => {
  db = await testDb()
  await db.exec(`
    insert into public.cases (id, user_id, data) values ('${CASE}', '${SHARED}', '{"title":"secret case"}');
    insert into public.shifts (user_id, day, codes) values ('${SHARED}', '2027-01-05', '{morning}'), ('${OTHER}', '2027-01-05', '{night}');
    insert into public.shift_settings (user_id, data) values ('${SHARED}', '{"pay":{"baseSalary":1}}'), ('${OTHER}', '{}');
    insert into public.user_docs (user_id, key, data) values ('${SHARED}', 'surgeons', '[]'), ('${NURSE}', 'license', '{}');
    insert into storage.objects (bucket_id, name) values ('case-images', 'a.jpg');
  `)
}, 60_000)

const rowsOf = async (who: string, table: string) => (await as(db, who, `select * from ${table}`)).count
const refused = (run: Promise<unknown>) => expect(run).rejects.toThrow(/row-level security|permission denied|members only|not a friend/)

describe('a friend', () => {
  test('reads none of the shared data, nor another friend’s', async () => {
    for (const t of ['public.cases', 'public.shifts', 'public.shift_settings', 'public.user_docs', 'storage.objects']) {
      expect([t, await rowsOf(FRIEND, t)]).toEqual([t, 0])
    }
  })

  test('cannot add to it, change it or delete it', async () => {
    await refused(as(db, FRIEND, `insert into public.cases (user_id, data) values ('${SHARED}', '{}')`))
    await refused(as(db, FRIEND, `insert into public.cases (user_id, data) values ('${FRIEND}', '{}')`))
    await refused(as(db, FRIEND, `insert into public.shifts (user_id, day, codes) values ('${SHARED}', '2027-01-06', '{night}')`))
    await refused(as(db, FRIEND, `insert into public.shifts (user_id, day, codes) values ('${OTHER}', '2027-01-06', '{night}')`))
    await refused(as(db, FRIEND, `insert into public.user_docs (user_id, key, data) values ('${SHARED}', 'surgeons', '[]') on conflict (user_id, key) do update set data = excluded.data`))
    await refused(as(db, FRIEND, `insert into public.shifts (user_id, day, codes) values ('${SHARED}', '2027-01-05', '{night}') on conflict (user_id, day) do update set codes = excluded.codes`))
    await refused(as(db, FRIEND, `insert into storage.objects (bucket_id, name) values ('case-images', 'b.jpg')`))
    for (const t of ['public.cases', 'public.shifts', 'public.shift_settings', 'storage.objects']) {
      expect((await as(db, FRIEND, `delete from ${t} returning *`)).rows).toEqual([])
    }
    expect((await as(db, FRIEND, `update public.shifts set codes = '{off}' returning *`)).rows).toEqual([])
  })

  test('keeps a roster and pay settings of their own, and cannot hand a day to someone else', async () => {
    await as(db, FRIEND, `insert into public.shifts (user_id, day, codes) values ('${FRIEND}', '2027-01-05', '{afternoon}')`, [], true)
    await as(db, FRIEND, `insert into public.shift_settings (user_id, data) values ('${FRIEND}', '{}')`, [], true)
    expect((await as<{ codes: string[] }>(db, FRIEND, 'select codes from public.shifts')).rows).toEqual([{ codes: ['afternoon'] }])
    await refused(as(db, FRIEND, `update public.shifts set user_id = '${SHARED}'`))
    expect((await as(db, FRIEND, 'delete from public.shifts returning *')).rows).toHaveLength(1)
  })

  test('is not told about members or friends, and cannot invite, remove or read links', async () => {
    expect((await as(db, FRIEND, 'select public.is_member() as m')).rows).toEqual([{ m: false }])
    await refused(as(db, FRIEND, 'select * from public.friend_list()'))
    await refused(as(db, FRIEND, 'select public.friend_link_new()'))
    await refused(as(db, FRIEND, `select public.friend_remove('${OTHER}')`))
    await refused(as(db, FRIEND, `select * from public.friend_link_look('x')`))
    await refused(as(db, FRIEND, `select * from public.friend_link_take('x')`))
    await refused(as(db, FRIEND, `select public.friend_joined('${OTHER}', '${FRIEND}')`))
    await refused(as(db, FRIEND, `insert into private.members (user_id) values ('${FRIEND}')`))
    await refused(as(db, FRIEND, 'select * from private.members'))
  })
})

describe('a full member', () => {
  test('has the shared data as before', async () => {
    expect(await rowsOf(NURSE, 'public.cases')).toBe(1)
    expect(await rowsOf(NURSE, 'public.shift_settings')).toBe(1)
    expect(await rowsOf(NURSE, 'public.user_docs')).toBe(2)
    expect(await rowsOf(NURSE, 'storage.objects')).toBe(1)
    await as(db, NURSE, `insert into public.shifts (user_id, day, codes) values ('${SHARED}', '2027-01-05', '{night}') on conflict (user_id, day) do update set codes = excluded.codes`)
    await as(db, NURSE, `insert into public.user_docs (user_id, key, data) values ('${NURSE}', 'money', '{}')`)
  })

  test('does not see the rosters of friends', async () => {
    const { rows } = await as<{ user_id: string }>(db, NURSE, 'select user_id from public.shifts')
    expect(rows).toEqual([{ user_id: SHARED }])
  })
})

test('nobody gets anything without signing in', async () => {
  for (const t of ['public.cases', 'public.shifts', 'public.shift_settings', 'public.user_docs']) await refused(as(db, 'anon', `select * from ${t}`))
  for (const f of ['is_member()', 'friend_list()', 'friend_link_new()', `friend_link_look('x')`, `friend_link_take('x')`]) {
    await refused(as(db, 'anon', `select * from public.${f}`))
  }
})

test('running the files again does not let friends in', async () => {
  await rerun(db, 'secure-access.sql')
  await rerun(db, 'friends.sql')
  await rerun(db, 'push-reminders.sql')
  expect((await as(db, FRIEND, 'select public.is_member() as m')).rows).toEqual([{ m: false }])
  expect((await as(db, NURSE, 'select public.is_member() as m')).rows).toEqual([{ m: true }])
  expect(await rowsOf(FRIEND, 'public.cases')).toBe(0)
})

describe('links', () => {
  const link = async (who = NURSE, args = `'เมย์'`) =>
    (await as<{ c: string }>(db, who, `select public.friend_link_new(${args}) as c`, [], true)).rows[0].c
  const look = async (code: string) => (await as(db, 'service', 'select * from public.friend_link_look($1)', [code])).rows
  const take = async (code: string) => (await as<{ id: string; reset_for: string | null }>(db, 'service', 'select * from public.friend_link_take($1)', [code], true)).rows

  test('one works once, and again when the account could not be made', async () => {
    const code = await link()
    expect(code).toMatch(/^[0-9a-f]{32}$/)
    expect(await look(code)).toEqual([{ kind: 'join', name: 'เมย์', email: null }])
    const [first] = await take(code)
    expect(first.reset_for).toBeNull()
    expect(await take(code)).toEqual([])
    expect(await look(code)).toEqual([])
    await as(db, 'service', 'select public.friend_link_back($1)', [first.id], true)
    expect(await take(code)).toHaveLength(1)
    await as(db, 'service', 'select public.friend_joined($1, $2)', [first.id, FRIEND], true)
    const { rows } = await as<{ kind: string; id: string; name: string; email: string }>(db, NURSE, 'select * from public.friend_list()')
    expect(rows.find((r) => r.id === FRIEND)).toMatchObject({ kind: 'friend', name: 'เมย์', email: 'friend@test' })
    expect(rows.some((r) => r.id === NURSE)).toBe(false)
  })

  test('the code itself is not kept', async () => {
    const code = await link()
    const { rows } = await db.query<{ t: string }>('select l::text as t from private.friend_links l')
    expect(rows.some((r) => r.t.includes(code))).toBe(false)
  })

  test('an old or cancelled one does not work', async () => {
    const old = await link()
    await db.exec(`update private.friend_links set expires_at = now() - interval '1 minute' where used_at is null`)
    expect([await look(old), await take(old)]).toEqual([[], []])
    const code = await link()
    const open = (await as<{ kind: string; id: string }>(db, NURSE, 'select * from public.friend_list()')).rows.filter((r) => r.kind === 'link')
    expect(open).toHaveLength(1)
    await as(db, NURSE, 'select public.friend_link_cancel($1)', [open[0].id], true)
    expect(await take(code)).toEqual([])
  })

  test('for a new password: only for friends, and only the newest one', async () => {
    await refused(link(NURSE, `'', '${NURSE}'`))
    const first = await link(NURSE, `'', '${FRIEND}'`)
    const second = await link(NURSE, `'', '${FRIEND}'`)
    expect(await look(first)).toEqual([])
    expect(await look(second)).toEqual([{ kind: 'reset', name: '', email: 'friend@test' }])
    expect((await take(second))[0].reset_for).toBe(FRIEND)
  })
})

test('taking a friend out deletes the account and its roster, and never a member', async () => {
  await refused(as(db, NURSE, `select public.friend_remove('${NURSE}')`))
  await as(db, NURSE, `select public.friend_remove('${OTHER}')`, [], true)
  const left = async (sql: string) => (await db.query(sql)).rows.length
  expect(await left(`select 1 from auth.users where id = '${OTHER}'`)).toBe(0)
  expect(await left(`select 1 from public.shifts where user_id = '${OTHER}'`)).toBe(0)
  expect(await left(`select 1 from public.shift_settings where user_id = '${OTHER}'`)).toBe(0)
  expect(await left(`select 1 from public.shifts where user_id = '${SHARED}'`)).toBe(1)
  expect(await left(`select 1 from public.shifts where user_id = '${FRIEND}'`)).toBe(1)
  // Its devices stay signed in for a while, and must not bring anything back
  await refused(as(db, OTHER, `insert into public.shifts (user_id, day, codes) values ('${OTHER}', '2027-01-07', '{night}')`))
  await refused(as(db, OTHER, `insert into public.shift_settings (user_id, data) values ('${OTHER}', '{}')`))
  await refused(as(db, OTHER, `insert into public.push_subscriptions (endpoint, user_id, p256dh, auth) values ('https://p.test/1', '${OTHER}', 'a', 'b')`))
})
