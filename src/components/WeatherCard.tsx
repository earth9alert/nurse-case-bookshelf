import { Icon } from './Icon'
import { useNow, type WeatherState } from '../hooks/useWeather'
import { useSweet } from '../utils/sweetContext'
import { sweetRideLine } from '../utils/sweet'
import type { ShiftMap } from '../utils/shifts'
import {
  agreeLabel, ageLabel, clock, dayLabel, describe, mainTip, PM_HIGH, PM_VERY_HIGH, rainAhead, rideList, rideMessage, rideOutlook,
  upcomingRides, worstLevel, type RideOutlook, type TipKind,
} from '../utils/weather'

/** A forecast this old is flagged as out of date */
const OLD_MS = 6 * 3_600_000

export function RideRow({ o, now, full = false }: { o: RideOutlook; now: Date; full?: boolean }) {
  const { ride } = o
  const wx = o.hours.length ? describe(o.code, o.day) : null
  const going = ride.start <= now.getTime() && now.getTime() < ride.end
  const agree = agreeLabel(o)
  const conf = o.wetModels === o.models.length ? 'all' : o.wetModels === 0 ? 'none' : 'some'
  /** On the card, the model count only where rain is a question */
  const rainInPlay = o.models.length >= 2 && (o.wetModels > 0 || o.tips.some((t) => ['storm', 'heavy', 'rain', 'maybe'].includes(t.kind)))
  return (
    <li className={`wx-ride is-${o.level}`}>
      <span className="wx-ride__when">
        <small>
          {ride.leg === 'to' ? 'ขาไป' : 'ขากลับ'} · {dayLabel(ride.start, now)}
          {going && ' · ตอนนี้'}
        </small>
        <strong>{clock(ride.start)}–{clock(ride.end)}</strong>
        <small>{ride.label}</small>
      </span>
      {wx ? (
        <span className="wx-ride__wx" aria-label={`${wx.label} ${o.temp} องศา โอกาสฝน ${o.pop}%`}>
          <span className="wx-ride__emoji" aria-hidden="true">{wx.emoji}</span>
          <span aria-hidden="true">
            <b>{o.temp}°</b>
            <small>ฝน {o.pop}%</small>
          </span>
        </span>
      ) : (
        <span className="wx-ride__wx wx-ride__wx--none">ยังไม่มีพยากรณ์</span>
      )}
      {full && agree && (
        <p className={`wx-models is-${conf}`}>
          <span aria-hidden="true">📊</span>
          <span>
            <strong>{agree}</strong>
            <small>{o.models.map((m) => `${m.name} ${m.pop ?? '–'}%`).join(' · ')}</small>
          </span>
        </p>
      )}
      {o.tips.length > 0 &&
        (full ? (
          <ul className="wx-ride__advice">
            {o.tips.map((t) => (
              <li key={t.kind} className={`is-${t.level}`}>
                <span aria-hidden="true">{t.short.split(' ')[0]}</span>
                {t.text}
              </li>
            ))}
          </ul>
        ) : (
          <span className="wx-ride__tips">
            {rainInPlay && (
              <span className={`wx-models__chip is-${conf}`} title="โมเดลพยากรณ์ ECMWF, GFS, ICON">
                📊 {o.wetModels}/{o.models.length} โมเดลว่าฝน
              </span>
            )}
            {o.tips.slice(0, 3).map((t) => (
              <span key={t.kind} className={`wx-chip is-${t.level}`}>{t.short}</span>
            ))}
          </span>
        ))}
    </li>
  )
}

/** Home-screen card: the weather on the way to and from the next shift, and what to bring */
export function WeatherCard({ weather, shifts, onOpen }: { weather: WeatherState; shifts: ShiftMap; onOpen: () => void }) {
  const sweet = useSweet()
  const now = useNow(60_000)
  const { settings, forecast, status, refresh } = weather

  if (!settings.place) {
    return (
      <section className="wx-card wx-card--setup" aria-label="พยากรณ์อากาศ">
        <span className="wx-card__tile" aria-hidden="true">🛵</span>
        <div className="wx-card__body">
          <h2 className="wx-card__title">ฝนจะตกไหม ตอนขี่รถไปเวร</h2>
          <p className="wx-card__msg">
            ตั้งตำแหน่งครั้งเดียว แล้วหน้านี้จะบอกอากาศช่วงขาไป–ขากลับของทุกเวร ว่าต้องพกเสื้อกันฝนหรือใส่หน้ากากกันฝุ่นไหม
          </p>
        </div>
        <button type="button" className="wx-card__cta" onClick={onOpen}>
          <Icon name="mapPin" size={17} /> ตั้งตำแหน่ง
        </button>
      </section>
    )
  }

  if (!forecast) {
    return (
      <section className="wx-card wx-card--setup" aria-label="พยากรณ์อากาศ" aria-busy={status === 'loading'}>
        <span className="wx-card__tile" aria-hidden="true">{status === 'loading' ? '⏳' : '🌥️'}</span>
        <div className="wx-card__body">
          <h2 className="wx-card__title">พยากรณ์อากาศ · {settings.place.name}</h2>
          <p className="wx-card__msg" role="status">
            {status === 'loading' && 'กำลังโหลดพยากรณ์…'}
            {status === 'offline' && 'ออฟไลน์อยู่ ต่อเน็ตแล้วจะโหลดพยากรณ์ให้'}
            {(status === 'error' || status === 'idle') && 'โหลดพยากรณ์ไม่ได้ ลองใหม่อีกครั้ง'}
          </p>
        </div>
        {status !== 'loading' && status !== 'offline' && (
          <button type="button" className="wx-card__cta" onClick={() => void refresh(true)}>
            <Icon name="sync" size={17} /> ลองใหม่
          </button>
        )}
      </section>
    )
  }

  const outlooks = upcomingRides(rideList(shifts, now, settings.ride), now).map((r) => rideOutlook(r, forecast))
  const withData = outlooks.filter((o) => o.hours.length > 0)
  const ahead = rainAhead(forecast, now)
  const pmNow = forecast.current.pm25

  let kind: TipKind = 'clear'
  if (withData.length) kind = mainTip(withData)?.kind ?? 'clear'
  else if (ahead) kind = ahead.startsWith('พายุ') ? 'storm' : 'maybe'
  else if (pmNow !== null && pmNow > PM_VERY_HIGH) kind = 'smog'
  else if (pmNow !== null && pmNow > PM_HIGH) kind = 'dust'
  const message = sweet.on ? sweetRideLine(kind, sweet.name) : rideMessage(kind)
  const level = withData.length ? worstLevel(withData.map((o) => o.level)) : ahead ? 'warn' : kind === 'clear' ? 'ok' : 'warn'

  const cur = describe(forecast.current.code, forecast.current.day)
  const old = now.getTime() - forecast.at > OLD_MS

  return (
    <section className={`wx-card is-${level}`} aria-label="อากาศช่วงขี่รถไปเวร">
      <div className="wx-card__top">
        <span className="wx-card__tile" aria-hidden="true">{cur.emoji}</span>
        <div className="wx-card__body">
          <h2 className="wx-card__title">
            {Math.round(forecast.current.temp)}° {cur.label}
            {pmNow !== null && pmNow > PM_HIGH && <span className="wx-card__pm"> · PM2.5 {Math.round(pmNow)}</span>}
          </h2>
          <p className="wx-card__msg">{message}</p>
        </div>
      </div>

      {outlooks.length > 0 ? (
        <ul className="wx-rides" aria-label="ช่วงขี่รถ">
          {outlooks.map((o) => <RideRow key={`${o.ride.leg}-${o.ride.start}`} o={o} now={now} />)}
        </ul>
      ) : (
        <p className="wx-card__ahead">
          {ahead ?? '12 ชม. ข้างหน้าไม่น่ามีฝน'}
          <small> · ไม่มีขี่รถไป–กลับเวรใน 30 ชม. ข้างหน้า</small>
        </p>
      )}

      <div className="wx-card__foot">
        <small className={old ? 'is-old' : undefined}>
          📍 {settings.place.name} · {status === 'loading' ? 'กำลังอัปเดต…' : ageLabel(forecast.at, now.getTime())}
          {old && status !== 'loading' && ' (ข้อมูลเก่า)'}
        </small>
        <button type="button" className="wx-card__open" onClick={onOpen}>
          พยากรณ์ 7 วัน <Icon name="arrowRight" size={15} />
        </button>
      </div>
    </section>
  )
}
