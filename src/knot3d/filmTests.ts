import { expect, it } from 'vitest'
import { KNOTS, stretchOf } from '../data/knots'
import { jones } from './jones'
import { LINK, THICK } from './rope'
import { film, type Film, type KnotId, type Part } from './tying'

/** One throw, a doubled throw, and the two ways to put one throw on another */
export const ONE = '1t1 1t3 -1t4', TWO = '1t1 -1t2 2t3 -1t4 1t5 -1t6'
export const SQUARE = '-1t-3 1t-2 -1t-1 3t0 -1t1 1t2 -1t3', GRANNY = '1t2 2t4 -2t5 1t6 -2t7 1t8'

/** The thread of one picture as a closed line: the ends are led far away and joined there */
function closed(f: Film, at: number): number[][] {
  const { thread: x, to } = f.frames[at], line: number[][] = []
  for (let i = 0; i <= to - 8; i++) line.push([x[i * 3], x[i * 3 + 1], x[i * 3 + 2]])
  const a = line[0], b = line[line.length - 1], side = Math.sign(a[2] - b[2])
  return [...line, [b[0], b[1] + 60, -200 * side], [400, 300, -200 * side], [400, 300, 200 * side], [a[0], a[1] + 60, 200 * side]]
}

/** Each knot has a test file of its own, so that they are tied side by side */
export function checkFilm(id: KnotId, first: string, second: string | null) {
  const f = film(id), end = (part: Part, no: number) => f.scenes.find((s) => s.part === part && s.throwNo === no)!.to

  it('really ties that knot, and opening it does not undo it', () => {
    expect(jones(closed(f, end('wrap', 0)))).toBe('1t0')
    expect(jones(closed(f, end('lay', 0)))).toBe(first)
    const tied = jones(closed(f, end('lay', 1)))
    if (second) expect(tied).toBe(second)
    else expect(tied).not.toBe(first)
    expect(jones(closed(f, end('open', 1)))).toBe(tied)
  })

  it('keeps the thread whole, and never lets it pass through itself', () => {
    for (let at = 0; at < f.frames.length; at += 6) {
      const { thread: x, to, cut } = f.frames[at], last = to - 8
      const gap = (i: number, j: number) => Math.hypot(x[i * 3] - x[j * 3], x[i * 3 + 1] - x[j * 3 + 1], x[i * 3 + 2] - x[j * 3 + 2])
      let near = 9, long = 0
      for (let i = 0; i < last; i++) {
        if (i < last - 1 && !(cut && f.cuts.includes(i))) long = Math.max(long, gap(i, i + 1))
        for (let j = i + 4; j <= last; j++) near = Math.min(near, gap(i, j))
      }
      expect(near).toBeGreaterThan(THICK * 1.5)
      expect(long).toBeLessThan(LINK * 1.8)
    }
  })

  it('has a stretch of film for every step, one after the other', () => {
    const steps = KNOTS.find((k) => k.id === id)!.steps.map((s) => stretchOf(s, f.scenes))
    let at = 0
    for (const s of steps) {
      expect(s).not.toBeNull()
      expect(s!.from).toBe(at)
      expect(s!.to).toBeGreaterThan(s!.from)
      at = s!.to
    }
    expect(at).toBe(f.frames.length - 1)
  })
}
