import * as T from 'three'
import { smooth, surface } from '../tank3d/kit'

const { PI, sin, cos } = Math
const col = (hex: string) => new T.Color(hex)

/** Soft boxes in a pale room: what cloth, steel and skin reflect */
export function studio(renderer: T.WebGLRenderer): T.Texture {
  const room = new T.Scene()
  room.add(new T.Mesh(surface((u, v) => {
    const t = u * PI, a = v * PI * 2
    return [sin(t) * cos(a) * 50, cos(t) * 50, sin(t) * sin(a) * 50]
  }, 20, 28, { color: (u) => col('#ffffff').multiplyScalar(1.15).lerp(col('#a9bfd2').multiplyScalar(0.62), smooth(0.15, 0.6, u)).lerp(col('#7d8794').multiplyScalar(0.45), smooth(0.6, 1, u)) }), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })))
  for (const [x, y, z, w, h, k] of [[-14, 32, 16, 18, 18, 7], [30, 16, 10, 10, 18, 3], [-6, 12, -34, 26, 10, 2.4]]) {
    const pane = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k, k), side: T.DoubleSide }))
    pane.position.set(x, y, z)
    pane.lookAt(0, 0, 0)
    room.add(pane)
  }
  const maker = new T.PMREMGenerator(renderer)
  const map = maker.fromScene(room, 0.03).texture
  maker.dispose()
  return map
}

/** What polished steel sees: a dim theatre with long bright lamps, so that its edges and bends show */
export function steelRoom(renderer: T.WebGLRenderer): T.Texture {
  const room = new T.Scene()
  room.add(new T.Mesh(surface((u, v) => {
    const t = u * PI, a = v * PI * 2
    return [sin(t) * cos(a) * 50, cos(t) * 50, sin(t) * sin(a) * 50]
  }, 24, 32, {
    color: (u, v) => {
      const low = smooth(0.42, 0.62, u), side = 0.5 + 0.5 * sin(v * PI * 2 + 0.6)
      return col('#dfe8ee').multiplyScalar(0.34 + 0.42 * side).lerp(col('#39444e').multiplyScalar(0.5), low)
    },
  }), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })))
  for (const [x, y, z, w, h, k] of [[-16, 34, 14, 9, 34, 9], [20, 34, -8, 7, 30, 6], [4, 26, 34, 30, 6, 4], [36, 8, 12, 6, 22, 3], [-36, 10, -10, 6, 26, 3]]) {
    const pane = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k, k * 1.02), side: T.DoubleSide }))
    pane.position.set(x, y, z)
    pane.lookAt(0, 0, 0)
    room.add(pane)
  }
  const maker = new T.PMREMGenerator(renderer)
  const map = maker.fromScene(room, 0.02).texture
  maker.dispose()
  return map
}
