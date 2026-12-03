/** Days the app was used to study (read a case or finish flashcards), stored on this device */
const STUDY_DAYS_KEY = 'nurse-bookshelf-study-days'
const KEEP_DAYS = 90

function dayKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function loadDays(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STUDY_DAYS_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((d): d is string => typeof d === 'string') : []
  } catch {
    return []
  }
}

export function recordStudyDay(): void {
  try {
    const today = dayKey(new Date())
    const days = loadDays()
    if (days.includes(today)) return
    localStorage.setItem(STUDY_DAYS_KEY, JSON.stringify([...days, today].slice(-KEEP_DAYS)))
  } catch { /* ignore */ }
}

export interface StudyStreak {
  /** Consecutive days up to today (or up to yesterday if today isn't done yet) */
  days: number
  studiedToday: boolean
}

export function loadStudyStreak(): StudyStreak {
  const set = new Set(loadDays())
  const cursor = new Date()
  const studiedToday = set.has(dayKey(cursor))
  if (!studiedToday) cursor.setDate(cursor.getDate() - 1)
  let days = 0
  while (set.has(dayKey(cursor))) {
    days += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return { days, studiedToday }
}
