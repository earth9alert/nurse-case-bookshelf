import type { Flashcard } from './flashcardDeck'
import { newId } from './id'

/** Instrument sets (trays): what each set holds, with photos, and which cases use it */

export const INSTRUMENTS_STORAGE_KEY = 'nurse-bookshelf-instruments'
export const INSTRUMENTS_DOC_KEY = 'instruments'

export interface Instrument {
  id: string
  name: string
  /** Other name the team uses, e.g. a Thai nickname */
  alias: string
  /** What it is used for */
  use: string
  /** How many are in the set; 0 = not set */
  qty: number
  /** Photo URL (Supabase Storage) or a data: URL kept until it can be uploaded */
  image: string
}

export interface InstrumentSet {
  id: string
  name: string
  note: string
  items: Instrument[]
  /** Cases this set is used for */
  caseIds: string[]
  updatedAt: string
}

const MAX_SETS = 200
const MAX_ITEMS = 300
const MAX_QTY = 999

/** Only plain https images or inline image data are kept */
const IMAGE_RE = /^(https:\/\/[^\s"'<>]+|data:image\/(jpeg|png|webp|gif);base64,[a-z0-9+/=]+)$/i

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

function parseInstrument(raw: unknown, seen: Set<string>): Instrument | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const id = typeof r.id === 'string' && r.id && !seen.has(r.id) ? r.id : newId('i')
  seen.add(id)
  const qty = typeof r.qty === 'number' && Number.isFinite(r.qty) ? Math.min(MAX_QTY, Math.max(0, Math.floor(r.qty))) : 0
  const image = typeof r.image === 'string' && IMAGE_RE.test(r.image) ? r.image : ''
  return { id, name: str(r.name, 100), alias: str(r.alias, 100), use: str(r.use, 300), qty, image }
}

export function parseInstrumentSets(raw: unknown): InstrumentSet[] {
  const list = Array.isArray(raw) ? raw : []
  const out: InstrumentSet[] = []
  const seenSets = new Set<string>()
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    if (typeof r.id !== 'string' || !r.id || seenSets.has(r.id)) continue
    seenSets.add(r.id)
    const seenItems = new Set<string>()
    const items = (Array.isArray(r.items) ? r.items : [])
      .map((i) => parseInstrument(i, seenItems))
      .filter((i): i is Instrument => i !== null)
      .slice(0, MAX_ITEMS)
    const caseIds = [...new Set((Array.isArray(r.caseIds) ? r.caseIds : []).filter((c): c is string => typeof c === 'string' && c.length > 0 && c.length <= 100))].slice(0, 200)
    out.push({
      id: r.id,
      name: str(r.name, 100),
      note: str(r.note, 1000),
      items,
      caseIds,
      updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : '',
    })
    if (out.length >= MAX_SETS) break
  }
  return out
}

export function newInstrument(name = ''): Instrument {
  return { id: newId('i'), name, alias: '', use: '', qty: 0, image: '' }
}

export function newSet(name = ''): InstrumentSet {
  return { id: newId('set'), name, note: '', items: [], caseIds: [], updatedAt: new Date().toISOString() }
}

export const isBlankSet = (s: InstrumentSet) => !s.name.trim() && !s.note.trim() && s.items.length === 0 && s.caseIds.length === 0
export const isBlankItem = (i: Instrument) => !i.name.trim() && !i.alias.trim() && !i.use.trim() && !i.image

/**
 * One line per instrument; "Kelly x6" or "Kelly ×6" sets the quantity.
 * Blank lines are skipped.
 */
export function parseItemLines(text: string): Instrument[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, MAX_ITEMS)
    .map((line) => {
      const m = line.match(/^(.*?)\s*[x×]\s*(\d{1,3})$/i)
      const item = newInstrument((m ? m[1] : line).slice(0, 100))
      if (m) item.qty = Math.min(MAX_QTY, Number(m[2]))
      return item
    })
    .filter((i) => i.name.trim())
}

/** A common laparotomy tray to start from; the hospital's own tray will differ */
const STARTER: [name: string, alias: string, use: string][] = [
  ['Scalpel handle No.3', 'ด้ามมีดเบอร์ 3', 'ใส่ใบมีดเล็ก เบอร์ 10, 11, 15'],
  ['Scalpel handle No.4', 'ด้ามมีดเบอร์ 4', 'ใส่ใบมีดใหญ่ เบอร์ 20–25'],
  ['Mayo scissors (curved)', 'กรรไกร Mayo โค้ง', 'ตัดเนื้อเยื่อหนา เช่น fascia'],
  ['Mayo scissors (straight)', 'กรรไกรตัดไหม', 'ตัดไหม'],
  ['Metzenbaum scissors', 'กรรไกร Metz', 'เลาะและตัดเนื้อเยื่อบาง'],
  ['Tissue forceps (toothed)', 'ฟอร์เซปมีเขี้ยว', 'จับผิวหนังและ fascia'],
  ['Dressing forceps (non-toothed)', 'ฟอร์เซปไม่มีเขี้ยว', 'จับเนื้อเยื่อบอบบาง'],
  ['Adson forceps', '', 'จับขอบผิวหนังตอนเย็บปิด'],
  ['DeBakey forceps', '', 'จับเนื้อเยื่อและหลอดเลือดโดยไม่ทำให้ช้ำ'],
  ['Mosquito forceps', '', 'หนีบหลอดเลือดเล็ก'],
  ['Kelly forceps', '', 'หนีบหลอดเลือดและเนื้อเยื่อขนาดกลาง'],
  ['Kocher forceps', '', 'จับเนื้อเยื่อหนา เช่น fascia (ปลายมีเขี้ยว)'],
  ['Allis forceps', '', 'จับเนื้อเยื่อ ปลายมีเขี้ยวเล็ก ๆ'],
  ['Babcock forceps', '', 'จับลำไส้หรือท่อโดยไม่บาด'],
  ['Needle holder', 'ที่จับเข็ม', 'จับเข็มเย็บ'],
  ['Towel clip (Backhaus)', '', 'ยึดผ้าคลุม'],
  ['Army-Navy retractor', '', 'ถ่างแผลตื้น'],
  ['Richardson retractor', '', 'ถ่างแผลหน้าท้อง'],
  ['Deaver retractor', '', 'ถ่างแผลลึกในช่องท้อง'],
  ['Balfour retractor', '', 'ถ่างแผลหน้าท้องค้างไว้ได้เอง (self-retaining)'],
  ['Yankauer suction', '', 'ดูดเลือดและของเหลวในแผล'],
  ['Poole suction', '', 'ดูดของเหลวในช่องท้อง'],
]

export function starterSet(): InstrumentSet {
  return {
    ...newSet('เซ็ตเปิดหน้าท้องพื้นฐาน (ตัวอย่าง)'),
    note: 'รายการตัวอย่าง — แก้ชื่อ จำนวน และถ่ายรูปให้ตรงกับเซ็ตของโรงพยาบาล',
    items: STARTER.map(([name, alias, use]) => ({ ...newInstrument(name), alias, use })),
  }
}

const SET_COLOR = '#2b8fb3'

function shuffle<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Quiz cards: "what is this?" from each photo, and "what is it for?" from each use */
export function instrumentCards(sets: InstrumentSet[], limit = 30): Flashcard[] {
  const cards: Flashcard[] = []
  for (const s of sets) {
    const base = { caseId: s.id, caseTitle: s.name.trim() || 'เซ็ตเครื่องมือ', color: SET_COLOR }
    for (const i of s.items) {
      const name = i.name.trim()
      if (!name) continue
      const fullName = i.alias.trim() ? `${name} (${i.alias.trim()})` : name
      if (i.image) {
        cards.push({
          ...base,
          id: `${s.id}:${i.id}:photo`,
          label: 'ทายชื่อ',
          question: 'เครื่องมือชิ้นนี้ชื่ออะไร?',
          image: i.image,
          answer: i.use.trim() ? [fullName, `ใช้: ${i.use.trim()}`] : [fullName],
          kind: 'instrument',
        })
      }
      if (i.use.trim()) {
        cards.push({
          ...base,
          id: `${s.id}:${i.id}:use`,
          label: 'ใช้ทำอะไร',
          question: `${fullName} ใช้ทำอะไร?`,
          answer: [i.use.trim()],
          kind: 'instrument',
        })
      }
    }
  }
  return shuffle(cards).slice(0, limit)
}

/** Items for the count sheet from one or more sets; the same name across sets is added up */
export function countItemsFrom(sets: InstrumentSet[]): { name: string; qty: number }[] {
  const byName = new Map<string, { name: string; qty: number }>()
  for (const s of sets) {
    for (const i of s.items) {
      const name = i.name.trim()
      if (!name) continue
      const key = name.toLowerCase()
      const prev = byName.get(key)
      if (prev) prev.qty += i.qty
      else byName.set(key, { name: name.slice(0, 60), qty: i.qty })
    }
  }
  return [...byName.values()]
}

export function matchesSet(s: InstrumentSet, query: string): boolean {
  const q = query.toLowerCase().trim()
  if (!q) return true
  return (
    s.name.toLowerCase().includes(q) ||
    s.note.toLowerCase().includes(q) ||
    s.items.some((i) => i.name.toLowerCase().includes(q) || i.alias.toLowerCase().includes(q) || i.use.toLowerCase().includes(q))
  )
}
