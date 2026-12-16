// '.js' because api/calendar.ts also runs this on the server, where Node needs the extension
import { LEAVE_BY_ID, SHIFT_BY_CODE, swapLabel, teamLabel, type ExtrasMap, type ShiftMap } from './shifts.js'

/** Calendar file (.ics) of the schedule, to add the shifts to the phone's calendar app */

/** The roster is in Thai time (no daylight saving), whatever zone this runs in (the server is on UTC) */
const THAI_UTC_OFFSET = 7

const pad = (n: number) => String(n).padStart(2, '0')

/** UTC stamp, so the event lands at the right local time wherever the calendar is */
function utcStamp(d: Date): string {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`
}

/** Thai clock time on a day of the roster; 24 and over is the next day */
function atHour(key: string, hour: number): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, hour - THAI_UTC_OFFSET))
}

/** YYYYMMDD of a day, or of some days after it (all-day events end on the day after) */
function dateStamp(key: string, plusDays = 0): string {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + plusDays)).toISOString().slice(0, 10).replace(/-/g, '')
}

function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** Lines longer than 75 bytes are folded (RFC 5545), without splitting a Thai character */
function fold(line: string): string {
  const enc = new TextEncoder()
  const parts: string[] = []
  let current = ''
  let bytes = 0
  for (const ch of line) {
    const n = enc.encode(ch).length
    if (bytes + n > (parts.length ? 74 : 75)) {
      parts.push(current)
      current = ''
      bytes = 0
    }
    current += ch
    bytes += n
  }
  parts.push(current)
  return parts.join('\r\n ')
}

export interface IcsOptions {
  /** Day keys to include, in order */
  keys: string[]
  /** Minutes before a shift to remind; 0 = no reminder */
  remindMinutes: number
  includeOff: boolean
  /** Case titles, to list the day's cases in the event */
  caseTitle?: (id: string) => string | undefined
  /** For a calendar link: short titles that fit a widget, and how often to look for changes */
  feed?: boolean
}

export function buildIcs(shifts: ShiftMap, extras: ExtrasMap, opts: IcsOptions): { text: string; events: number } {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//nurse-case-bookshelf//shifts//TH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:ตารางเวร',
    ...(opts.feed ? ['REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'] : []),
  ]
  const stamp = utcStamp(new Date())
  let events = 0
  for (const key of opts.keys) {
    const ex = extras[key]
    const details = [
      ex?.team ? teamLabel(ex.team) + (ex.mates?.trim() ? `: ${ex.mates.trim()}` : '') : '',
      ex?.ot ? `OT case ${ex.ot} เคส` : '',
      ex?.swap ? `แลกเวร · ${swapLabel(ex.swap)}` : '',
      ex?.cases?.length && opts.caseTitle
        ? `เคส: ${ex.cases.map((id) => opts.caseTitle?.(id)).filter(Boolean).join(', ')}`
        : '',
    ].filter(Boolean).join('\n')

    for (const code of shifts[key] ?? []) {
      const info = SHIFT_BY_CODE[code]
      const uid = `${key}-${code}@nurse-case-bookshelf`
      if (code === 'off') {
        if (!opts.includeOff) continue
        lines.push(
          'BEGIN:VEVENT',
          `UID:${uid}`,
          `DTSTAMP:${stamp}`,
          `DTSTART;VALUE=DATE:${dateStamp(key)}`,
          `DTEND;VALUE=DATE:${dateStamp(key, 1)}`,
          fold(`SUMMARY:${escapeText(`${info.emoji} ${ex?.leave ? LEAVE_BY_ID[ex.leave].label : 'OFF'}`)}`),
          'TRANSP:TRANSPARENT',
          'END:VEVENT',
        )
        events += 1
        continue
      }
      // ดึก starts at midnight, so the calendar puts it on the next day: say whose night it is
      const title = opts.feed
        ? `${info.emoji} เวร${info.label}${code === 'night' ? ` (คืนวันที่ ${Number(key.slice(8))})` : ''}`
        : `${info.emoji} เวร${info.label} ${info.time}`
      lines.push(
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${utcStamp(atHour(key, info.start))}`,
        `DTEND:${utcStamp(atHour(key, info.end))}`,
        fold(`SUMMARY:${escapeText(title)}`),
      )
      if (details) lines.push(fold(`DESCRIPTION:${escapeText(details)}`))
      if (opts.remindMinutes > 0) {
        lines.push(
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          fold(`DESCRIPTION:${escapeText(`อีก ${opts.remindMinutes >= 60 ? `${opts.remindMinutes / 60} ชม.` : `${opts.remindMinutes} นาที`} ขึ้นเวร${info.label} สู้ ๆ นะครับ`)}`),
          `TRIGGER:-PT${opts.remindMinutes}M`,
          'END:VALARM',
        )
      }
      lines.push('END:VEVENT')
      events += 1
    }
  }
  lines.push('END:VCALENDAR')
  return { text: lines.join('\r\n') + '\r\n', events }
}

/** One all-day event with reminders some days before it (e.g. a licence expiry) */
export function buildDayEventIcs(ev: {
  uid: string
  /** YYYY-MM-DD */
  date: string
  summary: string
  description?: string
  /** Days before the event to remind */
  alarmDays: number[]
}): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//nurse-case-bookshelf//reminder//TH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${ev.uid}`,
    `DTSTAMP:${utcStamp(new Date())}`,
    `DTSTART;VALUE=DATE:${dateStamp(ev.date)}`,
    `DTEND;VALUE=DATE:${dateStamp(ev.date, 1)}`,
    fold(`SUMMARY:${escapeText(ev.summary)}`),
  ]
  if (ev.description) lines.push(fold(`DESCRIPTION:${escapeText(ev.description)}`))
  for (const days of [...new Set(ev.alarmDays)].filter((n) => n > 0).sort((a, b) => b - a)) {
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      fold(`DESCRIPTION:${escapeText(`${ev.summary} (อีก ${days} วัน)`)}`),
      `TRIGGER:-P${days}D`,
      'END:VALARM',
    )
  }
  lines.push('END:VEVENT', 'END:VCALENDAR')
  return lines.join('\r\n') + '\r\n'
}

/** Save the file; on phones that can share files, offer the share sheet (opens straight in Calendar) */
export async function saveIcs(text: string, filename: string): Promise<void> {
  const file = new File([text], filename, { type: 'text/calendar' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.canShare?.({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
    try {
      await navigator.share({ files: [file], title: 'ตารางเวร' })
      return
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
