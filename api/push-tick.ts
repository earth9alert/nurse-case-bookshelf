/**
 * Sends the shift reminders that are due: POST /api/push-tick, called every 5 minutes by
 * Supabase (supabase/push-reminders.sql) with its secret. What is due, and marking it sent,
 * is push_due() in the database; this only words the messages (_messages.ts) and sends them.
 */
import { json, sendPush, supabaseEnv } from './_push.js'
import { eveningMessage, leadMessage, type DueRow } from './_messages.js'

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
