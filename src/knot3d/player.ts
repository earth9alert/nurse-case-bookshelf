import type { KnotStep } from '../data/knots'
import { stretchOf } from '../data/knots'
import { theStage, type Stage } from '../stage3d/stage'
import { reelOf, type Reel } from './reel'
import { KnotShow, type Look } from './show'
import type { KnotId } from './tying'

/** Pictures of the film per second */
const PACE = 26, SLOW = 8

/** Runs the film: which step, how fast, and from where the camera sees it best */
export class KnotPlayer {
  readonly stage: Stage = theStage()
  onEnd: (() => void) | null = null
  onAway: ((away: boolean) => void) | null = null
  /** Where the film is, and how long it is once it is all there */
  onTime: ((t: number, end: number) => void) | null = null
  onReel: ((reel: Reel) => void) | null = null

  private show = new KnotShow(this.stage)
  private reel: Reel | null = null
  private step: KnotStep | null = null
  private t = 0
  private going = false
  private speed = PACE
  /** Jump to the end of the step as soon as it is there */
  private toEnd = false
  private drawn = -1

  constructor() {
    this.show.tick = (dt) => this.tick(dt)
    this.show.moved = (away) => this.onAway?.(away)
  }

  mount(host: HTMLElement) {
    this.drawn = -1
    this.stage.mount(host, this.show)
  }
  unmount(host: HTMLElement) {
    this.going = false
    this.onEnd = this.onAway = this.onTime = this.onReel = null
    if (this.reel) this.reel.grown = null
    this.stage.unmount(host)
  }

  /** Show a step from its beginning; `still`: as it is when it is done */
  play(id: KnotId, step: KnotStep, o: { still?: boolean } = {}) {
    if (this.reel?.id !== id) {
      if (this.reel) this.reel.grown = null
      const reel = this.reel = reelOf(id)
      this.drawn = -1
      reel.grown = () => { this.onReel?.(reel); this.stage.draw() }
    }
    this.onReel?.(this.reel!)
    this.step = step
    this.toEnd = !!o.still
    this.stage.still = !!o.still
    const there = stretchOf(step, this.reel!.scenes)
    this.t = there ? (o.still ? there.to : there.from) : this.startOf(step)
    this.going = true
    this.stage.draw()
  }

  /** The film may not have got to the end of this step yet, but its beginning is known */
  private startOf(step: KnotStep): number {
    const { scenes } = this.reel!, [no, part] = step.parts[0]
    const i = scenes.findIndex((s) => s.throwNo === no && s.part === part)
    return i >= 0 ? scenes[i].from : -1
  }

  /** The slider went into another step */
  within(step: KnotStep) { this.step = step }
  pace(slow: boolean) { this.speed = slow ? SLOW : PACE }
  pause() { this.going = false }
  seek(t: number) {
    this.going = false
    this.t = t
    this.stage.draw()
  }
  /** Carry on; false at the end of the step */
  resume(): boolean {
    const there = this.step && this.reel && stretchOf(this.step, this.reel.scenes)
    if (!this.step || (there && this.t >= there.to - 0.01)) return false
    this.going = true
    this.stage.draw()
    return true
  }

  private tick(dt: number): boolean {
    const { reel, step } = this
    if (!reel || !step) return false
    const there = stretchOf(step, reel.scenes)
    if (this.going) {
      if (this.t < 0) {
        // Still being tied: the scenes before this one are not done
        const done = reel.scenes.length ? reel.scenes[reel.scenes.length - 1].to : 0
        const known = there?.from ?? this.startOf(step)
        if (known >= 0) this.t = known
        else { this.draw(done); return false }
      }
      if (this.toEnd) { if (there) this.t = there.to; else return false }
      else this.t += dt * this.speed
      const end = there?.to ?? reel.frames.length - 1
      if (this.t >= end) {
        this.t = end
        if (there) { this.going = false; this.toEnd = false; queueMicrotask(() => this.onEnd?.()) }
        else { this.draw(this.t); return false }
      }
    }
    this.draw(this.t)
    return this.going
  }

  private draw(t: number) {
    const { reel } = this
    if (!reel?.frames.length || t === this.drawn) return
    this.drawn = t
    const look = this.lookAt(t)
    if (look !== this.show.look) { this.show.look = look; this.stage.follow() }
    this.show.at(reel, t)
    if (reel.done) this.onTime?.(t, reel.frames.length - 1)
  }

  private lookAt(t: number): Look {
    const s = this.reel!.scenes.find((x) => t <= x.to) ?? null
    if (!s) return this.show.look
    const k = (t - s.from) / (s.to - s.from || 1)
    if (s.part === 'open') return 'top'
    if (s.part === 'lay') return k > 0.55 ? 'near' : 'wide'
    if (s.part === 'cut') return k > 0.3 ? 'near' : 'wide'
    if (s.part === 'start' && s.throwNo === 2 && k < 0.4) return 'near'
    return 'wide'
  }
}

let one: KnotPlayer | null = null
export const thePlayer = (): KnotPlayer => (one ??= new KnotPlayer())
