import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './Icon'
import { ToolArt } from './ToolArt'
import { DocSyncStatus } from './DocSyncStatus'
import type { CloudDocStatus } from '../hooks/useCloudDoc'
import type { CaseOption } from './DayCasesPicker'
import { dayKey, type ExtrasMap } from '../utils/shifts'
import { keyDate } from '../utils/license'
import { copyText } from '../utils/copyText'
import {
  MAX_ENTRIES, ROLES, byDateDesc, countRoles, newEntry, rosterKey, summaryText, tallyProcedures,
  type ExperienceDoc, type ExperienceRole,
} from '../utils/experience'

const MAX_SUGGESTIONS = 4
const PAGE = 30

const dayLabel = (key: string) => keyDate(key).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' })
const shortDay = (key: string) => keyDate(key).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })
const monthLabel = (key: string) => keyDate(`${key.slice(0, 7)}-01`).toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })

/** Which operations she has been part of, and how many times in each role */
export function ExperienceLog({ doc, status, onChange, caseOptions, extras, onOpenCase, initialEntryId }: {
  doc: ExperienceDoc
  status: CloudDocStatus
  onChange: (fn: (prev: ExperienceDoc) => ExperienceDoc) => void
  caseOptions: CaseOption[]
  extras: ExtrasMap
  onOpenCase: (id: string) => void
  /** Entry to show on arrival (from a search result) */
  initialEntryId?: string
}) {
  const today = dayKey(new Date())
  const thisYear = Number(today.slice(0, 4))
  const [year, setYear] = useState(() => {
    const entry = doc.entries.find((e) => e.id === initialEntryId)
    return entry ? Number(entry.date.slice(0, 4)) : thisYear
  })
  const [draft, setDraft] = useState({ date: today, procedure: '', role: 'scrub' as ExperienceRole, note: '' })
  const [shown, setShown] = useState(PAGE)
  const entryRef = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (initialEntryId) entryRef.current?.scrollIntoView({ block: 'center' })
  }, [initialEntryId])
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const titleOf = useMemo(() => new Map(caseOptions.map((c) => [c.id, c.title])), [caseOptions])
  const yearEntries = useMemo(
    () => doc.entries.filter((e) => e.date.startsWith(`${year}-`)).sort(byDateDesc),
    [doc.entries, year],
  )
  const roles = countRoles(yearEntries)
  const tally = useMemo(() => tallyProcedures(yearEntries), [yearEntries])
  const years = useMemo(() => {
    const set = new Set(doc.entries.map((e) => Number(e.date.slice(0, 4))))
    set.add(thisYear)
    return [...set].sort((a, b) => a - b)
  }, [doc.entries, thisYear])

  /** Names she has typed before and the cases on the shelf, for the procedure box */
  const procedureNames = useMemo(() => {
    const names = new Set<string>()
    for (const e of doc.entries) names.add(e.procedure)
    for (const c of caseOptions) names.add(c.title)
    return [...names].slice(0, 300)
  }, [doc.entries, caseOptions])

  /** Cases on the roster in the past that are not in the log yet */
  const suggestions = useMemo(() => {
    const logged = new Set(doc.entries.filter((e) => e.caseId).map((e) => rosterKey(e.date, e.caseId)))
    const skipped = new Set(doc.skipped)
    const out: { date: string; caseId: string; title: string }[] = []
    for (const [date, ex] of Object.entries(extras)) {
      if (date > today || !ex.cases) continue
      for (const id of ex.cases) {
        const key = rosterKey(date, id)
        const title = titleOf.get(id)
        if (title && !logged.has(key) && !skipped.has(key)) out.push({ date, caseId: id, title })
      }
    }
    return out.sort((a, b) => b.date.localeCompare(a.date))
  }, [doc.entries, doc.skipped, extras, titleOf, today])

  const full = doc.entries.length >= MAX_ENTRIES
  const canAdd = !full && draft.procedure.trim().length > 0 && draft.date <= today

  const add = () => {
    if (!canAdd) return
    const procedure = draft.procedure.trim().slice(0, 150)
    const fromShelf = caseOptions.find((c) => c.title === procedure)
    onChange((prev) => ({
      ...prev,
      entries: [...prev.entries, newEntry({ date: draft.date, procedure, caseId: fromShelf?.id ?? '', role: draft.role, note: draft.note.trim().slice(0, 500) })],
    }))
    setDraft((d) => ({ ...d, procedure: '', note: '' }))
    setYear(Number(draft.date.slice(0, 4)))
  }

  const logSuggestion = (s: { date: string; caseId: string; title: string }, role: ExperienceRole) =>
    onChange((prev) => ({ ...prev, entries: [...prev.entries, newEntry({ date: s.date, procedure: s.title, caseId: s.caseId, role, note: '' })] }))

  const skip = (s: { date: string; caseId: string }) =>
    onChange((prev) => ({ ...prev, skipped: [...prev.skipped, rosterKey(s.date, s.caseId)] }))

  const remove = (id: string) => {
    if (confirmDelete !== id) {
      setConfirmDelete(id)
      return
    }
    onChange((prev) => ({ ...prev, entries: prev.entries.filter((e) => e.id !== id) }))
    setConfirmDelete(null)
  }

  const copySummary = async () => {
    if (await copyText(summaryText(`ปี ${year + 543}`, yearEntries))) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    }
  }

  // As many as asked for, and at least down to the entry she came for
  const visible = yearEntries.slice(0, Math.max(shown, yearEntries.findIndex((e) => e.id === initialEntryId) + 1))
  const top = tally[0]?.total ?? 0

  return (
    <main className="app-main shifts xp" id="main">
      <section className="shifts__card xp__hero">
        <div className="xp__year">
          <button type="button" className="xp__year-btn" aria-label="ปีก่อน" disabled={year <= years[0]} onClick={() => setYear((y) => y - 1)}>
            <Icon name="arrowLeft" size={18} />
          </button>
          <span>ปี {year + 543}</span>
          <button type="button" className="xp__year-btn" aria-label="ปีถัดไป" disabled={year >= thisYear} onClick={() => setYear((y) => y + 1)}>
            <Icon name="arrowRight" size={18} />
          </button>
        </div>
        <p className="xp__total"><strong>{yearEntries.length}</strong> เคส</p>
        <ul className="xp__roles">
          {ROLES.map((r) => (
            <li key={r.id} className={roles[r.id] ? '' : 'is-zero'}>
              <b>{roles[r.id]}</b> {r.label}
            </li>
          ))}
        </ul>
        <DocSyncStatus status={status} />
      </section>

      {suggestions.length > 0 && (
        <section className="shifts__panel xp__suggest">
          <h2>เคสในตารางเวรที่ยังไม่ได้บันทึก ({suggestions.length})</h2>
          <ul>
            {suggestions.slice(0, MAX_SUGGESTIONS).map((s) => (
              <li key={rosterKey(s.date, s.caseId)}>
                <span className="xp__suggest-name">
                  <strong>{s.title}</strong>
                  <small>{dayLabel(s.date)}</small>
                </span>
                <span className="xp__suggest-actions">
                  <button type="button" onClick={() => logSuggestion(s, 'scrub')}>Scrub</button>
                  <button type="button" onClick={() => logSuggestion(s, 'circulate')}>Circ</button>
                  <button type="button" className="xp__skip" aria-label={`ไม่บันทึก ${s.title}`} onClick={() => skip(s)}>
                    <Icon name="x" size={16} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <form
        className="shifts__panel xp__form"
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <h2>บันทึกเคสที่เข้า</h2>
        <label>
          <span>หัตถการ</span>
          <input
            type="text"
            list="xp-procedures"
            value={draft.procedure}
            maxLength={150}
            placeholder="เช่น Lap chole"
            onChange={(e) => setDraft((d) => ({ ...d, procedure: e.target.value }))}
          />
          <datalist id="xp-procedures">
            {procedureNames.map((n) => <option key={n} value={n} />)}
          </datalist>
        </label>
        <div className="xp__form-row">
          <label>
            <span>วันที่</span>
            <input type="date" value={draft.date} max={today} onChange={(e) => setDraft((d) => ({ ...d, date: e.target.value || today }))} />
          </label>
          <fieldset className="xp__role-pick">
            <legend>บทบาท</legend>
            {ROLES.map((r) => (
              <button key={r.id} type="button" aria-pressed={draft.role === r.id} className={draft.role === r.id ? 'is-active' : ''} onClick={() => setDraft((d) => ({ ...d, role: r.id }))}>
                {r.short}
              </button>
            ))}
          </fieldset>
        </div>
        <label>
          <span>โน้ต (ไม่ต้องใส่ก็ได้)</span>
          <input type="text" value={draft.note} maxLength={500} placeholder="เช่น ส่งเครื่องมือเองครั้งแรก" onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))} />
        </label>
        <p className="xp__privacy"><Icon name="lock" size={14} /> ไม่ต้องใส่ชื่อหรือ HN ของคนไข้</p>
        <button type="submit" className="shifts__action" disabled={!canAdd}>
          <Icon name="plus" size={18} /> {full ? 'บันทึกเต็มแล้ว' : 'บันทึก'}
        </button>
      </form>

      {yearEntries.length === 0 ? (
        <section className="shifts__panel xp__empty">
          <span className="tool-empty__art" aria-hidden="true"><ToolArt tool="experience" size={64} /></span>
          <h2>ยังไม่มีเคสในปี {year + 543}</h2>
          <p className="shifts__section-hint">บันทึกทุกเคสที่เข้า แล้วแอปนับให้ว่าทำหัตถการไหนกี่ครั้ง ใช้ยื่นประเมินได้</p>
        </section>
      ) : (
        <>
          <section className="shifts__panel xp__tally">
            <div className="xp__tally-head">
              <h2>นับตามหัตถการ</h2>
              <button type="button" className="shifts__action shifts__action--ghost" onClick={copySummary}>
                <Icon name={copied ? 'check' : 'copy'} size={16} /> {copied ? 'คัดลอกแล้ว' : 'คัดลอกสรุป'}
              </button>
            </div>
            <ol>
              {tally.map((t) => (
                <li key={t.name}>
                  <span className="xp__tally-name">
                    <strong>{t.name}</strong>
                    <small>{ROLES.filter((r) => t.byRole[r.id]).map((r) => `${r.short} ${t.byRole[r.id]}`).join(' · ')}</small>
                  </span>
                  <span className="xp__bar" aria-hidden="true"><i style={{ width: `${(t.total / top) * 100}%` }} /></span>
                  <b className="xp__count">{t.total}</b>
                </li>
              ))}
            </ol>
          </section>

          <section className="shifts__panel xp__entries">
            <h2>เคสทั้งหมดในปี {year + 543}</h2>
            <ul>
              {visible.map((e, i) => {
                const newMonth = i === 0 || visible[i - 1].date.slice(0, 7) !== e.date.slice(0, 7)
                const role = ROLES.find((r) => r.id === e.role)
                return (
                  <li key={e.id} ref={e.id === initialEntryId ? entryRef : undefined} className={e.id === initialEntryId ? 'is-found' : undefined}>
                    {newMonth && <h3 className="xp__month">{monthLabel(e.date)}</h3>}
                    <div className="xp__entry">
                      <span className="xp__entry-date">{shortDay(e.date)}</span>
                      <span className="xp__entry-main">
                        {e.caseId && titleOf.has(e.caseId) ? (
                          <button type="button" className="xp__entry-case" onClick={() => onOpenCase(e.caseId)}>{e.procedure}</button>
                        ) : (
                          <strong>{e.procedure}</strong>
                        )}
                        {e.note && <small>{e.note}</small>}
                      </span>
                      <span className={`xp__role xp__role--${e.role}`}>{role?.short}</span>
                      <button
                        type="button"
                        className={`xp__delete${confirmDelete === e.id ? ' is-confirm' : ''}`}
                        aria-label={confirmDelete === e.id ? `แตะอีกครั้งเพื่อลบ ${e.procedure}` : `ลบ ${e.procedure}`}
                        onClick={() => remove(e.id)}
                      >
                        {confirmDelete === e.id ? 'ลบ?' : <Icon name="trash" size={16} />}
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
            {yearEntries.length > visible.length && (
              <button type="button" className="shifts__action shifts__action--ghost xp__more" onClick={() => setShown(visible.length + PAGE)}>
                ดูเพิ่ม ({yearEntries.length - visible.length})
              </button>
            )}
          </section>
        </>
      )}
    </main>
  )
}
