import { useMemo, useState } from 'react'
import { Icon } from './Icon'

export interface CaseOption {
  id: string
  title: string
  subtitle: string
  color: string
}

const norm = (s: string) => s.toLowerCase().trim()

/** Cases scrubbed in (or planned) on a day: chips of the chosen ones and a search to add more */
export function DayCasesPicker({ cases, selected, planned = false, isToday = false, heading, onChange, onOpenCase }: {
  cases: CaseOption[]
  selected: string[]
  /** The day is still ahead: the cases are a plan to read up on */
  planned?: boolean
  isToday?: boolean
  /** Title and hint when used outside the day sheet (e.g. linking an instrument set) */
  heading?: { title: string; hint: string }
  onChange: (ids: string[]) => void
  onOpenCase?: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const byId = useMemo(() => new Map(cases.map((c) => [c.id, c])), [cases])
  const results = useMemo(() => {
    const q = norm(query)
    if (!q) return []
    return cases
      .filter((c) => !selected.includes(c.id) && (norm(c.title).includes(q) || norm(c.subtitle).includes(q)))
      .slice(0, 6)
  }, [cases, query, selected])

  return (
    <div className="day-extra day-cases">
      <span className="day-extra__title">
        <strong>{heading?.title ?? (planned ? 'เคสที่จะเข้า' : isToday ? 'เคสที่เข้าวันนี้' : 'เคสที่เข้า')}</strong>
        <small>{heading?.hint ?? (planned ? 'ใส่ไว้ แล้วหน้าแรกจะชวนอ่านทบทวนก่อนวันนั้น' : 'นับให้ว่าเคยเข้าเคสไหนมากี่ครั้ง')}</small>
      </span>
      {selected.length > 0 && (
        <ul className="day-cases__chips">
          {selected.map((id) => {
            const c = byId.get(id)
            return (
              <li key={id} style={{ '--case-color': c?.color ?? '#888' } as React.CSSProperties}>
                {c && onOpenCase ? (
                  <button type="button" className="day-cases__open" onClick={() => onOpenCase(id)}>{c.title}</button>
                ) : (
                  <span>{c?.title ?? 'เคสที่ถูกลบไปแล้ว'}</span>
                )}
                <button type="button" className="day-cases__remove" onClick={() => onChange(selected.filter((x) => x !== id))} aria-label={`เอา ${c?.title ?? 'เคสนี้'} ออก`}>
                  <Icon name="x" size={14} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <label className="day-cases__search">
        <Icon name="search" size={16} />
        <input
          type="text"
          value={query}
          placeholder={cases.length ? 'พิมพ์ชื่อเคสเพื่อเพิ่ม' : 'ยังไม่มีเคสในห้องสมุด'}
          disabled={cases.length === 0}
          enterKeyHint="search"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) {
              onChange([...selected, results[0].id])
              setQuery('')
            }
          }}
          aria-label="ค้นหาเคสเพื่อเพิ่ม"
        />
      </label>
      {results.length > 0 && (
        <ul className="day-cases__results">
          {results.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  onChange([...selected, c.id])
                  setQuery('')
                }}
              >
                <span className="day-cases__dot" style={{ background: c.color }} aria-hidden="true" />
                <span>
                  <strong>{c.title}</strong>
                  {c.subtitle && <small>{c.subtitle}</small>}
                </span>
                <Icon name="plus" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.trim() && results.length === 0 && <p className="day-extra__note">ไม่พบเคสที่ชื่อตรงกัน</p>}
    </div>
  )
}
