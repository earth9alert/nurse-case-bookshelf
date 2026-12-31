/**
 * Which knot is it? The Jones polynomial of a closed line in space, for the tests: a square knot
 * and a granny look alike, and this tells them apart whatever way the thread happens to lie.
 */

type Poly = Map<number, number>
const plus = (p: Poly, q: Poly, by: number, times = 1) => {
  for (const [e, c] of q) { const v = (p.get(e + by) ?? 0) + c * times; if (v) p.set(e + by, v); else p.delete(e + by) }
}
/** A loop is worth −A² − A⁻² */
const looped = (p: Poly): Poly => { const r: Poly = new Map(); plus(r, p, 2, -1); plus(r, p, -2, -1); return r }

interface Cross { over: number; under: number; sign: number }

/** Every place where the line passes over itself, seen from above; places are counted along the line */
function crosses(line: number[][]): Cross[] {
  // Turned a little, so that nothing lies exactly on top of something else
  const c = Math.cos(0.317), s = Math.sin(0.317)
  const p = line.map(([x, y, z]) => [x * c + z * s + y * 0.0131, z * c - x * s + y * 0.0077, y])
  const n = p.length, list: Cross[] = []
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue
    const a = p[i], b = p[(i + 1) % n], e = p[j], f = p[(j + 1) % n]
    const ux = b[0] - a[0], uy = b[1] - a[1], vx = f[0] - e[0], vy = f[1] - e[1], den = ux * vy - uy * vx
    if (!den) continue
    const u = ((e[0] - a[0]) * vy - (e[1] - a[1]) * vx) / den, v = ((e[0] - a[0]) * uy - (e[1] - a[1]) * ux) / den
    if (u < 0 || u >= 1 || v < 0 || v >= 1) continue
    const over = a[2] + (b[2] - a[2]) * u > e[2] + (f[2] - e[2]) * v
    // Which way the lower one runs across the upper one
    list.push({ over: over ? i + u : j + v, under: over ? j + v : i + u, sign: (den > 0) === over ? 1 : -1 })
  }
  return list
}

/** As text, from the lowest power of t to the highest: `1` is no knot at all */
export function jones(line: number[][]): string {
  const list = crosses(line), n = list.length * 2
  if (!n) return '1'
  const places = list.flatMap((c) => [c.over, c.under]).sort((a, b) => a - b)
  const at = new Map(places.map((v, i) => [v, i]))
  const before = (v: number) => (at.get(v)! + n - 1) % n, after = (v: number) => at.get(v)!
  // The four ends at each crossing, against the clock, from the way in underneath
  let left = list.map(({ over, under, sign }) => (sign > 0
    ? [before(under), before(over), after(under), after(over)]
    : [before(under), after(over), after(under), before(over)]))
  const writhe = list.reduce((w, c) => w + c.sign, 0)

  // Joined up one crossing at a time: a state is how the loose ends are paired
  let states = new Map<string, Poly>([['', new Map([[0, 1]])]]), open = new Set<number>()
  while (left.length) {
    const next = left.reduce((a, b) => (b.filter((e) => open.has(e)).length > a.filter((e) => open.has(e)).length ? b : a))
    left = left.filter((x) => x !== next)
    const made = new Map<string, Poly>(), [a, b, c, d] = next
    for (const [key, poly] of states) for (const [pairs, power] of [[[[a, b], [c, d]], 1], [[[a, d], [b, c]], -1]] as const) {
      const mate = new Map<number, number>()
      for (const pair of key ? key.split(' ') : []) { const [x, y] = pair.split('-').map(Number); mate.set(x, y).set(y, x) }
      let value = poly
      for (const [x, y] of pairs) {
        if (x === y) { value = looped(value); continue }
        const mx = mate.get(x), my = mate.get(y)
        if (mx === y) { mate.delete(x); mate.delete(y); value = looped(value); continue }
        const ex = mx ?? x, ey = my ?? y
        mate.delete(x); mate.delete(y)
        mate.set(ex, ey).set(ey, ex)
      }
      const name = [...mate].filter(([x, y]) => x < y).sort((x, y) => x[0] - y[0]).map((x) => x.join('-')).join(' ')
      if (!made.has(name)) made.set(name, new Map())
      plus(made.get(name)!, value, power)
    }
    states = made
    for (const e of next) if (open.has(e)) open.delete(e); else open.add(e)
    open = new Set(open)
  }
  // One loop counts as 1, and the curls that only the picture has are taken out
  const all = states.get('') ?? new Map<number, number>(), poly: Poly = new Map()
  const rest = new Map(all)
  while (rest.size) {
    const top = Math.max(...rest.keys()), v = -rest.get(top)!
    poly.set(top - 2, v)
    plus(rest, new Map([[top - 2, v]]), 2, 1)
    plus(rest, new Map([[top - 2, v]]), -2, 1)
  }
  const flip = writhe % 2 ? -1 : 1
  return [...poly].map(([e, v]) => [-(e + 3 * writhe) / 4, v * flip]).sort((x, y) => x[0] - y[0]).map(([e, v]) => `${v}t${e}`).join(' ')
}
