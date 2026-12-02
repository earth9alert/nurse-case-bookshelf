import type { SurgicalCase } from '../types/case'
import { Icon } from './Icon'

interface LobbyHeroProps {
  cases: SurgicalCase[]
  roomCount: number
  onOpenCase: (c: SurgicalCase) => void
  /** Most recently opened case that still exists, for a one-tap "continue reading" */
  continueCase: SurgicalCase | null
}

function greeting(hour: number): string {
  if (hour < 5) return 'ดึกแล้วนะ'
  if (hour < 12) return 'อรุณสวัสดิ์'
  if (hour < 17) return 'สวัสดีตอนบ่าย'
  return 'สวัสดีตอนเย็น'
}

/** Friendly start of the home screen: greeting, today's date, a few numbers and "continue" */
export function LobbyHero({ cases, roomCount, onOpenCase, continueCase }: LobbyHeroProps) {
  const now = new Date()
  const today = now.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long' })
  const favorites = cases.filter((c) => c.isFavorite).length

  return (
    <section className="lobby-hero" aria-label="ภาพรวม">
      <div className="lobby-hero__text">
        <p className="lobby-hero__date">{today}</p>
        <h2 className="lobby-hero__title">
          {greeting(now.getHours())} <span aria-hidden="true">🌸</span>
        </h2>
        <p className="lobby-hero__sub">พร้อมทบทวนก่อนเข้าเคสวันนี้ไหม</p>
      </div>

      <dl className="lobby-hero__stats">
        <div>
          <dt>เคสทั้งหมด</dt>
          <dd>{cases.length}</dd>
        </div>
        <div>
          <dt>ห้อง</dt>
          <dd>{roomCount}</dd>
        </div>
        <div>
          <dt>เคสโปรด</dt>
          <dd>{favorites}</dd>
        </div>
      </dl>

      {continueCase && (
        <button type="button" className="lobby-hero__continue" onClick={() => onOpenCase(continueCase)}>
          <span className="lobby-hero__continue-dot" style={{ background: continueCase.color }} aria-hidden="true" />
          <span className="lobby-hero__continue-text">
            <small>อ่านต่อ</small>
            <strong>{continueCase.title}</strong>
          </span>
          <span className="lobby-hero__continue-arrow" aria-hidden="true"><Icon name="arrowRight" size={18} /></span>
        </button>
      )}
    </section>
  )
}
