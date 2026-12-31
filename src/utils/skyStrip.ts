import { sunAt, type Spot } from './daylight'

/** Colour of the sky by how high the sun stands (degrees over the horizon) */
const SKY: [number, [number, number, number]][] = [
  [-20, [12, 18, 48]], [-12, [24, 32, 78]], [-7, [58, 48, 112]], [-3, [146, 78, 122]], [0, [232, 128, 92]],
  [5, [250, 190, 118]], [12, [186, 214, 226]], [30, [126, 196, 236]], [60, [96, 180, 232]],
]

/** `bright`: dark words read better on it. `dark`: the stars are out. */
export function skyAt(at: number, spot: Spot): { color: string; bright: boolean; dark: boolean } {
  const { height } = sunAt(at, spot)
  let i = 1
  while (i < SKY.length - 1 && height > SKY[i][0]) i++
  const [h0, a] = SKY[i - 1], [h1, b] = SKY[i]
  const k = Math.min(Math.max((height - h0) / (h1 - h0), 0), 1)
  return { color: `rgb(${a.map((v, c) => Math.round(v + (b[c] - v) * k)).join(' ')})`, bright: height > -1.5, dark: height < -7 }
}

/** The sky from one moment to another, top to bottom */
export function skyGradient(from: number, to: number, spot: Spot, steps = 48): string {
  return `linear-gradient(${Array.from({ length: steps + 1 }, (_, i) => `${skyAt(from + ((to - from) * i) / steps, spot).color} ${((100 * i) / steps).toFixed(1)}%`).join(', ')})`
}
