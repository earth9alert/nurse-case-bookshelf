import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AppLogo, Icon } from './Icon'
import {
  DELAY_OPTIONS, LOCK_NOW_EVENT, PIN_LENGTH, PIN_SETTINGS_EVENT,
  checkPin, clearPin, delayLabel, hasPin, lockDelay, lockedUntil, recordFail, resetFails, setLockDelay, setPin,
} from '../utils/pinLock'
import { readSweetLocal } from '../utils/sweet'

/** 6 dots and a phone-style number pad; also takes digits from a keyboard */
function PinPad({ title, hint, onComplete, waitUntil = 0, children }: {
  title: string
  hint?: string
  /** Returns an error to show (and clears the dots), or null when the code was right */
  onComplete: (pin: string) => Promise<string | null>
  /** Wrong-code wait: the pad is off until then */
  waitUntil?: number
  children?: ReactNode
}) {
  const [digits, setDigits] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [shake, setShake] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const waiting = waitUntil > now

  useEffect(() => {
    if (!waiting) return
    const t = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(t)
  }, [waiting])

  // Refs as well as state: quick presses must see the latest value, and the code is checked
  // outside a state updater (StrictMode runs updaters twice)
  const digitsRef = useRef('')
  const busyRef = useRef(false)

  const press = useCallback(
    (d: string) => {
      const cur = digitsRef.current
      if (busyRef.current || waiting || cur.length >= PIN_LENGTH) return
      setError(null)
      const next = cur + d
      digitsRef.current = next
      setDigits(next)
      if (next.length < PIN_LENGTH) return
      busyRef.current = true
      setBusy(true)
      void onComplete(next).then((err) => {
        busyRef.current = false
        setBusy(false)
        setNow(Date.now())
        if (err) {
          setError(err)
          setShake((n) => n + 1)
          navigator.vibrate?.(180)
          digitsRef.current = ''
          setDigits('')
        }
      })
    },
    [waiting, onComplete],
  )

  const back = useCallback(() => {
    if (busyRef.current) return
    digitsRef.current = digitsRef.current.slice(0, -1)
    setDigits(digitsRef.current)
  }, [])

  // Number keys on a keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') back()
      else return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [press, back])

  const waitSec = Math.ceil((waitUntil - now) / 1000)

  return (
    <div className="pinpad">
      <p className="pinpad__title">{title}</p>
      <div key={shake} className={`pinpad__dots${shake ? ' is-shake' : ''}`} aria-hidden="true">
        {Array.from({ length: PIN_LENGTH }, (_, i) => <span key={i} className={i < digits.length ? 'is-on' : ''} />)}
      </div>
      <p className={`pinpad__msg${error || waiting ? ' is-error' : ''}`} role="status" aria-live="polite">
        {waiting
          ? `ใส่ผิดหลายครั้ง ลองใหม่ได้ในอีก ${waitSec >= 60 ? `${Math.ceil(waitSec / 60)} นาที` : `${waitSec} วินาที`}`
          : error ?? hint ?? `ใส่แล้ว ${digits.length} จาก ${PIN_LENGTH} หลัก`}
      </p>
      <div className="pinpad__keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" onClick={() => press(d)} disabled={waiting || busy}>{d}</button>
        ))}
        <span />
        <button type="button" onClick={() => press('0')} disabled={waiting || busy}>0</button>
        <button type="button" className="pinpad__back" onClick={back} disabled={!digits.length || busy} aria-label="ลบตัวเลข">
          <Icon name="arrowLeft" size={22} />
        </button>
      </div>
      {children}
    </div>
  )
}

/** Checks a code against the saved one, counting wrong tries */
async function verify(pin: string, onWait: () => void): Promise<string | null> {
  if (lockedUntil() > Date.now()) return 'รอสักครู่ก่อนลองใหม่'
  if (await checkPin(pin)) {
    resetFails()
    return null
  }
  const left = recordFail()
  onWait()
  return left > 0 ? `รหัสไม่ถูกต้อง · ลองได้อีก ${left} ครั้ง` : 'รหัสไม่ถูกต้อง'
}

function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const [until, setUntil] = useState(lockedUntil)
  const [forgot, setForgot] = useState(false)
  const [sweet] = useState(readSweetLocal)

  // Keep app shortcuts (search, dark mode…) from firing behind the lock; Tab still moves focus.
  // Digits and Backspace go on to the pad, which stops them itself (its listener may be added
  // after this one, e.g. when a wait ends).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key) || ['Backspace', 'Tab', 'Enter', ' '].includes(e.key)) return
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  return (
    <div className="pinlock" role="dialog" aria-modal="true" aria-label="ใส่รหัสเพื่อเปิดแอป">
      <div className="pinlock__inner">
        <span className="pinlock__logo"><AppLogo size={56} /></span>
        <PinPad
          title={sweet.on ? `ใส่รหัสหน่อยนะ${sweet.name ? ` ${sweet.name}` : ''} 🌸` : 'ใส่รหัสเพื่อเปิดแอป'}
          waitUntil={until}
          onComplete={async (pin) => {
            const err = await verify(pin, () => setUntil(lockedUntil()))
            if (!err) onUnlock()
            return err
          }}
        >
          <button type="button" className="pinpad__link" onClick={() => setForgot((v) => !v)} aria-expanded={forgot}>ลืมรหัส?</button>
          {forgot && (
            <p className="pinpad__help">
              รหัสเก็บไว้ในเครื่องนี้เท่านั้น ถ้าลืม ให้ลบข้อมูลเว็บไซต์ของแอปนี้ในการตั้งค่าเบราว์เซอร์ (หรือลบแล้วติดตั้งแอปใหม่)
              แล้วเปิดใหม่และเข้าสู่ระบบ — ข้อมูลที่ซิงก์ขึ้น cloud แล้วจะโหลดกลับมา ส่วนที่ยังไม่ได้ซิงก์จะหาย
            </p>
          )}
        </PinPad>
      </div>
    </div>
  )
}

type Step =
  | { kind: 'menu' }
  | { kind: 'new'; notice?: string }
  | { kind: 'confirm'; first: string }
  | { kind: 'current'; next: 'change' | 'off' }

function PinSettings({ onClose, onLockNow }: { onClose: () => void; onLockNow: () => void }) {
  const [enabled, setEnabled] = useState(hasPin)
  const [step, setStep] = useState<Step>(() => (hasPin() ? { kind: 'menu' } : { kind: 'new' }))
  const [delay, setDelay] = useState(lockDelay)
  const [done, setDone] = useState<string | null>(null)
  const [until, setUntil] = useState(lockedUntil)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return (
    <div className="pinlock pinlock--settings" role="dialog" aria-modal="true" aria-labelledby="pin-settings-title">
      <div className="pinlock__inner">
        <div className="pinlock__bar">
          <h2 id="pin-settings-title"><Icon name="lock" size={20} /> ล็อกด้วยรหัส</h2>
          <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="ปิด"><Icon name="x" size={20} /></button>
        </div>

        {step.kind === 'menu' && (
          <div className="pinset">
            {done && <p className="pinset__done" role="status">{done}</p>}
            <p className="pinset__state">{enabled ? '🔒 เปิดใช้อยู่ · ต้องใส่รหัสทุกครั้งที่เปิดแอป' : 'ยังไม่ได้ตั้งรหัส'}</p>
            {enabled ? (
              <>
                <label className="pinset__field">
                  <span>ล็อกอีกครั้งเมื่อ</span>
                  <select
                    value={delay}
                    onChange={(e) => {
                      const m = Number(e.target.value)
                      setLockDelay(m)
                      setDelay(m)
                    }}
                  >
                    {DELAY_OPTIONS.map((m) => <option key={m} value={m}>{delayLabel(m)}</option>)}
                  </select>
                </label>
                <div className="pinset__actions">
                  <button type="button" className="shifts__action" onClick={onLockNow}>🔒 ล็อกตอนนี้</button>
                  <button type="button" className="shifts__action shifts__action--ghost" onClick={() => setStep({ kind: 'current', next: 'change' })}>เปลี่ยนรหัส</button>
                  <button type="button" className="shifts__action shifts__action--ghost pinset__off" onClick={() => setStep({ kind: 'current', next: 'off' })}>ปิดการล็อก</button>
                </div>
              </>
            ) : (
              <button type="button" className="shifts__action" onClick={() => setStep({ kind: 'new' })}>ตั้งรหัส 6 หลัก</button>
            )}
            <p className="pinset__note">
              รหัสเก็บแบบเข้ารหัสไว้ในเครื่องนี้เท่านั้น แต่ละเครื่องตั้งแยกกัน · ช่วยกันคนอื่นหยิบเครื่องไปเปิดดู
              แต่ไม่ได้เข้ารหัสข้อมูลในแอป · อย่าใช้รหัสเดียวกับรหัสธนาคาร
            </p>
          </div>
        )}

        {step.kind === 'new' && (
          <PinPad
            key="new"
            title="ตั้งรหัสใหม่ 6 หลัก"
            hint={step.notice ?? 'เลือกเลขที่จำได้ แต่เดายาก (ไม่ใช่ 123456 หรือวันเกิด)'}
            onComplete={async (pin) => {
              if (/^(\d)\1{5}$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) return 'รหัสนี้เดาง่ายเกินไป ลองเลขอื่น'
              setStep({ kind: 'confirm', first: pin })
              return null
            }}
          />
        )}

        {step.kind === 'confirm' && (
          <PinPad
            key="confirm"
            title="ใส่รหัสอีกครั้งเพื่อยืนยัน"
            onComplete={async (pin) => {
              if (pin !== step.first) {
                setStep({ kind: 'new', notice: 'รหัสไม่ตรงกัน เริ่มตั้งใหม่อีกครั้ง' })
                return null
              }
              await setPin(pin)
              setEnabled(true)
              setDone('✅ ตั้งรหัสแล้ว ครั้งต่อไปที่เปิดแอปจะต้องใส่รหัสนี้')
              setStep({ kind: 'menu' })
              return null
            }}
          />
        )}

        {step.kind === 'current' && (
          <PinPad
            key={`current-${step.next}`}
            title={step.next === 'off' ? 'ใส่รหัสปัจจุบันเพื่อปิดการล็อก' : 'ใส่รหัสปัจจุบัน'}
            waitUntil={until}
            onComplete={async (pin) => {
              const err = await verify(pin, () => setUntil(lockedUntil()))
              if (err) return err
              if (step.next === 'off') {
                clearPin()
                setEnabled(false)
                setDone('ปิดการล็อกแล้ว')
                setStep({ kind: 'menu' })
              } else {
                setStep({ kind: 'new' })
              }
              return null
            }}
          >
            <button type="button" className="pinpad__link" onClick={() => setStep({ kind: 'menu' })}>ยกเลิก</button>
          </PinPad>
        )}
      </div>
    </div>
  )
}

/**
 * Wraps the app: shows the lock screen when a code is set (on opening, and on coming back after
 * the chosen time away). The app keeps running behind it, hidden and unreachable, so syncing goes on.
 */
export function PinGate({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState(hasPin)
  const [settings, setSettings] = useState(false)
  const hiddenAt = useRef<number | null>(null)

  useEffect(() => {
    const onVisibility = () => {
      if (!hasPin()) return
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now()
        // "Lock at once" locks before the app switcher takes its snapshot
        if (lockDelay() === 0) setLocked(true)
      } else if (hiddenAt.current !== null) {
        if (Date.now() - hiddenAt.current >= lockDelay() * 60_000) setLocked(true)
        hiddenAt.current = null
      }
    }
    const onLockNow = () => {
      if (!hasPin()) return
      setSettings(false)
      setLocked(true)
    }
    const onSettings = () => setSettings(true)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener(LOCK_NOW_EVENT, onLockNow)
    window.addEventListener(PIN_SETTINGS_EVENT, onSettings)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener(LOCK_NOW_EVENT, onLockNow)
      window.removeEventListener(PIN_SETTINGS_EVENT, onSettings)
    }
  }, [])

  return (
    <>
      <div className={`pin-gate${locked ? ' is-locked' : ''}`} inert={locked || settings} aria-hidden={locked || undefined}>
        {children}
      </div>
      {locked && <LockScreen onUnlock={() => setLocked(false)} />}
      {!locked && settings && (
        <PinSettings
          onClose={() => setSettings(false)}
          onLockNow={() => {
            setSettings(false)
            setLocked(true)
          }}
        />
      )}
    </>
  )
}
