import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './Icon'
import {
  addDays, dayKey, OFF_DAY, shiftHours, shiftName, SHIFT_BY_CODE, SHIFTS,
  type ShiftCode, type ShiftMap,
} from '../utils/shifts'
import type { ShiftSyncStatus } from '../hooks/useShifts'

interface ShiftScheduleProps {
  shifts: ShiftMap
  onSetDay: (key: string, codes: ShiftCode[]) => void
  onToggleShift: (key: string, code: ShiftCode) => void
  syncStatus: ShiftSyncStatus
}

const SYNC_TEXT: Record<ShiftSyncStatus, string> = {
  local: 'เก็บในเครื่องนี้',
  loading: 'กำลังโหลดจาก cloud…',
  synced: 'บันทึกบน cloud แล้ว',
  pending: 'รอบันทึกขึ้น cloud…',
  syncing: 'กำลังบันทึกขึ้น cloud…',
  error: 'ยังบันทึกขึ้น cloud ไม่ได้ — จะลองใหม่เอง (ข้อมูลในเครื่องยังอยู่)',
  'missing-table': 'ยังไม่ได้สร้างตาราง shifts ใน Supabase — ตอนนี้เก็บในเครื่องนี้ก่อน',
}

/** What a tap on a day does: open the day's sheet, or "paint" one shift onto many days */
type Brush = 'edit' | ShiftCode | 'clear'

const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']

function monthLabel(d: Date) {
  return d.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })
}

function longDate(d: Date) {
  return d.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long' })
}

function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function ShiftSchedule({ shifts, onSetDay, onToggleShift, syncStatus }: ShiftScheduleProps) {
  const today = new Date()
  const todayKey = dayKey(today)
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [brush, setBrush] = useState<Brush>('edit')
  const [openKey, setOpenKey] = useState<string | null>(null)

  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1)
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    const lead = first.getDay()
    const total = Math.ceil((lead + daysInMonth) / 7) * 7
    return Array.from({ length: total }, (_, i) => {
      const date = addDays(first, i - lead)
      return { date, key: dayKey(date), inMonth: date.getMonth() === month.getMonth() }
    })
  }, [month])

  const summary = useMemo(() => {
    const counts: Record<ShiftCode, number> = { morning: 0, afternoon: 0, night: 0, off: 0 }
    let hours = 0
    let workDays = 0
    for (const c of cells) {
      if (!c.inMonth) continue
      const codes = shifts[c.key] ?? []
      if (codes.some((code) => code !== 'off')) workDays += 1
      for (const code of codes) {
        counts[code] += 1
        hours += shiftHours(SHIFT_BY_CODE[code])
      }
    }
    return { counts, hours, workDays }
  }, [cells, shifts])

  const shiftMonth = (delta: number) =>
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1))

  const isThisMonth = month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth()

  const tapDay = (key: string) => {
    if (brush === 'edit') setOpenKey(key)
    else if (brush === 'clear') onSetDay(key, [])
    else onToggleShift(key, brush)
  }

  const brushHint =
    brush === 'edit'
      ? 'แตะวันที่เพื่อเลือกเวร'
      : brush === 'clear'
        ? 'แตะวันที่เพื่อล้างให้ว่าง'
        : brush === 'off'
          ? 'แตะวันที่เพื่อใส่/เอาออก OFF — แตะได้ต่อเนื่องหลายวัน'
          : `แตะวันที่เพื่อเพิ่ม/เอาออก เวร${SHIFT_BY_CODE[brush].label} — แตะได้ต่อเนื่องหลายวัน`

  return (
    <main className="app-main shifts" id="main">
      <div className="shifts__card">
        <div className="shifts__month">
          <button type="button" className="shifts__nav" onClick={() => shiftMonth(-1)} aria-label="เดือนก่อน">
            <Icon name="arrowLeft" size={20} />
          </button>
          <h2 aria-live="polite">{monthLabel(month)}</h2>
          <button type="button" className="shifts__nav" onClick={() => shiftMonth(1)} aria-label="เดือนถัดไป">
            <Icon name="arrowRight" size={20} />
          </button>
          {!isThisMonth && (
            <button
              type="button"
              className="shifts__today-btn"
              onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))}
            >
              วันนี้
            </button>
          )}
        </div>

        <div className="shifts__brushes" role="radiogroup" aria-label="โหมดการเพิ่มเวร">
          <button
            type="button"
            role="radio"
            aria-checked={brush === 'edit'}
            className={`shifts__brush${brush === 'edit' ? ' is-active' : ''}`}
            onClick={() => setBrush('edit')}
          >
            <Icon name="pencil" size={16} /> เลือกทีละวัน
          </button>
          {SHIFTS.map((s) => (
            <button
              key={s.code}
              type="button"
              role="radio"
              aria-checked={brush === s.code}
              className={`shifts__brush shifts__brush--shift${brush === s.code ? ' is-active' : ''}`}
              style={{ '--shift-color': s.color } as React.CSSProperties}
              onClick={() => setBrush(s.code)}
            >
              <span aria-hidden="true">{s.emoji}</span> {s.label}
            </button>
          ))}
          <button
            type="button"
            role="radio"
            aria-checked={brush === 'off'}
            className={`shifts__brush shifts__brush--shift${brush === 'off' ? ' is-active' : ''}`}
            style={{ '--shift-color': OFF_DAY.color } as React.CSSProperties}
            onClick={() => setBrush('off')}
          >
            <span aria-hidden="true">{OFF_DAY.emoji}</span> OFF
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={brush === 'clear'}
            className={`shifts__brush shifts__brush--clear${brush === 'clear' ? ' is-active' : ''}`}
            onClick={() => setBrush('clear')}
          >
            <Icon name="broom" size={16} /> ล้าง
          </button>
        </div>
        <p className="shifts__hint">{brushHint}</p>

        <div className="shifts__grid" role="grid" aria-label={`ตารางเวร ${monthLabel(month)}`}>
          {WEEKDAYS.map((w, i) => (
            <span key={w} className={`shifts__weekday${i === 0 || i === 6 ? ' is-weekend' : ''}`} role="columnheader">{w}</span>
          ))}
          {cells.map(({ date, key, inMonth }) => {
            const codes = shifts[key] ?? []
            const isToday = key === todayKey
            const label = `${longDate(date)}: ${codes.length ? codes.map(shiftName).join(' ') : 'ว่าง'}`
            return (
              <button
                key={key}
                type="button"
                role="gridcell"
                className={[
                  'shifts__day',
                  inMonth ? '' : 'is-outside',
                  isToday ? 'is-today' : '',
                  codes.length ? 'has-shift' : '',
                  codes.includes('off') ? 'is-off' : '',
                ].filter(Boolean).join(' ')}
                onClick={() => tapDay(key)}
                aria-label={label}
                aria-current={isToday ? 'date' : undefined}
              >
                <span className="shifts__date">{date.getDate()}</span>
                <span className="shifts__pills">
                  {codes.map((c) => (
                    <span key={c} className={`shift-pill${c === 'off' ? ' shift-pill--off' : ''}`} style={{ '--shift-color': SHIFT_BY_CODE[c].color } as React.CSSProperties}>
                      {SHIFT_BY_CODE[c].short}
                    </span>
                  ))}
                </span>
              </button>
            )
          })}
        </div>

        <p className={`shifts__sync is-${syncStatus}`} role="status">
          <Icon
            name={syncStatus === 'synced' ? 'cloudCheck' : syncStatus === 'local' ? 'device' : syncStatus === 'error' || syncStatus === 'missing-table' ? 'cloudOff' : 'sync'}
            size={15}
          />
          {SYNC_TEXT[syncStatus]}
        </p>

        <div className="shifts__legend" aria-hidden="true">
          {SHIFTS.map((s) => (
            <span key={s.code}>
              <span className="shift-pill" style={{ '--shift-color': s.color } as React.CSSProperties}>{s.short}</span>
              {s.label} {s.time}
            </span>
          ))}
          <span>
            <span className="shift-pill shift-pill--off" style={{ '--shift-color': OFF_DAY.color } as React.CSSProperties}>OFF</span>
            วันหยุด
          </span>
        </div>
      </div>

      <section className="shifts__summary" aria-label="สรุปเดือนนี้">
        <h2>สรุป{monthLabel(month)}</h2>
        <dl>
          {SHIFTS.map((s) => (
            <div key={s.code} style={{ '--shift-color': s.color } as React.CSSProperties}>
              <dt><span aria-hidden="true">{s.emoji}</span> เวร{s.label}</dt>
              <dd>{summary.counts[s.code]}</dd>
            </div>
          ))}
          <div style={{ '--shift-color': OFF_DAY.color } as React.CSSProperties}>
            <dt><span aria-hidden="true">{OFF_DAY.emoji}</span> OFF</dt>
            <dd>{summary.counts.off}</dd>
          </div>
          <div>
            <dt>วันทำงาน</dt>
            <dd>{summary.workDays}</dd>
          </div>
          <div>
            <dt>รวมชั่วโมง</dt>
            <dd>{summary.hours}</dd>
          </div>
        </dl>
      </section>

      {openKey && (
        <DaySheet
          dateKey={openKey}
          codes={shifts[openKey] ?? []}
          onToggle={(code) => onToggleShift(openKey, code)}
          onClear={() => onSetDay(openKey, [])}
          onMove={(delta) => {
            const next = addDays(fromKey(openKey), delta)
            setOpenKey(dayKey(next))
            if (next.getMonth() !== month.getMonth() || next.getFullYear() !== month.getFullYear()) {
              setMonth(new Date(next.getFullYear(), next.getMonth(), 1))
            }
          }}
          onClose={() => setOpenKey(null)}
        />
      )}
    </main>
  )
}

interface DaySheetProps {
  dateKey: string
  codes: ShiftCode[]
  onToggle: (code: ShiftCode) => void
  onClear: () => void
  onMove: (delta: number) => void
  onClose: () => void
}

/** Bottom sheet for one day: big toggles for each shift, and next/previous day to fill fast */
function DaySheet({ dateKey, codes, onToggle, onClear, onMove, onClose }: DaySheetProps) {
  const date = fromKey(dateKey)
  const firstRef = useRef<HTMLButtonElement>(null)
  const hours = codes.reduce((sum, c) => sum + shiftHours(SHIFT_BY_CODE[c]), 0)
  const isOff = codes.includes('off')

  useEffect(() => {
    firstRef.current?.focus()
  }, [])

  useEffect(() => {
    // Capture phase so the app's own Escape (go back a screen) doesn't also fire
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      } else if (e.key === 'ArrowRight') onMove(1)
      else if (e.key === 'ArrowLeft') onMove(-1)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose, onMove])

  return (
    <div className="day-sheet__overlay" onClick={onClose}>
      <div
        className="day-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="day-sheet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="day-sheet__head">
          <button type="button" className="shifts__nav" onClick={() => onMove(-1)} aria-label="วันก่อนหน้า">
            <Icon name="arrowLeft" size={20} />
          </button>
          <div className="day-sheet__title">
            <h3 id="day-sheet-title">{longDate(date)}</h3>
            <p>{isOff ? 'OFF · วันหยุด 🌿' : codes.length ? `ทำงาน ${hours} ชั่วโมง` : 'ยังไม่ได้ใส่'}</p>
          </div>
          <button type="button" className="shifts__nav" onClick={() => onMove(1)} aria-label="วันถัดไป">
            <Icon name="arrowRight" size={20} />
          </button>
        </div>

        <div className="day-sheet__options">
          {[...SHIFTS, OFF_DAY].map((s, i) => {
            const on = codes.includes(s.code)
            return (
              <button
                key={s.code}
                ref={i === 0 ? firstRef : undefined}
                type="button"
                className={`day-sheet__option${on ? ' is-on' : ''}`}
                style={{ '--shift-color': s.color } as React.CSSProperties}
                aria-pressed={on}
                onClick={() => onToggle(s.code)}
              >
                <span className="day-sheet__emoji" aria-hidden="true">{s.emoji}</span>
                <span className="day-sheet__label">
                  <strong>{shiftName(s.code)}</strong>
                  <small>{s.code === 'off' ? 'วันหยุด · แทนเวรของวันนี้' : `${s.time} · ${shiftHours(s)} ชม.`}</small>
                </span>
                <span className="day-sheet__check" aria-hidden="true">
                  {on && <Icon name="check" size={18} />}
                </span>
              </button>
            )
          })}
        </div>

        <div className="day-sheet__actions">
          <button type="button" className="day-sheet__clear" onClick={onClear} disabled={codes.length === 0}>
            <Icon name="broom" size={17} /> ล้าง
          </button>
          <button type="button" className="day-sheet__next" onClick={() => onMove(1)}>
            วันถัดไป <Icon name="arrowRight" size={17} />
          </button>
          <button type="button" className="btn-primary day-sheet__done" onClick={onClose}>
            เสร็จ
          </button>
        </div>
      </div>
    </div>
  )
}
