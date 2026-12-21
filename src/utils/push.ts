/** Shift reminders as push notifications: this device's subscription and its choices */
import { getSupabase } from '../hooks/useSupabase'
import { PUSH_PUBLIC_KEY } from './pushKey'

export interface ReminderPrefs {
  /** Minutes before a shift starts; 0 = none */
  lead: number
  /** At 20.00 the evening before a morning or afternoon shift */
  evening: boolean
}

export const LEAD_CHOICES = [30, 60, 90, 120]
export const DEFAULT_REMINDERS: ReminderPrefs = { lead: 60, evening: true }

export type PushSupport = 'ok' | 'install' | 'unsupported' | 'signedOut'

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

/** iPhone only delivers push to an app added to the home screen */
export async function pushSupport(): Promise<PushSupport> {
  if (isIos() && !isStandalone()) return 'install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  const { data } = (await getSupabase()?.auth.getSession()) ?? { data: { session: null } }
  return data.session ? 'ok' : 'signedOut'
}

export class ReminderError extends Error {}

const bytes = (b64url: string) => {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64url.length / 4) * 4, '=')
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const ready = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((r) => setTimeout(() => r(null), 5000)),
  ])
  if (!ready) throw new ReminderError('แอปยังติดตั้งไม่เสร็จ ลองปิดแล้วเปิดแอปใหม่')
  return ready
}

const current = async () => {
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

const explain = (error: { code?: string; message: string }) =>
  ['PGRST205', 'PGRST202', '42P01', '42883'].includes(error.code ?? '')
    ? new ReminderError('ยังไม่ได้ตั้งค่าเซิร์ฟเวอร์ (รัน supabase/push-reminders.sql ใน Supabase ก่อน)')
    : new ReminderError(`บันทึกไม่สำเร็จ: ${error.message}`)

/** This device's reminders, or null when they are off */
export async function loadReminders(): Promise<ReminderPrefs | null> {
  const sub = await current()
  const client = getSupabase()
  if (!sub || !client || Notification.permission !== 'granted') return null
  const { data, error } = await client
    .from('push_subscriptions').select('lead_minutes, evening').eq('endpoint', sub.endpoint).maybeSingle()
  if (error) throw explain(error)
  return data ? { lead: data.lead_minutes as number, evening: data.evening as boolean } : null
}

async function save(sub: PushSubscription, prefs: ReminderPrefs) {
  const client = getSupabase()
  const keys = sub.toJSON().keys
  if (!client || !keys?.p256dh || !keys.auth) throw new ReminderError('เครื่องนี้ให้ข้อมูลแจ้งเตือนไม่ครบ')
  const { error } = await client.from('push_subscriptions').upsert({
    endpoint: sub.endpoint, p256dh: keys.p256dh, auth: keys.auth,
    lead_minutes: prefs.lead, evening: prefs.evening, updated_at: new Date().toISOString(),
  })
  if (error) throw explain(error)
}

/**
 * Asks the browser's push service for an address. Chrome-based browsers get it from Google's push
 * service: one without it (Brave with Google push off, phones without Google Play, a network that
 * blocks it) fails with "Registration failed - push service error". It is tried once more first.
 */
async function subscribe(reg: ServiceWorkerRegistration): Promise<PushSubscription> {
  const options = { userVisibleOnly: true, applicationServerKey: bytes(PUSH_PUBLIC_KEY) }
  try {
    return await reg.pushManager.subscribe(options)
  } catch {
    await new Promise((r) => setTimeout(r, 1500))
    try {
      return await reg.pushManager.subscribe(options)
    } catch (err) {
      console.warn('[push] subscribe failed', err)
      const brave = (navigator as Navigator & { brave?: unknown }).brave !== undefined
      throw new ReminderError(brave
        ? 'Brave ปิดบริการแจ้งเตือนไว้: เปิด brave://settings/privacy → "Use Google services for push messaging" แล้วลองใหม่'
        : isIos()
          ? 'iPhone ยังต่อบริการแจ้งเตือนไม่ได้ ลองปิดแอปจากหน้าจอหลักแล้วเปิดใหม่ หรือเช็กอินเทอร์เน็ต'
          : 'เบราว์เซอร์นี้ต่อบริการแจ้งเตือนไม่ได้ ลองเปิดแอปใน Chrome (Android/คอม) หรือแอปที่เพิ่มลงหน้าจอหลักบน iPhone')
    }
  }
}

/** Turns reminders on for this device (asks for permission the first time) */
export async function enableReminders(prefs: ReminderPrefs): Promise<void> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new ReminderError(permission === 'denied'
      ? 'เครื่องนี้ปิดการแจ้งเตือนของแอปไว้ เปิดได้ในการตั้งค่าของเครื่อง แล้วลองใหม่'
      : 'ยังไม่ได้อนุญาตการแจ้งเตือน')
  }
  const reg = await registration()
  const sub = (await reg.pushManager.getSubscription()) ?? (await subscribe(reg))
  await save(sub, prefs)
  // Tells the database where the app lives, so it can ask this address to send
  if (location.protocol === 'https:') {
    const { error } = (await getSupabase()?.rpc('push_register_app', { url: location.origin })) ?? { error: null }
    if (error) throw explain(error)
  }
}

export async function updateReminders(prefs: ReminderPrefs): Promise<void> {
  const sub = await current()
  if (!sub) throw new ReminderError('ยังไม่ได้เปิดแจ้งเตือนในเครื่องนี้')
  await save(sub, prefs)
}

export async function disableReminders(): Promise<void> {
  const sub = await current()
  if (!sub) return
  // If the row can't be deleted now, the server drops it at the next send: the address is gone then
  try {
    await getSupabase()?.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  } finally {
    await sub.unsubscribe()
  }
}

/** Asks the server to send this device a test notification */
export async function sendTestReminder(): Promise<void> {
  const sub = await current()
  const { data } = (await getSupabase()?.auth.getSession()) ?? { data: { session: null } }
  if (!sub || !data.session) throw new ReminderError('ยังไม่ได้เปิดแจ้งเตือนในเครื่องนี้')
  const res = await fetch('/api/push-test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  }).catch(() => null)
  if (!res) throw new ReminderError('ต่ออินเทอร์เน็ตไม่ได้')
  if (res.status === 501) throw new ReminderError('เซิร์ฟเวอร์ยังไม่ได้ใส่ VAPID_PRIVATE_KEY ใน Vercel')
  if (!res.ok) throw new ReminderError('ส่งทดสอบไม่สำเร็จ ลองปิดแล้วเปิดแจ้งเตือนใหม่')
}
