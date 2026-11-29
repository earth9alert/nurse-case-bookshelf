import { useEffect, useState } from 'react'
import type { SyncStatus } from '../hooks/useCases'

const LABELS: Record<SyncStatus, { icon: string; label: string; detail: string }> = {
  local: { icon: '📱', label: 'ในเครื่อง', detail: 'บันทึกในเครื่องนี้ (ไม่ได้ตั้งค่า cloud)' },
  loading: { icon: '⏳', label: 'กำลังโหลด', detail: 'กำลังโหลดข้อมูลจาก cloud' },
  synced: { icon: '☁️', label: 'ซิงก์แล้ว', detail: 'ข้อมูลตรงกับ cloud แล้ว' },
  pending: { icon: '✎', label: 'รอซิงก์', detail: 'มีการแก้ไข กำลังรอส่งขึ้น cloud' },
  syncing: { icon: '⟳', label: 'กำลังซิงก์', detail: 'กำลังส่งข้อมูลขึ้น cloud' },
  error: { icon: '⚠️', label: 'ซิงก์ไม่ได้', detail: 'ส่งข้อมูลขึ้น cloud ไม่สำเร็จ — ข้อมูลยังอยู่ในเครื่อง จะลองใหม่อัตโนมัติ' },
}

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

export function SyncBadge({ status }: { status: SyncStatus }) {
  const online = useOnline()
  const effective = !online && status !== 'local'
    ? { icon: '📴', label: 'ออฟไลน์', detail: 'ไม่มีอินเทอร์เน็ต — แก้ไขได้ตามปกติ จะซิงก์เมื่อกลับมาออนไลน์' }
    : LABELS[status]
  const tone = !online && status !== 'local' ? 'offline' : status

  return (
    <span className={`sync-badge sync-badge--${tone}`} title={effective.detail} role="status" aria-label={effective.detail}>
      <span className="sync-badge__icon" aria-hidden="true">{effective.icon}</span>
      <span className="sync-badge__label">{effective.label}</span>
    </span>
  )
}
