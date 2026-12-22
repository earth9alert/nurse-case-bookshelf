import type { SurgicalCase } from '../types/case'
import { Icon } from './Icon'
import { TOTAL_SECTIONS } from '../utils/readProgress'
import type { StudyStreak } from '../utils/studyStreak'
import { SWEET_SETTINGS_EVENT, sweetGreeting, sweetNote, sweetSub } from '../utils/sweet'
import { useSweet } from '../utils/sweetContext'

interface LobbyHeroProps {
  cases: SurgicalCase[]
  /** Sections read per case id */
  readCounts: Map<string, number>
  streak: StudyStreak
  /** Flashcards due today */
  dueCount: number
  onStudyDue: () => void
  onStudyAll: () => void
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
export function LobbyHero({ cases, readCounts, streak, dueCount, onStudyDue, onStudyAll, onOpenCase, continueCase }: LobbyHeroProps) {
  const now = new Date()
  const sweet = useSweet()
  const today = now.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long' })
  const favorites = cases.filter((c) => c.isFavorite).length
  const fullyRead = cases.filter((c) => (readCounts.get(c.id) ?? 0) >= TOTAL_SECTIONS).length
  const continueRead = continueCase ? readCounts.get(continueCase.id) ?? 0 : 0

  return (
    <section className="lobby-hero" aria-label="ภาพรวม">
      <div className="lobby-hero__text">
        <p className="lobby-hero__date">{today}</p>
        <h2 className="lobby-hero__title">
          {sweet.on ? sweetGreeting(now.getHours(), sweet.name) : greeting(now.getHours())} <span aria-hidden="true">🌸</span>
        </h2>
        <p className="lobby-hero__sub">{sweet.on ? sweetSub(now) : 'พร้อมทบทวนก่อนเข้าเคสวันนี้ไหม'}</p>
        {sweet.on && (
          <button
            type="button"
            className="lobby-hero__note"
            onClick={() => window.dispatchEvent(new Event(SWEET_SETTINGS_EVENT))}
            aria-label="ข้อความจากแฟน (กดเพื่อตั้งค่า)"
          >
            <span className="lobby-hero__note-icon" aria-hidden="true">💌</span>
            <span>
              {sweetNote(sweet, now)}
              {sweet.from && <small> — {sweet.from} 💕</small>}
            </span>
          </button>
        )}
        <div className="lobby-hero__chips">
          {streak.days > 0 && (
            <span className={`streak-chip${streak.studiedToday ? ' is-today' : ''}`} title="จำนวนวันที่ทบทวนต่อเนื่อง">
              <Icon name="flame" size={16} filled={streak.studiedToday} />
              ทบทวนต่อเนื่อง {streak.days} วัน
              {!streak.studiedToday && <small> · วันนี้ยังไม่ได้ทบทวน</small>}
            </span>
          )}
          {dueCount > 0 && (
            <button type="button" className="lobby-hero__study" onClick={onStudyDue}>
              <Icon name="cards" size={17} /> ทบทวนวันนี้ {dueCount} ใบ
            </button>
          )}
          {cases.length > 0 && (
            <button type="button" className={`lobby-hero__study${dueCount > 0 ? ' is-second' : ''}`} onClick={onStudyAll}>
              {dueCount > 0 ? 'การ์ดอื่น' : <><Icon name="cards" size={17} /> ทบทวนด้วยแฟลชการ์ด</>}
            </button>
          )}
        </div>
      </div>

      <dl className="lobby-hero__stats">
        <div>
          <dt>เคสทั้งหมด</dt>
          <dd>{cases.length}</dd>
        </div>
        <div>
          <dt>อ่านครบ</dt>
          <dd>{fullyRead}</dd>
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
            <small>
              อ่านต่อ{continueRead > 0 && continueRead < TOTAL_SECTIONS ? ` · หัวข้อ ${continueRead}/${TOTAL_SECTIONS}` : ''}
            </small>
            <strong>{continueCase.title}</strong>
            {continueRead > 0 && (
              <span className="lobby-hero__continue-meter" aria-hidden="true">
                <span style={{ width: `${Math.min(100, (continueRead / TOTAL_SECTIONS) * 100)}%` }} />
              </span>
            )}
          </span>
          <span className="lobby-hero__continue-arrow" aria-hidden="true"><Icon name="arrowRight" size={18} /></span>
        </button>
      )}
    </section>
  )
}
