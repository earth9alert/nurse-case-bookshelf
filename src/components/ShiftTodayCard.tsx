import { useEffect, useState } from 'react'
import { Icon } from './Icon'
import { ToolArt } from './ToolArt'
import type { CaseOption } from './DayCasesPicker'
import { careNotes } from '../utils/wellbeing'
import { loadSleepPrefs, nightPlans, sleepLine } from '../utils/sleepPlan'
import { sweetShiftLine } from '../utils/sweet'
import { useSweet } from '../utils/sweetContext'
import {
  addDays, baht, dayKey, dutiesOn, ratesFor, shiftHours, shiftName, shiftOn, dayStandbyPay, SHIFT_BY_CODE, SHIFTS, swapLabel, teamLabel, teamMembers, LEAVE_BY_ID,
  type ExtrasMap, type ShiftCode, type ShiftInfo, type ShiftMap, type ShiftSettings,
} from '../utils/shifts'

interface ShiftTodayCardProps {
  shifts: ShiftMap
  extras: ExtrasMap
  settings: ShiftSettings
  onOpenSchedule: () => void
  caseOptions: CaseOption[]
  onOpenCase: (id: string) => void
  /** Flashcards over these cases */
  onStudyCases: (ids: string[], title: string) => void
  /** The prepare page, opened at that day */
  onPrep: (date: Date) => void
  /** Minutes to and from work */
  ride: number
  /** The sleep plan, opened at that night shift */
  onOpenSleep: (night: string) => void
}

interface TodayShift {
  info: ShiftInfo
  startAt: Date
  endAt: Date
  /** ดึก from yesterday's date that is still running this morning */
  carried: boolean
}

type Status = 'upcoming' | 'ongoing' | 'done'

const MESSAGES: Record<ShiftCode | 'long' | 'done' | 'off', string[]> = {
  morning: [
    'เวรเช้าสู้ ๆ นะครับ ☀️ กินข้าวเช้าก่อนขึ้นเวรด้วยน้า',
    'เช้านี้สดใส สู้ ๆ นะครับ 💪 อย่าลืมดื่มน้ำเยอะ ๆ',
    'ขอให้เวรเช้าวันนี้ราบรื่น สู้ ๆ นะครับ 🌼',
  ],
  afternoon: [
    'เวรบ่ายสู้ ๆ นะครับ 🌇 เก็บแรงไว้ ช่วงเย็นยุ่งแน่',
    'สู้ ๆ นะครับ เวรบ่ายผ่านไปได้สบาย ๆ 💪',
    'อีกนิดเดียวก็เที่ยงคืนแล้ว สู้ ๆ นะครับ 🌆',
  ],
  night: [
    'เวรดึกสู้ ๆ นะครับ 🌙 งีบก่อนขึ้นเวรสักหน่อยนะ',
    'คืนนี้ขอให้เงียบสงบ สู้ ๆ นะครับ ✨',
    'ฮีโร่กะดึก สู้ ๆ นะครับ 🦉 อย่าลืมกินมื้อดึกด้วย',
  ],
  long: [
    'วันนี้เวรยาวมาก เก่งที่สุด สู้ ๆ นะครับ 💪 แวะพักกินข้าวด้วยนะ',
    'ต่อเวรวันนี้ เหนื่อยแน่ ๆ แต่ทำได้อยู่แล้ว สู้ ๆ นะครับ 🔥',
  ],
  done: [
    'ลงเวรแล้ว เก่งมาก ๆ เลย 💖 ขอบคุณที่ดูแลคนไข้นะครับ พักผ่อนเยอะ ๆ',
    'จบเวรแล้ว เหนื่อยหน่อยแต่สุดยอดมาก 🌟 ไปพักให้เต็มที่นะครับ',
  ],
  off: [
    'วันนี้วันหยุด 🌿 พักผ่อนให้เต็มที่ ชาร์จแบตก่อนลุยต่อนะครับ',
    'วันหยุดทั้งที ทำอะไรที่ชอบเลยนะครับ 🍰',
    'ไม่มีเวรวันนี้ นอนให้อิ่มเลยนะครับ 😴',
  ],
}

/** Same message all day, a different one tomorrow */
function pick(list: string[], seed: string) {
  let h = 0
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return list[h % list.length]
}

function atHours(day: Date, hours: number) {
  const d = new Date(day.getFullYear(), day.getMonth(), day.getDate())
  d.setTime(d.getTime() + hours * 3_600_000)
  return d
}

function duration(ms: number) {
  const mins = Math.max(1, Math.round(ms / 60_000))
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h === 0) return `${m} นาที`
  return m === 0 ? `${h} ชม.` : `${h} ชม. ${m} นาที`
}

function statusOf(s: TodayShift, now: Date): Status {
  if (now < s.startAt) return 'upcoming'
  if (now < s.endAt) return 'ongoing'
  return 'done'
}

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs)
    const onVisible = () => { if (!document.hidden) setNow(new Date()) }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [intervalMs])
  return now
}

/** Home-screen card: today's shifts, how long until / how much is left, and a word of encouragement */
export function ShiftTodayCard({ shifts, extras, settings, onOpenSchedule, caseOptions, onOpenCase, onStudyCases, onPrep, ride, onOpenSleep }: ShiftTodayCardProps) {
  const sweet = useSweet()
  const now = useNow(30_000)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const todayKey = dayKey(today)
  const yesterday = addDays(today, -1)
  const hasAny = Object.keys(shifts).length > 0

  const list: TodayShift[] = []
  // ดึก of yesterday runs 24.00–08.00, i.e. into this morning
  if ((shifts[dayKey(yesterday)] ?? []).includes('night')) {
    const info = shiftOn('night', extras[dayKey(yesterday)])
    const endAt = atHours(yesterday, info.end)
    if (now < endAt) list.push({ info, startAt: atHours(yesterday, info.start), endAt, carried: true })
  }
  const isOffToday = (shifts[todayKey] ?? []).includes('off')
  const todayExtras = extras[todayKey]
  const todayCodes = shifts[todayKey] ?? []
  const pay = ratesFor(settings.pay, todayKey.slice(0, 7))
  const todayExtraPay =
    (todayCodes.includes('afternoon') ? pay.afternoonBonus : 0) +
    (todayCodes.includes('night') ? pay.nightBonus : 0) +
    (todayExtras?.ot ?? 0) * pay.otCaseRate +
    (todayExtras?.team === 'pr' ? pay.prRate : 0) +
    dayStandbyPay(todayExtras, pay)
  const teamNames = todayExtras?.team && todayExtras.team !== 'pr' ? teamMembers(todayExtras.mates ?? '') : []
  for (const code of shifts[todayKey] ?? []) {
    if (code === 'off') continue
    const info = shiftOn(code, todayExtras)
    list.push({ info, startAt: atHours(today, info.start), endAt: atHours(today, info.end), carried: false })
  }

  const statuses = list.map((s) => statusOf(s, now))
  const ongoing = list.find((_, i) => statuses[i] === 'ongoing')
  const upcoming = list.find((_, i) => statuses[i] === 'upcoming')
  const allDone = list.length > 0 && statuses.every((s) => s === 'done')
  const totalHours = list.reduce((sum, s) => sum + shiftHours(s.info), 0)

  // Next shift after today, for days off
  let next: { date: Date; codes: ShiftCode[] } | null = null
  for (let i = 1; i <= 60 && !next; i++) {
    const d = addDays(today, i)
    const codes = (shifts[dayKey(d)] ?? []).filter((c) => c !== 'off')
    if (codes.length) next = { date: d, codes }
  }

  const theme: ShiftCode | 'off' | 'done' =
    list.length === 0 ? 'off' : allDone ? 'done' : (ongoing ?? upcoming ?? list[0]).info.code

  const sweetTheme =
    list.length === 0
      ? isOffToday && todayExtras?.leave === 'sick' ? 'sick' : 'off'
      : allDone ? 'done' : totalHours >= 14 ? 'long' : (ongoing ?? upcoming ?? list[0]).info.code
  const message = sweet.on ? sweetShiftLine(sweetTheme, sweet.name, todayKey) :
    list.length === 0
      ? isOffToday && todayExtras?.leave === 'sick'
        ? 'พักผ่อนให้เต็มที่ ดื่มน้ำอุ่น ๆ หายไว ๆ นะครับ 🍵'
        : pick(MESSAGES.off, todayKey)
      : allDone
        ? pick(MESSAGES.done, todayKey)
        : totalHours >= 14
          ? pick(MESSAGES.long, todayKey)
          : pick(MESSAGES[(ongoing ?? upcoming ?? list[0]).info.code], todayKey)

  const headline =
    list.length === 0
      ? isOffToday
        ? todayExtras?.leave ? `วันนี้${LEAVE_BY_ID[todayExtras.leave].label}` : 'วันนี้ OFF'
        : 'วันนี้ไม่มีเวร'
      : `วันนี้ เวร${list.map((s) => s.info.label).join(' · ')}`

  const emoji = theme === 'off' ? '🌿' : theme === 'done' ? '💖' : SHIFT_BY_CODE[theme].emoji

  const nextLabel = (() => {
    if (!next) return null
    const diff = Math.round((next.date.getTime() - today.getTime()) / 86_400_000)
    const when =
      diff === 1
        ? 'พรุ่งนี้'
        : next.date.toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' })
    return `${when} · ${next.codes.map(shiftName).join(' · ')}`
  })()

  const caseById = new Map(caseOptions.map((c) => [c.id, c]))
  const todayCases = (todayExtras?.cases ?? []).filter((id) => caseById.has(id))
  // The nearest day ahead (within 3 days) with cases noted, to read up on beforehand
  let ahead: { date: Date; ids: string[] } | null = null
  for (let i = 1; i <= 3 && !ahead; i++) {
    const d = addDays(today, i)
    const ids = (extras[dayKey(d)]?.cases ?? []).filter((id) => caseById.has(id))
    if (ids.length) ahead = { date: d, ids }
  }
  const aheadWhen = ahead
    ? ahead.date.getTime() - today.getTime() <= 86_400_000
      ? 'พรุ่งนี้'
      : ahead.date.toLocaleDateString('th-TH', { weekday: 'long' })
    : ''
  const care = careNotes(shifts, now, sweet.on)
  const sleep = care.some((n) => n.icon === 'bed') ? sleepLine(nightPlans(shifts, extras, now, ride, loadSleepPrefs()), now.getTime()) : null

  // Week strip: today and the next 6 days
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i)
    return { d, key: dayKey(d), codes: shifts[dayKey(d)] ?? [] }
  })

  if (!hasAny) {
    return (
      <section className="shift-today shift-today--empty" aria-label="ตารางเวร">
        <span className="shift-today__emoji" aria-hidden="true"><ToolArt tool="shifts" size={40} /></span>
        <div className="shift-today__body">
          <h2 className="shift-today__headline">ยังไม่มีตารางเวร</h2>
          <p className="shift-today__msg">ใส่เวรเช้า · บ่าย · ดึก ไว้ แล้วหน้านี้จะคอยบอกและเป็นกำลังใจให้ทุกวันนะครับ</p>
        </div>
        <button type="button" className="shift-today__cta" onClick={onOpenSchedule}>
          <Icon name="plus" size={17} /> ใส่ตารางเวร
        </button>
      </section>
    )
  }

  return (
    <section className={`shift-today shift-today--${theme}`} aria-label="เวรวันนี้">
      <div className="shift-today__top">
        <span className="shift-today__emoji" aria-hidden="true">{emoji}</span>
        <div className="shift-today__body">
          <h2 className="shift-today__headline">{headline}</h2>
          <p className="shift-today__msg">{message}</p>
        </div>
      </div>

      {list.length > 0 && (
        <ul className="shift-today__list">
          {list.map((s, i) => {
            const st = statuses[i]
            return (
              <li key={`${s.info.code}-${s.carried}`} className={`is-${st}`} style={{ '--shift-color': s.info.color } as React.CSSProperties}>
                <span className={`shift-pill tone-${s.info.code}`}>{s.info.short}</span>
                <span className="shift-today__name">
                  <strong>เวร{s.info.label}{s.carried ? ' (ต่อจากเมื่อคืน)' : ''}</strong>
                  <small>{s.info.time}</small>
                </span>
                <span className="shift-today__status">
                  {st === 'upcoming' && <>อีก {duration(s.startAt.getTime() - now.getTime())}</>}
                  {st === 'ongoing' && <>กำลังอยู่เวร · เหลือ {duration(s.endAt.getTime() - now.getTime())}</>}
                  {st === 'done' && <><Icon name="check" size={14} /> ลงเวรแล้ว</>}
                </span>
                {st === 'ongoing' && (
                  <span className="shift-today__meter" aria-hidden="true">
                    <span
                      style={{
                        width: `${Math.min(100, ((now.getTime() - s.startAt.getTime()) / (s.endAt.getTime() - s.startAt.getTime())) * 100)}%`,
                      }}
                    />
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {(todayExtras || todayExtraPay > 0) && (
        <div className="shift-today__extras">
          {todayExtras?.team && (
            <span className={`team-badge team-badge--${todayExtras.team}`}>
              {todayExtras.team === 'pr' ? 'PR · รับคนไข้' : teamLabel(todayExtras.team)}{teamNames.length ? ` · ${teamNames.join(', ')}` : ''}
            </span>
          )}
          {dutiesOn(todayCodes, todayExtras).map((d) => (
            <span key={d.id} className="extra-chip extra-chip--duty"><Icon name={d.icon} size={15} /> {d.label}</span>
          ))}
          {todayExtras?.ot ? <span className="extra-chip extra-chip--ot">OT case {todayExtras.ot}</span> : null}
          {todayExtras?.swap ? <span className="extra-chip extra-chip--swap">⇄ {swapLabel(todayExtras.swap)}</span> : null}
          {todayExtraPay > 0 && <span className="extra-chip extra-chip--money">+{baht(todayExtraPay)} วันนี้</span>}
        </div>
      )}

      {todayCases.length > 0 && (
        <div className="shift-today__cases">
          <small>เคสวันนี้</small>
          <div>
            {todayCases.map((id) => (
              <button key={id} type="button" onClick={() => onOpenCase(id)} style={{ '--case-color': caseById.get(id)!.color } as React.CSSProperties}>
                {caseById.get(id)!.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {ahead && (
        <div className="shift-today__ahead">
          <span>
            <strong>{aheadWhen}มีเคส {ahead.ids.map((id) => caseById.get(id)!.title).join(', ')}</strong>
            <small>ทบทวนไว้ก่อน จะได้เข้าเคสอย่างมั่นใจ</small>
          </span>
          <span className="shift-today__ahead-actions">
            <button type="button" onClick={() => onPrep(ahead.date)}>
              <Icon name="listCheck" size={16} /> เตรียมเคส
            </button>
            <button type="button" onClick={() => onStudyCases(ahead.ids, `เคส${aheadWhen}`)}>
              <Icon name="cards" size={16} /> แฟลชการ์ด
            </button>
          </span>
        </div>
      )}

      {care.length > 0 && (
        <ul className="shift-today__care" aria-label="ดูแลตัวเอง">
          {care.map((n) => (
            <li key={n.text}>
              <Icon name={n.icon} size={16} />
              <span>
                {n.text}
                {n.icon === 'bed' && sleep && (
                  <button type="button" className="shift-today__sleep" onClick={() => onOpenSleep(sleep.id)}>
                    {sleep.text} <Icon name="chevronRight" size={16} />
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="shift-today__week" aria-label="7 วันข้างหน้า">
        {week.map(({ d, key, codes }, i) => (
          <div key={key} className={`shift-today__wday${i === 0 ? ' is-today' : ''}`}>
            <small>{i === 0 ? 'วันนี้' : d.toLocaleDateString('th-TH', { weekday: 'narrow' })}</small>
            <span className="shift-today__wdate">{d.getDate()}</span>
            <span className="shift-today__wpills">
              {codes.length === 0 ? (
                <span className="shift-today__off">–</span>
              ) : codes.includes('off') ? (
                <span className="shift-pill shift-pill--xs shift-pill--off tone-off">
                  OFF
                </span>
              ) : (
                SHIFTS.filter((s) => codes.includes(s.code)).map((s) => (
                  <span key={s.code} className={`shift-pill shift-pill--xs tone-${s.code}`}>
                    {s.short}
                  </span>
                ))
              )}
            </span>
          </div>
        ))}
      </div>

      <div className="shift-today__foot">
        {nextLabel && (list.length === 0 || allDone) && (
          <span className="shift-today__next">เวรถัดไป: {nextLabel}</span>
        )}
        <button type="button" className="shift-today__open" onClick={onOpenSchedule}>
          <Icon name="calendar" size={16} /> ตารางเวร <Icon name="arrowRight" size={15} />
        </button>
      </div>
    </section>
  )
}
