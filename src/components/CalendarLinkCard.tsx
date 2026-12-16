import { useEffect, useState } from 'react'
import { DocSyncStatus } from './DocSyncStatus'
import { Icon } from './Icon'
import { useCloudDoc } from '../hooks/useCloudDoc'
import {
  CALENDAR_LINK_DOC_KEY, CALENDAR_LINK_STORAGE_KEY, calendarPath, checkCalendarLink, newCalendarToken, parseCalendarLink,
  type CalendarLinkCheck,
} from '../utils/calendarLink'
import { copyText } from '../utils/copyText'

const PROBLEM: Record<Exclude<CalendarLinkCheck, 'ok'>, string> = {
  off: 'ลิงก์นี้ใช้ไม่ได้แล้ว ยกเลิกแล้วสร้างใหม่ได้เลย',
  setup: 'ยังใช้ไม่ได้ ต้องรัน supabase/calendar-link.sql ใน Supabase หนึ่งครั้งก่อน',
  unreachable: 'ตรวจลิงก์ไม่สำเร็จ เช็กอินเทอร์เน็ตแล้วลองใหม่',
}

/** Subscribe the phone's calendar to the roster, so its widget shows the shifts without opening the app */
export function CalendarLinkCard() {
  const { value: { token }, update, status } =
    useCloudDoc(CALENDAR_LINK_DOC_KEY, CALENDAR_LINK_STORAGE_KEY, parseCalendarLink, true)
  const [check, setCheck] = useState<{ token: string; result: CalendarLinkCheck } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null)
  const [confirmCancel, setConfirmCancel] = useState(false)

  // Once the link is saved in the cloud, try it the way the phone will
  useEffect(() => {
    if (!token || status !== 'synced') return
    let live = true
    void checkCalendarLink(token).then((result) => { if (live) setCheck({ token, result }) })
    return () => { live = false }
  }, [token, status, attempt])

  // The link reads the cloud copy of the roster
  if (status === 'local') return null

  const result = token && check?.token === token ? check.result : null
  const path = token ? calendarPath(token) : ''

  const create = () => {
    setCopied(null)
    update(() => ({ token: newCalendarToken() }))
  }
  const cancel = () => {
    if (!confirmCancel) {
      setConfirmCancel(true)
      return
    }
    setConfirmCancel(false)
    setCheck(null)
    update(() => ({ token: null }))
  }

  return (
    <section className="shifts__panel cal-link" aria-label="ดูเวรบนหน้าจอ iPhone">
      <h2>ดูเวรบนหน้าจอ iPhone</h2>
      <p className="shifts__section-hint">
        ให้แอปปฏิทินของ iPhone ดึงเวรไปแสดงเอง แล้ววางวิดเจ็ตปฏิทินไว้ที่หน้าจอโฮมหรือหน้าจอล็อก แก้เวรในแอปแล้วปฏิทินเปลี่ยนตาม
      </p>

      {!token && (
        <button type="button" className="shifts__action" onClick={create} disabled={status !== 'synced'}>
          <Icon name="calendar" size={18} /> สร้างลิงก์ปฏิทิน
        </button>
      )}

      {token && result === 'ok' && (
        <>
          <div className="cal-link__actions">
            <a className="shifts__action" href={`webcal://${location.host}${path}`}>
              <Icon name="calendar" size={18} /> เพิ่มลงปฏิทิน iPhone
            </a>
            <button
              type="button"
              className="shifts__action shifts__action--ghost"
              onClick={() => void copyText(location.origin + path).then((ok) => setCopied(ok ? 'ok' : 'fail'))}
            >
              <Icon name={copied === 'ok' ? 'check' : 'copy'} size={18} /> {copied === 'ok' ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}
            </button>
          </div>
          {copied === 'fail' && <p className="shifts__section-hint" role="status">คัดลอกไม่ได้ ใช้ปุ่มเพิ่มลงปฏิทินแทน</p>}
          <details className="cal-link__steps">
            <summary>วิธีวางวิดเจ็ต</summary>
            <ol>
              <li>กด "เพิ่มลงปฏิทิน iPhone" แล้วยืนยันการสมัครรับปฏิทิน</li>
              <li>กดค้างที่ว่างบนหน้าจอโฮม แตะ "แก้ไข" แล้วเลือกเพิ่มวิดเจ็ต "ปฏิทิน"</li>
              <li>
                อยากให้อัปเดตไว ไปที่การตั้งค่าของ iPhone หัวข้อบัญชีปฏิทิน แตะ "ดึงข้อมูลใหม่" แล้วเลือกรอบที่ถี่ขึ้น
              </li>
            </ol>
            <p>เวรดึกเริ่มเที่ยงคืน ปฏิทินจึงวางไว้ในวันถัดไป และเขียนกำกับว่าเป็นคืนวันที่เท่าไร</p>
            <p>ถ้าเคยส่งออกไฟล์เวรลงปฏิทินไว้ ให้ลบรายการเก่า ไม่งั้นจะเห็นเวรซ้ำ</p>
          </details>
        </>
      )}

      {token && status === 'synced' && result !== 'ok' && (
        <p className="cal-link__state" role="status">
          {result ? PROBLEM[result] : 'กำลังตรวจลิงก์…'}
          {result && result !== 'off' && (
            <button type="button" onClick={() => { setCheck(null); setAttempt((n) => n + 1) }}>ตรวจอีกครั้ง</button>
          )}
        </p>
      )}

      {status !== 'synced' && <DocSyncStatus status={status} />}

      {token && (
        <>
          <p className="shifts__section-hint cal-link__privacy">
            ใครมีลิงก์นี้ก็เห็นวันที่และชื่อเวรได้โดยไม่ต้องเข้าระบบ อย่าส่งต่อ · ในลิงก์ไม่มีชื่อเพื่อนร่วมทีม เคส OT วันลา หรือค่าแรง
          </p>
          <button
            type="button"
            className={`cal-link__cancel${confirmCancel ? ' is-confirm' : ''}`}
            onClick={cancel}
            onBlur={() => setConfirmCancel(false)}
          >
            {confirmCancel ? 'แตะอีกครั้งเพื่อยกเลิก ปฏิทินจะไม่แสดงเวรแล้ว' : 'ยกเลิกลิงก์นี้'}
          </button>
        </>
      )}
    </section>
  )
}
