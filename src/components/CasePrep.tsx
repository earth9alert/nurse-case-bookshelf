import { useEffect, useMemo, useState } from 'react'
import { Icon } from './Icon'
import { DayCasesPicker, type CaseOption } from './DayCasesPicker'
import { PositionLinks } from './PositionLinks'
import type { PositionId } from '../data/positionNames'
import type { SurgicalCase } from '../types/case'
import type { InstrumentSet } from '../utils/instruments'
import type { SurgeonNote } from '../utils/surgeons'
import {
  addDays, dayKey, LEAVE_BY_ID, shiftName, SHIFT_BY_CODE, sortCodes, type ExtrasMap, type ShiftMap,
} from '../utils/shifts'

/** One page to read up the night before: a day's planned cases, their sets, and the surgeons' notes */

const STORAGE_KEY = 'nurse-bookshelf-prep'
/** How far ahead the day can be moved */
const DAYS_AHEAD = 30

interface DayPrep {
  /** Cases read up on */
  ready: string[]
  /** Surgeon notes picked for the day */
  surgeons: string[]
}
type PrepMap = Record<string, DayPrep>

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 50) : [])

function loadPrep(): PrepMap {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, { ready?: unknown; surgeons?: unknown }>
    const from = dayKey(addDays(new Date(), -1))
    const out: PrepMap = {}
    for (const [k, v] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && k >= from && v) out[k] = { ready: strings(v.ready), surgeons: strings(v.surgeons) }
    }
    return out
  } catch {
    return {}
  }
}

/** Plain text of a field that may hold HTML */
const plain = (s: string) => {
  const t = s.replace(/<(br|\/p|\/li|\/div)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  return t.split('\n').map((l) => l.replace(/^[\s\-–•*·]+/, '').trim()).filter(Boolean).join(' · ')
}

const dayLabel = (d: Date, today: Date) => {
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86_400_000)
  const date = d.toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' })
  return diff === 0 ? `วันนี้ · ${date}` : diff === 1 ? `พรุ่งนี้ · ${date}` : date
}

function Fact({ label, text }: { label: string; text: string }) {
  const t = plain(text)
  if (!t) return null
  return (
    <p className="prep__fact">
      <strong>{label}</strong>
      <span>{t}</span>
    </p>
  )
}

export function CasePrep({
  startDay, shifts, extras, cases, caseOptions, instrumentSets, surgeons,
  onSetCases, onOpenCase, onStudyCases, onStudySets, onCount, onOpenSafety, onOpenSurgeons, onOpenPosition,
}: {
  /** yyyy-mm-dd to open at; none: tomorrow */
  startDay?: string
  shifts: ShiftMap
  extras: ExtrasMap
  cases: SurgicalCase[]
  caseOptions: CaseOption[]
  instrumentSets: InstrumentSet[]
  surgeons: SurgeonNote[]
  onSetCases: (key: string, ids: string[]) => void
  onOpenCase: (id: string) => void
  onStudyCases: (ids: string[], title: string) => void
  onStudySets: (sets: InstrumentSet[], title: string) => void
  onCount: (caseTitle: string, sets: InstrumentSet[]) => void
  onOpenSafety: () => void
  onOpenSurgeons: () => void
  onOpenPosition: (id: PositionId) => void
}) {
  const today = useMemo(() => new Date(), [])
  const [offset, setOffset] = useState(() => {
    if (!startDay) return 1
    const [y, m, d] = startDay.split('-').map(Number)
    const days = Math.round((new Date(y, m - 1, d).getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86_400_000)
    return days >= 0 && days <= DAYS_AHEAD ? days : 1
  })
  const [prep, setPrep] = useState<PrepMap>(loadPrep)
  const [pickSurgeon, setPickSurgeon] = useState('')

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prep))
    } catch { /* ignore */ }
  }, [prep])

  const day = addDays(today, offset)
  const key = dayKey(day)
  const codes = sortCodes(shifts[key] ?? [])
  const leave = extras[key]?.leave
  const caseIds = (extras[key]?.cases ?? []).filter((id) => cases.some((c) => c.id === id))
  const dayCases = caseIds.map((id) => cases.find((c) => c.id === id)!).filter(Boolean)
  const mine = prep[key] ?? { ready: [], surgeons: [] }
  const ready = mine.ready.filter((id) => caseIds.includes(id))
  const daySurgeons = mine.surgeons.map((id) => surgeons.find((s) => s.id === id)).filter((s): s is SurgeonNote => Boolean(s))
  const setsOf = (caseId: string) => instrumentSets.filter((s) => s.caseIds.includes(caseId))
  const daySets = instrumentSets.filter((s) => s.caseIds.some((id) => caseIds.includes(id)))

  /** Changes this day's prep from what is saved at that moment, so 2 quick taps both count */
  const patch = (fn: (d: DayPrep) => Partial<DayPrep>) =>
    setPrep((m) => { const d = m[key] ?? { ready: [], surgeons: [] }; return { ...m, [key]: { ...d, ...fn(d) } } })
  const toggleReady = (id: string) => patch((d) => ({ ready: d.ready.includes(id) ? d.ready.filter((x) => x !== id) : [...d.ready, id] }))

  return (
    <main className="app-main shifts count prep" id="main">
      <div className="prep__day shifts__card">
        <button type="button" onClick={() => setOffset((o) => o - 1)} disabled={offset <= 0} aria-label="วันก่อนหน้า">
          <Icon name="arrowLeft" size={20} />
        </button>
        <div className="prep__day-title" role="status" aria-live="polite">
          <strong>{dayLabel(day, today)}</strong>
          <span className="prep__shifts">
            {codes.length
              ? codes.map((c) => (
                <span key={c} style={{ '--shift': SHIFT_BY_CODE[c].color } as React.CSSProperties}>
                  {shiftName(c)}{c !== 'off' ? ` ${SHIFT_BY_CODE[c].time}` : leave ? ` · ${LEAVE_BY_ID[leave].label}` : ''}
                </span>
              ))
              : <em>ยังไม่ได้ใส่เวร</em>}
          </span>
        </div>
        <button type="button" onClick={() => setOffset((o) => o + 1)} disabled={offset >= DAYS_AHEAD} aria-label="วันถัดไป">
          <Icon name="arrowRight" size={20} />
        </button>
      </div>

      {dayCases.length > 0 && (
        <section className={`count__status${ready.length === dayCases.length ? ' is-good' : ''}`} role="status" aria-live="polite">
          {ready.length === dayCases.length ? `✅ เตรียมครบ ${dayCases.length} เคสแล้ว` : `เตรียมแล้ว ${ready.length} / ${dayCases.length} เคส`}
        </section>
      )}

      <div className="shifts__card">
        <DayCasesPicker
          cases={caseOptions}
          selected={caseIds}
          planned
          heading={{ title: 'เคสที่จะเข้า', hint: 'ใส่เคสของวันนั้น แล้วหน้านี้จะรวมเรื่องที่ต้องอ่านไว้ให้ · ใส่ที่ตารางเวรก็ได้' }}
          onChange={(ids) => onSetCases(key, ids)}
        />
      </div>

      {dayCases.length > 0 && (
        <div className="prep__actions">
          <button type="button" className="shifts__action" onClick={() => onStudyCases(caseIds, `เคสของ${dayLabel(day, today).split(' · ')[0]}`)}>
            <Icon name="cards" size={18} /> ทบทวนด้วยแฟลชการ์ด
          </button>
          {daySets.length > 0 && (
            <button type="button" className="shifts__action shifts__action--ghost" onClick={() => onStudySets(daySets, 'เครื่องมือของเคสที่จะเข้า')}>
              <Icon name="scissors" size={18} /> ทายชื่อเครื่องมือ
            </button>
          )}
        </div>
      )}

      <ul className="prep__cases">
        {dayCases.map((c) => {
          const sets = setsOf(c.id)
          const done = ready.includes(c.id)
          const eq = [...c.equipment.store, ...c.equipment.room, ...c.equipment.basket].map((x) => plain(x)).filter(Boolean)
          return (
            <li key={c.id} className={done ? 'is-ok' : ''} style={{ '--case-color': c.color } as React.CSSProperties}>
              <div className="prep__case-head">
                <div>
                  <strong>{c.title}</strong>
                  {c.subtitle && <small>{c.subtitle}</small>}
                </div>
                <button type="button" className={`prep__ready${done ? ' is-on' : ''}`} aria-pressed={done} onClick={() => toggleReady(c.id)}>
                  <Icon name="check" size={16} /> {done ? 'เตรียมแล้ว' : 'ยังไม่เตรียม'}
                </button>
              </div>
              <Fact label="ผ่าตัด" text={c.operation} />
              <Fact label="ท่า" text={c.positioning} />
              <PositionLinks text={c.positioning} onOpen={onOpenPosition} />
              <Fact label="ปูผ้า" text={c.draping} />
              <Fact label="จัดห้อง" text={c.roomSetup} />
              {eq.length > 0 && (
                <details className="prep__more">
                  <summary>อุปกรณ์ {eq.length} รายการ</summary>
                  <p>{eq.join(' · ')}</p>
                </details>
              )}
              {sets.length > 0 && (
                <p className="prep__sets">
                  <Icon name="scissors" size={15} />
                  <span>{sets.map((s) => `${s.name.trim() || 'เซ็ตไม่มีชื่อ'} (${s.items.filter((i) => i.name.trim()).length})`).join(' · ')}</span>
                </p>
              )}
              {c.personaNotes?.trim() && <Fact label="โน้ตของฉัน" text={c.personaNotes} />}
              <div className="prep__case-actions">
                <button type="button" onClick={() => onOpenCase(c.id)}><Icon name="bookOpen" size={16} /> อ่านเคสเต็ม</button>
                <button type="button" onClick={() => onCount(c.title, sets)}><Icon name="clipboard" size={16} /> นับของ</button>
              </div>
            </li>
          )
        })}
      </ul>

      <section className="shifts__card prep__surgeons" aria-label="หมอที่จะเข้าด้วย">
        <h2>หมอที่จะเข้าด้วย</h2>
        {surgeons.length === 0 ? (
          <>
            <p className="shifts__section-hint">ยังไม่มีโน้ตหมอ เพิ่มหมอก่อน แล้วเลือกมาไว้ที่นี่ได้</p>
            <button type="button" className="shifts__action shifts__action--ghost" onClick={onOpenSurgeons}>
              <Icon name="plus" size={18} /> เพิ่มหมอ
            </button>
          </>
        ) : (
          <>
            <ul className="prep__surgeon-list">
              {daySurgeons.map((s) => (
                <li key={s.id}>
                  <div className="prep__case-head">
                    <div>
                      <strong>{s.name || 'ไม่มีชื่อ'}</strong>
                      {s.specialty && <small>{s.specialty}</small>}
                    </div>
                    <button type="button" className="count__remove" onClick={() => patch((d) => ({ surgeons: d.surgeons.filter((x) => x !== s.id) }))} aria-label={`เอา ${s.name || 'หมอคนนี้'} ออก`}>
                      <Icon name="x" size={14} />
                    </button>
                  </div>
                  <Fact label="ถุงมือ" text={s.gloves} />
                  <Fact label="ไหม" text={s.sutures} />
                  <Fact label="ชอบ / ไม่ชอบ" text={s.notes} />
                </li>
              ))}
            </ul>
            <label className="count__from-set">
              <Icon name="user" size={16} />
              <select
                value={pickSurgeon}
                aria-label="เลือกหมอที่จะเข้าด้วย"
                onChange={(e) => {
                  const id = e.target.value
                  if (id) patch((d) => ({ surgeons: d.surgeons.includes(id) ? d.surgeons : [...d.surgeons, id] }))
                  setPickSurgeon('')
                }}
              >
                <option value="">เลือกหมอที่จะเข้าด้วย…</option>
                {surgeons.filter((s) => !mine.surgeons.includes(s.id)).map((s) => (
                  <option key={s.id} value={s.id}>{s.name || 'ไม่มีชื่อ'}{s.specialty ? ` · ${s.specialty}` : ''}</option>
                ))}
              </select>
            </label>
          </>
        )}
      </section>

      {dayCases.length > 0 && (
        <button type="button" className="count__reset" onClick={onOpenSafety}>
          <Icon name="listCheck" size={16} /> เปิดเช็กลิสต์ผ่าตัด WHO
        </button>
      )}
    </main>
  )
}
