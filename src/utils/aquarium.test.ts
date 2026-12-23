import { describe, expect, test } from 'vitest'
import {
  DEFAULT_AQUARIUM, GROWN_DAYS, MAX_FISH, arrange, fed, fishSize, isHungry, isNight, mergeAquarium, parseAquarium, tankLine,
  type AquariumDoc,
} from './aquarium'
import { SURFACE, asleep, call, createSim, dropFood, fishAt, floorOf, pet, setBall, setFish, step } from './tankSim'

const NOON = new Date(2026, 11, 23, 12).getTime()
const HOUR = 3_600_000
const DAY = 24 * HOUR

/** The same numbers every run */
const dice = (seed = 5) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const tank = (doc: AquariumDoc = DEFAULT_AQUARIUM, w = 330, h = 190) => {
  const sim = createSim(w, h, dice())
  setFish(sim, doc.fish, NOON)
  return sim
}
const run = (sim: ReturnType<typeof tank>, seconds: number, each?: () => void) => {
  const eaten: string[] = []
  for (let i = 0; i < seconds * 30; i++) {
    eaten.push(...step(sim, 1 / 30))
    each?.()
  }
  return eaten
}

describe('the tank document', () => {
  test('starts with three fish and survives its own round trip', () => {
    expect(parseAquarium(null)).toEqual(DEFAULT_AQUARIUM)
    expect(parseAquarium(JSON.parse(JSON.stringify(DEFAULT_AQUARIUM)))).toEqual(DEFAULT_AQUARIUM)
  })

  test('drops what it does not know and keeps an emptied tank empty', () => {
    const doc = parseAquarium({
      fish: [{ id: 'a', kind: 'whale' }, { id: 'b', kind: 'gold', color: 99, name: 7, fedDays: -2, fedAt: 'x' }, { id: 'b', kind: 'gold' }, null],
      decor: [{ id: 'k', kind: 'kelp', x: 4, depth: NaN }], scene: 'moon', light: 1, home: false,
    })
    expect(doc.fish).toEqual([{ id: 'b', kind: 'gold', color: 2, name: '', fedDays: 0, fedAt: 0 }])
    expect(doc.decor).toEqual([{ id: 'k', kind: 'kelp', x: 0.5, depth: 0.3, flip: false }])
    expect(doc).toMatchObject({ scene: 'reef', light: 'auto', home: false })
    expect(parseAquarium({ fish: [], decor: [] }).fish).toEqual([])
    const many = Array.from({ length: 40 }, (_, i) => ({ id: `f${i}`, kind: 'gold' }))
    expect(parseAquarium({ fish: many }).fish).toHaveLength(MAX_FISH)
  })

  test('a fish grows once a day, however often it is fed', () => {
    let doc = fed(DEFAULT_AQUARIUM, 'f1', NOON)
    expect(fed(doc, 'f1', NOON + 5000)).toBe(doc)
    doc = fed(doc, 'f1', NOON + 2 * HOUR)
    expect(doc.fish[0].fedDays).toBe(1)
    for (let i = 1; i < 30; i++) doc = fed(doc, 'f1', NOON + i * DAY)
    expect(doc.fish[0].fedDays).toBe(30)
    expect(fishSize(doc.fish[0])).toBeCloseTo(fishSize({ ...doc.fish[0], fedDays: GROWN_DAYS }))
    expect(fishSize(doc.fish[0])).toBeGreaterThan(fishSize(doc.fish[1]))
    expect(doc.at).toBe(0)
    expect(fed(doc, 'nobody', NOON)).toBe(doc)
  })

  test('hunger comes back and says so', () => {
    let doc = DEFAULT_AQUARIUM
    expect(tankLine(doc, NOON)).toBe('ส้มจี๊ดกับเพื่อนอีก 2 ตัวหิวแล้ว')
    doc = fed(doc, 'f1', NOON)
    expect(tankLine(doc, NOON)).toBe('บลูกับปุ๊กปิ๊กหิวแล้ว')
    doc = fed(fed(doc, 'f2', NOON), 'f3', NOON)
    expect(tankLine(doc, NOON)).toBe('อิ่มกันทุกตัวแล้ว')
    expect(isHungry(doc.fish[0], NOON + 11 * HOUR)).toBe(true)
    expect(tankLine({ ...doc, fish: [] }, NOON)).toContain('ตู้ยังว่าง')
  })

  test('night follows the clock unless set', () => {
    expect([4, 5, 21, 22].map((h) => isNight('auto', h))).toEqual([true, false, false, true])
    expect(isNight('day', 23)).toBe(false)
    expect(isNight('night', 12)).toBe(true)
  })
})

describe('the same tank on two devices', () => {
  test('the one arranged last wins, and both meals count', () => {
    const phone = fed(DEFAULT_AQUARIUM, 'f1', NOON)
    const pad = arrange(fed(DEFAULT_AQUARIUM, 'f2', NOON + 5), { scene: 'deep', fish: fed(DEFAULT_AQUARIUM, 'f2', NOON + 5).fish.slice(0, 2) }, NOON)
    for (const both of [mergeAquarium(phone, pad), mergeAquarium(pad, phone)]) {
      expect(both.scene).toBe('deep')
      expect(both.fish.map((f) => [f.id, f.fedAt])).toEqual([['f1', NOON], ['f2', NOON + 5]])
    }
  })

  test('a new device never puts its starting tank over the real one', () => {
    const real = arrange(DEFAULT_AQUARIUM, { fish: [] }, NOON)
    expect(mergeAquarium(DEFAULT_AQUARIUM, real)).toEqual(real)
  })

  test('each change is later than the one before, also with a clock set back', () => {
    const a = arrange(DEFAULT_AQUARIUM, { sand: 'pink' }, NOON)
    expect(arrange(a, { sand: 'dark' }, NOON - DAY).at).toBeGreaterThan(a.at)
  })
})

describe('swimming', () => {
  test('nobody leaves the water, whatever happens in it', () => {
    const doc = { ...DEFAULT_AQUARIUM, fish: Array.from({ length: MAX_FISH }, (_, i) => ({ ...DEFAULT_AQUARIUM.fish[i % 3], id: `n${i}` })) }
    const sim = tank(doc)
    setBall(sim, true)
    let n = 0
    run(sim, 60, () => {
      n++
      if (n % 200 === 0) dropFood(sim, 160, SURFACE, 6)
      if (n % 330 === 0) call(sim, 5, 5)
      sim.lure = n % 700 < 90 ? { x: 0, y: sim.h } : null
      for (const p of [...sim.fish, sim.ball!]) {
        expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true)
        expect(p.x).toBeGreaterThanOrEqual(0)
        expect(p.x).toBeLessThanOrEqual(sim.w)
        expect(p.y).toBeGreaterThanOrEqual(0)
        expect(p.y).toBeLessThanOrEqual(floorOf(sim) + 8)
      }
    })
    expect(sim.bubbles.length).toBeLessThanOrEqual(60)
    expect(sim.bits.length).toBeLessThanOrEqual(80)
  })

  test('food is found and eaten, on the sand too', () => {
    const sim = tank()
    dropFood(sim, 160, SURFACE, 3)
    dropFood(sim, 20, floorOf(sim) + 5)
    const eaten = run(sim, 15)
    expect(eaten).toHaveLength(4)
    expect(sim.food).toHaveLength(0)
    expect(sim.fish.some((s) => !s.hungry)).toBe(true)
  })

  test('one pinch feeds the whole tank, wherever it falls', () => {
    for (const x of [30, 165, 300]) {
      const doc = { ...DEFAULT_AQUARIUM, fish: Array.from({ length: MAX_FISH }, (_, i) => ({ ...DEFAULT_AQUARIUM.fish[i % 3], id: `n${i}` })) }
      const sim = tank(doc)
      dropFood(sim, x, SURFACE, doc.fish.length + 1)
      run(sim, 15)
      expect(sim.fish.filter((s) => s.hungry)).toEqual([])
    }
  })

  test('they gather round the finger', () => {
    const sim = tank()
    sim.lure = { x: 250, y: 80 }
    run(sim, 6)
    for (const s of sim.fish) expect(Math.hypot(s.x - 250, s.y - 80)).toBeLessThan(75)
  })

  test('a new fish drops in while the others stay where they are', () => {
    const sim = tank()
    run(sim, 3)
    const [x, y] = [sim.fish[0].x, sim.fish[0].y]
    setFish(sim, [...DEFAULT_AQUARIUM.fish.slice(0, 2), { ...DEFAULT_AQUARIUM.fish[2], id: 'new' }], NOON)
    expect(sim.fish.map((s) => s.id)).toEqual(['f1', 'f2', 'new'])
    expect([sim.fish[0].x, sim.fish[0].y]).toEqual([x, y])
    expect(sim.fish[2].y).toBeLessThan(40)
  })

  test('at night they sleep until someone knocks', () => {
    const sim = tank()
    sim.night = true
    run(sim, 1)
    expect(asleep(sim)).toBe(true)
    const s = sim.fish[2]
    expect(fishAt(sim, s.x, s.y)).toBeDefined()
    pet(sim, s)
    expect(asleep(sim)).toBe(false)
    run(sim, 1)
    expect(s.puff).toBeGreaterThan(0.5)
    run(sim, 30)
    expect(asleep(sim)).toBe(true)
  })
})
