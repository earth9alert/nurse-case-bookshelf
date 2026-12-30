import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { fullTitle, type Letter } from '../utils/ourDays'

/** From the seal breaking to the sheet out of the envelope */
const OPENING_MS = 1500

/** A letter of a special day: a sealed envelope, then the sheet. One already read comes open. */
export function LetterDialog({ letter: { day, date, opened }, to, from, onOpened, onClose }: {
  letter: Letter
  to: string
  from: string
  onOpened: () => void
  onClose: () => void
}) {
  const [state, setState] = useState<'sealed' | 'opening' | 'open'>(opened ? 'open' : 'sealed')
  const firstRef = useRef<HTMLButtonElement>(null)
  const sheetRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const back = document.activeElement
    firstRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      if (back instanceof HTMLElement) back.focus({ preventScroll: true })
    }
  }, [onClose])

  useEffect(() => {
    if (state === 'open') { sheetRef.current?.focus({ preventScroll: true }); return }
    if (state !== 'opening') return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const id = window.setTimeout(() => setState('open'), calm ? 0 : OPENING_MS)
    return () => window.clearTimeout(id)
  }, [state])

  const open = () => {
    if (state !== 'sealed') return
    setState('opening')
    onOpened()
  }

  return (
    <div className="letter" role="dialog" aria-modal="true" aria-label={`จดหมาย${fullTitle(day)}`}>
      <button type="button" className="icon-btn letter__close" onClick={onClose} aria-label="ปิดจดหมาย"><Icon name="x" size={20} /></button>
      {state === 'open' ? (
        <article className="letter__sheet" ref={sheetRef} tabIndex={-1}>
          <p className="letter__date">{date.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <p className="letter__to">ถึง {to}</p>
          <p className="letter__body">{day.note}</p>
          {from && <p className="letter__from">{from}</p>}
        </article>
      ) : (
        <>
          <button ref={firstRef} type="button" className={`envelope is-${state}`} onClick={open} aria-label={`เปิดจดหมาย${fullTitle(day)}`}>
            <span className="envelope__back" />
            <span className="envelope__sheet" />
            <span className="envelope__front" />
            <span className="envelope__flap" />
            <span className="envelope__seal"><Icon name="heart" size={26} filled /></span>
            <span className="envelope__to">ถึง {to}</span>
          </button>
          <p className="letter__hint" aria-hidden="true">{state === 'sealed' ? 'แตะซองเพื่อเปิด' : ' '}</p>
        </>
      )}
    </div>
  )
}
