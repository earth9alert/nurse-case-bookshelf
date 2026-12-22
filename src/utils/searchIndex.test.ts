import { describe, expect, test } from 'vitest'
import type { SurgicalCase } from '../types/case'
import { DEFAULT_CATEGORIES } from '../types/case'
import { appDocs, type SearchSources } from './searchIndex'
import { guideDocs } from './searchGuides'
import { searchDocs } from './search'

const sample: SurgicalCase = {
  id: 'c1', categoryId: 'ortho', title: 'Total Knee Replacement', subtitle: 'เปลี่ยนข้อเข่า', color: '#c2607a',
  updatedAt: '', dx: '<p>OA knee</p>', operation: '', anatomy: '', roomSetup: '',
  equipment: { store: ['Bone cement'], room: [], basket: [] }, positioning: '', draping: '', steps: '<p>วาง <b>tour</b>niquet</p>', images: {},
  sectionNotes: { draping: { text: 'ผ้าเขียว 2 ผืน' } }, personaNotes: 'ถามพี่เรื่องซีเมนต์',
}
const sources: SearchSources = {
  cases: [sample],
  rooms: DEFAULT_CATEGORIES,
  surgeons: [{ id: 's1', name: 'อ.สมชาย', specialty: 'Ortho', gloves: '7.5', sutures: 'Vicryl 2-0', notes: '', updatedAt: '' }],
  sets: [{ id: 'i1', name: 'Lap chole', note: '', caseIds: [], updatedAt: '', items: [{ id: 'x', name: 'Maryland dissector', alias: 'แมรี่', use: 'เลาะ', qty: 1, image: '' }] }],
  handover: { notes: [{ id: 'h1', date: '2026-12-21', shift: 'morning', todos: [{ id: 't', text: 'ตามผลชิ้นเนื้อ', done: false }], equipment: 'ไฟผ่าตัดห้อง 2 เสีย', restock: '', other: '', updatedAt: '' }] },
  experience: {
    entries: [
      { id: 'e1', date: '2025-03-02', procedure: 'Appendectomy', caseId: '', role: 'scrub', note: 'ครั้งแรก' },
      { id: 'e2', date: '2026-12-01', procedure: 'appendectomy ', caseId: '', role: 'scrub', note: '' },
    ],
    skipped: [],
  },
}
const docs = [...appDocs(sources), ...guideDocs]
const top = (q: string) => {
  const hit = searchDocs(docs, q)[0]
  return hit && { kind: hit.doc.kind, id: hit.doc.id, target: hit.target }
}

describe('what the search box finds', () => {
  test.each([
    ['ตารางเวร', { kind: 'tool', id: 'shifts' }],
    ['ค่าเวร การเงิน', { kind: 'tool', id: 'money' }],
    ['Orthopedics', { kind: 'room', id: 'ortho' }],
    ['knee total', { kind: 'case', id: 'c1' }],
    ['cement', { kind: 'case', id: 'c1', target: 'equipment' }],
    ['tourniquet', { kind: 'case', id: 'c1', target: 'steps' }],
    ['ผ้าเขียว', { kind: 'case', id: 'c1', target: 'draping' }],
    ['ซีเมนต์', { kind: 'case', id: 'c1' }],
    ['สมชาย', { kind: 'surgeon', id: 's1' }],
    ['แมรี่', { kind: 'instruments', id: 'i1' }],
    ['ไฟผ่าตัดห้อง 2', { kind: 'handover', id: 'h1' }],
    ['ครั้งแรก', { kind: 'experience', target: 'e1' }],
    ['ไวคริล', { kind: 'suture', id: 'vicryl' }],
    ['reverse cutting', { kind: 'suture', id: 'needles' }],
    ['femur', { kind: 'anatomy' }],
  ])('%s', (q, expected) => {
    expect(top(q)).toMatchObject(expected)
  })

  test('the same operation is one result, however often it was logged', () => {
    const hits = searchDocs(docs, 'appendectomy').filter((h) => h.doc.kind === 'experience')
    expect(hits).toHaveLength(1)
    expect(hits[0].doc.subtitle).toContain('2 ครั้ง')
    // Its latest entry is the one to open
    expect(hits[0].target ?? hits[0].doc.id).toBe('e2')
  })

  test('blank handover notes and unnamed items do not get in the way', () => {
    const blank = appDocs({ ...sources, cases: [], rooms: [], surgeons: [{ ...sources.surgeons[0], name: '' }], sets: [{ ...sources.sets[0], name: '', items: [] }], handover: { notes: [{ ...sources.handover.notes[0], todos: [], equipment: '' }] }, experience: { entries: [], skipped: [] } })
    expect(blank.filter((d) => d.kind === 'handover' || d.kind === 'instruments')).toEqual([])
    expect(blank.find((d) => d.kind === 'surgeon')?.title).toBe('ยังไม่ได้ใส่ชื่อหมอ')
  })

  test('every id is unique within its kind', () => {
    const ids = docs.map((d) => `${d.kind}:${d.id}`)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
  })
})
