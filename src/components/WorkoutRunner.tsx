import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Icon } from './Icon'
import { useWakeLock } from '../hooks/useWakeLock'
import { useSweet } from '../utils/sweetContext'
import {
  FEELS, ZONES, roundKm, segmentKcal, totalMinutes, zoneSpeed,
  type Feel, type Speeds, type Workout,
} from '../utils/workout'

/** Full-screen timer for one treadmill session: what to set the machine to, and when to change it */

export interface RunResult {
  minutes: number
  km: number
  kcal: number
  feel: Feel | 0
  note: string
}

const VOICE_KEY = 'nurse-bookshelf-run-voice'

const clock = (sec: number) => {
  const s = Math.max(0, Math.ceil(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const speedText = (n: number) => n.toFixed(1)

function speak(text: string) {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
  if (!synth) return
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'th-TH'
  const thai = synth.getVoices().find((v) => v.lang?.toLowerCase().startsWith('th'))
  if (thai) u.voice = thai
  synth.speak(u)
}

export function WorkoutRunner({ workout, speeds, weight, onSave, onClose }: {
  workout: Workout
  speeds: Speeds
  /** kg, 0 = unknown (no calorie estimate) */
  weight: number
  onSave: (r: RunResult) => void
  onClose: () => void
}) {
  const sweet = useSweet()
  const sweetName = sweet.on && sweet.name ? ` ${sweet.name}` : ''
  const wake = useWakeLock()
  const audio = useRef<AudioContext | null>(null)
  const [phase, setPhase] = useState<'ready' | 'running' | 'paused' | 'done'>('ready')
  const [voice, setVoice] = useState(() => localStorage.getItem(VOICE_KEY) !== '0')
  // Elapsed time is kept as "banked" seconds plus the time since the last resume, so a busy or
  // throttled tab never loses time
  const [banked, setBanked] = useState(0)
  const [since, setSince] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [feel, setFeel] = useState<Feel | 0>(0)
  const [note, setNote] = useState('')

  const total = totalMinutes(workout) * 60
  const ends = useMemo(() => {
    let t = 0
    return workout.segments.map((s) => (t += s.minutes * 60))
  }, [workout])

  const elapsed = Math.min(total, banked + (since === null ? 0 : (now - since) / 1000))
  const idx = Math.min(workout.segments.length - 1, ends.findIndex((e) => elapsed < e) === -1 ? workout.segments.length - 1 : ends.findIndex((e) => elapsed < e))
  const seg = workout.segments[idx]
  const segLeft = ends[idx] - elapsed
  const next = workout.segments[idx + 1]
  const kmh = zoneSpeed(seg.zone, speeds)

  // Distance and energy so far, segment by segment
  const sofar = useMemo(() => {
    let km = 0
    let kcal = 0
    let start = 0
    for (const s of workout.segments) {
      const end = start + s.minutes * 60
      const sec = Math.max(0, Math.min(elapsed, end) - start)
      const v = zoneSpeed(s.zone, speeds)
      km += (v * sec) / 3600
      if (weight) kcal += segmentKcal(s.zone, v, s.incline, sec / 60, weight)
      start = end
    }
    return { km: roundKm(km), kcal: Math.round(kcal) }
  }, [elapsed, workout, speeds, weight])

  useEffect(() => {
    if (phase !== 'running') return
    const t = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(t)
  }, [phase])

  const beep = (freq: number, ms: number) => {
    const ctx = audio.current
    if (!ctx) return
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.25, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + ms / 1000)
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + ms / 1000)
  }

  // Countdown pips in the last 3 seconds of a segment
  const lastPip = useRef<number | null>(null)
  const pip = phase === 'running' && segLeft <= 3.05 && segLeft > 0 && next ? Math.ceil(segLeft) : null
  useEffect(() => {
    if (pip !== null && pip !== lastPip.current) beep(660, 120)
    lastPip.current = pip
  }, [pip])

  // A new segment: long beep, buzz, and say what to set
  const lastIdx = useRef(-1)
  useEffect(() => {
    if (phase !== 'running' || idx === lastIdx.current) return
    const first = lastIdx.current === -1
    lastIdx.current = idx
    beep(first ? 880 : 990, 380)
    navigator.vibrate?.(first ? 150 : [200, 80, 200])
    if (voice) speak(`${ZONES[seg.zone].label} ${seg.minutes} นาที · ความเร็ว ${speedText(kmh)} · ความชัน ${seg.incline}`)
  }, [idx, phase, voice, seg, kmh])

  // Finished on time
  useEffect(() => {
    if (phase === 'running' && elapsed >= total) {
      setBanked(total)
      setSince(null)
      setPhase('done')
      beep(1180, 600)
      navigator.vibrate?.([300, 100, 300])
      if (voice) speak(sweet.on ? `ครบแล้ว เก่งที่สุดเลย${sweetName} ภูมิใจในตัวเธอนะ อย่าลืมยืดเหยียดกับดื่มน้ำด้วยนะ` : 'ครบแล้ว เก่งมาก อย่าลืมยืดเหยียดนะ')
    }
  }, [elapsed, total, phase, voice, sweet.on, sweetName])

  // Escape pauses instead of leaving the page mid-run
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      if (phase === 'running') pause()
      else if (phase === 'ready') onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  useEffect(() => () => window.speechSynthesis?.cancel(), [])

  const start = () => {
    if (!audio.current) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (Ctx) audio.current = new Ctx()
    }
    void audio.current?.resume()
    if (!wake.on) void wake.toggle()
    lastIdx.current = phase === 'ready' ? -1 : lastIdx.current
    setSince(Date.now())
    setNow(Date.now())
    setPhase('running')
  }

  function pause() {
    setBanked(elapsed)
    setSince(null)
    setPhase('paused')
    window.speechSynthesis?.cancel()
  }

  const skip = () => {
    const to = ends[idx]
    setBanked(to)
    if (since !== null) setSince(Date.now())
    setNow(Date.now())
  }

  const finishEarly = () => {
    setBanked(elapsed)
    setSince(null)
    setPhase('done')
    window.speechSynthesis?.cancel()
  }

  const toggleVoice = () => {
    setVoice((v) => {
      localStorage.setItem(VOICE_KEY, v ? '0' : '1')
      if (v) window.speechSynthesis?.cancel()
      return !v
    })
  }

  const minutesDone = Math.round(elapsed / 60)

  return (
    <div className="runner" role="dialog" aria-modal="true" aria-label={`จับเวลา ${workout.name}`}>
      <div className="runner__top">
        <button type="button" className="runner__icon" onClick={phase === 'done' || phase === 'ready' ? onClose : pause} aria-label={phase === 'running' ? 'หยุดพัก' : 'ปิด'}>
          <Icon name={phase === 'running' ? 'stop' : 'x'} size={20} />
        </button>
        <strong>{workout.name}</strong>
        <button
          type="button"
          className={`runner__icon${voice ? ' is-on' : ''}`}
          onClick={toggleVoice}
          aria-pressed={voice}
          aria-label={voice ? 'ปิดเสียงบอก' : 'เปิดเสียงบอก'}
          title={voice ? 'เสียงบอกความเร็ว: เปิด' : 'เสียงบอกความเร็ว: ปิด'}
        >
          <Icon name="volume" size={20} />
        </button>
      </div>

      {phase === 'done' ? (
        <div className="runner__done">
          <p className="runner__done-title">
            {elapsed >= total
              ? sweet.on ? `ครบแล้ว เก่งที่สุดเลย${sweetName} 🎉` : 'ครบแล้ว เก่งมาก 🎉'
              : sweet.on ? 'วันนี้แค่นี้ก็เก่งแล้วนะ 💕' : 'จบการซ้อม'}
          </p>
          <div className="runner__stats">
            <span><b>{minutesDone}</b> นาที</span>
            <span><b>{sofar.km}</b> กม.</span>
            {weight > 0 && <span><b>{sofar.kcal}</b> kcal</span>}
          </div>
          <p className="runner__label">รู้สึกยังไงบ้าง</p>
          <div className="runner__feels" role="radiogroup" aria-label="ความรู้สึกหลังซ้อม">
            {FEELS.map((f) => (
              <button key={f.id} type="button" role="radio" aria-checked={feel === f.id} className={feel === f.id ? 'is-on' : ''} onClick={() => setFeel(f.id)}>
                <span aria-hidden="true">{f.emoji}</span> {f.label}
              </button>
            ))}
          </div>
          <input className="runner__note" type="text" value={note} maxLength={300} placeholder="โน้ต (ไม่ใส่ก็ได้) เช่น เจ็บน่องซ้าย" onChange={(e) => setNote(e.target.value)} aria-label="โน้ต" />
          <p className="runner__hint">ยืดน่อง ต้นขาหลัง และสะโพก ท่าละ 20–30 วินาที</p>
          <div className="runner__actions">
            <button type="button" className="runner__ghost" onClick={onClose}>ไม่บันทึก</button>
            <button
              type="button"
              className="runner__go"
              disabled={minutesDone < 1}
              onClick={() => onSave({ minutes: minutesDone, km: sofar.km, kcal: sofar.kcal, feel, note: note.trim() })}
            >
              <Icon name="check" size={20} /> บันทึก
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="runner__now" style={{ '--zone': ZONES[seg.zone].color } as CSSProperties}>
            <span className="runner__zone">{ZONES[seg.zone].label}</span>
            <div className="runner__dials">
              <span className="runner__dial">
                <b>{speedText(kmh)}</b>
                <small>กม./ชม.</small>
              </span>
              <span className="runner__dial">
                <b>{seg.incline}</b>
                <small>% ชัน</small>
              </span>
            </div>
            <span className="runner__left" aria-live="off">{clock(phase === 'ready' ? seg.minutes * 60 : segLeft)}</span>
            <span className="runner__step">ช่วง {idx + 1} / {workout.segments.length}</span>
          </div>

          <p className="runner__next">
            {next
              ? <>ต่อไป: <b>{ZONES[next.zone].label}</b> {speedText(zoneSpeed(next.zone, speeds))} กม./ชม. · ชัน {next.incline}% · {next.minutes} นาที</>
              : 'ช่วงสุดท้ายแล้ว'}
          </p>

          <div className="runner__track" aria-hidden="true">
            {workout.segments.map((s, i) => {
              const start = i ? ends[i - 1] : 0
              const fill = Math.max(0, Math.min(1, (elapsed - start) / (s.minutes * 60)))
              return (
                <span key={i} style={{ flexGrow: s.minutes, '--zone': ZONES[s.zone].color } as CSSProperties}>
                  <i style={{ width: `${fill * 100}%` }} />
                </span>
              )
            })}
          </div>
          <div className="runner__totals">
            <span>{clock(elapsed)} / {clock(total)}</span>
            <span>{sofar.km} กม.{weight > 0 ? ` · ${sofar.kcal} kcal` : ''}</span>
          </div>

          <div className="runner__actions">
            {phase === 'running' ? (
              <>
                <button type="button" className="runner__ghost" onClick={skip} disabled={!next}>ข้ามช่วงนี้</button>
                <button type="button" className="runner__go is-pause" onClick={pause}>หยุดพัก</button>
              </>
            ) : phase === 'paused' ? (
              <>
                <button type="button" className="runner__ghost" onClick={finishEarly}>จบเลย</button>
                <button type="button" className="runner__go" onClick={start}>ซ้อมต่อ</button>
              </>
            ) : (
              <button type="button" className="runner__go is-wide" onClick={start}>เริ่ม · ตั้งลู่ตามนี้แล้วกด</button>
            )}
          </div>
          {phase === 'ready' && (
            <p className="runner__hint">
              จะมีเสียงบี๊บและสั่นเตือนก่อนเปลี่ยนช่วง {wake.supported ? '· หน้าจอจะไม่ดับระหว่างซ้อม' : ''}
            </p>
          )}
        </>
      )}
    </div>
  )
}
