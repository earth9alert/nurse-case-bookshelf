import { useState } from 'react'
import { Icon, type IconName } from './Icon'
import { clockOf } from '../utils/sleepPlan'
import { playSound, resumeSound, setSoundTimer, SOUND_NAMES, stopSound, useSleepSound } from '../utils/sleepSound'
import type { SoundId } from '../utils/soundscape'

const SOUNDS: { id: SoundId; icon: IconName }[] = [{ id: 'rain', icon: 'rain' }, { id: 'waves', icon: 'waves' }, { id: 'wind', icon: 'wind' }]
const TIMES: { minutes: number | null; label: string }[] = [
  { minutes: 30, label: '30 นาที' }, { minutes: 60, label: '1 ชั่วโมง' }, { minutes: 120, label: '2 ชั่วโมง' }, { minutes: null, label: 'ทั้งคืน' },
]

/** Rain, waves or wind to fall asleep to, for as long as she likes */
export function SleepSoundBox() {
  const playing = useSleepSound()
  const [minutes, setMinutes] = useState<number | null>(60)
  const live = playing && playing.state !== 'failed'

  return (
    <section className="sleep-sound" aria-labelledby="sleep-sound">
      <div className="sleep-sound__head">
        <h3 id="sleep-sound">เสียงกล่อมนอน</h3>
        <p role="status">
          {!playing ? 'ไม่ใช้เน็ต เปิดแล้วปิดหน้าจอได้'
            : playing.state === 'failed' ? 'เปิดเสียงไม่ได้ ลองแตะอีกครั้ง'
              : playing.state === 'making' ? 'กำลังเตรียมเสียง…'
                : playing.state === 'paused' ? 'หยุดไว้ชั่วคราว'
                  : playing.until ? `จะหยุดเองราว ${clockOf(playing.until)}` : 'เล่นไปจนกว่าจะกดหยุด'}
        </p>
      </div>
      <div className="sleep-sound__pick" role="group" aria-label="เลือกเสียง">
        {SOUNDS.map(({ id, icon }) => {
          const on = live && playing.id === id
          return (
            <button key={id} type="button" aria-pressed={Boolean(on)} className={`is-${id}${on ? ' is-on' : ''}`} onClick={() => (!on ? void playSound(id, minutes) : playing.state === 'paused' ? resumeSound() : stopSound())}>
              <Icon name={icon} size={22} />
              <span>{SOUND_NAMES[id]}</span>
              <Icon name={on && playing.state !== 'paused' ? 'stop' : 'play'} size={16} filled />
            </button>
          )
        })}
      </div>
      <div className="sleep-sound__time" role="group" aria-label="หยุดเองหลังจาก">
        {TIMES.map((t) => (
          <button key={t.label} type="button" aria-pressed={minutes === t.minutes} onClick={() => { setMinutes(t.minutes); if (live) setSoundTimer(t.minutes) }}>{t.label}</button>
        ))}
      </div>
    </section>
  )
}
