/**
 * Her own notes on the anatomy page, e.g. how each endoscopist likes the abdomen pressed.
 * A personal document (user_docs 'anatomy-notes'): only her account sees it.
 */
export const ANATOMY_NOTES_STORAGE_KEY = 'nurse-bookshelf-anatomy-notes'
export const ANATOMY_NOTES_DOC_KEY = 'anatomy-notes'

export const MAX_NOTE = 2000

export interface AnatomyNotes {
  /** Keyed by structure id, or `scenario:<id>` for a looping scenario */
  notes: Record<string, string>
  /** 2: the appendiceal orifice has its own note (it shared 'appendix' with the appendix before) */
  v: 2
}

export const EMPTY_NOTES: AnatomyNotes = { notes: {}, v: 2 }

export function parseAnatomyNotes(raw: unknown): AnatomyNotes {
  if (!raw || typeof raw !== 'object') return EMPTY_NOTES
  const src = (raw as Record<string, unknown>).notes
  if (!src || typeof src !== 'object') return EMPTY_NOTES
  const notes: Record<string, string> = {}
  for (const [k, v] of Object.entries(src as Record<string, unknown>)) {
    if (typeof v === 'string' && v.trim() && k.length <= 80) notes[k] = v.slice(0, MAX_NOTE)
  }
  // Nobody can tell which of the two an old note was about, so both show it
  if ((raw as Record<string, unknown>).v !== 2 && notes.appendix && !notes['appendix-orifice']) notes['appendix-orifice'] = notes.appendix
  return { notes, v: 2 }
}

/** The document with one note changed; an empty note is removed */
export function withNote(doc: AnatomyNotes, key: string, text: string): AnatomyNotes {
  const notes = { ...doc.notes }
  const value = text.slice(0, MAX_NOTE)
  if (value.trim()) notes[key] = value
  else delete notes[key]
  return { notes, v: 2 }
}
