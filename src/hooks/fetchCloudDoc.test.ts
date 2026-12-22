import { beforeEach, expect, test, vi } from 'vitest'
import { fakeStorage } from '../utils/testStorage'
import { ANATOMY_NOTES_STORAGE_KEY, parseAnatomyNotes } from '../utils/anatomyNotes'
import { applyDocs, collectDocs, fetchMissingDocs } from '../utils/backupDocs'

const cloud = vi.hoisted(() => ({ rows: {} as Record<string, unknown>, online: true }))
vi.mock('./useSupabase', () => ({
  isSupabaseEnabled: () => true,
  getCurrentUserId: () => 'me',
  getAnonymousUserId: () => 'all',
  uploadUserDoc: vi.fn(),
  downloadUserDoc: async (_: string, key: string) =>
    cloud.online ? { ok: true, data: key in cloud.rows ? { data: cloud.rows[key] } : null } : { ok: false, missingTable: false },
}))

const local = () => parseAnatomyNotes(JSON.parse(localStorage.getItem(ANATOMY_NOTES_STORAGE_KEY) ?? 'null')).notes

beforeEach(() => {
  globalThis.localStorage = fakeStorage()
  cloud.online = true
  cloud.rows = { 'anatomy-notes': { notes: { liver: 'บน cloud' } } }
})

test('a device just signed in on backs up what is only in the cloud', async () => {
  expect(await fetchMissingDocs()).toEqual([])
  expect(collectDocs().anatomyNotes).toMatchObject({ notes: { liver: 'บน cloud' } })
})

test('an import there is added to the cloud copy, not put in its place', async () => {
  await fetchMissingDocs(['anatomyNotes'])
  applyDocs({ anatomyNotes: parseAnatomyNotes({ notes: { spleen: 'จากไฟล์' } }) }, true)
  expect(local()).toEqual({ liver: 'บน cloud', spleen: 'จากไฟล์' })
})

test('offline: says which are missing, but not those already here', async () => {
  cloud.online = false
  localStorage.setItem(ANATOMY_NOTES_STORAGE_KEY, JSON.stringify({ notes: { liver: 'ในเครื่อง' } }))
  const missing = await fetchMissingDocs()
  expect(missing).toContain('scopeLog')
  expect(missing).not.toContain('anatomyNotes')
  expect(local()).toEqual({ liver: 'ในเครื่อง' })
})
