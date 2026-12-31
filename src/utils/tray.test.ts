import { describe, expect, it } from 'vitest'
import { TRAY } from '../data/tray'
import { FOOTPRINT } from '../data/traySizes'
import { MODEL_IDS, modelOf } from '../table3d/models'
import { starterSet } from './instruments'
import { ALL, clearedPlaces, freeSpot, inRows, onTable, overlaps, parseTable, ROUND, samplePlaces, SURFACES, type Places } from './table'
import { asksFor, deal, modelsIn, patience, sumUp, type Ask } from './tray'

/** The same "random" numbers every time */
const dice = (seed = 7) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const clear = (places: Places) => ALL.filter((id) => overlaps(id, places[id], places, 0))

describe('what lies on the table', () => {
  it('has words and a true size for every model', () => {
    expect([...ALL].sort()).toEqual([...MODEL_IDS].sort())
    expect(TRAY.map((t) => t.id)).toEqual(ALL)
    for (const id of MODEL_IDS) {
      const { box } = modelOf(id), [back, tip, half] = FOOTPRINT[id]
      expect([Math.abs(box.x0 - back), Math.abs(box.x1 - tip), Math.abs(box.z - half)].every((d) => d < 0.11), id).toBe(true)
    }
  })

  it('the example has everything on the tables and nothing on top of anything else', () => {
    const places = samplePlaces()
    expect(Object.keys(places)).toHaveLength(TRAY.length)
    expect(clear(places)).toEqual([])
    for (const id of ALL) expect(onTable(id, places[id])).toEqual(places[id])
  })

  it('clears the stand without piling things up', () => {
    const places = clearedPlaces(samplePlaces())
    expect(ALL.filter((id) => places[id].on === 'mayo')).toEqual([])
    expect(clear(places)).toEqual([])
  })

  it('puts an instrument beside the one it was dropped on, and never off the table', () => {
    const places = samplePlaces(), at = places.kelly
    const spot = freeSpot('mosquito', { ...at, turn: 30 }, places)
    expect(overlaps('mosquito', spot, places)).toBe(false)
    expect(Math.hypot(spot.x - at.x, spot.z - at.z)).toBeLessThan(25)
    const edge = freeSpot('poole', { on: 'mayo', x: 500, z: -500, turn: 0 }, {})
    expect(edge.x).toBeCloseTo(SURFACES.mayo.w / 2 - 12.2, 1)
  })

  it('reads what was kept, and mends what is broken', () => {
    const doc = parseTable({ places: { kelly: { on: 'back', x: 3, z: 4, turn: 450 }, metz: { on: 'moon', x: 'a' }, sofa: { on: 'mayo', x: 1, z: 1, turn: 0 } }, best: { name: { right: 99, seconds: 3 } }, weak: ['kelly', 'kelly', 'sofa'] })
    expect(doc.places.kelly).toMatchObject({ on: 'back', x: 3, z: 4, turn: 90 })
    expect(doc.places.metz).toEqual(samplePlaces().metz)
    expect(doc.best.name).toEqual({ right: ROUND, seconds: 3 })
    expect(doc.weak).toEqual(['kelly'])
    expect(parseTable(doc)).toEqual(doc)
    expect(parseTable(null).places).toEqual(samplePlaces())
  })
})

describe('the game', () => {
  it('knows every instrument of the sample set by its name', () => {
    expect(starterSet().items.map((i) => modelsIn([i])[0])).toEqual(ALL.filter((id) => id !== 'lap').toSorted((a, b) => {
      const names = starterSet().items.map((i) => i.name), at = (id: string) => names.indexOf(TRAY.find((t) => t.id === id)!.name)
      return at(a) - at(b)
    }))
    expect(modelsIn([{ name: 'Mixter' }, { name: 'Mayo stand cover' }, { name: 'กรรไกร', alias: 'Metz' }, { name: 'ฟอร์เซปไม่มีเขี้ยว' }, { name: 'ฟอร์เซปมีเขี้ยว' }])).toEqual(['metz', 'tissue', 'dressing'])
    expect(modelsIn([{ name: 'Adson tissue forceps' }, { name: 'Kocher มีเขี้ยว' }, { name: 'ใบมีดเบอร์ 23' }, { name: 'ด้ามมีด #4' }])).toEqual(['scalpel4', 'adson', 'kocher'])
  })

  it('deals what went wrong last time, together with its lookalike', () => {
    const tray = deal(ALL, ['kelly'], dice())
    expect(tray).toHaveLength(10)
    expect(new Set(tray).size).toBe(10)
    expect(tray).toEqual(expect.arrayContaining(['kelly', 'mosquito']))
    expect(deal(['kelly', 'metz'], [], dice()).sort()).toEqual(['kelly', 'metz'])
  })

  it('lays them out without overlaps', () => {
    const tray = deal(ALL, [], dice(3)), { places } = inRows([tray.slice(0, 5), tray.slice(5)])
    const all = Object.fromEntries([...places].map(([id, p]) => [id, { on: 'back', ...p }])) as Places
    for (const id of tray) expect(overlaps(id, all[id], all, 0)).toBe(false)
  })

  it('asks for everything on the tray, and never the same twice in a row', () => {
    for (let s = 1; s < 60; s++) {
      const tray = deal(ALL, [], dice(s)), asks = asksFor(tray, s % 2 ? 'name' : 'task', dice(s))
      expect(asks).toHaveLength(ROUND)
      expect(new Set(asks.map((a) => a.id)).size).toBe(tray.length)
      asks.forEach((a, i) => { if (i) expect(a.id).not.toBe(asks[i - 1].id) })
    }
  })

  it('grows impatient, but only so far', () => {
    expect(patience(0, 'name')).toBe(8)
    expect(patience(40, 'name')).toBe(4)
    expect(patience(3, 'task')).toBeGreaterThan(patience(3, 'name'))
  })

  it('sums a round up', () => {
    const ask = (id: Ask['id']): Ask => ({ id, text: '', ok: [id] })
    expect(sumUp([
      { ask: ask('kelly'), seconds: 2, right: true, took: [] },
      { ask: ask('metz'), seconds: 3.1, right: true, took: [] },
      { ask: ask('allis'), seconds: 5, right: false, took: ['babcock'] },
      { ask: ask('allis'), seconds: 8, right: false, took: [] },
    ])).toEqual({ right: 2, seconds: 2.6, again: [{ id: 'allis', took: 'babcock' }] })
  })
})
