import { useState, type FormEvent } from 'react'
import { Icon } from './Icon'
import { RideRow } from './WeatherCard'
import { useNow, type WeatherState } from '../hooks/useWeather'
import { dayKey, formatMinutes, SHIFTS, type ShiftMap } from '../utils/shifts'
import {
  ageLabel, clock, dayLabel, describe, makePlace, pmLevel, rideList, rideOutlook, RIDE_CHOICES, searchPlaces, upcomingRides,
  type PlaceResult, type WeatherSettings,
} from '../utils/weather'

const HOUR = 3_600_000

function gpsError(err: GeolocationPositionError): string {
  if (err.code === err.PERMISSION_DENIED) return 'ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง — อนุญาตในตั้งค่าของเบราว์เซอร์ หรือค้นหาชื่อเขต/อำเภอแทน'
  if (err.code === err.TIMEOUT) return 'หาตำแหน่งนานเกินไป ลองใหม่อีกครั้ง หรือค้นหาชื่อแทน'
  return 'หาตำแหน่งไม่ได้ ลองใหม่ หรือค้นหาชื่อเขต/อำเภอแทน'
}

/** Where to forecast: the phone's position, or a district / province searched by name */
function PlacePicker({ settings, onChange }: { settings: WeatherSettings; onChange: (next: WeatherSettings) => void }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PlaceResult[] | null>(null)
  const [busy, setBusy] = useState<'gps' | 'search' | null>(null)
  const [error, setError] = useState('')

  const choose = (place: WeatherSettings['place']) => {
    onChange({ ...settings, place })
    setResults(null)
    setQuery('')
    setError('')
  }

  const useGps = () => {
    if (!('geolocation' in navigator)) {
      setError('เครื่องนี้ใช้ตำแหน่งไม่ได้ ค้นหาชื่อเขต/อำเภอแทน')
      return
    }
    setBusy('gps')
    setError('')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(null)
        choose(makePlace('ตำแหน่งจาก GPS', pos.coords.latitude, pos.coords.longitude))
      },
      (err) => {
        setBusy(null)
        setError(gpsError(err))
      },
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 10 * 60_000 },
    )
  }

  const search = async (e: FormEvent) => {
    e.preventDefault()
    const q = query.trim()
    if (q.length < 2) return
    if (!navigator.onLine) {
      setError('ออฟไลน์อยู่ ต่อเน็ตก่อนแล้วค้นหาใหม่')
      return
    }
    setBusy('search')
    setError('')
    try {
      const found = await searchPlaces(q)
      setResults(found)
      if (found.length === 0) setError(`ไม่พบ "${q}" ลองพิมพ์ชื่อเขต อำเภอ หรือจังหวัด`)
    } catch {
      setError('ค้นหาไม่ได้ ลองใหม่อีกครั้ง')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="wx-place">
      <div className="wx-place__row">
        <button type="button" className="shifts__action" onClick={useGps} disabled={busy !== null}>
          <Icon name={busy === 'gps' ? 'sync' : 'locate'} size={18} className={busy === 'gps' ? 'icon--spin' : undefined} />
          ใช้ตำแหน่งตอนนี้
        </button>
      </div>

      <form className="wx-place__search" onSubmit={search} role="search">
        <label className="visually-hidden" htmlFor="wx-search">ค้นหาเขต อำเภอ หรือจังหวัด</label>
        <input
          id="wx-search"
          type="search"
          className="tools-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="หรือพิมพ์ชื่อเขต / อำเภอ"
          maxLength={60}
          enterKeyHint="search"
        />
        <button type="submit" className="shifts__action shifts__action--ghost" disabled={busy !== null || query.trim().length < 2}>
          <Icon name={busy === 'search' ? 'sync' : 'search'} size={18} className={busy === 'search' ? 'icon--spin' : undefined} />
          ค้นหา
        </button>
      </form>

      {error && <p className="wx-place__error" role="alert">{error}</p>}

      {results && results.length > 0 && (
        <ul className="wx-place__results" aria-label="ผลการค้นหา">
          {results.map((r) => (
            <li key={`${r.lat},${r.lon},${r.name}`}>
              <button type="button" onClick={() => choose(makePlace(r.name, r.lat, r.lon))}>
                <Icon name="mapPin" size={17} />
                <span>
                  <strong>{r.name}</strong>
                  {r.area && <small>{r.area}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <label className="wx-place__ride">
        <span>ขี่รถแต่ละเที่ยวใช้เวลาประมาณ</span>
        <select value={settings.ride} onChange={(e) => onChange({ ...settings, ride: Number(e.target.value) })}>
          {RIDE_CHOICES.map((m) => (
            <option key={m} value={m}>{formatMinutes(m)}</option>
          ))}
        </select>
      </label>

      <p className="shifts__section-hint wx-place__note">
        🔒 ตำแหน่งเก็บไว้ในเครื่องนี้เท่านั้น ส่งไปขอพยากรณ์แบบคร่าว ๆ (ราว 1 กม.) ไม่ใช่ที่อยู่จริง
      </p>

      {settings.place && (
        <button type="button" className="wx-place__remove" onClick={() => choose(null)}>
          <Icon name="trash" size={16} /> ลบตำแหน่ง
        </button>
      )}
    </div>
  )
}

/** The weather screen: now, the rides ahead, the next 24 hours and 7 days, and where to forecast */
export function WeatherPage({ weather, shifts }: { weather: WeatherState; shifts: ShiftMap }) {
  const now = useNow(60_000)
  const { settings, setSettings, forecast, status, refresh } = weather
  const t = now.getTime()

  const picker = (
    <section className="shifts__card wx-section">
      <h2 className="wx-section__title">
        <Icon name="mapPin" size={18} /> {settings.place ? `ตำแหน่ง: ${settings.place.name}` : 'ตั้งตำแหน่งสำหรับพยากรณ์'}
      </h2>
      {!settings.place && (
        <p className="shifts__section-hint">
          เลือกแถวที่พักหรือที่ทำงาน แล้วจะเห็นอากาศช่วงขี่รถไป–กลับของทุกเวรในตารางเวร
        </p>
      )}
      <PlacePicker settings={settings} onChange={setSettings} />
    </section>
  )

  if (!settings.place) return <main className="app-main shifts wx-page" id="main">{picker}</main>

  const rides = rideList(shifts, now, settings.ride)
  const next = forecast ? upcomingRides(rides, now, 48, 4).map((r) => rideOutlook(r, forecast)) : []
  const rideHours = new Set(
    rides.flatMap((r) => (forecast?.hours ?? []).filter((h) => h.t < r.end && h.t + HOUR > r.start).map((h) => h.t)),
  )
  const hours = (forecast?.hours ?? []).filter((h) => h.t + HOUR > t).slice(0, 24)
  const todayKey = dayKey(now)
  const days = (forecast?.days ?? []).filter((d) => d.key >= todayKey).slice(0, 7)
  const cur = forecast ? describe(forecast.current.code, forecast.current.day) : null
  const pm = forecast?.current.pm25 ?? null
  const today = forecast?.days.find((d) => d.key === todayKey)

  return (
    <main className="app-main shifts wx-page" id="main">
      <section className="shifts__card wx-now">
        {forecast && cur ? (
          <>
            <span className="wx-now__emoji" aria-hidden="true">{cur.emoji}</span>
            <div className="wx-now__main">
              <strong className="wx-now__temp">{Math.round(forecast.current.temp)}°</strong>
              <span className="wx-now__label">{cur.label}</span>
              <small>รู้สึกเหมือน {Math.round(forecast.current.feels)}°{today && ` · วันนี้ ${Math.round(today.min)}–${Math.round(today.max)}°`}</small>
            </div>
            <ul className="wx-now__facts">
              {pm !== null && (
                <li className={`is-${pmLevel(pm).tone}`}>
                  <small>PM2.5</small>
                  <b>{Math.round(pm)}</b>
                  <small>{pmLevel(pm).label}</small>
                </li>
              )}
              {today && (
                <li>
                  <small>โอกาสฝนวันนี้</small>
                  <b>{today.pop}%</b>
                  <small>{today.rain > 0 ? `${today.rain.toFixed(1)} มม.` : 'ไม่มีฝน'}</small>
                </li>
              )}
              {today && today.sunrise > 0 && (
                <li>
                  <small>พระอาทิตย์ขึ้น</small>
                  <b>{clock(today.sunrise)}</b>
                  <small>ตก {clock(today.sunset)}</small>
                </li>
              )}
            </ul>
          </>
        ) : (
          <p className="wx-now__empty" role="status">
            {status === 'loading' ? 'กำลังโหลดพยากรณ์…' : status === 'offline' ? 'ออฟไลน์อยู่ ต่อเน็ตแล้วจะโหลดพยากรณ์ให้' : 'โหลดพยากรณ์ไม่ได้'}
          </p>
        )}
        <div className="wx-now__foot">
          <small>
            📍 {settings.place.name}
            {forecast && ` · ${ageLabel(forecast.at, t)}`}
            {status === 'error' && forecast && ' · อัปเดตไม่สำเร็จ แสดงข้อมูลล่าสุด'}
            {status === 'offline' && forecast && ' · ออฟไลน์ แสดงข้อมูลล่าสุด'}
          </small>
          <button type="button" className="wx-now__refresh" onClick={() => void refresh(true)} disabled={status === 'loading'}>
            <Icon name="sync" size={16} className={status === 'loading' ? 'icon--spin' : undefined} />
            {status === 'loading' ? 'กำลังอัปเดต' : 'อัปเดต'}
          </button>
        </div>
      </section>

      {forecast && (
        <section className="shifts__card wx-section">
          <h2 className="wx-section__title"><Icon name="umbrella" size={18} /> ช่วงขี่รถไป–กลับเวร</h2>
          {next.length > 0 ? (
            <ul className="wx-rides">
              {next.map((o) => <RideRow key={`${o.ride.leg}-${o.ride.start}`} o={o} now={now} full />)}
            </ul>
          ) : (
            <p className="shifts__section-hint">ไม่มีเวรใน 2 วันข้างหน้า · ใส่เวรในตารางเวร แล้วจะเห็นอากาศช่วงขี่รถตรงนี้</p>
          )}
          <p className="shifts__section-hint wx-section__note">
            นับช่วงขี่รถ {settings.ride} นาทีก่อนเวรเริ่ม และหลังเลิกเวร · เวรต่อกันนับไป–กลับครั้งเดียว ·
            📊 เทียบ 3 โมเดลพยากรณ์ (ECMWF ยุโรป, GFS สหรัฐฯ, ICON เยอรมนี) ยิ่งเห็นตรงกันยิ่งเชื่อได้
          </p>
        </section>
      )}

      {hours.length > 0 && (
        <section className="shifts__card wx-section">
          <h2 className="wx-section__title"><Icon name="cloud" size={18} /> 24 ชั่วโมงข้างหน้า</h2>
          <ol className="wx-hours" aria-label="พยากรณ์รายชั่วโมง">
            {hours.map((h, i) => {
              const d = describe(h.code, h.day)
              const ride = rideHours.has(h.t)
              return (
                <li key={h.t} className={ride ? 'is-ride' : undefined}>
                  <small className="wx-hours__time">{i === 0 ? 'ตอนนี้' : clock(h.t)}</small>
                  <span className="wx-hours__emoji" role="img" aria-label={d.label}>{d.emoji}</span>
                  <b>{Math.round(h.temp)}°</b>
                  <span className="wx-hours__bar" aria-label={`โอกาสฝน ${h.pop}%`}>
                    <span style={{ height: `${Math.max(4, h.pop)}%` }} />
                  </span>
                  <small className={h.pop >= 50 ? 'is-wet' : undefined}>{h.pop}%</small>
                  {ride && <small className="wx-hours__ride" aria-label="ช่วงขี่รถ">🛵</small>}
                </li>
              )
            })}
          </ol>
          <p className="shifts__section-hint wx-section__note">แท่งสีฟ้า = โอกาสฝน · 🛵 = ชั่วโมงที่ขี่รถไป–กลับเวร</p>
        </section>
      )}

      {days.length > 0 && (
        <section className="shifts__card wx-section">
          <h2 className="wx-section__title"><Icon name="calendar" size={18} /> 7 วันข้างหน้า</h2>
          <ul className="wx-days">
            {days.map((d) => {
              const [y, m, dd] = d.key.split('-').map(Number)
              const date = new Date(y, m - 1, dd)
              const codes = shifts[d.key] ?? []
              const dayRides = rides
                .filter((r) => dayKey(new Date(r.start)) === d.key)
                .map((r) => rideOutlook(r, forecast!))
              const wx = describe(d.code)
              return (
                <li key={d.key} className="wx-day">
                  <span className="wx-day__name">
                    <strong>{dayLabel(date.getTime(), now)}</strong>
                    <span className="wx-day__shifts">
                      {codes.includes('off') ? (
                        <span className="shift-pill shift-pill--xs shift-pill--off" style={{ '--shift-color': '#3fa77a' } as React.CSSProperties}>OFF</span>
                      ) : (
                        SHIFTS.filter((s) => codes.includes(s.code)).map((s) => (
                          <span key={s.code} className="shift-pill shift-pill--xs" style={{ '--shift-color': s.color } as React.CSSProperties} title={`เวร${s.label}`}>
                            {s.short}
                          </span>
                        ))
                      )}
                    </span>
                  </span>
                  <span className="wx-day__wx" role="img" aria-label={wx.label}>{wx.emoji}</span>
                  <span className="wx-day__temp">{Math.round(d.min)}–{Math.round(d.max)}°</span>
                  <span className={`wx-day__pop${d.pop >= 50 ? ' is-wet' : ''}`}>💧 {d.pop}%</span>
                  {dayRides.length > 0 && (
                    <span className="wx-day__rides">
                      {dayRides.map((o) => (
                        <span key={`${o.ride.leg}-${o.ride.start}`} className={`wx-chip is-${o.level}`}>
                          {o.ride.leg === 'to' ? 'ไป' : 'กลับ'} {clock(o.ride.start)}
                          {o.hours.length > 0 && <> {describe(o.code, o.day).emoji} {o.pop}%</>}
                        </span>
                      ))}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {picker}

      <p className="wx-credit">
        ข้อมูลพยากรณ์จาก <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a> (CC BY 4.0) ·
        ค่าฝุ่นจาก Copernicus CAMS · พยากรณ์อาจคลาดเคลื่อน ดูท้องฟ้าก่อนออกจริงด้วยนะครับ
      </p>
    </main>
  )
}
