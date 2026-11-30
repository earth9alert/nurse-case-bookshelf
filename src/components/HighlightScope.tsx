import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { sanitizeHtml } from '../utils/sanitizer'

/** Same colors as the editor's highlighter, so both kinds of highlight look alike */
const READING_HIGHLIGHT_COLORS = [
  { color: '#fff176', label: 'เหลือง' },
  { color: '#b9f6ca', label: 'เขียว' },
  { color: '#ffd6e0', label: 'ชมพู' },
  { color: '#bbdefb', label: 'ฟ้า' },
]

interface ToolbarState {
  top: number
  left: number
  below: boolean
  hasHighlight: boolean
}

function isHighlightSpan(node: Node | null): node is HTMLElement {
  if (!(node instanceof HTMLElement) || node.tagName !== 'SPAN') return false
  const bg = node.style.backgroundColor
  return Boolean(bg) && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)'
}

function highlightSpansIn(root: HTMLElement, range: Range): HTMLElement[] {
  const spans = new Set<HTMLElement>()
  for (const el of root.querySelectorAll('span')) {
    if (isHighlightSpan(el) && range.intersectsNode(el)) spans.add(el)
  }
  // Selection entirely inside one highlight
  let node: Node | null = range.commonAncestorContainer
  while (node && node !== root) {
    if (isHighlightSpan(node)) spans.add(node)
    node = node.parentNode
  }
  return [...spans]
}

/** Wrap every selected piece of text in <span style="background-color:…"> */
function applyHighlight(root: HTMLElement, range: Range, color: string) {
  const nodes: Text[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (range.intersectsNode(n) && n.nodeValue?.trim()) nodes.push(n as Text)
  }
  for (const original of nodes) {
    let node = original
    const start = node === range.startContainer ? range.startOffset : 0
    const end = node === range.endContainer ? range.endOffset : node.length
    if (start >= end) continue
    if (end < node.length) node.splitText(end)
    if (start > 0) node = node.splitText(start)
    const parent = node.parentNode
    if (!parent) continue
    // Re-color an existing highlight instead of nesting another one inside it
    if (isHighlightSpan(parent) && parent.childNodes.length === 1) {
      parent.style.backgroundColor = color
      continue
    }
    const span = document.createElement('span')
    span.style.backgroundColor = color
    parent.insertBefore(span, node)
    span.appendChild(node)
  }
}

function removeHighlights(root: HTMLElement, range: Range) {
  for (const span of highlightSpansIn(root, range)) {
    span.replaceWith(...span.childNodes)
  }
  root.normalize()
}

/**
 * Lets the reader highlight text while reading: select words, then pick a color.
 * The rendered content (children) is edited in place and saved back as sanitized HTML.
 */
export function HighlightScope({ children, onSave }: { children: ReactNode; onSave?: (html: string) => void }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const rangeRef = useRef<Range | null>(null)
  const hideTimer = useRef<number | undefined>(undefined)
  const [toolbar, setToolbar] = useState<ToolbarState | null>(null)

  const update = useCallback(() => {
    const root = rootRef.current
    const sel = window.getSelection()
    const range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null
    if (!root || !range || range.collapsed || !root.contains(range.commonAncestorContainer)) {
      // Delay hiding: on touch devices the selection can blink while a toolbar button is tapped
      window.clearTimeout(hideTimer.current)
      hideTimer.current = window.setTimeout(() => {
        rangeRef.current = null
        setToolbar(null)
      }, 200)
      return
    }
    window.clearTimeout(hideTimer.current)
    if (!range.toString().trim()) return
    rangeRef.current = range.cloneRange()
    const rect = range.getBoundingClientRect()
    // Below the selection by default: iPad/iPhone show their own copy menu above it
    const below = rect.bottom + 64 < window.innerHeight
    const half = Math.min(150, window.innerWidth / 2 - 8)
    setToolbar({
      top: below ? rect.bottom + 10 : rect.top - 54,
      left: Math.min(window.innerWidth - half, Math.max(half, rect.left + rect.width / 2)),
      below,
      hasHighlight: highlightSpansIn(root, range).length > 0,
    })
  }, [])

  useEffect(() => {
    if (!onSave) return
    document.addEventListener('selectionchange', update)
    window.addEventListener('scroll', update, true)
    return () => {
      document.removeEventListener('selectionchange', update)
      window.removeEventListener('scroll', update, true)
      window.clearTimeout(hideTimer.current)
    }
  }, [onSave, update])

  const commit = (mutate: (root: HTMLElement, range: Range) => void) => {
    const root = rootRef.current
    const range = rangeRef.current
    if (!root || !range || !onSave) return
    // The rendered block is the only child; save its inner markup
    const block = root.firstElementChild as HTMLElement | null
    if (!block) return
    mutate(block, range)
    window.getSelection()?.removeAllRanges()
    rangeRef.current = null
    setToolbar(null)
    onSave(sanitizeHtml(block.innerHTML))
  }

  return (
    <div ref={rootRef} className="highlight-scope">
      {children}
      {toolbar && onSave && createPortal(
        <div
          className={`highlight-toolbar${toolbar.below ? ' is-below' : ''}`}
          style={{ top: toolbar.top, left: toolbar.left }}
          role="toolbar"
          aria-label="ไฮไลต์ข้อความที่เลือก"
          // Keep the text selection when a button is pressed
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
        >
          <span className="highlight-toolbar__label">ไฮไลต์</span>
          {READING_HIGHLIGHT_COLORS.map(({ color, label }) => (
            <button
              key={color}
              type="button"
              className="highlight-toolbar__swatch"
              style={{ background: color }}
              aria-label={`ไฮไลต์สี${label}`}
              title={`ไฮไลต์สี${label}`}
              onPointerDown={(e) => {
                e.preventDefault()
                commit((block, range) => applyHighlight(block, range, color))
              }}
            />
          ))}
          {toolbar.hasHighlight && (
            <button
              type="button"
              className="highlight-toolbar__clear"
              aria-label="ลบไฮไลต์"
              title="ลบไฮไลต์"
              onPointerDown={(e) => {
                e.preventDefault()
                commit(removeHighlights)
              }}
            >
              ลบ
            </button>
          )}
        </div>,
        document.body,
      )}
    </div>
  )
}
