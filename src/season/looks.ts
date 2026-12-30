import { sunAt, type Spot } from '../utils/daylight'
import { daysBetween, type LookId, type Occasion, type OccasionId } from './calendar'

/** The words and colours of each look. The pictures are painted in scenes.ts, loaded only when one is on screen. */

// ── Light ──────────────────────────────────────────────────────────────────

export type Phase = 'dawn' | 'day' | 'dusk' | 'night'

/** Where the sun is over a place: dawn and dusk last about an hour and a half around sunrise and sunset */
export function phaseAt(now: Date, spot: Spot): Phase {
  const { height, side } = sunAt(now.getTime(), spot)
  return height < -9 ? 'night' : height > 12.5 ? 'day' : side < 0 ? 'dawn' : 'dusk'
}

export type Mood = 'clear' | 'mist' | 'warm' | 'monsoon'
/** Top of the sky, behind the end of the words, at the horizon; and the colour of words on it */
export interface Sky { top: string; mid: string; low: string; ink: string }

const DARK_INK = '#16273d'
const LIGHT_INK = '#ffffff'
const sky = (top: string, mid: string, low: string, ink: string): Sky => ({ top, mid, low, ink })

/** In dark mode the day and the dawn are deeper, so the picture doesn't glare; the evening and night are the same */
const SKIES: Record<Mood, Record<Phase | 'deepDawn' | 'deepDay', Sky>> = {
  clear: {
    dawn: sky('#b4c9ea', '#f2d3d4', '#ffe2b6', DARK_INK),
    day: sky('#86c9f2', '#c0e5f8', '#f1f9f1', DARK_INK),
    dusk: sky('#33326b', '#9c4c78', '#ffb06a', LIGHT_INK),
    night: sky('#0a1431', '#1a2a59', '#3b568f', LIGHT_INK),
    deepDawn: sky('#36437a', '#7c5a86', '#eeb08f', LIGHT_INK),
    deepDay: sky('#1c598e', '#2d739f', '#8fc4d8', LIGHT_INK),
  },
  mist: {
    dawn: sky('#bfc8e6', '#f1d2d8', '#ffe5c6', DARK_INK),
    day: sky('#a4cdec', '#d5e8f3', '#f8f1ec', DARK_INK),
    dusk: sky('#383467', '#92507c', '#f8ad8b', LIGHT_INK),
    night: sky('#0c1535', '#212f5e', '#5266a0', LIGHT_INK),
    deepDawn: sky('#3a4478', '#795b88', '#e9b3a0', LIGHT_INK),
    deepDay: sky('#285685', '#416e95', '#a9c4d4', LIGHT_INK),
  },
  warm: {
    dawn: sky('#c4c0e4', '#ffd0bf', '#ffe3a2', DARK_INK),
    day: sky('#79c6f1', '#bce4f2', '#fff4cf', DARK_INK),
    dusk: sky('#432f69', '#ab4961', '#ffb65c', LIGHT_INK),
    night: sky('#0d1133', '#24275a', '#5a558f', LIGHT_INK),
    deepDawn: sky('#41417c', '#8a5a80', '#f2b277', LIGHT_INK),
    deepDay: sky('#1a5f92', '#2f769b', '#c5cf9f', LIGHT_INK),
  },
  monsoon: {
    dawn: sky('#afbecc', '#dccfcd', '#f0dcc3', DARK_INK),
    day: sky('#9db8c9', '#c8d9df', '#e8eee6', DARK_INK),
    dusk: sky('#313858', '#6a5676', '#d99c84', LIGHT_INK),
    night: sky('#0b1424', '#1b2a41', '#41576f', LIGHT_INK),
    deepDawn: sky('#38445c', '#665a70', '#c9a692', LIGHT_INK),
    deepDay: sky('#314e5e', '#4a6774', '#a3b8ba', LIGHT_INK),
  },
}

export const skyOf = (mood: Mood, phase: Phase, dark: boolean): Sky =>
  SKIES[mood][dark && phase === 'dawn' ? 'deepDawn' : dark && phase === 'day' ? 'deepDay' : phase]

// ── Colour ─────────────────────────────────────────────────────────────────

/** An OKLCH colour as hex, so lightness means the same for every hue; chroma gives way if the screen has no such colour */
export function oklch(l: number, c: number, h: number): string {
  for (let chroma = c; ; chroma -= 0.004) {
    const a = chroma * Math.cos((h * Math.PI) / 180), b = chroma * Math.sin((h * Math.PI) / 180)
    const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
    const lin = [
      4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
      -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
      -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
    ]
    if (chroma > 0 && lin.some((v) => v < -0.0005 || v > 1.0005)) continue
    return `#${lin.map((v) => {
      const s = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055
      return Math.round(Math.min(1, Math.max(0, s)) * 255).toString(16).padStart(2, '0')
    }).join('')}`
  }
}

/** The app's accent in a look's hue, at the same lightness as its own rose */
export function accentOf(hue: number, chroma: number, dark: boolean): Record<string, string> {
  return dark
    ? {
        '--accent': oklch(0.745, chroma * 0.85, hue),
        '--accent-dark': oklch(0.7, chroma * 0.95, hue),
        '--accent-soft': oklch(0.3, chroma * 0.3, hue),
        '--brand': oklch(0.53, chroma, hue),
        '--brand-light': oklch(0.62, chroma, hue),
      }
    : {
        '--accent': oklch(0.61, chroma, hue),
        '--accent-dark': oklch(0.52, chroma, hue),
        '--accent-soft': oklch(0.955, chroma * 0.17, hue),
        '--brand': oklch(0.53, chroma, hue),
        '--brand-light': oklch(0.62, chroma, hue),
      }
}

// ── The looks ──────────────────────────────────────────────────────────────

export interface Look {
  name: string
  /** Under the name in the list */
  about: string
  emoji: string
  /** The line under the greeting while it is worn */
  line: string
  mood: Mood
  hue: number
  chroma: number
}

export const LOOKS: Record<LookId, Look> = {
  newyear: { name: 'ปีใหม่', about: 'พลุริมแม่น้ำ', emoji: '🎆', line: 'ส่งท้ายปีเก่า ต้อนรับปีใหม่ด้วยกัน', mood: 'clear', hue: 282, chroma: 0.14 },
  children: { name: 'วันเด็ก', about: 'ว่าวกับลูกโป่งกลางทุ่ง', emoji: '🪁', line: 'วันนี้ขอเป็นเด็กสักวัน', mood: 'clear', hue: 240, chroma: 0.13 },
  cny: { name: 'ตรุษจีน', about: 'โคมแดงและดอกเหมย', emoji: '🧧', line: 'ซินเจียยู่อี่ ซินนี้ฮวดไช้', mood: 'warm', hue: 25, chroma: 0.17 },
  valentine: { name: 'วาเลนไทน์', about: 'กุหลาบและลูกโป่งหัวใจ', emoji: '💝', line: 'ขอให้วันนี้มีแต่เรื่องอบอุ่นใจ', mood: 'warm', hue: 6, chroma: 0.165 },
  makha: { name: 'มาฆบูชา', about: 'เวียนเทียนคืนเพ็ญเดือนสาม', emoji: '🪷', line: 'ขอให้ใจสงบและปลอดโปร่งทั้งวัน', mood: 'warm', hue: 62, chroma: 0.115 },
  songkran: { name: 'สงกรานต์', about: 'เจดีย์ทรายและขันน้ำลอยดอกไม้', emoji: '💦', line: 'สุขสันต์วันปีใหม่ไทย ชุ่มฉ่ำทั้งวัน', mood: 'warm', hue: 225, chroma: 0.12 },
  nurse: { name: 'วันพยาบาล', about: 'ดอกปีบหน้าโรงพยาบาล', emoji: '🤍', line: 'ขอบคุณที่ดูแลทุกคนนะ วันนี้เป็นวันของเธอ', mood: 'clear', hue: 192, chroma: 0.1 },
  visakha: { name: 'วิสาขบูชา', about: 'ดอกบัวและพระจันทร์เต็มดวง', emoji: '🪷', line: 'ขอให้ใจสงบและปลอดโปร่งทั้งวัน', mood: 'clear', hue: 350, chroma: 0.13 },
  phansa: { name: 'เข้าพรรษา', about: 'เทียนพรรษากลางทุ่งเขียว', emoji: '🕯️', line: 'ขอให้ใจสงบและปลอดโปร่งทั้งวัน', mood: 'monsoon', hue: 68, chroma: 0.12 },
  mother: { name: 'วันแม่', about: 'ดอกมะลิ', emoji: '🤍', line: 'อย่าลืมโทรหาแม่นะ', mood: 'clear', hue: 250, chroma: 0.13 },
  moon: { name: 'ไหว้พระจันทร์', about: 'กระต่ายกับพระจันทร์เต็มดวง', emoji: '🥮', line: 'คืนนี้พระจันทร์สวย แหงนมองสักหน่อยนะ', mood: 'clear', hue: 275, chroma: 0.12 },
  okphansa: { name: 'ออกพรรษา', about: 'ไหลเรือไฟริมโขง', emoji: '🛶', line: 'ขอให้ใจสงบและปลอดโปร่งทั้งวัน', mood: 'clear', hue: 55, chroma: 0.13 },
  halloween: { name: 'ฮาโลวีน', about: 'ฟักทองกับค้างคาว', emoji: '🎃', line: 'เวรนี้ขอให้เจอแต่ผีใจดี', mood: 'warm', hue: 48, chroma: 0.15 },
  krathong: { name: 'ลอยกระทง', about: 'กระทงและโคมลอยคืนเพ็ญ', emoji: '🪔', line: 'ลอยเรื่องหนัก ๆ ไปกับสายน้ำ', mood: 'clear', hue: 168, chroma: 0.105 },
  father: { name: 'วันพ่อ', about: 'ดอกพุทธรักษา', emoji: '💛', line: 'อย่าลืมโทรหาพ่อนะ', mood: 'mist', hue: 78, chroma: 0.125 },
  christmas: { name: 'คริสต์มาส', about: 'ต้นคริสต์มาสและไฟประดับ', emoji: '🎄', line: 'ขอให้ช่วงปลายปีนี้อบอุ่นใจ', mood: 'mist', hue: 152, chroma: 0.12 },

  sakura: { name: 'นางพญาเสือโคร่ง', about: 'ซากุระเมืองไทยบนดอย', emoji: '🌸', line: 'นางพญาเสือโคร่งกำลังบานบนดอย', mood: 'mist', hue: 358, chroma: 0.135 },
  trumpet: { name: 'ชมพูพันธุ์ทิพย์', about: 'ดอกร่วงเต็มทางเดิน', emoji: '🌸', line: 'ชมพูพันธุ์ทิพย์กำลังบาน', mood: 'warm', hue: 340, chroma: 0.13 },
  ratcha: { name: 'ราชพฤกษ์', about: 'ดอกคูนเหลืองรับหน้าร้อน', emoji: '💛', line: 'ดอกคูนบานแล้ว ดื่มน้ำเยอะ ๆ นะ', mood: 'warm', hue: 80, chroma: 0.13 },
  flame: { name: 'หางนกยูง', about: 'แดงส้มทั้งต้นก่อนฝนมา', emoji: '🌺', line: 'หางนกยูงบานแดงทั้งต้น ฝนใกล้มาแล้ว', mood: 'warm', hue: 34, chroma: 0.16 },
  rice: { name: 'นาเขียว', about: 'ต้นกล้าต้นหน้าฝน', emoji: '🌾', line: 'นาเริ่มเขียวแล้ว พกร่มไว้หน่อยนะ', mood: 'monsoon', hue: 146, chroma: 0.12 },
  krachiao: { name: 'ทุ่งดอกกระเจียว', about: 'บานกลางหน้าฝน', emoji: '🌷', line: 'ดอกกระเจียวบานเต็มทุ่งแล้ว', mood: 'monsoon', hue: 332, chroma: 0.135 },
  lotus: { name: 'บึงบัวแดง', about: 'น้ำเต็มบึงปลายหน้าฝน', emoji: '🪷', line: 'บัวแดงบานเต็มบึงแล้ว', mood: 'monsoon', hue: 354, chroma: 0.13 },
  goldrice: { name: 'รวงข้าวสีทอง', about: 'ลมหนาวแรกเหนือทุ่งนา', emoji: '🌾', line: 'ข้าวออกรวงแล้ว ลมหนาวใกล้มา', mood: 'warm', hue: 72, chroma: 0.12 },
  buatong: { name: 'ทุ่งบัวตอง', about: 'เหลืองทั้งดอยแม่อูคอ', emoji: '🌼', line: 'บัวตองบานเหลืองทั้งดอยแล้ว', mood: 'mist', hue: 84, chroma: 0.13 },
  sunflower: { name: 'ทุ่งทานตะวัน', about: 'รับลมหนาวปลายปี', emoji: '🌻', line: 'ทานตะวันบานรับลมหนาวแล้ว', mood: 'mist', hue: 70, chroma: 0.13 },

  birthday: { name: 'วันเกิด', about: 'เค้กกับลูกโป่งในสวน', emoji: '🎂', line: '', mood: 'warm', hue: 352, chroma: 0.155 },
  anniversary: { name: 'วันครบรอบ', about: 'ซุ้มกุหลาบริมน้ำ', emoji: '💞', line: '', mood: 'warm', hue: 14, chroma: 0.16 },
  ourday: { name: 'วันพิเศษอื่น', about: 'บอลลูนเหนือทุ่งดอกไม้', emoji: '🎈', line: '', mood: 'clear', hue: 232, chroma: 0.13 },
}

/** The air of a look: grey while it really rains, whatever the season */
export const moodOf = (look: LookId, wet: boolean): Mood => wet ? 'monsoon' : LOOKS[look].mood

/** The hour each looks best, for the small pictures in the list; by day where not given */
export const SHOWN_AT: Partial<Record<LookId, Phase>> = {
  newyear: 'night', cny: 'dusk', makha: 'night', visakha: 'dusk', phansa: 'dusk', moon: 'night', okphansa: 'night',
  halloween: 'dusk', krathong: 'night', christmas: 'night', sakura: 'dawn', goldrice: 'dusk', anniversary: 'dusk',
}

const OCCASION_NAMES: Partial<Record<OccasionId, string>> = { nurseIntl: 'วันพยาบาลสากล', nurseThai: 'วันพยาบาลแห่งชาติ' }
export const occasionName = (o: Occasion) => OCCASION_NAMES[o.id] ?? LOOKS[o.look].name

/** "ปีใหม่ · อีก 2 วัน" */
export function whenLabel(o: Occasion, now: Date): string {
  const until = daysBetween(now, o.day)
  const name = occasionName(o)
  if (until > 1) return `${name} อีก ${until} วัน`
  if (until === 1) return `พรุ่งนี้${name}`
  if (o.id === 'phansa') return until === 0 ? 'วันอาสาฬหบูชา' : 'วันเข้าพรรษา'
  return o.id === 'newyear' ? `สวัสดีปีใหม่ ${o.day.getFullYear() + 543}` : name
}
