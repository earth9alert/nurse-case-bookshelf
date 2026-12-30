/**
 * Weather for riding a motorbike to and from shifts. Forecasts come from Open-Meteo (free, no key;
 * data under CC BY 4.0, credited on the weather screen). The place is kept on this device only and
 * sent to Open-Meteo rounded to about 1 km.
 */
import { addDays, dayKey, shiftName, SHIFT_BY_CODE, type ShiftCode, type ShiftMap } from './shifts'

export const WEATHER_SETTINGS_KEY = 'nurse-bookshelf-weather-place'
export const WEATHER_CACHE_KEY = 'nurse-bookshelf-weather'

const HOUR = 3_600_000

// ── Settings ──────────────────────────────────────────────────────────────────

export interface WeatherPlace {
  name: string
  lat: number
  lon: number
}

export interface WeatherSettings {
  place: WeatherPlace | null
  /** Minutes on the road, each way */
  ride: number
}

export const RIDE_CHOICES = [15, 20, 30, 45, 60, 90]
export const DEFAULT_WEATHER_SETTINGS: WeatherSettings = { place: null, ride: 30 }

/** About 1 km: plenty for a forecast, and no exact address leaves the device */
const roundCoord = (n: number) => Math.round(n * 100) / 100

const isLat = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 90
const isLon = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 180

export function makePlace(name: string, lat: number, lon: number): WeatherPlace {
  return { name: name.trim().slice(0, 80) || 'ตำแหน่งที่ตั้งไว้', lat: roundCoord(lat), lon: roundCoord(lon) }
}

export function parseWeatherSettings(raw: unknown): WeatherSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const p = (r.place && typeof r.place === 'object' ? r.place : null) as Record<string, unknown> | null
  const place = p && isLat(p.lat) && isLon(p.lon) ? makePlace(typeof p.name === 'string' ? p.name : '', p.lat, p.lon) : null
  const ride = typeof r.ride === 'number' && RIDE_CHOICES.includes(r.ride) ? r.ride : DEFAULT_WEATHER_SETTINGS.ride
  return { place, ride }
}

export function loadWeatherSettings(): WeatherSettings {
  try {
    return parseWeatherSettings(JSON.parse(localStorage.getItem(WEATHER_SETTINGS_KEY) ?? 'null'))
  } catch {
    return DEFAULT_WEATHER_SETTINGS
  }
}

export function saveWeatherSettings(s: WeatherSettings): void {
  try {
    localStorage.setItem(WEATHER_SETTINGS_KEY, JSON.stringify(s))
  } catch { /* ignore */ }
}

// ── Forecast ──────────────────────────────────────────────────────────────────

export interface Hour {
  /** Start of the hour (ms) */
  t: number
  temp: number
  feels: number
  /** Chance of rain, % */
  pop: number
  /** Rain in the hour, mm */
  rain: number
  code: number
  /** Wind gusts, km/h */
  gust: number
  /** Visibility, m */
  vis: number | null
  uv: number
  day: boolean
  /** µg/m³ */
  pm25: number | null
  /** Chance of rain (%) and rain (mm) by each of MODELS, for how far they agree */
  mp?: (number | null)[]
  mr?: (number | null)[]
}

export interface Day {
  key: string
  code: number
  max: number
  min: number
  pop: number
  rain: number
  sunrise: number
  sunset: number
}

export interface Forecast {
  /** When it was fetched (ms) */
  at: number
  lat: number
  lon: number
  current: { temp: number; feels: number; code: number; day: boolean; pm25: number | null }
  hours: Hour[]
  days: Day[]
}

/** Forecast models compared for rain (what apps like Windy let you switch between) */
export const MODELS = [
  { id: 'ecmwf_ifs025', name: 'ECMWF' },
  { id: 'gfs_seamless', name: 'GFS' },
  { id: 'icon_seamless', name: 'ICON' },
]

const HOURLY = 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,wind_gusts_10m,visibility,uv_index,is_day'
const DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,sunrise,sunset'
const CURRENT = 'temperature_2m,apparent_temperature,weather_code,is_day'

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const arr = (o: unknown, k: string): unknown[] => {
  const v = (o as Record<string, unknown> | null)?.[k]
  return Array.isArray(v) ? v : []
}

/** Open-Meteo's answers → the compact shape the app keeps */
export function parseForecast(fj: unknown, aj: unknown, at: number, lat: number, lon: number, mj: unknown = null): Forecast {
  const h = (fj as Record<string, unknown>)?.hourly
  const d = (fj as Record<string, unknown>)?.daily
  const c = ((fj as Record<string, unknown>)?.current ?? {}) as Record<string, unknown>
  const aq = (aj as Record<string, unknown> | null)?.hourly
  const mh = (mj as Record<string, unknown> | null)?.hourly
  const modelAt = new Map<number, number>()
  arr(mh, 'time').forEach((t, i) => {
    if (typeof t === 'number') modelAt.set(t, i)
  })
  const byModel = (t: number, field: string) => {
    const i = modelAt.get(t)
    return i === undefined ? null : MODELS.map((m) => numOrNull(arr(mh, `${field}_${m.id}`)[i]))
  }
  const pmAt = new Map<number, number>()
  arr(aq, 'time').forEach((t, i) => {
    const v = numOrNull(arr(aq, 'pm2_5')[i])
    if (typeof t === 'number' && v !== null) pmAt.set(t, v)
  })

  const hours: Hour[] = arr(h, 'time').flatMap((t, i) => {
    if (typeof t !== 'number') return []
    return [{
      t: t * 1000,
      temp: num(arr(h, 'temperature_2m')[i]),
      feels: num(arr(h, 'apparent_temperature')[i], num(arr(h, 'temperature_2m')[i])),
      pop: num(arr(h, 'precipitation_probability')[i]),
      rain: num(arr(h, 'precipitation')[i]),
      code: num(arr(h, 'weather_code')[i]),
      gust: num(arr(h, 'wind_gusts_10m')[i]),
      vis: numOrNull(arr(h, 'visibility')[i]),
      uv: num(arr(h, 'uv_index')[i]),
      day: num(arr(h, 'is_day')[i], 1) === 1,
      pm25: pmAt.get(t) ?? null,
      ...(modelAt.has(t) ? { mp: byModel(t, 'precipitation_probability')!, mr: byModel(t, 'precipitation')! } : {}),
    }]
  })

  const days: Day[] = arr(d, 'time').flatMap((t, i) => {
    if (typeof t !== 'number') return []
    return [{
      key: dayKey(new Date(t * 1000)),
      code: num(arr(d, 'weather_code')[i]),
      max: num(arr(d, 'temperature_2m_max')[i]),
      min: num(arr(d, 'temperature_2m_min')[i]),
      pop: num(arr(d, 'precipitation_probability_max')[i]),
      rain: num(arr(d, 'precipitation_sum')[i]),
      sunrise: num(arr(d, 'sunrise')[i]) * 1000,
      sunset: num(arr(d, 'sunset')[i]) * 1000,
    }]
  })

  const nowHour = hours.find((x) => x.t <= at && at < x.t + HOUR)
  return {
    at,
    lat,
    lon,
    current: {
      temp: num(c.temperature_2m, nowHour?.temp ?? 0),
      feels: num(c.apparent_temperature, nowHour?.feels ?? 0),
      code: num(c.weather_code, nowHour?.code ?? 0),
      day: num(c.is_day, nowHour?.day === false ? 0 : 1) === 1,
      pm25: nowHour?.pm25 ?? null,
    },
    hours,
    days,
  }
}

export async function fetchForecast(place: WeatherPlace, signal?: AbortSignal): Promise<Forecast> {
  const common = {
    latitude: String(place.lat),
    longitude: String(place.lon),
    timezone: 'auto',
    timeformat: 'unixtime',
    past_days: '1',
  }
  const f = new URL('https://api.open-meteo.com/v1/forecast')
  f.search = new URLSearchParams({ ...common, forecast_days: '8', hourly: HOURLY, daily: DAILY, current: CURRENT }).toString()
  const m = new URL('https://api.open-meteo.com/v1/forecast')
  m.search = new URLSearchParams({
    ...common, forecast_days: '8', hourly: 'precipitation,precipitation_probability', models: MODELS.map((x) => x.id).join(','),
  }).toString()
  const a = new URL('https://air-quality-api.open-meteo.com/v1/air-quality')
  a.search = new URLSearchParams({ ...common, forecast_days: '5', hourly: 'pm2_5' }).toString()

  const [fr, ar, mr] = await Promise.all([
    fetch(f, { signal }),
    // Dust and the model comparison are a bonus: the forecast still shows without them
    fetch(a, { signal }).catch(() => null),
    fetch(m, { signal }).catch(() => null),
  ])
  if (!fr.ok) throw new Error(`forecast ${fr.status}`)
  const fj: unknown = await fr.json()
  const aj: unknown = ar?.ok ? await ar.json().catch(() => null) : null
  const mj: unknown = mr?.ok ? await mr.json().catch(() => null) : null
  return parseForecast(fj, aj, Date.now(), place.lat, place.lon, mj)
}

export function loadForecastCache(place: WeatherPlace | null): Forecast | null {
  if (!place) return null
  try {
    const f = JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY) ?? 'null') as Forecast | null
    if (!f || f.lat !== place.lat || f.lon !== place.lon || !Array.isArray(f.hours) || !Array.isArray(f.days)) return null
    return f
  } catch {
    return null
  }
}

export function saveForecastCache(f: Forecast | null): void {
  try {
    if (f) localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(f))
    else localStorage.removeItem(WEATHER_CACHE_KEY)
  } catch { /* ignore */ }
}

export interface PlaceResult extends WeatherPlace {
  /** District and province, for telling places apart */
  area: string
}

/** Places in Thailand by name (Thai or English) */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<PlaceResult[]> {
  const u = new URL('https://geocoding-api.open-meteo.com/v1/search')
  u.search = new URLSearchParams({ name: query.trim().slice(0, 60), count: '8', language: 'th', countryCode: 'TH' }).toString()
  const r = await fetch(u, { signal })
  if (!r.ok) throw new Error(`search ${r.status}`)
  const j = (await r.json()) as { results?: Record<string, unknown>[] }
  return (j.results ?? []).flatMap((x) => {
    if (!isLat(x.latitude) || !isLon(x.longitude) || typeof x.name !== 'string') return []
    const area = [x.admin2, x.admin1].filter((s): s is string => typeof s === 'string' && s !== x.name).join(' · ')
    return [{ ...makePlace(x.name, x.latitude, x.longitude), area }]
  })
}

// ── Reading the weather ───────────────────────────────────────────────────────

/** WMO weather code → Thai words and an emoji */
export function describe(code: number, day = true): { label: string; emoji: string } {
  if (code === 0) return { label: 'ท้องฟ้าแจ่มใส', emoji: day ? '☀️' : '🌙' }
  if (code === 1) return { label: 'มีเมฆเล็กน้อย', emoji: day ? '🌤️' : '🌙' }
  if (code === 2) return { label: 'มีเมฆบางส่วน', emoji: day ? '⛅' : '☁️' }
  if (code === 3) return { label: 'เมฆมาก', emoji: '☁️' }
  if (code === 45 || code === 48) return { label: 'มีหมอก', emoji: '🌫️' }
  if (code >= 51 && code <= 57) return { label: 'ฝนปรอย ๆ', emoji: '🌦️' }
  if (code === 61 || code === 80) return { label: 'ฝนเล็กน้อย', emoji: '🌦️' }
  if (code === 63 || code === 81) return { label: 'ฝนปานกลาง', emoji: '🌧️' }
  if (code === 65 || code === 82 || code === 66 || code === 67) return { label: 'ฝนหนัก', emoji: '🌧️' }
  if (code >= 71 && code <= 86) return { label: 'หิมะ', emoji: '❄️' }
  if (code >= 95) return { label: 'พายุฝนฟ้าคะนอง', emoji: '⛈️' }
  return { label: 'ไม่ทราบ', emoji: '🌡️' }
}

const isStorm = (code: number) => code >= 95
const isHeavy = (code: number) => code === 65 || code === 82 || code === 66 || code === 67
const isWet = (code: number) => (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95

/** How bad a code is for riding, to pick the worst hour */
function severity(code: number): number {
  if (isStorm(code)) return 6
  if (isHeavy(code)) return 5
  if (code === 63 || code === 81) return 4
  if (isWet(code)) return 3
  if (code === 45 || code === 48) return 2
  return code / 10
}

/** Thai PM2.5 standard (24-hour average): 37.5 µg/m³; over 75 affects everyone */
export const PM_HIGH = 37.5
export const PM_VERY_HIGH = 75

export function pmLevel(pm: number): { label: string; tone: 'good' | 'fair' | 'bad' | 'worse' } {
  if (pm <= 25) return { label: 'ดี', tone: 'good' }
  if (pm <= PM_HIGH) return { label: 'ปานกลาง', tone: 'fair' }
  if (pm <= PM_VERY_HIGH) return { label: 'เริ่มมีผลต่อสุขภาพ', tone: 'bad' }
  return { label: 'มีผลต่อสุขภาพ', tone: 'worse' }
}

// ── Rides to and from shifts ──────────────────────────────────────────────────

export interface Ride {
  leg: 'to' | 'from'
  start: number
  end: number
  /** "ไปเวรเช้า", "กลับจากเวรดึก" */
  label: string
  /** The shift the ride is for (first of a run when going, last when coming home) */
  code: ShiftCode
  /** Hours of the run of back-to-back shifts */
  workHours: number
}

const atHour = (day: Date, hour: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour).getTime()

/** Rides of the roster from yesterday to `days` ahead, back-to-back shifts riding once each way */
export function rideList(shifts: ShiftMap, now: Date, minutes: number, days = 8): Ride[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const runs: { start: number; end: number; first: ShiftCode; last: ShiftCode }[] = []
  const list: { start: number; end: number; code: ShiftCode }[] = []
  for (let i = -1; i <= days; i++) {
    const d = addDays(today, i)
    for (const code of shifts[dayKey(d)] ?? []) {
      if (code === 'off') continue
      const s = SHIFT_BY_CODE[code]
      list.push({ start: atHour(d, s.start), end: atHour(d, s.end), code })
    }
  }
  list.sort((a, b) => a.start - b.start)
  for (const s of list) {
    const last = runs[runs.length - 1]
    if (last && s.start <= last.end) {
      if (s.end > last.end) {
        last.end = s.end
        last.last = s.code
      }
    } else runs.push({ start: s.start, end: s.end, first: s.code, last: s.code })
  }
  const ms = minutes * 60_000
  return runs.flatMap((r) => {
    const workHours = (r.end - r.start) / HOUR
    return [
      { leg: 'to' as const, start: r.start - ms, end: r.start, label: `ไป${shiftName(r.first)}`, code: r.first, workHours },
      { leg: 'from' as const, start: r.end, end: r.end + ms, label: `กลับจาก${shiftName(r.last)}`, code: r.last, workHours },
    ]
  })
}

/** Rides still to come (or under way) that start within `withinHours` */
export function upcomingRides(rides: Ride[], now: Date, withinHours = 30, max = 2): Ride[] {
  const t = now.getTime()
  return rides.filter((r) => r.end > t && r.start < t + withinHours * HOUR).slice(0, max)
}

export type TipKind =
  | 'storm' | 'heavy' | 'rain' | 'maybe' | 'wet' | 'wind' | 'fog' | 'dust' | 'smog' | 'sun' | 'hot' | 'cold' | 'sleepy' | 'late' | 'clear'

export type Level = 'ok' | 'info' | 'warn' | 'danger'

export interface Tip {
  kind: TipKind
  level: Level
  /** For a chip */
  short: string
  /** The full advice */
  text: string
}

/** Which tip speaks for a ride (and for the card's message), most serious first */
const RANK: TipKind[] = ['storm', 'heavy', 'smog', 'rain', 'wind', 'fog', 'dust', 'maybe', 'sleepy', 'wet', 'hot', 'sun', 'cold', 'late', 'clear']

export interface RideOutlook {
  ride: Ride
  /** The forecast hours the ride falls in (empty when beyond the forecast) */
  hours: Hour[]
  code: number
  day: boolean
  pop: number
  temp: number
  tips: Tip[]
  level: Level
  /** What each model says for the ride (only models with data) */
  models: ModelView[]
  /** How many of them see rain */
  wetModels: number
}

export interface ModelView {
  name: string
  pop: number | null
  wet: boolean
}

/** "ทุกโมเดลว่าฝน", "1/3 โมเดลว่าฝน", "ไม่มีโมเดลไหนว่าฝน" */
export function agreeLabel(o: Pick<RideOutlook, 'models' | 'wetModels'>): string | null {
  const n = o.models.length
  if (n < 2) return null
  if (o.wetModels === n) return `ทุกโมเดลว่าฝน (${n}/${n})`
  if (o.wetModels === 0) return `ไม่มีโมเดลไหนว่าฝน (0/${n})`
  return `${o.wetModels}/${n} โมเดลว่าฝน`
}

function modelViews(hours: Hour[]): ModelView[] {
  return MODELS.flatMap((m, i) => {
    const pops = hours.map((h) => h.mp?.[i]).filter((v): v is number => typeof v === 'number')
    const rains = hours.map((h) => h.mr?.[i]).filter((v): v is number => typeof v === 'number')
    if (pops.length === 0 && rains.length === 0) return []
    const pop = pops.length ? Math.max(...pops) : null
    const wet = (pop !== null && pop >= 50) || rains.some((r) => r >= 0.3)
    return [{ name: m.name, pop, wet }]
  })
}

const LEVELS: Level[] = ['ok', 'info', 'warn', 'danger']
export const worstLevel = (list: Level[]) => list.reduce<Level>((w, l) => (LEVELS.indexOf(l) > LEVELS.indexOf(w) ? l : w), 'ok')

export function rideOutlook(ride: Ride, f: Forecast): RideOutlook {
  const hours = f.hours.filter((h) => h.t < ride.end && h.t + HOUR > ride.start)
  if (hours.length === 0) return { ride, hours, code: -1, day: true, pop: 0, temp: 0, tips: [], level: 'ok', models: [], wetModels: 0 }

  const worst = hours.reduce((w, h) => (severity(h.code) > severity(w.code) ? h : w), hours[0])
  const pop = Math.max(...hours.map((h) => h.pop))
  const rain = Math.max(...hours.map((h) => h.rain))
  const gust = Math.max(...hours.map((h) => h.gust))
  const vis = Math.min(...hours.map((h) => h.vis ?? Infinity))
  const uv = Math.max(...hours.map((h) => (h.day ? h.uv : 0)))
  const feelsMax = Math.max(...hours.map((h) => h.feels))
  const tempMin = Math.min(...hours.map((h) => h.temp))
  const pms = hours.map((h) => h.pm25).filter((v): v is number => v !== null)
  const pm = pms.length ? Math.max(...pms) : null
  const earlier = f.hours.filter((h) => h.t >= ride.start - 3 * HOUR && h.t + HOUR <= ride.start)
  const models = modelViews(hours)
  const wetModels = models.filter((m) => m.wet).length
  const compared = models.length >= 2
  /** How sure the rain advice is, from how many models agree */
  const sureness = !compared
    ? ''
    : wetModels === models.length
      ? ' · ทุกโมเดลเห็นตรงกัน'
      : wetModels === 0
        ? ' · แต่โมเดลอื่นยังไม่เห็นฝน ดูฟ้าก่อนออก'
        : ` · ${wetModels}/${models.length} โมเดลว่าฝน ยังไม่แน่นอน ดูฟ้าก่อนออก`

  const tips: Tip[] = []
  const add = (kind: TipKind, level: Level, short: string, text: string) => tips.push({ kind, level, short, text })

  if (hours.some((h) => isStorm(h.code))) {
    add('storm', 'danger', '⛈️ พายุฝน', 'ฝนฟ้าคะนอง — ถ้าเลี่ยงได้ รอให้ผ่านไปก่อน อย่าจอดหลบใต้ต้นไม้หรือป้ายโฆษณา')
  }
  if (hours.some((h) => isHeavy(h.code)) || rain >= 4) {
    add('heavy', 'danger', '🌧️ ฝนหนัก', 'ฝนหนัก ถนนลื่น มองไม่ค่อยเห็น — ขี่ช้า เว้นระยะห่าง เปิดไฟหน้า')
  }
  const rainy = pop >= 60 || rain >= 0.5 || hours.some((h) => isWet(h.code) && h.pop >= 40)
  if (rainy) {
    add('rain', 'warn', '🧥 เสื้อกันฝน', `ฝนน่าจะตก (โอกาส ${pop}%) — ใส่เสื้อกันฝน ใส่ถุงกันน้ำให้โทรศัพท์ด้วย${sureness}`)
  } else if (pop >= 30 || hours.some((h) => isWet(h.code))) {
    add('maybe', 'info', '☂️ อาจมีฝน', `อาจมีฝน (โอกาส ${pop}%) — พกเสื้อกันฝนไว้ใต้เบาะ${sureness}`)
  } else if (compared && wetModels >= 2) {
    add('maybe', 'info', '☂️ อาจมีฝน', `${wetModels}/${models.length} โมเดลบอกว่าอาจมีฝนช่วงนี้ — พกเสื้อกันฝนไว้ใต้เบาะ`)
  }
  if (!rainy && earlier.some((h) => h.rain >= 0.5)) {
    add('wet', 'info', '💦 ถนนเปียก', 'ฝนตกก่อนช่วงนี้ ถนนอาจยังลื่น — ระวังฝาท่อ เส้นสีบนถนน และแอ่งน้ำ')
  }
  if (gust >= 40) {
    add('wind', 'warn', '💨 ลมแรง', `ลมกระโชกแรงถึง ${Math.round(gust)} กม./ชม. — จับแฮนด์มั่น ๆ ระวังตอนขึ้นสะพานและแซงรถใหญ่`)
  }
  if (vis < 1000 || hours.some((h) => h.code === 45 || h.code === 48)) {
    add('fog', 'warn', '🌫️ หมอกลง', 'หมอกลง มองเห็นไม่ไกล — เปิดไฟหน้า ขี่ช้า ๆ เว้นระยะห่าง')
  }
  if (pm !== null && pm > PM_VERY_HIGH) {
    add('smog', 'danger', '😷 ฝุ่นสูงมาก', `ฝุ่น PM2.5 สูงมาก (${Math.round(pm)} มคก./ลบ.ม.) — ใส่หน้ากาก N95 ปิดหน้ากากหมวกให้สนิท`)
  } else if (pm !== null && pm > PM_HIGH) {
    add('dust', 'warn', '😷 ฝุ่นสูง', `ฝุ่น PM2.5 เกินมาตรฐาน (${Math.round(pm)} มคก./ลบ.ม.) — ใส่หน้ากากกันฝุ่นระหว่างขี่`)
  }
  if (feelsMax >= 39) {
    add('hot', 'info', '🥵 ร้อนจัด', `ร้อนมาก รู้สึกเหมือน ${Math.round(feelsMax)}° — ดื่มน้ำก่อนออก อย่าตากแดดรอนาน`)
  }
  if (uv >= 6) {
    add('sun', 'info', '🧴 แดดแรง', `แดดแรง (UV ${Math.round(uv)}) — ทากันแดด ใส่ปลอกแขนและถุงมือ`)
  }
  if (tempMin <= 18) {
    add('cold', 'info', '🧣 อากาศเย็น', `อากาศเย็น ${Math.round(tempMin)}° ลมตีหน้าจะหนาวกว่านั้น — ใส่แจ็กเก็ตกันลม`)
  }
  if (ride.leg === 'from' && (ride.code === 'night' || ride.workHours >= 14)) {
    add('sleepy', 'info', '😴 ง่วงอย่าฝืน', 'ลงเวรมาเหนื่อย ถ้าง่วงอย่าฝืนขี่ — ล้างหน้า หรืองีบสักครู่ก่อนออก')
  } else if (ride.leg === 'from' && ride.code === 'afternoon') {
    add('late', 'info', '🌃 กลับดึก', 'กลับดึก ถนนมืด — เปิดไฟหน้า ระวังรถที่ขับเร็ว')
  }
  if (tips.length === 0) add('clear', 'ok', '🛵 ขี่สบาย', 'อากาศดี ขี่สบาย')

  tips.sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind))
  return {
    ride,
    hours,
    code: worst.code,
    day: worst.day,
    pop,
    temp: Math.round(hours[0].temp),
    tips,
    level: worstLevel(tips.map((t) => t.level)),
    models,
    wetModels,
  }
}

/** The tip that matters most across these rides */
export function mainTip(outlooks: RideOutlook[]): Tip | null {
  const all = outlooks.flatMap((o) => o.tips)
  if (all.length === 0) return null
  return all.reduce((best, t) => (RANK.indexOf(t.kind) < RANK.indexOf(best.kind) ? t : best))
}

const MESSAGES: Record<TipKind, string> = {
  storm: 'มีพายุฝนฟ้าคะนองช่วงเดินทาง ถ้าเลี่ยงได้ รอให้ผ่านไปก่อนนะครับ ⛈️',
  heavy: 'ฝนหนักช่วงเดินทาง ขี่ช้า ๆ เปิดไฟหน้า เว้นระยะห่างนะครับ 🌧️',
  rain: 'ฝนน่าจะตกช่วงเดินทาง ใส่เสื้อกันฝน ขี่ช้า ๆ นะครับ 🧥',
  maybe: 'อาจมีฝน พกเสื้อกันฝนไว้ใต้เบาะก็อุ่นใจครับ ☂️',
  wet: 'ฝนเพิ่งหยุด ถนนยังลื่น ระวังฝาท่อกับเส้นสีบนถนนนะครับ 💦',
  wind: 'ลมแรง จับแฮนด์มั่น ๆ ระวังตอนขึ้นสะพานนะครับ 💨',
  fog: 'หมอกลง เปิดไฟหน้า ขี่ช้า ๆ นะครับ 🌫️',
  smog: 'ฝุ่น PM2.5 สูงมาก ใส่หน้ากาก N95 ก่อนขี่นะครับ 😷',
  dust: 'ฝุ่นเยอะ ใส่หน้ากากกันฝุ่นก่อนขี่นะครับ 😷',
  sun: 'แดดแรง ทากันแดด ใส่ปลอกแขนก่อนออกนะครับ 🧴',
  hot: 'ร้อนมาก ดื่มน้ำก่อนออกนะครับ 🥵',
  cold: 'อากาศเย็น ใส่แจ็กเก็ตก่อนขี่นะครับ 🧣',
  sleepy: 'ลงเวรแล้วถ้าง่วง อย่าฝืนขี่นะครับ พักสักนิดก่อน 😴',
  late: 'กลับดึก เปิดไฟหน้า ขี่ระวัง ๆ นะครับ 🌃',
  clear: 'อากาศดี ขี่สบาย สวมหมวกกันน็อกด้วยนะครับ 🛵',
}

export const rideMessage = (kind: TipKind) => MESSAGES[kind]

/** "06.30" */
export const clock = (t: number) => {
  const d = new Date(t)
  return `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`
}

/** "วันนี้", "พรุ่งนี้", "ศ. 11 ธ.ค." */
export function dayLabel(t: number, now: Date): string {
  const d = new Date(t)
  const diff = Math.round(
    (new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000,
  )
  if (diff === 0) return 'วันนี้'
  if (diff === 1) return 'พรุ่งนี้'
  if (diff === -1) return 'เมื่อวาน'
  return d.toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' })
}

/** When rain is likely in the next hours: "ฝนอาจตกช่วง 15.00–18.00 (สูงสุด 70%)" */
export function rainAhead(f: Forecast, now: Date, hoursAhead = 12): string | null {
  const t = now.getTime()
  const wet = f.hours.filter((h) => h.t + HOUR > t && h.t < t + hoursAhead * HOUR && (h.pop >= 50 || h.rain >= 0.5))
  if (wet.length === 0) return null
  const from = Math.max(wet[0].t, t - (t % HOUR))
  const to = wet[wet.length - 1].t + HOUR
  const pop = Math.max(...wet.map((h) => h.pop))
  const storm = wet.some((h) => isStorm(h.code))
  return `${storm ? 'พายุฝนฟ้าคะนอง' : 'ฝนอาจตก'}ช่วง ${clock(from)}–${clock(to)} (สูงสุด ${pop}%)`
}

/** Whether the forecast has it raining in this very hour */
export function rainingNow(f: Forecast, now: Date): boolean {
  const hour = f.hours.find((h) => h.t <= now.getTime() && now.getTime() < h.t + HOUR)
  return !!hour && hour.code >= 51 && hour.rain >= 0.2
}

/** Minutes or hours since the forecast was fetched */
export function ageLabel(at: number, now: number): string {
  const mins = Math.max(0, Math.round((now - at) / 60_000))
  if (mins < 1) return 'อัปเดตเมื่อสักครู่'
  if (mins < 60) return `อัปเดต ${mins} นาทีที่แล้ว`
  const h = Math.round(mins / 60)
  return h < 24 ? `อัปเดต ${h} ชม.ที่แล้ว` : `อัปเดต ${Math.round(h / 24)} วันที่แล้ว`
}

/** Older than this, the forecast is fetched again when the app is opened */
export const STALE_MS = 30 * 60_000
