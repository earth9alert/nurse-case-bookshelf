import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { AppLogo, Icon } from './Icon'
import { AUTH_LINK_ERROR, AUTH_LINK_TYPE, getSupabase, setCurrentUserId } from '../hooks/useSupabase'
import {
  ACCOUNT_SETTINGS_EVENT, MIN_PASSWORD,
  adoptAccount, changePassword, hasUnsyncedChanges, isDeviceAccount, sendPasswordReset, signIn, signOutAndClear,
} from '../utils/account'
import { listDrafts } from '../utils/caseDraft'

type GateState = 'checking' | 'out' | 'in'

/**
 * The stored session when the token could not be refreshed for lack of a connection: the app
 * still opens offline with what is on the device (the server checks every request anyway).
 */
function storedUser(): { id: string; email?: string } | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? ''
      if (!/^sb-.+-auth-token$/.test(k)) continue
      const user = (JSON.parse(localStorage.getItem(k) ?? 'null') as { user?: { id?: string; email?: string } } | null)?.user
      if (typeof user?.id === 'string') return { id: user.id, email: user.email }
    }
  } catch { /* ignore */ }
  return null
}

/**
 * The saved sign-in, when it belongs to the account whose data is on this device: the app opens
 * with it straight away. Otherwise the client first renews an expired token over the network
 * before saying who is signed in, which kept the screen blank for a round trip on every open
 * after an hour, and for about 25 seconds of retries with no signal. The client still checks the
 * sign-in in the background (and the server checks every request): one that is no longer valid
 * turns into the sign-in screen as before. An invite or reset link waits for the client as before.
 */
function savedSignIn(): { id: string; email?: string } | null {
  if (AUTH_LINK_TYPE || location.hash.includes('access_token=')) return null
  const user = storedUser()
  return user && isDeviceAccount(user.id) ? user : null
}

function PasswordInput({ value, onChange, label, autoComplete, autoFocus }: {
  value: string
  onChange: (v: string) => void
  label: string
  autoComplete: string
  autoFocus?: boolean
}) {
  const [show, setShow] = useState(false)
  return (
    <label className="auth__field">
      <span>{label}</span>
      <span className="auth__pw">
        <input
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          required
          maxLength={72}
        />
        <button type="button" className="auth__eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'} aria-pressed={show}>
          {show ? 'ซ่อน' : 'แสดง'}
        </button>
      </span>
    </label>
  )
}

function SignInScreen() {
  const [mode, setMode] = useState<'sign-in' | 'reset'>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(AUTH_LINK_ERROR ? 'ลิงก์ในอีเมลใช้ไม่ได้หรือหมดอายุแล้ว — ขอลิงก์ใหม่ด้วย "ลืมรหัสผ่าน?"' : null)
  const [sent, setSent] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    if (mode === 'sign-in') {
      const err = await signIn(email, password)
      setBusy(false)
      if (err) setError(err)
      // On success the gate opens from onAuthStateChange
    } else {
      const err = await sendPasswordReset(email)
      setBusy(false)
      if (err) setError(err)
      else setSent(true)
    }
  }

  return (
    <div className="pinlock auth">
      <form className="pinlock__inner auth__form" onSubmit={submit}>
        <span className="pinlock__logo"><AppLogo size={56} /></span>
        <h1 className="pinpad__title">{mode === 'sign-in' ? 'เข้าสู่ระบบ' : 'ลืมรหัสผ่าน'}</h1>
        <p className="pinpad__help">
          {mode === 'sign-in' ? 'ห้องสมุดเคสของทีม · เฉพาะสมาชิกที่ได้รับเชิญ' : 'ใส่อีเมลที่ได้รับเชิญ แล้วเปิดลิงก์ในอีเมลเพื่อตั้งรหัสผ่านใหม่'}
        </p>
        <label className="auth__field">
          <span>อีเมล</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" inputMode="email" required autoFocus maxLength={254} />
        </label>
        {mode === 'sign-in' && <PasswordInput label="รหัสผ่าน" value={password} onChange={setPassword} autoComplete="current-password" />}
        {error && <p className="auth__error" role="alert">{error}</p>}
        {sent && mode === 'reset' && <p className="pinset__done" role="status">ถ้าอีเมลนี้เป็นสมาชิก จะได้รับลิงก์ภายในไม่กี่นาที (ดูในกล่องจดหมายขยะด้วย)</p>}
        <button type="submit" className="shifts__action auth__submit" disabled={busy}>
          {busy ? 'กำลังตรวจสอบ…' : mode === 'sign-in' ? 'เข้าสู่ระบบ' : 'ส่งลิงก์ตั้งรหัสใหม่'}
        </button>
        <button
          type="button"
          className="pinpad__link"
          onClick={() => {
            setMode(mode === 'sign-in' ? 'reset' : 'sign-in')
            setError(null)
            setSent(false)
          }}
        >
          {mode === 'sign-in' ? 'ลืมรหัสผ่าน?' : '← กลับไปเข้าสู่ระบบ'}
        </button>
        {mode === 'sign-in' && <p className="pinset__note auth__note">ยังไม่มีบัญชี? ขอให้ผู้ดูแลส่งคำเชิญไปที่อีเมลของคุณ</p>}
      </form>
    </div>
  )
}

/** New password: after opening an invite or a reset link, and from the account dialog */
function PasswordForm({ onDone, submitLabel }: { onDone: () => void; submitLabel: string }) {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (pw.length < MIN_PASSWORD) return setError(`รหัสผ่านต้องยาวอย่างน้อย ${MIN_PASSWORD} ตัว`)
    if (pw !== pw2) return setError('รหัสผ่านสองช่องไม่ตรงกัน')
    setBusy(true)
    setError(null)
    const err = await changePassword(pw)
    setBusy(false)
    if (err) setError(err)
    else onDone()
  }

  return (
    <form className="pinset" onSubmit={submit}>
      <PasswordInput label={`รหัสผ่านใหม่ (อย่างน้อย ${MIN_PASSWORD} ตัว)`} value={pw} onChange={setPw} autoComplete="new-password" autoFocus />
      <PasswordInput label="ใส่รหัสผ่านใหม่อีกครั้ง" value={pw2} onChange={setPw2} autoComplete="new-password" />
      {error && <p className="auth__error" role="alert">{error}</p>}
      <button type="submit" className="shifts__action" disabled={busy}>{busy ? 'กำลังบันทึก…' : submitLabel}</button>
    </form>
  )
}

function SetPasswordScreen({ invite, onDone }: { invite: boolean; onDone: () => void }) {
  return (
    <div className="pinlock auth">
      <div className="pinlock__inner auth__form">
        <span className="pinlock__logo"><AppLogo size={56} /></span>
        <h1 className="pinpad__title">{invite ? 'ยินดีต้อนรับ! ตั้งรหัสผ่าน' : 'ตั้งรหัสผ่านใหม่'}</h1>
        <p className="pinpad__help">ใช้รหัสผ่านนี้กับอีเมลของคุณเพื่อเข้าแอปจากเครื่องอื่น</p>
        <PasswordForm onDone={onDone} submitLabel="บันทึกรหัสผ่าน" />
      </div>
    </div>
  )
}

function AccountDialog({ email, onClose }: { email: string; onClose: () => void }) {
  const [step, setStep] = useState<'menu' | 'password' | 'sign-out'>('menu')
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const unsynced = step === 'sign-out' && hasUnsyncedChanges()
  /** Cases typed but never saved: these are only on this device */
  const drafts = step === 'sign-out' ? listDrafts().length : 0

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return (
    <div className="pinlock pinlock--settings" role="dialog" aria-modal="true" aria-label="บัญชีผู้ใช้">
      <div className="pinlock__inner">
        <div className="pinlock__bar">
          <h2><Icon name="user" size={20} /> บัญชีผู้ใช้</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="ปิด"><Icon name="x" size={20} /></button>
        </div>
        <div className="pinset">
          <p className="pinset__state">เข้าสู่ระบบด้วย {email || 'บัญชีนี้'}</p>
          {done && <p className="pinset__done" role="status">{done}</p>}

          {step === 'menu' && (
            <div className="pinset__actions">
              <button type="button" className="shifts__action shifts__action--ghost" onClick={() => { setDone(null); setStep('password') }}>เปลี่ยนรหัสผ่าน</button>
              <button type="button" className="shifts__action shifts__action--ghost pinset__off" onClick={() => { setDone(null); setStep('sign-out') }}>ออกจากระบบ</button>
            </div>
          )}

          {step === 'password' && (
            <>
              <PasswordForm submitLabel="เปลี่ยนรหัสผ่าน" onDone={() => { setDone('✅ เปลี่ยนรหัสผ่านแล้ว'); setStep('menu') }} />
              <button type="button" className="pinpad__link" onClick={() => setStep('menu')}>ยกเลิก</button>
            </>
          )}

          {step === 'sign-out' && (
            <>
              <p className="pinset__note">
                ออกจากระบบแล้วข้อมูลของแอปในเครื่องนี้จะถูกลบ (ข้อมูลบน cloud ยังอยู่ครบ เข้าสู่ระบบใหม่แล้วโหลดกลับมา) · ใช้เมื่อคืนเครื่องหรือเครื่องนี้ใช้ร่วมกับคนอื่น
              </p>
              {unsynced && <p className="auth__error" role="alert">⚠️ มีการแก้ไขที่ยังไม่ได้ขึ้น cloud — ต่อเน็ตแล้วรอให้ซิงก์เสร็จก่อน ไม่อย่างนั้นส่วนนั้นจะหาย</p>}
              {drafts > 0 && <p className="auth__error" role="alert">⚠️ มีร่างเคสที่ยังไม่ได้บันทึก {drafts} เคส ออกจากระบบแล้วร่างจะหาย</p>}
              <div className="pinset__actions">
                <button
                  type="button"
                  className="shifts__action pinset__off-solid"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true)
                    await signOutAndClear()
                    location.reload()
                  }}
                >
                  {busy ? 'กำลังออก…' : unsynced ? 'ออกจากระบบทั้งที่ยังไม่ซิงก์' : 'ออกจากระบบและลบข้อมูลในเครื่อง'}
                </button>
                <button type="button" className="shifts__action shifts__action--ghost" onClick={() => setStep('menu')}>ยกเลิก</button>
              </div>
            </>
          )}
          <p className="pinset__note">ทุกคนที่เข้าสู่ระบบเห็นและแก้ไขเคส รูป ตารางเวร โน้ตศัลยแพทย์ และชุดเครื่องมือร่วมกัน · ใบประกอบ/CNEU และแผนวิ่งลู่เห็นเฉพาะบัญชีของคุณ</p>
        </div>
      </div>
    </div>
  )
}

/**
 * Only signed-in members get past this. Without cloud settings (local-only build) the app opens
 * as before.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const client = getSupabase()
  // Read once; the account id must be set before the app's hooks first run
  const [saved] = useState(() => {
    const user = client ? savedSignIn() : null
    if (user) setCurrentUserId(user.id)
    return user
  })
  const [state, setState] = useState<GateState>(client && !saved ? 'checking' : 'in')
  const [email, setEmail] = useState(saved?.email ?? '')
  const [needPassword, setNeedPassword] = useState<'invite' | 'recovery' | null>(AUTH_LINK_TYPE)
  const [account, setAccount] = useState(false)

  useEffect(() => {
    if (!client) return
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setNeedPassword('recovery')
      if (session) {
        adoptAccount(session)
        setCurrentUserId(session.user.id)
        setEmail(session.user.email ?? '')
        setState('in')
        return
      }
      const offline = event === 'INITIAL_SESSION' ? storedUser() : null
      if (offline) {
        setCurrentUserId(offline.id)
        setEmail(offline.email ?? '')
        setState('in')
      } else {
        setCurrentUserId(null)
        setState('out')
      }
    })
    return () => data.subscription.unsubscribe()
  }, [client])

  useEffect(() => {
    const open = () => setAccount(true)
    window.addEventListener(ACCOUNT_SETTINGS_EVENT, open)
    return () => window.removeEventListener(ACCOUNT_SETTINGS_EVENT, open)
  }, [])

  if (state === 'checking') return <div className="pinlock" aria-busy="true" />
  if (state === 'out') return <SignInScreen />
  if (needPassword) return <SetPasswordScreen invite={needPassword === 'invite'} onDone={() => setNeedPassword(null)} />
  return (
    <>
      {children}
      {account && client && <AccountDialog email={email} onClose={() => setAccount(false)} />}
    </>
  )
}
