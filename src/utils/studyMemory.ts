/**
 * What the flashcards remember: when each card should come back. A missed card returns tomorrow;
 * each time a due card is known, it waits longer. Kept on the device and with the account
 * (user_docs 'study'); copies are merged card by card, the newest answer counts.
 */
import type { Flashcard } from './flashcardDeck'

export const STUDY_STORAGE_KEY = 'nurse-bookshelf-study'
export const STUDY_DOC_KEY = 'study'

export interface CardMemory {
  /** How many times in a row it was known when due (0 = missed last time) */
  box: number
  /** The day it comes back (see dayNumber) */
  due: number
  /** When it was last answered (ms) */
  at: number
}

export interface StudyMemory {
  cards: Record<string, CardMemory>
  /** When a backup replaced it all (ms; 0 = never): answers from before then no longer count */
  since: number
}

/** Days until a card returns, by box */
const GAPS = [1, 2, 5, 12, 30, 75]
/** The cards answered longest ago are forgotten first */
const MAX_CARDS = 3000

export const EMPTY_MEMORY: StudyMemory = { cards: {}, since: 0 }

/** Days counted at local midnight */
export const dayNumber = (d: Date): number => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000)

function tidy(entries: [string, CardMemory][], since: number): StudyMemory {
  const kept = entries.length > MAX_CARDS ? [...entries].sort(([, a], [, b]) => b.at - a.at).slice(0, MAX_CARDS) : [...entries]
  kept.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return { cards: Object.fromEntries(kept.map(([id, { box, due, at }]) => [id, { box, due, at }])), since }
}

const whole = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max

export function parseMemory(raw: unknown): StudyMemory {
  const { cards, since } = (raw && typeof raw === 'object' ? raw : {}) as { cards?: unknown; since?: unknown }
  if (!cards || typeof cards !== 'object' || Array.isArray(cards)) return EMPTY_MEMORY
  return tidy(Object.entries(cards as Record<string, unknown>).filter((e): e is [string, CardMemory] => {
    const c = e[1] as Partial<CardMemory> | null
    return Boolean(e[0]) && e[0].length <= 200 && Boolean(c) && typeof c === 'object'
      && whole(c!.box, GAPS.length - 1) && whole(c!.due, 1_000_000) && whole(c!.at, Number.MAX_SAFE_INTEGER)
  }), whole(since, Number.MAX_SAFE_INTEGER) ? since : 0)
}

export const isDue = (m: StudyMemory, id: string, today: number): boolean => (m.cards[id]?.due ?? Infinity) <= today

export const dueIds = (m: StudyMemory, today: number): string[] => Object.keys(m.cards).filter((id) => isDue(m, id, today))

/** One card after an answer. Knowing it again before it is due changes nothing */
function next(before: CardMemory | undefined, known: boolean, now: Date): CardMemory {
  const today = dayNumber(now)
  if (known && before && before.due > today) return before
  const box = known ? Math.min((before?.box ?? 0) + 1, GAPS.length - 1) : 0
  return { box, due: today + GAPS[box], at: now.getTime() }
}

export function answered(m: StudyMemory, id: string, known: boolean, now: Date): StudyMemory {
  const card = next(m.cards[id], known, now)
  return card === m.cards[id] ? m : tidy([...Object.entries(m.cards).filter(([k]) => k !== id), [id, card]], m.since)
}

/** Days until the card would return after this answer */
export const nextIn = (m: StudyMemory, id: string, known: boolean, now: Date): number =>
  next(m.cards[id], known, now).due - dayNumber(now)

export function mergeMemory(local: StudyMemory, remote: StudyMemory): StudyMemory {
  const since = Math.max(local.since, remote.since)
  const all = new Map(Object.entries(remote.cards))
  for (const [id, c] of Object.entries(local.cards)) {
    const other = all.get(id)
    if (!other || c.at > other.at) all.set(id, c)
  }
  return tidy([...all].filter(([, c]) => c.at >= since), since)
}

const from = (m: StudyMemory, at: number) => Object.entries(m.cards).map(([id, c]): [string, CardMemory] => [id, { ...c, at: Math.max(c.at, at) }])

/** A backup added to what is here: the newest answer counts, and nothing in the file is too old to */
export const addMemory = (mine: StudyMemory, file: StudyMemory): StudyMemory =>
  mergeMemory(mine, tidy(from(file, mine.since), mine.since))

/** A backup in place of what is here, on every device: its cards count as answered now */
export function replaceMemory(mine: StudyMemory, file: StudyMemory, now: number): StudyMemory {
  if (Object.keys(mine.cards).length === 0 && !mine.since) return file
  const since = Math.max(now, mine.since + 1)
  return tidy(from(file, since), since)
}

/** Cards to go over now: due ones, then ones never seen, then those coming up soonest */
export function pickCards(cards: Flashcard[], m: StudyMemory, today: number, limit = cards.length): Flashcard[] {
  const due = cards.filter((c) => isDue(m, c.id, today))
  const fresh = cards.filter((c) => !m.cards[c.id])
  const rest = cards.filter((c) => m.cards[c.id] && !isDue(m, c.id, today)).sort((a, b) => m.cards[a.id].due - m.cards[b.id].due)
  return [...due, ...fresh, ...rest].slice(0, limit)
}
