/**
 * The fish tank on the home screen: which fish live in it, how it is decorated, and when each fish
 * last ate. A personal document (user_docs 'aquarium'). Nothing in it can go wrong by being away:
 * a fish left unfed is only hungry, never ill.
 */

export const AQUARIUM_STORAGE_KEY = 'nurse-bookshelf-aquarium'
export const AQUARIUM_DOC_KEY = 'aquarium'

export type FishKind = 'gold' | 'clown' | 'betta' | 'tang' | 'puffer' | 'angel' | 'jelly' | 'turtle' | 'shark' | 'lion' | 'dragon' | 'ray'
export type DecorKind = 'kelp' | 'grass' | 'coral' | 'tube' | 'anemone' | 'rock' | 'castle' | 'chest' | 'shell' | 'star'
export type SceneId = 'reef' | 'deep' | 'sunset' | 'candy'
export type SandId = 'gold' | 'white' | 'pink' | 'dark'
export type LightId = 'auto' | 'day' | 'night'

/** Colours of a creature: lit side, main, shaded side, and markings or fins */
export interface Palette {
  light: string
  base: string
  dark: string
  accent: string
}

export const FISH_KINDS: { id: FishKind; label: string; colors: Palette[] }[] = [
  { id: 'gold', label: 'ปลาทอง', colors: [
    { light: '#ffd58c', base: '#ff9d3f', dark: '#e0661a', accent: '#ffb765' },
    { light: '#ffffff', base: '#ffe9dc', dark: '#eeb49c', accent: '#ff7d5c' },
    { light: '#8f93ad', base: '#565b7a', dark: '#343850', accent: '#7b80a3' },
  ] },
  { id: 'clown', label: 'ปลาการ์ตูน', colors: [
    { light: '#ffb06b', base: '#ff7a2e', dark: '#d94c0e', accent: '#ffffff' },
    { light: '#ff9d9d', base: '#ee4f5e', dark: '#b92a40', accent: '#ffffff' },
    { light: '#77809f', base: '#3b4260', dark: '#22273d', accent: '#ffffff' },
  ] },
  { id: 'betta', label: 'ปลากัด', colors: [
    { light: '#a9b5ff', base: '#5f6be8', dark: '#3a3fae', accent: '#d873d8' },
    { light: '#ffa5b4', base: '#e63e62', dark: '#a51d41', accent: '#ff8a4c' },
    { light: '#b4f3e4', base: '#2fb8a4', dark: '#177a75', accent: '#6fd3f2' },
  ] },
  { id: 'tang', label: 'ปลาแทงค์', colors: [
    { light: '#7fb8ff', base: '#2f78ec', dark: '#1a4bb0', accent: '#ffd23f' },
    { light: '#fff09a', base: '#ffd42e', dark: '#dd9f0d', accent: '#ffffff' },
    { light: '#dcb3ff', base: '#9a58dd', dark: '#6630a5', accent: '#ffd23f' },
  ] },
  { id: 'puffer', label: 'ปลาปักเป้า', colors: [
    { light: '#ffeaa0', base: '#f7c948', dark: '#cf9620', accent: '#9b6a17' },
    { light: '#c6f0b8', base: '#83c96c', dark: '#4f9641', accent: '#3a7433' },
    { light: '#ffd3e2', base: '#f59bbb', dark: '#cf6690', accent: '#b34674' },
  ] },
  { id: 'angel', label: 'ปลาเทวดา', colors: [
    { light: '#ffffff', base: '#e9eef8', dark: '#a9b5cf', accent: '#3f4a69' },
    { light: '#fff6c4', base: '#ffdf6b', dark: '#dba632', accent: '#6b4a1d' },
    { light: '#d9f4ff', base: '#8fd6f4', dark: '#4b9cc7', accent: '#28618c' },
  ] },
  { id: 'jelly', label: 'แมงกะพรุน', colors: [
    { light: '#ffe3f1', base: '#ff9fcb', dark: '#e0639f', accent: '#ffc6e0' },
    { light: '#e2e6ff', base: '#a3aefc', dark: '#6b76dc', accent: '#cdd3ff' },
    { light: '#d8fff6', base: '#84e5d2', dark: '#3fae9b', accent: '#c0f7ec' },
  ] },
  { id: 'turtle', label: 'เต่าทะเล', colors: [
    { light: '#b9e08c', base: '#74b356', dark: '#437a35', accent: '#b98a4e' },
    { light: '#a8e6d2', base: '#55b69a', dark: '#2c7a68', accent: '#7d6fc0' },
    { light: '#ffd9b0', base: '#eda76b', dark: '#b8703a', accent: '#b8514b' },
  ] },
  { id: 'shark', label: 'ฉลามน้อย', colors: [
    { light: '#f7fbff', base: '#7d9db8', dark: '#3f5f7c', accent: '#5b7f9d' },
    { light: '#fff7f3', base: '#e79ab0', dark: '#a8556f', accent: '#c9748d' },
    { light: '#dfe9f2', base: '#48546b', dark: '#222a3b', accent: '#363f54' },
  ] },
  { id: 'lion', label: 'ปลาสิงโต', colors: [
    { light: '#fff3e2', base: '#cf3f2c', dark: '#6f1812', accent: '#ff9457' },
    { light: '#f4f0ff', base: '#5a4bb5', dark: '#2a205f', accent: '#b58cf2' },
    { light: '#fff6dc', base: '#3d3a3c', dark: '#191719', accent: '#f0b63e' },
  ] },
  { id: 'dragon', label: 'ปลามังกร', colors: [
    { light: '#ffd98a', base: '#e2512a', dark: '#8f1f12', accent: '#ff7a3d' },
    { light: '#fff2b0', base: '#e9ad2c', dark: '#96620e', accent: '#ffd45c' },
    { light: '#f4f8ff', base: '#a9bdd0', dark: '#5b7086', accent: '#cfe0ee' },
  ] },
  { id: 'ray', label: 'กระเบนราหู', colors: [
    { light: '#f6fbff', base: '#3f73c8', dark: '#1f3d80', accent: '#a9d3ff' },
    { light: '#fff9f0', base: '#4b4f63', dark: '#23263a', accent: '#e8ecf6' },
    { light: '#fff5fa', base: '#c667a9', dark: '#7c3270', accent: '#ffd0ec' },
  ] },
]

export const DECOR_KINDS: { id: DecorKind; label: string }[] = [
  { id: 'kelp', label: 'สาหร่าย' },
  { id: 'grass', label: 'หญ้าน้ำ' },
  { id: 'coral', label: 'ปะการังกิ่ง' },
  { id: 'tube', label: 'ปะการังท่อ' },
  { id: 'anemone', label: 'ดอกไม้ทะเล' },
  { id: 'rock', label: 'ก้อนหิน' },
  { id: 'castle', label: 'ปราสาท' },
  { id: 'chest', label: 'หีบสมบัติ' },
  { id: 'shell', label: 'หอยมุก' },
  { id: 'star', label: 'ดาวทะเล' },
]

export const SCENES: { id: SceneId; label: string; top: string; mid: string; low: string; far: string }[] = [
  { id: 'reef', label: 'น้ำใส', top: '#b9f0f4', mid: '#5cc8e4', low: '#2b93c9', far: '#2f86b8' },
  { id: 'deep', label: 'ทะเลลึก', top: '#4fa3d8', mid: '#2467ad', low: '#173e7c', far: '#122f63' },
  { id: 'sunset', label: 'ยามเย็น', top: '#ffe0ae', mid: '#f79f8b', low: '#a566a6', far: '#86508f' },
  { id: 'candy', label: 'ลูกกวาด', top: '#fff0f6', mid: '#f9bfd8', low: '#b7a5ea', far: '#a08cdb' },
]

export const SANDS: { id: SandId; label: string; light: string; dark: string }[] = [
  { id: 'gold', label: 'ทรายทอง', light: '#fbe6b4', dark: '#dcb16c' },
  { id: 'white', label: 'ทรายขาว', light: '#ffffff', dark: '#ccd6e2' },
  { id: 'pink', label: 'ทรายชมพู', light: '#ffe1ea', dark: '#e3a0b6' },
  { id: 'dark', label: 'กรวดเข้ม', light: '#8b8fa8', dark: '#4f536d' },
]

export interface Fish {
  id: string
  kind: FishKind
  /** Which of the kind's colours */
  color: number
  name: string
  /** Days it has been fed on: it grows with them */
  fedDays: number
  /** Last meal (ms), 0 = never */
  fedAt: number
}

export interface Decor {
  id: string
  kind: DecorKind
  /** Across the tank, 0–1 */
  x: number
  /** Back (0) to front (1) of the sand; the front half stands before the fish */
  depth: number
  flip: boolean
}

export interface AquariumDoc {
  fish: Fish[]
  decor: Decor[]
  scene: SceneId
  sand: SandId
  light: LightId
  /** Shown on the home screen */
  home: boolean
  /** When the tank was last changed by hand (ms; 0 = as it came). Feeding does not count. */
  at: number
}

export const MAX_FISH = 10
export const MAX_DECOR = 14
export const MAX_FISH_NAME = 16
/** Days of feeding until fully grown */
export const GROWN_DAYS = 10
const HUNGRY_MS = 10 * 3_600_000

export const DEFAULT_AQUARIUM: AquariumDoc = {
  fish: [
    { id: 'f1', kind: 'gold', color: 0, name: 'ส้มจี๊ด', fedDays: 0, fedAt: 0 },
    { id: 'f2', kind: 'tang', color: 0, name: 'บลู', fedDays: 0, fedAt: 0 },
    { id: 'f3', kind: 'puffer', color: 0, name: 'ปุ๊กปิ๊ก', fedDays: 0, fedAt: 0 },
  ],
  decor: [
    { id: 'd1', kind: 'kelp', x: 0.09, depth: 0.2, flip: false },
    { id: 'd2', kind: 'rock', x: 0.2, depth: 0.35, flip: false },
    { id: 'd3', kind: 'castle', x: 0.77, depth: 0.15, flip: false },
    { id: 'd4', kind: 'coral', x: 0.93, depth: 0.55, flip: true },
    { id: 'd5', kind: 'grass', x: 0.58, depth: 0.1, flip: false },
    { id: 'd6', kind: 'star', x: 0.4, depth: 0.75, flip: false },
  ],
  scene: 'reef',
  sand: 'gold',
  light: 'auto',
  home: true,
  at: 0,
}

const oneOf = <T extends string>(v: unknown, list: { id: T }[], fallback: T): T =>
  list.some((x) => x.id === v) ? (v as T) : fallback
const LIGHTS: { id: LightId }[] = [{ id: 'auto' }, { id: 'day' }, { id: 'night' }]
const whole = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : 0)
const part = (v: unknown, fallback: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : fallback)
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 40

/** Known items with ids of their own, up to `max` */
function items<T extends { id: string }>(raw: unknown, max: number, read: (r: Record<string, unknown>, id: string) => T | null): T[] {
  const out = new Map<string, T>()
  for (const r of Array.isArray(raw) ? raw : []) {
    if (!r || typeof r !== 'object' || !isId(r.id) || out.has(r.id) || out.size >= max) continue
    const item = read(r, r.id)
    if (item) out.set(item.id, item)
  }
  return [...out.values()]
}

export function parseAquarium(raw: unknown): AquariumDoc {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return DEFAULT_AQUARIUM
  const r = raw as Record<string, unknown>
  return {
    fish: items(r.fish, MAX_FISH, (f, id): Fish | null => {
      const kind = FISH_KINDS.find((k) => k.id === f.kind)
      if (!kind) return null
      return {
        id, kind: kind.id,
        color: Math.min(whole(f.color), kind.colors.length - 1),
        name: typeof f.name === 'string' ? f.name.slice(0, MAX_FISH_NAME) : '',
        fedDays: whole(f.fedDays), fedAt: whole(f.fedAt),
      }
    }),
    decor: items(r.decor, MAX_DECOR, (d, id): Decor | null => {
      const kind = DECOR_KINDS.find((k) => k.id === d.kind)
      return kind ? { id, kind: kind.id, x: part(d.x, 0.5), depth: part(d.depth, 0.3), flip: d.flip === true } : null
    }),
    scene: oneOf(r.scene, SCENES, 'reef'),
    sand: oneOf(r.sand, SANDS, 'gold'),
    light: oneOf(r.light, LIGHTS, 'auto'),
    home: r.home !== false,
    at: whole(r.at),
  }
}

/**
 * The same tank on two devices: the one arranged last is the tank, and every fish keeps its latest
 * meal. A device that has not seen the tank yet (at 0) can be fed without undoing it.
 */
export function mergeAquarium(local: AquariumDoc, remote: AquariumDoc): AquariumDoc {
  const [tank, other] = local.at > remote.at ? [local, remote] : [remote, local]
  const meals = new Map(other.fish.map((f) => [f.id, f]))
  return {
    ...tank,
    fish: tank.fish.map((f) => {
      const o = meals.get(f.id)
      return o && o.kind === f.kind ? { ...f, fedDays: Math.max(f.fedDays, o.fedDays), fedAt: Math.max(f.fedAt, o.fedAt) } : f
    }),
  }
}

/** A change made by hand */
export const arrange = (doc: AquariumDoc, patch: Partial<Omit<AquariumDoc, 'at'>>, now = Date.now()): AquariumDoc =>
  ({ ...doc, ...patch, at: Math.max(now, doc.at + 1) })

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString()

/** A fish has eaten. The first meal of a day makes it grow; bites close together are one meal. */
export function fed(doc: AquariumDoc, id: string, now = Date.now()): AquariumDoc {
  const fish = doc.fish.find((f) => f.id === id)
  if (!fish || now - fish.fedAt < 10 * 60_000) return doc
  const fedDays = fish.fedAt && sameDay(fish.fedAt, now) ? fish.fedDays : fish.fedDays + 1
  return { ...doc, fish: doc.fish.map((f) => (f.id === id ? { ...f, fedDays, fedAt: now } : f)) }
}

export const isHungry = (f: Fish, now = Date.now()) => now - f.fedAt >= HUNGRY_MS

/** Drawn size: a little one to begin with, full grown after ten days of meals */
export const fishSize = (f: Fish) => 1 + 0.38 * Math.min(1, f.fedDays / GROWN_DAYS)

export const kindLabel = (kind: FishKind) => FISH_KINDS.find((k) => k.id === kind)!.label
export const fishName = (f: Fish) => f.name.trim() || kindLabel(f.kind)

/** Bedtime follows the clock unless the lamp is set by hand. It comes hours after dark (daylight.ts), so there is an evening to play in. */
export const isNight = (light: LightId, hour: number) => (light === 'auto' ? hour >= 22 || hour < 5 : light === 'night')

/** One line under the tank on the home screen */
export function tankLine(doc: AquariumDoc, now = Date.now()): string {
  if (doc.fish.length === 0) return 'ตู้ยังว่าง เลือกปลามาเลี้ยงได้เลย'
  const hungry = doc.fish.filter((f) => isHungry(f, now))
  if (hungry.length === 0) return doc.fish.length === 1 ? `${fishName(doc.fish[0])}อิ่มแล้ว` : 'อิ่มกันทุกตัวแล้ว'
  if (hungry.length > 2) return `${fishName(hungry[0])}กับเพื่อนอีก ${hungry.length - 1} ตัวหิวแล้ว`
  return `${hungry.map(fishName).join('กับ')}หิวแล้ว`
}
