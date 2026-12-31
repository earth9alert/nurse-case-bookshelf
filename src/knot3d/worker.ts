import { tie, type Film, type Frame, type KnotId, type Scene } from './tying'

/** Ties a knot beside the page, and hands the pictures over a few at a time */
export type Told = { id: KnotId; frames: Frame[]; scenes: Scene[]; done?: Omit<Film, 'frames' | 'scenes'> }

const post = (m: Told) => (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(m, m.frames.map((f) => f.thread.buffer as ArrayBuffer))

self.onmessage = (e: MessageEvent<KnotId>) => {
  const id = e.data, run = tie(id)
  let frames: Frame[] = [], scenes: Scene[] = []
  for (;;) {
    const next = run.next()
    if (next.done) return post({ id, frames, scenes, done: next.value })
    if ('part' in next.value) scenes.push(next.value)
    else frames.push(next.value)
    if (frames.length >= 24 || scenes.length) {
      post({ id, frames, scenes })
      frames = []
      scenes = []
    }
  }
}
