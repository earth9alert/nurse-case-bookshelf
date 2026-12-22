import { useEffect, useMemo, useState } from 'react'
import type { SurgicalCase } from '../types/case'
import { cardsForCase, type Flashcard } from '../utils/flashcardDeck'
import { instrumentCards, type InstrumentSet } from '../utils/instruments'
import { dueIds, type StudyMemory } from '../utils/studyMemory'

const isGuide = (id: string) => id.startsWith('anatomy-') || id.startsWith('suture-')

/**
 * The cards due today, from every deck. A card whose text was changed or deleted since is not
 * among them, so it can never leave the count stuck.
 */
export function useDueCards(memory: StudyMemory, today: number, cases: SurgicalCase[], sets: InstrumentSet[]): Flashcard[] {
  const due = useMemo(() => new Set(dueIds(memory, today)), [memory, today])
  const needGuides = useMemo(() => [...due].some(isGuide), [due])
  const [guides, setGuides] = useState<Flashcard[]>([])

  useEffect(() => {
    if (!needGuides) return
    let alive = true
    import('../utils/guideCards')
      .then((m) => { if (alive) setGuides(m.guideCards) })
      .catch(() => { /* offline before the first visit: these are counted next time */ })
    return () => { alive = false }
  }, [needGuides])

  return useMemo(() => {
    if (due.size === 0) return []
    const owners = new Set([...due].filter((id) => !isGuide(id)).map((id) => id.slice(0, id.indexOf(':'))))
    return [
      ...cases.filter((c) => owners.has(c.id)).flatMap(cardsForCase),
      ...instrumentCards(sets.filter((s) => owners.has(s.id))),
      ...guides,
    ].filter((card) => due.has(card.id))
  }, [due, cases, sets, guides])
}
