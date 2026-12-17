/**
 * The roster as a calendar subscription (Vercel function): GET /api/calendar?k=<secret link>
 * The phone's calendar fetches it by itself (iPhone Calendar; on Android ICSx⁵ or Google Calendar),
 * so its widget has the shifts. With &format=widget it answers JSON for the roster widget
 * (src/widget/shift-widget.js in the Scriptable app).
 * Uses only the public key; supabase/calendar-link.sql decides what a link may read (date and
 * shift codes, nothing else).
 */
import { buildDayEventIcs, buildIcs } from '../src/utils/ics.js'
import { parseShiftMap } from '../src/utils/shifts.js'
import { CALENDAR_LINK_HEADER, CALENDAR_TOKEN_RE } from '../src/utils/calendarLink.js'
import { buildWidgetFeed, cancelledWidgetFeed, WIDGET_FORMAT, type WidgetFeed } from '../src/utils/widgetFeed.js'

const text = (status: number, body: string) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })

const calendar = (body: string, state: 'active' | 'cancelled') =>
  new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="shifts.ics"',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex',
      [CALENDAR_LINK_HEADER]: state,
    },
  })

const widgetJson = (feed: WidgetFeed) =>
  new Response(JSON.stringify(feed), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex',
      [CALENDAR_LINK_HEADER]: feed.state,
    },
  })

/** YYYY-MM-DD in Thailand */
const thaiToday = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url, 'http://localhost').searchParams
  const token = params.get('k') ?? ''
  const forWidget = params.get('format') === WIDGET_FORMAT
  if (!CALENDAR_TOKEN_RE.test(token)) return text(404, 'Not found')

  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) return text(501, 'Supabase is not set up')

  let rows: unknown
  try {
    const res = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/rpc/shift_calendar`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ link: token }),
      signal: AbortSignal.timeout(8000),
    })
    // PostgREST answers 404 when the function is not there
    if (res.status === 404) return text(501, 'Run supabase/calendar-link.sql first')
    // An error, not an empty calendar: the phone then keeps the shifts it already has
    if (!res.ok) return text(502, 'The roster is not reachable right now')
    const body = await res.text()
    rows = body ? JSON.parse(body) : null
  } catch {
    return text(502, 'The roster is not reachable right now')
  }

  // Cancelled: replace the old shifts on the phone with a note, so nobody goes by a stale roster
  if (rows === null) {
    if (forWidget) return widgetJson(cancelledWidgetFeed())
    return calendar(buildDayEventIcs({
      uid: 'link-cancelled@nurse-case-bookshelf',
      date: thaiToday(),
      summary: 'ลิงก์ตารางเวรนี้ถูกยกเลิกแล้ว',
      description: 'เปิดแอปเพื่อสร้างลิงก์ใหม่ แล้วลบปฏิทินนี้ออกจากเครื่อง',
      alarmDays: [],
    }), 'cancelled')
  }
  if (!Array.isArray(rows)) return text(502, 'The roster is not reachable right now')

  const shifts = parseShiftMap(Object.fromEntries(
    rows.map((r: { day?: unknown; codes?: unknown } | null) => [String(r?.day), r?.codes]),
  ))
  if (forWidget) return widgetJson(buildWidgetFeed(shifts, thaiToday()))
  const { text: body } = buildIcs(shifts, {}, {
    keys: Object.keys(shifts).sort(), remindMinutes: 0, includeOff: true, feed: true,
  })
  return calendar(body, 'active')
}
