import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  loadPictureOptions, MAX_NAME, NO_OPTIONS, pictureAlt, pictureFileName, PICTURE_STORAGE_KEY, rosterPicture, savePictureOptions,
  type PictureDay, type PictureOptions,
} from './rosterPicture'
import type { ExtrasMap, ShiftMap } from './shifts'

const JAN = new Date(2027, 0, 1)
const NOW = new Date(2026, 11, 31, 18)
const ALL: PictureOptions = { name: 'สมาย', team: true, swap: true }
const draw = (shifts: ShiftMap, extras: ExtrasMap = {}, options: Partial<PictureOptions> = {}, month = JAN) =>
  rosterPicture(month, shifts, extras, { ...NO_OPTIONS, ...options }, NOW)
const dayIn = (p: ReturnType<typeof draw>, date: number) => p.weeks.flat().find((d) => d?.date === date) as PictureDay
const lines = (d: PictureDay) => d.lines.map((l) => l && `${l.kind}:${l.text}`)
const marks = (d: PictureDay) => d.marks.map((m) => m.text)

describe('the month', () => {
  test('starts on Sunday and has only its own days', () => {
    // 1 January 2027 is a Friday
    const p = draw({ '2027-01-01': ['morning'], '2026-12-31': ['night'], '2027-02-01': ['night'] })
    expect(p.title).toBe('มกราคม 2570')
    expect(p.weeks).toHaveLength(6)
    expect(p.weeks.every((w) => w.length === 7)).toBe(true)
    expect(p.weeks[0].map((d) => d?.date ?? 0)).toEqual([0, 0, 0, 0, 0, 1, 2])
    expect(p.weeks[5].map((d) => d?.date ?? 0)).toEqual([31, 0, 0, 0, 0, 0, 0])
    expect(p.totals.map((t) => t.code)).toEqual(['morning'])
  })

  test('takes four weeks when February fits in them', () => {
    const p = draw({ '2026-02-01': ['morning'] }, {}, {}, new Date(2026, 1, 1))
    expect(p.weeks).toHaveLength(4)
    expect(p.weeks.flat().every(Boolean)).toBe(true)
  })

  test('is empty without a shift, and not with only a standby', () => {
    expect(draw({}).empty).toBe(true)
    expect(draw({ '2027-01-02': [] }, { '2027-01-02': { team: 1 } }).empty).toBe(true)
    expect(draw({ '2026-12-31': ['morning'] }).empty).toBe(true)
    expect(draw({ '2027-01-02': ['off'] }).empty).toBe(false)
    expect(draw({}, { '2027-01-02': { standby: { order: 1, calls: 0 } } }).empty).toBe(false)
  })
})

describe('a day', () => {
  test('has เช้า, บ่าย and ดึก on their own lines, joined when one goes straight on into the next', () => {
    const p = draw({ '2027-01-04': ['morning', 'afternoon'], '2027-01-05': ['night'], '2027-01-06': ['morning', 'night'] })
    expect(lines(dayIn(p, 4))).toEqual(['work:เช้า', 'work:บ่าย', null])
    expect(dayIn(p, 4).lines.map((l) => l && [l.joinsUp, l.joinsDown])).toEqual([[false, true], [true, false], null])
    expect(lines(dayIn(p, 5))).toEqual([null, null, 'work:ดึก'])
    expect(dayIn(p, 6).lines.map((l) => l && [l.joinsUp, l.joinsDown])).toEqual([[false, false], null, [false, false]])
  })

  test('says when a shift ended off its usual time', () => {
    const p = draw({ '2027-01-04': ['afternoon'] }, { '2027-01-04': { ends: { afternoon: '22:00' } } })
    expect(lines(dayIn(p, 4))[1]).toBe('work:บ่าย ถึง 22.00')
  })

  test('has standby on the line of its hours, and OFF above it', () => {
    const p = draw(
      { '2027-01-07': ['off'], '2027-01-11': ['off'], '2027-01-12': ['off'], '2027-01-24': ['night'] },
      {
        '2027-01-07': { standby: { order: 1, calls: 2 } },
        '2027-01-11': { standbyPm: { order: 2, calls: 0 }, standby: { order: 3, calls: 0 } },
        '2027-01-24': { standby: { order: 1, calls: 0 } },
      },
    )
    expect(lines(dayIn(p, 7))).toEqual([null, null, 'standby:สแตนบาย 1'])
    expect(dayIn(p, 7).off).toEqual({ text: 'OFF', lines: 2 })
    expect(lines(dayIn(p, 11))).toEqual([null, 'standby:สแตนบาย 2', 'standby:สแตนบาย 3'])
    expect(dayIn(p, 11).off?.lines).toBe(1)
    expect(dayIn(p, 12).off?.lines).toBe(3)
    // The line is taken by the shift: written under the day instead
    expect(lines(dayIn(p, 24))).toEqual([null, null, 'work:ดึก'])
    expect(marks(dayIn(p, 24))).toEqual(['สแตนบาย 1'])
  })

  test('is red with its name on a public holiday', () => {
    const p = draw({ '2027-01-02': ['morning'] })
    expect(dayIn(p, 1)).toMatchObject({ holiday: true, weekend: false })
    expect(dayIn(p, 1).marks[0]).toMatchObject({ tone: 'holiday' })
    expect(dayIn(p, 2)).toMatchObject({ holiday: false, weekend: true })
  })
})

describe('what leaves the phone', () => {
  const shifts: ShiftMap = { '2027-01-04': ['afternoon'], '2027-01-05': ['off'] }
  const extras: ExtrasMap = {
    '2027-01-04': {
      ot: 3, team: 2, mates: 'พี่ลับ', cases: ['case-secret'], swap: { with: 'เพื่อนลับ', dir: 'took' }, duties: ['board'],
      standby: { order: 1, calls: 7 },
    },
    '2027-01-05': { leave: 'sick' },
  }

  test('is only the shifts until more is asked for', () => {
    const day = dayIn(draw(shifts, extras), 4)
    expect(marks(day)).toEqual([])
    expect(marks(dayIn(draw(shifts, extras, { team: true }), 4))).toEqual(['ทีม 2', 'กระดาน'])
    expect(marks(dayIn(draw(shifts, extras, { swap: true }), 4))).toEqual(['แลกเวร'])
  })

  test('never has money, OT, cases, names or the kind of leave, whatever is asked for', () => {
    const p = draw(shifts, extras, ALL), all = JSON.stringify(p)
    expect(dayIn(p, 5).off?.text).toBe('ลา')
    expect(all).not.toMatch(/ลับ|secret|OT|บาท|ป่วย|sick|7 ครั้ง|calls/)
    expect(p.owner).toBe('ตารางเวรของ สมาย')
    expect(draw(shifts, extras, { name: '   ' }).owner).toBe('ตารางเวร')
  })
})

test('the words under the month count it up and say which night is meant', () => {
  const p = draw(
    { '2027-01-04': ['morning', 'afternoon'], '2027-01-05': ['night'], '2027-01-31': ['night'], '2027-01-06': ['off'], '2027-01-07': ['off'] },
    { '2027-01-06': { leave: 'vacation' }, '2027-01-07': { standby: { order: 1, calls: 0 } } },
  )
  expect(p.totals.map((t) => `${t.label} ${t.count}`)).toEqual(['เช้า 1 เวร', 'บ่าย 1 เวร', 'ดึก 2 เวร', 'OFF 2 วัน'])
  expect(p.totals[3].about).toBe('รวมวันลา 1 วัน')
  expect(p.notes[0]).toMatch(/^ดึกวันที่ 5 คือ .+ ของวันที่ 5 ถึง .+ ของวันที่ 6$/)
  expect(p.notes[1]).toMatch(/^สแตนบายดึก 1 /)
  expect(p.stamp).toContain('2569')
  expect(draw({ '2027-01-04': ['morning'] }).notes).toEqual([])
  expect(pictureFileName(p)).toBe('ตารางเวร-มกราคม-2570.png')
  expect(pictureAlt(p)).toBe('รูปตารางเวร มกราคม 2570: เช้า 1 เวร บ่าย 1 เวร ดึก 2 เวร OFF 2 วัน')
})

test('a night on the last day of the month ends on the 1st', () => {
  expect(draw({ '2027-01-31': ['night'] }).notes[0]).toMatch(/ของวันที่ 31 ถึง .+ ของวันที่ 1$/)
})

describe('the choices', () => {
  afterEach(() => vi.unstubAllGlobals())
  const store = (raw?: string) => {
    const kept = new Map(raw === undefined ? [] : [[PICTURE_STORAGE_KEY, raw]])
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) })
  }

  test('are kept on the device', () => {
    store()
    expect(loadPictureOptions()).toEqual(NO_OPTIONS)
    savePictureOptions(ALL)
    expect(loadPictureOptions()).toEqual(ALL)
  })

  test('fall back to nothing extra when what is kept is broken or storage is blocked', () => {
    for (const raw of ['{', 'null', '5', '"x"']) {
      store(raw)
      expect(loadPictureOptions(), raw).toEqual(NO_OPTIONS)
    }
    store(JSON.stringify({ name: 'ก'.repeat(200), team: 'yes', swap: 1 }))
    expect(loadPictureOptions()).toEqual({ name: 'ก'.repeat(MAX_NAME), team: false, swap: false })
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } })
    expect(loadPictureOptions()).toEqual(NO_OPTIONS)
    expect(() => savePictureOptions(ALL)).not.toThrow()
  })
})
