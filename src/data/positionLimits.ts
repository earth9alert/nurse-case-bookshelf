import type { PositionId } from './positionNames'
import type { SourceId } from './positions'

/**
 * Things that can be moved on the model to see where the danger begins. The numbers come from the
 * sources named; heights are measured on the model itself, which is 170 cm tall.
 */

/** Heights above the heart, in cm, measured on the model */
export interface Heights { calf: number; ear: number }

/** `over` only where a source names the number; where it gives a slope and no limit, `near` is the most */
export type Level = 'ok' | 'near' | 'over'

export interface Limit {
  label: string
  /** Asked above the slider */
  title: string
  stops: number[]
  /** The stop shown first */
  start: number
  /** What the number means at a stop */
  read: (v: number, h: Heights) => { level: Level; text: string }
  from: SourceId[]
}

const cm = (n: number) => Math.round(Math.abs(n))
/** Each 2.5 cm above the heart takes 2 mmHg from the pressure at the calf */
export const calfLoss = (above: number) => Math.round((Math.max(0, above) / 2.5) * 2)
/** Each 1 cm above the heart takes about 0.77 mmHg from the pressure at the brain */
export const brainLoss = (above: number) => Math.round(Math.max(0, above) * 0.77)

const calf = (h: Heights) => (h.calf <= 2
  ? 'น่องอยู่ราวระดับหัวใจหรือต่ำกว่า'
  : `น่องสูงกว่าหัวใจราว ${cm(h.calf)} ซม. ความดันเลือดที่น่องลดลงราว ${calfLoss(h.calf)} mmHg`)

export const POSITION_LIMITS: Partial<Record<PositionId, Limit>> = {
  supine: {
    label: 'กางแขน', title: 'กางแขนได้แค่ไหน', stops: [60, 75, 90, 105, 120], start: 75, from: ['aorn', 'asa'],
    read: (v) => (v < 90
      ? { level: 'ok', text: 'ไม่เกิน 90° อยู่ในช่วงที่แนะนำ' }
      : v === 90
        ? { level: 'near', text: 'ถึงขีดที่แนะนำแล้ว ถ้าตัวเลื่อนลง แขนจะกางเกิน 90° ทันที' }
        : { level: 'over', text: 'เกิน 90° เส้นประสาท brachial plexus ถูกยืด ให้หุบแขนลง' }),
  },
  trendelenburg: {
    label: 'หัวต่ำ', title: 'เอียงหัวต่ำแค่ไหนถึงเรียกว่าชัน', stops: [0, 10, 20, 30, 45], start: 20, from: ['upstate'],
    read: (v) => (v === 0
      ? { level: 'ok', text: 'แนวราบ' }
      : v < 30
        ? { level: 'near', text: 'ยังไม่ถึงช่วงที่เรียกว่าชัน แต่ยิ่งนานยิ่งเสี่ยง เอียงเท่าที่ต้องใช้' }
        : { level: 'over', text: '30–45° ถือว่าชัน เสี่ยงมากขึ้นทั้งเรื่องหายใจ ความดันลูกตา และตัวเลื่อน' }),
  },
  lithotomy: {
    label: 'งอสะโพก', title: 'ยกขาสูงแล้วเลือดไปถึงน่องแค่ไหน', stops: [30, 45, 60, 80, 100], start: 80, from: ['bjs', 'aorn'],
    read: (v, h) => ({ level: h.calf <= 2 ? 'ok' : 'near', text: `${calf(h)}${v > 90 ? ' งอสะโพกมากขนาดนี้ ดูให้เข่างอตาม เส้นประสาทหลังต้นขาจะได้ไม่ตึง' : ''}` }),
  },
  lloyd: {
    label: 'หัวต่ำ', title: 'เอียงหัวต่ำแล้วขาสูงกว่าหัวใจแค่ไหน', stops: [0, 7, 14, 21, 28], start: 14, from: ['bjs'],
    read: (_v, h) => ({ level: h.calf <= 2 ? 'ok' : 'near', text: `${calf(h)}${h.calf > 2 ? ' เริ่มจับเวลา ไม่เกิน 4 ชั่วโมงติดกัน' : ''}` }),
  },
  sitting: {
    label: 'ยกหลัง', title: 'ยกหลังเตียงแล้วความดันที่สมองต่างจากหัวใจแค่ไหน', stops: [20, 35, 50, 65, 80], start: 50, from: ['nysora'],
    read: (_v, h) => ({
      level: h.ear <= 5 ? 'ok' : 'near',
      text: `หูสูงกว่าหัวใจราว ${cm(h.ear)} ซม. ความดันที่สมองต่ำกว่าที่ระดับหัวใจราว ${brainLoss(h.ear)} mmHg`,
    }),
  },
  cesarean: {
    label: 'เอียงซ้าย', title: 'เอียงซ้ายได้แค่ไหน', stops: [0, 5, 10, 15, 20], start: 15, from: ['nhs'],
    read: (v) => (v === 0
      ? { level: 'near', text: 'ราบ มดลูกกดหลอดเลือดใหญ่ได้เต็มที่' }
      : v <= 15
        ? { level: 'ok', text: 'ไม่เกิน 15° อยู่ในช่วงที่ใช้ วิสัญญีเป็นคนกำหนดมุม' }
        : { level: 'over', text: 'เกิน 15° เสี่ยงตัวเลื่อนตกเตียงมากขึ้น' }),
  },
}
