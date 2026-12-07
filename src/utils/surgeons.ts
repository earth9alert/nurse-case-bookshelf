/** Notes on what each surgeon prefers (gloves, sutures, habits) */

export const SURGEONS_STORAGE_KEY = 'nurse-bookshelf-surgeons'
export const SURGEONS_DOC_KEY = 'surgeons'

export interface SurgeonNote {
  id: string
  name: string
  /** Specialty or ward, e.g. Ortho */
  specialty: string
  gloves: string
  sutures: string
  /** Habits, likes and dislikes, free text */
  notes: string
  updatedAt: string
}

const FIELDS = ['name', 'specialty', 'gloves', 'sutures', 'notes'] as const
const MAX: Record<(typeof FIELDS)[number], number> = { name: 100, specialty: 100, gloves: 100, sutures: 300, notes: 3000 }

export function parseSurgeons(raw: unknown): SurgeonNote[] {
  const list = Array.isArray(raw) ? raw : []
  const out: SurgeonNote[] = []
  const seen = new Set<string>()
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    if (typeof r.id !== 'string' || !r.id || seen.has(r.id)) continue
    seen.add(r.id)
    const note = { id: r.id, updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : '' } as SurgeonNote
    for (const f of FIELDS) note[f] = typeof r[f] === 'string' ? (r[f] as string).slice(0, MAX[f]) : ''
    out.push(note)
  }
  return out.slice(0, 500)
}

export function newSurgeon(): SurgeonNote {
  const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `s-${Date.now()}-${Math.random().toString(36).slice(2)}`
  return { id, name: '', specialty: '', gloves: '', sutures: '', notes: '', updatedAt: new Date().toISOString() }
}

export function matchesSurgeon(s: SurgeonNote, query: string): boolean {
  const q = query.toLowerCase().trim()
  if (!q) return true
  return FIELDS.some((f) => s[f].toLowerCase().includes(q))
}
