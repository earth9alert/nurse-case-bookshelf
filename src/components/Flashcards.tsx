import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Flashcard } from '../utils/flashcardDeck'
import { recordStudyDay } from '../utils/studyStreak'
import { nextIn, type StudyMemory } from '../utils/studyMemory'
import { Icon } from './Icon'
import { CloudImg } from './CloudImg'

interface FlashcardsProps {
  title: string
  cards: Flashcard[]
  /** When each card comes back; every answer goes to onAnswer */
  memory: StudyMemory
  onAnswer: (id: string, known: boolean) => void
  onClose: () => void
}

type Verdict = 'known' | 'again'

const dayText = (days: number) => (days <= 1 ? 'พรุ่งนี้' : `อีก ${days} วัน`)

const CONFETTI_COLORS = ['#f19bb0', '#c4536f', '#f6c453', '#7fd19b', '#5bb0e6', '#a77be0']

/**
 * Flashcard review: tap to flip, then "จำได้" / "ยังไม่แม่น" (or swipe right / left).
 * Missed cards come back at the end of the round; a summary shows the score. Each answer also
 * decides which day the card returns (utils/studyMemory).
 */
export function Flashcards({ title, cards: initialCards, memory, onAnswer, onClose }: FlashcardsProps) {
  const [cards, setCards] = useState(initialCards)
  const [queue, setQueue] = useState<string[]>(() => initialCards.map((c) => c.id))
  const [flipped, setFlipped] = useState(false)
  const [leaving, setLeaving] = useState<Verdict | null>(null)
  /** First answer per card decides the score; later retries only clear it from the queue */
  const [firstTry, setFirstTry] = useState<Map<string, Verdict>>(() => new Map())
  const [dragX, setDragX] = useState(0)
  const dragStart = useRef<{ x: number; y: number; id: number } | null>(null)
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards])

  const current = queue.length > 0 ? byId.get(queue[0]) ?? null : null
  const done = queue.length === 0
  const knownFirst = [...firstTry.values()].filter((v) => v === 'known').length
  const answered = firstTry.size
  const total = cards.length

  useEffect(() => {
    if (done) recordStudyDay()
  }, [done])

  const answer = useCallback((verdict: Verdict) => {
    if (!current || leaving) return
    setLeaving(verdict)
    onAnswer(current.id, verdict === 'known')
    window.setTimeout(() => {
      setFirstTry((prev) => (prev.has(current.id) ? prev : new Map(prev).set(current.id, verdict)))
      setQueue((prev) => {
        const [head, ...rest] = prev
        return verdict === 'again' ? [...rest, head] : rest
      })
      setFlipped(false)
      setLeaving(null)
      setDragX(0)
    }, 260)
  }, [current, leaving, onAnswer])

  const restart = (subset: Flashcard[]) => {
    setCards(subset)
    setQueue(subset.map((c) => c.id))
    setFirstTry(new Map())
    setFlipped(false)
  }

  // Keyboard: Space/Enter flip, → got it, ← again, Esc close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return }
      if (done) return
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        setFlipped((f) => !f)
      } else if (flipped && e.key === 'ArrowRight') {
        answer('known')
      } else if (flipped && e.key === 'ArrowLeft') {
        answer('again')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, done, flipped, answer])

  // Swipe the flipped card: right = got it, left = again
  const onPointerDown = (e: React.PointerEvent) => {
    if (!flipped) return
    dragStart.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const start = dragStart.current
    if (!start || start.id !== e.pointerId) return
    setDragX(e.clientX - start.x)
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const start = dragStart.current
    dragStart.current = null
    if (!start || start.id !== e.pointerId) return
    const dx = e.clientX - start.x
    if (Math.abs(dx) > 90) answer(dx > 0 ? 'known' : 'again')
    else setDragX(0)
  }

  const missed = cards.filter((c) => firstTry.get(c.id) === 'again')
  const score = total > 0 ? Math.round((knownFirst / total) * 100) : 0

  return (
    <div className="flashcards" role="dialog" aria-modal="true" aria-label={`ทบทวนแฟลชการ์ด: ${title}`}>
      <header className="flashcards__top">
        <button type="button" className="flashcards__close" onClick={onClose} aria-label="ปิดแฟลชการ์ด">
          <Icon name="x" size={22} />
        </button>
        <div className="flashcards__title">
          <small>ทบทวนแฟลชการ์ด</small>
          <strong>{title}</strong>
        </div>
        <span className="flashcards__count">{done ? total : Math.min(answered + 1, total)}/{total}</span>
      </header>
      <div className="flashcards__progress" aria-hidden="true">
        <span style={{ width: `${total ? (answered / total) * 100 : 0}%` }} />
      </div>

      {total === 0 ? (
        <div className="flashcards__empty">
          <span className="flashcards__empty-icon"><Icon name="cards" size={36} /></span>
          <strong>ยังสร้างการ์ดไม่ได้</strong>
          <p>เพิ่มเนื้อหาในเคส หรือไฮไลต์คำสำคัญระหว่างอ่าน แล้วการ์ดจะถูกสร้างให้อัตโนมัติ</p>
          <button type="button" className="btn-primary" onClick={onClose}>กลับไปอ่าน</button>
        </div>
      ) : done ? (
        <div className="flashcards__done">
          {score >= 80 && (
            <div className="confetti" aria-hidden="true">
              {Array.from({ length: 28 }, (_, i) => (
                <span
                  key={i}
                  style={{
                    '--x': `${(i * 37) % 100}%`,
                    '--delay': `${(i % 7) * 0.06}s`,
                    '--color': CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                    '--spin': `${(i % 2 ? 1 : -1) * (180 + i * 23)}deg`,
                  } as React.CSSProperties}
                />
              ))}
            </div>
          )}
          <div className="score-ring" style={{ '--score': `${score}` } as React.CSSProperties}>
            <span>{score}%</span>
          </div>
          <h2>{score >= 80 ? 'เยี่ยมมาก พร้อมเข้าเคส!' : score >= 50 ? 'ดีขึ้นเรื่อยๆ นะ' : 'ทบทวนอีกสักรอบดีไหม'}</h2>
          <p>จำได้ตั้งแต่ครั้งแรก {knownFirst} จาก {total} ใบ</p>
          <p className="flashcards__next">
            {missed.length > 0 ? `ใบที่พลาด ${missed.length} ใบจะกลับมาพรุ่งนี้ ที่เหลือเว้นนานขึ้น` : 'ใบที่จำได้จะกลับมาถามใหม่ เว้นนานขึ้นทุกครั้ง'}
          </p>
          <div className="flashcards__done-actions">
            {missed.length > 0 && (
              <button type="button" className="btn-primary" onClick={() => restart(missed)}>
                <Icon name="rotate" size={18} /> ทบทวนใบที่พลาด ({missed.length})
              </button>
            )}
            <button type="button" className="btn-secondary" onClick={() => restart(initialCards)}>
              เริ่มใหม่ทั้งหมด
            </button>
            <button type="button" className="btn-secondary" onClick={onClose}>
              เสร็จแล้ว
            </button>
          </div>
        </div>
      ) : current ? (
        <div className="flashcards__stage">
          <div
            className={`flashcard${flipped ? ' is-flipped' : ''}${leaving ? ` is-leaving-${leaving}` : ''}`}
            style={{ '--card-color': current.color, '--drag': `${dragX}px`, '--tilt': `${dragX / 18}deg` } as React.CSSProperties}
            onClick={() => !flipped && setFlipped(true)}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            role="button"
            tabIndex={0}
            aria-label={flipped ? 'คำตอบ' : 'แตะเพื่อดูคำตอบ'}
          >
            <div className="flashcard__inner">
              <div className="flashcard__face flashcard__front">
                <div className="flashcard__meta">
                  <span className="flashcard__chip">{current.label}</span>
                  <span className="flashcard__case">{current.caseTitle}</span>
                </div>
                {current.image && <CloudImg className="flashcard__image" src={current.image} alt="" draggable={false} />}
                <p className={`flashcard__question${current.kind === 'cloze' ? ' is-cloze' : ''}${current.image ? ' has-image' : ''}`}>{current.question}</p>
                <span className="flashcard__hint"><Icon name="rotate" size={16} /> แตะเพื่อดูคำตอบ</span>
              </div>
              <div className="flashcard__face flashcard__back">
                <div className="flashcard__meta">
                  <span className="flashcard__chip">คำตอบ</span>
                  <span className="flashcard__case">{current.caseTitle}</span>
                </div>
                {current.image && <CloudImg className="flashcard__image is-small" src={current.image} alt="" draggable={false} />}
                {current.answer.length === 1 ? (
                  <p className="flashcard__answer-single">{current.answer[0]}</p>
                ) : current.kind === 'instrument' ? (
                  <div className="flashcard__answer-named">
                    <p className="flashcard__answer-single">{current.answer[0]}</p>
                    {current.answer.slice(1).map((line, i) => <p key={i} className="flashcard__answer-note">{line}</p>)}
                  </div>
                ) : current.ordered ? (
                  <ol className="flashcard__answer is-ordered">
                    {current.answer.map((line, i) => <li key={i}>{line}</li>)}
                  </ol>
                ) : (
                  <ul className="flashcard__answer">
                    {current.answer.map((line, i) => <li key={i}>{line}</li>)}
                  </ul>
                )}
              </div>
            </div>
            {dragX !== 0 && (
              <span className={`flashcard__stamp ${dragX > 0 ? 'is-known' : 'is-again'}`} style={{ opacity: Math.min(1, Math.abs(dragX) / 90) }}>
                {dragX > 0 ? 'จำได้' : 'อีกรอบ'}
              </span>
            )}
          </div>

          <div className="flashcards__actions">
            {flipped ? (
              <>
                <button type="button" className="flashcards__btn is-again" onClick={() => answer('again')}>
                  <Icon name="rotate" size={20} /> <span>ยังไม่แม่น<small>{dayText(nextIn(memory, current.id, false, new Date()))}</small></span>
                </button>
                <button type="button" className="flashcards__btn is-known" onClick={() => answer('known')}>
                  <Icon name="check" size={20} /> <span>จำได้แล้ว<small>{dayText(nextIn(memory, current.id, true, new Date()))}</small></span>
                </button>
              </>
            ) : (
              <button type="button" className="flashcards__btn is-flip" onClick={() => setFlipped(true)}>
                ดูคำตอบ
              </button>
            )}
          </div>
          <p className="flashcards__tip">
            {flipped ? 'ปัดขวา = จำได้ · ปัดซ้าย = อีกรอบ' : 'ลองนึกคำตอบในใจก่อน แล้วค่อยพลิกการ์ด'}
          </p>
        </div>
      ) : null}
    </div>
  )
}
