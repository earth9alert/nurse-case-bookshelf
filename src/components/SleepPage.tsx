import { useState } from 'react'
import { Icon, type IconName } from './Icon'
import { NightStrip } from './NightStrip'
import { SleepSoundBox } from './SleepSoundBox'
import { SLEEP_SOURCES, type SleepSourceId } from '../data/sleepSources'
import { useNow } from '../hooks/useWeather'
import { addDays, dayKey, type ExtrasMap, type ShiftMap } from '../utils/shifts'
import { loadSleepPrefs, nightPlans, saveSleepPrefs, SETTLE_CHOICES, spanOf, stepAt, type NightPlan, type SleepPrefs, type SlotKind } from '../utils/sleepPlan'
import { RIDE_CHOICES } from '../utils/weather'

const ICON: Record<SlotKind, IconName> = { nap: 'moon', go: 'arrowRight', work: 'heart', coffee: 'cup', break: 'clock', home: 'home', sleep: 'bed', bed: 'moon' }

function From({ ids }: { ids: SleepSourceId[] }) {
  return (
    <p className="pose-from">
      ที่มา{' '}
      {ids.map((id, i) => <span key={id}>{i > 0 && ', '}<a href={SLEEP_SOURCES[id].url} target="_blank" rel="noreferrer">{SLEEP_SOURCES[id].short}</a></span>)}
    </p>
  )
}

/** "คืนนี้", "พรุ่งนี้", "ศ. 15 ม.ค." */
function nightName(id: string, now: Date) {
  if (id === dayKey(now)) return 'คืนนี้'
  if (id === dayKey(addDays(now, -1))) return 'เมื่อคืน'
  if (id === dayKey(addDays(now, 1))) return 'คืนพรุ่งนี้'
  const [y, m, d] = id.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' })
}

function untilText(ms: number) {
  const m = Math.max(1, Math.round(ms / 60_000)), h = Math.floor(m / 60)
  return h >= 24 ? `อีก ${Math.round(h / 24)} วัน` : `อีก ${h ? `${h} ชม. ` : ''}${m % 60 || !h ? `${m % 60} นาที` : ''}`.trim()
}

/** When to nap, stop the coffee and sleep around the night shifts on the roster, and sounds to sleep to */
export function SleepPage({ shifts, extras, ride, onRide, onOpenSchedule, initialNight }: {
  shifts: ShiftMap
  extras: ExtrasMap
  /** Minutes to and from work, the same as on the weather page */
  ride: number
  onRide: (minutes: number) => void
  onOpenSchedule: () => void
  /** Day of the night shift to show first */
  initialNight?: string
}) {
  const now = useNow(30_000)
  const [prefs, setPrefs] = useState<SleepPrefs>(loadSleepPrefs)
  const [picked, setPicked] = useState(initialNight)
  const plans = nightPlans(shifts, extras, now, ride, prefs)
  const plan = plans.find((p) => p.id === picked) ?? plans[0]
  const change = (next: Partial<SleepPrefs>) => {
    const all = { ...prefs, ...next }
    setPrefs(all)
    saveSleepPrefs(all)
  }

  return (
    <main className="app-main shifts sleep" id="main">
      {plans.length > 1 && (
        <div className="sleep__nights" role="group" aria-label="เวรดึกคืนไหน">
          {plans.map((p) => <button key={p.id} type="button" aria-pressed={p === plan} onClick={() => setPicked(p.id)}>{nightName(p.id, now)}</button>)}
        </div>
      )}
      <div className="sleep__side">
        {plan ? <Now plan={plan} at={now.getTime()} /> : (
          <section className="sleep__now">
            <h2>ยังไม่มีเวรดึกในสองสัปดาห์นี้</h2>
            <p>ใส่เวรดึกในตารางเวร แล้วหน้านี้จะบอกเวลางีบ กาแฟแก้วสุดท้าย และเวลานอนให้</p>
            <button type="button" className="sleep__open" onClick={onOpenSchedule}><Icon name="calendar" size={17} /> เปิดตารางเวร</button>
          </section>
        )}
        <SleepSoundBox />
      </div>
      {plan && <NightStrip plan={plan} now={now.getTime()} />}
      {plan && <Steps plan={plan} />}
      <section className="sleep__prefs" aria-labelledby="sleep-prefs">
        <h3 id="sleep-prefs">ปรับให้ตรงกับตัวเอง</h3>
        <label><span>เดินทางไปทำงาน</span>
          <select value={ride} onChange={(e) => onRide(Number(e.target.value))}>{RIDE_CHOICES.map((m) => <option key={m} value={m}>{m} นาที</option>)}</select>
        </label>
        <label><span>ถึงบ้านแล้วหลับใน</span>
          <select value={prefs.settle} onChange={(e) => change({ settle: Number(e.target.value) })}>{SETTLE_CHOICES.map((m) => <option key={m} value={m}>{m} นาที</option>)}</select>
        </label>
        <label><span>ดื่มกาแฟหรือชาระหว่างเวร</span><input type="checkbox" checked={prefs.coffee} onChange={(e) => change({ coffee: e.target.checked })} /></label>
        <p>เวลาในแผนคิดจากตารางเวรและค่าด้านบน เป็นคำแนะนำทั่วไปสำหรับคนทำเวร ถ้านอนไม่หลับติดกันหลายสัปดาห์หรือเผลอหลับขณะขี่รถ ควรปรึกษาแพทย์</p>
      </section>
      <details className="sleep__sources">
        <summary>แหล่งข้อมูลทั้งหมด</summary>
        <ul>{Object.values(SLEEP_SOURCES).map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.name}</a></li>)}</ul>
      </details>
    </main>
  )
}

/** What to be doing at this moment, in words that can be read half asleep */
function Now({ plan, at }: { plan: NightPlan; at: number }) {
  const step = stepAt(plan, at) ?? { slot: plan.slots[plan.slots.length - 1], now: true }
  const { slot } = step
  return (
    <section className="sleep__now" aria-live="polite">
      <p className="sleep__when">{step.now ? 'ตอนนี้' : `ต่อไป ${untilText(slot.from - at)}`}</p>
      <h2>{slot.title} <span>{spanOf(slot)}</span></h2>
      <p>{slot.how}</p>
    </section>
  )
}

/** Every step with its reason */
function Steps({ plan }: { plan: NightPlan }) {
  return (
    <section className="sleep__steps" aria-labelledby="sleep-steps">
      <h3 id="sleep-steps">ทำไมถึงเป็นเวลานี้</h3>
      <ol>
        {plan.slots.filter((s) => s.kind !== 'work').map((s) => (
          <li key={s.kind} className={`is-${s.kind}`}>
            <span className="sleep__icon" aria-hidden="true"><Icon name={ICON[s.kind]} size={19} /></span>
            <div>
              <h4>{s.title} <span>{spanOf(s)}</span></h4>
              <p>{s.how}</p>
              {s.why && <p className="sleep__why">{s.why}</p>}
              <From ids={s.sources} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
