/** Search over everything in the app: words in any order, all of them needed */

export type SearchKind = 'tool' | 'room' | 'case' | 'surgeon' | 'instruments' | 'suture' | 'position' | 'table' | 'anatomy' | 'handover' | 'experience'

export interface SearchField {
  /** Name of the part, e.g. "ขั้นตอน" */
  label: string
  text: string
  /** What to open when this is the part that matched */
  target?: string
}

export interface SearchDoc {
  kind: SearchKind
  id: string
  title: string
  subtitle: string
  /** Other names it should be found by; never shown */
  words: string
  fields: SearchField[]
}

export interface SearchHit {
  doc: SearchDoc
  score: number
  /** Labels of the parts that matched */
  matched: string[]
  /** The text around the match, or '' when the name alone matched */
  snippet: string
  target?: string
}

const ENTITIES: Record<string, string> = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }

/** Visible text of a section: markup removed (a highlight may split a word), entities decoded */
export function plainText(html: string): string {
  if (!html.includes('<') && !html.includes('&')) return html
  return html
    .replace(/<\/?(p|div|br|li|ul|ol|h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (m) => ENTITIES[m] ?? m)
}

/** One spelling for the same Thai: เเ typed as two เ, and ำ typed as its two halves. Single spaces */
export const cleanText = (s: string) =>
  s.normalize('NFC')
    .replace(/เเ/g, 'แ')
    .replace(/\u0e4d([\u0e48-\u0e4b]?)\u0e32/g, '$1\u0e33')
    .replace(/[\u200b\u200c\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

export const normalizeText = (s: string) => cleanText(s).toLowerCase()

export const queryWords = (q: string): string[] => [...new Set(normalizeText(q).split(' ').filter(Boolean))]

export function matchesWords(text: string, words: string[]): boolean {
  const t = normalizeText(text)
  return words.every((w) => t.includes(w))
}

/** A searchable item, with its text tidied once */
export const searchDoc = (d: Pick<SearchDoc, 'kind' | 'id' | 'title' | 'fields'> & Partial<SearchDoc>): SearchDoc => ({
  kind: d.kind,
  id: d.id,
  title: cleanText(d.title),
  subtitle: cleanText(d.subtitle ?? ''),
  words: cleanText(d.words ?? ''),
  fields: d.fields.map((f) => ({ ...f, text: cleanText(f.text) })).filter((f) => f.text),
})

const BEFORE = 30
const AFTER = 90
const isMark = (c: string | undefined) => c !== undefined && /\p{M}/u.test(c)

/** The words around the first match in a text */
function snippetOf(text: string, words: string[]): string {
  const lower = text.toLowerCase()
  const at = Math.min(...words.map((w) => lower.indexOf(w)).filter((i) => i >= 0))
  if (!Number.isFinite(at)) return ''
  let from = Math.max(0, at - BEFORE)
  let to = Math.min(text.length, at + AFTER)
  // Start and end at a space when one is near, and never between a letter and its marks
  if (from > 0) {
    const space = text.indexOf(' ', from)
    if (space >= 0 && space < at) from = space + 1
    while (from > 0 && isMark(text[from])) from--
  }
  if (to < text.length) {
    const space = text.lastIndexOf(' ', to)
    if (space > at + AFTER / 2) to = space
    while (to < text.length && isMark(text[to])) to++
  }
  return `${from > 0 ? '…' : ''}${text.slice(from, to).trim()}${to < text.length ? '…' : ''}`
}

/** Found at the start of a word. Thai has no spaces between words, so there anywhere will do */
function startsWord(text: string, w: string): boolean {
  if (!/^[a-z0-9]/.test(w)) return text.includes(w)
  for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) if (i === 0 || !/[a-z0-9]/.test(text[i - 1])) return true
  return false
}

/** Items holding every word of the query, best first */
export function searchDocs(docs: SearchDoc[], query: string): SearchHit[] {
  const words = queryWords(query)
  if (!words.length) return []
  const phrase = normalizeText(query)
  const hits: SearchHit[] = []
  for (const doc of docs) {
    const title = doc.title.toLowerCase()
    const names = `${doc.subtitle} ${doc.words}`.toLowerCase()
    const fields = doc.fields.map((field) => {
      const text = field.text.toLowerCase()
      return { field, text, found: words.filter((w) => text.includes(w)) }
    })
    let score = 0
    let byName = true
    let missing = false
    for (const w of words) {
      if (startsWord(title, w)) score += 3
      else if (startsWord(names, w)) score += 2
      else if (fields.some((f) => startsWord(f.text, w))) {
        score += 1
        byName = false
      } else if (title.includes(w) || names.includes(w)) score += 1
      else if (fields.some((f) => f.found.includes(w))) {
        score += 0.5
        byName = false
      } else {
        missing = true
        break
      }
    }
    if (missing) continue
    score /= words.length
    if (title === phrase) score += 3
    else if (title.startsWith(phrase)) score += 2
    else if (title.includes(phrase)) score += 1

    const most = Math.max(0, ...fields.map((f) => f.found.length))
    const best = most > 0 ? fields.filter((f) => f.found.length === most) : []
    hits.push({
      doc,
      score,
      matched: [...new Set(best.map((f) => f.field.label))],
      snippet: best.length ? snippetOf(best[0].field.text, best[0].found) : '',
      ...(!byName && best[0]?.field.target ? { target: best[0].field.target } : {}),
    })
  }
  return hits.sort((a, b) => b.score - a.score)
}

/** The text cut into parts, with those that match marked */
export function highlight(text: string, words: string[]): { text: string; hit: boolean }[] {
  const lower = text.toLowerCase()
  const on = new Array<boolean>(text.length).fill(false)
  if (lower.length === text.length) {
    for (const w of words) {
      for (let i = lower.indexOf(w); i >= 0; i = lower.indexOf(w, i + 1)) on.fill(true, i, i + w.length)
    }
    // A Thai vowel or tone mark goes with its letter
    for (let i = 1; i < text.length; i++) if (isMark(text[i])) on[i] = on[i - 1]
  }
  const parts: { text: string; hit: boolean }[] = []
  for (let i = 0; i < text.length; i++) {
    const last = parts[parts.length - 1]
    if (last && last.hit === on[i]) last.text += text[i]
    else parts.push({ text: text[i], hit: on[i] })
  }
  return parts
}
