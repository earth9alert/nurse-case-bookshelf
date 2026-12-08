import { useEffect, useRef } from 'react'
import { Icon } from './Icon'
import { sweetGreeting, sweetNote, sweetSub, type SweetDoc } from '../utils/sweet'

/** Settings for "ข้อความจากแฟน": on/off, her name, how it is signed, and his own message */
export function SweetSettings({ value, onChange, onClose }: {
  value: SweetDoc
  onChange: (next: SweetDoc) => void
  onClose: () => void
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const now = new Date()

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

  const set = (patch: Partial<SweetDoc>) => onChange({ ...value, ...patch })

  return (
    <div className="pinlock pinlock--settings" role="dialog" aria-modal="true" aria-labelledby="sweet-title">
      <div className="pinlock__inner">
        <div className="pinlock__bar">
          <h2 id="sweet-title"><span aria-hidden="true">💌</span> ข้อความจากแฟน</h2>
          <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="ปิด"><Icon name="x" size={20} /></button>
        </div>
        <div className="pinset">
          <p className="pinset__note">
            คำทักทาย กำลังใจก่อนขึ้นเวร และคำเตือนให้พัก จะเปลี่ยนเป็นน้ำเสียงของคนที่เป็นห่วง พร้อมโน้ตสั้น ๆ วันละข้อความบนหน้าแรก
            · ตั้งไว้กับบัญชีนี้เท่านั้น สมาชิกคนอื่นไม่เห็น
          </p>

          <label className="sweet__switch">
            <span>เปิดข้อความจากแฟน</span>
            <input type="checkbox" checked={value.on} onChange={(e) => set({ on: e.target.checked })} />
          </label>

          <label className="auth__field">
            <span>เรียกเธอว่า</span>
            <input value={value.name} onChange={(e) => set({ name: e.target.value })} maxLength={30} placeholder="เช่น สมาย" />
          </label>

          <label className="auth__field">
            <span>ลงชื่อท้ายโน้ตว่า</span>
            <input value={value.from} onChange={(e) => set({ from: e.target.value })} maxLength={30} placeholder="เช่น แฟน, เค้า" />
          </label>

          <label className="auth__field sweet__field">
            <span>ข้อความของคุณเอง (ไม่ใส่ก็ได้ จะสุ่มโน้ตให้วันละข้อความ)</span>
            <textarea value={value.note} onChange={(e) => set({ note: e.target.value })} maxLength={280} placeholder="เช่น วันนี้กลับมาเดี๋ยวทำกับข้าวรอนะ" />
          </label>

          <p className="pinset__state">ตัวอย่างบนหน้าแรก</p>
          <p className="sweet__preview">
            <strong>{sweetGreeting(now.getHours(), value.name.trim())} 🌸</strong>
            <br />
            {sweetSub(now)}
            <br />
            💌 {sweetNote({ ...value, note: value.note.trim() }, now)}
            {value.from.trim() && <> — {value.from.trim()} 💕</>}
          </p>
        </div>
      </div>
    </div>
  )
}
