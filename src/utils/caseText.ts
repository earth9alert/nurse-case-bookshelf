import { isHtmlContent, sanitizeHtml } from './sanitizer'

const BLOCK_TAGS = new Set(['P', 'DIV', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'BR'])

function parse(html: string): HTMLElement {
  const doc = new DOMParser().parseFromString(`<body>${sanitizeHtml(html)}</body>`, 'text/html')
  return doc.body
}

/** Visible text of a section, one entry per line/paragraph/list item (plain text or rich HTML) */
export function sectionLines(content: string): string[] {
  if (!content.trim()) return []
  if (!isHtmlContent(content)) {
    return content.split('\n').map((l) => l.replace(/^\s*[-•·*]\s+/, '').trim()).filter(Boolean)
  }
  const lines: string[] = []
  let current = ''
  const flush = () => {
    const t = current.replace(/\s+/g, ' ').trim()
    if (t) lines.push(t)
    current = ''
  }
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      current += node.textContent ?? ''
      return
    }
    if (!(node instanceof HTMLElement)) return
    const isBlock = BLOCK_TAGS.has(node.tagName)
    if (isBlock) flush()
    node.childNodes.forEach(walk)
    if (isBlock) flush()
  }
  parse(content).childNodes.forEach(walk)
  flush()
  return lines
}

export interface HighlightCloze {
  /** The whole line, with the highlighted words replaced by a blank */
  prompt: string
  /** The highlighted words */
  answer: string
}

function isHighlight(el: Element): boolean {
  if (el.tagName !== 'SPAN' && el.tagName !== 'MARK') return false
  const bg = (el as HTMLElement).style.backgroundColor
  return el.tagName === 'MARK' || (Boolean(bg) && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)')
}

/** Highlighted words in a section, each with the line it sits in (for fill-in-the-blank cards) */
export function highlightClozes(content: string): HighlightCloze[] {
  if (!isHtmlContent(content)) return []
  const body = parse(content)
  const result: HighlightCloze[] = []
  const seen = new Set<string>()
  body.querySelectorAll('span, mark').forEach((el) => {
    if (!isHighlight(el)) return
    // Use the outermost highlight only
    if (el.parentElement && el.parentElement.closest('span, mark') && isHighlight(el.parentElement.closest('span, mark')!)) return
    const answer = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
    if (answer.length < 2 || answer.length > 80 || seen.has(answer)) return
    let block: Element | null = el.parentElement
    while (block && block !== body && !BLOCK_TAGS.has(block.tagName)) block = block.parentElement
    const container = block ?? body
    const marker = '\u0000'
    const original = el.textContent
    el.textContent = marker
    const line = (container.textContent ?? '').replace(/\s+/g, ' ').trim()
    el.textContent = original
    if (!line.includes(marker)) return
    const prompt = line.replace(marker, ' ______ ').replace(/\s+/g, ' ').trim()
    // A blank with nothing around it is not a useful question
    if (prompt.replace('______', '').trim().length < 4) return
    seen.add(answer)
    result.push({ prompt, answer })
  })
  return result
}
