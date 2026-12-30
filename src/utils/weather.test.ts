import { expect, test } from 'vitest'
import { rainingNow, type Forecast, type Hour } from './weather'

test('raining now is this very hour, with rain in it', () => {
  const at = (h: number, m = 0) => new Date(2026, 6, 1, h, m)
  const hour = (h: number, code: number, rain: number) => ({ t: at(h).getTime(), code, rain }) as Hour
  const f = { hours: [hour(8, 3, 0), hour(9, 61, 1.2), hour(10, 61, 0), hour(11, 3, 0.4)] } as Forecast
  expect([at(8, 59), at(9), at(9, 59), at(10, 5), at(11, 5), at(12, 5)].map((t) => rainingNow(f, t))).toEqual([false, true, true, false, false, false])
})
