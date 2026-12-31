import { useSyncExternalStore } from 'react'
import { makeSound, wavOf, type SoundId } from './soundscape'

/**
 * Plays a sleep sound until its time is up. It goes through an <audio> element, not Web Audio:
 * that is what keeps sounding when the phone's screen is locked.
 */
export const SOUND_NAMES: Record<SoundId, string> = { rain: 'เสียงฝน', waves: 'เสียงคลื่น', wind: 'เสียงลม' }

export interface Playing {
  id: SoundId
  state: 'making' | 'playing' | 'paused' | 'failed'
  /** When it will stop; null goes on until it is stopped */
  until: number | null
}

/** The sound softens over this long at the end (an iPhone does not let a page change the volume, so there it just ends in a lull) */
const FADE_MS = 30_000

let now: Playing | null = null
let audio: HTMLAudioElement | null = null
let turn = 0
let alarm = 0
const urls = new Map<SoundId, string>()
const listeners = new Set<() => void>()
const tell = (next: Playing | null) => {
  now = next
  listeners.forEach((l) => l())
}

export const useSleepSound = (): Playing | null =>
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => now)

const pause = () => new Promise((done) => setTimeout(done))

/** The file of a sound, made the first time it is asked for */
async function urlOf(id: SoundId): Promise<string> {
  const had = urls.get(id)
  if (had) return had
  const steps = makeSound(id)
  let r = steps.next()
  for (let last = performance.now(); !r.done; r = steps.next()) {
    if (performance.now() - last > 24) {
      await pause()
      last = performance.now()
    }
  }
  const url = URL.createObjectURL(new Blob([wavOf(r.value)], { type: 'audio/wav' }))
  // One is kept: a sound is 11 MB
  for (const old of urls.values()) URL.revokeObjectURL(old)
  urls.clear()
  urls.set(id, url)
  return url
}

let silence = ''
/** Played at the tap itself, so that an iPhone lets the real sound start a moment later */
const silent = () => (silence ||= URL.createObjectURL(new Blob([wavOf(new Int16Array(2400))], { type: 'audio/wav' })))

/** Softer towards the end, and over at the next lull once the time is up */
function watch() {
  if (!audio || !now || now.state !== 'playing' || now.until === null) return
  const left = now.until - Date.now()
  audio.volume = Math.min(1, Math.max(0.02, left / FADE_MS))
  if (left <= 0 && audio.loop) {
    // Where the volume can be changed it is silent by now; elsewhere the lull at the end of the loop is waited for
    if (audio.volume < 0.05) stopSound()
    else audio.loop = false
  }
}

function element(): HTMLAudioElement {
  if (audio) return audio
  audio = new Audio()
  audio.preload = 'auto'
  audio.addEventListener('timeupdate', watch)
  audio.addEventListener('ended', () => { if (now?.state === 'playing') stopSound() })
  // Paused from outside: a call, the headphones unplugged, the lock screen
  audio.addEventListener('pause', () => { if (now?.state === 'playing' && audio && !audio.ended) tell({ ...now, state: 'paused' }) })
  audio.addEventListener('playing', () => { if (now?.state === 'paused') tell({ ...now, state: 'playing' }) })
  return audio
}

function onLockScreen(id: SoundId | null) {
  const session = navigator.mediaSession
  if (!session) return
  session.metadata = id && typeof MediaMetadata !== 'undefined' ? new MediaMetadata({ title: SOUND_NAMES[id], artist: 'เสียงกล่อมนอน' }) : null
  try {
    session.setActionHandler('play', id ? resumeSound : null)
    session.setActionHandler('pause', id ? pauseSound : null)
    session.setActionHandler('stop', id ? stopSound : null)
  } catch { /* an older browser without that button */ }
}

/** Call it from a tap. `minutes`: null goes on until stopped */
export async function playSound(id: SoundId, minutes: number | null) {
  const mine = ++turn, el = element()
  tell({ id, state: 'making', until: null })
  el.loop = true
  el.volume = 1
  el.src = silent()
  try {
    void el.play().catch(() => {})
    const url = await urlOf(id)
    if (mine !== turn) return
    el.src = url
    await el.play()
    if (mine !== turn) return
    tell({ id, state: 'playing', until: null })
    onLockScreen(id)
    setSoundTimer(minutes)
  } catch {
    if (mine === turn) tell({ id, state: 'failed', until: null })
  }
}

export function setSoundTimer(minutes: number | null) {
  if (!now) return
  window.clearInterval(alarm)
  if (audio) {
    audio.volume = 1
    audio.loop = true
  }
  tell({ ...now, until: minutes === null ? null : Date.now() + minutes * 60_000 })
  // Besides timeupdate, which some browsers slow down in the background
  if (minutes !== null) alarm = window.setInterval(watch, 1000)
}

export const pauseSound = () => audio?.pause()
export const resumeSound = () => { void audio?.play().catch(() => {}) }

export function stopSound() {
  turn++
  window.clearInterval(alarm)
  tell(null)
  audio?.pause()
  if (audio) audio.currentTime = 0
  onLockScreen(null)
}
