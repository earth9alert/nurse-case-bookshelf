import type { CSSProperties } from 'react'

export type ToolId =
  | 'count' | 'instruments' | 'surgeons' | 'license' | 'anatomy' | 'workout' | 'money' | 'year'
  | 'shifts' | 'weather' | 'report' | 'scope' | 'safety' | 'prep' | 'sutures' | 'experience' | 'handover' | 'aquarium' | 'positions' | 'sleep' | 'mayo'

/** Each tool's colour, taken from its picture: tints its tile, its page and its empty state */
export const TOOL_TONE: Record<ToolId, string> = {
  count: '#c9773d',
  instruments: '#5f7fa6',
  surgeons: '#2f9a76',
  license: '#6b5bd6',
  anatomy: '#d9566b',
  workout: '#ec7a2c',
  money: '#e0708f',
  year: '#9b59b6',
  shifts: '#d76d87',
  weather: '#3b8fd9',
  report: '#d64545',
  scope: '#17938f',
  safety: '#2b7a9e',
  prep: '#c2577f',
  sutures: '#a0569c',
  experience: '#b8862f',
  handover: '#4f8a3c',
  aquarium: '#1f86ab',
  positions: '#2c8496',
  sleep: '#4f58b8',
  mayo: '#23808f',
}

/** Sets --tool for one tool's tile or page */
export const toolStyle = (id: ToolId) => ({ '--tool': TOOL_TONE[id] }) as CSSProperties

export interface ToolInfo {
  /** Also the name of its page (View in App.tsx) */
  id: ToolId
  /** Short name under its picture */
  label: string
  /** Full name, for screen readers and search */
  name: string
  /** Other words it should be found by */
  words: string
}

/** The tools on the home screen, in the order they are shown */
export const HOME_TOOLS: ToolInfo[] = [
  { id: 'prep', label: 'เตรียมเคส', name: 'เตรียมเคสวันที่จะเข้า', words: 'prepare พรุ่งนี้ จัดของ' },
  { id: 'safety', label: 'เช็กลิสต์ผ่าตัด', name: 'เช็กลิสต์ผ่าตัดปลอดภัย WHO', words: 'checklist เช็คลิสต์ sign in time out sign out safety' },
  { id: 'handover', label: 'ส่งเวร', name: 'โน้ตส่งเวร', words: 'handover รับเวร งานค้าง' },
  { id: 'count', label: 'นับของ', name: 'นับของ', words: 'count gauze swab ผ้าซับ เข็ม เครื่องมือ' },
  { id: 'instruments', label: 'เซ็ตเครื่องมือ', name: 'เซ็ตเครื่องมือ', words: 'instrument set เซต ถาด tray' },
  { id: 'mayo', label: 'โต๊ะเครื่องมือ', name: 'โต๊ะเครื่องมือ 3 มิติ', words: 'mayo stand back table จัดโต๊ะ ส่งเครื่องมือ หยิบเครื่องมือ instrument scrub ทาย เกม ฝึก' },
  { id: 'surgeons', label: 'โน้ตหมอ', name: 'โน้ตหมอ', words: 'surgeon ศัลยแพทย์ ถุงมือ preference' },
  { id: 'sutures', label: 'ไหมและเข็ม', name: 'คู่มือไหมและเข็ม', words: 'suture needle ไหมเย็บ เบอร์ไหม' },
  { id: 'positions', label: 'จัดท่า', name: 'จัดท่าผู้ป่วย 3 มิติ', words: 'position positioning ท่าผ่าตัด นอนหงาย คว่ำ ตะแคง ขาหยั่ง จุดกดทับ pressure supine prone lateral lithotomy trendelenburg' },
  { id: 'experience', label: 'ประสบการณ์', name: 'สมุดบันทึกประสบการณ์', words: 'experience logbook จำนวนเคส' },
  { id: 'license', label: 'ใบประกอบ', name: 'ใบประกอบ / CNEU', words: 'license ใบอนุญาต หน่วยคะแนน ต่ออายุ' },
  { id: 'anatomy', label: 'กายวิภาค', name: 'กายวิภาค', words: 'anatomy ร่างกาย กระดูก กล้ามเนื้อ อวัยวะ' },
  { id: 'scope', label: 'ส่องกล้อง', name: 'ช่วยส่องกล้อง', words: 'colonoscopy scope จับเวลา boston bbps ลำไส้' },
  { id: 'workout', label: 'วิ่งลู่', name: 'วิ่งลู่', words: 'treadmill run workout ออกกำลังกาย ซ้อม' },
  { id: 'money', label: 'การเงิน', name: 'การเงิน', words: 'money เงินเดือน รายได้ ภาษี เงินเก็บ ค่าเวร' },
  { id: 'year', label: 'สรุปรายปี', name: 'สรุปรายปี', words: 'year ทั้งปี ชั่วโมง' },
]

/** Reached from a card on the home screen or from another page */
export const MORE_TOOLS: ToolInfo[] = [
  { id: 'shifts', label: 'ตารางเวร', name: 'ตารางเวร', words: 'roster shift ปฏิทิน เวรเช้า เวรบ่าย เวรดึก ot แจ้งเตือน' },
  { id: 'sleep', label: 'แผนนอน', name: 'แผนนอนรอบเวรดึก', words: 'sleep nap งีบ นอน หลับ เวรดึก กาแฟ เสียงฝน เสียงคลื่น เสียงกล่อมนอน' },
  { id: 'weather', label: 'อากาศ', name: 'พยากรณ์อากาศ', words: 'weather ฝน ฝุ่น pm2.5 แดด' },
  { id: 'aquarium', label: 'ตู้ปลา', name: 'ตู้ปลา', words: 'aquarium fish tank เลี้ยงปลา ให้อาหารปลา เกม เล่น พัก' },
  { id: 'report', label: 'ใบเบิก OT', name: 'ใบสรุปเบิก OT', words: 'report ค่าเวร เบิกเงิน พิมพ์' },
]
