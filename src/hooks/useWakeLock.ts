import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Keep the screen on while preparing a case (Screen Wake Lock API).
 * The browser drops the lock when the app is hidden; it is taken again on return.
 */
export function useWakeLock() {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator
  const [on, setOn] = useState(false)
  const sentinel = useRef<WakeLockSentinel | null>(null)
  const wanted = useRef(false)

  const acquire = useCallback(async () => {
    if (!supported || sentinel.current) return
    try {
      const lock = await navigator.wakeLock.request('screen')
      sentinel.current = lock
      lock.addEventListener('release', () => {
        if (sentinel.current === lock) sentinel.current = null
      })
    } catch {
      // e.g. low battery mode: give up quietly
      wanted.current = false
      setOn(false)
    }
  }, [supported])

  const toggle = useCallback(async () => {
    if (!supported) return
    if (wanted.current) {
      wanted.current = false
      setOn(false)
      const lock = sentinel.current
      sentinel.current = null
      await lock?.release().catch(() => {})
    } else {
      wanted.current = true
      setOn(true)
      await acquire()
    }
  }, [supported, acquire])

  useEffect(() => {
    if (!supported) return
    const onVisible = () => {
      if (document.visibilityState === 'visible' && wanted.current) void acquire()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      wanted.current = false
      void sentinel.current?.release().catch(() => {})
      sentinel.current = null
    }
  }, [supported, acquire])

  return { supported, on, toggle }
}
