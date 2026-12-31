/**
 * Supabase Edge Function "friends": makes the account of a friend who opened a link from
 * ตารางเวร → ชวนเพื่อนมาใช้ตารางเวร, or sets their new password. See supabase/friends.sql.
 * Deploy with JWT verification off (the friend has no account yet; the link's code is the key).
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handle, type LinkError } from './handler.ts'

/** The project's own secret key, which Supabase gives its functions (the legacy name as a fallback) */
function secretKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS')
  const named = keys ? (JSON.parse(keys) as Record<string, string>).default : undefined
  return named ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
}

const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', secretKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function rpc<T>(name: string, args: Record<string, string>): Promise<T[]> {
  const { data, error } = await db.rpc(name, args)
  if (error) throw new Error(`${name}: ${error.message}`)
  return (data ?? []) as T[]
}

const why = (error: { code?: string; status?: number; message: string }): LinkError => {
  if (error.code === 'email_exists' || error.code === 'user_already_exists') return 'email_exists'
  if (error.code === 'weak_password') return 'weak_password'
  if (error.code === 'email_address_invalid' || error.code === 'validation_failed') return 'email'
  console.error('[friends]', error.code, error.message)
  return 'failed'
}

Deno.serve((request: Request) => handle(request, {
  look: async (code) => (await rpc<{ kind: 'join' | 'reset'; name: string; email: string | null }>('friend_link_look', { code }))[0] ?? null,
  take: async (code) => {
    const [row] = await rpc<{ id: string; reset_for: string | null; email: string | null }>('friend_link_take', { code })
    return row ? { id: row.id, resetFor: row.reset_for, email: row.email } : null
  },
  back: async (link) => { await rpc('friend_link_back', { link }) },
  joined: async (link, friend) => { await rpc('friend_joined', { link, friend }) },
  createUser: async (email, password) => {
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true })
    return data?.user && !error ? { id: data.user.id } : { error: error ? why(error) : 'failed' }
  },
  setPassword: async (id, password) => {
    const { error } = await db.auth.admin.updateUserById(id, { password })
    return error ? why(error) : null
  },
}))
