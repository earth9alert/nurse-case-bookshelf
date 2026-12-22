import type { AnatomyImage, Equipment, SectionImages, SurgicalCase } from '../types/case'
import { hashText } from './hash'

/**
 * What is being typed in the case editor, kept on this device until it is saved or thrown away:
 * the phone's Back button, a call or the app being closed no longer loses it.
 */
export const CASE_DRAFTS_KEY = 'nurse-bookshelf-case-drafts'

/** Key of the draft of a case that has not been saved yet */
export const NEW_CASE = 'new'

/**
 * Photos held as data (not uploaded yet) that all drafts together may keep, in characters. The
 * device has room for a few million, and the cases and every other document need it too.
 */
export const PHOTO_BUDGET = 1_000_000

const TEXT_FIELDS = [
  'categoryId', 'title', 'subtitle', 'color', 'dx', 'operation', 'anatomy', 'roomSetup', 'positioning', 'draping', 'steps',
] as const

/** Only what the editor edits. Notes and stars made while reading are not part of a draft */
export type DraftFields = Pick<SurgicalCase, (typeof TEXT_FIELDS)[number]> & { equipment: Equipment; images: SectionImages }

export interface CaseDraft {
  /** The case's id, or NEW_CASE */
  key: string
  savedAt: string
  /** Fingerprint of the case when editing started, to notice that it changed since */
  base: string
  /** A photo with an empty imageUrl is the saved case's photo with that id (see saveDraft) */
  fields: DraftFields
  /** Photos added while editing did not fit on the device and are not in the draft */
  photosDropped: boolean
}

export function editableFields(c: SurgicalCase): DraftFields {
  const fields = { equipment: c.equipment, images: c.images } as DraftFields
  for (const f of TEXT_FIELDS) fields[f] = c[f]
  return fields
}

/** A short code for the content, to compare two versions of a case */
export function fingerprint(fields: DraftFields): string {
  const images = Object.entries(fields.images).filter(([, list]) => list?.length).sort(([a], [b]) => a.localeCompare(b))
  return hashText(JSON.stringify([...TEXT_FIELDS.map((f) => fields[f]), fields.equipment.store, fields.equipment.room, fields.equipment.basket, images]))
}

function parseDraft(key: string, raw: unknown): CaseDraft | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Partial<CaseDraft>
  const f = r.fields as Partial<DraftFields> | undefined
  if (!f || typeof f !== 'object' || TEXT_FIELDS.some((k) => typeof f[k] !== 'string')) return null
  if (!f.images || typeof f.images !== 'object') return null
  const eq = f.equipment
  if (!eq || ![eq.store, eq.room, eq.basket].every(Array.isArray)) return null
  return {
    key,
    savedAt: typeof r.savedAt === 'string' ? r.savedAt : '',
    base: typeof r.base === 'string' ? r.base : '',
    fields: f as DraftFields,
    photosDropped: r.photosDropped === true,
  }
}

/** Every draft on this device, newest first */
export function listDrafts(): CaseDraft[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(CASE_DRAFTS_KEY) ?? 'null')
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return []
    return Object.entries(raw)
      .map(([key, value]) => parseDraft(key, value))
      .filter((d): d is CaseDraft => d !== null)
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
  } catch {
    return []
  }
}

export const loadDraft = (key: string): CaseDraft | null => listDrafts().find((d) => d.key === key) ?? null

function write(drafts: CaseDraft[]): boolean {
  try {
    if (drafts.length) localStorage.setItem(CASE_DRAFTS_KEY, JSON.stringify(Object.fromEntries(drafts.map((d) => [d.key, d]))))
    else localStorage.removeItem(CASE_DRAFTS_KEY)
    return true
  } catch {
    return false
  }
}

type Photo = AnatomyImage
const isData = (img: Photo) => img.imageUrl.startsWith('data:')
const photosOf = (images: SectionImages): Photo[] => Object.values(images).flatMap((list) => list ?? [])
const mapPhotos = (images: SectionImages, fn: (img: Photo) => Photo[]): SectionImages =>
  Object.fromEntries(Object.entries(images).map(([key, list]) => [key, (list ?? []).flatMap(fn)]))

interface DraftOptions {
  /** Photos of the saved case: those are only pointed to, not kept a second time */
  saved?: SectionImages
  /** Photos were already lost from the draft this one goes on from */
  photosDropped?: boolean
  now?: Date
}

/**
 * Keep the draft; without the added photos if those do not fit. Null when even that does not.
 * Other drafts are never removed to make room.
 */
export function saveDraft(key: string, fields: DraftFields, base: string, { saved = {}, photosDropped = false, now = new Date() }: DraftOptions = {}): CaseDraft | null {
  const known = new Set(photosOf(saved).map((img) => img.id))
  const images = mapPhotos(fields.images, (img) => [isData(img) && known.has(img.id) ? { ...img, imageUrl: '' } : img])
  const draft: CaseDraft = { key, savedAt: now.toISOString(), base, fields: { ...fields, images }, photosDropped }
  const others = listDrafts().filter((d) => d.key !== key)
  const added = photosOf(images).filter(isData)
  const size = [...added, ...others.flatMap((d) => photosOf(d.fields.images).filter(isData))].reduce((n, img) => n + img.imageUrl.length, 0)
  if ((added.length === 0 || size <= PHOTO_BUDGET) && write([draft, ...others])) return draft
  if (added.length === 0) return null
  const textOnly = { ...draft, fields: { ...fields, images: mapPhotos(images, (img) => (isData(img) ? [] : [img])) }, photosDropped: true }
  return write([textOnly, ...others]) ? textOnly : null
}

export function clearDraft(key: string): void {
  const all = listDrafts()
  if (all.some((d) => d.key === key)) write(all.filter((d) => d.key !== key))
}

/** The case as the draft left it, with everything the editor does not touch as it is now */
export function applyDraft(c: SurgicalCase, draft: CaseDraft): SurgicalCase {
  const saved = new Map(photosOf(c.images).map((img) => [img.id, img.imageUrl]))
  const images = mapPhotos(draft.fields.images, (img) => {
    const imageUrl = img.imageUrl || saved.get(img.id)
    return imageUrl ? [{ ...img, imageUrl }] : []
  })
  return { ...c, ...draft.fields, images }
}

/** Going on with the draft leaves out photos: added ones that did not fit, or ones since gone from the case */
export function draftLostPhotos(c: SurgicalCase | undefined, draft: CaseDraft): boolean {
  const saved = new Set(photosOf(c?.images ?? {}).map((img) => img.id))
  return draft.photosDropped || photosOf(draft.fields.images).some((img) => !img.imageUrl && !saved.has(img.id))
}
