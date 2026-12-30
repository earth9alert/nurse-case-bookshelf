import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './Icon'
import { SeasonThumb } from './SeasonScene'
import type { SeasonChoice } from '../hooks/useSeason'
import { gallery, wornOn } from '../season/calendar'
import { LOOKS, occasionName, SHOWN_AT } from '../season/looks'

/** Settings for the seasonal look: by the calendar, one kept on, or the app's own rose */
export function SeasonSettings({ choice, onChoose, dark, onClose }: {
  choice: SeasonChoice
  onChoose: (next: SeasonChoice) => void
  dark: boolean
  onClose: () => void
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const [now] = useState(() => new Date())
  const looks = useMemo(() => gallery(now), [now])
  const worn = wornOn(now)
  const wornName = worn.occasion ? occasionName(worn.occasion) : LOOKS[worn.look].name

  useEffect(() => {
    const from = document.activeElement
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      // Back to the button it was opened with
      if (from instanceof HTMLElement) from.focus({ preventScroll: true })
    }
  }, [onClose])

  const radio = (value: SeasonChoice) => ({ type: 'radio' as const, name: 'season', checked: choice === value, onChange: () => onChoose(value) })

  return (
    <div className="pinlock pinlock--settings" role="dialog" aria-modal="true" aria-labelledby="season-title">
      <div className="pinlock__inner season-set">
        <div className="pinlock__bar">
          <h2 id="season-title">รูปลักษณ์ตามฤดูกาล</h2>
          <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="ปิด"><Icon name="x" size={20} /></button>
        </div>

        <fieldset className="season-set__ways" aria-label="วิธีเลือกรูปลักษณ์">
          <label>
            <input {...radio('auto')} />
            <span><strong>เปลี่ยนเองตามวันจริง</strong><small>วันนี้เป็น{wornName} ท้องฟ้าตามเวลาและฝนจริง</small></span>
          </label>
          <label>
            <input {...radio('off')} />
            <span><strong>แบบเดิม</strong><small>สีชมพู ไม่มีภาพบนหน้าหลัก</small></span>
          </label>
        </fieldset>

        <fieldset className="season-set__looks">
          <legend>หรือเลือกแบบที่ชอบใช้ค้างไว้</legend>
          {looks.map(({ look, when }) => (
            <label key={look} className="season-card">
              <input {...radio(look)} />
              <span className="season-card__art">
                <SeasonThumb look={look} phase={SHOWN_AT[look] ?? 'day'} dark={dark} date={now} />
                <Icon name="check" size={16} />
              </span>
              <strong>{LOOKS[look].name}</strong>
              <small>{when}</small>
            </label>
          ))}
        </fieldset>
        <p className="pinset__note">ตั้งไว้เฉพาะเครื่องนี้ เครื่องอื่นเลือกต่างกันได้</p>
      </div>
    </div>
  )
}
