import { useState } from 'react'
import { Icon } from './Icon'
import { NumberInput } from './NumberInput'
import { DocSyncStatus } from './DocSyncStatus'
import type { CloudDocStatus } from '../hooks/useCloudDoc'
import { useSweet } from '../utils/sweetContext'
import type { ExtrasMap, ShiftMap, ShiftSettings } from '../utils/shifts'
import { bahtShort, estimateIncome, monthKey, saveAdvice, type MoneyDoc } from '../utils/money'

/** Real income from the slip: empty = use the roster estimate */
function ActualInput({ value, onChange }: { value: number | undefined; onChange: (v: number | undefined) => void }) {
  const [text, setText] = useState(value === undefined ? '' : String(value))
  const [last, setLast] = useState(value)
  if (value !== last) {
    setLast(value)
    setText(value === undefined ? '' : String(value))
  }
  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      step="any"
      placeholder="ยังไม่ได้ใส่ — ใช้ยอดประมาณ"
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        const t = e.target.value.trim()
        const n = Number(t)
        if (t === '') onChange(undefined)
        else if (Number.isFinite(n) && n >= 0) onChange(n)
      }}
    />
  )
}

const thb = (n: number) => n.toLocaleString('th-TH')

/** This month's income, and how much is worth putting aside */
export function MoneyPage({ doc, status, onChange, shifts, extras, settings, initialMonth }: {
  doc: MoneyDoc
  status: CloudDocStatus
  onChange: (fn: (prev: MoneyDoc) => MoneyDoc) => void
  shifts: ShiftMap
  extras: ExtrasMap
  settings: ShiftSettings
  /** Open on this month (the payday reminder opens the month that was just paid) */
  initialMonth?: Date
}) {
  const sweet = useSweet()
  const [month, setMonth] = useState(() => initialMonth ?? new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const key = monthKey(month)
  const est = estimateIncome(month, shifts, extras, settings.pay, doc)
  const actual = doc.actual[key]
  const income = actual ?? est.net
  const { tax } = est
  /** Not withheld: the tax has to come out of this money later, so keep it aside first */
  const setAside = doc.withheld ? 0 : tax.month
  const spendable = Math.max(0, income - setAside)
  const advice = saveAdvice(spendable, month, est.ot + est.allowance)
  const n = sweet.name ? ` ${sweet.name}` : ''

  const setActual = (v: number | undefined) =>
    onChange((prev) => {
      const next = { ...prev.actual }
      if (v === undefined) delete next[key]
      else next[key] = v
      return { ...prev, actual: next }
    })
  const go = (step: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + step, 1))
  const monthLabel = month.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })

  return (
    <main className="app-main shifts money" id="main">
      <div className="money-month">
        <button type="button" className="icon-btn" onClick={() => go(-1)} aria-label="เดือนก่อน"><Icon name="arrowLeft" size={20} /></button>
        <h2>{monthLabel}</h2>
        <button type="button" className="icon-btn" onClick={() => go(1)} aria-label="เดือนถัดไป"><Icon name="arrowRight" size={20} /></button>
      </div>

      <section className="shifts__card money-income">
        <small>{actual !== undefined ? 'เดือนนี้ได้ (ยอดจริงจากสลิป)' : 'เดือนนี้น่าจะได้ (ประมาณจากตารางเวร)'}</small>
        <strong className="money-income__total">{bahtShort(income)}</strong>
        <dl className="money-slip">
          <div><dt>เงินเดือน</dt><dd>{thb(est.base)}</dd></div>
          {est.allowance > 0 && <div><dt>ค่าเวร</dt><dd>+{thb(est.allowance)}</dd></div>}
          {est.ot > 0 && <div><dt>OT</dt><dd>+{thb(est.ot)}</dd></div>}
          {est.deduct > 0 && <div className="is-minus"><dt>หัก (ประกันสังคม ฯลฯ)</dt><dd>−{thb(est.deduct)}</dd></div>}
          {doc.withheld && tax.month > 0 && <div className="is-minus"><dt>ภาษี</dt><dd>−{thb(tax.month)}</dd></div>}
          {actual !== undefined && (
            <div className="is-total">
              <dt>ยอดประมาณจากตารางเวร</dt>
              <dd>{bahtShort(est.net)}</dd>
            </div>
          )}
        </dl>
      </section>

      {income > 0 && (
        <section className="shifts__card money-advice">
          <h2 className="wx-section__title"><Icon name="wallet" size={18} /> ควรเก็บเท่าไหร่ดี</h2>
          <p className="money-advice__main">
            <small>แนะนำเก็บ (20%{setAside > 0 ? ' ของเงินที่เหลือหลังกันภาษี' : ''})</small>
            <strong>{bahtShort(advice.save)}</strong>
          </p>
          <p className="money-advice__line">
            {sweet.on
              ? `เก็บเท่านี้ก็ยังเหลือใช้ได้ประมาณวันละ ${bahtShort(advice.perDay)} นะ${n} เก่งมากแล้ว 💰`
              : `เก็บเท่านี้ ยังเหลือใช้ได้ประมาณวันละ ${bahtShort(advice.perDay)}`}
          </p>
          <ul className="money-advice__tiers">
            <li><span>อย่างน้อย (10%)</span><b>{bahtShort(advice.min)}</b></li>
            <li className="is-on"><span>แนะนำ (20%)</span><b>{bahtShort(advice.save)}</b></li>
            <li><span>ถ้าเดือนนี้ไหว (30%)</span><b>{bahtShort(advice.stretch)}</b></li>
          </ul>
          {advice.extraHalf > 0 && (
            <p className="money-advice__tip">
              🌙 เดือนนี้ได้ค่าเวรและ OT เยอะ ลองเก็บครึ่งหนึ่งของส่วนนี้ ({bahtShort(advice.extraHalf)}) จะเก็บได้มากกว่าปกติ
            </p>
          )}
          <p className="money-advice__tip">💡 วันเงินเข้า โอนเงินเก็บแยกไปอีกบัญชีก่อนเลย จะได้ไม่เผลอใช้</p>
        </section>
      )}

      <section className="shifts__card money-tax">
        <h2 className="wx-section__title"><Icon name="fileText" size={18} /> ภาษีที่อาจโดน</h2>
        {tax.year === 0 ? (
          <p className="money-tax__none">
            ✅ ปี {month.getFullYear() + 543} ได้ประมาณ {bahtShort(tax.yearIncome)} หักค่าใช้จ่ายและลดหย่อนแล้ว <b>ยังไม่ต้องเสียภาษี</b>
            {' '}แต่ถ้ามีเงินเดือนก็ยังต้องยื่นแบบ ภ.ง.ด.91 ช่วง ม.ค.–มี.ค. นะครับ
          </p>
        ) : (
          <>
            <p className="money-tax__main">
              <span>
                <small>ทั้งปีประมาณ</small>
                <strong>{bahtShort(tax.year)}</strong>
              </span>
              <span>
                <small>เฉลี่ยเดือนละ</small>
                <strong>{bahtShort(tax.month)}</strong>
              </span>
            </p>
            <p className="money-tax__line">
              {doc.withheld
                ? 'หักไปจากเงินเดือนแล้วทุกเดือน (รวมอยู่ในยอดด้านบน)'
                : `ที่ทำงานไม่ได้หักไว้ — ควรกันไว้เดือนละ ${bahtShort(tax.month)} สำหรับจ่ายตอนยื่นภาษี ม.ค.–มี.ค. ปีหน้า`}
            </p>
            <details className="money-how">
              <summary>ดูวิธีคิด</summary>
            <p className="shifts__section-hint">
              รายได้ทั้งปี {month.getFullYear() + 543} ประมาณ {bahtShort(tax.yearIncome)}
              {' '}({tax.known >= 12 ? 'ครบ 12 เดือนจากตารางเวร/สลิป' : `${tax.known} เดือนจากตารางเวร/สลิป อีก ${12 - tax.known} เดือนประมาณจากค่าเฉลี่ย`}
              {tax.slips > 0 && ` · ใช้ยอดสลิปจริง ${tax.slips} เดือน`}) · หักค่าใช้จ่าย 50% (สูงสุด 100,000) ลดหย่อนส่วนตัว 60,000
              {' '}ประกันสังคม{doc.allowances > 0 && ` และลดหย่อนอื่น ${doc.allowances.toLocaleString('th-TH')}`}
              {' '}เหลือเงินได้สุทธิ {bahtShort(tax.taxable)} · อัตราสูงสุดที่โดน {tax.rate}%
            </p>
            </details>
          </>
        )}
        <label className="money-check">
          <input type="checkbox" checked={doc.withheld} onChange={(e) => onChange((prev) => ({ ...prev, withheld: e.target.checked }))} />
          <span>ที่ทำงานหักภาษีจากเงินเดือนทุกเดือน (ดูในสลิปว่ามี "ภาษี" หรือ "ภ.ง.ด.1")</span>
        </label>
        <label className="money-field">
          <span>ลดหย่อนอื่นทั้งปี (ประกันชีวิต/สุขภาพ SSF RMF กบข. พ่อแม่ ฯลฯ)</span>
          <NumberInput value={doc.allowances} max={5_000_000} onChange={(v) => onChange((prev) => ({ ...prev, allowances: v }))} ariaLabel="ลดหย่อนอื่นทั้งปี (บาท)" />
        </label>
      </section>

      <section className="shifts__card money-settings">
        <h2 className="wx-section__title"><Icon name="pencil" size={18} /> ตัวเลขจากสลิป</h2>
        <label className="money-field">
          <span>ยอดเงินเข้าจริงเดือนนี้ (ใส่เมื่อได้สลิป)</span>
          <ActualInput value={actual} onChange={setActual} />
        </label>
        {actual !== undefined && Math.abs(actual - est.net) >= 1 && (
          <p className="shifts__section-hint">
            {actual > est.net ? 'มากกว่า' : 'น้อยกว่า'}ยอดประมาณ {bahtShort(Math.abs(actual - est.net))}
            {' '}· ถ้าต่างทุกเดือน ลองปรับเงินที่ถูกหักด้านล่าง หรือค่าตอบแทนในตารางเวร
          </p>
        )}
        <label className="money-field">
          <span>เงินที่ถูกหักต่อเดือน ไม่รวมภาษี (ประกันสังคม กองทุน ฯลฯ ดูจากสลิป)</span>
          <NumberInput value={doc.deduct} max={1_000_000} onChange={(v) => onChange((prev) => ({ ...prev, deduct: v }))} ariaLabel="เงินที่ถูกหักต่อเดือน (บาท)" />
        </label>
        <p className="shifts__section-hint">
          ยอดประมาณใช้เงินเดือนและค่าตอบแทนที่ตั้งไว้ในตารางเวร · ภาษีเป็นการประมาณคร่าว ๆ ตามอัตราขั้นบันได ยอดจริงขึ้นกับรายได้ทั้งปีและลดหย่อนที่ใช้
          {' '}· คำแนะนำเป็นหลักทั่วไป ไม่ใช่คำแนะนำการลงทุนหรือภาษี
        </p>
        <label className="money-field">
          <span>เงินเดือนเข้าวันที่ (แอปจะเตือนให้โอนเก็บในหน้าแรก)</span>
          <select value={doc.payday} onChange={(e) => onChange((prev) => ({ ...prev, payday: Number(e.target.value) }))}>
            <option value={0}>ไม่ต้องเตือน</option>
            {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>วันที่ {d}</option>)}
            <option value={31}>วันสุดท้ายของเดือน</option>
          </select>
        </label>
        <DocSyncStatus status={status} />
      </section>
    </main>
  )
}
