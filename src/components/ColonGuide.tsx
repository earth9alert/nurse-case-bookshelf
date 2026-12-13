import { useId, type ReactNode } from 'react'
import { Icon } from './Icon'
import { PART_BY_ID, type BodyPart } from '../data/anatomy'
import {
  COLON_DISCLAIMER, LOOP_SCENARIOS, LOOP_SIGNS, MAX_DEPTH, POSITION_RULES, PRESS_TIPS, scopeRoute, segmentAt,
  type LoopScenario, type ScopeViewKind,
} from '../data/colon'
import { MAX_NOTE } from '../utils/anatomyNotes'
import { polylineD, samplePath, type Point } from '../utils/pathGeom'

/* ── Inside the body picture ── */

/** Faint liver and spleen behind the bowel: they explain the blue shadows at the two flexures */
export function ColonBackdrop() {
  const context = ['liver', 'spleen'].map((id) => PART_BY_ID.get(id)!)
  return (
    <g className="colon-backdrop" aria-hidden="true">
      {context.map((p) => (
        <g key={p.id}>
          {p.front!.map((s, i) => <path key={i} d={s.d} />)}
          <text x={p.id === 'liver' ? 98 : 131} y={p.id === 'liver' ? 172 : 158} textAnchor="middle">
            {p.id === 'liver' ? 'ตับ' : 'ม้าม'}
          </text>
        </g>
      ))}
    </g>
  )
}

/** The scope (by depth, or a scenario's looped shape), the navel, and where to press */
export function ColonOverlay({ depth, scenario }: { depth: number; scenario: LoopScenario | null }) {
  let scope: Point[] = []
  if (scenario?.scope) scope = samplePath(scenario.scope)
  else if (scenario?.depth) scope = scopeRoute(scenario.depth)
  else if (depth > 0) scope = scopeRoute(depth)
  const tip = scope[scope.length - 1]

  return (
    <g className="colon-overlay">
      <defs>
        <marker id="colon-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 Z" className="colon-arrow-head" />
        </marker>
      </defs>
      <g className="colon-navel" aria-hidden="true">
        <circle cx="100" cy="214" r="1.5" />
        <text x="103.4" y="215.4">สะดือ</text>
      </g>
      {scope.length > 1 && (
        <g className="colon-scope" aria-hidden="true">
          <path d={polylineD(scope)} className="colon-scope__under" />
          <path d={polylineD(scope)} className="colon-scope__line" />
          <circle cx={tip[0]} cy={tip[1]} r="2.3" className="colon-scope__tip" />
        </g>
      )}
      {scenario?.presses.map((p) => (
        <g key={`${scenario.id}-${p.label}`} className="colon-press" aria-hidden="true">
          <circle cx={p.x} cy={p.y} r="7.5" className="colon-press__pulse" />
          <circle cx={p.x} cy={p.y} r="5" className="colon-press__dot" />
          {p.dir && (
            <line
              x1={p.x + p.dir[0] * 6}
              y1={p.y + p.dir[1] * 6}
              x2={p.x + p.dir[0] * 17}
              y2={p.y + p.dir[1] * 17}
              className="colon-press__arrow"
              markerEnd="url(#colon-arrow)"
            />
          )}
          <text x={p.x} y={p.y + 1.9} textAnchor="middle">{p.label}</text>
        </g>
      ))}
    </g>
  )
}

/* ── Under the picture ── */

/** Slide the scope in, centimetre by centimetre, and see where the tip is */
export function ScopeSlider({ depth, onChange }: { depth: number; onChange: (cm: number) => void }) {
  const here = depth > 0 ? segmentAt(depth) : null
  return (
    <div className="colon-slider">
      <label htmlFor="colon-depth">
        <span>จำลองสอดกล้อง</span>
        <strong>{here ? `${depth} ซม. · ${here.th}` : 'ลากเพื่อสอดกล้อง'}</strong>
      </label>
      <input
        id="colon-depth"
        type="range"
        min={0}
        max={MAX_DEPTH}
        step={1}
        value={depth}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={here ? `${depth} เซนติเมตร ${here.th}` : 'ยังไม่สอดกล้อง'}
      />
      <div className="colon-slider__scale" aria-hidden="true">
        <span>0</span><span>15</span><span>35</span><span>50</span><span>65</span><span>80 ซม.</span>
      </div>
    </div>
  )
}

/* ── In the panel ── */

/** A sketch of what each segment looks like through the scope (not a real photo) */
export function ScopeView({ kind }: { kind: ScopeViewKind }) {
  const uid = useId().replace(/:/g, '')
  const blind = kind === 'cecum' || kind === 'icv' || kind === 'appendix' || kind === 'anal'
  const lumen: Point =
    kind === 'sigmoid' ? [76, 42] : kind === 'splenic' || kind === 'hepatic' ? [86, 36] : [60, 60]
  const ring = (k: number, rx: number, ry: number, cx = 60, cy = 60) => (
    <g key={k}>
      <ellipse cx={cx} cy={cy + 1.6} rx={rx} ry={ry} className="sv-fold-shadow" />
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} className="sv-fold" />
    </g>
  )
  const tri = (k: number, r: number, cx = 60, cy = 62) => {
    const pts = [-90, 30, 150].map((a) => [cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180)])
    const d = `M${pts[0].join(' ')} L${pts[1].join(' ')} L${pts[2].join(' ')}Z`
    return (
      <g key={k}>
        <path d={d} className="sv-fold-shadow" transform="translate(0 1.6)" />
        <path d={d} className="sv-fold" />
      </g>
    )
  }

  let body: ReactNode = null
  switch (kind) {
    case 'anal':
      body = (
        <>
          <ellipse cx="60" cy="70" rx="40" ry="30" className="sv-fold" />
          {[[34, 64], [86, 66], [60, 92]].map(([x, y]) => <ellipse key={x} cx={x} cy={y} rx="12" ry="9" className="sv-hemorrhoid" />)}
          <path d="M48 120 L48 66 Q60 54 72 66 L72 120Z" className="sv-shaft" />
          <path d="M53 118 L53 68" className="sv-shaft-shine" />
        </>
      )
      break
    case 'rectum':
      body = (
        <>
          <path d="M8 52 Q34 30 66 40" className="sv-valve" />
          <path d="M60 92 Q88 96 112 70" className="sv-valve" />
          <path d="M14 78 Q24 74 30 82 M22 76 Q22 66 30 62 M96 30 Q88 38 92 46 M92 38 Q100 40 106 46" className="sv-vessel" />
          <circle cx="60" cy="60" r="16" className="sv-lumen" />
        </>
      )
      break
    case 'sigmoid':
      body = (
        <>
          {[0, 1, 2, 3].map((k) => ring(k, 46 - k * 11, 40 - k * 10, 56 + k * 5, 66 - k * 6))}
          <ellipse cx={lumen[0]} cy={lumen[1]} rx="7" ry="5" className="sv-lumen" transform={`rotate(-30 ${lumen[0]} ${lumen[1]})`} />
        </>
      )
      break
    case 'tube':
      body = (
        <>
          {[0, 1, 2, 3].map((k) => ring(k, 46 - k * 10, 44 - k * 10))}
          <circle cx="60" cy="60" r="7" className="sv-lumen" />
        </>
      )
      break
    case 'splenic':
    case 'hepatic':
      body = (
        <>
          <ellipse cx="36" cy="76" rx="34" ry="26" className={kind === 'hepatic' ? 'sv-shadow sv-shadow--liver' : 'sv-shadow'} />
          {[0, 1, 2].map((k) => ring(k, 48 - k * 12, 40 - k * 10, 66 + k * 7, 52 - k * 6))}
          <ellipse cx={lumen[0]} cy={lumen[1]} rx="9" ry="5" className="sv-lumen" transform={`rotate(-35 ${lumen[0]} ${lumen[1]})`} />
        </>
      )
      break
    case 'triangle':
    case 'wide':
      body = (
        <>
          {(kind === 'wide' ? [50, 36, 24] : [46, 34, 24, 15]).map((r, k) => tri(k, r))}
          {tri(9, kind === 'wide' ? 12 : 8)}
          <circle cx="60" cy="62" r={kind === 'wide' ? 9 : 6} className="sv-lumen" />
        </>
      )
      break
    case 'cecum':
    case 'appendix':
      body = (
        <>
          {['M60 64 L60 4', 'M60 64 L8 100', 'M60 64 L112 100'].map((d) => (
            <g key={d}>
              <path d={d} className="sv-y-shadow" />
              <path d={d} className="sv-y" />
            </g>
          ))}
          {kind === 'appendix' && <ellipse cx="60" cy="64" rx="17" ry="12" className="sv-ring" />}
          <path d="M47 71 Q60 52 73 71 Q60 62 47 71Z" className="sv-orifice" />
        </>
      )
      break
    case 'icv':
      body = (
        <>
          <path d="M60 64 L60 4 M60 64 L112 100" className="sv-y" />
          <ellipse cx="54" cy="70" rx="34" ry="16" className="sv-lip" />
          <path d="M28 70 Q54 80 80 70" className="sv-slit" />
        </>
      )
      break
    case 'ileum':
      body = (
        <>
          {Array.from({ length: 60 }, (_, k) => {
            const a = k * 2.4
            const r = 18 + ((k * 37) % 36)
            return <circle key={k} cx={60 + r * Math.cos(a)} cy={60 + r * Math.sin(a)} r={k % 9 === 0 ? 2.6 : 1.1} className="sv-villi" />
          })}
          <circle cx="60" cy="60" r="8" className="sv-lumen" />
        </>
      )
      break
  }

  return (
    <figure className="scope-view">
      <svg viewBox="0 0 120 120" role="img" aria-label="ภาพวาดจำลองมุมมองผ่านกล้อง">
        <defs>
          <radialGradient id={`${uid}-m`} cx={`${(lumen[0] / 120) * 100}%`} cy={`${(lumen[1] / 120) * 100}%`} r="75%">
            <stop offset="0" stopColor={blind ? '#c9685a' : '#3d1310'} />
            <stop offset={blind ? '0.5' : '0.28'} stopColor={blind ? '#de8c7c' : '#a9493f'} />
            <stop offset="1" stopColor="#f6c3b4" />
          </radialGradient>
          <clipPath id={`${uid}-c`}><circle cx="60" cy="60" r="56" /></clipPath>
        </defs>
        <g clipPath={`url(#${uid}-c)`}>
          <rect width="120" height="120" fill={`url(#${uid}-m)`} />
          {body}
        </g>
        <circle cx="60" cy="60" r="56" className="sv-rim" />
      </svg>
      <figcaption>ภาพวาดจำลอง</figcaption>
    </figure>
  )
}

/** "My note" under a structure or a scenario: kept in her own synced document */
export function MyNote({ value, onChange, placeholder }: { value: string; onChange: (text: string) => void; placeholder: string }) {
  const id = useId()
  return (
    <div className="anat-mynote">
      <label htmlFor={id}>
        <Icon name="pencil" size={15} /> โน้ตของฉัน
      </label>
      <textarea
        id={id}
        value={value}
        maxLength={MAX_NOTE}
        rows={value ? 3 : 2}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}

/** Facts of a bowel segment: distance, what the scope sees, position */
export function ColonFacts({ part }: { part: BodyPart }) {
  return (
    <div className="colon-facts">
      {part.scopeView && <ScopeView kind={part.scopeView} />}
      <dl>
        {part.cm && (
          <>
            <dt>ระยะจากปากทวาร</dt>
            <dd>ประมาณ {part.cm[0]}–{part.cm[1]} ซม. (กล้องตรง ไม่ขด)</dd>
          </>
        )}
        {part.facts?.map((f) => (
          <div key={f.label} className="colon-facts__row">
            <dt>{f.label}</dt>
            <dd>{f.text}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** What to do in one looping situation */
export function ScenarioCard({ scenario, note, onNote }: { scenario: LoopScenario; note: string; onNote: (text: string) => void }) {
  return (
    <>
      <header>
        <span className="anat-info__badge">ช่วยหมอเมื่อกล้องขด</span>
        <h2>{scenario.title}</h2>
      </header>
      <dl className="colon-steps">
        <div>
          <dt>สังเกตได้จาก</dt>
          <dd>{scenario.signs}</dd>
        </div>
        <div>
          <dt>หมอมักทำ</dt>
          <dd>{scenario.doctor}</dd>
        </div>
        <div className="colon-steps__nurse">
          <dt>พยาบาลช่วย</dt>
          <dd>
            <ol>
              {scenario.nurse.map((n, i) => (
                <li key={n}>
                  {scenario.presses[i] ? <span className="colon-steps__num">{scenario.presses[i].label}</span> : <span className="colon-steps__num is-plain">•</span>}
                  {n}
                </li>
              ))}
            </ol>
          </dd>
        </div>
        <div>
          <dt>ท่าผู้ป่วย</dt>
          <dd>{scenario.position}</dd>
        </div>
      </dl>
      <p className="anat-info__note">
        <strong>ทำไมถึงได้ผล</strong>
        {scenario.why}
      </p>
      <MyNote value={note} onChange={onNote} placeholder="เช่น หมอ ก. ชอบให้กดเหนือหัวหน่าวก่อน แล้วค่อยพลิกนอนหงาย" />
    </>
  )
}

/** Pick a looping situation */
export function ScenarioPicker({ activeId, onPick }: { activeId: string | null; onPick: (s: LoopScenario | null) => void }) {
  return (
    <section className="colon-scenarios" aria-labelledby="colon-scenarios-title">
      <h3 id="colon-scenarios-title">
        <Icon name="lifebuoy" size={18} /> ช่วยหมอเมื่อกล้องขด
      </h3>
      <p>เลือกสถานการณ์ ภาพจะแสดงรูปกล้อง จุดที่ต้องกด และทิศที่ดัน</p>
      <div className="anat-list" role="list">
        {LOOP_SCENARIOS.map((s) => (
          <button
            key={s.id}
            type="button"
            role="listitem"
            className={s.id === activeId ? 'is-active' : ''}
            aria-pressed={s.id === activeId}
            onClick={() => onPick(s.id === activeId ? null : s)}
          >
            {s.short}
          </button>
        ))}
      </div>
    </section>
  )
}

/** Loop signs, turning the patient, and pressing safely */
export function ColonTips() {
  return (
    <section className="colon-tips">
      <details>
        <summary>สัญญาณว่ากล้องกำลังขด</summary>
        <ul>{LOOP_SIGNS.map((t) => <li key={t}>{t}</li>)}</ul>
      </details>
      <details>
        <summary>พลิกท่าให้ถูก: ลมลอยขึ้นไปส่วนที่อยู่ด้านบน</summary>
        <p>ส่วนที่อยู่ด้านบนจะมีลมโป่ง ลำไส้กางออกและมุมเปิด ส่วนที่อยู่ด้านล่างจะยุบลงในน้ำ</p>
        <table>
          <thead>
            <tr><th>อยากให้ส่วนไหนโป่ง</th><th>ท่า</th></tr>
          </thead>
          <tbody>
            {POSITION_RULES.map((r) => (
              <tr key={r.where}><td>{r.where}</td><td>{r.position}</td></tr>
            ))}
          </tbody>
        </table>
        <p>ทำไมกล้องขดที่ sigmoid กับส่วนขวาง: สองส่วนนี้มีมีเซนเทอรีห้อยจึงขยับได้ ส่วนขาขึ้นและขาลงยึดติดผนังท้องด้านหลัง</p>
      </details>
      <details>
        <summary>กดท้องอย่างไรให้ได้ผลและปลอดภัย</summary>
        <ul>{PRESS_TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
      </details>
      <p className="colon-tips__note">{COLON_DISCLAIMER}</p>
    </section>
  )
}
