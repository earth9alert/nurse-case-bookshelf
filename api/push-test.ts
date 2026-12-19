/**
 * A test notification to the signed-in member's own phone: POST /api/push-test with the
 * account's access token and { endpoint }. The database's row rules decide what it may read:
 * only that account's own push addresses.
 */
import { json, sendPush, supabaseEnv, type PushTarget } from './_push.js'

export async function POST(request: Request): Promise<Response> {
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return json(401, { error: 'sign in first' })
  const env = supabaseEnv()
  if (!env || !process.env.VAPID_PRIVATE_KEY) return json(501, { error: 'push is not set up' })

  const body = (await request.json().catch(() => null)) as { endpoint?: unknown } | null
  const endpoint = typeof body?.endpoint === 'string' ? body.endpoint : ''
  if (!endpoint.startsWith('https://')) return json(400, { error: 'no endpoint' })

  const query = `select=endpoint,p256dh,auth&endpoint=eq.${encodeURIComponent(endpoint)}&limit=1`
  const res = await fetch(`${env.url}/rest/v1/push_subscriptions?${query}`, {
    headers: { apikey: env.key, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null)
  if (!res) return json(502, { error: 'database not reachable' })
  if (!res.ok) return json(res.status === 401 ? 401 : 501, { error: 'could not read the subscription' })
  const [row] = (await res.json()) as PushTarget[]
  if (!row) return json(404, { error: 'this phone is not subscribed' })

  const result = await sendPush(row, {
    title: 'ทดสอบแจ้งเตือน 🔔',
    body: 'ถ้าเห็นข้อความนี้ แปลว่าแจ้งเตือนก่อนเวรใช้ได้แล้วครับ',
    tag: 'push-test',
    url: '/',
  }, new URL(request.url).origin.replace(/^http:/, 'https:'))
  return json(result === 'sent' ? 200 : 502, { result })
}
