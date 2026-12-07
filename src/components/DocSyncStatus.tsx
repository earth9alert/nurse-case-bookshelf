import { Icon } from './Icon'
import type { CloudDocStatus } from '../hooks/useCloudDoc'

const STATUS_TEXT: Record<CloudDocStatus, string> = {
  local: 'เก็บในเครื่องนี้',
  loading: 'กำลังโหลดจาก cloud…',
  synced: 'บันทึกบน cloud แล้ว',
  pending: 'รอบันทึกขึ้น cloud…',
  syncing: 'กำลังบันทึกขึ้น cloud…',
  error: 'ยังบันทึกขึ้น cloud ไม่ได้ — จะลองใหม่เอง (ข้อมูลในเครื่องยังอยู่)',
  'missing-table': 'ต้องรัน supabase/shifts-table.sql ใน Supabase ก่อน — ตอนนี้เก็บในเครื่องนี้ไว้ก่อน',
}

/** Where a synced document (notes, sets, licence) is saved right now */
export function DocSyncStatus({ status }: { status: CloudDocStatus }) {
  const icon =
    status === 'synced' ? 'cloudCheck'
      : status === 'local' ? 'device'
        : status === 'error' || status === 'missing-table' ? 'cloudOff'
          : 'sync'
  return (
    <p className={`shifts__sync is-${status}`} role="status">
      <Icon name={icon} size={15} />
      {STATUS_TEXT[status]}
    </p>
  )
}
