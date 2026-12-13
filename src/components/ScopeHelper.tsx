import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Icon } from './Icon'
import { useWakeLock } from '../hooks/useWakeLock'
import { COLON_PARTS } from '../data/colon'
import {
  ALDRETE_ITEMS, ALDRETE_READY, BBPS_LEVELS, BBPS_NOTE, BBPS_SEGMENTS, GO_HOME_ADVICE, JAR_KINDS, NO_ALDRETE, NO_TIMES,
  POLYP_METHODS, SCOPE_SITES, SITE_BY_ID, WITHDRAWAL_GOAL_MS, aldreteResult, bbpsResult, clock, insertionMs, jarLine,
  pausedMsOf, phaseOf, summaryText, withdrawalMs,
  type Aldrete, type AldreteScore, type Bbps, type BbpsScore, type Jar, type JarKind, type PolypMethod, type ScopeTimes,
  type SiteId,
} from '../data/scope'
import {
  SCOPE_LOG_DOC_KEY, SCOPE_LOG_KEY, SCOPE_STORAGE_KEY, addEntry, entryFrom, mergeScopeLog, parseScopeLog, removeEntry,
  type ScopeLogEntry,
} from '../data/scopeLog'
import { useCloudDoc } from '../hooks/useCloudDoc'
import { ScopeStatsCard } from './ScopeStatsCard'
import { copyText } from '../utils/copyText'
import { samplePath, type Point } from '../utils/pathGeom'

/** Colonoscopy helper: withdrawal timer, Boston score and specimen jars. On this device only. */

const SOUND_KEY = 'nurse-bookshelf-scope-sound'

interface ScopeState {
  times: ScopeTimes
  bbps: Bbps
  jars: Jar[]
  /** New jars start as the kind used last */
  lastKind: JarKind
  /** Before sending the patient back */
  aldrete: Aldrete
}

const fresh = (): ScopeState => ({ times: NO_TIMES, bbps: [null, null, null], jars: [], lastKind: 'polyp', aldrete: NO_ALDRETE })
const uid = () => Math.random().toString(36).slice(2, 10)

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const score = (v: unknown): BbpsScore | null => (v === 0 || v === 1 || v === 2 || v === 3 ? v : null)
const aScore = (v: unknown): AldreteScore | null => (v === 0 || v === 1 || v === 2 ? v : null)
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

function loadState(): ScopeState {
  try {
    const r = JSON.parse(localStorage.getItem(SCOPE_STORAGE_KEY) ?? 'null') as Partial<ScopeState> | null
    if (!r) return fresh()
    const t = (r.times ?? {}) as Partial<ScopeTimes>
    const b = Array.isArray(r.bbps) ? r.bbps : []
    const a = Array.isArray(r.aldrete) ? r.aldrete : []
    return {
      times: { inAt: num(t.inAt), cecumAt: num(t.cecumAt), outAt: num(t.outAt), pausedMs: num(t.pausedMs) ?? 0, pauseAt: num(t.pauseAt) },
      bbps: [score(b[0]), score(b[1]), score(b[2])],
      jars: (Array.isArray(r.jars) ? r.jars : [])
        .filter((j): j is Jar => Boolean(j) && SITE_BY_ID.has(j.site))
        .map((j) => ({
          id: typeof j.id === 'string' ? j.id : uid(),
          site: j.site,
          kind: j.kind === 'biopsy' ? 'biopsy' : 'polyp',
          pieces: Math.min(99, Math.max(1, Math.floor(num(j.pieces) ?? 1))),
          size: text(j.size, 6),
          method: (POLYP_METHODS as readonly string[]).includes(j.method) ? j.method : '',
          cm: text(j.cm, 4),
        })),
      lastKind: r.lastKind === 'biopsy' ? 'biopsy' : 'polyp',
      aldrete: [aScore(a[0]), aScore(a[1]), aScore(a[2]), aScore(a[3]), aScore(a[4])],
    }
  } catch {
    return fresh()
  }
}

/* ── The colon, small: specimen pins and Boston colours ── */


const PART = new Map(COLON_PARTS.map((p) => [p.id, p]))
const MAP_SITES = SCOPE_SITES.map((s) => {
  const part = PART.get(s.id)!
  return { id: s.id as SiteId, shape: part.front![0], points: samplePath(part.scopePath!) }
})
const ANAL = PART.get('anal-canal')!.front![0]
/** Where the k-th pin of one site goes along it */
const PIN_SPOTS = [0.5, 0.2, 0.8, 0.35, 0.65, 0.05, 0.95]

function pinPoint(points: Point[], k: number): Point {
  const f = PIN_SPOTS[k % PIN_SPOTS.length]
  return points[Math.round(f * (points.length - 1))]
}

const SCORE_COLOR = ['#d64545', '#ec8a2c', '#c9b026', '#2f9e6e']
const SEG_OF_SITE = new Map<SiteId, number>(BBPS_SEGMENTS.flatMap((s, i) => s.sites.map((id) => [id as SiteId, i] as const)))

function ColonMap({ jars = [], bbps, only, onSite, className = '' }: {
  jars?: Jar[]
  /** Colour each scored part by its score */
  bbps?: Bbps
  /** Show just this scored part in colour (the rest faint) */
  only?: number
  onSite?: (id: SiteId) => void
  className?: string
}) {
  const colorOf = (id: SiteId): string | undefined => {
    const seg = SEG_OF_SITE.get(id)
    if (only != null) return seg === only ? (bbps?.[only] != null ? SCORE_COLOR[bbps[only]!] : 'var(--scope-bowel)') : undefined
    if (bbps && seg != null && bbps[seg] != null) return SCORE_COLOR[bbps[seg]!]
    return 'var(--scope-bowel)'
  }
  const counts = new Map<SiteId, number>()
  return (
    <svg className={`scope-map ${className}`} viewBox="54 151 86 124" aria-hidden="true" focusable="false">
      <path d={ANAL.d} className="scope-map__edge" style={{ strokeWidth: (ANAL.tube ?? 6) + 1.4 }} />
      <path d={ANAL.d} className="scope-map__core" style={{ strokeWidth: ANAL.tube ?? 6, stroke: 'var(--scope-bowel)' } as CSSProperties} />
      {MAP_SITES.map(({ id, shape }) => {
        const color = colorOf(id)
        const style = { '--seg': color ?? 'var(--scope-faint)' } as CSSProperties
        const w = shape.tube
        return (
          <g key={id} className={`scope-map__seg${color ? '' : ' is-faint'}${onSite ? ' is-tappable' : ''}`} style={style} onClick={onSite ? () => onSite(id) : undefined}>
            {w ? (
              <>
                {onSite && <path d={shape.d} className="scope-map__hit" />}
                <path d={shape.d} className="scope-map__edge" style={{ strokeWidth: w + 1.4 }} />
                <path d={shape.d} className="scope-map__core" style={{ strokeWidth: w }} />
                <path d={shape.d} className="scope-map__shine" style={{ strokeWidth: w * 0.22 }} />
              </>
            ) : (
              <path d={shape.d} className="scope-map__blob" />
            )}
          </g>
        )
      })}
      {jars.map((j, i) => {
        const site = MAP_SITES.find((s) => s.id === j.site)!
        const k = counts.get(j.site) ?? 0
        counts.set(j.site, k + 1)
        const [x, y] = pinPoint(site.points, k)
        return (
          <g key={j.id} className={`scope-pin is-${j.kind}`}>
            <circle cx={x} cy={y} r="5.4" />
            <text x={x} y={y} dy="0.36em" textAnchor="middle">{i + 1}</text>
          </g>
        )
      })}
    </svg>
  )
}

/* ── The page ── */

export function ScopeHelper({ onOpenGuide }: { onOpenGuide: () => void }) {
  const [state, setState] = useState<ScopeState>(loadState)
  const [now, setNow] = useState(() => Date.now())
  const [sound, setSound] = useState(() => localStorage.getItem(SOUND_KEY) === '1')
  const [copied, setCopied] = useState<'jars' | 'all' | 'fail' | null>(null)
  const [confirm, setConfirm] = useState<'timer' | 'all' | null>(null)
  // Finished cases: her own cloud document (merged, so two devices can both add)
  const { value: logDoc, update: updateLog, status: logStatus } =
    useCloudDoc(SCOPE_LOG_DOC_KEY, SCOPE_LOG_KEY, parseScopeLog, true, mergeScopeLog)
  const log = logDoc.entries
  /** The case just saved, to take back if that was a mistake */
  const [saved, setSaved] = useState<{ entry: ScopeLogEntry; prev: ScopeState; nth: number } | null>(null)
  const audio = useRef<AudioContext | null>(null)
  const wake = useWakeLock()

  const { times, bbps, jars, aldrete } = state
  const phase = phaseOf(times)
  const running = phase === 'in' || phase === 'out'

  useEffect(() => {
    try { localStorage.setItem(SCOPE_STORAGE_KEY, JSON.stringify(state)) } catch { /* ignore */ }
  }, [state])

  useEffect(() => {
    if (!running) return
    setNow(Date.now())
    const t = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(t)
  }, [running])

  // Keep the screen on while the clock runs (asked once per run; the hook retakes it on return)
  const wakeAsked = useRef(false)
  const { supported: wakeSupported, on: wakeOn, toggle: wakeToggle } = wake
  useEffect(() => {
    if (!wakeSupported) return
    if (running && !wakeAsked.current) {
      wakeAsked.current = true
      if (!wakeOn) void wakeToggle()
    } else if (!running) {
      wakeAsked.current = false
      if (wakeOn) void wakeToggle()
    }
  }, [running, wakeSupported, wakeOn, wakeToggle])

  const ensureAudio = () => {
    if (audio.current) return
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (Ctx) audio.current = new Ctx()
  }
  const chime = () => {
    const ctx = audio.current
    if (!ctx) return
    ;[784, 1047].forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      const at = ctx.currentTime + i * 0.22
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(0.18, at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5)
      osc.connect(gain).connect(ctx.destination)
      osc.start(at)
      osc.stop(at + 0.55)
    })
  }

  const ins = insertionMs(times, now)
  const wd = withdrawalMs(times, now)
  const paused = pausedMsOf(times, now)
  const reached = wd != null && wd >= WITHDRAWAL_GOAL_MS

  // Buzz (and chime, if wanted) the moment the withdrawal reaches 6 minutes
  const wasReached = useRef(reached)
  useEffect(() => {
    if (reached && !wasReached.current && phase === 'out') {
      navigator.vibrate?.([220, 120, 220])
      if (sound) chime()
    }
    wasReached.current = reached
  }, [reached, phase, sound])

  const setTimes = (f: (t: ScopeTimes, at: number) => ScopeTimes) => {
    const at = Date.now()
    setNow(at)
    setState((s) => ({ ...s, times: f(s.times, at) }))
  }
  const foldPause = (t: ScopeTimes, at: number): ScopeTimes =>
    t.pauseAt == null ? t : { ...t, pausedMs: t.pausedMs + (at - t.pauseAt), pauseAt: null }

  const start = () => setTimes((_, at) => ({ ...NO_TIMES, inAt: at }))
  const atCecum = () => {
    if (sound) ensureAudio()
    setTimes((t, at) => ({ ...t, cecumAt: at }))
  }
  const togglePause = () => setTimes((t, at) => (t.pauseAt == null ? { ...t, pauseAt: at } : foldPause(t, at)))
  const scopeOut = () => setTimes((t, at) => ({ ...foldPause(t, at), outAt: at }))
  const undoOut = () => setTimes((t) => ({ ...t, outAt: null }))

  const setScore = (i: number, v: BbpsScore) =>
    setState((s) => {
      const b = [...s.bbps] as Bbps
      b[i] = b[i] === v ? null : v
      return { ...s, bbps: b }
    })

  const addJar = (site: SiteId) =>
    setState((s) => ({
      ...s,
      jars: [...s.jars, { id: uid(), site, kind: s.lastKind, pieces: 1, size: '', method: '', cm: '' }],
    }))
  const setJar = (id: string, p: Partial<Jar>) =>
    setState((s) => ({
      ...s,
      jars: s.jars.map((j) => (j.id === id ? { ...j, ...p } : j)),
      lastKind: p.kind ?? s.lastKind,
    }))
  /** From the latest count, so two quick taps add two */
  const bumpPieces = (id: string, d: number) =>
    setState((s) => ({
      ...s,
      jars: s.jars.map((j) => (j.id === id ? { ...j, pieces: Math.min(99, Math.max(1, j.pieces + d)) } : j)),
    }))
  const removeJar = (id: string) => setState((s) => ({ ...s, jars: s.jars.filter((j) => j.id !== id) }))

  const setAldrete = (i: number, v: AldreteScore) =>
    setState((s) => {
      const a = [...s.aldrete] as Aldrete
      a[i] = a[i] === v ? null : v
      return { ...s, aldrete: a }
    })

  // Save this case to the statistics and start the next one
  const saveCase = () => {
    const entry = entryFrom(uid(), times, bbps, jars, Date.now())
    const month = new Date(entry.at)
    const nth = [...log, entry].filter((e) => {
      const d = new Date(e.at)
      return d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth()
    }).length
    updateLog((doc) => addEntry(doc, entry))
    setSaved({ entry, prev: state, nth })
    setState(fresh())
    setConfirm(null)
  }
  const undoSave = () => {
    if (!saved) return
    updateLog((doc) => removeEntry(doc, saved.entry.id))
    setState(saved.prev)
    setSaved(null)
  }
  // The "saved" note goes away after a while (and as soon as a new case starts)
  useEffect(() => {
    if (!saved) return
    const t = window.setTimeout(() => setSaved(null), 12_000)
    return () => window.clearTimeout(t)
  }, [saved])

  const copy = async (what: 'jars' | 'all') => {
    const body = what === 'jars' ? jars.map((j, i) => jarLine(j, i + 1)).join('\n') : summaryText(times, bbps, jars, Date.now(), aldrete)
    setCopied((await copyText(body)) ? what : 'fail')
    window.setTimeout(() => setCopied(null), 2200)
  }

  const twoTap = (which: 'timer' | 'all', act: () => void) => {
    if (confirm !== which) {
      setConfirm(which)
      return
    }
    act()
    setConfirm(null)
  }

  const b = bbpsResult(bbps)
  const ring = wd == null ? 0 : Math.min(1, wd / WITHDRAWAL_GOAL_MS)
  const big = phase === 'in' ? ins : wd
  const al = aldreteResult(aldrete)
  const hasAnything = phase !== 'idle' || jars.length > 0 || b != null || al != null
  // Something worth counting: the scope went in, or a score or jar was recorded
  const canSave = times.inAt != null || jars.length > 0 || b != null

  return (
    <main className="app-main shifts scope" id="main">
      {/* ── Timer ── */}
      <section className={`shifts__card scope-timer is-${phase}${times.pauseAt != null ? ' is-paused' : ''}${reached ? ' is-reached' : ''}`} aria-labelledby="scope-timer-title">
        <div className="scope-card__head">
          <h2 id="scope-timer-title">จับเวลาถอนกล้อง</h2>
          <span className="scope-pill">
            {phase === 'idle' ? 'ยังไม่เริ่ม' : phase === 'in' ? 'กำลังสอดกล้อง' : phase === 'out' ? (times.pauseAt != null ? 'พักนับอยู่' : 'กำลังถอนกล้อง') : 'กล้องออกแล้ว'}
          </span>
        </div>

        <div className="scope-timer__body">
          <div className="scope-ring" role="timer" aria-label={phase === 'in' ? 'เวลาสอดกล้อง' : 'เวลาถอนกล้อง'}>
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="52" className="scope-ring__track" />
              {phase !== 'in' && ring > 0 && (
                <circle cx="60" cy="60" r="52" className="scope-ring__bar" pathLength={1} strokeDasharray={`${ring} 1`} />
              )}
              {phase === 'in' && <circle cx="60" cy="60" r="52" className="scope-ring__spin" pathLength={1} strokeDasharray="0.12 0.88" />}
            </svg>
            <div className="scope-ring__text">
              <strong>{big == null ? '0:00' : clock(big)}</strong>
              <span>
                {phase === 'in' ? 'สอดกล้อง' : reached ? 'ครบ 6 นาทีแล้ว' : `เป้า ${clock(WITHDRAWAL_GOAL_MS)}`}
              </span>
            </div>
          </div>

          <dl className="scope-times">
            <div>
              <dt>ถึง cecum ใช้เวลา</dt>
              <dd>{ins != null && times.cecumAt != null ? clock(ins) : '–'}</dd>
            </div>
            <div>
              <dt>ถอนกล้อง</dt>
              <dd>{wd != null ? clock(wd) : '–'}</dd>
            </div>
            {paused >= 1000 && (
              <div>
                <dt>พักนับ (ไม่รวมในเวลาถอน)</dt>
                <dd>{clock(paused)}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="scope-timer__actions">
          {phase === 'idle' && (
            <>
              <button type="button" className="shifts__action scope-go" onClick={start}>
                <Icon name="play" size={18} /> เริ่ม · สอดกล้อง
              </button>
              <button type="button" className="shifts__action shifts__action--ghost" onClick={atCecum}>
                ถึง cecum แล้ว
              </button>
            </>
          )}
          {phase === 'in' && (
            <button type="button" className="shifts__action scope-go" onClick={atCecum}>
              <Icon name="mapPin" size={18} /> ถึง cecum แล้ว · เริ่มนับถอน
            </button>
          )}
          {phase === 'out' && (
            <>
              <button type="button" className="shifts__action scope-go" onClick={scopeOut}>
                <Icon name="check" size={18} /> กล้องออกแล้ว
              </button>
              <button type="button" className={`shifts__action shifts__action--ghost${times.pauseAt != null ? ' is-on' : ''}`} onClick={togglePause} aria-pressed={times.pauseAt != null}>
                <Icon name={times.pauseAt != null ? 'play' : 'pause'} size={18} /> {times.pauseAt != null ? 'นับต่อ' : 'พักนับ (ตัดติ่ง)'}
              </button>
            </>
          )}
          {phase === 'done' && (
            <button type="button" className="shifts__action shifts__action--ghost" onClick={undoOut}>
              <Icon name="rotate" size={18} /> กดผิด · นับต่อ
            </button>
          )}
          {phase !== 'idle' && (
            <button
              type="button"
              className={`scope-link${confirm === 'timer' ? ' is-confirm' : ''}`}
              onClick={() => twoTap('timer', () => setState((s) => ({ ...s, times: NO_TIMES })))}
              onBlur={() => setConfirm(null)}
            >
              {confirm === 'timer' ? 'แตะอีกครั้งเพื่อล้างเวลา' : 'จับเวลาใหม่'}
            </button>
          )}
        </div>

        <p className="shifts__section-hint">
          เกณฑ์ทั่วไปของการส่องคัดกรอง: ถอนกล้องอย่างน้อย 6 นาทีหลังถึง cecum · กดพักตอนตัดติ่งหรือล้างนาน ๆ ถ้าที่ทำงานไม่นับช่วงนั้น
          {wakeSupported ? ' · หน้าจอไม่ดับระหว่างจับเวลา' : ''} · ปิดแอปแล้วเวลายังเดินต่อ
        </p>
        <label className="scope-sound">
          <input
            type="checkbox"
            checked={sound}
            onChange={(e) => {
              const on = e.target.checked
              setSound(on)
              try { localStorage.setItem(SOUND_KEY, on ? '1' : '0') } catch { /* ignore */ }
              if (on) {
                ensureAudio()
                chime()
              }
            }}
          />
          <Icon name="volume" size={16} /> เสียงเตือนเบา ๆ เมื่อครบ 6 นาที (สั่นเตือนเสมอถ้าเครื่องรองรับ)
        </label>
      </section>

      {/* ── Boston Bowel Preparation Scale ── */}
      <section className="shifts__card scope-bbps" aria-labelledby="scope-bbps-title">
        <div className="scope-card__head">
          <h2 id="scope-bbps-title">ความสะอาดลำไส้ (Boston)</h2>
          {b && <span className={`scope-pill${b.done ? (b.adequate ? ' is-good' : ' is-bad') : ''}`}>{b.total} / 9</span>}
        </div>
        <ul className="scope-bbps__rows">
          {BBPS_SEGMENTS.map((seg, i) => {
            const v = bbps[i]
            return (
              <li key={seg.id}>
                <ColonMap bbps={bbps} only={i} className="scope-map--tiny" />
                <div className="scope-bbps__main">
                  <div className="scope-bbps__label">
                    <strong>{seg.th}</strong> <span>{seg.covers}</span>
                  </div>
                  <div className="scope-scores" role="group" aria-label={`คะแนน${seg.th}`}>
                    {BBPS_LEVELS.map((l) => (
                      <button
                        key={l.score}
                        type="button"
                        className={v === l.score ? 'is-on' : ''}
                        style={{ '--score': SCORE_COLOR[l.score] } as CSSProperties}
                        aria-pressed={v === l.score}
                        title={l.text}
                        onClick={() => setScore(i, l.score)}
                      >
                        {l.score}
                      </button>
                    ))}
                  </div>
                  {v != null && <p className="scope-bbps__desc">{BBPS_LEVELS[v].text}</p>}
                </div>
              </li>
            )
          })}
        </ul>
        {b && (
          <p className={`scope-verdict${b.done ? (b.adequate ? ' is-good' : ' is-bad') : ''}`} role="status">
            {!b.done
              ? `ให้คะแนนอีก ${bbps.filter((s) => s === null).length} ส่วน`
              : b.adequate
                ? `รวม ${b.total} · สะอาดพอ (adequate)`
                : `รวม ${b.total} · ยังไม่พอ (inadequate) — ${b.total < 6 ? 'รวมต่ำกว่า 6' : 'มีส่วนที่ได้ต่ำกว่า 2'} แจ้งหมอ`}
          </p>
        )}
        <details className="scope-legend">
          <summary>คะแนน 0–3 หมายถึงอะไร</summary>
          <ul>
            {BBPS_LEVELS.map((l) => (
              <li key={l.score}><b style={{ background: SCORE_COLOR[l.score] }}>{l.score}</b> {l.text}</li>
            ))}
          </ul>
          <p>{BBPS_NOTE} · สะอาดพอเมื่อรวมได้ 6 ขึ้นไปและทุกส่วนได้อย่างน้อย 2</p>
        </details>
      </section>

      {/* ── Specimen jars ── */}
      <section className="shifts__card scope-jars" aria-labelledby="scope-jars-title">
        <div className="scope-card__head">
          <h2 id="scope-jars-title">ขวดชิ้นเนื้อ</h2>
          {jars.length > 0 && <span className="scope-pill">{jars.length} ขวด</span>}
        </div>
        <p className="shifts__section-hint">แตะตำแหน่งที่ตัด เพิ่มเป็นขวดใหม่ เรียงเลขให้เอง · ไม่ต้องใส่ชื่อหรือ HN ผู้ป่วย</p>

        <div className="scope-jars__pick">
          <ColonMap jars={jars} onSite={addJar} className="scope-map--big" />
          <div className="scope-sites" role="group" aria-label="เพิ่มขวดจากตำแหน่ง">
            {SCOPE_SITES.map((s) => (
              <button key={s.id} type="button" onClick={() => addJar(s.id)} aria-label={`เพิ่มขวด ${s.en}`}>
                <span>{s.short}</span>
                <small>{s.abbr}</small>
              </button>
            ))}
          </div>
        </div>

        {jars.length > 0 && (
          <ol className="scope-jar-list">
            {jars.map((j, i) => {
              const site = SITE_BY_ID.get(j.site)!
              return (
                <li key={j.id} className={`scope-jar is-${j.kind}`}>
                  <div className="scope-jar__head">
                    <span className="scope-jar__num" aria-label={`ขวดที่ ${i + 1}`}>{i + 1}</span>
                    <div className="scope-jar__site">
                      <strong>{site.en}</strong>
                      <span>{site.th}</span>
                    </div>
                    <button type="button" className="count__remove" onClick={() => removeJar(j.id)} aria-label={`ลบขวดที่ ${i + 1}`}>
                      <Icon name="x" size={14} />
                    </button>
                  </div>
                  <div className="scope-jar__fields">
                    <div className="scope-seg" role="group" aria-label="ชนิดชิ้นเนื้อ">
                      {JAR_KINDS.map((k) => (
                        <button key={k.id} type="button" className={j.kind === k.id ? 'is-on' : ''} aria-pressed={j.kind === k.id} onClick={() => setJar(j.id, { kind: k.id })}>
                          {k.th}
                        </button>
                      ))}
                    </div>
                    <span className="scope-pieces" role="group" aria-label="จำนวนชิ้น">
                      <button type="button" onClick={() => bumpPieces(j.id, -1)} disabled={j.pieces <= 1} aria-label="ลดจำนวนชิ้น">−</button>
                      <b>{j.pieces}</b> ชิ้น
                      <button type="button" onClick={() => bumpPieces(j.id, 1)} aria-label="เพิ่มจำนวนชิ้น">+</button>
                    </span>
                  </div>
                  {j.kind === 'polyp' && (
                    <div className="scope-jar__fields">
                      <div className="scope-chips" role="group" aria-label="วิธีตัด">
                        {POLYP_METHODS.map((m) => (
                          <button key={m} type="button" className={j.method === m ? 'is-on' : ''} aria-pressed={j.method === m} onClick={() => setJar(j.id, { method: j.method === m ? '' : (m as PolypMethod) })}>
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="scope-jar__fields scope-jar__nums">
                    {j.kind === 'polyp' && (
                      <label>
                        <span>ขนาด</span>
                        <input type="text" inputMode="decimal" value={j.size} maxLength={6} placeholder="–" onChange={(e) => setJar(j.id, { size: e.target.value.replace(/[^\d.]/g, '') })} />
                        <span>มม.</span>
                      </label>
                    )}
                    <label>
                      <span>ห่างปากทวาร</span>
                      <input type="text" inputMode="numeric" value={j.cm} maxLength={4} placeholder="–" onChange={(e) => setJar(j.id, { cm: e.target.value.replace(/\D/g, '') })} />
                      <span>ซม.</span>
                    </label>
                  </div>
                  <p className="scope-jar__line">{jarLine(j, i + 1).replace(/^\d+\. /, '')}</p>
                </li>
              )
            })}
          </ol>
        )}

        {jars.length > 0 && (
          <button type="button" className="shifts__action shifts__action--ghost scope-copy" onClick={() => void copy('jars')}>
            <Icon name={copied === 'jars' ? 'check' : 'copy'} size={18} /> {copied === 'jars' ? 'คัดลอกแล้ว' : 'คัดลอกรายการขวด'}
          </button>
        )}
      </section>

      {/* ── Before sending the patient back ── */}
      <section className="shifts__card scope-aldrete" aria-labelledby="scope-aldrete-title">
        <div className="scope-card__head">
          <h2 id="scope-aldrete-title">ก่อนส่งกลับ</h2>
          {al && <span className={`scope-pill${al.done ? (al.ready ? ' is-good' : ' is-bad') : ''}`}>Aldrete {al.total} / 10</span>}
        </div>
        <p className="shifts__section-hint">Modified Aldrete · ข้อละ 0–2 · ส่วนใหญ่ใช้ {ALDRETE_READY} ขึ้นไปเป็นเกณฑ์ออกจากห้องพักฟื้น</p>
        <div className="scope-aldrete__rows">
          {ALDRETE_ITEMS.map((item, i) => (
            <fieldset key={item.id} className="scope-aldrete__row">
              <legend>
                <strong>{item.th}</strong> <span lang="en">{item.en}</span>
              </legend>
              <div className="scope-aldrete__choices">
                {item.levels.map((label, k) => {
                  const v = (2 - k) as AldreteScore
                  const on = aldrete[i] === v
                  return (
                    <button
                      key={v}
                      type="button"
                      className={`scope-aldrete__choice is-${v}${on ? ' is-on' : ''}`}
                      aria-pressed={on}
                      onClick={() => setAldrete(i, v)}
                    >
                      <b>{v}</b>
                      <span>{label}</span>
                    </button>
                  )
                })}
              </div>
            </fieldset>
          ))}
        </div>
        {al && (
          <p className={`scope-verdict${al.done ? (al.ready ? ' is-good' : ' is-bad') : ''}`} role="status">
            {!al.done
              ? `ให้คะแนนอีก ${aldrete.filter((x) => x === null).length} ข้อ`
              : al.ready
                ? `รวม ${al.total} · ถึงเกณฑ์ส่งกลับ`
                : `รวม ${al.total} · ยังไม่ถึง ${ALDRETE_READY} สังเกตอาการต่อ`}
          </p>
        )}
        <details className="scope-legend scope-advice">
          <summary>คำแนะนำก่อนกลับบ้าน · เปิดให้ผู้ป่วยอ่าน</summary>
          <div className="scope-advice__body">
            <h3>หลังได้ยานอนหลับ</h3>
            <ul>
              {GO_HOME_ADVICE.sedation.map((t) => <li key={t}>{t}</li>)}
            </ul>
            <h3>รีบมาโรงพยาบาลถ้ามีอาการเหล่านี้</h3>
            <ul className="is-urgent">
              {GO_HOME_ADVICE.urgent.map((t) => <li key={t}>{t}</li>)}
            </ul>
            <p>{GO_HOME_ADVICE.polyp}</p>
            <p className="scope-advice__call">{GO_HOME_ADVICE.call}</p>
          </div>
        </details>
      </section>

      {/* ── Summary ── */}
      <section className="shifts__card scope-summary" aria-labelledby="scope-summary-title">
        <div className="scope-card__head">
          <h2 id="scope-summary-title">สรุปเคสนี้</h2>
        </div>
        {hasAnything ? (
          <pre className="scope-summary__text">{summaryText(times, bbps, jars, now, aldrete)}</pre>
        ) : saved ? (
          <div className="scope-saved" role="status">
            <Icon name="check" size={18} />
            <span>บันทึกลงสถิติแล้ว · เคสที่ {saved.nth} ของเดือนนี้</span>
            <button type="button" className="scope-link" onClick={undoSave}>ยกเลิก</button>
          </div>
        ) : (
          <p className="shifts__section-hint">เริ่มจับเวลา ให้คะแนน หรือเพิ่มขวด แล้วสรุปจะขึ้นที่นี่ไว้คัดลอกไปจด</p>
        )}
        <div className="scope-summary__actions">
          {canSave && (
            <button type="button" className="shifts__action scope-save" onClick={saveCase}>
              <Icon name="chart" size={18} /> บันทึกลงสถิติ · เริ่มเคสใหม่
            </button>
          )}
          {hasAnything && (
            <button type="button" className="shifts__action shifts__action--ghost" onClick={() => void copy('all')}>
              <Icon name={copied === 'all' ? 'check' : 'copy'} size={18} /> {copied === 'all' ? 'คัดลอกแล้ว' : 'คัดลอกสรุป'}
            </button>
          )}
          <button type="button" className="shifts__action shifts__action--ghost" onClick={onOpenGuide}>
            <Icon name="body" size={18} /> จุดกดท้องเมื่อกล้องขด
          </button>
        </div>
        {copied === 'fail' && <p className="scope-verdict is-bad" role="status">คัดลอกไม่ได้ในเบราว์เซอร์นี้ — กดค้างที่ข้อความเพื่อเลือกแทน</p>}
        <p className="shifts__section-hint">เคสที่กำลังทำอยู่เก็บในเครื่องนี้เท่านั้น · เป็นตัวช่วยจด ไม่แทนบันทึกของหน่วยงาน</p>
        {hasAnything && (
          <button
            type="button"
            className={`count__reset${confirm === 'all' ? ' is-confirm' : ''}`}
            onClick={() => twoTap('all', () => setState(fresh()))}
            onBlur={() => setConfirm(null)}
          >
            <Icon name="rotate" size={16} />{' '}
            {confirm === 'all' ? 'แตะอีกครั้งเพื่อล้างทั้งหมด แล้วเริ่มเคสใหม่' : canSave ? 'ล้างเคสนี้โดยไม่บันทึก' : 'เริ่มเคสใหม่'}
          </button>
        )}
      </section>

      {/* ── Her own numbers ── */}
      <ScopeStatsCard log={log} status={logStatus} onDelete={(id) => updateLog((doc) => removeEntry(doc, id))} />
    </main>
  )
}
