/**
 * "ข้อความจากแฟน": a caring voice on top of the usual texts — greetings, shift messages, self-care
 * hints and a daily note — for the account it is turned on in. A personal document (user_docs
 * 'sweet'), so other members, who see the same shared data, never see it.
 */

import type { TipKind } from './weather'

export const SWEET_STORAGE_KEY = 'nurse-bookshelf-sweet'
export const SWEET_DOC_KEY = 'sweet'
/** Window event: open the settings (from the menu) */
export const SWEET_SETTINGS_EVENT = 'nurse-sweet-settings'

export interface SweetDoc {
  on: boolean
  /** What the messages call her */
  name: string
  /** How the note is signed */
  from: string
  /** His own message, shown instead of the day's note */
  note: string
}

export const DEFAULT_SWEET: SweetDoc = { on: false, name: 'สมาย', from: 'แฟน', note: '' }

const str = (v: unknown, max: number, fallback: string) =>
  typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : fallback

export function parseSweet(raw: unknown): SweetDoc {
  if (!raw || typeof raw !== 'object') return DEFAULT_SWEET
  const r = raw as Record<string, unknown>
  return {
    on: r.on === true,
    name: str(r.name, 30, DEFAULT_SWEET.name),
    from: str(r.from, 30, DEFAULT_SWEET.from),
    note: typeof r.note === 'string' ? r.note.trim().slice(0, 280) : '',
  }
}

/** Read straight from the device (the lock screen sits outside the app) */
export function readSweetLocal(): SweetDoc {
  try {
    return parseSweet(JSON.parse(localStorage.getItem(SWEET_STORAGE_KEY) ?? 'null'))
  } catch {
    return DEFAULT_SWEET
  }
}

/** Same pick all day, a different one tomorrow */
export function pickDaily<T>(list: T[], seed: string): T {
  let h = 0
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return list[h % list.length]
}

const dateSeed = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`

// ── Home screen ───────────────────────────────────────────────────────────────

export function sweetGreeting(hour: number, name: string): string {
  const n = name ? ` ${name}` : ''
  if (hour < 5) return `ดึกแล้วนะ${n}`
  if (hour < 12) return `อรุณสวัสดิ์นะ${n}`
  if (hour < 17) return `สวัสดีตอนบ่ายนะ${n}`
  if (hour >= 21) return `ค่ำแล้วนะ${n}`
  return `เย็นแล้วนะ${n}`
}

const SUB_BY_TIME: { until: number; lines: string[] }[] = [
  {
    until: 5,
    lines: [
      'ยังไม่นอนอีกเหรอ 🥺 ถ้าไม่ได้อยู่เวร อ่านอีกนิดแล้วรีบไปนอนนะ',
      'ดึกมากแล้ว พักสายตาหน่อยนะ สุขภาพสำคัญกว่าทุกอย่างเลย 🌙',
      'ถ้าอยู่เวรดึก ง่วงเมื่อไหร่ลุกเดินยืดตัวนะ เป็นกำลังใจให้อยู่ตรงนี้ ✨',
    ],
  },
  {
    until: 11,
    lines: [
      'กินข้าวเช้าหรือยัง 🍳 วันนี้อย่าข้ามมื้อนะ',
      'ตื่นมาดื่มน้ำสักแก้วก่อนนะ 💧 แล้ววันนี้จะเป็นวันที่ดี',
      'ขอให้วันนี้ราบรื่น ยิ้มเยอะ ๆ นะ 😊',
    ],
  },
  {
    until: 14,
    lines: [
      'ได้กินข้าวเที่ยงหรือยัง 🍱 ยุ่งแค่ไหนก็กินให้ตรงเวลานะ',
      'ยืนมาทั้งเช้าแล้ว ได้นั่งพักเมื่อไหร่นั่งเลยนะ 🦶',
      'จิบน้ำบ้างหรือยัง 💧 อย่ารอให้คอแห้งนะ',
    ],
  },
  {
    until: 18,
    lines: [
      'บ่ายแล้ว เหนื่อยไหม 🫶 ดื่มน้ำ ยืดหลังหน่อยนะ',
      'อีกนิดเดียวก็เย็นแล้ว เป็นกำลังใจให้นะ 💪',
      'หิวหรือเปล่า หาขนมรองท้องหน่อยนะ 🍪',
    ],
  },
  {
    until: 22,
    lines: [
      'วันนี้เหนื่อยไหม 🫶 เก่งมากแล้วนะ',
      'อาบน้ำอุ่น ๆ แล้วพักผ่อนนะ 🛁',
      'กินข้าวเย็นหรือยัง อย่าปล่อยท้องว่างนะ 🍲',
    ],
  },
  {
    until: 24,
    lines: [
      'ถ้ายังอยู่เวร เป็นกำลังใจให้นะ ถ้าถึงบ้านแล้วก็รีบพักน้า 🌙',
      'วันนี้เก่งมากแล้ว ได้พักเมื่อไหร่รีบนอนนะ ฝันดี 😴',
      'ทบทวนพอแล้ว ไปพักเถอะ เก่งมากแล้ววันนี้ 💤',
    ],
  },
]

export function sweetSub(now: Date): string {
  const hour = now.getHours()
  const slot = SUB_BY_TIME.find((s) => hour < s.until) ?? SUB_BY_TIME[SUB_BY_TIME.length - 1]
  return pickDaily(slot.lines, dateSeed(now))
}

/** The day's note from him (or his own message) */
const NOTES = [
  'ขอบคุณที่ดูแลคนอื่นทุกวันนะ แต่วันนี้อย่าลืมดูแลตัวเองด้วย',
  'เหนื่อยเมื่อไหร่ โทรหาได้เสมอนะ อยู่ตรงนี้เสมอ',
  'ภูมิใจในตัวเธอมากเลยนะ รู้ไหม',
  'ดื่มน้ำให้พอ กินข้าวครบมื้อ นอนให้พอ… สัญญานะ 🤙',
  'ใช้มือดูแลคนไข้ทั้งวัน ล้างมือบ่อย อย่าลืมทาครีมทามือด้วยนะ 🧴',
  'วันไหนแย่ ๆ จำไว้ว่ามีคนเป็นห่วงอยู่ตรงนี้เสมอ',
  'ยืนทั้งวันเป็นห่วงขามากเลย กลับถึงบ้านยกขาสูงพักหน่อยนะ',
  'ไม่ต้องเก่งทุกวันก็ได้ แค่ดูแลตัวเองดี ๆ ก็พอแล้ว',
  'กินผักผลไม้บ้างนะ ไม่ใช่กาแฟอย่างเดียว ☕️❌',
  'ถ้าปวดหลังปวดคอ ยืดเหยียดก่อนนอนนะ เดี๋ยวนวดให้ 💆‍♀️',
  'รักนะ ขอให้วันนี้ใจดีกับตัวเองเยอะ ๆ',
  'วันหยุดครั้งหน้าไปกินของอร่อยกันนะ 🍜',
]

export function sweetNote(doc: SweetDoc, now: Date): string {
  return doc.note || pickDaily(NOTES, `note-${dateSeed(now)}`)
}

// ── Shift card ────────────────────────────────────────────────────────────────

export type ShiftTheme = 'morning' | 'afternoon' | 'night' | 'long' | 'done' | 'off' | 'sick'

const SHIFT_LINES: Record<ShiftTheme, string[]> = {
  morning: [
    'เวรเช้าสู้ ๆ นะ{n} ☀️ กินข้าวเช้าก่อนขึ้นเวรด้วยน้า',
    'ตื่นเช้าเก่งมากเลย 🥱 ระหว่างเวรดื่มน้ำเยอะ ๆ นะ',
    'ขอให้เวรเช้าวันนี้ราบรื่น คนไข้น่ารัก 🌼 เป็นกำลังใจให้นะ',
  ],
  afternoon: [
    'เวรบ่ายสู้ ๆ นะ{n} 🌇 กินข้าวก่อนขึ้นเวรด้วย',
    'ลงเวรดึก ๆ กลับบ้านดี ๆ นะ ถึงแล้วบอกด้วย 🏠',
    'เก็บแรงไว้ ช่วงเย็นยุ่งแน่ เป็นกำลังใจให้นะ 💪',
  ],
  night: [
    'คืนนี้เวรดึก งีบก่อนขึ้นเวรนะ{n} 🌙',
    'ขอให้คืนนี้เงียบสงบ ง่วงเมื่อไหร่ลุกเดินยืดตัวนะ ✨',
    'กินมื้อดึกด้วยนะ แต่เบา ๆ พอ 🦉 คิดถึงนะ',
  ],
  long: [
    'วันนี้เวรยาวมาก เป็นห่วงนะ{n} 🥺 แวะกินข้าว ดื่มน้ำด้วย',
    'ต่อเวรวันนี้เหนื่อยแน่ ๆ แต่ทำได้อยู่แล้ว 💪 ลงเวรแล้วรีบพักนะ',
  ],
  done: [
    'ลงเวรแล้ว เก่งที่สุดเลย 💖 กลับบ้านดี ๆ แล้วพักเยอะ ๆ นะ',
    'ดูแลคนไข้มาทั้งวัน ตอนนี้ถึงเวลาดูแลตัวเองแล้วนะ{n} 🛁',
  ],
  off: [
    'วันหยุดทั้งที นอนให้อิ่มเลยนะ{n} 😴',
    'วันนี้ไม่มีเวร ไปทำอะไรที่ชอบเถอะ 🍰',
    'พักให้เต็มที่ ไม่ต้องคิดเรื่องงานนะ 🌿',
  ],
  sick: ['ไม่สบายเหรอ{n} 🥺 พักเยอะ ๆ ดื่มน้ำอุ่น กินยาให้ตรงเวลานะ เป็นห่วงมาก'],
}

export function sweetShiftLine(theme: ShiftTheme, name: string, seed: string): string {
  return pickDaily(SHIFT_LINES[theme], seed).replace('{n}', name ? ` ${name}` : '')
}

// ── Self-care hints (utils/wellbeing.ts) ──────────────────────────────────────

export const SWEET_CARE = {
  afterNightWork: 'ลงเวรดึกแล้ว งีบก่อนขึ้นเวรถัดไปนะ ปิดม่าน ปิดเสียงโทรศัพท์ เดี๋ยวไม่กวน 🤫',
  afterNightOff: 'ลงเวรดึกแล้ว นอนยาว ๆ ได้เลย ปิดม่านให้มืด เลี่ยงกาแฟ ตื่นมาค่อยคุยกันนะ 😴',
  nightTonight: 'คืนนี้มีเวรดึก บ่ายนี้งีบสักชั่วโมงสองชั่วโมงนะ แล้วกินมื้อหลักก่อนไป',
  stretch: (h: number) => `วันนี้ทำงานติดกันยาว ${h} ชั่วโมง เป็นห่วงนะ พกน้ำ พกขนม ได้นั่งเมื่อไหร่นั่งเลย`,
  streak: (d: number) => `ทำงานมา ${d} วันติดแล้ว ไม่ได้พักเลย เป็นห่วงจริง ๆ นะ 🥺 นอนให้พอด้วย`,
  week: (h: number) => `7 วันข้างหน้ามีเวร ${h} ชั่วโมง หนักมาก ช่วงว่างระหว่างเวรนอนให้ได้มากที่สุดนะ`,
}

// ── Riding to and from shifts (weather card) ──────────────────────────────────

const SWEET_RIDE: Record<TipKind, string> = {
  storm: 'ฝนฟ้าคะนองช่วงที่ต้องขี่รถเลย เป็นห่วงมาก 🥺 รอให้ฝนซาก่อนนะ{n} ไม่ต้องรีบ',
  heavy: 'ฝนหนักมาก ขี่ช้า ๆ เปิดไฟด้วยนะ{n} ถึงแล้วบอกด้วยน้า 🌧️',
  rain: 'ฝนน่าจะตกนะ{n} ใส่เสื้อกันฝน ขี่ช้า ๆ ถึงแล้วบอกด้วยน้า 🧥',
  maybe: 'อาจมีฝน พกเสื้อกันฝนไปด้วยนะ เดี๋ยวเปียกแล้วไม่สบาย ☂️',
  wet: 'ฝนเพิ่งหยุด ถนนยังลื่นอยู่ ขี่ระวัง ๆ นะ{n} 💦',
  wind: 'ลมแรงมาก จับแฮนด์ดี ๆ ขี่ระวังนะ{n} 💨',
  fog: 'หมอกลง มองไม่ค่อยเห็น ขี่ช้า ๆ เปิดไฟด้วยนะ{n} 🌫️',
  smog: 'ฝุ่นเยอะมาก ใส่หน้ากาก N95 ด้วยนะ{n} เป็นห่วงปอด 😷',
  dust: 'ฝุ่นเยอะ ใส่หน้ากากก่อนขี่นะ{n} 😷',
  sun: 'แดดแรงมาก ทากันแดดด้วยนะ{n} เดี๋ยวผิวไหม้ 🧴',
  hot: 'ร้อนมาก ดื่มน้ำก่อนออกนะ{n} อย่าให้ตัวเองขาดน้ำ 🥵',
  cold: 'อากาศเย็นนะ ใส่เสื้อหนา ๆ ก่อนขี่ เดี๋ยวไม่สบาย 🧣',
  sleepy: 'ลงเวรมาเหนื่อย ๆ ถ้าง่วงอย่าฝืนขี่นะ{n} พักก่อน ถึงบ้านแล้วบอกด้วย 😴',
  late: 'กลับดึกแล้ว ขี่ระวัง ๆ นะ{n} ถึงบ้านแล้วบอกด้วยน้า 🌃',
  clear: 'อากาศดี ขี่ช้า ๆ ปลอดภัยนะ{n} ถึงแล้วบอกด้วย 🛵💕',
}

export function sweetRideLine(kind: TipKind, name: string): string {
  return SWEET_RIDE[kind].replace('{n}', name ? ` ${name}` : '')
}
