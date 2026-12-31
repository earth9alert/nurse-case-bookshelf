import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { MIN_PASSWORD, signIn } from '../utils/account'
import { openLink, redeemLink, type OpenedLink } from '../utils/friends'
import { PasswordInput } from './PasswordInput'
import { ToolArt } from './ToolArt'

/**
 * A friend opened the link a member sent (utils/friends.ts): they choose an email and a password
 * for their own roster, or a new password. `onLeave` goes on to the sign-in screen.
 */
export function JoinScreen({ code, onLeave }: { code: string; onLeave: (email?: string, notice?: string) => void }) {
  const [link, setLink] = useState<OpenedLink | null>(null)
  const [problem, setProblem] = useState<{ text: string; gone: boolean } | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const look = useCallback(async () => {
    const r = await openLink(code)
    if (r.ok) setLink(r.data)
    else setProblem({ text: r.error, gone: r.gone })
  }, [code])

  useEffect(() => {
    void look()
  }, [look])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (password.length < MIN_PASSWORD) return setError(`รหัสผ่านต้องยาวอย่างน้อย ${MIN_PASSWORD} ตัว`)
    setBusy(true)
    setError(null)
    const r = await redeemLink(code, email.trim(), password)
    if (!r.ok) {
      setBusy(false)
      if (r.gone) setProblem({ text: r.error, gone: true })
      else setError(r.error)
      return
    }
    // On success the gate opens from onAuthStateChange
    const failed = await signIn(r.data.email, password)
    if (failed) onLeave(r.data.email, 'ตั้งรหัสผ่านแล้ว เข้าสู่ระบบได้เลย')
    else onLeave()
  }

  if (problem) {
    return (
      <div className="pinlock auth">
        <div className="pinlock__inner auth__form">
          <h1 className="pinpad__title">{problem.gone ? 'ลิงก์นี้ใช้ไม่ได้แล้ว' : 'เปิดลิงก์ไม่สำเร็จ'}</h1>
          <p className="pinpad__help" role="alert">{problem.text}</p>
          {!problem.gone && (
            <button type="button" className="shifts__action" onClick={() => { setProblem(null); void look() }}>ลองอีกครั้ง</button>
          )}
          <button type="button" className={problem.gone ? 'shifts__action' : 'pinpad__link'} onClick={() => onLeave()}>ไปหน้าเข้าสู่ระบบ</button>
        </div>
      </div>
    )
  }
  if (!link) return <div className="pinlock auth"><p className="pinpad__help" role="status">กำลังเปิดลิงก์…</p></div>

  const reset = link.kind === 'reset'
  return (
    <div className="pinlock auth">
      <form className="pinlock__inner auth__form" onSubmit={submit}>
        <span className="pinlock__logo" aria-hidden="true"><ToolArt tool="shifts" size={64} /></span>
        <h1 className="pinpad__title">{reset ? 'ตั้งรหัสผ่านใหม่' : link.name ? `ตารางเวรของ ${link.name}` : 'ตารางเวรของคุณ'}</h1>
        <p className="pinpad__help">
          {reset ? 'ใช้กับอีเมลนี้เพื่อเข้าตารางเวรของคุณ' : 'ตั้งอีเมลกับรหัสผ่านไว้เปิดตารางเวรจากเครื่องไหนก็ได้'}
        </p>
        <label className="auth__field">
          <span>อีเมล</span>
          <input
            type="email"
            value={reset ? link.email ?? '' : email}
            readOnly={reset}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            inputMode="email"
            required
            autoFocus={!reset}
            maxLength={254}
          />
        </label>
        <PasswordInput label={`รหัสผ่านใหม่ (อย่างน้อย ${MIN_PASSWORD} ตัว)`} value={password} onChange={setPassword} autoComplete="new-password" autoFocus={reset} />
        {error && <p className="auth__error" role="alert">{error}</p>}
        <button type="submit" className="shifts__action auth__submit" disabled={busy}>
          {busy ? 'กำลังบันทึก…' : reset ? 'บันทึกรหัสผ่าน' : 'สร้างบัญชี'}
        </button>
        {!reset && (
          <p className="pinset__note auth__note">
            เวรและค่าแรงของคุณ คนที่ชวนและเพื่อนคนอื่นไม่เห็นในแอป · ข้อมูลเก็บในฐานข้อมูลของเจ้าของแอป ซึ่งคนดูแลระบบเปิดดูได้
          </p>
        )}
        <button type="button" className="pinpad__link" onClick={() => onLeave()}>มีบัญชีแล้ว เข้าสู่ระบบ</button>
      </form>
    </div>
  )
}
