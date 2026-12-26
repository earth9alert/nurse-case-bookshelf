import { MAX_NOTE } from './anatomyNotes'

/**
 * Her own notes on each surgical position, e.g. which pads each surgeon wants.
 * A personal document (user_docs 'position-notes'): only her account sees it.
 */
export const POSITION_NOTES_STORAGE_KEY = 'nurse-bookshelf-position-notes'
export const POSITION_NOTES_DOC_KEY = 'position-notes'

export interface PositionNotes {
  /** Keyed by position id */
  notes: Record<string, string>
}

export function parsePositionNotes(raw: unknown): PositionNotes {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>).notes : null
  if (!src || typeof src !== 'object') return { notes: {} }
  return {
    notes: Object.fromEntries(Object.entries(src as Record<string, unknown>)
      .filter((e): e is [string, string] => typeof e[1] === 'string' && !!e[1].trim() && e[0].length <= 80)
      .map(([k, v]) => [k, v.slice(0, MAX_NOTE)])),
  }
}

/** The document with one note changed; an empty note is removed */
export function withPositionNote(doc: PositionNotes, id: string, text: string): PositionNotes {
  const notes = { ...doc.notes }
  if (text.trim()) notes[id] = text.slice(0, MAX_NOTE)
  else delete notes[id]
  return { notes }
}
