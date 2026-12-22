import type { Suture } from '../data/sutures'
import type { Flashcard } from './flashcardDeck'

export function sutureCards(list: Suture[]): Flashcard[] {
  return list.map((s) => ({
    id: `suture-${s.id}`,
    caseId: '',
    caseTitle: 'คู่มือไหมและเข็ม',
    color: s.absorbable ? '#7b5cc4' : '#3b6f9e',
    label: s.absorbable ? 'ไหมละลาย' : 'ไหมไม่ละลาย',
    question: `${s.brands} (${s.name}) เป็นไหมแบบไหน ใช้ทำอะไร?`,
    answer: [
      `${s.absorbable ? 'ละลาย' : 'ไม่ละลาย'} · ${s.structure} · ${s.origin}`,
      s.strength,
      `ใช้: ${s.uses.join(', ')}`,
    ],
    kind: 'suture',
  }))
}
