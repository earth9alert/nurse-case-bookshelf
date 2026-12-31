import { useEffect, useState } from 'react'
import { Icon } from './Icon'
import {
  DEFAULT_REMINDERS, disableReminders, enableReminders, LEAD_CHOICES, loadReminders, pushSupport, sendTestReminder,
  updateReminders, type PushSupport, type ReminderPrefs,
} from '../utils/push'

const leadLabel = (m: number) => (m === 0 ? 'ไม่เตือนก่อนเวร' : m % 60 === 0 ? `${m / 60} ชม. ก่อนเวร` : m > 60 ? `${Math.floor(m / 60)} ชม. ${m % 60} นาที ก่อนเวร` : `${m} นาที ก่อนเวร`)

/** Turning shift reminders (push notifications) on for this device */
export function ShiftReminders({ cases }: { cases: boolean }) {
  const [support, setSupport] = useState<PushSupport | null>(null)
  const [on, setOn] = useState(false)
  const [prefs, setPrefs] = useState<ReminderPrefs>(DEFAULT_REMINDERS)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null)

  useEffect(() => {
    let live = true
    void (async () => {
      const s = await pushSupport().catch(() => 'unsupported' as const)
      if (!live) return
      setSupport(s)
      if (s !== 'ok') return
      const saved = await loadReminders().catch((e: Error) => {
        if (live) setMessage({ text: e.message, bad: true })
        return null
      })
      if (live && saved) {
        setOn(true)
        setPrefs(saved)
      }
    })()
    return () => { live = false }
  }, [])

  const run = async (work: () => Promise<void>, done: string) => {
    setBusy(true)
    setMessage(null)
    try {
      await work()
      setMessage({ text: done })
      return true
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'ทำไม่สำเร็จ ลองใหม่อีกครั้ง', bad: true })
      return false
    } finally {
      setBusy(false)
    }
  }

  const change = (next: ReminderPrefs) => {
    const before = prefs
    setPrefs(next)
    if (on) void run(() => updateReminders(next), 'บันทึกแล้ว').then((ok) => { if (!ok) setPrefs(before) })
  }

  if (support === null || support === 'unsupported') return null

  return (
    <section className="shifts__panel reminders" aria-label="แจ้งเตือนก่อนเข้าเวร">
      <h2>แจ้งเตือนก่อนเข้าเวร</h2>
      {support === 'install' && (
        <p className="shifts__section-hint">
          บน iPhone ต้องเพิ่มแอปลงหน้าจอหลักก่อน: ใน Safari แตะปุ่มแชร์ → <strong>เพิ่มไปยังหน้าจอโฮม</strong> แล้วเปิดแอปจากไอคอนนั้น การ์ดนี้จะให้เปิดแจ้งเตือนได้
        </p>
      )}
      {support === 'signedOut' && (
        <p className="shifts__section-hint">เข้าสู่ระบบก่อน ถึงจะเปิดแจ้งเตือนได้ เพราะเซิร์ฟเวอร์ต้องอ่านตารางเวรที่ซิงก์ไว้</p>
      )}
      {support === 'ok' && (
        <>
          <p className="shifts__section-hint">
            เตือนตามตารางเวรล่าสุดในแอป แก้เวรแล้วไม่ต้องตั้งใหม่ · เปิดแยกทีละเครื่อง
          </p>
          <div className="reminders__options">
            <label>
              <span>เตือน</span>
              <select value={prefs.lead} disabled={busy} onChange={(e) => change({ ...prefs, lead: Number(e.target.value) })}>
                {[...LEAD_CHOICES, 0].map((m) => <option key={m} value={m}>{leadLabel(m)}</option>)}
              </select>
            </label>
            <label className="reminders__check">
              <input type="checkbox" checked={prefs.evening} disabled={busy} onChange={(e) => change({ ...prefs, evening: e.target.checked })} />
              <span>เตือนตอน 20.00 ของคืนก่อนเวรเช้าหรือบ่าย{cases && ' พร้อมเคสที่จะเข้า'}</span>
            </label>
          </div>
          <div className="reminders__actions">
            {on ? (
              <>
                <button type="button" className="shifts__action" disabled={busy} onClick={() => void run(sendTestReminder, 'ส่งแล้ว รอสักครู่จะเด้งขึ้นมา')}>
                  <Icon name="bell" size={18} /> ส่งทดสอบ
                </button>
                <button
                  type="button"
                  className="reminders__off"
                  disabled={busy}
                  onClick={() => void run(disableReminders, 'ปิดแจ้งเตือนในเครื่องนี้แล้ว').then((ok) => { if (ok) setOn(false) })}
                >
                  ปิดแจ้งเตือน
                </button>
              </>
            ) : (
              <button
                type="button"
                className="shifts__action"
                disabled={busy || (prefs.lead === 0 && !prefs.evening)}
                onClick={() => void run(() => enableReminders(prefs), 'เปิดแล้ว กด "ส่งทดสอบ" ดูได้เลย').then((ok) => { if (ok) setOn(true) })}
              >
                <Icon name="bell" size={18} /> {busy ? 'กำลังเปิด…' : 'เปิดแจ้งเตือน'}
              </button>
            )}
          </div>
        </>
      )}
      <p className={`reminders__status${message?.bad ? ' is-bad' : ''}`} role="status">{message?.text}</p>
    </section>
  )
}
