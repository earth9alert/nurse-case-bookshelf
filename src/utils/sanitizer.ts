import DOMPurify from 'dompurify'

// Tags the editor and the reader may produce: inline formatting, highlights (span with a
// background-color), subheadings and lists.
const RICH_TAGS = ['p', 'div', 'br', 'strong', 'b', 'u', 'span', 'mark', 'h3', 'h4', 'ul', 'ol', 'li']

const purifyConfig = {
  ALLOWED_TAGS: RICH_TAGS,
  ALLOWED_ATTR: ['style', 'start'],
  KEEP_CONTENT: true,
  RETURN_TRUSTED_TYPE: false,
}

/**
 * Sanitize HTML content from rich text editor
 * Removes dangerous tags, scripts, and malicious attributes
 */
export function sanitizeHtml(dirty: string): string {
  if (!dirty || typeof dirty !== 'string') return ''
  return DOMPurify.sanitize(dirty, purifyConfig) as string
}

/** Sanitize content for display (same allow-list as the editor) */
export function sanitizeForDisplay(dirty: string): string {
  return sanitizeHtml(dirty)
}

export function isHtmlContent(content: string): boolean {
  return /<[a-z][\s\S]*>/i.test(content)
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Legacy plain-text sections → one block per line, so block tools (subheading, lists) work per line */
export function plainTextToHtml(text: string): string {
  return text
    .split('\n')
    .map((line) => (line.trim() ? `<div>${escapeHtml(line)}</div>` : '<div><br></div>'))
    .join('')
}
