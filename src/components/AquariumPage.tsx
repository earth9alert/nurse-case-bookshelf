import { useEffect, useRef, useState } from 'react'
import { FishTank, TankThumb, type TankHandle, type TankMode } from './FishTank'
import { Icon } from './Icon'
import { DocSyncStatus } from './DocSyncStatus'
import type { CloudDocStatus } from '../hooks/useCloudDoc'
import {
  DECOR_KINDS, FISH_KINDS, GROWN_DAYS, MAX_DECOR, MAX_FISH, MAX_FISH_NAME, SANDS, SCENES,
  arrange, fed, fishName, isHungry, kindLabel,
  type AquariumDoc, type Decor, type DecorKind, type Fish, type FishKind, type LightId,
} from '../utils/aquarium'
import { homeSpot, sunTimes } from '../utils/daylight'
import { clock, loadWeatherSettings } from '../utils/weather'

type Tab = Exclude<TankMode, 'watch'>

const TABS: { id: Tab; label: string }[] = [
  { id: 'feed', label: 'ให้อาหาร' },
  { id: 'play', label: 'เล่น' },
  { id: 'arrange', label: 'จัดตู้' },
  { id: 'fish', label: 'ปลา' },
]

const LIGHT_LABELS: { id: LightId; label: string }[] = [
  { id: 'auto', label: 'ตามเวลาจริง' },
  { id: 'day', label: 'กลางวัน' },
  { id: 'night', label: 'กลางคืน' },
]

/** Today's sun, for the place set on the weather page */
function sunLine(): string {
  const { place } = loadWeatherSettings()
  const spot = place ?? homeSpot()
  const times = sunTimes(Date.now(), spot)
  const where = place ? `ที่${place.name}` : spot.lon === 100.5 ? 'ที่กรุงเทพฯ' : ''
  return `${times ? `แสงไล่ตามดวงอาทิตย์${where} วันนี้ขึ้น ${clock(times.rise)} ตก ${clock(times.set)} · ` : ''}ปลาเข้านอน 22.00 ตื่น 05.00`
}

const growth = (f: Fish) => (f.fedDays >= GROWN_DAYS ? 'โตเต็มวัยแล้ว' : `ให้อาหารอีก ${GROWN_DAYS - f.fedDays} วันจะโตเต็มวัย`)

/** The whole tank: feed, play, arrange, and choose who lives in it */
export function AquariumPage({ doc, status, onChange }: {
  doc: AquariumDoc
  status: CloudDocStatus
  onChange: (fn: (prev: AquariumDoc) => AquariumDoc) => void
}) {
  const tank = useRef<TankHandle>(null)
  const [tab, setTab] = useState<Tab>(doc.fish.length ? 'feed' : 'fish')
  const [ball, setBall] = useState(false)
  const [pops, setPops] = useState(0)
  const [decorId, setDecorId] = useState<string | null>(null)
  const [fishId, setFishId] = useState<string | null>(null)
  const decor = doc.decor.find((d) => d.id === decorId)
  const fish = doc.fish.find((f) => f.id === fishId)

  // A fish just added, or tapped in the water, comes into view in the row too
  const school = useRef<HTMLDivElement>(null)
  useEffect(() => {
    school.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [fishId])

  const change = (patch: (prev: AquariumDoc) => Partial<AquariumDoc>) => onChange((prev) => arrange(prev, patch(prev)))
  const patchDecor = (id: string, p: Partial<Decor>) => change((prev) => ({ decor: prev.decor.map((d) => (d.id === id ? { ...d, ...p } : d)) }))
  const patchFish = (id: string, p: Partial<Fish>) => change((prev) => ({ fish: prev.fish.map((f) => (f.id === id ? { ...f, ...p } : f)) }))

  const addDecor = (kind: DecorKind) => {
    if (doc.decor.length >= MAX_DECOR) return
    const d: Decor = { id: crypto.randomUUID(), kind, x: 0.2 + Math.random() * 0.6, depth: 0.3 + Math.random() * 0.4, flip: Math.random() < 0.5 }
    change((prev) => ({ decor: [...prev.decor, d] }))
    setDecorId(d.id)
  }
  const nextDecor = () => {
    const order = [...doc.decor].sort((a, b) => a.x - b.x)
    setDecorId(order[(order.findIndex((d) => d.id === decorId) + 1) % order.length]?.id ?? null)
  }
  const nudge = (d: Decor, dx: number, dz: number) =>
    patchDecor(d.id, { x: Math.min(0.97, Math.max(0.03, d.x + dx)), depth: Math.min(1, Math.max(0, d.depth + dz)) })

  const addFish = (kind: FishKind) => {
    if (doc.fish.length >= MAX_FISH) return
    const used = doc.fish.filter((f) => f.kind === kind).length
    const f: Fish = { id: crypto.randomUUID(), kind, color: used % FISH_KINDS.find((k) => k.id === kind)!.colors.length, name: '', fedDays: 0, fedAt: 0 }
    change((prev) => ({ fish: [...prev.fish, f] }))
    setFishId(f.id)
  }
  const release = (f: Fish) => {
    if (!window.confirm(`ปล่อย${fishName(f)}กลับทะเลใช่ไหม?`)) return
    change((prev) => ({ fish: prev.fish.filter((x) => x.id !== f.id) }))
    setFishId(null)
  }

  return (
    <main className="app-main aqua" id="main">
      <div className="aqua-top">
        <div className="aqua-glass">
          <FishTank
            ref={tank}
            doc={doc}
            mode={tab}
            label={`ตู้ปลา มีปลา ${doc.fish.length} ตัว ของตกแต่ง ${doc.decor.length} ชิ้น`}
            ball={ball}
            selected={tab === 'fish' ? fishId : decorId}
            onFed={(id) => onChange((prev) => fed(prev, id))}
            onPop={() => setPops((n) => n + 1)}
            onPickFish={setFishId}
            onPickDecor={setDecorId}
            onMoveDecor={(id, x, depth) => patchDecor(id, { x, depth })}
          />
        </div>
      </div>

      <div className="aqua-tabs" role="group" aria-label="ทำอะไรกับตู้ปลา">
        {TABS.map((t) => (
          <button key={t.id} type="button" className={tab === t.id ? 'is-active' : ''} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>

      <div className="aqua-panel">
        {tab === 'feed' && (
          <>
            <div className="aqua-lead">
              <p>{doc.fish.length ? 'แตะหรือลากบนน้ำเพื่อโปรยอาหาร' : 'ยังไม่มีปลาในตู้ ไปที่แท็บปลาเพื่อเลือกมาเลี้ยง'}</p>
              {doc.fish.length > 0 && <button type="button" className="aqua-btn is-main" onClick={() => tank.current?.feed()}>โปรยอาหาร</button>}
            </div>
            <ul className="aqua-list">
              {doc.fish.map((f) => (
                <li key={f.id}>
                  <TankThumb fish={f.kind} color={f.color} size={52} />
                  <span className="aqua-list__text">
                    <strong>{fishName(f)}</strong>
                    <small>{growth(f)}</small>
                    <span className="aqua-grow" aria-hidden="true"><i style={{ width: `${Math.min(100, (f.fedDays / GROWN_DAYS) * 100)}%` }} /></span>
                  </span>
                  <span className={`aqua-mood ${isHungry(f) ? 'is-hungry' : ''}`}>{isHungry(f) ? 'หิวแล้ว' : 'อิ่มแล้ว'}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        {tab === 'play' && (
          <>
            <p className="aqua-hint">ลากนิ้วในน้ำแล้วปลาจะว่ายตาม แตะที่ตัวปลาเพื่อลูบ แตะฟองเพื่อให้แตก</p>
            <div className="aqua-row">
              <button type="button" className="aqua-btn is-main" onClick={() => tank.current?.blow()}>เป่าฟอง</button>
              <button type="button" className="aqua-btn" aria-pressed={ball} onClick={() => setBall((b) => !b)}>{ball ? 'เก็บลูกบอล' : 'โยนลูกบอล'}</button>
              {pops > 0 && <span className="aqua-count" role="status">แตกไป {pops} ฟอง</span>}
            </div>
          </>
        )}

        {tab === 'arrange' && (
          <>
            {decor ? (
              <div className="aqua-tool" role="group" aria-label={`ปรับ${DECOR_KINDS.find((k) => k.id === decor.kind)!.label}`}>
                <strong>{DECOR_KINDS.find((k) => k.id === decor.kind)!.label}</strong>
                <button type="button" className="aqua-btn is-danger" onClick={() => { change((prev) => ({ decor: prev.decor.filter((d) => d.id !== decor.id) })); setDecorId(null) }}>เอาออก</button>
                <button type="button" className="aqua-btn is-icon" aria-label="ย้ายไปซ้าย" onClick={() => nudge(decor, -0.04, 0)}><Icon name="arrowLeft" size={18} /></button>
                <button type="button" className="aqua-btn is-icon" aria-label="ย้ายไปขวา" onClick={() => nudge(decor, 0.04, 0)}><Icon name="arrowRight" size={18} /></button>
                <button type="button" className="aqua-btn" onClick={() => patchDecor(decor.id, { depth: decor.depth < 0.5 ? 0.8 : 0.2 })}>{decor.depth < 0.5 ? 'มาข้างหน้า' : 'ไปข้างหลัง'}</button>
                <button type="button" className="aqua-btn" onClick={() => patchDecor(decor.id, { flip: !decor.flip })}>กลับด้าน</button>
              </div>
            ) : (
              <div className="aqua-lead">
                <p>{doc.decor.length ? 'แตะของในตู้แล้วลากไปวางตรงที่ชอบ' : 'เลือกของข้างล่างมาวางในตู้ได้เลย'}</p>
                {doc.decor.length > 0 && <button type="button" className="aqua-btn" onClick={nextDecor}>เลือกทีละชิ้น</button>}
              </div>
            )}

            <h2>ของตกแต่ง <small>{doc.decor.length}/{MAX_DECOR} ชิ้น</small></h2>
            <div className="aqua-picks">
              {DECOR_KINDS.map((k) => (
                <button key={k.id} type="button" disabled={doc.decor.length >= MAX_DECOR} aria-label={`เพิ่ม${k.label}`} onClick={() => addDecor(k.id)}>
                  <TankThumb decor={k.id} size={54} />
                  <span>{k.label}</span>
                </button>
              ))}
            </div>
            {doc.decor.length >= MAX_DECOR && <p className="aqua-hint">ตู้เต็มแล้ว เอาบางชิ้นออกก่อนถึงจะเพิ่มได้</p>}

            <h2>สีน้ำ</h2>
            <div className="aqua-swatches">
              {SCENES.map((s) => (
                <button key={s.id} type="button" aria-pressed={doc.scene === s.id} onClick={() => change(() => ({ scene: s.id }))}>
                  <i style={{ background: `linear-gradient(${s.top}, ${s.mid} 45%, ${s.low})` }} />
                  <span>{s.label}</span>
                </button>
              ))}
            </div>
            <h2>พื้นตู้</h2>
            <div className="aqua-swatches">
              {SANDS.map((s) => (
                <button key={s.id} type="button" aria-pressed={doc.sand === s.id} onClick={() => change(() => ({ sand: s.id }))}>
                  <i style={{ background: `linear-gradient(${s.light}, ${s.dark})` }} />
                  <span>{s.label}</span>
                </button>
              ))}
            </div>
            <h2>ไฟในตู้</h2>
            <div className="aqua-tabs is-small" role="group" aria-label="ไฟในตู้">
              {LIGHT_LABELS.map((l) => (
                <button key={l.id} type="button" className={doc.light === l.id ? 'is-active' : ''} aria-pressed={doc.light === l.id} onClick={() => change(() => ({ light: l.id }))}>{l.label}</button>
              ))}
            </div>
            {doc.light === 'auto' && <p className="aqua-hint">{sunLine()}</p>}
            <label className="aqua-switch">
              <input type="checkbox" checked={doc.home} onChange={(e) => { const home = e.target.checked; change(() => ({ home })) }} />
              <span>แสดงตู้ปลาบนหน้าหลัก</span>
            </label>
          </>
        )}

        {tab === 'fish' && (
          <>
            {doc.fish.length > 0 && (
              <div className="aqua-school" ref={school} role="group" aria-label="ปลาในตู้">
                {doc.fish.map((f) => (
                  <button key={f.id} type="button" aria-pressed={f.id === fishId} onClick={() => setFishId(f.id === fishId ? null : f.id)}>
                    <TankThumb fish={f.kind} color={f.color} size={52} />
                    <span>{fishName(f)}</span>
                  </button>
                ))}
              </div>
            )}
            {fish && (
              <div className="aqua-edit" key={fish.id}>
                <label>
                  <span>ชื่อ</span>
                  <input
                    type="text"
                    maxLength={MAX_FISH_NAME}
                    value={fish.name}
                    placeholder={kindLabel(fish.kind)}
                    onChange={(e) => patchFish(fish.id, { name: e.target.value })}
                  />
                </label>
                <div className="aqua-colors" role="group" aria-label="สี">
                  {FISH_KINDS.find((k) => k.id === fish.kind)!.colors.map((_, i) => (
                    <button key={i} type="button" aria-label={`สีที่ ${i + 1}`} aria-pressed={fish.color === i} onClick={() => patchFish(fish.id, { color: i })}>
                      <TankThumb fish={fish.kind} color={i} size={48} />
                    </button>
                  ))}
                </div>
                <p>{kindLabel(fish.kind)} {growth(fish)}</p>
                <button type="button" className="aqua-btn is-danger" onClick={() => release(fish)}>ปล่อยกลับทะเล</button>
              </div>
            )}

            <h2>รับมาเลี้ยงเพิ่ม <small>{doc.fish.length}/{MAX_FISH} ตัว</small></h2>
            <div className="aqua-picks">
              {FISH_KINDS.map((k) => (
                <button key={k.id} type="button" disabled={doc.fish.length >= MAX_FISH} aria-label={`เพิ่ม${k.label}`} onClick={() => addFish(k.id)}>
                  <TankThumb fish={k.id} color={0} size={54} />
                  <span>{k.label}</span>
                </button>
              ))}
            </div>
            {doc.fish.length >= MAX_FISH && <p className="aqua-hint">ตู้เต็มแล้ว ปล่อยบางตัวกลับทะเลก่อนถึงจะเพิ่มได้</p>}
          </>
        )}
      </div>
      <DocSyncStatus status={status} />
    </main>
  )
}
