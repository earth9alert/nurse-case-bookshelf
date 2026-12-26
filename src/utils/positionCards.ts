import { TOOL_TONE } from '../data/tools'
import type { Position } from '../data/positions'
import type { Flashcard } from './flashcardDeck'

/** One card for the points of each position, and one for its steps */
export function positionCards(list: Position[]): Flashcard[] {
  return list.flatMap((p) => {
    const base = { caseId: '', caseTitle: 'จัดท่าผู้ป่วย', color: TOOL_TONE.positions, kind: 'position' as const }
    return [
      {
        ...base, id: `position-${p.id}`, label: p.en,
        question: `ท่า${p.name} ต้องรองและเฝ้าดูตรงไหนบ้าง?`,
        answer: p.points.map((x) => `${x.name}: ${x.how}`),
      },
      {
        ...base, id: `position-${p.id}-steps`, label: p.en, ordered: true,
        question: `จัดท่า${p.name} ทำอะไรบ้าง ตามลำดับ?`,
        answer: p.steps,
      },
    ]
  })
}

/** Finding a position's points on the model: which were found, and how often a finger missed */
export interface QuizState { found: number[]; missed: number; shown: boolean }
export const NEW_QUIZ: QuizState = { found: [], missed: 0, shown: false }
