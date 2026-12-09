import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  fetchForecast, loadForecastCache, loadWeatherSettings, saveForecastCache, saveWeatherSettings, STALE_MS,
  type Forecast, type WeatherSettings,
} from '../utils/weather'

export type WeatherStatus = 'idle' | 'loading' | 'error' | 'offline'

/**
 * The forecast for the chosen place: shown from the device at once, fetched again when it is
 * older than half an hour (on opening the app, coming back to it, or getting back online).
 */
export function useWeather() {
  const [settings, setSettingsState] = useState<WeatherSettings>(loadWeatherSettings)
  const [forecast, setForecast] = useState<Forecast | null>(() => loadForecastCache(settings.place))
  const [status, setStatus] = useState<WeatherStatus>('idle')
  const busy = useRef<AbortController | null>(null)
  const latest = useRef({ settings, forecast })
  useLayoutEffect(() => {
    latest.current = { settings, forecast }
  })

  const refresh = useCallback(async (force = false) => {
    const { settings: s, forecast: f } = latest.current
    if (!s.place) return
    const sameSpot = f && f.lat === s.place.lat && f.lon === s.place.lon
    if (!force && sameSpot && Date.now() - f.at < STALE_MS) return
    if (!navigator.onLine) {
      setStatus('offline')
      return
    }
    busy.current?.abort()
    const ctrl = new AbortController()
    busy.current = ctrl
    setStatus('loading')
    try {
      const next = await fetchForecast(s.place, ctrl.signal)
      if (ctrl.signal.aborted) return
      setForecast(next)
      saveForecastCache(next)
      setStatus('idle')
    } catch {
      if (!ctrl.signal.aborted) setStatus('error')
    } finally {
      if (busy.current === ctrl) busy.current = null
    }
  }, [])

  const setSettings = useCallback((next: WeatherSettings) => {
    const placeChanged = next.place?.lat !== latest.current.settings.place?.lat || next.place?.lon !== latest.current.settings.place?.lon
    saveWeatherSettings(next)
    setSettingsState(next)
    if (placeChanged) {
      busy.current?.abort()
      const cached = loadForecastCache(next.place)
      setForecast(cached)
      if (!next.place) saveForecastCache(null)
      setStatus('idle')
    }
  }, [])

  // On opening, on a new place, on coming back to the app, on getting back online
  const placeKey = settings.place ? `${settings.place.lat},${settings.place.lon}` : ''
  useEffect(() => {
    if (!placeKey) return
    void refresh()
    const onVisible = () => { if (!document.hidden) void refresh() }
    const onOnline = () => void refresh()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
    }
  }, [placeKey, refresh])

  useEffect(() => () => busy.current?.abort(), [])

  return { settings, setSettings, forecast, status, refresh }
}

export type WeatherState = ReturnType<typeof useWeather>

/** The time, ticking every `intervalMs` and on coming back to the app */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs)
    const onVisible = () => { if (!document.hidden) setNow(new Date()) }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [intervalMs])
  return now
}
