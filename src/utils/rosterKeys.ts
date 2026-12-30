import { addDays } from './shifts'

/** The same day of another month, or its last day when that month is shorter */
function inMonth(date: Date, delta: number): Date {
  const last = new Date(date.getFullYear(), date.getMonth() + delta + 1, 0)
  return new Date(last.getFullYear(), last.getMonth(), Math.min(date.getDate(), last.getDate()))
}

/** Where a key takes you from a day in the calendar; null for keys that do not move */
export function dayAfterKey(date: Date, key: string): Date | null {
  switch (key) {
    case 'ArrowLeft': return addDays(date, -1)
    case 'ArrowRight': return addDays(date, 1)
    case 'ArrowUp': return addDays(date, -7)
    case 'ArrowDown': return addDays(date, 7)
    case 'Home': return addDays(date, -date.getDay())
    case 'End': return addDays(date, 6 - date.getDay())
    case 'PageUp': return inMonth(date, -1)
    case 'PageDown': return inMonth(date, 1)
    default: return null
  }
}
