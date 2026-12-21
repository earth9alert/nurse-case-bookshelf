/**
 * A pocket guide to sutures and needles for the scrub nurse.
 * General figures from the makers' leaflets; each hospital and surgeon has their own habits,
 * and the packet in hand always wins.
 */

export interface Suture {
  id: string
  /** Generic name, as on the packet */
  name: string
  /** Brand names she is likely to see */
  brands: string
  absorbable: boolean
  /** Monofilament, braided, twisted */
  structure: string
  /** Natural or synthetic */
  origin: string
  /** How long it holds, and when it is gone */
  strength: string
  /** Where it is usually used */
  uses: string[]
  /** What to keep in mind when handing it over */
  tips: string[]
  /** Words that find it in a surgeon's note ("Vicryl" matches "vicryl 2-0") */
  keywords: string[]
}

export const SUTURES: Suture[] = [
  {
    id: 'vicryl',
    name: 'Polyglactin 910',
    brands: 'Vicryl',
    absorbable: true,
    structure: 'ถัก (braided)',
    origin: 'สังเคราะห์',
    strength: 'แรงดึงเหลือราว 75% ที่ 2 สัปดาห์ และ 50% ที่ 3 สัปดาห์ ละลายหมดราว 56–70 วัน',
    uses: ['ผูกหลอดเลือด (ligate)', 'เย็บชั้นใต้ผิวหนัง', 'เย็บลำไส้ / ทางเดินอาหาร', 'เนื้อเยื่ออ่อนทั่วไป'],
    tips: ['ไหมถักผูกปมแน่น ไม่ค่อยคลาย', 'สีม่วงหรือไม่ย้อมสี', 'ไม่ใช้ในที่ที่ต้องการแรงดึงนาน'],
    keywords: ['vicryl', 'polyglactin', 'ไวคริล'],
  },
  {
    id: 'vicryl-rapide',
    name: 'Polyglactin 910 แบบละลายเร็ว',
    brands: 'Vicryl Rapide',
    absorbable: true,
    structure: 'ถัก (braided)',
    origin: 'สังเคราะห์',
    strength: 'แรงดึงเหลือราว 50% ที่ 5 วัน หมดแรงดึงใน 10–14 วัน ละลายหมดราว 42 วัน',
    uses: ['เย็บผิวหนังที่ไม่อยากตัดไหม', 'เยื่อบุช่องปาก', 'ฝีเย็บ (episiotomy)'],
    tips: ['ไม่ใช้กับแผลที่ต้องรับแรงนาน'],
    keywords: ['rapide', 'ราปิด'],
  },
  {
    id: 'monocryl',
    name: 'Polyglecaprone 25',
    brands: 'Monocryl',
    absorbable: true,
    structure: 'เส้นเดี่ยว (monofilament)',
    origin: 'สังเคราะห์',
    strength: 'แรงดึงเหลือราว 50–60% ที่ 1 สัปดาห์ (ชนิดไม่ย้อมสี) และ 20–30% ที่ 2 สัปดาห์ ละลายหมดราว 91–119 วัน',
    uses: ['เย็บผิวหนังแบบใต้ผิว (subcuticular)', 'เนื้อเยื่ออ่อน'],
    tips: ['เส้นลื่น ลากผ่านเนื้อเยื่อง่าย', 'ผูกปมต้องหลายรอบกว่าไหมถัก'],
    keywords: ['monocryl', 'polyglecaprone', 'โมโนคริล'],
  },
  {
    id: 'pds',
    name: 'Polydioxanone',
    brands: 'PDS II, PDS Plus',
    absorbable: true,
    structure: 'เส้นเดี่ยว (monofilament)',
    origin: 'สังเคราะห์',
    strength: 'แรงดึงเหลือราว 70% ที่ 2 สัปดาห์ 50% ที่ 4 สัปดาห์ และ 25% ที่ 6 สัปดาห์ ละลายหมดราว 6 เดือน',
    uses: ['ปิดชั้น fascia / หน้าท้อง', 'ทางเดินอาหาร', 'งานที่ต้องการแรงดึงนานแต่อยากให้ละลาย'],
    tips: ['เส้นแข็งและมีความจำรูป (memory) ดึงให้ตรงก่อนส่ง', 'ผูกปมต้องหลายรอบ'],
    keywords: ['pds', 'polydioxanone'],
  },
  {
    id: 'chromic',
    name: 'Chromic gut',
    brands: 'Chromic Catgut',
    absorbable: true,
    structure: 'เส้นบิด (twisted)',
    origin: 'ธรรมชาติ (คอลลาเจนจากลำไส้สัตว์)',
    strength: 'แรงดึงอยู่ราว 10–14 วัน ละลายหมดราว 90 วัน',
    uses: ['เยื่อบุ (mucosa)', 'งานนรีเวช', 'ระบบทางเดินปัสสาวะ'],
    tips: ['ห้ามแช่น้ำนาน เส้นจะเปื่อย ใช้ได้เลยเมื่อแกะซอง', 'เนื้อเยื่ออักเสบได้มากกว่าไหมสังเคราะห์'],
    keywords: ['chromic', 'โครมิก'],
  },
  {
    id: 'plain-gut',
    name: 'Plain gut',
    brands: 'Plain Catgut',
    absorbable: true,
    structure: 'เส้นบิด (twisted)',
    origin: 'ธรรมชาติ (คอลลาเจนจากลำไส้สัตว์)',
    strength: 'แรงดึงอยู่ราว 7–10 วัน ละลายหมดราว 70 วัน',
    uses: ['ผูกหลอดเลือดเล็กผิวตื้น', 'ชั้นใต้ผิวหนัง', 'เยื่อบุ'],
    tips: ['ละลายเร็วกว่า chromic', 'ห้ามแช่น้ำนาน'],
    keywords: ['plain gut', 'plain', 'catgut', 'แคทกัท'],
  },
  {
    id: 'silk',
    name: 'Silk',
    brands: 'Mersilk, Perma-Hand',
    absorbable: false,
    structure: 'ถัก (braided)',
    origin: 'ธรรมชาติ (ไหมจากตัวไหม)',
    strength: 'ไม่ละลาย แต่เสื่อมแรงลงช้า ๆ ในร่างกายเป็นปี',
    uses: ['ผูกหลอดเลือด', 'เย็บยึดสายระบาย (drain) / สาย', 'ผูกเป็นสายดึง (stay suture)'],
    tips: ['ผูกปมง่าย ปมแน่น จับถนัดมือ', 'เนื้อเยื่ออักเสบได้มากกว่าไหมสังเคราะห์'],
    keywords: ['silk', 'ซิลค์', 'ไหมดำ'],
  },
  {
    id: 'nylon',
    name: 'Nylon (polyamide)',
    brands: 'Ethilon, Dermalon',
    absorbable: false,
    structure: 'เส้นเดี่ยว (monofilament)',
    origin: 'สังเคราะห์',
    strength: 'ไม่ละลาย แรงดึงลดลงช้า ๆ ราว 15–20% ต่อปี',
    uses: ['เย็บผิวหนัง (ต้องตัดไหม)', 'งานจุลศัลยกรรม / ตา (เบอร์เล็กมาก)'],
    tips: ['มีความจำรูป ปมคลายง่าย ต้องผูกหลายรอบ', 'มักเป็นสีดำ เห็นง่ายตอนตัดไหม'],
    keywords: ['nylon', 'ethilon', 'dermalon', 'ไนลอน'],
  },
  {
    id: 'prolene',
    name: 'Polypropylene',
    brands: 'Prolene, Surgipro',
    absorbable: false,
    structure: 'เส้นเดี่ยว (monofilament)',
    origin: 'สังเคราะห์',
    strength: 'ไม่ละลาย คงแรงดึงไว้ได้นาน',
    uses: ['ต่อหลอดเลือด (vascular anastomosis)', 'ยึดตาข่ายไส้เลื่อน (mesh)', 'เย็บผิวหนังใต้ผิวที่ดึงออกได้'],
    tips: ['เนื้อเยื่ออักเสบน้อยมาก', 'ลื่นมาก ปมคลายง่าย ต้องผูกหลายรอบ', 'ระวังคีมหนีบเส้นจนเป็นรอย เส้นจะอ่อนแรงตรงนั้น'],
    keywords: ['prolene', 'polypropylene', 'surgipro', 'โพรลีน'],
  },
  {
    id: 'polyester',
    name: 'Polyester',
    brands: 'Ethibond, Mersilene, Ti-Cron',
    absorbable: false,
    structure: 'ถัก (braided)',
    origin: 'สังเคราะห์',
    strength: 'ไม่ละลาย คงแรงดึงไว้ได้ไม่มีกำหนด',
    uses: ['ลิ้นหัวใจ', 'เอ็น (tendon)', 'งานกระดูกและข้อ'],
    tips: ['Ethibond เคลือบผิว ลากผ่านเนื้อเยื่อได้ลื่น'],
    keywords: ['ethibond', 'mersilene', 'polyester', 'ticron', 'ti-cron'],
  },
  {
    id: 'steel',
    name: 'Stainless steel wire',
    brands: 'Surgical Steel',
    absorbable: false,
    structure: 'เส้นเดี่ยว หรือเส้นบิด',
    origin: 'โลหะ',
    strength: 'ไม่ละลาย แข็งแรงที่สุด',
    uses: ['ปิดกระดูกหน้าอก (sternum)', 'งานกระดูก'],
    tips: ['ตัดด้วยคีมตัดลวด ไม่ใช่กรรไกรตัดไหม', 'ระวังปลายลวดทิ่มถุงมือ'],
    keywords: ['wire', 'steel', 'ลวด'],
  },
]

export interface NeedleFact {
  name: string
  detail: string
}

/** How much of a circle the needle makes, and where each fits */
export const NEEDLE_SHAPES: NeedleFact[] = [
  { name: '1/4 วงกลม', detail: 'งานตาและจุลศัลยกรรม' },
  { name: '3/8 วงกลม', detail: 'ใช้บ่อยที่สุด เย็บผิวหนัง หมุนข้อมือได้กว้าง' },
  { name: '1/2 วงกลม', detail: 'ที่แคบและลึก เช่น ลำไส้ กล้ามเนื้อ ในช่องท้อง' },
  { name: '5/8 วงกลม', detail: 'ที่ลึกมาก เช่น อุ้งเชิงกราน ช่องปาก ทางเดินปัสสาวะ' },
  { name: 'เข็มตรง', detail: 'จับด้วยมือ เย็บผิวหนังหรือทางเดินอาหาร' },
  { name: 'J-shape', detail: 'ปลายงอเป็นตัว J ใช้ในที่ลึกแคบ เช่น ปิดช่องเปิดของ port' },
]

/** The tip and body of the needle */
export const NEEDLE_POINTS: NeedleFact[] = [
  { name: 'Taper (ตัวกลม)', detail: 'แทงแยกเนื้อเยื่อโดยไม่ตัด เนื้อเยื่ออ่อนที่แทงง่าย: ลำไส้ หลอดเลือด ใต้ผิวหนัง' },
  { name: 'Cutting', detail: 'ปลายสามเหลี่ยม คมอยู่ด้านในโค้ง เนื้อเยื่อเหนียว เช่น ผิวหนัง' },
  { name: 'Reverse cutting', detail: 'คมอยู่ด้านนอกโค้ง เนื้อเยื่อเหนียว ผิวหนัง เอ็น ไหมฉีกหลุดยากกว่า cutting' },
  { name: 'Taper-cut', detail: 'ปลายคมแบบ cutting ตัวกลมแบบ taper เนื้อเยื่อแข็ง เช่น หลอดเลือดที่มีหินปูน เอ็น fascia' },
  { name: 'Blunt (ปลายทู่)', detail: 'เนื้อเยื่อเปราะ เช่น ตับ ไต และลดเข็มตำมือ' },
]

/** Letters on the packet (Ethicon names; other makers use their own) */
export const NEEDLE_CODES: NeedleFact[] = [
  { name: 'CT', detail: 'Circle Taper · 1/2 วงกลม ตัวกลม' },
  { name: 'SH', detail: 'Small Half circle · 1/2 วงกลม ตัวกลม เล็กกว่า CT' },
  { name: 'RB', detail: 'Renal (visceral) · 1/2 วงกลม ตัวกลม เล็ก' },
  { name: 'BV', detail: 'Blood Vessel · ตัวกลม เล็กมาก งานหลอดเลือด' },
  { name: 'PS', detail: 'Plastic Skin · 3/8 วงกลม reverse cutting คมพิเศษ' },
  { name: 'FS', detail: 'For Skin · 3/8 วงกลม reverse cutting' },
]

/** Thick to thin, with where each size is usually used */
export const SUTURE_SIZES: NeedleFact[] = [
  { name: '2, 1, 0', detail: 'ปิด fascia ผนังหน้าท้อง เอ็น' },
  { name: '2-0, 3-0', detail: 'ผูกหลอดเลือด ชั้นใต้ผิวหนัง ลำไส้' },
  { name: '3-0, 4-0', detail: 'ผิวหนังลำตัว แขน ขา' },
  { name: '5-0, 6-0', detail: 'ผิวหนังใบหน้า งานศัลยกรรมตกแต่ง' },
  { name: '6-0 ถึง 8-0', detail: 'หลอดเลือดเล็ก' },
  { name: '9-0, 10-0', detail: 'ตา และจุลศัลยกรรม' },
]
