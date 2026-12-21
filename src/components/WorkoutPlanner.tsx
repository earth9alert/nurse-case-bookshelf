import { Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Icon } from './Icon'
import { DocSyncStatus } from './DocSyncStatus'
import { NumberInput } from './NumberInput'
import type { CloudDocStatus } from '../hooks/useCloudDoc'
import { addDays, dayKey, SHIFT_BY_CODE, type ExtrasMap, type ShiftMap } from '../utils/shifts'
import {
  EASY, FEELS, LEVELS, TIPS, WORKOUTS, ZONES,
  loadWeight, newLog, pruneOverrides, roundKm, saveWeight, totalMinutes, totalsFor, weekPlan, weekStart, weekStreak,
  workoutKcal, workoutKm, zoneSpeed,
  type Speeds, type Workout, type WorkoutDoc, type WorkoutLog,
} from '../utils/workout'
import type { RunResult } from './WorkoutRunner'
import { lazyPage } from '../utils/lazyPage'

const WorkoutRunner = lazyPage(() => import('./WorkoutRunner').then((m) => m.WorkoutRunner))

/** Treadmill plan that follows the shift roster, a session timer, and a log */

const SPEED_FIELDS: { key: keyof Speeds; label: string }[] = [
  { key: 'walk', label: 'เดิน' },
  { key: 'brisk', label: 'เดินเร็ว' },
  { key: 'jog', label: 'วิ่งเหยาะ' },
  { key: 'run', label: 'วิ่ง' },
  { key: 'fast', label: 'วิ่งเร็ว' },
]

const keyDate = (key: string) => new Date(`${key}T00:00:00`)
const WEEKDAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.']
const shortDay = (key: string) => `${WEEKDAYS[keyDate(key).getDay()]} ${keyDate(key).getDate()}`
const shortDate = (key: string) => keyDate(key).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })

function parseNum(text: string, max: number): number | null {
  const t = text.trim().replace(',', '.')
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null
  const n = Number(t)
  return n > 0 && n <= max ? n : null
}

/** Bars of a workout: width = time, height = speed, stripes = incline */
export function WorkoutGraph({ workout, speeds }: { workout: Workout; speeds: Speeds }) {
  const top = Math.max(speeds.fast, ...workout.segments.map((s) => zoneSpeed(s.zone, speeds)))
  return (
    <span className="wgraph" aria-hidden="true">
      {workout.segments.map((s, i) => (
        <span
          key={i}
          className={s.incline >= 4 ? 'is-hill' : ''}
          style={{ flexGrow: s.minutes, height: `${Math.max(18, (zoneSpeed(s.zone, speeds) / top) * 100)}%`, '--zone': ZONES[s.zone].color } as CSSProperties}
        />
      ))}
    </span>
  )
}

function WorkoutFacts({ workout, speeds, weight }: { workout: Workout; speeds: Speeds; weight: number }) {
  const kcal = workoutKcal(workout, speeds, weight)
  return (
    <span className="workout__facts">
      {totalMinutes(workout)} นาที · ราว {workoutKm(workout, speeds)} กม.{kcal ? ` · ราว ${kcal} kcal` : ''}
    </span>
  )
}

export function WorkoutPlanner({ doc, status, onChange, shifts, extras, onOpenSchedule }: {
  doc: WorkoutDoc
  status: CloudDocStatus
  onChange: (fn: (prev: WorkoutDoc) => WorkoutDoc) => void
  shifts: ShiftMap
  extras: ExtrasMap
  onOpenSchedule: () => void
}) {
  const today = new Date()
  const todayKey = dayKey(today)
  const [weekOffset, setWeekOffset] = useState(0)
  const [openDay, setOpenDay] = useState<string | null>(null)
  const [running, setRunning] = useState<Workout | null>(null)
  // The runner's code is fetched while the plan is read, so "start" opens it at once
  useEffect(() => { WorkoutRunner.preload().catch(() => {}) }, [])
  const [weight, setWeightState] = useState(loadWeight)
  const [editSettings, setEditSettings] = useState(false)
  const [showLibrary, setShowLibrary] = useState(false)
  const [draft, setDraft] = useState(() => ({ date: todayKey, minutes: '', km: '', note: '' }))
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  const start = addDays(weekStart(today), weekOffset * 7)
  const from = dayKey(start)
  const to = dayKey(addDays(start, 6))
  const plan = useMemo(() => weekPlan(start, doc, shifts, extras), [from, doc, shifts, extras]) // eslint-disable-line react-hooks/exhaustive-deps
  const week = totalsFor(doc.log, from, to)
  const streak = weekStreak(doc, today)
  const todayPlan = plan.find((d) => d.key === todayKey)
  const todayLogs = doc.log.filter((e) => e.date === todayKey)
  const tip = TIPS[Math.floor(today.getTime() / 86_400_000) % TIPS.length]

  // Minutes per week, last 8 weeks, for the bars
  const history = Array.from({ length: 8 }, (_, i) => {
    const s = addDays(weekStart(today), (i - 7) * 7)
    const t = totalsFor(doc.log, dayKey(s), dayKey(addDays(s, 6)))
    return { key: dayKey(s), label: shortDate(dayKey(s)), ...t }
  })
  const maxMinutes = Math.max(60, ...history.map((h) => h.minutes))

  const setOverride = (key: string, value: string) =>
    onChange((prev) => {
      const overrides = { ...prev.overrides }
      if (value === 'auto') delete overrides[key]
      else overrides[key] = value
      return { ...prev, overrides: pruneOverrides(overrides) }
    })

  const addLog = (entry: WorkoutLog) => {
    onChange((prev) => ({ ...prev, log: [...prev.log, entry] }))
    setSaved(entry.id)
  }

  const saveRun = (w: Workout, r: RunResult) => {
    addLog(newLog({ date: todayKey, workoutId: w.id, name: w.name, minutes: r.minutes, km: r.km, feel: r.feel, note: r.note }))
    setRunning(null)
  }

  const draftMinutes = parseNum(draft.minutes, 600)
  const draftKm = draft.km.trim() ? parseNum(draft.km, 100) : 0
  const canAdd = /^\d{4}-\d{2}-\d{2}$/.test(draft.date) && draft.date <= todayKey && draftMinutes !== null && draftKm !== null

  const weekLabel =
    weekOffset === 0 ? 'สัปดาห์นี้' : weekOffset === 1 ? 'สัปดาห์หน้า' : weekOffset === -1 ? 'สัปดาห์ที่แล้ว' : `${shortDate(from)} – ${shortDate(to)}`
  const planned = plan.filter((d) => d.workout || d.logged.length).length
  const pct = Math.min(100, Math.round((week.sessions / Math.max(1, doc.perWeek)) * 100))

  const recent = [...doc.log].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15)

  return (
    <main className="app-main shifts workout" id="main">
      <section className="shifts__card workout__week">
        <div className="workout__week-head">
          <button type="button" className="icon-btn" onClick={() => setWeekOffset((w) => w - 1)} aria-label="สัปดาห์ก่อน">
            <Icon name="arrowLeft" size={18} />
          </button>
          <div>
            <h2>{weekLabel}</h2>
            <span>{shortDate(from)} – {shortDate(to)}</span>
          </div>
          <button type="button" className="icon-btn" onClick={() => setWeekOffset((w) => w + 1)} aria-label="สัปดาห์ถัดไป" disabled={weekOffset >= 4}>
            <Icon name="arrowRight" size={18} />
          </button>
        </div>
        <div className="workout__score">
          <b>{week.sessions}</b> / {doc.perWeek} ครั้ง
          <span>{week.minutes} นาที · {week.km} กม.</span>
        </div>
        <div className={`license__meter${week.sessions >= doc.perWeek ? ' is-done' : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={doc.perWeek} aria-valuenow={week.sessions} aria-label={`ซ้อมแล้ว ${week.sessions} จาก ${doc.perWeek} ครั้ง`}>
          <span style={{ width: `${pct}%` }} />
        </div>
        <p className="shifts__section-hint">
          {streak > 0 ? `🔥 ทำครบเป้าติดกัน ${streak} สัปดาห์ · ` : ''}
          จัดตามตารางเวร: ซ้อมหลักวันหยุดและเช้าก่อนขึ้นบ่าย เดินเบาวันเวรยาว พักหลังลงดึก
          {weekOffset >= 0 && planned < doc.perWeek && ` · ${weekLabel}เวรแน่น วางได้ ${planned} ครั้ง`}
        </p>
        <DocSyncStatus status={status} />
      </section>

      {weekOffset === 0 && todayPlan && (
        <section className="shifts__panel workout__today">
          <h2><Icon name="run" size={20} /> วันนี้</h2>
          {todayLogs.length > 0 && (
            <p className="workout__done-line">
              ✅ ซ้อมแล้ว: {todayLogs.map((e) => `${e.name} ${e.minutes} นาที`).join(', ')}
            </p>
          )}
          {todayLogs.length > 0 ? (
            <p className="shifts__section-hint">พักให้เต็มที่ แล้วเจอกันรอบหน้า · ยืดเหยียดก่อนนอนด้วยนะ</p>
          ) : todayPlan.workout ? (
            <>
              <div className="workout__today-main">
                <strong>{todayPlan.workout.name}</strong>
                <WorkoutFacts workout={todayPlan.workout} speeds={doc.speeds} weight={weight} />
              </div>
              <WorkoutGraph workout={todayPlan.workout} speeds={doc.speeds} />
              <p className="workout__blurb">{todayPlan.workout.blurb}</p>
              <div className="workout__today-actions">
                <button type="button" className="shifts__action" onClick={() => setRunning(todayPlan.workout)}>
                  <Icon name="run" size={18} /> เริ่มซ้อม
                </button>
                {todayPlan.workout.id !== EASY.id && (
                  <button type="button" className="shifts__action shifts__action--ghost" onClick={() => setOverride(todayKey, EASY.id)}>
                    ขอเบา ๆ วันนี้
                  </button>
                )}
              </div>
              {todayPlan.workout.id === EASY.id && todayPlan.picked && (
                <p className="day-extra__note">เมนส์มา เพลีย หรือนอนน้อย เดินเบา ๆ ก็ได้ประโยชน์แล้ว · <button type="button" className="link-btn" onClick={() => setOverride(todayKey, 'auto')}>กลับไปใช้แผนเดิม</button></p>
              )}
            </>
          ) : (
            <>
              <p className="workout__rest">วันพัก · {todayPlan.room.reason}</p>
              <button type="button" className="shifts__action shifts__action--ghost" onClick={() => setRunning(EASY)}>
                อยากขยับนิดหน่อย: {EASY.name} {totalMinutes(EASY)} นาที
              </button>
            </>
          )}
        </section>
      )}

      <section className="shifts__panel">
        <div className="shifts__pay-head">
          <h2><Icon name="calendar" size={20} /> แผน{weekLabel}</h2>
          <button type="button" className="shifts__pay-edit" onClick={onOpenSchedule}>ตารางเวร</button>
        </div>
        <ul className="workout__days">
          {plan.map((d) => {
            const isOpen = openDay === d.key
            const done = d.logged.length > 0
            const codes = shifts[d.key] ?? []
            return (
              <li key={d.key} className={`${d.key === todayKey ? 'is-today ' : ''}${d.key < todayKey ? 'is-past ' : ''}${done ? 'is-done' : ''}`}>
                <button type="button" className="workout__day" onClick={() => setOpenDay(isOpen ? null : d.key)} aria-expanded={d.past || d.logged.length ? undefined : isOpen} disabled={d.past || d.logged.length > 0}>
                  <span className="workout__day-date">{shortDay(d.key)}</span>
                  <span className="workout__day-shifts">
                    {codes.map((c) => (
                      <i key={c} style={{ background: SHIFT_BY_CODE[c].color }} title={SHIFT_BY_CODE[c].label}>{SHIFT_BY_CODE[c].short}</i>
                    ))}
                  </span>
                  <span className="workout__day-main">
                    {d.logged.length ? (
                      <>
                        <strong>{d.logged.map((e) => e.name).join(' + ')}</strong>
                        <small>ซ้อมแล้ว {d.logged.reduce((n, e) => n + e.minutes, 0)} นาที</small>
                      </>
                    ) : d.past ? (
                      <>
                        <strong className="is-rest">{d.room.room ? 'ไม่ได้ซ้อม' : 'พัก'}</strong>
                      </>
                    ) : d.workout ? (
                      <>
                        <strong>{d.workout.name}</strong>
                        <small>{totalMinutes(d.workout)} นาที{d.picked ? ' · เลือกเอง' : ''}</small>
                      </>
                    ) : (
                      <>
                        <strong className="is-rest">พัก</strong>
                        <small>{d.picked ? 'เลือกเอง' : d.room.reason}</small>
                      </>
                    )}
                  </span>
                  <span className="workout__day-mark" aria-label={done ? 'ซ้อมแล้ว' : undefined}>{done ? '✓' : ''}</span>
                </button>
                {isOpen && !d.past && !d.logged.length && (
                  <div className="workout__day-edit">
                    <p className="shifts__section-hint">{d.room.reason}</p>
                    <label>
                      <span>เปลี่ยนเป็น</span>
                      <select value={d.picked ? (d.workout?.id ?? 'rest') : 'auto'} onChange={(e) => setOverride(d.key, e.target.value)}>
                        <option value="auto">ตามแผนอัตโนมัติ</option>
                        <option value="rest">พัก</option>
                        {LEVELS.map((l) => (
                          <optgroup key={l.id} label={l.label}>
                            {WORKOUTS.filter((w) => w.level === l.id).map((w) => (
                              <option key={w.id} value={w.id}>{w.name} · {totalMinutes(w)} นาที</option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </label>
                    {d.workout && (
                      <>
                        <WorkoutGraph workout={d.workout} speeds={doc.speeds} />
                        <p className="workout__blurb">{d.workout.blurb} · <WorkoutFacts workout={d.workout} speeds={doc.speeds} weight={weight} /></p>
                        {d.key === todayKey && (
                          <button type="button" className="shifts__action" onClick={() => setRunning(d.workout)}>
                            <Icon name="run" size={18} /> เริ่มซ้อม
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <section className="shifts__panel">
        <button type="button" className="workout__section-toggle" onClick={() => setShowLibrary((v) => !v)} aria-expanded={showLibrary}>
          <span><Icon name="listCheck" size={20} /> โปรแกรมทั้งหมด ({WORKOUTS.length})</span>
          <Icon name="chevronRight" size={18} className={showLibrary ? 'is-open' : ''} />
        </button>
        {showLibrary && (
          <div className="workout__library">
            {LEVELS.map((l) => (
              <div key={l.id}>
                <h3>{l.label}{l.id === doc.level ? ' · ระดับของคุณ' : ''}</h3>
                <ul>
                  {WORKOUTS.filter((w) => w.level === l.id).map((w) => (
                    <li key={w.id}>
                      <div className="workout__lib-head">
                        <strong>{w.name}</strong>
                        <button type="button" className="shifts__pay-edit" onClick={() => setRunning(w)}>
                          <Icon name="run" size={15} /> เริ่ม
                        </button>
                      </div>
                      <WorkoutGraph workout={w} speeds={doc.speeds} />
                      <p className="workout__blurb">{w.blurb}</p>
                      <WorkoutFacts workout={w} speeds={doc.speeds} weight={weight} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <p className="shifts__section-hint">กราฟ: กว้าง = เวลา · สูง = ความเร็ว · ลายขวาง = ทางชัน</p>
          </div>
        )}
      </section>

      <section className="shifts__panel">
        <h2 className="workout__h2"><Icon name="chart" size={20} /> บันทึกการซ้อม</h2>
        {history.some((h) => h.minutes > 0) ? (
          <>
        <div className="workout__bars" role="img" aria-label={`นาทีที่ซ้อมต่อสัปดาห์ 8 สัปดาห์ล่าสุด: ${history.map((h) => `${h.label} ${h.minutes} นาที`).join(', ')}`}>
          {history.map((h) => (
            <span key={h.key} className={h.sessions >= doc.perWeek ? 'is-met' : ''}>
              <i style={{ height: `${(h.minutes / maxMinutes) * 100}%` }} />
              <small>{h.minutes || ''}</small>
              <em>{h.label}</em>
            </span>
          ))}
        </div>
        <p className="shifts__section-hint">นาทีต่อสัปดาห์ · แท่งเข้มคือสัปดาห์ที่ทำครบเป้า {doc.perWeek} ครั้ง</p>
          </>
        ) : (
          <p className="workout__bars-empty">ยังไม่มีการซ้อม ซ้อมครั้งแรกแล้วกราฟ 8 สัปดาห์จะขึ้นตรงนี้</p>
        )}

        <form
          className="workout__add"
          onSubmit={(e) => {
            e.preventDefault()
            if (!canAdd || draftMinutes === null || draftKm === null) return
            addLog(newLog({ date: draft.date, workoutId: '', name: 'วิ่งลู่', minutes: Math.round(draftMinutes), km: roundKm(draftKm), feel: 0, note: draft.note.trim().slice(0, 300) }))
            setDraft((d) => ({ ...d, minutes: '', km: '', note: '' }))
          }}
        >
          <p className="workout__add-title">ซ้อมเองนอกโปรแกรม บันทึกตรงนี้</p>
          <label><span>วันที่</span><input type="date" value={draft.date} max={todayKey} onChange={(e) => setDraft((d) => ({ ...d, date: e.target.value }))} /></label>
          <label><span>นาที</span><input type="text" inputMode="numeric" value={draft.minutes} placeholder="เช่น 30" onChange={(e) => setDraft((d) => ({ ...d, minutes: e.target.value }))} /></label>
          <label><span>กม. (ไม่ใส่ก็ได้)</span><input type="text" inputMode="decimal" value={draft.km} placeholder="เช่น 3.2" onChange={(e) => setDraft((d) => ({ ...d, km: e.target.value }))} /></label>
          <label className="workout__add-note"><span>โน้ต</span><input type="text" value={draft.note} maxLength={300} placeholder="เช่น วิ่งในสวน" onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))} /></label>
          <button type="submit" className="shifts__action" disabled={!canAdd}><Icon name="plus" size={18} /> บันทึก</button>
        </form>

        {recent.length > 0 ? (
          <ul className="workout__log">
            {recent.map((e) => {
              const f = FEELS.find((x) => x.id === e.feel)
              return (
                <li key={e.id} className={saved === e.id ? 'is-new' : ''}>
                  <span className="workout__log-date">{shortDate(e.date)}</span>
                  <span className="workout__log-main">
                    <strong>{e.name}</strong>
                    <small>
                      {e.minutes} นาที{e.km ? ` · ${e.km} กม.` : ''}{f ? ` · ${f.emoji} ${f.label}` : ''}{e.note ? ` · ${e.note}` : ''}
                    </small>
                  </span>
                  <button
                    type="button"
                    className={`iset-item__remove${confirmDelete === e.id ? ' is-confirm' : ''}`}
                    onClick={() => {
                      if (confirmDelete !== e.id) {
                        setConfirmDelete(e.id)
                        return
                      }
                      onChange((prev) => ({ ...prev, log: prev.log.filter((x) => x.id !== e.id) }))
                      setConfirmDelete(null)
                    }}
                    onBlur={() => setConfirmDelete((c) => (c === e.id ? null : c))}
                    aria-label={confirmDelete === e.id ? `แตะอีกครั้งเพื่อลบ ${e.name} ${shortDate(e.date)}` : `ลบ ${e.name} ${shortDate(e.date)}`}
                    title={confirmDelete === e.id ? 'แตะอีกครั้งเพื่อลบ' : 'ลบ'}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="shifts__section-hint">ยังไม่มีบันทึก กด "เริ่มซ้อม" แล้วบันทึกตอนจบ หรือใส่เองด้านบน</p>
        )}
      </section>

      <section className="shifts__panel">
        <div className="shifts__pay-head">
          <h2><Icon name="sparkle" size={20} /> ตั้งค่าของฉัน</h2>
          <button type="button" className="shifts__pay-edit" onClick={() => setEditSettings((v) => !v)} aria-expanded={editSettings}>
            <Icon name={editSettings ? 'check' : 'pencil'} size={15} /> {editSettings ? 'เสร็จ' : 'แก้'}
          </button>
        </div>
        {!editSettings ? (
          <p className="workout__settings-line">
            ระดับ{LEVELS.find((l) => l.id === doc.level)?.label} · {doc.perWeek} ครั้งต่อสัปดาห์ · เดิน {doc.speeds.walk} / เดินเร็ว {doc.speeds.brisk} / วิ่งเหยาะ {doc.speeds.jog} / วิ่ง {doc.speeds.run} / วิ่งเร็ว {doc.speeds.fast} กม./ชม.
            {weight ? ` · น้ำหนัก ${weight} กก.` : ''}
          </p>
        ) : (
          <div className="pay-form workout__settings">
            <div className="workout__levels" role="radiogroup" aria-label="ระดับ">
              {LEVELS.map((l) => (
                <button key={l.id} type="button" role="radio" aria-checked={doc.level === l.id} className={doc.level === l.id ? 'is-on' : ''} onClick={() => onChange((prev) => ({ ...prev, level: l.id }))}>
                  <strong>{l.label}</strong>
                  <small>{l.hint}</small>
                </button>
              ))}
            </div>
            <label className="workout__field">
              <span>ซ้อมกี่ครั้งต่อสัปดาห์</span>
              <select value={doc.perWeek} onChange={(e) => onChange((prev) => ({ ...prev, perWeek: Number(e.target.value) }))}>
                {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} ครั้ง</option>)}
              </select>
            </label>
            <p className="workout__speeds-title">ความเร็วของฉัน (กม./ชม.) · ตั้งตามที่ลู่ของคุณรู้สึกสบาย</p>
            <div className="workout__speeds">
              {SPEED_FIELDS.map((f) => (
                <label key={f.key}>
                  <span>{f.label}</span>
                  <NumberInput
                    value={doc.speeds[f.key]}
                    max={20}
                    step="0.1"
                    ariaLabel={`ความเร็ว${f.label} กม./ชม.`}
                    onChange={(v) => v >= 2 && onChange((prev) => ({ ...prev, speeds: { ...prev.speeds, [f.key]: Math.round(v * 10) / 10 } }))}
                  />
                </label>
              ))}
            </div>
            <label className="workout__field">
              <span>น้ำหนัก (กก.) ไว้ประมาณแคลอรี่</span>
              <NumberInput
                value={weight}
                max={250}
                step="0.5"
                ariaLabel="น้ำหนัก กิโลกรัม"
                onChange={(v) => {
                  const kg = v >= 25 ? v : 0
                  saveWeight(kg)
                  setWeightState(kg)
                }}
              />
            </label>
            <p className="shifts__section-hint">น้ำหนักเก็บไว้ในเครื่องนี้เท่านั้น ไม่ขึ้น cloud · ใส่ 0 เพื่อลบ</p>
          </div>
        )}
      </section>

      <section className="shifts__panel workout__tip">
        <p><span aria-hidden="true">💡</span> {tip}</p>
        <p className="shifts__section-hint">
          ถ้าตั้งครรภ์ มีโรคหัวใจ ความดัน หรือบาดเจ็บอยู่ ปรึกษาแพทย์ก่อนเริ่ม · ระหว่างซ้อมถ้าเจ็บหน้าอก หน้ามืด หรือหายใจไม่ทัน หยุดทันที
        </p>
      </section>

      {running && (
        <Suspense fallback={null}>
          <WorkoutRunner
            workout={running}
            speeds={doc.speeds}
            weight={weight}
            onSave={(r) => saveRun(running, r)}
            onClose={() => setRunning(null)}
          />
        </Suspense>
      )}
    </main>
  )
}

