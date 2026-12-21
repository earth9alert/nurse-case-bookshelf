import { newId } from './id'
import { isDayKey } from './license'
import { SHIFTS, type ShiftCode } from './shifts'

/**
 * Handover notes: what the next shift needs to know about the room, not about patients.
 * Work left to do (ticked off), broken equipment, things to restock, and anything else.
 * No patient name or HN is kept: the page warns when a long number is typed.
 */

export const HANDOVER_STORAGE_KEY = 'nurse-bookshelf-handover'
export const HANDOVER_DOC_KEY = 'handover'

/** Older notes than this many are dropped */
export const MAX_NOTES = 60

export type HandoverShift = Exclude<ShiftCode, 'off'> | ''

export interface HandoverTodo {
  id: string
  text: string
  done: boolean
}

export interface HandoverNote {
  id: string
  /** YYYY-MM-DD */
  date: string
  shift: HandoverShift
  todos: HandoverTodo[]
  /** Broken or missing equipment */
  equipment: string
  /** Things to restock or order */
  restock: string
  other: string
  updatedAt: string
}

export interface HandoverDoc {
  notes: HandoverNote[]
}

const SHIFT_CODES = new Set<string>(['morning', 'afternoon', 'night'])
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

export function parseHandover(raw: unknown): HandoverDoc {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { notes?: unknown }).notes)
    ? (raw as { notes: unknown[] }).notes
    : []
  const seen = new Set<string>()
  const notes: HandoverNote[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    if (typeof r.id !== 'string' || !r.id || seen.has(r.id) || !isDayKey(r.date)) continue
    seen.add(r.id)
    const todos = Array.isArray(r.todos)
      ? r.todos.flatMap((t): HandoverTodo[] => {
        if (!t || typeof t !== 'object') return []
        const o = t as Record<string, unknown>
        return typeof o.id === 'string' && o.id ? [{ id: o.id, text: str(o.text, 300), done: o.done === true }] : []
      }).slice(0, 50)
      : []
    notes.push({
      id: r.id,
      date: r.date,
      shift: typeof r.shift === 'string' && SHIFT_CODES.has(r.shift) ? (r.shift as HandoverShift) : '',
      todos,
      equipment: str(r.equipment, 2000),
      restock: str(r.restock, 2000),
      other: str(r.other, 3000),
      updatedAt: str(r.updatedAt, 40),
    })
  }
  return { notes: sortNotes(notes).slice(0, MAX_NOTES) }
}

/** Newest day first; on the same day the later shift first */
export function sortNotes(notes: HandoverNote[]): HandoverNote[] {
  const order: Record<HandoverShift, number> = { night: 3, afternoon: 2, morning: 1, '': 0 }
  return [...notes].sort((a, b) => b.date.localeCompare(a.date) || order[b.shift] - order[a.shift] || b.updatedAt.localeCompare(a.updatedAt))
}

export const newTodo = (text: string): HandoverTodo => ({ id: newId('todo'), text: text.slice(0, 300), done: false })

/** A new note for the day, carrying over what the last note left undone */
export function newNote(date: string, shift: HandoverShift, previous?: HandoverNote): HandoverNote {
  return {
    id: newId('handover'),
    date,
    shift,
    todos: (previous?.todos ?? []).filter((t) => !t.done && t.text.trim()).map((t) => newTodo(t.text)),
    equipment: '',
    restock: '',
    other: '',
    updatedAt: new Date().toISOString(),
  }
}

export const isBlankNote = (n: HandoverNote) =>
  !n.todos.some((t) => t.text.trim()) && !n.equipment.trim() && !n.restock.trim() && !n.other.trim()

export const shiftLabel = (s: HandoverShift) => SHIFTS.find((x) => x.code === s)?.label ?? ''

/** A run of 6 or more digits looks like an HN or a phone number */
export const looksLikeId = (text: string) => /\d{6,}/.test(text.replace(/[\s-]/g, ''))

export function noteHasId(n: HandoverNote): boolean {
  return [n.equipment, n.restock, n.other, ...n.todos.map((t) => t.text)].some(looksLikeId)
}

/** The note as plain text, to paste into the ward's chat */
export function noteText(n: HandoverNote, dateLabel: string): string {
  const lines: string[] = [`ส่งเวร ${dateLabel}${n.shift ? ` เวร${shiftLabel(n.shift)}` : ''}`]
  const open = n.todos.filter((t) => t.text.trim() && !t.done)
  const done = n.todos.filter((t) => t.text.trim() && t.done)
  if (open.length) lines.push('', 'งานค้าง', ...open.map((t) => `☐ ${t.text.trim()}`))
  if (done.length) lines.push('', 'ทำแล้ว', ...done.map((t) => `☑ ${t.text.trim()}`))
  if (n.equipment.trim()) lines.push('', 'เครื่องมือ / เครื่องที่มีปัญหา', n.equipment.trim())
  if (n.restock.trim()) lines.push('', 'ของที่ต้องเติม / สั่ง', n.restock.trim())
  if (n.other.trim()) lines.push('', 'อื่น ๆ', n.other.trim())
  return lines.join('\n')
}
