import { describe, expect, it } from 'vitest'
import { ONE } from './filmTests'
import { jones } from './jones'

describe('jones', () => {
  const trefoil = (m: number) => Array.from({ length: 90 }, (_, i) => {
    const t = (i / 90) * 2 * Math.PI
    return [Math.sin(t) + 2 * Math.sin(2 * t), -m * Math.sin(3 * t), Math.cos(t) - 2 * Math.cos(2 * t)]
  })
  it('knows a ring, a trefoil and its mirror image', () => {
    expect(jones([[0, 0, 0], [1, 0, 0], [1, 1, 1], [0, 0, 1]])).toBe('1')
    expect(jones(trefoil(1))).toBe(ONE)
    expect(jones(trefoil(-1))).toBe('-1t-4 1t-3 1t-1')
  })
})
