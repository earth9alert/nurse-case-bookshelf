import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AppLogo, Icon } from './Icon'
import { JoinScreen } from './JoinScreen'
import { PasswordInput } from './PasswordInput'
import { ToolArt } from './ToolArt'
import { AUTH_LINK_ERROR, AUTH_LINK_TYPE, fetchRole, getSupabase, isFriend, setCurrentUserId, type Role } from '../hooks/useSupabase'
import {
  ACCOUNT_SETTINGS_EVENT, MIN_PASSWORD,
  adoptAccount, changePassword, hasUnsyncedChanges, isDeviceAccount, isRosterDoor, savedRole, sendPasswordReset, signIn, signOutAndClear, wouldLoseEdits,
} from '../utils/account'
import { listDrafts } from '../utils/caseDraft'
import { joinCodeOf } from '../utils/friends'

/**
 * unknown: signed in, but the database could not say yet what this account may see.
 * replace: opening this account would drop another one's edits that are only on this device.
 */
type GateState = 'checking' | 'out' | 'in' | 'unknown' | 'replace'

interface User {
  id: string
  email?: string
}

/** The code of an invitation link that opened the app (utils/friends.ts) */
const JOIN_CODE = joinCodeOf(location.hash)

/**
 * The stored session when the token could not be refreshed for lack of a connection: the app
 * still opens offline with what is on the device (the server checks every request anyway).
 */
function storedUser(): User | null {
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
function savedSignIn(): User | null {
  if (AUTH_LINK_TYPE || location.hash.includes('access_token=')) return null
  const user = storedUser()
  return user && isDeviceAccount(user.id) ? user : null
}

const Logo = () => (
  <span className="pinlock__logo">{isRosterDoor() ? <ToolArt tool="shifts" size={64} /> : <AppLogo size={56} />}</span>
)

function SignInScreen({ knownEmail = '', notice }: { knownEmail?: string; notice?: string }) {
  const [mode, setMode] = useState<'sign-in' | 'reset'>('sign-in')
  const roster = isRosterDoor()
  const [email, setEmail] = useState(knownEmail)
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
        <Logo />
        <h1 className="pinpad__title">{mode === 'reset' ? 'ลืมรหัสผ่าน' : roster ? 'ตารางเวร' : 'เข้าสู่ระบบ'}</h1>
        {notice && mode === 'sign-in' && <p className="pinset__done" role="status">{notice}</p>}
        <p className="pinpad__help">
          {mode === 'reset'
            ? 'ใส่อีเมลที่ได้รับเชิญ แล้วเปิดลิงก์ในอีเมลเพื่อตั้งรหัสผ่านใหม่ · เพื่อนที่ใช้เฉพาะตารางเวร ขอลิงก์จากคนที่ชวนแทน'
            : roster ? 'เข้าสู่ระบบด้วยอีเมลที่ตั้งไว้ตอนเปิดลิงก์เชิญ' : 'ห้องสมุดเคสของทีม · เฉพาะสมาชิกที่ได้รับเชิญ'}
        </p>
        <label className="auth__field">
          <span>อีเมล</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" inputMode="email" required autoFocus={!knownEmail} maxLength={254} />
        </label>
        {mode === 'sign-in' && <PasswordInput label="รหัสผ่าน" value={password} onChange={setPassword} autoComplete="current-password" autoFocus={Boolean(knownEmail)} />}
        {error && <p className="auth__error" role="alert">{error}</p>}
        {sent && mode === 'reset' && <p className="pinset__done" role="status">ถ้าอีเมลนี้เป็นสมาชิก จะได้รับลิงก์ภายในไม่กี่นาที (ดูในกล่องจดหมายขยะด้วย)</p>}
        <button type="submit" className="shifts__action auth__submit" disabled={busy}>
          {busy ? 'กำลังตรวจสอบ…' : mode === 'sign-in' ? 'เข้าสู่ระบบ' : 'ส่งลิงก์ตั้งรหัสใหม่'}
        </button>
        {roster ? (
          <p className="pinset__note auth__note">ลืมรหัสผ่าน หรือยังไม่มีบัญชี? ขอลิงก์จากคนที่ชวนคุณ</p>
        ) : (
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
        )}
        {mode === 'sign-in' && !roster && <p className="pinset__note auth__note">ยังไม่มีบัญชี? ขอให้ผู้ดูแลส่งคำเชิญไปที่อีเมลของคุณ</p>}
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
        <Logo />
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
          <p className="pinset__note">
            {isFriend()
              ? 'ตารางเวรนี้ไม่แสดงให้ใครเห็นในแอป นอกจากบัญชีของคุณ · อยากลบบัญชีและข้อมูลทั้งหมด บอกคนที่ชวนคุณได้เลย'
              : 'สมาชิกทุกคนเห็นและแก้ไขเคส รูป ตารางเวร โน้ตศัลยแพทย์ และชุดเครื่องมือร่วมกัน · ใบประกอบ/CNEU และแผนวิ่งลู่เห็นเฉพาะบัญชีของคุณ · เพื่อนที่ชวนมาใช้ตารางเวรไม่เห็นข้อมูลเหล่านี้'}
          </p>
        </div>
      </div>
    </div>
  )
}

/** Signed in, but there is something to settle before the app can open */
function HoldScreen({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="pinlock auth">
      <div className="pinlock__inner auth__form">
        <Logo />
        <h1 className="pinpad__title">{title}</h1>
        <p className="pinpad__help">{text}</p>
        {children}
      </div>
    </div>
  )
}

/**
 * Only signed-in accounts get past this, and only once it is known what they may see: the whole
 * library (a member) or a roster of their own (a friend). Without cloud settings (local-only
 * build) the app opens as before.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const client = getSupabase()
  // Read once; the account must be set before the app's hooks first run
  const [saved] = useState(() => {
    const user = client ? savedSignIn() : null
    if (user) setCurrentUserId(user.id, savedRole())
    return user
  })
  const [state, setState] = useState<GateState>(client && !saved ? 'checking' : 'in')
  const [user, setUser] = useState<User | null>(saved)
  const [role, setRole] = useState<Role>('member')
  const [needPassword, setNeedPassword] = useState<'invite' | 'recovery' | null>(AUTH_LINK_TYPE)
  const [account, setAccount] = useState(false)
  const [joinCode, setJoinCode] = useState(client ? JOIN_CODE : null)
  const [signInWith, setSignInWith] = useState<{ email?: string; notice?: string }>({})
  /** The account whose role was last asked for */
  const asked = useRef<string | null>(null)

  /** Opens the app for this account; the pages start over if they already ran as something else */
  const open = (who: User, as: Role) => {
    const running = isDeviceAccount(who.id)
    adoptAccount(who.id, as)
    // A friend's app has its own name and address, which are set before the page draws
    if (running || isRosterDoor() !== (as === 'friend')) {
      location.replace(as === 'friend' ? '/?app=roster' : '/')
      return
    }
    setCurrentUserId(who.id, as)
    setState('in')
  }

  /** Asks the database what this account may see. The app may be open already, with the last answer */
  const settle = async (who: User) => {
    const known = isDeviceAccount(who.id)
    const now = await fetchRole()
    if (asked.current !== who.id) return
    if (known && (!now || now === savedRole())) {
      if (now) adoptAccount(who.id, now)
      return
    }
    if (!now) return setState('unknown')
    setRole(now)
    if (wouldLoseEdits(who.id, now)) setState('replace')
    else open(who, now)
  }
  const settleRef = useRef(settle)
  useEffect(() => { settleRef.current = settle })

  useEffect(() => {
    if (!client) return
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setNeedPassword('recovery')
      const who = session
        ? { id: session.user.id, email: session.user.email }
        : event === 'INITIAL_SESSION' ? storedUser() : null
      if (!who) {
        asked.current = null
        setCurrentUserId(null)
        setState('out')
        return
      }
      setUser(who)
      const known = isDeviceAccount(who.id)
      if (!session) {
        // Offline with an expired sign-in: what is on this device can still be opened
        if (known) setCurrentUserId(who.id, savedRole())
        setState(known ? 'in' : 'unknown')
        return
      }
      if (asked.current === who.id) return
      asked.current = who.id
      if (known) setCurrentUserId(who.id, savedRole())
      setState(known ? 'in' : 'checking')
      // Not from in here: the client answers nothing else until this function is done
      window.setTimeout(() => void settleRef.current(who), 0)
    })
    return () => data.subscription.unsubscribe()
  }, [client])

  const leaveLink = (email?: string, notice?: string) => {
    window.history.replaceState(window.history.state, '', location.pathname + location.search)
    setSignInWith({ email, notice })
    setJoinCode(null)
  }
  /** Back to the sign-in screen; what is on this device stays */
  const signOutOnly = () => void client?.auth.signOut({ scope: 'local' })

  useEffect(() => {
    const open = () => setAccount(true)
    window.addEventListener(ACCOUNT_SETTINGS_EVENT, open)
    return () => window.removeEventListener(ACCOUNT_SETTINGS_EVENT, open)
  }, [])

  if (state === 'checking') return <div className="pinlock" aria-busy="true" />
  if (joinCode && state === 'out') return <JoinScreen code={joinCode} onLeave={leaveLink} />
  if (state === 'out') return <SignInScreen knownEmail={signInWith.email} notice={signInWith.notice} />
  if (state === 'unknown') {
    return (
      <HoldScreen title="ยังเปิดบัญชีนี้ไม่ได้" text="ต้องต่ออินเทอร์เน็ตครั้งแรกที่ใช้บัญชีนี้ในเครื่องนี้ ต่อแล้วลองอีกครั้ง">
        <button
          type="button"
          className="shifts__action"
          onClick={() => {
            if (!user) return
            asked.current = user.id
            setState('checking')
            void settle(user)
          }}
        >
          ลองอีกครั้ง
        </button>
        <button type="button" className="pinpad__link" onClick={signOutOnly}>ใช้บัญชีอื่น</button>
      </HoldScreen>
    )
  }
  if (state === 'replace' && user) {
    return (
      <HoldScreen
        title="เครื่องนี้มีงานของอีกบัญชีค้างอยู่"
        text="มีการแก้ไขที่ยังไม่ได้ขึ้น cloud ถ้าเปิดบัญชีนี้ต่อ ส่วนนั้นจะหาย · จะเก็บไว้ ให้กลับไปเข้าสู่ระบบด้วยบัญชีเดิมแล้วรอซิงก์ก่อน"
      >
        <button type="button" className="shifts__action" onClick={signOutOnly}>กลับไปใช้บัญชีเดิม</button>
        <button type="button" className="shifts__action shifts__action--ghost pinset__off" onClick={() => open(user, role)}>ทิ้งส่วนที่ค้าง แล้วเปิดบัญชีนี้</button>
      </HoldScreen>
    )
  }
  if (joinCode) {
    return (
      <HoldScreen title="เครื่องนี้เข้าสู่ระบบอยู่แล้ว" text={`ใช้บัญชี ${user?.email ?? 'เดิม'} อยู่ · ถ้าจะใช้ลิงก์นี้ ให้ออกจากระบบก่อนแล้วเปิดลิงก์อีกครั้ง`}>
        <button type="button" className="shifts__action" onClick={() => leaveLink()}>เปิดแอปด้วยบัญชีเดิม</button>
      </HoldScreen>
    )
  }
  if (needPassword) return <SetPasswordScreen invite={needPassword === 'invite'} onDone={() => setNeedPassword(null)} />
  return (
    <>
      {children}
      {account && client && <AccountDialog email={user?.email ?? ''} onClose={() => setAccount(false)} />}
    </>
  )
}
