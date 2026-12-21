/**
 * Keeps the Supabase project awake: GET /api/keep-alive, called once a day by Vercel Cron
 * (vercel.json). Supabase pauses a free project after about a week with no requests, and the
 * app's own sync only reaches it when someone opens the app. It calls public.keepalive()
 * (supabase/secure-access.sql), which answers "true" and opens no data. The same ping in
 * .github/workflows/supabase-keepalive.yml needs repository secrets; this one uses the keys
 * the Vercel project already has.
 */
export async function GET(request: Request): Promise<Response> {
  // Vercel Cron sends this header when CRON_SECRET is set in the project
  const secret = process.env.CRON_SECRET
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) return reply(401, 'not allowed')

  const url = process.env.VITE_SUPABASE_URL?.replace(/\/+$/, '')
  const key = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) return reply(501, 'Supabase is not set up')

  const res = await fetch(`${url}/rest/v1/rpc/keepalive`, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null)
  if (!res) return reply(502, 'database not reachable')
  return reply(res.ok ? 200 : 502, res.ok ? 'awake' : `database answered ${res.status}`)
}

const reply = (status: number, text: string) =>
  new Response(JSON.stringify({ status: text }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
