import { beforeEach, describe, expect, test } from 'vitest'
import type { SurgicalCase } from '../types/case'
import { fakeStorage } from './testStorage'
import {
  CASE_DRAFTS_KEY, NEW_CASE, PHOTO_BUDGET, applyDraft, clearDraft, draftLostPhotos, editableFields, fingerprint, listDrafts, loadDraft, saveDraft,
} from './caseDraft'

const sample = (over: Partial<SurgicalCase> = {}): SurgicalCase => ({
  id: 'c1', categoryId: 'general', title: 'Appendectomy', subtitle: 'ผ่าไส้ติ่ง', color: '#c2607a',
  updatedAt: '2026-12-22T00:00:00.000Z', dx: '<p>dx</p>', operation: '', anatomy: '', roomSetup: '',
  equipment: { store: ['ถุงมือ'], room: [], basket: [] }, positioning: '', draping: '', steps: '', images: {}, ...over,
})

const photo = (size: number) => ({ id: 'p1', caption: '', imageUrl: `data:image/jpeg;base64,${'A'.repeat(size)}` })

beforeEach(() => { globalThis.localStorage = fakeStorage() })

describe('drafts of a case', () => {
  test('come back as they were typed', () => {
    const fields = editableFields(sample({ title: 'พิมพ์ค้าง' }))
    expect(saveDraft('c1', fields, 'base')).toMatchObject({ key: 'c1', photosDropped: false })
    expect(loadDraft('c1')).toMatchObject({ key: 'c1', base: 'base', fields })
    expect(loadDraft(NEW_CASE)).toBeNull()
  })

  test('are gone once cleared', () => {
    saveDraft('c1', editableFields(sample()), '')
    clearDraft('c1')
    expect(loadDraft('c1')).toBeNull()
    expect(listDrafts()).toEqual([])
  })

  test('only bring back what the editor edits', () => {
    saveDraft('c1', editableFields(sample({ title: 'ใหม่', isFavorite: false })), '')
    const now = sample({ isFavorite: true, personaNotes: 'จดทีหลัง', sectionNotes: { dx: { text: 'โน้ต' } } })
    expect(applyDraft(now, loadDraft('c1')!)).toEqual({ ...now, title: 'ใหม่' })
  })

  test('keep the text when the photos do not fit, and say so', () => {
    globalThis.localStorage = fakeStorage(5000)
    const linked = { id: 'p2', caption: '', imageUrl: 'https://x.supabase.co/storage/v1/object/a.jpg' }
    const draft = saveDraft('c1', editableFields(sample({ title: 'ยาว', images: { dx: [photo(9000), linked] } })), '')
    expect(draft?.photosDropped).toBe(true)
    expect(loadDraft('c1')?.fields.title).toBe('ยาว')
    expect(loadDraft('c1')?.fields.images.dx).toEqual([linked])
  })

  test('point to the photos the saved case has, and give them back', () => {
    globalThis.localStorage = fakeStorage(5000)
    const saved = sample({ images: { dx: [photo(9000), { ...photo(9000), id: 'gone' }] } })
    const edited = editableFields({ ...saved, title: 'ใหม่', images: { dx: [{ ...photo(9000), caption: 'ชื่อรูป' }] } })
    const draft = saveDraft('c1', edited, '', { saved: saved.images })!
    expect(draft.photosDropped).toBe(false)
    expect(draftLostPhotos(saved, draft)).toBe(false)
    // The caption typed and the photo taken out while editing are kept as they were left
    expect(applyDraft(saved, loadDraft('c1')!)).toEqual({ ...saved, title: 'ใหม่', images: edited.images })
    // The photo has since been taken out of the case
    expect(draftLostPhotos(sample(), draft)).toBe(true)
    expect(applyDraft(sample(), draft).images.dx).toEqual([])
  })

  test('leave room for everything else on the device', () => {
    const big = { dx: [photo(PHOTO_BUDGET * 0.6)] }
    expect(saveDraft('a', editableFields(sample({ images: big })), '')?.photosDropped).toBe(false)
    expect(saveDraft('b', editableFields(sample({ images: big })), '')?.photosDropped).toBe(true)
    expect(loadDraft('a')?.fields.images).toEqual(big)
  })

  test('go on saying that photos were lost', () => {
    expect(saveDraft('c1', editableFields(sample()), '', { photosDropped: true })?.photosDropped).toBe(true)
  })

  test('a draft that cannot be kept at all says so and leaves the last one', () => {
    globalThis.localStorage = fakeStorage(1200)
    saveDraft('c1', editableFields(sample()), '')
    expect(saveDraft('c1', editableFields(sample({ steps: 'x'.repeat(5000) })), '')).toBeNull()
    expect(loadDraft('c1')?.fields.title).toBe('Appendectomy')
  })

  test('are listed newest first, and none is thrown away for another', () => {
    for (let i = 0; i < 7; i++) saveDraft(`c${i}`, editableFields(sample()), '', { now: new Date(2026, 0, 1, 0, i) })
    expect(listDrafts().map((d) => d.key)).toEqual(['c6', 'c5', 'c4', 'c3', 'c2', 'c1', 'c0'])
  })

  test('survive damaged storage', () => {
    for (const bad of ['{', 'null', '[]', '{"c1":5}', '{"c1":{"fields":{}}}']) {
      localStorage.setItem(CASE_DRAFTS_KEY, bad)
      expect(loadDraft('c1')).toBeNull()
      expect(listDrafts()).toEqual([])
    }
  })

  test('the fingerprint changes with the text, not with notes made while reading', () => {
    const a = fingerprint(editableFields(sample()))
    expect(fingerprint(editableFields(sample({ personaNotes: 'x', isFavorite: true })))).toBe(a)
    expect(fingerprint(editableFields(sample({ dx: '<p>dy</p>' })))).not.toBe(a)
  })
})
