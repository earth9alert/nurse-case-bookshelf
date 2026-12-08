import { useEffect, useState } from 'react'
import { Icon } from './Icon'
import { countItemsFrom, type InstrumentSet } from '../utils/instruments'

/** A count sheet for one case: count at the start, items added during, closing count */

const STORAGE_KEY = 'nurse-bookshelf-count'

interface CountItem {
  id: string
  name: string
  base: number
  added: number
  /** Closing count; null until counted */
  final: number | null
}

interface CountState {
  caseTitle: string
  startedAt: string
  items: CountItem[]
}

const DEFAULT_ITEMS = ['ผ้าก๊อซ (Gauze)', 'ผ้าซับ (Swab / Lap pad)', 'เข็มเย็บ (Needle)', 'ใบมีด (Blade)', 'เครื่องมือ (Instruments)']
/** With a set's instruments listed one by one, the catch-all "Instruments" row isn't needed */
const SOFT_GOODS = DEFAULT_ITEMS.slice(0, 4)

export interface CountPreset {
  name: string
  qty: number
}

const uid = () => Math.random().toString(36).slice(2, 10)

const toItem = (name: string, base = 0): CountItem => ({ id: uid(), name: name.slice(0, 60), base, added: 0, final: null })

/** Rows for preset items whose name isn't on the sheet yet */
function newRows(existing: CountItem[], preset: CountPreset[]): CountItem[] {
  const have = new Set(existing.map((i) => i.name.trim().toLowerCase()))
  return preset.filter((p) => !have.has(p.name.trim().toLowerCase())).map((p) => toItem(p.name, p.qty))
}

function freshState(caseTitle = '', preset?: CountPreset[]): CountState {
  const base = (preset?.length ? SOFT_GOODS : DEFAULT_ITEMS).map((name) => toItem(name))
  return {
    caseTitle,
    startedAt: new Date().toISOString(),
    items: preset?.length ? [...base, ...newRows(base, preset)] : base,
  }
}

function toNum(v: unknown, max = 9999): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0
}

function loadState(): CountState | null {
  try {
    const r = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<CountState> | null
    if (!r || !Array.isArray(r.items)) return null
    return {
      caseTitle: typeof r.caseTitle === 'string' ? r.caseTitle : '',
      startedAt: typeof r.startedAt === 'string' ? r.startedAt : new Date().toISOString(),
      items: r.items
        .filter((i): i is CountItem => Boolean(i) && typeof i.name === 'string')
        .map((i) => ({ id: typeof i.id === 'string' ? i.id : uid(), name: i.name.slice(0, 60), base: toNum(i.base), added: toNum(i.added), final: i.final == null ? null : toNum(i.final) })),
    }
  } catch {
    return null
  }
}

/** Anything typed in yet */
const hasCounts = (s: CountState) => s.items.some((i) => i.base > 0 || i.added > 0 || i.final != null)

function NumField({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <span className="count-num" role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(Math.max(0, (value ?? 0) - 1))} disabled={!value} aria-label={`ลด ${label} 1`}>−</button>
      <input
        type="text"
        inputMode="numeric"
        value={value ?? ''}
        placeholder="–"
        aria-label={label}
        onChange={(e) => {
          const t = e.target.value.replace(/\D/g, '')
          onChange(t === '' ? null : Math.min(9999, Number(t)))
        }}
        onFocus={(e) => e.currentTarget.select()}
      />
      <button type="button" onClick={() => onChange(Math.min(9999, (value ?? 0) + 1))} aria-label={`บวก ${label} 1`}>+</button>
    </span>
  )
}

export function CountSheet({ initialCaseTitle, presetItems, sets = [] }: {
  initialCaseTitle?: string
  /** Instruments to list (from the case's or a chosen set), with their usual quantity as the start count */
  presetItems?: CountPreset[]
  /** Instrument sets that can be added to the sheet */
  sets?: InstrumentSet[]
}) {
  const [state, setState] = useState<CountState>(() => {
    const saved = loadState()
    if (!saved || !hasCounts(saved)) return freshState(initialCaseTitle || saved?.caseTitle, presetItems)
    // A count in progress with no case name yet takes this case's name
    if (initialCaseTitle && !saved.caseTitle.trim()) return { ...saved, caseTitle: initialCaseTitle }
    // Opened from a different case than the count in progress: keep the count, offer a fresh one (notice below)
    return saved
  })
  const [confirmReset, setConfirmReset] = useState(false)
  const [newItem, setNewItem] = useState('')

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch { /* ignore */ }
  }, [state])

  const otherCase = Boolean(initialCaseTitle && state.caseTitle && initialCaseTitle !== state.caseTitle)
  const setsWithItems = sets.filter((x) => x.items.some((i) => i.name.trim()))

  const setItem = (id: string, p: Partial<CountItem>) =>
    setState((s) => ({ ...s, items: s.items.map((i) => (i.id === id ? { ...i, ...p } : i)) }))

  const counted = state.items.filter((i) => i.base + i.added > 0 || i.final != null)
  const allClosed = counted.length > 0 && counted.every((i) => i.final != null)
  const mismatched = counted.filter((i) => i.final != null && i.final !== i.base + i.added)

  return (
    <main className="app-main shifts count" id="main">
      <div className="shifts__card">
        <label className="count__case">
          <span>เคส</span>
          <input
            type="text"
            value={state.caseTitle}
            maxLength={120}
            placeholder="ชื่อเคส (ไม่ใส่ก็ได้)"
            onChange={(e) => setState((s) => ({ ...s, caseTitle: e.target.value }))}
          />
        </label>
        {otherCase && (
          <p className="count__notice">
            กำลังนับของเคส "{state.caseTitle}" ค้างอยู่
            <button type="button" onClick={() => setState(freshState(initialCaseTitle, presetItems))}>เริ่มนับ "{initialCaseTitle}"</button>
          </p>
        )}
        <p className="shifts__section-hint">
          ใส่จำนวนตอนเริ่ม กด + เมื่อส่งของเพิ่มระหว่างผ่า แล้วนับปิดก่อนปิดแผล · เป็นตัวช่วยจด ไม่แทนการนับตามมาตรฐานของโรงพยาบาล
        </p>
      </div>

      <section className={`count__status${allClosed ? (mismatched.length ? ' is-bad' : ' is-good') : ''}`} role="status" aria-live="polite">
        {allClosed
          ? mismatched.length
            ? `❗ ไม่ตรง ${mismatched.length} รายการ — นับซ้ำและแจ้งทีมทันที`
            : '✅ นับปิดตรงทุกรายการ'
          : counted.length
            ? `นับปิดแล้ว ${counted.filter((i) => i.final != null).length} / ${counted.length} รายการ`
            : 'เริ่มจากใส่จำนวนตั้งต้นของแต่ละรายการ'}
      </section>

      <ul className="count__items">
        {state.items.map((i) => {
          const total = i.base + i.added
          const diff = i.final == null ? null : i.final - total
          return (
            <li key={i.id} className={diff == null ? '' : diff === 0 ? 'is-ok' : 'is-off'}>
              <div className="count__row-head">
                <strong>{i.name}</strong>
                <span className="count__total">
                  รวม <b>{total}</b>
                  {diff != null && <em>{diff === 0 ? '✓ ตรง' : diff < 0 ? `ขาด ${-diff}` : `เกิน ${diff}`}</em>}
                </span>
                <button
                  type="button"
                  className="count__remove"
                  onClick={() => setState((s) => ({ ...s, items: s.items.filter((x) => x.id !== i.id) }))}
                  aria-label={`เอา ${i.name} ออก`}
                >
                  <Icon name="x" size={14} />
                </button>
              </div>
              <div className="count__fields">
                <label><span>ตั้งต้น</span><NumField label={`${i.name} ตั้งต้น`} value={i.base} onChange={(v) => setItem(i.id, { base: v ?? 0 })} /></label>
                <label><span>เพิ่มระหว่างผ่า</span><NumField label={`${i.name} ที่ส่งเพิ่มระหว่างผ่า`} value={i.added} onChange={(v) => setItem(i.id, { added: v ?? 0 })} /></label>
                <label><span>นับปิด</span><NumField label={`${i.name} นับปิด`} value={i.final} onChange={(v) => setItem(i.id, { final: v })} /></label>
              </div>
            </li>
          )
        })}
      </ul>

      <form
        className="count__add"
        onSubmit={(e) => {
          e.preventDefault()
          const name = newItem.trim()
          if (!name) return
          setState((s) => ({ ...s, items: [...s.items, { id: uid(), name: name.slice(0, 60), base: 0, added: 0, final: null }] }))
          setNewItem('')
        }}
      >
        <input type="text" value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="เพิ่มรายการ เช่น Bulldog clamp" maxLength={60} aria-label="ชื่อรายการที่จะเพิ่ม" />
        <button type="submit" className="shifts__action" disabled={!newItem.trim()}><Icon name="plus" size={18} /> เพิ่ม</button>
      </form>

      {setsWithItems.length > 0 && (
        <label className="count__from-set">
          <Icon name="scissors" size={16} />
          <select
            value=""
            aria-label="เพิ่มรายการจากเซ็ตเครื่องมือ"
            onChange={(e) => {
              const set = setsWithItems.find((x) => x.id === e.target.value)
              if (!set) return
              setState((st) => ({ ...st, items: [...st.items, ...newRows(st.items, countItemsFrom([set]))] }))
            }}
          >
            <option value="">เพิ่มรายการจากเซ็ตเครื่องมือ…</option>
            {setsWithItems.map((x) => (
              <option key={x.id} value={x.id}>{x.name.trim() || 'เซ็ตไม่มีชื่อ'}</option>
            ))}
          </select>
        </label>
      )}

      <button
        type="button"
        className={`count__reset${confirmReset ? ' is-confirm' : ''}`}
        onClick={() => {
          if (!confirmReset) {
            setConfirmReset(true)
            return
          }
          setState(freshState(initialCaseTitle, presetItems))
          setConfirmReset(false)
        }}
        onBlur={() => setConfirmReset(false)}
      >
        <Icon name="rotate" size={16} /> {confirmReset ? 'แตะอีกครั้งเพื่อล้างแล้วเริ่มเคสใหม่' : 'เริ่มนับเคสใหม่'}
      </button>
    </main>
  )
}
