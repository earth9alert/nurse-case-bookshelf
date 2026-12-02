import type { CSSProperties } from 'react'
import type { SurgicalCase } from '../types/case'
import { TOTAL_SECTIONS } from '../utils/readProgress'

interface BookSpineProps {
  surgicalCase: SurgicalCase
  /** Sections read so far; a ribbon bookmark appears once the whole case is read */
  readCount?: number
  onClick: () => void
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('th-TH', {
      year: '2-digit',
      month: 'short',
      day: 'numeric',
    })
  } catch {
    return ''
  }
}

export function BookSpine({ surgicalCase, readCount = 0, onClick }: BookSpineProps) {
  const dateStr = formatDate(surgicalCase.updatedAt)
  const totalImages = Object.values(surgicalCase.images).reduce(
    (sum, arr) => sum + (arr?.length ?? 0), 0
  )

  return (
    <button
      type="button"
      className="book-spine"
      style={{ '--book-color': surgicalCase.color } as CSSProperties}
      onClick={onClick}
      aria-label={`เปิดเคส ${surgicalCase.title} — อัปเดต ${dateStr}${readCount >= TOTAL_SECTIONS ? ' — อ่านครบแล้ว' : readCount > 0 ? ` — อ่านแล้ว ${readCount}/${TOTAL_SECTIONS}` : ''}`}
      title={`อัปเดตล่าสุด: ${dateStr}`}
    >
      <span className="book-spine__title">{surgicalCase.title}</span>
      <span className="book-spine__subtitle">{surgicalCase.subtitle}</span>
      {totalImages > 0 && (
        <span className="book-spine__img-badge" aria-hidden="true">
          {totalImages} รูป
        </span>
      )}
      <span className="book-spine__date" aria-hidden="true">{dateStr}</span>
      {readCount >= TOTAL_SECTIONS && <span className="book-spine__ribbon" aria-hidden="true" />}
      {readCount > 0 && readCount < TOTAL_SECTIONS && (
        <span className="book-spine__progress" aria-hidden="true">
          <span style={{ height: `${(readCount / TOTAL_SECTIONS) * 100}%` }} />
        </span>
      )}
    </button>
  )
}
