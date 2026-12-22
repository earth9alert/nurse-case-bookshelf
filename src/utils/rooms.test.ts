import { beforeEach, describe, expect, test } from 'vitest'
import { DEFAULT_CATEGORIES, UNCATEGORIZED_ID } from '../types/case'
import { fakeStorage } from './testStorage'
import {
  LEGACY_ROOMS_KEY, ROOMS_STORAGE_KEY, mergeRooms, migrateLegacyRooms, moveRoom, parseRooms, putRoom, removeRoom, type RoomsDoc,
} from './rooms'

const room = (id: string, name = id) => ({ id, name, color: '#112233', icon: '🏥' })
const ids = (d: RoomsDoc) => d.rooms.map((r) => r.id)
const start = parseRooms(null)

beforeEach(() => { globalThis.localStorage = fakeStorage() })

describe('rooms', () => {
  test('start as the default ones', () => {
    expect(ids(start)).toEqual(DEFAULT_CATEGORIES.map((c) => c.id))
  })

  test('a new room goes before "ไม่ระบุหมวด", an edited one stays in place', () => {
    const doc = putRoom(start, room('a'), 10)
    expect(ids(doc).slice(-2)).toEqual(['a', UNCATEGORIZED_ID])
    const renamed = putRoom(doc, room('ortho', 'กระดูก'), 20)
    expect(ids(renamed)).toEqual(ids(doc))
    expect(renamed.rooms.find((r) => r.id === 'ortho')).toMatchObject({ name: 'กระดูก', at: 20 })
  })

  test('"ไม่ระบุหมวด" cannot be lost', () => {
    expect(ids(removeRoom(start, UNCATEGORIZED_ID, 5))).toContain(UNCATEGORIZED_ID)
    expect(ids(parseRooms([room('only')]))).toEqual(['only', UNCATEGORIZED_ID])
  })

  test('rooms made on two devices are both kept, whichever side merges', () => {
    const phone = putRoom(start, room('phone'), 10)
    const ipad = putRoom(start, room('ipad'), 11)
    const a = mergeRooms(phone, ipad)
    const b = mergeRooms(ipad, phone)
    expect(ids(a)).toEqual(expect.arrayContaining(['phone', 'ipad']))
    expect(new Set(ids(b))).toEqual(new Set(ids(a)))
    // The device that merged uploads; the other one takes that copy and both agree
    expect(mergeRooms(ipad, a)).toEqual(a)
    expect(mergeRooms(a, a)).toEqual(a)
  })

  test('the newest edit of a room wins', () => {
    const old = putRoom(start, room('a', 'เก่า'), 10)
    const fresh = putRoom(old, room('a', 'ใหม่'), 20)
    for (const m of [mergeRooms(old, fresh), mergeRooms(fresh, old)]) {
      expect(m.rooms.find((r) => r.id === 'a')?.name).toBe('ใหม่')
    }
  })

  test('a deleted room stays deleted, unless it was edited afterwards', () => {
    const doc = putRoom(start, room('a'), 10)
    const gone = removeRoom(doc, 'a', 20)
    expect(ids(mergeRooms(doc, gone))).not.toContain('a')
    expect(ids(mergeRooms(gone, doc))).not.toContain('a')
    expect(ids(mergeRooms(gone, putRoom(doc, room('a'), 30)))).toContain('a')
  })

  test('the newest order wins, and rooms it does not know go in before "ไม่ระบุหมวด"', () => {
    const moved = moveRoom(start, 0, 2, 50)
    const other = putRoom(start, room('a'), 10)
    const expected = [...ids(moved).slice(0, -1), 'a', UNCATEGORIZED_ID]
    expect(ids(mergeRooms(other, moved))).toEqual(expected)
    expect(ids(mergeRooms(moved, other))).toEqual(expected)
  })

  test('read the same whatever order the database returns the fields in', () => {
    const doc = removeRoom(removeRoom(putRoom(start, room('a'), 10), 'zz', 3), 'b', 4)
    const shuffled = { orderAt: doc.orderAt, deleted: [...doc.deleted].reverse(), rooms: doc.rooms.map((r) => ({ icon: r.icon, at: r.at, id: r.id, color: r.color, name: r.name })) }
    expect(JSON.stringify(parseRooms(shuffled))).toBe(JSON.stringify(parseRooms(doc)))
  })

  test('damaged rooms are left out', () => {
    expect(ids(parseRooms({ rooms: [null, 5, { id: 'x' }, { ...room('ok'), color: 'red' }, room('ok'), room('ok')] }))).toEqual(['ok', UNCATEGORIZED_ID])
  })
})

describe('rooms kept by the version before syncing', () => {
  test('move over once, and count as newer than untouched defaults', () => {
    const list = [{ ...DEFAULT_CATEGORIES[1], name: 'กระดูก' }, room('mine'), ...DEFAULT_CATEGORIES.slice(2)]
    localStorage.setItem(LEGACY_ROOMS_KEY, JSON.stringify(list))
    migrateLegacyRooms()
    const doc = parseRooms(JSON.parse(localStorage.getItem(ROOMS_STORAGE_KEY)!))
    expect(ids(doc).slice(0, 2)).toEqual(['ortho', 'mine'])
    const merged = mergeRooms(doc, start)
    expect(merged.rooms.find((r) => r.id === 'ortho')?.name).toBe('กระดูก')
    expect(ids(merged)).toContain('mine')
    // A second start does not undo what has changed since
    localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(putRoom(doc, room('later'), 99)))
    migrateLegacyRooms()
    expect(localStorage.getItem(ROOMS_STORAGE_KEY)).toContain('later')
  })
})
