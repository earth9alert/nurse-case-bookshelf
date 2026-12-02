import type { RecentCase } from '../hooks/useRecentCases'
import type { SurgicalCase } from '../types/case'
import { Icon } from './Icon'

interface RecentCasesPanelProps {
  recentCases: RecentCase[]
  allCases: SurgicalCase[]
  /** Case already offered as "continue reading" elsewhere, so it isn't listed twice */
  excludeId?: string
  onSelectCase: (c: SurgicalCase) => void
  onClearRecent: () => void
}

export function RecentCasesPanel({
  recentCases,
  allCases,
  excludeId,
  onSelectCase,
  onClearRecent,
}: RecentCasesPanelProps) {
  // Only cases that still exist, with their current title (they may have been renamed or deleted)
  const byId = new Map(allCases.map((c) => [c.id, c]))
  const entries = recentCases.flatMap((r) => {
    const found = byId.get(r.id)
    return found && found.id !== excludeId ? [{ recent: r, surgicalCase: found }] : []
  })
  if (entries.length === 0) return null

  return (
    <section className="recent-cases">
      <div className="recent-cases__header">
        <h3><Icon name="bookOpen" size={19} /> เคสที่เปิดล่าสุด</h3>
        <button
          type="button"
          className="btn-clear-recent"
          onClick={onClearRecent}
          title="ล้างประวัติ"
        >
          <Icon name="x" size={16} />
        </button>
      </div>
      <ul className="recent-cases__list">
        {entries.map(({ recent: r, surgicalCase }) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onSelectCase(surgicalCase)}
              className="recent-cases__item"
            >
              <span className="recent-cases__title">{surgicalCase.title}</span>
              <span className="recent-cases__time">
                {formatTimeAgo(r.openedAt)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function formatTimeAgo(iso: string): string {
  try {
    const date = new Date(iso)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffMins < 1) return 'เมื่อสักครู่'
    if (diffMins < 60) return `${diffMins} นาทีที่แล้ว`
    if (diffHours < 24) return `${diffHours} ชั่วโมงที่แล้ว`
    if (diffDays < 7) return `${diffDays} วันที่แล้ว`

    return date.toLocaleDateString('th-TH')
  } catch {
    return 'ไม่ทราบ'
  }
}
