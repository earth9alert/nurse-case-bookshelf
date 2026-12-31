import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Icon } from './Icon'
import { useDialogFocus } from '../hooks/useDialogFocus'
import { getCurrentUserId } from '../hooks/useSupabase'
import { copyText } from '../utils/copyText'
import {
  cancelInvite, inviteText, listFriends, newLink, removeFriend, resetText, type Friend, type OpenInvite,
} from '../utils/friends'

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'ทำไม่สำเร็จ ลองใหม่อีกครั้ง')
const nameOf = (f: { name: string; email?: string }) => f.name || f.email || 'ไม่ได้ใส่ชื่อ'

/** A link just made: it can only be sent from here, as just its fingerprint is kept */
interface Made {
  text: string
  title: string
}

function SendLink({ made, onDone }: { made: Made; onDone: () => void }) {
  const [copied, setCopied] = useState<string | null>(null)
  const share = async () => {
    try {
      await navigator.share({ text: made.text })
    } catch { /* closed without choosing anyone */ }
  }
  return (
    <div className="friend-link" role="group" aria-label={made.title}>
      <strong>{made.title}</strong>
      <p className="friend-link__text">{made.text}</p>
      <div className="friend-link__actions">
        {typeof navigator.share === 'function' && (
          <button type="button" className="shifts__action" onClick={() => void share()}><Icon name="upload" size={18} /> ส่งให้เพื่อน</button>
        )}
        <button
          type="button"
          className={`shifts__action${typeof navigator.share === 'function' ? ' shifts__action--ghost' : ''}`}
          onClick={() => void copyText(made.text).then((ok) => setCopied(ok ? 'คัดลอกแล้ว วางในแชตได้เลย' : 'คัดลอกไม่ได้ กดค้างที่ข้อความด้านบนแล้วคัดลอกเอง'))}
        >
          <Icon name="copy" size={18} /> คัดลอก
        </button>
      </div>
      <p className="pinset__note" role="status">{copied ?? 'ส่งก่อนปิดหน้านี้ ลิงก์นี้เปิดดูซ้ำไม่ได้ · ใครได้ลิงก์ไปก็ใช้ได้ ส่งให้เจ้าตัวเท่านั้น'}</p>
      <button type="button" className="pinpad__link" onClick={onDone}>ส่งแล้ว</button>
    </div>
  )
}

function FriendsDialog({ onClose }: { onClose: () => void }) {
  const [friends, setFriends] = useState<Friend[] | null>(null)
  const [invites, setInvites] = useState<OpenInvite[]>([])
  const [name, setName] = useState('')
  const [made, setMade] = useState<Made | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useDialogFocus(ref)

  const load = useCallback(async () => {
    try {
      const all = await listFriends()
      setFriends(all.friends)
      setInvites(all.invites)
    } catch (e) {
      setError(errorText(e))
    }
  }, [])

  useEffect(() => {
    void load()
    ref.current?.querySelector('button')?.focus()
  }, [load])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      await work()
      await load()
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }

  const invite = (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const who = name.trim()
    void run(async () => {
      setMade({ text: inviteText(await newLink(who)), title: who ? `ลิงก์ของ ${who}` : 'ลิงก์ของเพื่อน' })
      setName('')
    })
  }

  return (
    <div className="pinlock pinlock--settings" role="dialog" aria-modal="true" aria-labelledby="friends-title" ref={ref}>
      <div className="pinlock__inner">
        <div className="pinlock__bar">
          <h2 id="friends-title"><Icon name="calendar" size={20} /> ชวนเพื่อนมาใช้ตารางเวร</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="ปิด"><Icon name="x" size={20} /></button>
        </div>
        <div className="pinset">
          <p className="pinset__note">
            เพื่อนเริ่มจากตารางว่างของตัวเอง ลงเวร คิดเงิน และนับวันลาได้ แต่ไม่เห็นเวร เงิน เคส หรือรูปของเรา · ในแอป เราก็ไม่เห็นเวรของเพื่อน
          </p>
          {error && <p className="auth__error" role="alert">{error}</p>}
          {done && <p className="pinset__done" role="status">{done}</p>}

          {made ? <SendLink made={made} onDone={() => setMade(null)} /> : (
            <form className="friend-new" onSubmit={invite}>
              <label className="auth__field">
                <span>ชื่อเพื่อน</span>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="เช่น เมย์" autoComplete="off" required />
              </label>
              <button type="submit" className="shifts__action" disabled={busy}>{busy ? 'กำลังทำ…' : 'สร้างลิงก์เชิญ'}</button>
            </form>
          )}

          {invites.length > 0 && (
            <section>
              <h3 className="friend-list__title">ลิงก์ที่ยังไม่ได้ใช้</h3>
              <ul className="friend-list">
                {invites.map((l) => (
                  <li key={l.id}>
                    <span><strong>{nameOf(l)}</strong><small>ใช้ได้ถึง {shortDate(l.expires)}</small></span>
                    <button type="button" disabled={busy} onClick={() => void run(async () => { await cancelInvite(l.id); setDone('ยกเลิกลิงก์แล้ว') })}>ยกเลิกลิงก์</button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {friends === null && !error && <p className="pinset__note" role="status">กำลังโหลดรายชื่อ…</p>}
          {friends && friends.length > 0 && (
            <section>
              <h3 className="friend-list__title">เพื่อนที่ใช้อยู่ {friends.length} คน</h3>
              <ul className="friend-list">
                {friends.map((f) => (
                  <li key={f.id}>
                    <span><strong>{nameOf(f)}</strong><small>{f.name && `${f.email} · `}เริ่มใช้ {shortDate(f.since)}</small></span>
                    {removing === f.id ? (
                      <div className="friend-list__confirm">
                        <p>ลบบัญชี ตารางเวร และค่าแรงทั้งหมดของ {nameOf(f)} กู้คืนไม่ได้</p>
                        <button
                          type="button"
                          className="is-danger"
                          disabled={busy}
                          onClick={() => void run(async () => {
                            await removeFriend(f.id)
                            setRemoving(null)
                            setDone(`ลบบัญชีของ ${nameOf(f)} แล้ว`)
                          })}
                        >
                          ลบบัญชี
                        </button>
                        <button type="button" onClick={() => setRemoving(null)}>ไม่ลบ</button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void run(async () => {
                            setMade({ text: resetText(await newLink(f.name, f.id)), title: `ลิงก์ตั้งรหัสผ่านใหม่ของ ${nameOf(f)}` })
                          })}
                        >
                          ลืมรหัสผ่าน
                        </button>
                        <button type="button" className="is-danger" disabled={busy} onClick={() => setRemoving(f.id)}>ลบ</button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

/** On the shared roster: gives friends a roster of their own. Needs an account, so not in a local-only build */
export function FriendsLink() {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  if (!getCurrentUserId()) return null
  return (
    <>
      <button type="button" className="shifts__year-link" onClick={() => setOpen(true)}>
        <Icon name="gift" size={20} />
        <span>
          <strong>ชวนเพื่อนมาใช้ตารางเวร</strong>
          <small>เพื่อนได้ตารางว่างของตัวเอง ไม่ใช่ตารางของเรา</small>
        </span>
        <Icon name="chevronRight" size={18} />
      </button>
      {open && <FriendsDialog onClose={close} />}
    </>
  )
}
