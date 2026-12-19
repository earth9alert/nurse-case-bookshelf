/**
 * Sends the shift reminders that are due: POST /api/push-tick, called every 5 minutes by
 * Supabase (supabase/push-reminders.sql) with its secret. What is due, and marking it sent,
 * is push_due() in the database; this only words the messages and sends them.
 */
import { SHIFT_BY_CODE, shiftName, sortCodes, type ShiftCode } from '../src/utils/shifts.js'
import type { PushMessage } from '../src/utils/pushKey.js'
import { json, sendPush, supabaseEnv, type PushTarget } from './_push.js'

interface DueRow extends PushTarget {
  kind: 'lead' | 'evening'
  day: string
  codes: ShiftCode[]
  lead_minutes: number
  cases: string[] | null
}

const leadText = (m: number) => (m % 60 === 0 ? `${m / 60} ชม.` : m > 60 ? `${Math.floor(m / 60)} ชม. ${m % 60} นาที` : `${m} นาที`)

/** Codes of the day that are work, in order */
const workCodes = (codes: ShiftCode[]) => sortCodes(codes).filter((c) => c !== 'off' && SHIFT_BY_CODE[c])

const caseLine = (row: DueRow) => (row.cases?.length ? `เคส: ${row.cases.filter(Boolean).slice(0, 4).join(', ')}` : '')

/** The next shift to start, for a "lead" reminder: the first one of the day's that has not begun */
function leadMessage(row: DueRow, now: number): PushMessage | null {
  const [y, m, d] = row.day.split('-').map(Number)
  // Midnight in Thailand (UTC+7) of the shift's date
  const midnight = Date.UTC(y, m - 1, d) - 7 * 3_600_000
  const code = workCodes(row.codes).find((c) => midnight + SHIFT_BY_CODE[c].start * 3_600_000 > now - 60_000)
  if (!code) return null
  const info = SHIFT_BY_CODE[code]
  return {
    title: `อีก ${leadText(row.lead_minutes)} ขึ้น${shiftName(code)} ${info.emoji}`,
    body: [info.time, caseLine(row), 'สู้ ๆ นะครับ'].filter(Boolean).join(' · '),
    tag: `shift-${row.day}-${code}`,
    url: '/',
  }
}

function eveningMessage(row: DueRow): PushMessage | null {
  const codes = workCodes(row.codes)
  if (!codes.length) return null
  const first = SHIFT_BY_CODE[codes[0]]
  return {
    title: `พรุ่งนี้${codes.map(shiftName).join(' + ')} ${first.emoji}`,
    body: [first.time, caseLine(row) || 'เตรียมของไว้ก่อนนอนนะครับ'].filter(Boolean).join(' · '),
    tag: `evening-${row.day}`,
    url: '/',
  }
}

export async function POST(request: Request): Promise<Response> {
  const secret = request.headers.get('x-push-secret') ?? ''
  if (!/^[0-9a-f]{64}$/.test(secret)) return json(404, { error: 'not found' })
  const env = supabaseEnv()
  if (!env) return json(501, { error: 'Supabase is not set up' })
  if (!process.env.VAPID_PRIVATE_KEY) return json(501, { error: 'VAPID_PRIVATE_KEY is not set' })

  const rpc = (name: string, body: unknown) =>
    fetch(`${env.url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: env.key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    })

  const res = await rpc('push_due', { secret }).catch(() => null)
  if (!res) return json(502, { error: 'database not reachable' })
  if (!res.ok) return json(res.status === 404 ? 501 : 403, { error: 'push_due refused' })
  const rows = (await res.json()) as DueRow[]

  const subject = new URL(request.url).origin.replace(/^http:/, 'https:')
  const now = Date.now()
  const results = await Promise.all(rows.map(async (row) => {
    const message = row.kind === 'evening' ? eveningMessage(row) : leadMessage(row, now)
    if (!message) return 'skipped'
    const result = await sendPush(row, message, subject)
    if (result === 'gone') await rpc('push_gone', { secret, gone: row.endpoint }).catch(() => null)
    return result
  }))
  const count = (r: string) => results.filter((x) => x === r).length
  return json(200, { due: rows.length, sent: count('sent'), gone: count('gone'), failed: count('failed') })
}
