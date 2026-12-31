import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { SurgicalCase } from '../types/case'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || ''
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

let supabaseClient: SupabaseClient | null = null

/**
 * An invite or password-reset email opens the app with "#access_token=…&type=invite|recovery".
 * Read it before the client takes the tokens out of the address, so the app can ask for a new
 * password.
 */
const linkParams = new URLSearchParams(typeof location === 'undefined' ? '' : location.hash.slice(1))
export const AUTH_LINK_TYPE: 'invite' | 'recovery' | null =
  linkParams.get('type') === 'invite' ? 'invite' : linkParams.get('type') === 'recovery' ? 'recovery' : null
export const AUTH_LINK_ERROR: string | null = linkParams.get('error_description')
if (AUTH_LINK_ERROR && typeof history !== 'undefined') history.replaceState(null, '', location.pathname + location.search)

export function initSupabase(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.warn('[Supabase] Missing credentials - cloud sync disabled')
    return null
  }

  if (!supabaseClient) {
    supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
    })
  }
  return supabaseClient
}

/**
 * member: sees and edits the shared library. friend: was given the roster only, with a roster of
 * their own. The database decides (supabase/secure-access.sql); the app only shows what fits.
 */
export type Role = 'member' | 'friend'

/** The signed-in account (set by AuthGate); personal documents are stored under it */
let currentUserId: string | null = null
let currentRole: Role = 'member'
export const setCurrentUserId = (id: string | null, role: Role = 'member') => {
  currentUserId = id
  currentRole = role
}
export const getCurrentUserId = () => currentUserId
export const isFriend = () => currentRole === 'friend'

export function getSupabase(): SupabaseClient | null {
  return supabaseClient || initSupabase()
}

// Upload cases to Supabase
export async function uploadCasesToSupabase(userId: string, cases: SurgicalCase[]): Promise<boolean> {
  const client = getSupabase()
  if (!client) return false
  if (cases.length === 0) return true

  try {
    const { error } = await client
      .from('cases')
      .upsert(
        cases.map((c) => ({
          id: c.id,
          user_id: userId,
          data: c,
          updated_at: new Date().toISOString(),
        })),
        { onConflict: 'id' },
      )

    if (error) {
      console.error('[Supabase] Upload failed:', error)
      return false
    }

    console.log(`✓ Supabase: ${cases.length} cases uploaded`)
    return true
  } catch (err) {
    console.error('[Supabase] Upload error:', err)
    return false
  }
}

// Download cases from Supabase.
// Throws on network/permission errors so callers can tell "empty" apart from "failed".
export async function downloadCasesFromSupabase(userId: string): Promise<SurgicalCase[]> {
  const client = getSupabase()
  if (!client) return []

  const { data, error } = await client
    .from('cases')
    .select('data')
    .eq('user_id', userId)

  if (error) {
    console.error('[Supabase] Download failed:', error)
    throw new Error(error.message)
  }

  const cases = ((data ?? []) as { data: SurgicalCase | null }[])
    .map((row) => row.data)
    .filter((c): c is SurgicalCase => c !== null && typeof c === 'object')

  console.log(`✓ Supabase: ${cases.length} cases downloaded`)
  return cases
}

// Delete cases from Supabase by id
export async function deleteCasesFromSupabase(userId: string, ids: string[]): Promise<boolean> {
  const client = getSupabase()
  if (!client || ids.length === 0) return true

  try {
    const { error } = await client
      .from('cases')
      .delete()
      .eq('user_id', userId)
      .in('id', ids)

    if (error) {
      console.error('[Supabase] Delete failed:', error)
      return false
    }

    console.log(`✓ Supabase: ${ids.length} cases deleted`)
    return true
  } catch (err) {
    console.error('[Supabase] Delete error:', err)
    return false
  }
}

// Check if online and Supabase is available
export function isSupabaseEnabled(): boolean {
  return !!getSupabase()
}

/**
 * Owner id of the shared data (cases, photos, roster, surgeon notes, instrument sets) that every
 * signed-in member sees and edits. The nil UUID; the database only lets signed-in members at it.
 */
export const SHARED_USER_ID = '00000000-0000-0000-0000-000000000000'
export function getAnonymousUserId(): string {
  return SHARED_USER_ID
}
/** Whose roster this account works on: the shared one, or a friend's own */
export const rosterOwnerId = (): string => (currentRole === 'friend' && currentUserId ? currentUserId : SHARED_USER_ID)

/** What the database says this account is; null when it can't be asked now */
export async function fetchRole(): Promise<Role | null> {
  const client = getSupabase()
  if (!client) return 'member'
  try {
    const answer = await Promise.race([client.rpc('is_member'), new Promise<null>((r) => setTimeout(() => r(null), 10_000))])
    if (!answer) return null
    const { data, error } = answer
    // Before supabase/secure-access.sql had friends, every account was a member
    if (error) return ['PGRST202', '42883'].includes(error.code) && currentRole !== 'friend' ? 'member' : null
    // Anything but a plain yes or no (e.g. the sign-in page of a hotel's wifi) decides nothing
    return data === true ? 'member' : data === false ? 'friend' : null
  } catch {
    return null
  }
}

// ── Shifts (ตารางเวร): one row per day ──────────────────────────────────────

export interface ShiftRow {
  day: string
  codes: string[]
  /** OT cases, PR, team — see DayExtras */
  extras?: unknown
}

export type ShiftCloudResult<T> = { ok: true; data: T } | { ok: false; missingTable: boolean; message: string }

/**
 * The tables/columns from supabase/shifts-table.sql are not there yet (PostgREST / Postgres
 * codes for a missing table or column)
 */
function isMissingTable(error: { code?: string; message?: string }): boolean {
  return ['PGRST205', 'PGRST204', '42P01', '42703'].includes(error.code ?? '') ||
    /(shifts|shift_settings|extras|user_docs).*(does not exist|schema cache)/i.test(error.message ?? '')
}

export async function downloadShiftsFromSupabase(userId: string): Promise<ShiftCloudResult<ShiftRow[]>> {
  const client = getSupabase()
  if (!client) return { ok: false, missingTable: false, message: 'Supabase disabled' }
  try {
    const { data, error } = await client.from('shifts').select('day, codes, extras').eq('user_id', userId)
    if (error) return { ok: false, missingTable: isMissingTable(error), message: error.message }
    return { ok: true, data: (data ?? []) as ShiftRow[] }
  } catch (err) {
    return { ok: false, missingTable: false, message: String(err) }
  }
}

/** Upsert days that have shifts and delete days that were cleared */
export async function saveShiftDaysToSupabase(
  userId: string,
  upserts: ShiftRow[],
  deletes: string[],
): Promise<ShiftCloudResult<null>> {
  const client = getSupabase()
  if (!client) return { ok: false, missingTable: false, message: 'Supabase disabled' }
  try {
    if (upserts.length > 0) {
      const now = new Date().toISOString()
      const { error } = await client
        .from('shifts')
        .upsert(upserts.map((r) => ({ user_id: userId, day: r.day, codes: r.codes, extras: r.extras ?? {}, updated_at: now })), {
          onConflict: 'user_id,day',
        })
      if (error) return { ok: false, missingTable: isMissingTable(error), message: error.message }
    }
    if (deletes.length > 0) {
      const { error } = await client.from('shifts').delete().eq('user_id', userId).in('day', deletes)
      if (error) return { ok: false, missingTable: isMissingTable(error), message: error.message }
    }
    return { ok: true, data: null }
  } catch (err) {
    return { ok: false, missingTable: false, message: String(err) }
  }
}

// ── Shift settings (pay rates, team names): one row ─────────────────────────

export async function downloadShiftSettings(userId: string): Promise<ShiftCloudResult<{ data: unknown } | null>> {
  const client = getSupabase()
  if (!client) return { ok: false, missingTable: false, message: 'Supabase disabled' }
  try {
    const { data, error } = await client.from('shift_settings').select('data').eq('user_id', userId).maybeSingle()
    if (error) return { ok: false, missingTable: isMissingTable(error), message: error.message }
    return { ok: true, data: data as { data: unknown } | null }
  } catch (err) {
    return { ok: false, missingTable: false, message: String(err) }
  }
}

export async function uploadShiftSettings(userId: string, settings: unknown): Promise<ShiftCloudResult<null>> {
  const client = getSupabase()
  if (!client) return { ok: false, missingTable: false, message: 'Supabase disabled' }
  try {
    const { error } = await client
      .from('shift_settings')
      .upsert({ user_id: userId, data: settings, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    if (error) return { ok: false, missingTable: isMissingTable(error), message: error.message }
    return { ok: true, data: null }
  } catch (err) {
    return { ok: false, missingTable: false, message: String(err) }
  }
}

// ── Small per-user documents (surgeon notes, …): one row per key ─────────────
// Table from supabase/shifts-table.sql (user_docs)

export async function downloadUserDoc(userId: string, key: string): Promise<ShiftCloudResult<{ data: unknown; updated_at: string } | null>> {
  const client = getSupabase()
  if (!client) return { ok: false, missingTable: false, message: 'Supabase disabled' }
  try {
    const { data, error } = await client.from('user_docs').select('data, updated_at').eq('user_id', userId).eq('key', key).maybeSingle()
    if (error) return { ok: false, missingTable: isMissingTable(error), message: error.message }
    return { ok: true, data: data as { data: unknown; updated_at: string } | null }
  } catch (err) {
    return { ok: false, missingTable: false, message: String(err) }
  }
}

export async function uploadUserDoc(userId: string, key: string, data: unknown): Promise<ShiftCloudResult<null>> {
  const client = getSupabase()
  if (!client) return { ok: false, missingTable: false, message: 'Supabase disabled' }
  try {
    const { error } = await client
      .from('user_docs')
      .upsert({ user_id: userId, key, data, updated_at: new Date().toISOString() }, { onConflict: 'user_id,key' })
    if (error) return { ok: false, missingTable: isMissingTable(error), message: error.message }
    return { ok: true, data: null }
  } catch (err) {
    return { ok: false, missingTable: false, message: String(err) }
  }
}
