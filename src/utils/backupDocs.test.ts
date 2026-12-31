import { beforeEach, describe, expect, test } from 'vitest'
import { fakeStorage } from './testStorage'
import { applyDocs, collectDocs, docLabels } from './backupDocs'
import { buildBackup, importBackup, type ScheduleBackup } from './backup'
import { parseRooms, putRoom, removeRoom, ROOMS_STORAGE_KEY } from './rooms'
import { EXPERIENCE_STORAGE_KEY, parseExperience } from './experience'
import { HANDOVER_STORAGE_KEY, parseHandover } from './handover'
import { DEFAULT_MONEY, MONEY_STORAGE_KEY, parseMoney } from './money'
import { ANATOMY_NOTES_STORAGE_KEY, parseAnatomyNotes, withNote } from './anatomyNotes'
import { SCOPE_LOG_KEY, parseScopeLog, removeEntry } from '../data/scopeLog'
import { SWEET_STORAGE_KEY } from './sweet'
import { dropDay, EMPTY_DAYS, mergeOurDays, OUR_DAYS_STORAGE_KEY, parseOurDays, putDay } from './ourDays'
import { AQUARIUM_STORAGE_KEY, DEFAULT_AQUARIUM, arrange, mergeAquarium, parseAquarium } from './aquarium'
import { clearedPlaces, parseTable, samplePlaces, TABLE_STORAGE_KEY } from './table'
import { EMPTY_MEMORY, STUDY_STORAGE_KEY, answered, mergeMemory, parseMemory } from './studyMemory'

const put = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value))
const get = (key: string): unknown => JSON.parse(localStorage.getItem(key) ?? 'null')

const entry = (id: string, procedure = id) => ({ id, date: '2026-12-01', procedure, caseId: '', role: 'scrub', note: '' })
const note = (id: string, other = id) => ({ id, date: '2026-12-01', shift: 'morning', todos: [], equipment: '', restock: '', other, updatedAt: '' })
const scope = (id: string, at = 1) => ({ id, at, insertionMs: null, withdrawalMs: null, pausedMs: 0, cecum: true, bbps: [null, null, null], polypJars: 0, biopsyJars: 0, methods: [] })
const room = (id: string, name = id) => ({ id, name, color: '#112233', icon: '🏥' })
const emptySchedule: ScheduleBackup = { shifts: {}, extras: {}, settings: null }

const fill = () => {
  put(ROOMS_STORAGE_KEY, putRoom(parseRooms(null), room('mine'), 5))
  put(EXPERIENCE_STORAGE_KEY, { entries: [entry('e1')], skipped: ['2026-12-01|c1'] })
  put(HANDOVER_STORAGE_KEY, { notes: [note('h1')] })
  put(MONEY_STORAGE_KEY, { ...DEFAULT_MONEY, payday: 25, actual: { '2026-11': 30000 } })
  put(ANATOMY_NOTES_STORAGE_KEY, { notes: { liver: 'โน้ตตับ' }, v: 2 })
  put(SCOPE_LOG_KEY, { entries: [scope('s1')], deleted: [] })
  put(STUDY_STORAGE_KEY, answered(EMPTY_MEMORY, 'c1:dx', true, new Date(2026, 11, 1)))
  put(SWEET_STORAGE_KEY, { on: true, name: 'ก', from: 'ข', note: 'ค' })
}

const throughFile = async (cases: unknown[] = []) => {
  const json = JSON.stringify(buildBackup(cases as never, emptySchedule, collectDocs()))
  const result = await importBackup(new File([json], 'backup.json', { type: 'application/json' }))
  if (!result.ok) throw new Error(result.message)
  return result
}

beforeEach(() => { globalThis.localStorage = fakeStorage() })

describe('the full backup', () => {
  test('brings every document back on an empty device', async () => {
    fill()
    const before = Object.fromEntries([EXPERIENCE_STORAGE_KEY, HANDOVER_STORAGE_KEY, MONEY_STORAGE_KEY, ANATOMY_NOTES_STORAGE_KEY, SCOPE_LOG_KEY, SWEET_STORAGE_KEY, STUDY_STORAGE_KEY].map((k) => [k, get(k)]))
    const { docs } = await throughFile()
    globalThis.localStorage = fakeStorage()
    applyDocs(docs, false)
    for (const [key, value] of Object.entries(before)) expect(get(key), key).toEqual(value)
    expect(parseRooms(get(ROOMS_STORAGE_KEY)).rooms.map((r) => r.id)).toContain('mine')
  })

  test('brings a deleted special day back with its letter, and other devices do not undo it', async () => {
    const day = { kind: 'anniversary' as const, title: 'ของเรา', month: 2, day: 14, year: 2024 }
    const doc = putDay(EMPTY_DAYS, 'a', day, 'รักนะ', 1000), other = putDay(EMPTY_DAYS, 'b', { ...day, title: 'อื่น' }, undefined, 1000)
    put(OUR_DAYS_STORAGE_KEY, doc)
    const { docs } = await throughFile()
    const deleted = dropDay(doc, 'a', 2000)
    for (const [merge, titles] of [[true, ['อื่น', 'ของเรา']], [false, ['ของเรา']]] as const) {
      put(OUR_DAYS_STORAGE_KEY, { ...deleted, days: other.days })
      applyDocs(docs, merge)
      const mine = parseOurDays(get(OUR_DAYS_STORAGE_KEY))
      expect(mine.days.map((d) => d.title).sort()).toEqual([...titles].sort())
      const synced = mergeOurDays(mine, { ...deleted, days: other.days }).days
      expect(synced.map((d) => d.title).sort()).toEqual([...titles].sort())
      expect(synced.find((d) => d.id === 'a')?.note).toBe('รักนะ')
    }
  })

  test('brings the fish tank back, and other devices do not undo it', async () => {
    put(AQUARIUM_STORAGE_KEY, arrange(DEFAULT_AQUARIUM, { scene: 'candy' }, 1000))
    const { docs } = await throughFile()
    const later = arrange(DEFAULT_AQUARIUM, { scene: 'deep' }, 2000)
    // Added to a tank she arranged: hers stays. To one never touched: the file's.
    put(AQUARIUM_STORAGE_KEY, later)
    applyDocs(docs, true)
    expect(get(AQUARIUM_STORAGE_KEY)).toEqual(later)
    put(AQUARIUM_STORAGE_KEY, DEFAULT_AQUARIUM)
    applyDocs(docs, true)
    expect(get(AQUARIUM_STORAGE_KEY)).toMatchObject({ scene: 'candy' })
    // Replaced: the cloud still has the later tank, and must not win when they meet
    put(AQUARIUM_STORAGE_KEY, later)
    applyDocs(docs, false)
    expect(mergeAquarium(parseAquarium(get(AQUARIUM_STORAGE_KEY)), later).scene).toBe('candy')
  })

  test('leaves out what was never used', () => {
    put(AQUARIUM_STORAGE_KEY, DEFAULT_AQUARIUM)
    put(MONEY_STORAGE_KEY, DEFAULT_MONEY)
    put(EXPERIENCE_STORAGE_KEY, { entries: [], skipped: [] })
    expect(collectDocs()).toEqual({})
    expect(docLabels({})).toEqual([])
  })

  test('from before these documents wipes nothing', async () => {
    fill()
    const old = { version: 1, exportedAt: '', cases: [], shifts: { '2026-12-01': ['morning'] } }
    const result = await importBackup(new File([JSON.stringify(old)], 'old.json'))
    expect(result).toMatchObject({ ok: true, docs: {} })
    const before = { ...collectDocs() }
    applyDocs({}, false)
    expect(collectDocs()).toEqual(before)
  })

  test('says what is in the file', async () => {
    fill()
    const { docs } = await throughFile()
    expect(docLabels(docs)).toEqual(expect.arrayContaining(['ประสบการณ์ 1 เคส', 'โน้ตส่งเวร 1 ใบ', 'สถิติส่องกล้อง 1 เคส']))
  })

  test('a file with damaged documents still imports the rest', async () => {
    const bad = { version: 1, exportedAt: '', cases: [], docs: { experience: 'x', money: 7, rooms: [null], nope: {}, handover: { notes: [note('h1')] } } }
    const result = await importBackup(new File([JSON.stringify(bad)], 'bad.json'))
    expect(result).toMatchObject({ ok: true })
    expect(result.ok && Object.keys(result.docs)).toEqual(['handover'])
  })
})

describe('importing as "ผสม"', () => {
  test('adds what is missing and takes the file for the same item', () => {
    fill()
    applyDocs({
      experience: parseExperience({ entries: [entry('e1', 'ใหม่'), entry('e2')], skipped: [] }),
      handover: parseHandover({ notes: [note('h2')] }),
      anatomyNotes: parseAnatomyNotes({ notes: { spleen: 'ม้าม' } }),
    }, true)
    const exp = parseExperience(get(EXPERIENCE_STORAGE_KEY))
    expect(exp.entries.map((e) => [e.id, e.procedure]).sort()).toEqual([['e1', 'ใหม่'], ['e2', 'e2']])
    expect(exp.skipped).toEqual(['2026-12-01|c1'])
    expect(parseHandover(get(HANDOVER_STORAGE_KEY)).notes.map((n) => n.id).sort()).toEqual(['h1', 'h2'])
    expect(parseAnatomyNotes(get(ANATOMY_NOTES_STORAGE_KEY)).notes).toEqual({ liver: 'โน้ตตับ', spleen: 'ม้าม' })
  })

  test('keeps her own money settings and only fills in months she has not entered', () => {
    fill()
    applyDocs({ money: parseMoney({ ...DEFAULT_MONEY, payday: 1, actual: { '2026-10': 111, '2026-11': 222 } }) }, true)
    expect(parseMoney(get(MONEY_STORAGE_KEY))).toMatchObject({ payday: 25, actual: { '2026-10': 111, '2026-11': 30000 } })
  })

  test('takes the money settings when there are none here', () => {
    applyDocs({ money: parseMoney({ ...DEFAULT_MONEY, payday: 28 }) }, true)
    expect(parseMoney(get(MONEY_STORAGE_KEY)).payday).toBe(28)
  })
})

test('a document that does not fit on the device is not reported as imported', () => {
  globalThis.localStorage = fakeStorage(300)
  const applied = applyDocs({
    anatomyNotes: parseAnatomyNotes({ notes: { liver: 'ตับ' } }),
    handover: parseHandover({ notes: [note('h1', 'x'.repeat(900))] }),
  }, true)
  expect(Object.keys(applied)).toEqual(['anatomyNotes'])
})

describe('the flashcard memory', () => {
  const old = answered(EMPTY_MEMORY, 'a', true, new Date(2026, 10, 1))
  const cloud = answered(answered(EMPTY_MEMORY, 'a', false, new Date(2026, 11, 1)), 'b', true, new Date(2026, 11, 1))
  const here = () => parseMemory(get(STUDY_STORAGE_KEY))

  test('"แทนที่" still holds after merging with the cloud copy, and later answers count again', () => {
    put(STUDY_STORAGE_KEY, cloud)
    applyDocs({ study: old }, false)
    const synced = mergeMemory(here(), cloud)
    expect(Object.keys(synced.cards)).toEqual(['a'])
    expect(synced.cards.a).toMatchObject({ box: old.cards.a.box, due: old.cards.a.due })
    const later = answered(synced, 'b', true, new Date(Date.now() + 60_000))
    expect(Object.keys(mergeMemory(later, synced).cards)).toEqual(['a', 'b'])
  })

  test('"ผสม" after that still brings in an older file', () => {
    put(STUDY_STORAGE_KEY, cloud)
    applyDocs({ study: old }, false)
    applyDocs({ study: answered(EMPTY_MEMORY, 'c', true, new Date(2026, 9, 1)) }, true)
    expect(Object.keys(here().cards)).toEqual(['a', 'c'])
  })
})

test('an old note on the appendix shows on its opening too, until it is changed there', () => {
  const doc = parseAnatomyNotes({ notes: { appendix: 'จด' } })
  expect(doc.notes).toEqual({ appendix: 'จด', 'appendix-orifice': 'จด' })
  expect(parseAnatomyNotes(withNote(doc, 'appendix-orifice', '')).notes).toEqual({ appendix: 'จด' })
})

describe('bringing back something deleted', () => {
  test('a room', () => {
    const doc = putRoom(parseRooms(null), room('a'), 5)
    put(ROOMS_STORAGE_KEY, removeRoom(doc, 'a', 9))
    applyDocs({ rooms: doc }, true)
    expect(parseRooms(get(ROOMS_STORAGE_KEY)).rooms.map((r) => r.id)).toContain('a')
  })

  test('a colonoscopy, once however often the file is imported', () => {
    const file = parseScopeLog({ entries: [scope('s1'), scope('s2', 2)] })
    put(SCOPE_LOG_KEY, removeEntry(file, 's1'))
    applyDocs({ scopeLog: file }, true)
    applyDocs({ scopeLog: file }, true)
    expect(parseScopeLog(get(SCOPE_LOG_KEY)).entries.map((e) => e.at)).toEqual([1, 2])
  })

  test('"แทนที่" removes rooms and colonoscopies that are not in the file, on every device', () => {
    fill()
    applyDocs({ rooms: putRoom(parseRooms(null), room('file'), 1), scopeLog: parseScopeLog({ entries: [scope('s9')] }) }, false)
    const rooms = parseRooms(get(ROOMS_STORAGE_KEY))
    expect(rooms.rooms.map((r) => r.id)).toContain('file')
    expect(rooms.rooms.map((r) => r.id)).not.toContain('mine')
    expect(rooms.deleted.map((d) => d.id)).toContain('mine')
    const log = parseScopeLog(get(SCOPE_LOG_KEY))
    expect(log.entries.map((e) => e.id)).toEqual(['s9'])
    expect(log.deleted).toContain('s1')
  })
})

describe('the instrument table', () => {
  beforeEach(() => { localStorage.clear() })

  test('is left out until it has been arranged or played', () => {
    put(TABLE_STORAGE_KEY, parseTable(null))
    expect(collectDocs().table).toBeUndefined()
    put(TABLE_STORAGE_KEY, { ...parseTable(null), places: clearedPlaces(samplePlaces()) })
    expect(docLabels(collectDocs())).toEqual(['โต๊ะเครื่องมือ'])
  })

  test('a table arranged here stays as it is, and the best rounds of both are kept', () => {
    const mine = { ...parseTable(null), places: clearedPlaces(samplePlaces()), best: { name: { right: 9, seconds: 3 } } }
    const file = { ...parseTable(null), best: { name: { right: 5, seconds: 6 }, task: { right: 7, seconds: 5 } } }
    put(TABLE_STORAGE_KEY, mine)
    applyDocs({ table: file }, true)
    expect(parseTable(get(TABLE_STORAGE_KEY)).places).toEqual(parseTable(mine).places)
    expect(parseTable(get(TABLE_STORAGE_KEY)).best).toEqual({ name: { right: 9, seconds: 3 }, task: { right: 7, seconds: 5 } })
  })

  test('comes over from the file when this device still has the sample', () => {
    put(TABLE_STORAGE_KEY, { ...parseTable(null), places: samplePlaces() })
    applyDocs({ table: { ...parseTable(null), places: clearedPlaces(samplePlaces()) } }, true)
    expect(parseTable(get(TABLE_STORAGE_KEY)).places).toEqual(parseTable({ places: clearedPlaces(samplePlaces()) }).places)
  })
})
