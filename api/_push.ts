/** Sending push messages (shared by the push routes; files starting with _ are not routes) */
import webpush from 'web-push'
import { PUSH_PUBLIC_KEY, type PushMessage } from '../src/utils/pushKey.js'

export interface PushTarget {
  endpoint: string
  p256dh: string
  auth: string
}

/** Supabase address and public key, as the app has them */
export function supabaseEnv(): { url: string; key: string } | null {
  const url = process.env.VITE_SUPABASE_URL?.replace(/\/+$/, '')
  const key = process.env.VITE_SUPABASE_ANON_KEY
  return url && key ? { url, key } : null
}

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })

/** Sends one message. 'gone': the phone no longer takes messages at that address */
export async function sendPush(target: PushTarget, message: PushMessage, subject: string): Promise<'sent' | 'gone' | 'failed'> {
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim()
  if (!privateKey) throw new Error('VAPID_PRIVATE_KEY is not set')
  try {
    await webpush.sendNotification(
      { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
      JSON.stringify(message),
      {
        vapidDetails: { subject, publicKey: PUSH_PUBLIC_KEY, privateKey },
        // A reminder nobody saw for 2 hours is no use any more
        TTL: 2 * 3600,
        urgency: 'high',
        timeout: 10_000,
      },
    )
    return 'sent'
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode
    if (status === 404 || status === 410) return 'gone'
    console.error('[push] failed', status ?? String(err))
    return 'failed'
  }
}
