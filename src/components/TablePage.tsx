import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TABLE_TIPS, TRAY, TRAY_BY_ID, TRAY_SOURCES, type TraySourceId } from '../data/tray'
import type { CloudDocStatus } from '../hooks/useCloudDoc'
import type { ModelId } from '../table3d/models'
import type { Focus, TableShow } from '../table3d/show'
import type { InstrumentSet } from '../utils/instruments'
import { clearedPlaces, freeSpot, samplePlaces, type Place, type Places, type TableDoc } from '../utils/table'
import { DocSyncStatus } from './DocSyncStatus'
import { Icon } from './Icon'
import { TableGame } from './TableGame'
import { TableStage } from './TableStage'

export type Picture = (id: ModelId) => string | undefined

export function TrayFrom({ ids }: { ids: TraySourceId[] }) {
  return (
    <p className="pose-from">
      ที่มา{' '}
      {ids.map((id, i) => <span key={id}>{i > 0 && ', '}<a href={TRAY_SOURCES[id].url} target="_blank" rel="noreferrer">{TRAY_SOURCES[id].short}</a></span>)}
    </p>
  )
}

/** One instrument's picture, or a quiet place for it while it is being made */
export const Shot = ({ id, picture }: { id: ModelId; picture: Picture | null }) => {
  const src = picture?.(id)
  return <span className="tray-shot">{src && <img src={src} alt="" />}</span>
}

const FOCUS: [Focus, string][] = [['both', 'ทั้งสองโต๊ะ'], ['mayo', 'Mayo'], ['back', 'Back table']]
const TABLE_NAME = { mayo: 'Mayo stand', back: 'Back table' } as const

/** The instrument table in 3D: lay it out, look at each one closely, and practise handing them over */
export function TablePage({ doc, status, onChange, sets, initialSetId, initialItem }: {
  doc: TableDoc
  status: CloudDocStatus
  onChange: (fn: (prev: TableDoc) => TableDoc) => void
  sets: InstrumentSet[]
  /** Practise with this set of hers (from its page) */
  initialSetId?: string
  /** Look at this one (from a search result) */
  initialItem?: ModelId
}) {
  const [tab, setTab] = useState<'arrange' | 'play'>(initialSetId ? 'play' : 'arrange')
  const [picked, setPicked] = useState<ModelId | null>(initialItem ?? null)
  const [focus, setFocus] = useState<Focus>('both')
  /** Up close, alone or beside its lookalike */
  const [close, setClose] = useState<{ ids: ModelId[]; open: boolean } | null>(initialItem ? { ids: [initialItem], open: false } : null)
  const [undo, setUndo] = useState<Places | null>(null)
  const [playing, setPlaying] = useState(false)
  const [show, setShow] = useState<TableShow | null>(null)
  const [picture, setPicture] = useState<{ of: Picture } | null>(null)
  const topRef = useRef<HTMLDivElement>(null)

  const ready = useCallback((s: TableShow | null, of: Picture | null) => { setShow(s); setPicture(of && { of }) }, [])

  const setPlaces = useCallback((fn: (p: Places) => Places) => onChange((d) => ({ ...d, places: fn(d.places) })), [onChange])
  const put = useCallback((id: ModelId, place: Place) => {
    setUndo(null)
    setPlaces((p) => ({ ...p, [id]: place }))
  }, [setPlaces])

  useEffect(() => {
    if (!show || playing) return
    show.onPlace = (id, place) => { put(id, place); setPicked(id) }
    show.onPick = setPicked
  }, [show, playing, put])
  useEffect(() => {
    if (!show || playing) return
    if (close) show.close(close.ids, close.open)
    else show.arrange(doc.places, tab === 'play' ? 'mayo' : focus, tab === 'play' ? null : picked)
  }, [show, playing, close, doc.places, focus, picked, tab])

  const look = useCallback((ids: ModelId[]) => {
    setClose({ ids, open: false })
    topRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [])
  const play = useCallback((on: boolean) => {
    setPlaying(on)
    // The request, the tray and the clock fit one phone screen together once the tabs are out of the way
    if (on) requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  }, [])
  const swap = (next: (p: Places) => Places) => { setUndo(doc.places); setPicked(null); setPlaces(next) }
  const item = picked && TRAY_BY_ID.get(picked)
  const at = picked && doc.places[picked]
  const turn = (by: number) => { if (picked && at) put(picked, freeSpot(picked, { ...at, turn: (at.turn + by + 360) % 360 }, doc.places)) }
  const move = () => {
    if (!picked || !at) return
    const on = at.on === 'mayo' ? 'back' : 'mayo'
    put(picked, freeSpot(picked, { ...at, on, x: 0, z: 0 }, doc.places))
    if (focus !== 'both') setFocus(on)
  }
  const lists = useMemo(() => (['mayo', 'back'] as const).map((on) => ({ on, items: TRAY.filter((t) => doc.places[t.id].on === on) })), [doc.places])

  const closeUp = close && (
    <section className="tray-card" aria-live="polite">
      {close.ids.map((id) => {
        const t = TRAY_BY_ID.get(id)!
        return (
          <div key={id} className="tray-card__item">
            <h2>{t.name}</h2>
            <p><b>{t.mark}</b></p>
            <p>{t.use}</p>
            <TrayFrom ids={t.sources} />
          </div>
        )
      })}
      <div className="tray-card__acts">
        {close.ids.length === 1 && TRAY_BY_ID.get(close.ids[0])!.pair !== close.ids[0] && (
          <button type="button" onClick={() => setClose({ ids: [close.ids[0], TRAY_BY_ID.get(close.ids[0])!.pair], open: close.open })}><Icon name="swap" size={16} /> เทียบกับ {TRAY_BY_ID.get(TRAY_BY_ID.get(close.ids[0])!.pair)!.name}</button>
        )}
        <button type="button" aria-pressed={close.open} onClick={() => setClose({ ...close, open: !close.open })}>{close.open ? 'หุบปาก' : 'อ้าปาก'}</button>
        <button type="button" onClick={() => setClose(null)}><Icon name="arrowLeft" size={16} /> กลับ</button>
      </div>
    </section>
  )

  return (
    <main className="app-main shifts tray" id="main">
      <div className="sutures__tabs" role="tablist" aria-label="โต๊ะเครื่องมือ">
        <button type="button" role="tab" aria-selected={tab === 'arrange'} className={tab === 'arrange' ? 'is-active' : ''} onClick={() => { setTab('arrange'); setClose(null); setPlaying(false) }}>จัดโต๊ะ</button>
        <button type="button" role="tab" aria-selected={tab === 'play'} className={tab === 'play' ? 'is-active' : ''} onClick={() => { setTab('play'); setClose(null) }}>หยิบให้ทัน</button>
      </div>

      <div className="tray__cols">
        <div className="tray__top" ref={topRef}>
          <TableStage
            tall={playing} onReady={ready}
            label={close ? `ภาพใกล้ของ ${close.ids.map((id) => TRAY_BY_ID.get(id)!.name).join(' และ ')}` : playing ? 'ถาดเครื่องมือกับมือหมอ เลือกจากปุ่มด้านล่างได้เช่นกัน' : 'โต๊ะเครื่องมือ 3 มิติ เลือกเครื่องมือจากรายการด้านล่างได้เช่นกัน'}
          />
          {tab === 'arrange' && !close && (
            <div className="tray__focus" role="group" aria-label="มุมมอง">
              {FOCUS.map(([id, label]) => <button key={id} type="button" aria-pressed={focus === id} onClick={() => setFocus(id)}>{label}</button>)}
            </div>
          )}
        </div>

        <div className="tray__side">
          {tab === 'play' && !close && (
            <TableGame show={show} picture={picture?.of ?? null} doc={doc} onChange={onChange} sets={sets} initialSetId={initialSetId} playing={playing} onPlaying={play} onLook={look} />
          )}
          {closeUp}
          {tab === 'arrange' && !close && (
            <>
              <section className="tray-card" aria-live="polite">
                {item && at ? (
                  <>
                    <div className="tray-card__item">
                      <h2>{item.name}</h2>
                      {item.call && <p className="tray-card__call">{item.call}</p>}
                      <p><b>{item.mark}</b></p>
                      <p>{item.use}</p>
                      <TrayFrom ids={item.sources} />
                    </div>
                    <div className="tray-card__acts">
                      <button type="button" onClick={() => look([item.id])}><Icon name="search" size={16} /> ดูใกล้ ๆ</button>
                      <button type="button" onClick={move}><Icon name="swap" size={16} /> ย้ายไป {at.on === 'mayo' ? 'back table' : 'Mayo'}</button>
                      <span className="tray-card__turn" role="group" aria-label="หมุนเครื่องมือ">
                        <button type="button" onClick={() => turn(30)} aria-label="หมุนทวนเข็มนาฬิกา"><Icon name="rotate" size={18} /></button>
                        <button type="button" onClick={() => turn(-30)} aria-label="หมุนตามเข็มนาฬิกา"><Icon name="rotate" size={18} /></button>
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="tray-card__hint">ลากเครื่องมือไปวางตรงไหนก็ได้ทั้งสองโต๊ะ แตะหนึ่งครั้งเพื่อดูว่าคืออะไร ลากผ้าว่าง ๆ เพื่อหมุนโต๊ะ</p>
                )}
              </section>

              <div className="tray__acts">
                <button type="button" onClick={() => swap(samplePlaces)}>จัดตามตัวอย่าง</button>
                <button type="button" onClick={() => swap(clearedPlaces)}>เริ่มจาก Mayo ว่าง</button>
                {undo && <button type="button" className="is-undo" onClick={() => { const was = undo; setUndo(null); setPlaces(() => was) }}><Icon name="undo" size={16} /> เลิกทำ</button>}
              </div>

              {lists.map(({ on, items }) => (
                <section key={on} className="tray__list">
                  <h2>{TABLE_NAME[on]} <small>{items.length} ชิ้น</small></h2>
                  {items.length === 0 ? <p className="tray__none">ยังไม่มีของ ลากจาก back table มาวาง หรือเลือกจากรายการแล้วกดย้าย</p> : (
                    <ul>
                      {items.map((t) => (
                        <li key={t.id}>
                          <button type="button" aria-pressed={picked === t.id} onClick={() => { setPicked(picked === t.id ? null : t.id); topRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }}>
                            <Shot id={t.id} picture={picture?.of ?? null} />
                            <span><strong>{t.name}</strong><small>{t.use}</small></span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}

              <section className="tray__tips">
                <h2>จัดยังไงให้หยิบง่าย</h2>
                <ul>{TABLE_TIPS.map((t) => <li key={t.text}>{t.text}<TrayFrom ids={t.sources} /></li>)}</ul>
              </section>
              <p className="sutures__note">การจัดโต๊ะไม่มีแบบตายตัว แต่ละหมอและโรงพยาบาลต่างกัน ตัวอย่างนี้ย่อจากคู่มือของต่างประเทศ ข้อมูลเครื่องมือส่วนหนึ่งมาจากคณะสัตวแพทย์ (USask) และโมเดลปั้นจากลักษณะทั่วไป ให้พี่ในทีมช่วยดูเทียบกับของจริงก่อนใช้</p>
              <DocSyncStatus status={status} />
            </>
          )}
        </div>
      </div>
    </main>
  )
}
