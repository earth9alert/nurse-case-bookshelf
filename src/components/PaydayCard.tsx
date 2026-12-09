import { useMemo } from 'react'
import { useNow } from '../hooks/useWeather'
import { useSweet } from '../utils/sweetContext'
import type { ExtrasMap, ShiftMap, ShiftSettings } from '../utils/shifts'
import { bahtShort, estimateIncome, monthKey, paydayNudge, saveAdvice, type MoneyDoc } from '../utils/money'

/** On payday (and two days after): put the savings aside first, then type in the slip */
export function PaydayCard({ doc, shifts, extras, settings, onOpen, onDone }: {
  doc: MoneyDoc
  shifts: ShiftMap
  extras: ExtrasMap
  settings: ShiftSettings
  onOpen: (month: Date) => void
  onDone: (monthKey: string) => void
}) {
  const sweet = useSweet()
  const now = useNow(10 * 60_000)
  const month = paydayNudge(doc, now)
  const key = month ? monthKey(month) : ''
  const save = useMemo(() => {
    if (!key) return 0
    const [y, m] = key.split('-').map(Number)
    const d = new Date(y, m - 1, 1)
    const est = estimateIncome(d, shifts, extras, settings.pay, doc)
    const setAside = doc.withheld ? 0 : est.tax.month
    return saveAdvice(Math.max(0, est.net - setAside), d, est.ot + est.allowance).save
  }, [key, shifts, extras, settings.pay, doc])
  if (!month || save <= 0) return null

  const name = sweet.name ? ` ${sweet.name}` : ''
  const monthName = month.toLocaleDateString('th-TH', { month: 'long' })
  return (
    <section className="payday" aria-label="เงินเดือนเข้า">
      <span className="payday__icon" aria-hidden="true">💰</span>
      <div className="payday__body">
        <h2>เงินเดือน{monthName}เข้าแล้ว{sweet.on ? ' 🎉' : ''}</h2>
        <p>
          {sweet.on
            ? `โอนเก็บ ${bahtShort(save)} แยกไว้ก่อนนะ${name} ที่เหลือใช้ได้สบายใจเลย 🫶`
            : `โอนเก็บ ${bahtShort(save)} แยกไปอีกบัญชีก่อน แล้วค่อยใช้ส่วนที่เหลือ`}
        </p>
        <div className="payday__actions">
          <button type="button" className="shifts__action" onClick={() => onDone(key)}>โอนแล้ว ✓</button>
          <button type="button" className="shifts__action shifts__action--ghost" onClick={() => onOpen(month)}>ใส่ยอดจากสลิป</button>
        </div>
      </div>
    </section>
  )
}
