import { expect, it } from 'vitest'
import { press, unpress } from './store'

it('gives back the shapes it was given, near enough', () => {
  const pos = Float32Array.from({ length: 900 }, (_, i) => Math.sin(i) * 104), normal = Float32Array.from({ length: 900 }, (_, i) => Math.cos(i * 1.7))
  const made = { laid: { fit: [{ off: pos, normal }], pads: [{ tag: 'head', metal: false, ride: undefined, index: Uint32Array.from([0, 299, 7]), bones: Uint8Array.from([1, 2]) }], outline: new Float32Array(3) }, big: Uint32Array.from([70000]) }
  const before = pos.slice(), back = unpress(structuredClone(press(made))) as typeof made
  back.laid.fit[0].off.forEach((x, i) => expect(Math.abs(x - pos[i])).toBeLessThan(0.004))
  back.laid.fit[0].normal.forEach((x, i) => expect(Math.abs(x - normal[i])).toBeLessThan(0.005))
  expect(back.laid.pads).toEqual(made.laid.pads)
  expect(back.laid.outline).toEqual(new Float32Array(3))
  expect(back.big).toEqual(made.big)
  // What it was given is not touched, and shares nothing with the copy
  expect(pos).toEqual(before)
})
