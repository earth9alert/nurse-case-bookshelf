/**
 * Secret link to the roster for the phone's calendar app (and its widget), which cannot sign in.
 * Kept as the member's own cloud document; supabase/calendar-link.sql checks it and api/calendar.ts
 * answers with dates and shift names only.
 */

export const CALENDAR_LINK_DOC_KEY = 'calendar-link'
export const CALENDAR_LINK_STORAGE_KEY = 'nurse-bookshelf-calendar-link'

/** 256 random bits as base64url; the length is also checked in calendar-link.sql */
export const CALENDAR_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/

/** Response header of api/calendar.ts: whether the link is in use or was cancelled */
export const CALENDAR_LINK_HEADER = 'X-Shift-Link'

export interface CalendarLink {
  /** null = no link, or cancelled */
  token: string | null
}

export function parseCalendarLink(raw: unknown): CalendarLink {
  const token = raw && typeof raw === 'object' ? (raw as { token?: unknown }).token : null
  return { token: typeof token === 'string' && CALENDAR_TOKEN_RE.test(token) ? token : null }
}

export function newCalendarToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export const calendarPath = (token: string) => `/api/calendar?k=${token}`

/** off: no such link · setup: calendar-link.sql has not been run · unreachable: try again later */
export type CalendarLinkCheck = 'ok' | 'off' | 'setup' | 'unreachable'

/** Ask for the calendar the way the phone will */
export async function checkCalendarLink(token: string): Promise<CalendarLinkCheck> {
  try {
    const res = await fetch(calendarPath(token), { cache: 'no-store' })
    if (res.status === 501) return 'setup'
    if (!res.ok) return 'unreachable'
    const state = res.headers.get(CALENDAR_LINK_HEADER)
    return state === 'active' ? 'ok' : state === 'cancelled' ? 'off' : 'unreachable'
  } catch {
    return 'unreachable'
  }
}
