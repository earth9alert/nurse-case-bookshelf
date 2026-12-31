import type { KnotId, Part, Scene } from '../knot3d/tying'

/**
 * What to say while the thread is tied. The moves come from the teaching pages below; the thread
 * itself is worked out by src/knot3d.
 */

export type KnotSourceId = 'bu' | 'bristol' | 'square' | 'granny' | 'security' | 'wayne'

export const KNOT_SOURCES: Record<KnotSourceId, { short: string; name: string; url: string }> = {
  bu: { short: 'Boston University', name: 'Boston University: Instrument tie', url: 'https://www.bumc.bu.edu/surgery/training/technical-training/instrument-tie/' },
  bristol: { short: 'Bristol', name: 'University of Bristol: Instrument tie (PDF)', url: 'https://www.bristol.ac.uk/media-library/sites/vetscience/documents/clinical-skills/Instrument%20Tie.pdf' },
  square: { short: 'USask Square knot', name: 'University of Saskatchewan: Square knot', url: 'https://wcvm.usask.ca/vsac205/Lab2/square-knot.php' },
  granny: { short: 'USask Granny knot', name: 'University of Saskatchewan: Granny knot', url: 'https://wcvm.usask.ca/vsac205/Lab2/granny-knot.php' },
  security: { short: 'USask Knot security', name: 'University of Saskatchewan: Knot security', url: 'https://wcvm.usask.ca/vsac205/Lab2/knot-security.php' },
  wayne: { short: 'Wayne State', name: 'Wayne State University: Knot tying (PDF)', url: 'https://wsusurgery.com/wp-content/uploads/2022/08/Knot-Tying-1.pdf' },
}

export interface KnotStep {
  title: string
  text: string
  sources: KnotSourceId[]
  /** Something to watch out for in this very step */
  warn?: boolean
  /** The parts of the film it is made of */
  parts: [throwNo: number, part: Part][]
}

export interface Knot { id: KnotId; name: string; thai: string; about: string; steps: KnotStep[] }

const place: KnotStep = {
  title: 'วางเครื่องมือไว้ระหว่างไหมสองปลาย', parts: [[0, 'start']], sources: ['bu', 'bristol'],
  text: 'ปลายสั้น (แดง) อยู่ฝั่งไกล ปลายยาว (น้ำเงิน) อยู่ฝั่งเรา ไหมกางเป็นตัว V แล้วปาก needle holder อยู่ตรงกลาง',
}
const wrap = (turns: number): KnotStep => ({
  title: `พันปลายยาวรอบเครื่องมือ ${turns} รอบ`, parts: [[0, 'wrap']], sources: turns > 1 ? ['wayne', 'bristol'] : ['bu', 'bristol'],
  text: turns > 1 ? 'พันข้ามเครื่องมือเข้าหาปลายสั้น 2 รอบ รอบที่เพิ่มมาช่วยฝืด ปมแรกจึงคลายยากกว่าตอนแผลตึง' : 'พันข้ามเครื่องมือเข้าหาปลายสั้น',
})
const grab = (no: number): KnotStep => ({ title: 'คีบปลายสั้น', parts: [[no, 'grab']], sources: ['bu'], text: 'เลื่อนปากเครื่องมือไปคีบใกล้ปลายสุดของไหม โดยรอบที่พันไว้ยังอยู่บนปากเครื่องมือ' })
const lay: KnotStep = {
  title: 'ดึงลอดออกมา แล้วสลับข้าง', parts: [[0, 'lay']], sources: ['bu', 'wayne'],
  text: 'ปลายสั้นมาหาตัว ปลายยาวไปฝั่งไกล มือต่ำ ดึงสองข้างเท่ากันจนปมวางราบ',
}
const again: KnotStep = {
  title: 'วางเครื่องมือตรงกลางอีกครั้ง', parts: [[1, 'start']], sources: ['bristol'],
  text: 'ปล่อยปลายสั้น ตอนนี้ปลายยาวไปอยู่ฝั่งไกลแล้ว เครื่องมือยังต้องอยู่ระหว่างไหมสองปลายเหมือนเดิม',
}
const good: KnotStep[] = [
  again,
  { title: 'พันกลับทาง 1 รอบ', parts: [[1, 'wrap']], sources: ['bu', 'bristol'], text: 'พันข้ามเครื่องมือเข้าหาปลายสั้นเหมือนเดิม แต่คราวนี้ปลายสั้นอยู่ฝั่งเรา ทางพันจึงสลับกับครั้งแรก' },
  grab(1),
  { title: 'ดึงสลับข้างอีกครั้ง', parts: [[1, 'lay']], sources: ['bu', 'wayne'], text: 'ปลายสั้นไปฝั่งไกล ปลายยาวกลับมาหาตัว ดึงเท่ากัน ถ้าดึงข้างเดียวหรือยกมือสูง ปมจะกลายเป็นปมรูด' },
]
const third: KnotStep = {
  title: 'ผูกเพิ่มอีก 1 ครั้ง', parts: [[2, 'start'], [2, 'wrap'], [2, 'grab'], [2, 'lay']], sources: ['bristol'],
  text: 'ทำเหมือนเดิมและสลับทางทุกครั้ง จำนวนครั้งขึ้นกับชนิดไหม ดูด้านล่าง',
}
const cut: KnotStep = { title: 'ตัดปลายไหมสองเส้นพร้อมกัน', parts: [[3, 'cut']], sources: ['bristol', 'security'], text: 'รวบสองปลายขึ้นด้วยกันแล้วตัดทีเดียว ไหมเส้นเดี่ยว (monofilament) เหลือปลายอย่างน้อย 3 มม.' }

export const KNOTS: Knot[] = [
  {
    id: 'square', name: 'Square knot', thai: 'ปมเรียบ', about: 'ปมพื้นฐาน ผูกสองครั้งสลับทางกัน ปมแบนและไม่รูด',
    steps: [
      place, wrap(1), grab(0), lay, ...good,
      { title: 'คลายดูข้างใน', parts: [[1, 'open']], sources: ['square', 'wayne'], text: 'สองห่วงคล้องกันเหมือนเงาในกระจก ไหมสีเดียวกันทั้งสองข้างออกทางด้านเดียวกันของห่วง นี่คือปมเรียบ' },
      third, cut,
    ],
  },
  {
    id: 'surgeon', name: "Surgeon's knot", thai: 'ปมศัลยแพทย์', about: 'ครั้งแรกพัน 2 รอบให้ฝืดขึ้น แล้วตามด้วยครั้งเดียวสลับทาง',
    steps: [
      place, wrap(2), grab(0), lay, ...good,
      { title: 'คลายดูข้างใน', parts: [[1, 'open']], sources: ['wayne'], text: 'ครั้งแรกไหมพันกันสองรอบ ครั้งที่สองพันรอบเดียวและกลับทาง' },
      third, cut,
    ],
  },
  {
    id: 'granny', name: 'Granny knot', thai: 'ปมที่ผูกผิด', about: 'พันทางเดิมทั้งสองครั้ง หน้าตาคล้ายปมเรียบแต่รูดได้ ดูไว้เพื่อแยกให้ออก',
    steps: [
      place, wrap(1), grab(0), lay, again,
      { title: 'พันผิดทาง', parts: [[1, 'wrap']], sources: ['granny'], warn: true, text: 'ปลายยาวลอดใต้เครื่องมือก่อน แทนที่จะข้ามด้านบน ทางพันจึงซ้ำกับครั้งแรก' },
      grab(1),
      { title: 'ดึงแล้วดูเหมือนปมปกติ', parts: [[1, 'lay']], sources: ['granny'], warn: true, text: 'มองผ่าน ๆ แทบไม่ต่าง แต่ปมไม่แบน และรูดได้เมื่อถูกดึง' },
      { title: 'คลายดูข้างใน', parts: [[1, 'open']], sources: ['granny', 'square'], warn: true, text: 'ไหมสีเดียวกันอยู่คนละด้านของห่วง ข้างหนึ่งพาดบน อีกข้างลอดล่าง เทียบกับปมเรียบแล้วจะเห็นชัด' },
    ],
  },
]

export const KNOT_BY_ID = new Map(KNOTS.map((k) => [k.id, k]))

/** How often to tie, by material */
export const THROW_COUNTS: { what: string; count: string; sources: KnotSourceId[] }[] = [
  { what: 'ไหมถัก และ silk', count: '3 ครั้ง', sources: ['bu'] },
  { what: 'Nylon และ Prolene', count: '5–6 ครั้ง สลับทาง', sources: ['bu'] },
  { what: 'ไหมเส้นเดี่ยวส่วนใหญ่', count: 'อย่างน้อย 4 ครั้ง', sources: ['security'] },
]

/** The pictures of a step, once the film has got that far */
export function stretchOf(step: KnotStep, scenes: Scene[]): { from: number; to: number } | null {
  const list = step.parts.map(([no, part]) => scenes.find((s) => s.throwNo === no && s.part === part))
  const first = list[0], last = list.at(-1)
  return first && last ? { from: first.from, to: last.to } : null
}
