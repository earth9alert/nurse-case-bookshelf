/**
 * Friends who use the roster only: links to invite them (full members make these) and what the
 * friend's side does with one. See supabase/friends.sql and supabase/functions/friends.
 */
import { getSupabase } from '../hooks/useSupabase'

// ── The friend's side ───────────────────────────────────────────────────────

/** The code of a link that opened the app: "…/?app=roster#join=<code>" */
export const joinCodeOf = (hash: string) => /^#join=([0-9a-f]{32})$/.exec(hash)?.[1] ?? null

/** `openExternalBrowser`: LINE then opens the phone's own browser, where the app can be put on the home screen */
export const joinLink = (origin: string, code: string) => `${origin}/?app=roster&openExternalBrowser=1#join=${code}`

export interface OpenedLink {
  kind: 'join' | 'reset'
  name: string
  email: string | null
}

const ERRORS: Record<string, string> = {
  link: 'ลิงก์ใช้ได้ครั้งเดียวภายใน 7 วัน ถ้าตั้งรหัสผ่านไว้แล้วเข้าสู่ระบบได้เลย ถ้ายังไม่เคย ขอลิงก์ใหม่จากคนที่ส่งให้',
  email: 'อีเมลไม่ถูกต้อง ลองดูอีกครั้ง',
  email_exists: 'อีเมลนี้มีบัญชีอยู่แล้ว ใช้อีเมลอื่น หรือกลับไปเข้าสู่ระบบ',
  weak_password: 'รหัสผ่านสั้นหรือเดาง่ายเกินไป ลองรหัสอื่น',
}

async function ask<T>(body: Record<string, string>): Promise<{ ok: true; data: T } | { ok: false; error: string; gone: boolean }> {
  const url = import.meta.env.VITE_SUPABASE_URL
  const res = await fetch(`${url}/functions/v1/friends`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
    body: JSON.stringify(body),
  }).catch(() => null)
  if (!res) return { ok: false, error: 'เชื่อมต่ออินเทอร์เน็ตไม่ได้ ลองใหม่อีกครั้ง', gone: false }
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null
  if (res.ok && data) return { ok: true, data }
  return { ok: false, error: ERRORS[data?.error ?? ''] ?? 'ทำไม่สำเร็จ รอสักครู่แล้วลองใหม่', gone: data?.error === 'link' }
}

export const openLink = (code: string) => ask<OpenedLink>({ action: 'look', code })

/** Makes the account, or sets the new password; answers with the email to sign in with */
export const redeemLink = (code: string, email: string, password: string) =>
  ask<{ email: string }>({ action: 'use', code, email, password })

// ── The member's side ───────────────────────────────────────────────────────

export interface Friend {
  id: string
  name: string
  email: string
  since: string
}

export interface OpenInvite {
  id: string
  name: string
  expires: string
}

export class FriendsError extends Error {}

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const client = getSupabase()
  if (!client) throw new FriendsError('ยังไม่ได้ตั้งค่า cloud')
  const { data, error } = await client.rpc(name, args)
  if (!error) return data as T
  if (['PGRST202', '42883'].includes(error.code)) throw new FriendsError('ฐานข้อมูลยังไม่ได้เปิดส่วนนี้ (รัน supabase/friends.sql ก่อน)')
  if (error.message.includes('too many open links')) throw new FriendsError('มีลิงก์ที่ยังไม่ได้ใช้เยอะเกินไป ยกเลิกบางลิงก์ก่อน')
  if (/fetch|network/i.test(error.message)) throw new FriendsError('เชื่อมต่ออินเทอร์เน็ตไม่ได้')
  throw new FriendsError('ทำไม่สำเร็จ ลองใหม่อีกครั้ง')
}

export async function listFriends(): Promise<{ friends: Friend[]; invites: OpenInvite[] }> {
  const rows = await call<{ kind: string; id: string; name: string; email: string | null; since: string; expires_at: string | null }[]>('friend_list')
  return {
    friends: rows.filter((r) => r.kind === 'friend').map((r) => ({ id: r.id, name: r.name, email: r.email ?? '', since: r.since })),
    invites: rows.filter((r) => r.kind === 'link').map((r) => ({ id: r.id, name: r.name, expires: r.expires_at ?? '' })),
  }
}

/** A new link; with `friend`, one for that friend to set a new password */
export async function newLink(name: string, friend?: string): Promise<string> {
  const code = await call<string>('friend_link_new', { friend_name: name, ...(friend ? { reset_for: friend } : {}) })
  return joinLink(location.origin, code)
}

export const cancelInvite = (id: string) => call<null>('friend_link_cancel', { link: id })
export const removeFriend = (id: string) => call<null>('friend_remove', { friend: id })

/** The message that goes with the link */
export const inviteText = (link: string) =>
  `ชวนมาใช้แอปตารางเวร ลงเวร คิดเงิน และดูวันลาของตัวเองได้\nเปิดลิงก์แล้วตั้งอีเมลกับรหัสผ่าน (ใช้ได้ครั้งเดียว ภายใน 7 วัน)\n${link}`
export const resetText = (link: string) => `ลิงก์ตั้งรหัสผ่านใหม่ของแอปตารางเวร (ใช้ได้ครั้งเดียว ภายใน 7 วัน)\n${link}`
