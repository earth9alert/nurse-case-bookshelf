import { SECTIONS, type SectionKey } from '../types/case'

/** Which sections of each case have been read on this device: { caseId: SectionKey[] } */
const READ_PROGRESS_KEY = 'nurse-bookshelf-read-progress'

const VALID_KEYS = new Set<string>(SECTIONS.map((s) => s.key))

function loadAll(): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(READ_PROGRESS_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

export function loadReadProgress(caseId: string): Set<SectionKey> {
  const keys = loadAll()[caseId]
  if (!Array.isArray(keys)) return new Set()
  return new Set(keys.filter((k): k is SectionKey => typeof k === 'string' && VALID_KEYS.has(k)))
}

export function saveReadProgress(caseId: string, keys: Set<SectionKey>): void {
  try {
    const all = loadAll()
    all[caseId] = [...keys]
    localStorage.setItem(READ_PROGRESS_KEY, JSON.stringify(all))
  } catch { /* ignore */ }
}

/** Number of read sections per case, for progress badges on lists and shelves */
export function loadReadCounts(): Map<string, number> {
  const counts = new Map<string, number>()
  for (const [caseId, keys] of Object.entries(loadAll())) {
    if (Array.isArray(keys)) {
      counts.set(caseId, keys.filter((k) => typeof k === 'string' && VALID_KEYS.has(k)).length)
    }
  }
  return counts
}

export const TOTAL_SECTIONS = SECTIONS.length
