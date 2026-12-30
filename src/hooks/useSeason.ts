import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { type LookId, type Occasion, wornOn } from '../season/calendar'
import { accentOf, LOOKS, phaseAt, whenLabel, type Phase } from '../season/looks'
import { homeSpot, type Spot } from '../utils/daylight'
import { rainingNow, type Forecast } from '../utils/weather'
import { celebrationOn, type Celebration, type OurDay } from '../utils/ourDays'
import { useToday } from './useToday'

/** Kept on this device, like dark mode */
export const SEASON_STORAGE_KEY = 'nurse-bookshelf-season'
/** Window event: open the settings (from the menu and from the picture) */
export const SEASON_SETTINGS_EVENT = 'nurse-season-settings'

/** By the calendar, the app's own rose with no picture, or one look kept on */
export type SeasonChoice = 'auto' | 'off' | LookId

export interface Season {
  look: LookId
  /** The festival behind it, when it is worn by the calendar */
  occasion: Occasion | null
  /** A day of her own, which comes before any festival */
  own: Celebration | null
  /** "ปีใหม่ อีก 2 วัน" */
  label: string
  phase: Phase
  /** Age of the moon, 0–1 */
  moon: number
  wet: boolean
  date: Date
}

const isLook = (v: string): v is LookId => Object.hasOwn(LOOKS, v)

export function loadSeasonChoice(): SeasonChoice {
  try {
    const v = localStorage.getItem(SEASON_STORAGE_KEY) ?? 'auto'
    return v === 'off' || isLook(v) ? v : 'auto'
  } catch { return 'auto' }
}

/** 0 at new moon, 0.5 at full, counted from the new moon of 6 January 2000 */
export const moonAge = (at: number) => (((at - Date.UTC(2000, 0, 6, 18, 14)) / 86_400_000 / 29.530588861) % 1 + 1) % 1

/** Festivals of the full moon: shown with one also when picked on another day */
const FULL_MOON = new Set<LookId>(['makha', 'visakha', 'phansa', 'okphansa', 'krathong', 'moon'])

export function useSeason(dark: boolean, forecast: Forecast | null, place: Spot | null, ourDays: OurDay[]) {
  const [choice, setChoice] = useState(loadSeasonChoice)
  const today = useToday()

  // The light and the rain are looked at every minute, but the app is only drawn again when one has changed
  const lat = place?.lat, lon = place?.lon
  const look = useCallback(() => {
    const now = new Date(), spot = lat === undefined || lon === undefined ? homeSpot() : { lat, lon }
    return `${phaseAt(now, spot)}${forecast && rainingNow(forecast, now) ? ' wet' : ''}`
  }, [lat, lon, forecast])
  const [air, setAir] = useState(look)
  useEffect(() => {
    const check = () => setAir(look())
    const onVisible = () => { if (!document.hidden) check() }
    check()
    const id = window.setInterval(check, 60_000)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [look])

  const season = useMemo<Season | null>(() => {
    void today // a new day, a new look
    // Put in by hand for this very day, so it is shown whatever look was chosen
    const date = new Date(), own = celebrationOn(ourDays, date)
    if (choice === 'off' && !own) return null
    const worn = wornOn(date), auto = choice === 'auto' || choice === 'off'
    const id = own?.look ?? (auto ? worn.look : choice)
    const occasion = auto && !own ? worn.occasion : null
    const [phase, wet] = air.split(' ')
    return {
      look: id,
      occasion,
      own,
      label: own ? 'วันพิเศษของเรา' : occasion ? whenLabel(occasion, date) : LOOKS[id].name,
      phase: phase as Phase,
      moon: !own && choice !== 'auto' && FULL_MOON.has(id) ? 0.5 : moonAge(date.getTime()),
      wet: !!wet,
      date,
    }
  }, [choice, today, air, ourDays])

  // The accent of the whole app follows, in the same frame
  const id = season?.look
  useLayoutEffect(() => {
    if (!id) return
    const { style } = document.documentElement, set = accentOf(LOOKS[id].hue, LOOKS[id].chroma, dark)
    for (const [k, v] of Object.entries(set)) style.setProperty(k, v)
    return () => { for (const k of Object.keys(set)) style.removeProperty(k) }
  }, [id, dark])

  const choose = useCallback((next: SeasonChoice) => {
    setChoice(next)
    try { localStorage.setItem(SEASON_STORAGE_KEY, next) } catch { /* storage blocked: for this visit only */ }
  }, [])

  return { season, choice, choose }
}
