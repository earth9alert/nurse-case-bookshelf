import type { Equipment, SectionImages, SurgicalCase } from '../types/case'

/**
 * What is being typed in the case editor, kept on this device until it is saved or thrown away:
 * the phone's Back button, a call or the app being closed no longer loses it.
 */
export const CASE_DRAFTS_KEY = 'nurse-bookshelf-case-drafts'

/** Key of the draft of a case that has not been saved yet */
export const NEW_CASE = 'new'

export const MAX_DRAFTS = 5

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
  fields: DraftFields
  /** Photos not uploaded yet did not fit on the device and are not in the draft */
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
  const text = JSON.stringify([...TEXT_FIELDS.map((f) => fields[f]), fields.equipment.store, fields.equipment.room, fields.equipment.basket, images])
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0
  return `${text.length}-${h.toString(36)}`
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

/** Without photos still held as data on the device (the ones already uploaded are only links) */
function withoutLocalPhotos(images: SectionImages): SectionImages {
  return Object.fromEntries(
    Object.entries(images).map(([key, list]) => [key, (list ?? []).filter((img) => !img.imageUrl.startsWith('data:'))]),
  )
}

/** Keep the draft; the text alone if the photos do not fit. Null when even that does not */
export function saveDraft(key: string, fields: DraftFields, base: string, now = new Date()): CaseDraft | null {
  const draft: CaseDraft = { key, savedAt: now.toISOString(), base, fields, photosDropped: false }
  const others = listDrafts().filter((d) => d.key !== key).slice(0, MAX_DRAFTS - 1)
  if (write([draft, ...others])) return draft
  const textOnly = { ...draft, fields: { ...fields, images: withoutLocalPhotos(fields.images) }, photosDropped: true }
  return write([textOnly, ...others]) ? textOnly : null
}

export function clearDraft(key: string): void {
  const all = listDrafts()
  if (all.some((d) => d.key === key)) write(all.filter((d) => d.key !== key))
}

/** The case as the draft left it, with everything the editor does not touch as it is now */
export const applyDraft = (c: SurgicalCase, draft: CaseDraft): SurgicalCase => ({ ...c, ...draft.fields })
