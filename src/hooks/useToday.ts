import { useEffect, useState } from 'react'
import { dayNumber } from '../utils/studyMemory'

/**
 * Today (see dayNumber). The phone keeps the app open for days, so it is looked at again on
 * coming back to the app and every minute; the page is only drawn again when the day has changed.
 */
export function useToday(): number {
  const [today, setToday] = useState(() => dayNumber(new Date()))
  useEffect(() => {
    const check = () => setToday(dayNumber(new Date()))
    const onVisible = () => { if (!document.hidden) check() }
    const id = window.setInterval(check, 60_000)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  return today
}
