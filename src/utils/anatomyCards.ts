import { BODY_PARTS, BODY_SYSTEMS, SYSTEM_BY_ID, type SystemId } from '../data/anatomy'
import { LOOP_SCENARIOS } from '../data/colon'
import type { Flashcard } from './flashcardDeck'

export function cardsForSystem(system: SystemId): Flashcard[] {
  const sys = SYSTEM_BY_ID.get(system)!
  const base = { caseId: 'anatomy', caseTitle: `กายวิภาค · ${sys.label}`, color: sys.color, kind: 'anatomy' as const }
  const parts: Flashcard[] = BODY_PARTS.filter((p) => p.system === system).map((p) => ({
    ...base,
    id: `anatomy-${p.id}`,
    label: sys.label,
    question: p.en,
    answer: [
      p.th,
      ...(p.cm ? [`ระยะจากปากทวาร ประมาณ ${p.cm[0]}–${p.cm[1]} ซม.`] : []),
      p.info,
      ...(p.facts ?? []).map((f) => `${f.label}: ${f.text}`),
      ...(p.note ? [p.note] : []),
    ],
  }))
  if (system !== 'colon') return parts
  const loops: Flashcard[] = LOOP_SCENARIOS.map((s) => ({
    ...base,
    id: `anatomy-loop-${s.id}`,
    label: 'ช่วยเมื่อกล้องขด',
    question: `${s.title} — พยาบาลช่วยอย่างไร?`,
    answer: [...s.nurse, `ท่า: ${s.position}`],
  }))
  return [...parts, ...loops]
}

export const anatomyCards = (): Flashcard[] => BODY_SYSTEMS.flatMap((s) => cardsForSystem(s.id))
