import type { CSSProperties } from 'react'
import type { SurgicalCase } from '../types/case'
import { Icon } from './Icon'
import { TOTAL_SECTIONS } from '../utils/readProgress'
import type { StudyStreak } from '../utils/studyStreak'
import { SWEET_SETTINGS_EVENT, sweetGreeting, sweetNote, sweetSub } from '../utils/sweet'
import { useSweet } from '../utils/sweetContext'
import { fullTitle, OUR_DAYS_EVENT, type Letter } from '../utils/ourDays'
import { SEASON_SETTINGS_EVENT, type Season } from '../hooks/useSeason'
import { LOOKS, moodOf, skyOf } from '../season/looks'
import { SeasonScene } from './SeasonScene'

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
  /** The seasonal look, or null for the plain card */
  season: Season | null
  dark: boolean
  /** Letters of her special days that can be opened now */
  letters: Letter[]
  onOpenLetter: (letter: Letter) => void
}

function greeting(hour: number): string {
  if (hour < 5) return 'ดึกแล้วนะ'
  if (hour < 12) return 'อรุณสวัสดิ์'
  if (hour < 17) return 'สวัสดีตอนบ่าย'
  return 'สวัสดีตอนเย็น'
}

/** Friendly start of the home screen: greeting, today's date, a few numbers and "continue" */
export function LobbyHero({ cases, readCounts, streak, dueCount, onStudyDue, onStudyAll, onOpenCase, continueCase, season, dark, letters, onOpenLetter }: LobbyHeroProps) {
  const now = new Date()
  const sweet = useSweet()
  const today = now.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long' })
  const favorites = cases.filter((c) => c.isFavorite).length
  const fullyRead = cases.filter((c) => (readCounts.get(c.id) ?? 0) >= TOTAL_SECTIONS).length
  const continueRead = continueCase ? readCounts.get(continueCase.id) ?? 0 : 0

  const own = season?.own
  const look = season && LOOKS[season.look], sky = season && look && skyOf(moodOf(season.look, season.wet), season.phase, dark)
  const words = (
    <>
      <h2 className="lobby-hero__title">
        {own ? own.title : sweet.on ? sweetGreeting(now.getHours(), sweet.name) : greeting(now.getHours())} <span aria-hidden="true">{look?.emoji ?? '🌸'}</span>
      </h2>
      <p className="lobby-hero__sub">{own ? own.line : sweet.on ? sweetSub(now) : look?.line ?? 'พร้อมทบทวนก่อนเข้าเคสวันนี้ไหม'}</p>
    </>
  )

  return (
    <section className={`lobby-hero${season ? ' has-season' : ''}`} aria-label="ภาพรวม">
      {season && sky && (
        <div
          className={`season${sky.ink === '#ffffff' ? ' is-deep' : ''}`}
          style={{ '--sky-top': sky.top, '--sky-mid': sky.mid, '--sky-low': sky.low, '--sky-ink': sky.ink } as CSSProperties}
        >
          <SeasonScene season={season} dark={dark} />
          <div className="season__top">
            <p className="lobby-hero__date">{today}</p>
            <button type="button" className="season__name" onClick={() => window.dispatchEvent(new Event(own ? OUR_DAYS_EVENT : SEASON_SETTINGS_EVENT))} aria-label={own ? season.label : `${season.label} เปลี่ยนรูปลักษณ์`}>
              {season.label} <Icon name="chevronRight" size={16} />
            </button>
          </div>
          <div className="season__words">{words}</div>
        </div>
      )}
      <div className="lobby-hero__text">
        {!season && <p className="lobby-hero__date">{today}</p>}
        {!season && words}
        {letters.map((l) => (
          <button key={l.day.id} type="button" className={`lobby-letter${l.opened ? ' is-read' : ''}`} onClick={() => onOpenLetter(l)}>
            <Icon name="mail" size={26} />
            <span>
              <strong>{l.opened ? 'อ่านจดหมายอีกครั้ง' : `มีจดหมายถึง${sweet.name || 'เธอ'}`}</strong>
              <small>{fullTitle(l.day)}{l.opened ? '' : ' แตะเพื่อเปิด'}</small>
            </span>
            <Icon name="chevronRight" size={20} />
          </button>
        ))}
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
