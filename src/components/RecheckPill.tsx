import { useEffect, useRef } from 'react'
import { POSITION_SHORT, type PositionId } from '../data/positionNames'
import { useRecheck } from '../utils/recheck'
import { Icon } from './Icon'

/** The re-check timer, on every page but its own */
export function RecheckPill({ away, onOpen }: { away: boolean; onOpen: (id: PositionId) => void }) {
  const t = useRecheck()
  const due = !!t?.due, told = useRef(false)
  useEffect(() => {
    if (due && !told.current) navigator.vibrate?.([220, 120, 220])
    told.current = due
  }, [due])
  if (!t || !away) return null
  return (
    <button type="button" className={`recheck-pill${due ? ' is-due' : ''}`} onClick={() => onOpen(t.id)}>
      <Icon name={due ? 'bell' : 'clock'} size={18} />
      <span role={due ? 'alert' : undefined}>{due ? `ถึงเวลาตรวจจุดกดทับ ท่า${POSITION_SHORT[t.id]}` : `ตรวจจุดกดทับในอีก ${t.text}`}</span>
    </button>
  )
}
