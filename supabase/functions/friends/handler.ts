/**
 * What the function "friends" answers, apart from how it reaches the database (index.ts), so it can
 * be tested. The link's code is the only key: whoever has a link that still works may use it once.
 *   { action: 'look', code }                  → { kind: 'join' | 'reset', name, email }
 *   { action: 'use', code, email?, password } → { email }: the account to sign in with
 * Anything that does not work: { error }.
 */
export type LinkError = 'link' | 'email' | 'email_exists' | 'weak_password' | 'failed'

export interface Deps {
  look: (code: string) => Promise<{ kind: 'join' | 'reset'; name: string; email: string | null } | null>
  /** Uses the link up; null when it does not work (any more) */
  take: (code: string) => Promise<{ id: string; resetFor: string | null; email: string | null } | null>
  /** Makes a link that was taken work again */
  back: (linkId: string) => Promise<void>
  joined: (linkId: string, userId: string) => Promise<void>
  createUser: (email: string, password: string) => Promise<{ id: string } | { error: LinkError }>
  setPassword: (userId: string, password: string) => Promise<LinkError | null>
}

const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  // No cookies are involved: the code in the body is what counts
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const STATUS: Record<LinkError, number> = { link: 404, email: 400, email_exists: 409, weak_password: 400, failed: 500 }

const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS })
const no = (error: LinkError) => answer({ error }, STATUS[error])

export async function handle(request: Request, deps: Deps): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS })
  if (request.method !== 'POST') return answer({ error: 'failed' }, 405)

  let body: Record<string, unknown> = {}
  try {
    const text = await request.text()
    if (text.length < 2000) body = Object(JSON.parse(text)) as Record<string, unknown>
  } catch { /* no code: refused below */ }

  const code = typeof body.code === 'string' ? body.code : ''
  if (!/^[0-9a-f]{32}$/.test(code)) return no('link')

  try {
    if (body.action === 'look') {
      const link = await deps.look(code)
      return link ? answer(link) : no('link')
    }
    if (body.action !== 'use') return no('failed')

    const password = typeof body.password === 'string' ? body.password : ''
    if (password.length < 8 || password.length > 72) return no('weak_password')
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const mailLike = email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

    // Said before the link is used up
    const link = await deps.look(code)
    if (!link) return no('link')
    if (link.kind === 'join' && !mailLike) return no('email')

    const taken = await deps.take(code)
    if (!taken) return no('link')
    try {
      if (taken.resetFor) {
        const error = await deps.setPassword(taken.resetFor, password)
        if (!error) return answer({ email: taken.email })
        await deps.back(taken.id)
        return no(error)
      }
      const made = await deps.createUser(email, password)
      if ('error' in made) {
        await deps.back(taken.id)
        return no(made.error)
      }
      // The account works without this: only the name in the member's list is missing then
      await deps.joined(taken.id, made.id).catch((err: unknown) => console.error('[friends] name not kept', err))
      return answer({ email })
    } catch (err) {
      await deps.back(taken.id).catch(() => undefined)
      throw err
    }
  } catch (err) {
    console.error('[friends]', err)
    return no('failed')
  }
}
