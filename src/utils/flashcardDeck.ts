import type { SurgicalCase } from '../types/case'
import { highlightClozes, sectionLines } from './caseText'

export interface Flashcard {
  id: string
  caseId: string
  caseTitle: string
  color: string
  /** Small chip on the card, e.g. "การจัดท่า" */
  label: string
  question: string
  answer: string[]
  /** Answer is a sequence (shown as a numbered list) */
  ordered?: boolean
  /** Photo shown with the question (instrument quiz) */
  image?: string
  kind: 'section' | 'equipment' | 'step' | 'cloze' | 'instrument' | 'anatomy' | 'suture'
}

type TextKey = 'dx' | 'operation' | 'anatomy' | 'roomSetup' | 'positioning' | 'draping'

const SECTION_QUESTIONS: { key: TextKey; label: string; question: string }[] = [
  { key: 'dx', label: 'Dx', question: 'การวินิจฉัยและข้อบ่งชี้ของเคสนี้คืออะไร?' },
  { key: 'operation', label: 'Operation', question: 'หัตถการนี้ทำอย่างไร (approach, ports, เวลา)?' },
  { key: 'anatomy', label: 'Anatomy', question: 'Anatomy ที่ต้องรู้ และจุดที่ต้องระวังมีอะไรบ้าง?' },
  { key: 'roomSetup', label: 'การจัดห้อง', question: 'ต้องจัดห้องผ่าตัดอย่างไร?' },
  { key: 'positioning', label: 'การจัดท่า', question: 'จัดท่าผู้ป่วยอย่างไร?' },
  { key: 'draping', label: 'การปูผ้า', question: 'ปูผ้าอย่างไร?' },
]

const EQUIPMENT_QUESTIONS: { key: 'store' | 'room' | 'basket'; label: string; question: string }[] = [
  { key: 'store', label: 'อุปกรณ์', question: 'ของใน Store ที่ต้องเบิกมีอะไรบ้าง?' },
  { key: 'room', label: 'อุปกรณ์', question: 'ของในห้องเวชที่ต้องเตรียมมีอะไรบ้าง?' },
  { key: 'basket', label: 'อุปกรณ์', question: 'ของในรถมีอะไรบ้าง?' },
]

const MAX_ANSWER_LINES = 12

const stripNumber = (line: string) => line.replace(/^\s*(\d+[.)]|[①-⑳])\s*/, '').trim()

function shuffle<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Every card that can be made from one case's content */
export function cardsForCase(c: SurgicalCase): Flashcard[] {
  const base = { caseId: c.id, caseTitle: c.title, color: c.color }
  const cards: Flashcard[] = []

  for (const { key, label, question } of SECTION_QUESTIONS) {
    const lines = sectionLines(c[key])
    if (lines.length === 0) continue
    // Lines written as "1. … 2. …" become a real numbered list
    const numbered = lines.filter((l) => /^\s*\d+[.)]/.test(l)).length >= Math.max(2, lines.length / 2)
    const answer = (numbered ? lines.map(stripNumber) : lines).slice(0, MAX_ANSWER_LINES)
    cards.push({ ...base, id: `${c.id}:${key}`, label, question, answer, ordered: numbered, kind: 'section' })
  }

  for (const { key, label, question } of EQUIPMENT_QUESTIONS) {
    const items = c.equipment[key].map((s) => s.trim()).filter(Boolean)
    if (items.length === 0) continue
    cards.push({ ...base, id: `${c.id}:eq-${key}`, label, question, answer: items.slice(0, 16), kind: 'equipment' })
  }

  const steps = sectionLines(c.steps).map(stripNumber).filter(Boolean)
  if (steps.length > 0) {
    cards.push({
      ...base,
      id: `${c.id}:steps`,
      label: 'Step',
      question: 'เรียงลำดับขั้นตอนการผ่าตัดได้ไหม?',
      answer: steps.slice(0, MAX_ANSWER_LINES),
      ordered: true,
      kind: 'section',
    })
  }
  if (steps.length >= 3) {
    // "What comes next?" for a couple of random points in the procedure
    const picks = shuffle(steps.slice(0, -1).map((_, i) => i)).slice(0, 2)
    for (const i of picks) {
      cards.push({
        ...base,
        id: `${c.id}:next-${i}`,
        label: 'Step',
        question: `หลังจาก “${steps[i]}” ขั้นตอนถัดไปคืออะไร?`,
        answer: [steps[i + 1]],
        kind: 'step',
      })
    }
  }

  // The reader's own highlights become fill-in-the-blank cards
  const textKeys: (TextKey | 'steps')[] = [...SECTION_QUESTIONS.map((q) => q.key), 'steps']
  for (const key of textKeys) {
    highlightClozes(c[key]).forEach((cloze, i) => {
      cards.push({
        ...base,
        id: `${c.id}:hl-${key}-${i}`,
        label: 'จุดที่ไฮไลต์',
        question: cloze.prompt,
        answer: [cloze.answer],
        kind: 'cloze',
      })
    })
  }

  return cards
}

/** A shuffled study deck; several cases are mixed and capped so a session stays short */
export function buildDeck(cases: SurgicalCase[], limit = cases.length > 1 ? 20 : 30): Flashcard[] {
  return shuffle(cases.flatMap(cardsForCase)).slice(0, limit)
}
