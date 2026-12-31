import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { as, FRIEND, NURSE, OTHER, SHARED, testDb } from './testDb.js'

let db: PGlite
let secret: string
const CASE = '44444444-4444-4444-8444-444444444444'
const KINDS = ['morning', 'afternoon', 'night'] as const

beforeAll(async () => {
  db = await testDb()
  secret = (await db.query<{ secret: string }>('select secret from private.push_config')).rows[0].secret
  await db.query('insert into public.cases (id, user_id, data) values ($1, $2, $3)', [CASE, SHARED, { title: 'secret case' }])
}, 60_000)

beforeEach(async () => {
  await db.exec('delete from private.push_sent; delete from public.push_subscriptions; delete from public.shifts; delete from public.shift_settings')
  for (const [who, name] of [[NURSE, 'nurse'], [FRIEND, 'friend'], [OTHER, 'other']]) {
    await as(db, who, `insert into public.push_subscriptions (endpoint, p256dh, auth, lead_minutes, evening) values ($1, 'k', 'a', 60, false)`, [`https://push.test/${name}`], true)
  }
})

/** Hours from Thai midnight of today that a shift starting in one hour from now has */
const soon = async () => (await db.query<{ day: string; h: number }>(`
  select ((now() at time zone 'Asia/Bangkok')::date)::text as day,
    (extract(epoch from (now() at time zone 'Asia/Bangkok')::time) / 3600 + 59.0 / 60)::float as h`)).rows[0]

const roster = (who: string, day: string, codes: string[], extras: unknown = {}, settings?: unknown) => Promise.all([
  db.query('insert into public.shifts (user_id, day, codes, extras) values ($1, $2, $3, $4)', [who, day, codes, JSON.stringify(extras)]),
  settings && db.query('insert into public.shift_settings (user_id, data) values ($1, $2)', [who, JSON.stringify(settings)]),
])
const due = async () => (await as<{ endpoint: string; codes: string[]; cases: string[]; times: unknown }>(db, 'anon', 'select * from public.push_due($1)', [secret])).rows

describe('shift reminders', () => {
  test('each phone follows its own roster, at the hours set for it', async () => {
    const { day, h } = await soon()
    const at = { [KINDS[0]]: { start: h, end: h + 8 } }
    await roster(SHARED, day, ['morning'], { cases: [CASE] }, { times: at })
    await roster(FRIEND, day, ['off'])
    await roster(OTHER, day, ['morning'], {}, { times: { morning: { start: h + 3, end: h + 9 } } })
    const rows = await due()
    expect(rows.map((r) => r.endpoint)).toEqual(['https://push.test/nurse'])
    expect(rows[0]).toMatchObject({ codes: ['morning'], cases: ['secret case'], times: at })
  })

  test('a friend’s row never carries case names, whatever they save', async () => {
    const { day, h } = await soon()
    await roster(FRIEND, day, ['morning'], { cases: [CASE] }, { times: { morning: { start: h, end: h + 8 } } })
    const rows = await due()
    expect(rows).toHaveLength(1)
    expect(rows[0].cases).toEqual([])
  })

  test('nonsense saved by a friend does not stop the others', async () => {
    const { day, h } = await soon()
    await roster(SHARED, day, ['morning'], {}, { times: { morning: { start: h, end: h + 8 } } })
    await roster(FRIEND, day, ['morning', 'night'], { cases: 'x' }, { times: { morning: { start: '7; drop' }, night: { start: 1e300 }, afternoon: 5 } })
    await roster(OTHER, day, ['afternoon'], [], 'text')
    expect((await due()).some((r) => r.endpoint === 'https://push.test/nurse')).toBe(true)
  })

  test('hours: the usual ones unless a sensible number is saved', async () => {
    const start = async (times: unknown, code: string) =>
      Number((await db.query<{ s: string }>('select private.shift_start($1, $2) as s', [JSON.stringify(times), code])).rows[0].s)
    expect(await Promise.all(KINDS.map((k) => start(null, k)))).toEqual([7, 18, 24])
    expect(await start({ night: { start: 19.5 } }, 'night')).toBe(19.5)
    expect(await start({ night: { start: 500 } }, 'night')).toBe(24)
  })

  test('only a full member’s phone says where the app lives: the secret is sent there', async () => {
    const url = async () => (await db.query<{ app_url: string | null }>('select app_url from private.push_config')).rows[0].app_url
    await as(db, FRIEND, `select public.push_register_app('https://evil.test')`, [], true)
    expect(await url()).toBeNull()
    await as(db, NURSE, `select public.push_register_app('https://app.test')`, [], true)
    expect(await url()).toBe('https://app.test')
  })
})
