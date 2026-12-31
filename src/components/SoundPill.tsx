import { Icon } from './Icon'
import { pauseSound, resumeSound, SOUND_NAMES, stopSound, useSleepSound } from '../utils/sleepSound'

/** The sound that is on, on every page but its own */
export function SoundPill({ away }: { away: boolean }) {
  const playing = useSleepSound()
  if (!playing || !away || playing.state === 'failed') return null
  const still = playing.state === 'paused'
  return (
    <div className="sound-pill" role="group" aria-label={SOUND_NAMES[playing.id]}>
      <button type="button" onClick={still ? resumeSound : pauseSound} aria-label={still ? 'เล่นต่อ' : 'หยุดชั่วคราว'}><Icon name={still ? 'play' : 'pause'} size={18} /></button>
      <span>{SOUND_NAMES[playing.id]}</span>
      <button type="button" onClick={stopSound} aria-label="ปิดเสียง"><Icon name="x" size={18} /></button>
    </div>
  )
}
