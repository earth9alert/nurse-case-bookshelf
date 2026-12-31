import type { CSSProperties } from 'react'
import { Icon } from './Icon'
import { homeSpot } from '../utils/daylight'
import { shiftName } from '../utils/shifts'
import { clockOf, spanOf, type NightPlan, type Slot } from '../utils/sleepPlan'
import { skyAt, skyGradient } from '../utils/skyStrip'

const HOUR = 3_600_000
/** Stars stay where they are from night to night: across %, down %, size */
const STARS = Array.from({ length: 70 }, (_, i) => [(i * 75.488) % 100, (i * 56.984 + 7) % 100, 1 + ((i * 7) % 5) * 0.4] as const)

/**
 * The night from the nap before the shift to the sleep after it, to scale, on the sky of those
 * hours: work is a lit room, sleep is a dark one.
 */
export function NightStrip({ plan, now }: { plan: NightPlan; now: number }) {
  const main = plan.slots.filter((s) => s.kind !== 'bed')
  const from = Math.floor((main[0].from - 0.4 * HOUR) / HOUR) * HOUR
  const to = Math.ceil((main[main.length - 1].to + 0.4 * HOUR) / HOUR) * HOUR
  const spot = homeSpot(), hours = (to - from) / HOUR
  const top = (at: number) => `${((at - from) / HOUR).toFixed(3)}`
  const place = (s: { from: number; to: number }) => ({ '--at': top(s.from), '--for': ((s.to - s.from) / HOUR).toFixed(3) }) as CSSProperties
  const find = (kind: Slot['kind']) => main.find((s) => s.kind === kind)
  const nap = find('nap'), work = find('work')!, sleep = find('sleep')!, coffee = find('coffee'), rest = find('break')
  const marks = Array.from({ length: Math.floor(hours) }, (_, i) => from + (i + 1) * HOUR).filter((at) => at < to && new Date(at).getHours() % 2 === 0)
  const stars = STARS.map(([x, y, r]) => ({ x, y: (y / 100) * hours, r })).filter((s) => skyAt(from + s.y * HOUR, spot).dark)

  return (
    <div className="night-strip" style={{ '--hours': hours, background: skyGradient(from, to, spot) } as CSSProperties} role="img"
      aria-label={main.filter((s) => s.kind !== 'work').map((s) => `${s.title} ${spanOf(s)}`).join(', ')}>
      {stars.map((s) => <i key={`${s.x}`} className="night-strip__star" style={{ '--at': s.y.toFixed(2), left: `${s.x}%`, width: s.r, height: s.r } as CSSProperties} />)}
      {marks.map((at) => (
        <span key={at} className={`night-strip__hour${skyAt(at, spot).bright ? ' is-day' : ''}`} style={{ '--at': top(at) } as CSSProperties}>{clockOf(at)}</span>
      ))}

      {nap && <Dark slot={nap} style={place(nap)} />}
      <div className="night-strip__work" style={place(work)}>
        <strong>{plan.run.codes.map(shiftName).join(' ต่อ')}</strong>
        <small>{clockOf(work.from)}–{clockOf(work.to)}{plan.hours > 11 && ` รวม ${plan.hours} ชั่วโมง`}</small>
      </div>
      {coffee && coffee.to > work.from && (
        <>
          <span className="night-strip__cups" style={place({ from: work.from, to: coffee.to })} />
          <span className="night-strip__last" style={place(coffee)}><Icon name="cup" size={15} /> กาแฟแก้วสุดท้าย {clockOf(coffee.to)}</span>
        </>
      )}
      {rest && <span className="night-strip__rest" style={place(rest)}>งีบตอนพักได้ 20 นาที</span>}
      {main.filter((s) => s.kind === 'go' || s.kind === 'home').map((s) => (
        <span key={s.kind} className={`night-strip__way${skyAt(s.from, spot).bright ? ' is-day' : ''}`} style={place(s)}>{s.kind === 'go' ? `ออกจากบ้าน ${clockOf(s.from)}` : `ถึงบ้าน ${clockOf(s.to)}`}</span>
      ))}
      <Dark slot={sleep} style={place(sleep)} />
      {now > from && now < to && <span className="night-strip__now" style={{ '--at': top(now) } as CSSProperties}><b>ตอนนี้</b></span>}
    </div>
  )
}

/** A dark room */
function Dark({ slot, style }: { slot: Slot; style: CSSProperties }) {
  return (
    <div className={`night-strip__sleep${slot.to - slot.from < 1.9 * HOUR ? ' is-short' : ''}`} style={style}>
      <strong><Icon name="moon" size={16} filled /> {slot.title}</strong>
      <small>{spanOf(slot)}</small>
    </div>
  )
}
