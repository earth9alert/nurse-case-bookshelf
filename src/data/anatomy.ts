/**
 * A schematic human body for reviewing anatomy: drawn in a 200 × 450 box,
 * front and back. Every structure is a set of SVG paths so it can be tapped.
 *
 * Front view: the viewer's left is the patient's RIGHT (anatomical position, palms forward).
 * Back view: the viewer's left is the patient's LEFT.
 * Shapes marked `mirror: 'both'` are drawn on the viewer's left and mirrored to the right;
 * `mirror: 'flip'` draws only the mirrored copy.
 */

import { COLON_PARTS, type ScopeViewKind } from './colon'
import { pathBounds, unionBoxes, type Box } from '../utils/pathGeom'
import { ART, BODY_OUTLINE, LANDMARKS, ell, rect } from './bodyArt'

export { BODY_OUTLINE, LANDMARKS }

export type BodyView = 'front' | 'back'

export type SystemId = 'skeleton' | 'muscle' | 'organ' | 'colon' | 'vessel' | 'region' | 'incision'

export interface BodyShape {
  d: string
  mirror?: 'both' | 'flip'
  /** Drawn as a line (vessels, incisions) instead of a filled area */
  line?: boolean
  /** Drawn as a tube of this width (the bowel, ribs, finger bones) */
  tube?: number
  /** Rings across a tube, like the folds of the colon */
  bands?: boolean
  /** A darker or lighter shade of the structure's colour: holes, cartilage, a ridge */
  tone?: 'shade' | 'soft' | 'deep'
  /** Thin lines drawn over it: muscle fibres, fissures, sutures */
  detail?: string
}

export interface BodyPart {
  id: string
  system: SystemId
  th: string
  en: string
  /** What it is and what it does */
  info: string
  /** Why it matters at work: theatre, positioning, nursing */
  note?: string
  front?: BodyShape[]
  back?: BodyShape[]
  /** Overrides the system colour (organs, veins) */
  color?: string
  /** More labelled facts, e.g. what it looks like through the scope */
  facts?: { label: string; text: string }[]
  /** Colonoscopy: distance from the anal verge with a straight scope */
  cm?: [number, number]
  /** Colonoscopy: the line the scope follows through this segment */
  scopePath?: string
  /** Colonoscopy: which sketch of the view through the scope to show */
  scopeView?: ScopeViewKind
  /** Drawing order within its system (higher is on top); the list keeps the data order */
  z?: number
}

export interface BodySystem {
  id: SystemId
  label: string
  color: string
  /** What the system screen shows, under the tabs */
  hint: string
  /** Zoomed part of the 200 × 450 body to show (default: the whole body) */
  viewBox?: string
}

export const BODY_SYSTEMS: BodySystem[] = [
  { id: 'skeleton', label: 'กระดูก', color: '#e2d3b0', hint: 'ผู้ใหญ่มีกระดูก 206 ชิ้น · ภาพนี้แสดงกระดูกหลัก แตะเพื่อดูชื่อ' },
  { id: 'muscle', label: 'กล้ามเนื้อ', color: '#d9736f', hint: 'กล้ามเนื้อหลักชั้นตื้น · ด้านหลังมีกล้ามเนื้ออีกชุด' },
  { id: 'organ', label: 'อวัยวะภายใน', color: '#e7a08f', hint: 'อวัยวะในทรวงอกและช่องท้อง · ไตดูชัดจากด้านหลัง' },
  {
    id: 'colon', label: 'ส่องลำไส้ใหญ่', color: '#d98b73', viewBox: '48 144 104 132',
    hint: 'ลำไส้ใหญ่จากปากทวารถึง cecum · ลากแถบจำลองสอดกล้อง · ดูวิธีช่วยหมอเมื่อกล้องขด',
  },
  { id: 'vessel', label: 'หลอดเลือด', color: '#d23a3a', hint: 'แดง = หลอดเลือดแดง · น้ำเงิน = หลอดเลือดดำ · จุดคลำชีพจร' },
  { id: 'region', label: 'ช่องท้อง 9 ส่วน', color: '#8fb8de', hint: 'แบ่งด้วยเส้น midclavicular 2 เส้น และเส้น subcostal / intertubercular' },
  { id: 'incision', label: 'แผลผ่าตัด', color: '#5b3f8c', hint: 'ตำแหน่งแผลผ่าตัดที่พบบ่อยในห้องผ่าตัด' },
]

export const SYSTEM_BY_ID = new Map(BODY_SYSTEMS.map((s) => [s.id, s]))

/* ── Structures ── */

export const BODY_PARTS: BodyPart[] = [
  /* Skeleton */
  {
    id: 'skull', system: 'skeleton', th: 'กะโหลกศีรษะ', en: 'Skull (cranium + mandible)',
    info: 'กระดูก 22 ชิ้น แบ่งเป็นกะโหลกที่หุ้มสมอง และกระดูกใบหน้า ขากรรไกรล่าง (mandible) เป็นชิ้นเดียวที่ขยับได้',
    note: 'ท่า supine ต้องรองศีรษะด้วยหมอนโดนัท ป้องกันแผลกดทับที่ท้ายทอย (occiput)',
    ...ART.skull,
  },
  {
    id: 'clavicle', system: 'skeleton', th: 'กระดูกไหปลาร้า', en: 'Clavicle',
    info: 'กระดูกรูปตัว S เชื่อมกระดูกอกกับกระดูกสะบัก เป็นค้ำยันให้แขนอยู่ห่างจากลำตัว',
    note: 'ใต้กระดูกไหปลาร้าเป็นทางเข้าของ subclavian line (central line)',
    ...ART.clavicle,
  },
  {
    id: 'sternum', system: 'skeleton', th: 'กระดูกอก', en: 'Sternum',
    info: 'มี 3 ส่วน: manubrium, body และ xiphoid process ซี่โครงคู่ที่ 1–7 มาต่อที่กระดูกอกผ่านกระดูกอ่อน',
    note: 'ผ่าตัดหัวใจเปิดผ่าน median sternotomy ใช้เลื่อยกระดูกอก (sternal saw) และปิดด้วยลวด (sternal wire)',
    ...ART.sternum,
  },
  {
    id: 'ribs', system: 'skeleton', th: 'กระดูกซี่โครง', en: 'Ribs',
    info: 'มี 12 คู่: คู่ 1–7 ซี่โครงแท้ ต่อกับกระดูกอกโดยตรง, 8–10 ซี่โครงเทียม, 11–12 ซี่โครงลอย ปกป้องหัวใจและปอด',
    note: 'เส้นเลือดและเส้นประสาท intercostal วิ่งใต้ขอบล่างของซี่โครง จึงแทงเข็ม/ใส่ ICD ชิดขอบบนของซี่โครงล่าง',
    ...ART.ribs,
  },
  {
    id: 'scapula', system: 'skeleton', th: 'กระดูกสะบัก', en: 'Scapula',
    info: 'กระดูกแบนรูปสามเหลี่ยมอยู่ด้านหลังทรวงอก มีเบ้า glenoid รับหัวกระดูกต้นแขนเป็นข้อไหล่',
    note: 'ท่าตะแคง (lateral) ต้องวาง axillary roll ใต้ทรวงอก ไม่ใช่ใต้รักแร้ เพื่อกันกดทับ brachial plexus',
    ...ART.scapula,
  },
  {
    id: 'humerus', system: 'skeleton', th: 'กระดูกต้นแขน', en: 'Humerus',
    info: 'กระดูกยาวของต้นแขน ด้านบนเป็นข้อไหล่ ด้านล่างเป็นข้อศอก',
    note: 'เส้นประสาท radial วิ่งพันรอบกลางกระดูกต้นแขน ถ้าแขนพาดขอบเตียงหรือถูกกดนาน อาจเกิดข้อมือตก (wrist drop)',
    ...ART.humerus,
  },
  {
    id: 'forearm-bones', system: 'skeleton', th: 'กระดูกปลายแขน (เรเดียส / อัลนา)', en: 'Radius & Ulna',
    info: 'Radius อยู่ด้านนิ้วโป้ง (ด้านนอก) ส่วน Ulna อยู่ด้านนิ้วก้อย (ด้านใน) สองชิ้นหมุนรอบกันให้คว่ำ–หงายมือได้',
    note: 'กระดูกข้อมือหักที่พบบ่อยคือ distal radius fracture (Colles’)',
    ...ART['forearm-bones'],
  },
  {
    id: 'hand-bones', system: 'skeleton', th: 'กระดูกมือ', en: 'Carpals, Metacarpals, Phalanges',
    info: 'กระดูกข้อมือ 8 ชิ้น (carpals) ฝ่ามือ 5 ชิ้น (metacarpals) และนิ้ว 14 ชิ้น (phalanges)',
    ...ART['hand-bones'],
  },
  {
    id: 'spine', system: 'skeleton', th: 'กระดูกสันหลัง', en: 'Vertebral column',
    info: 'กระดูก 33 ชิ้น: คอ (C) 7, อก (T) 12, เอว (L) 5, กระเบนเหน็บ (sacrum) 5 ชิ้นเชื่อมกัน และก้นกบ (coccyx) 4 ชิ้น',
    note: 'Spinal anesthesia มักแทงที่ L3–L4 หรือ L4–L5 ต่ำกว่าปลายไขสันหลัง (ประมาณ L1–L2) เส้นที่ลากผ่านยอด iliac crest ทั้งสองข้างจะผ่านราว L4',
    ...ART.spine,
  },
  {
    id: 'pelvis', system: 'skeleton', th: 'กระดูกเชิงกราน', en: 'Pelvis (hip bone + sacrum)',
    info: 'กระดูกสะโพก (ilium, ischium, pubis) สองข้าง กับ sacrum ประกอบกันเป็นวง รองรับอวัยวะในอุ้งเชิงกราน มีเบ้า acetabulum เป็นข้อสะโพก',
    note: 'ASIS (anterior superior iliac spine) เป็นจุดอ้างอิงตำแหน่ง McBurney และการวางแนวแผลผ่าตัดไส้เลื่อน',
    ...ART.pelvis,
  },
  {
    id: 'femur', system: 'skeleton', th: 'กระดูกต้นขา', en: 'Femur',
    info: 'กระดูกที่ยาวและแข็งแรงที่สุดในร่างกาย หัวกระดูกเข้าเบ้า acetabulum เป็นข้อสะโพก',
    note: 'คอกระดูกต้นขาหัก (fractured neck of femur) พบบ่อยในผู้สูงอายุ ผ่าตัดเปลี่ยนข้อสะโพก (hemiarthroplasty / THA)',
    ...ART.femur,
  },
  {
    id: 'patella', system: 'skeleton', th: 'กระดูกสะบ้า', en: 'Patella',
    info: 'กระดูกชิ้นเล็กในเอ็นของกล้ามเนื้อ quadriceps (sesamoid ที่ใหญ่ที่สุด) ช่วยให้เหยียดเข่าได้แรงขึ้น',
    ...ART.patella,
  },
  {
    id: 'leg-bones', system: 'skeleton', th: 'กระดูกหน้าแข้ง / น่อง (ทิเบีย / ฟิบูลา)', en: 'Tibia & Fibula',
    info: 'Tibia (กระดูกหน้าแข้ง) อยู่ด้านในและรับน้ำหนัก Fibula (กระดูกน่อง) อยู่ด้านนอก ชิ้นเล็กกว่า',
    note: 'หัวกระดูก fibula มีเส้นประสาท common peroneal อ้อมผ่าน ท่า lithotomy ถ้าขาหยั่งกดด้านนอกเข่า อาจเกิดเท้าตก (foot drop)',
    ...ART['leg-bones'],
  },
  {
    id: 'foot-bones', system: 'skeleton', th: 'กระดูกเท้า', en: 'Tarsals, Metatarsals, Phalanges',
    info: 'กระดูกข้อเท้า 7 ชิ้น (tarsals รวม calcaneus กระดูกส้นเท้า) ฝ่าเท้า 5 ชิ้น และนิ้วเท้า 14 ชิ้น',
    ...ART['foot-bones'],
  },

  /* Muscles */
  {
    id: 'scm', system: 'muscle', th: 'กล้ามเนื้อสเตอร์โนไคลโดมาสตอยด์', en: 'Sternocleidomastoid',
    info: 'จากหลังหู (mastoid process) ลงมาเกาะกระดูกอกและไหปลาร้า หมุนศีรษะไปฝั่งตรงข้ามและก้มคอ',
    note: 'จุดแทง internal jugular line อยู่ในสามเหลี่ยมระหว่างสองหัวของกล้ามเนื้อนี้',
    ...ART.scm,
  },
  {
    id: 'trapezius', system: 'muscle', th: 'กล้ามเนื้อทราพีเซียส', en: 'Trapezius',
    info: 'กล้ามเนื้อรูปข้าวหลามตัดด้านหลังคอและหลังส่วนบน ยก ดึง และหมุนกระดูกสะบัก',
    ...ART.trapezius,
  },
  {
    id: 'deltoid', system: 'muscle', th: 'กล้ามเนื้อเดลทอยด์', en: 'Deltoid',
    info: 'กล้ามเนื้อหุ้มหัวไหล่ ยกแขนออกด้านข้าง (abduction) ไปหน้า และไปหลัง',
    note: 'จุดฉีดยาเข้ากล้ามที่ deltoid: ต่ำกว่า acromion ประมาณ 2–3 นิ้วมือ ฉีดได้ปริมาณน้อย (≤1 mL)',
    ...ART.deltoid,
    z: 1,
  },
  {
    id: 'pectoralis', system: 'muscle', th: 'กล้ามเนื้ออกใหญ่', en: 'Pectoralis major',
    info: 'กล้ามเนื้อหน้าอก หุบแขนเข้าลำตัวและหมุนแขนเข้าด้านใน',
    note: 'ผ่าตัดเต้านม (mastectomy) จะเลาะเนื้อเต้านมออกจากพังผืดที่คลุมกล้ามเนื้อนี้',
    ...ART.pectoralis,
  },
  {
    id: 'biceps', system: 'muscle', th: 'กล้ามเนื้อไบเซ็ปส์', en: 'Biceps brachii',
    info: 'กล้ามเนื้อด้านหน้าต้นแขน งอข้อศอกและหงายมือ',
    ...ART.biceps,
  },
  {
    id: 'triceps', system: 'muscle', th: 'กล้ามเนื้อไตรเซ็ปส์', en: 'Triceps brachii',
    info: 'กล้ามเนื้อด้านหลังต้นแขน เหยียดข้อศอก',
    ...ART.triceps,
  },
  {
    id: 'forearm-flexors', system: 'muscle', th: 'กล้ามเนื้อกลุ่มงอข้อมือ', en: 'Forearm flexors',
    info: 'กลุ่มกล้ามเนื้อด้านหน้าปลายแขน งอข้อมือและนิ้ว ด้านหลังเป็นกลุ่มเหยียด (extensors)',
    ...ART['forearm-flexors'],
  },
  {
    id: 'rectus-abdominis', system: 'muscle', th: 'กล้ามเนื้อหน้าท้องตรง', en: 'Rectus abdominis',
    info: 'กล้ามเนื้อหน้าท้องคู่ (six pack) แยกด้วย linea alba ตรงกลาง งอลำตัวและช่วยเบ่ง',
    note: 'แผล midline laparotomy ผ่าผ่าน linea alba ระหว่างกล้ามเนื้อสองข้าง เลือดออกน้อยแต่ต้องเย็บปิดพังผืดให้แน่น',
    ...ART['rectus-abdominis'],
  },
  {
    id: 'oblique', system: 'muscle', th: 'กล้ามเนื้อเฉียงด้านนอก', en: 'External oblique',
    info: 'ชั้นนอกสุดของผนังหน้าท้องด้านข้าง ใยกล้ามเนื้อวิ่งลงเฉียงเข้าหากลาง ขอบล่างเป็น inguinal ligament',
    note: 'ผนังหน้าท้องด้านข้างมี 3 ชั้น: external oblique → internal oblique → transversus abdominis',
    ...ART.oblique,
  },
  {
    id: 'latissimus', system: 'muscle', th: 'กล้ามเนื้อหลังกว้าง', en: 'Latissimus dorsi',
    info: 'กล้ามเนื้อแผ่นกว้างที่สุดของหลัง ดึงแขนลง เข้าหาลำตัว และไปด้านหลัง',
    note: 'ใช้ทำ flap (latissimus dorsi flap) สร้างเต้านมใหม่ได้',
    ...ART.latissimus,
  },
  {
    id: 'gluteus', system: 'muscle', th: 'กล้ามเนื้อก้นใหญ่', en: 'Gluteus maximus',
    info: 'กล้ามเนื้อก้นชิ้นใหญ่ที่สุด เหยียดสะโพก ช่วยลุกยืนและขึ้นบันได',
    note: 'ฉีดยาที่สะโพกให้ใช้จุด ventrogluteal ปลอดภัยกว่า dorsogluteal ซึ่งเสี่ยงโดนเส้นประสาท sciatic',
    ...ART.gluteus,
  },
  {
    id: 'quadriceps', system: 'muscle', th: 'กล้ามเนื้อต้นขาด้านหน้า', en: 'Quadriceps femoris',
    info: 'กล้ามเนื้อ 4 มัด (rectus femoris, vastus lateralis, medialis, intermedius) เหยียดเข่า',
    note: 'Vastus lateralis (ต้นขาด้านนอกส่วนกลาง) เป็นจุดฉีดยาเข้ากล้ามที่ปลอดภัย โดยเฉพาะในเด็กเล็ก',
    ...ART.quadriceps,
  },
  {
    id: 'adductors', system: 'muscle', th: 'กล้ามเนื้อหุบขา', en: 'Adductor group',
    info: 'กลุ่มกล้ามเนื้อต้นขาด้านใน หุบขาเข้าหากัน',
    ...ART.adductors,
  },
  {
    id: 'sartorius', system: 'muscle', th: 'กล้ามเนื้อซาร์ทอเรียส', en: 'Sartorius',
    info: 'กล้ามเนื้อที่ยาวที่สุดในร่างกาย จาก ASIS พาดเฉียงลงไปด้านในเข่า ช่วยนั่งขัดสมาธิ',
    note: 'เป็นขอบด้านนอกของ femoral triangle (ขอบบน inguinal ligament, ด้านใน adductor longus)',
    ...ART.sartorius,
  },
  {
    id: 'hamstrings', system: 'muscle', th: 'กล้ามเนื้อต้นขาด้านหลัง', en: 'Hamstrings',
    info: 'กลุ่ม 3 มัด (biceps femoris, semitendinosus, semimembranosus) งอเข่าและเหยียดสะโพก',
    ...ART.hamstrings,
  },
  {
    id: 'tibialis-anterior', system: 'muscle', th: 'กล้ามเนื้อหน้าแข้ง', en: 'Tibialis anterior',
    info: 'กล้ามเนื้อด้านหน้านอกของหน้าแข้ง กระดกข้อเท้าขึ้น (dorsiflexion)',
    note: 'อ่อนแรงเมื่อเส้นประสาท common peroneal บาดเจ็บ → เท้าตก (foot drop)',
    ...ART['tibialis-anterior'],
  },
  {
    id: 'gastrocnemius', system: 'muscle', th: 'กล้ามเนื้อน่อง', en: 'Gastrocnemius',
    info: 'กล้ามเนื้อน่องสองหัว ร่วมกับ soleus ต่อเป็นเอ็นร้อยหวาย ถีบปลายเท้าลง (plantarflexion)',
    note: 'กล้ามเนื้อน่องบีบตัวช่วยดันเลือดดำกลับหัวใจ ผู้ป่วยผ่าตัดนานจึงใส่ IPC / ถุงน่องป้องกัน DVT',
    ...ART.gastrocnemius,
  },
  {
    id: 'achilles', system: 'muscle', th: 'เอ็นร้อยหวาย', en: 'Achilles (calcaneal) tendon',
    info: 'เอ็นที่ใหญ่และแข็งแรงที่สุดในร่างกาย ต่อกล้ามเนื้อน่องกับกระดูกส้นเท้า',
    note: 'ท่าคว่ำ (prone) ต้องรองหน้าแข้งให้ปลายเท้าลอย ไม่ให้นิ้วเท้าและเอ็นถูกกด',
    ...ART.achilles,
  },

  /* Organs */
  {
    id: 'kidneys', system: 'organ', th: 'ไต', en: 'Kidneys', color: '#b5563f',
    info: 'อยู่หลังเยื่อบุช่องท้อง (retroperitoneal) ระดับ T12–L3 กรองเลือดสร้างปัสสาวะ ไตขวาต่ำกว่าไตซ้ายเล็กน้อยเพราะมีตับอยู่ด้านบน',
    note: 'ผ่าตัดไตแบบเปิดมักใช้ท่าตะแคง (lateral / flank position) ยกแท่นเตียง (kidney rest) ให้สีข้างยืด',
    ...ART.kidneys,
  },
  {
    id: 'brain', system: 'organ', th: 'สมอง', en: 'Brain', color: '#e8b7c0',
    info: 'สมองใหญ่ (cerebrum) สมองน้อย (cerebellum) และก้านสมอง (brainstem) ควบคุมการทำงานทั้งหมดของร่างกาย',
    ...ART.brain,
  },
  {
    id: 'thyroid', system: 'organ', th: 'ต่อมไทรอยด์', en: 'Thyroid gland', color: '#c97b5a',
    info: 'ต่อมรูปผีเสื้อหน้าหลอดลมใต้ลูกกระเดือก สร้างฮอร์โมน T3/T4 คุมการเผาผลาญ',
    note: 'ผ่าตัด thyroidectomy ต้องระวังเส้นประสาท recurrent laryngeal (เสียงแหบ) และต่อม parathyroid (แคลเซียมต่ำหลังผ่าตัด)',
    ...ART.thyroid,
    z: 1,
  },
  {
    id: 'trachea', system: 'organ', th: 'หลอดลม', en: 'Trachea', color: '#c7d6e6',
    info: 'ท่อลมมีกระดูกอ่อนรูปตัว C แยกเป็นหลอดลมใหญ่ซ้าย–ขวา (carina) ราวระดับ T4–T5',
    note: 'หลอดลมใหญ่ขวาสั้น กว้าง และตรงกว่า ท่อช่วยหายใจที่ใส่ลึกเกินจึงมักลงข้างขวา',
    ...ART.trachea,
  },
  {
    id: 'lungs', system: 'organ', th: 'ปอด', en: 'Lungs', color: '#f0a6b4',
    info: 'ปอดขวามี 3 กลีบ ปอดซ้ายมี 2 กลีบ (มีรอยเว้า cardiac notch ให้หัวใจ) แลกเปลี่ยนก๊าซที่ถุงลม',
    note: 'ผ่าตัดปอดมักใช้ท่าตะแคงและใส่ double-lumen tube เพื่อให้ปอดข้างที่ผ่าแฟบ (one-lung ventilation)',
    ...ART.lungs,
  },
  {
    id: 'heart', system: 'organ', th: 'หัวใจ', en: 'Heart', color: '#d2453f',
    info: 'อยู่ในช่องกลางทรวงอก (mediastinum) เอียงไปทางซ้าย ปลายหัวใจ (apex) อยู่ราวช่องซี่โครงที่ 5 แนวกึ่งกลางไหปลาร้าซ้าย',
    note: 'ฟังเสียง apex beat / ติด lead V4 ที่ช่องซี่โครง 5 แนว midclavicular ซ้าย',
    ...ART.heart,
  },
  {
    id: 'diaphragm', system: 'organ', th: 'กะบังลม', en: 'Diaphragm', color: '#c9837a',
    info: 'แผ่นกล้ามเนื้อรูปโดมคั่นทรวงอกกับช่องท้อง เป็นกล้ามเนื้อหลักของการหายใจเข้า โดมขวาสูงกว่าซ้ายเพราะมีตับ',
    note: 'เลี้ยงด้วยเส้นประสาท phrenic (C3–C5) ผ่าตัดช่องท้องส่วนบนจะเจ็บร้าวไปไหล่ได้ (referred pain)',
    ...ART.diaphragm,
  },
  {
    id: 'liver', system: 'organ', th: 'ตับ', en: 'Liver', color: '#8f3b2e',
    info: 'อวัยวะภายในที่ใหญ่ที่สุด อยู่ใต้กะบังลมด้านขวา สร้างน้ำดี โปรตีน และปัจจัยการแข็งตัวของเลือด กำจัดสารพิษ',
    note: 'เลือดออกง่ายมาก ผ่าตัดตับเตรียมเลือดและเครื่องมือห้ามเลือด (Pringle maneuver หนีบ hepatoduodenal ligament)',
    ...ART.liver,
  },
  {
    id: 'gallbladder', system: 'organ', th: 'ถุงน้ำดี', en: 'Gallbladder', color: '#5f9e4b',
    info: 'ถุงรูปลูกแพร์ใต้ตับ เก็บและทำน้ำดีให้เข้มข้น บีบน้ำดีลงลำไส้เล็กเมื่อกินอาหารไขมัน',
    note: 'Lap cholecystectomy: ต้องเห็น Critical View of Safety ก่อนตัด cystic duct และ cystic artery',
    ...ART.gallbladder,
  },
  {
    id: 'stomach', system: 'organ', th: 'กระเพาะอาหาร', en: 'Stomach', color: '#e49a7a',
    info: 'อยู่ช่องท้องด้านซ้ายบน ใต้กะบังลม ย่อยอาหารด้วยกรดและเอนไซม์ ต่อจากหลอดอาหาร ส่งต่อไปลำไส้เล็กส่วนต้น (duodenum)',
    note: 'งดน้ำงดอาหารก่อนดมยาเพื่อลดความเสี่ยงสำลัก (aspiration)',
    ...ART.stomach,
  },
  {
    id: 'spleen', system: 'organ', th: 'ม้าม', en: 'Spleen', color: '#7d3f63',
    info: 'อยู่ด้านซ้ายบนหลังกระเพาะ ใต้ซี่โครงที่ 9–11 กรองเลือดและเม็ดเลือดแดงที่หมดอายุ เป็นส่วนหนึ่งของระบบภูมิคุ้มกัน',
    note: 'แตกง่ายเมื่อได้รับบาดเจ็บช่องท้อง หลังตัดม้ามต้องได้วัคซีนป้องกันเชื้อแบคทีเรียที่มีแคปซูล',
    ...ART.spleen,
  },
  {
    id: 'pancreas', system: 'organ', th: 'ตับอ่อน', en: 'Pancreas', color: '#e8c27a',
    info: 'อยู่หลังกระเพาะ หัวอยู่ในโค้งของ duodenum หางชี้ไปทางม้าม สร้างเอนไซม์ย่อยอาหาร และอินซูลิน/กลูคากอน',
    note: 'ผ่าตัด Whipple (pancreaticoduodenectomy) สำหรับมะเร็งหัวตับอ่อน เป็นผ่าตัดใหญ่ใช้เวลานาน',
    ...ART.pancreas,
  },
  {
    id: 'large-intestine', system: 'organ', th: 'ลำไส้ใหญ่', en: 'Large intestine (colon)', color: '#c98d6b',
    info: 'ไส้ติ่ง → cecum → ascending → transverse → descending → sigmoid colon → ไส้ตรง (rectum) ดูดน้ำกลับและเก็บอุจจาระ',
    note: 'ผ่าตัดลำไส้ใหญ่ต้องเตรียมลำไส้ (bowel prep) และแยกเครื่องมือที่ใช้ส่วนที่ปนเปื้อน (bowel technique)',
    ...ART['large-intestine'],
  },
  {
    id: 'small-intestine', system: 'organ', th: 'ลำไส้เล็ก', en: 'Small intestine', color: '#efb79a',
    info: 'ยาวราว 6 เมตร: duodenum → jejunum → ileum ย่อยและดูดซึมสารอาหารเกือบทั้งหมด',
    note: 'ต่อกับลำไส้ใหญ่ที่ ileocecal valve ช่องท้องขวาล่าง',
    ...ART['small-intestine'],
  },
  {
    id: 'appendix', system: 'organ', th: 'ไส้ติ่ง', en: 'Vermiform appendix', color: '#a86a4f',
    info: 'ท่อเล็กปลายตันยื่นออกจาก cecum ช่องท้องขวาล่าง',
    note: 'ไส้ติ่งอักเสบ: ปวดรอบสะดือแล้วย้ายมากดเจ็บที่ McBurney’s point',
    ...ART.appendix,
  },
  {
    id: 'bladder', system: 'organ', th: 'กระเพาะปัสสาวะ', en: 'Urinary bladder', color: '#e9cf6b',
    info: 'อยู่หลังกระดูกหัวหน่าว (pubic symphysis) เก็บปัสสาวะได้ราว 400–600 mL',
    note: 'ใส่สายสวนปัสสาวะก่อนผ่าตัดช่องท้องส่วนล่าง/อุ้งเชิงกราน ให้กระเพาะปัสสาวะแฟบ ลดโอกาสบาดเจ็บ',
    ...ART.bladder,
  },

  /* Vessels */
  {
    id: 'aorta', system: 'vessel', th: 'หลอดเลือดแดงใหญ่เอออร์ตา', en: 'Aorta',
    info: 'ออกจากหัวใจห้องล่างซ้าย โค้งขึ้น (aortic arch) แล้ววิ่งลงด้านหน้ากระดูกสันหลังค่อนไปทางซ้าย แยกเป็น common iliac ราวระดับ L4',
    note: 'สะดือตรงกับราว L3–L4 ใกล้จุดแยกของ aorta ระวังเมื่อแทง trocar อันแรกในผู้ป่วยผอม',
    ...ART.aorta,
  },
  {
    id: 'carotid', system: 'vessel', th: 'หลอดเลือดแดงแคโรทิด', en: 'Common carotid artery',
    info: 'วิ่งขึ้นข้างหลอดลม เลี้ยงสมองและใบหน้า แยกเป็น internal / external carotid ราวระดับกระดูกอ่อนไทรอยด์',
    note: 'จุดคลำชีพจรตอนช่วยฟื้นคืนชีพ (CPR) คลำทีละข้าง ไม่กดทั้งสองข้างพร้อมกัน',
    ...ART.carotid,
  },
  {
    id: 'subclavian-brachial', system: 'vessel', th: 'หลอดเลือดแดงต้นแขน (บราเคียล)', en: 'Subclavian → Axillary → Brachial artery',
    info: 'Subclavian ใต้ไหปลาร้า ต่อเป็น axillary ที่รักแร้ แล้วเป็น brachial ลงด้านในต้นแขนถึงข้อพับศอก',
    note: 'คลำชีพจร brachial ที่ข้อพับศอกด้านใน ใช้วางหูฟังตอนวัดความดัน',
    ...ART['subclavian-brachial'],
  },
  {
    id: 'radial', system: 'vessel', th: 'หลอดเลือดแดงเรเดียล', en: 'Radial artery',
    info: 'แขนงของ brachial วิ่งลงด้านนิ้วโป้งของปลายแขน',
    note: 'คลำชีพจรที่ข้อมือด้านนิ้วโป้ง เป็นจุดใส่ arterial line ทำ Allen’s test ก่อน',
    ...ART.radial,
  },
  {
    id: 'femoral-artery', system: 'vessel', th: 'หลอดเลือดแดงฟีมอรัล', en: 'Femoral artery',
    info: 'ต่อจาก external iliac ผ่านใต้ inguinal ligament ลงต้นขาด้านหน้าใน',
    note: 'คลำชีพจรที่ขาหนีบ กึ่งกลางระหว่าง ASIS กับหัวหน่าว เป็นทางเข้าสวนหัวใจ/หลอดเลือด (femoral access) กดแผลหลังถอดสาย',
    ...ART['femoral-artery'],
  },
  {
    id: 'popliteal', system: 'vessel', th: 'หลอดเลือดแดงข้อพับเข่า', en: 'Popliteal artery',
    info: 'ต่อจาก femoral artery ผ่านหลังเข่า แล้วแยกไปเลี้ยงขาส่วนล่าง',
    note: 'คลำชีพจรที่ข้อพับเข่า (งอเข่าเล็กน้อยจะคลำง่ายขึ้น)',
    ...ART.popliteal,
  },
  {
    id: 'dorsalis-pedis', system: 'vessel', th: 'หลอดเลือดแดงหลังเท้า', en: 'Dorsalis pedis artery',
    info: 'วิ่งบนหลังเท้า ด้านข้างเอ็นนิ้วหัวแม่เท้า',
    note: 'คลำเช็กการไหลเวียนปลายเท้าหลังผ่าตัดหลอดเลือดหรือใส่เฝือก',
    ...ART['dorsalis-pedis'],
  },
  {
    id: 'posterior-tibial', system: 'vessel', th: 'หลอดเลือดแดงทิเบียลหลัง', en: 'Posterior tibial artery',
    info: 'วิ่งลงหลังกระดูกหน้าแข้ง ผ่านหลังตาตุ่มด้านใน (medial malleolus) ไปฝ่าเท้า',
    note: 'คลำชีพจรหลังตาตุ่มด้านใน',
    ...ART['posterior-tibial'],
  },
  {
    id: 'jugular', system: 'vessel', th: 'หลอดเลือดดำจูกูลาร์ใน', en: 'Internal jugular vein', color: '#3b6fd1',
    info: 'รับเลือดดำจากสมองและคอ วิ่งข้าง carotid artery (ด้านนอก) ลงไปรวมกับ subclavian vein',
    note: 'ใส่ central line ข้างขวานิยมกว่า เพราะวิ่งตรงลงหัวใจและไม่มี thoracic duct',
    ...ART.jugular,
  },
  {
    id: 'ivc', system: 'vessel', th: 'หลอดเลือดดำใหญ่ล่าง', en: 'Inferior vena cava', color: '#3b6fd1',
    info: 'รับเลือดดำจากขาและช่องท้องกลับหัวใจห้องบนขวา วิ่งขนานกับ aorta ทางด้านขวา',
    note: 'คนท้องนอนหงายมดลูกจะกด IVC ความดันตก (supine hypotension) ให้หนุนสะโพกขวาเอียงซ้าย',
    ...ART.ivc,
  },
  {
    id: 'median-cubital', system: 'vessel', th: 'หลอดเลือดดำข้อพับศอก', en: 'Median cubital vein', color: '#3b6fd1',
    info: 'เชื่อม cephalic กับ basilic vein ตรงข้อพับศอก',
    note: 'จุดเจาะเลือดที่นิยมที่สุด เส้นใหญ่และอยู่ตื้น',
    ...ART['median-cubital'],
  },
  {
    id: 'saphenous', system: 'vessel', th: 'หลอดเลือดดำเซฟีนัสใหญ่', en: 'Great saphenous vein', color: '#3b6fd1',
    info: 'หลอดเลือดดำที่ยาวที่สุด วิ่งด้านในขาจากหน้าตาตุ่มด้านในขึ้นไปเทเข้า femoral vein ที่ขาหนีบ',
    note: 'ใช้ทำทางเบี่ยงหลอดเลือดหัวใจ (CABG) และเป็นเส้นที่ทำ vein stripping / ablation',
    ...ART.saphenous,
  },

  /* Abdominal regions (patient's right is the viewer's left in front view) */
  {
    id: 'r-hypochondriac', system: 'region', th: 'ใต้ชายโครงขวา', en: 'Right hypochondriac',
    info: 'ตับ ถุงน้ำดี ไตขวา (ส่วนบน) hepatic flexure ของลำไส้ใหญ่',
    note: 'ปวดตรงนี้นึกถึงถุงน้ำดีอักเสบ (Murphy’s sign) หรือโรคตับ',
    front: [{ d: rect(60, 158, 22, 28) }],
  },
  {
    id: 'epigastric', system: 'region', th: 'ลิ้นปี่', en: 'Epigastric',
    info: 'กระเพาะอาหาร ตับกลีบซ้าย ตับอ่อน duodenum aorta',
    note: 'ปวดลิ้นปี่: โรคกระเพาะ ตับอ่อนอักเสบ และอย่าลืมกล้ามเนื้อหัวใจขาดเลือดที่ปวดร้าวลงมาได้',
    front: [{ d: rect(82, 158, 36, 28) }],
  },
  {
    id: 'l-hypochondriac', system: 'region', th: 'ใต้ชายโครงซ้าย', en: 'Left hypochondriac',
    info: 'ม้าม กระเพาะอาหาร (ส่วนบน) หางตับอ่อน ไตซ้าย (ส่วนบน) splenic flexure',
    front: [{ d: rect(118, 158, 22, 28) }],
  },
  {
    id: 'r-lumbar', system: 'region', th: 'บั้นเอวขวา', en: 'Right lumbar (flank)',
    info: 'ลำไส้ใหญ่ส่วน ascending ไตขวา ลำไส้เล็ก',
    note: 'ปวดบั้นเอวร้าวลงขาหนีบ นึกถึงนิ่วในท่อไต',
    front: [{ d: rect(60, 186, 22, 36) }],
  },
  {
    id: 'umbilical', system: 'region', th: 'รอบสะดือ', en: 'Umbilical',
    info: 'ลำไส้เล็ก (jejunum / ileum) ลำไส้ใหญ่ส่วน transverse aorta ส่วนล่าง',
    note: 'ไส้ติ่งอักเสบระยะแรกมักเริ่มปวดรอบสะดือ (visceral pain) ก่อนย้ายไปขวาล่าง',
    front: [{ d: rect(82, 186, 36, 36) }],
  },
  {
    id: 'l-lumbar', system: 'region', th: 'บั้นเอวซ้าย', en: 'Left lumbar (flank)',
    info: 'ลำไส้ใหญ่ส่วน descending ไตซ้าย ลำไส้เล็ก',
    front: [{ d: rect(118, 186, 22, 36) }],
  },
  {
    id: 'r-iliac', system: 'region', th: 'ขาหนีบขวา (ท้องน้อยขวา)', en: 'Right iliac (inguinal)',
    info: 'cecum ไส้ติ่ง ปลาย ileum รังไข่และท่อนำไข่ขวา',
    note: 'McBurney’s point: 1/3 ของเส้นจาก ASIS ขวาไปสะดือ (นับจาก ASIS) จุดกดเจ็บของไส้ติ่งอักเสบ',
    front: [{ d: rect(60, 222, 22, 38) }],
  },
  {
    id: 'hypogastric', system: 'region', th: 'เหนือหัวหน่าว', en: 'Hypogastric (suprapubic)',
    info: 'กระเพาะปัสสาวะ มดลูก ลำไส้ใหญ่ส่วน sigmoid',
    note: 'คลำได้ก้อนเหนือหัวหน่าวนึกถึงกระเพาะปัสสาวะเต็ม (urinary retention) หรือมดลูกโต',
    front: [{ d: rect(82, 222, 36, 38) }],
  },
  {
    id: 'l-iliac', system: 'region', th: 'ขาหนีบซ้าย (ท้องน้อยซ้าย)', en: 'Left iliac (inguinal)',
    info: 'ลำไส้ใหญ่ส่วน sigmoid รังไข่และท่อนำไข่ซ้าย',
    note: 'ปวดท้องน้อยซ้ายในผู้สูงอายุ นึกถึงลำไส้ใหญ่อักเสบชนิดมีถุงผนัง (diverticulitis)',
    front: [{ d: rect(118, 222, 22, 38) }],
  },

  /* Surgical incisions */
  {
    id: 'sternotomy', system: 'incision', th: 'แผลผ่ากลางกระดูกอก', en: 'Median sternotomy',
    info: 'ผ่าตามแนวกลางจากรอยบุ๋มเหนือกระดูกอก (suprasternal notch) ถึงใต้ xiphoid แล้วเลื่อยกระดูกอก',
    note: 'ผ่าตัดหัวใจ (CABG, เปลี่ยนลิ้นหัวใจ) ท่า supine ปิดกระดูกอกด้วย sternal wire',
    front: [{ d: 'M100 84 L100 148', line: true }],
  },
  {
    id: 'midline', system: 'incision', th: 'แผลผ่ากลางหน้าท้อง', en: 'Midline laparotomy',
    info: 'ผ่าตามแนว linea alba อ้อมสะดือ เปิดได้เร็ว ขยายขึ้นลงได้ เห็นช่องท้องทั่วถึง',
    note: 'ใช้ในผ่าตัดฉุกเฉิน (exploratory laparotomy) และบาดเจ็บช่องท้อง',
    front: [{ d: 'M100 162 L100 208 Q95 214 100 220 L100 254', line: true }],
  },
  {
    id: 'kocher', system: 'incision', th: 'แผลใต้ชายโครงขวา', en: 'Kocher (right subcostal)',
    info: 'ผ่าขนานใต้ขอบชายโครงขวาประมาณ 2 นิ้วมือ',
    note: 'ผ่าตัดถุงน้ำดีและทางเดินน้ำดีแบบเปิด ถ้าต่อไปฝั่งซ้ายด้วยเรียก rooftop / chevron (ผ่าตัดตับ ตับอ่อน)',
    front: [{ d: 'M97 168 Q86 180 68 184', line: true }],
  },
  {
    id: 'gridiron', system: 'incision', th: 'แผลผ่าไส้ติ่ง', en: 'Gridiron / Lanz (McBurney)',
    info: 'ผ่าผ่านจุด McBurney: Gridiron ผ่าเฉียงตั้งฉากกับเส้น ASIS–สะดือ ส่วน Lanz ผ่าแนวขวางตามรอยย่น ได้แผลสวยกว่า',
    note: 'Open appendectomy ปัจจุบันนิยมส่องกล้อง (laparoscopic appendectomy) มากขึ้น',
    front: [{ d: 'M75 214 L87 234', line: true }],
  },
  {
    id: 'inguinal', system: 'incision', th: 'แผลผ่าตัดไส้เลื่อนขาหนีบ', en: 'Inguinal incision',
    info: 'ผ่าขนานและอยู่เหนือ inguinal ligament ประมาณ 1–2 ซม.',
    note: 'ผ่าตัดไส้เลื่อนขาหนีบ (herniorrhaphy / Lichtenstein mesh repair) ทำได้ทั้งสองข้าง ระวังเส้นประสาท ilioinguinal',
    front: [{ d: 'M74 238 L94 248', line: true }],
  },
  {
    id: 'pfannenstiel', system: 'incision', th: 'แผลขวางเหนือหัวหน่าว', en: 'Pfannenstiel',
    info: 'ผ่าโค้งแนวขวางเหนือหัวหน่าวราว 2 นิ้วมือ ตามรอยย่นผิวหนัง แผลซ่อนในแนวขอบกางเกงใน',
    note: 'ผ่าตัดคลอด (C-section) และผ่าตัดทางนรีเวช ต้องใส่สายสวนปัสสาวะก่อน',
    front: [{ d: 'M84 252 Q100 259 116 252', line: true }],
  },
  {
    id: 'lap-ports', system: 'incision', th: 'แผลส่องกล้อง', en: 'Laparoscopic ports',
    info: 'แผลเล็ก 5–12 มม. ใส่ trocar: กล้องมักเข้าที่สะดือ ที่เหลือวางตามอวัยวะที่ผ่าตัด (ตัวอย่างนี้คือการวาง port ผ่าตัดถุงน้ำดี)',
    note: 'เติมก๊าซ CO₂ ความดันราว 12–15 mmHg ระวังการกดกะบังลมและการไหลเวียนเลือดดำกลับ',
    front: [{ d: `${ell(100, 216, 2.6, 2.6)} ${ell(100, 168, 2.2, 2.2)} ${ell(84, 176, 1.8, 1.8)} ${ell(74, 190, 1.8, 1.8)}` }],
  },
  {
    id: 'thoracotomy', system: 'incision', th: 'แผลเปิดทรวงอกด้านหลังข้าง', en: 'Posterolateral thoracotomy',
    info: 'ผ่าโค้งรอบมุมล่างของกระดูกสะบัก เข้าช่องซี่โครงที่ 4–6 ในท่าตะแคง',
    note: 'ผ่าตัดปอดและหลอดอาหารแบบเปิด ปัจจุบันหลายเคสเปลี่ยนเป็นส่องกล้อง (VATS)',
    back: [{ d: 'M90 102 Q86 136 70 146 Q64 148 60 140', line: true }],
  },
  {
    id: 'flank', system: 'incision', th: 'แผลผ่าตัดสีข้าง', en: 'Flank (loin) incision',
    info: 'ผ่าตามแนวหรือใต้ซี่โครงที่ 12 จากหลังไปด้านข้าง ในท่าตะแคงแบบ kidney position',
    note: 'ผ่าตัดไตและท่อไตส่วนบนแบบเปิด เข้าทางหลังเยื่อบุช่องท้อง (retroperitoneal)',
    back: [{ d: 'M98 176 Q84 178 66 192', line: true }],
  },
]

BODY_PARTS.push(...COLON_PARTS)

export const PART_BY_ID = new Map(BODY_PARTS.map((p) => [p.id, p]))

/** The structures of a system drawn in a view, in drawing order */
export const partsIn = (system: SystemId, view: BodyView) =>
  BODY_PARTS.filter((p) => p.system === system && p[view]?.length).sort((a, b) => (a.z ?? 0) - (b.z ?? 0))

export const hasView = (system: SystemId, view: BodyView) =>
  BODY_PARTS.some((p) => p.system === system && p[view]?.length)

/** Where a structure sits in the picture (both sides for mirrored shapes) */
export function partBox(shapes: BodyShape[] | undefined): Box | null {
  if (!shapes?.length) return null
  return unionBoxes(
    shapes.flatMap((s) => {
      const b = pathBounds(s.d)
      if (!b) return []
      const pad = s.tube ? s.tube / 2 : s.line ? 1.5 : 0
      const own = { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 }
      const mirrored = { ...own, x: 200 - own.x - own.w }
      return s.mirror === 'both' ? [own, mirrored] : s.mirror === 'flip' ? [mirrored] : [own]
    }),
  )
}
