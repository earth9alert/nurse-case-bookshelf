#!/usr/bin/env node
// Cloud backup to an encrypted file. Run by hand (the GitHub workflow that ran it weekly is gone;
// daily copies are now kept inside Supabase, see supabase/snapshots.sql).
//
// Downloads every case from Supabase, embeds the Storage images so the file is
// self-contained, then gzips and encrypts it. The repo is public, so the backup
// is never written unencrypted. Read-only against Supabase.
//
// Env: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_BACKUP_EMAIL, SUPABASE_BACKUP_PASSWORD (a member
// account: the data is members-only, see supabase/secure-access.sql), BACKUP_PASSWORD (encryption),
// OUT_DIR (default: backups). The account's own licence/CNEU and treadmill plan are included.
// Restore: node scripts/decrypt-backup.mjs <file.enc>  → import the .json in the app (☰ → นำเข้าข้อมูล)

import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { encryptBackup } from './backup-crypto.mjs'

const SHARED_USER_ID = '00000000-0000-0000-0000-000000000000'
const PAGE_SIZE = 500

const { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_BACKUP_EMAIL, SUPABASE_BACKUP_PASSWORD, BACKUP_PASSWORD } = process.env
const OUT_DIR = process.env.OUT_DIR || 'backups'

function fail(message) {
  console.error(`✗ ${message}`)
  process.exit(1)
}

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) fail('SUPABASE_URL and SUPABASE_ANON_KEY are required')
if (!BACKUP_PASSWORD || BACKUP_PASSWORD.length < 12) {
  fail('BACKUP_PASSWORD is required (12+ characters) — backups are never stored unencrypted')
}

if (!SUPABASE_BACKUP_EMAIL || !SUPABASE_BACKUP_PASSWORD) {
  fail('SUPABASE_BACKUP_EMAIL and SUPABASE_BACKUP_PASSWORD are required (a member account; the data is members-only)')
}

/** Sign in as the member account; every request below is made as that account */
async function signIn() {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: SUPABASE_BACKUP_EMAIL, password: SUPABASE_BACKUP_PASSWORD }),
  })
  if (!res.ok) fail(`Sign-in failed: HTTP ${res.status}`)
  const body = await res.json()
  if (!body.access_token || !body.user?.id) fail('Sign-in failed: no session')
  return body
}

const session = await signIn()
const MY_ID = session.user.id
const headers = { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${session.access_token}` }

async function fetchAllRows() {
  const rows = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const url = `${SUPABASE_URL}/rest/v1/cases?select=id,user_id,data,updated_at&order=id`
    const res = await fetch(url, { headers: { ...headers, Range: `${from}-${from + PAGE_SIZE - 1}` } })
    if (!res.ok) fail(`Download failed: HTTP ${res.status} ${await res.text()}`)
    const page = await res.json()
    rows.push(...page)
    if (page.length < PAGE_SIZE) return rows
  }
}

/**
 * The schedule (ตารางเวร) in the app's backup shape: shifts, shiftExtras (OT/PR/team) and
 * shiftSettings (pay rates), plus surgeon notes, instrument sets, licence/CNEU and the treadmill log.
 * Skipped if the tables don't exist yet.
 */
async function fetchSchedule() {
  const url = `${SUPABASE_URL}/rest/v1/shifts?select=day,codes,extras&user_id=eq.${SHARED_USER_ID}&order=day`
  const res = await fetch(url, { headers })
  if (!res.ok) {
    console.log(`::warning::Shifts not backed up: HTTP ${res.status}`)
    return {}
  }
  const rows = await res.json()
  const out = {}
  const shifts = Object.fromEntries(rows.filter((r) => r.codes?.length).map((r) => [r.day, r.codes]))
  const extras = Object.fromEntries(rows.filter((r) => r.extras && Object.keys(r.extras).length).map((r) => [r.day, r.extras]))
  if (Object.keys(shifts).length) out.shifts = shifts
  if (Object.keys(extras).length) out.shiftExtras = extras

  const sres = await fetch(`${SUPABASE_URL}/rest/v1/shift_settings?select=data&user_id=eq.${SHARED_USER_ID}`, { headers })
  if (sres.ok) {
    const [row] = await sres.json()
    if (row?.data) out.shiftSettings = row.data
  } else {
    console.log(`::warning::Shift settings not backed up: HTTP ${sres.status}`)
  }

  // Synced documents: surgeon notes and instrument sets (shared), licence/CNEU and treadmill plan
  // (this account's own) — same keys as the backup file
  const dres = await fetch(
    `${SUPABASE_URL}/rest/v1/user_docs?select=key,data&or=(and(user_id.eq.${SHARED_USER_ID},key.in.(surgeons,instruments)),and(user_id.eq.${MY_ID},key.in.(license,workouts)))`,
    { headers },
  )
  if (dres.ok) {
    for (const row of await dres.json()) {
      if (Array.isArray(row?.data) ? row.data.length : row?.data && typeof row.data === 'object') out[row.key] = row.data
    }
  } else {
    console.log(`::warning::Surgeon notes, instrument sets, licence and treadmill log not backed up: HTTP ${dres.status}`)
  }
  return out
}

const STORAGE_PATH = /\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^?#]+)/

/** Replace Supabase Storage URLs with data: URLs so the backup survives losing the project */
async function embedImages(value, cache, stats) {
  if (typeof value === 'string') {
    const m = STORAGE_PATH.exec(value)
    if (!m) return value
    if (!cache.has(value)) {
      cache.set(value, (async () => {
        // The bucket is private: download as the signed-in member
        const res = await fetch(`${SUPABASE_URL}/storage/v1/object/authenticated/${m[1]}`, { headers })
        if (!res.ok) {
          stats.failed += 1
          return value // keep the URL rather than lose the reference
        }
        const type = res.headers.get('content-type') || 'image/jpeg'
        const bytes = Buffer.from(await res.arrayBuffer())
        stats.embedded += 1
        stats.bytes += bytes.length
        return `data:${type};base64,${bytes.toString('base64')}`
      })())
    }
    return cache.get(value)
  }
  if (Array.isArray(value)) return Promise.all(value.map((v) => embedImages(v, cache, stats)))
  if (value && typeof value === 'object') {
    const entries = await Promise.all(
      Object.entries(value).map(async ([k, v]) => [k, await embedImages(v, cache, stats)]),
    )
    return Object.fromEntries(entries)
  }
  return value
}

const rows = await fetchAllRows()
if (rows.length === 0) fail('Supabase returned 0 cases — refusing to write an empty backup')

const stats = { embedded: 0, failed: 0, bytes: 0 }
const imageCache = new Map()
const sharedCases = []
const otherRows = []
for (const row of rows) {
  const data = await embedImages(row.data, imageCache, stats)
  if (row.user_id === SHARED_USER_ID) sharedCases.push(data)
  else otherRows.push({ ...row, data })
}

const schedule = await fetchSchedule()
// Instrument photos live in the same Storage bucket; embed them like case photos
if (schedule.instruments) schedule.instruments = await embedImages(schedule.instruments, imageCache, stats)

const exportedAt = new Date().toISOString()
// Same shape as the app's "สำรองแบบเต็ม" export, so the decrypted file imports directly
const backup = {
  version: 1,
  exportedAt,
  source: 'supabase-weekly-backup',
  cases: sharedCases,
  ...schedule,
  ...(otherRows.length > 0 ? { otherUserRows: otherRows } : {}),
}

const encrypted = encryptBackup(Buffer.from(JSON.stringify(backup)), BACKUP_PASSWORD)
await mkdir(OUT_DIR, { recursive: true })
const fileName = `nurse-cases-backup-${exportedAt.slice(0, 10)}.json.gz.enc`
await writeFile(join(OUT_DIR, fileName), encrypted)

console.log(`✓ ${sharedCases.length} cases (+${otherRows.length} rows of other users)`)
console.log(`✓ ${Object.keys(schedule.shifts ?? {}).length} shift days, ${Object.keys(schedule.shiftExtras ?? {}).length} days with OT/PR/team`)
console.log(`✓ ${schedule.surgeons?.length ?? 0} surgeon notes, ${schedule.instruments?.length ?? 0} instrument sets, ${schedule.license?.entries?.length ?? 0} CNEU entries, ${schedule.workouts?.log?.length ?? 0} treadmill sessions`)
console.log(`✓ ${stats.embedded} images embedded (${(stats.bytes / 1048576).toFixed(1)} MB), ${stats.failed} failed`)
console.log(`✓ ${fileName} — ${(encrypted.length / 1048576).toFixed(1)} MB encrypted`)
if (stats.failed > 0) console.log('::warning::Some images could not be downloaded; their URLs were kept')
