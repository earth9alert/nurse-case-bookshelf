import { SECTIONS, type Category, type SectionKey, type SurgicalCase } from '../types/case'
import { HOME_TOOLS, MORE_TOOLS } from '../data/tools'
import { keyDate } from './license'
import { byDateDesc, procedureKey, type ExperienceDoc, type ExperienceEntry } from './experience'
import { isBlankNote, shiftLabel, type HandoverDoc } from './handover'
import { isBlankSet, type InstrumentSet } from './instruments'
import type { SurgeonNote } from './surgeons'
import { plainText, searchDoc, type SearchDoc, type SearchField } from './search'

/** Her own data, as the home search box looks through it. The built-in guides are in searchGuides.ts */
export interface SearchSources {
  cases: SurgicalCase[]
  rooms: Category[]
  surgeons: SurgeonNote[]
  sets: InstrumentSet[]
  handover: HandoverDoc
  experience: ExperienceDoc
}

const LABELS: Record<SectionKey, string> = {
  dx: 'Dx', operation: 'Operation', anatomy: 'Anatomy', roomSetup: 'การจัดห้อง', equipment: 'อุปกรณ์',
  positioning: 'การจัดท่า', draping: 'การปูผ้า', steps: 'ขั้นตอน',
}

const dayLabel = (key: string) => keyDate(key).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })

function caseDoc(c: SurgicalCase, rooms: Map<string, Category>): SearchDoc {
  const room = rooms.get(c.categoryId)
  const fields: SearchField[] = SECTIONS.map(({ key }) => ({
    label: LABELS[key],
    text: plainText(key === 'equipment' ? [...c.equipment.store, ...c.equipment.room, ...c.equipment.basket].join(' · ') : c[key]),
    target: key,
  }))
  for (const { key } of SECTIONS) {
    const note = c.sectionNotes?.[key]?.text
    if (note) fields.push({ label: `สมุดจด ${LABELS[key]}`, text: plainText(note), target: key })
  }
  if (c.personaNotes) fields.push({ label: 'สมุดจด', text: plainText(c.personaNotes) })
  return searchDoc({
    kind: 'case',
    id: c.id,
    title: c.title,
    subtitle: [c.subtitle, room && `${room.icon} ${room.name}`].filter(Boolean).join(' · '),
    fields,
  })
}

/** One result for each operation: how often, and what was noted. Its id is the latest entry */
function experienceDocs(entries: ExperienceEntry[]): SearchDoc[] {
  const groups = new Map<string, ExperienceEntry[]>()
  for (const e of [...entries].sort(byDateDesc)) {
    const key = procedureKey(e.procedure)
    groups.set(key, [...(groups.get(key) ?? []), e])
  }
  return [...groups.values()].map((list) => searchDoc({
    kind: 'experience',
    id: list[0].id,
    title: list[0].procedure,
    subtitle: `${list.length} ครั้ง · ล่าสุด ${dayLabel(list[0].date)}`,
    fields: list.filter((e) => e.note).map((e) => ({ label: dayLabel(e.date), text: e.note, target: e.id })),
  }))
}

export function appDocs({ cases, rooms, surgeons, sets, handover, experience }: SearchSources): SearchDoc[] {
  const roomById = new Map(rooms.map((r) => [r.id, r]))
  return [
    ...[...HOME_TOOLS, ...MORE_TOOLS].map((t) => searchDoc({ kind: 'tool', id: t.id, title: t.name, words: `${t.label} ${t.words}`, fields: [] })),
    ...rooms.map((r) => searchDoc({ kind: 'room', id: r.id, title: r.name, fields: [] })),
    ...cases.map((c) => caseDoc(c, roomById)),
    ...surgeons.map((s) => searchDoc({
      kind: 'surgeon', id: s.id, title: s.name || 'ยังไม่ได้ใส่ชื่อหมอ', subtitle: s.specialty,
      fields: [{ label: 'ถุงมือ', text: s.gloves }, { label: 'ไหม / เข็ม', text: s.sutures }, { label: 'โน้ต', text: s.notes }],
    })),
    ...sets.filter((s) => !isBlankSet(s)).map((s) => searchDoc({
      kind: 'instruments', id: s.id, title: s.name || 'เซ็ตเครื่องมือ', subtitle: `${s.items.length} รายการ`,
      fields: [
        { label: 'โน้ต', text: s.note },
        ...s.items.map((i) => ({ label: 'เครื่องมือ', text: [i.alias ? `${i.name} (${i.alias})` : i.name, i.use].filter(Boolean).join(' · ') })),
      ],
    })),
    ...handover.notes.filter((n) => !isBlankNote(n)).map((n) => searchDoc({
      kind: 'handover', id: n.id, title: `ส่งเวร ${dayLabel(n.date)}`, subtitle: n.shift && shiftLabel(n.shift),
      fields: [
        { label: 'งานค้าง', text: n.todos.map((t) => t.text).join(' · ') },
        { label: 'เครื่อง / อุปกรณ์', text: n.equipment },
        { label: 'ของที่ต้องเติม', text: n.restock },
        { label: 'อื่น ๆ', text: n.other },
      ],
    })),
    ...experienceDocs(experience.entries),
  ]
}
