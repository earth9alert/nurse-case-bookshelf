/**
 * Positioning a patient on the operating table: how each position is set up, and which places need
 * padding or watching. Every line comes from the sources it names; nothing here is a dose or an
 * order, and the hospital's own guideline and the team in the room always come first.
 */

import { POSITION_SHORT, type PositionId } from './positionNames'

export type { PositionId }

export type SourceId =
  | 'aorn' | 'asa' | 'upstate' | 'basics' | 'frontiers' | 'psnet' | 'vumc' | 'nysora'
  | 'approach' | 'neckup' | 'facedown' | 'bjs' | 'nhs' | 'ao' | 'pudendal' | 'asatt' | 'steris' | 'nerves'

export const POSITION_SOURCES: Record<SourceId, { short: string; name: string; url: string }> = {
  aorn: {
    short: 'AORN',
    name: 'AORN Positioning Pocket Cards จาก Guideline for Patient Positioning (2022)',
    url: 'https://www.aorn.org/docs/globalsurgicalconferenceexpolibraries/expo-2023/digital-bag/AORN-Positioning-Pocket-Card-042723.pdf',
  },
  asa: {
    short: 'ASA',
    name: 'ASA Practice Advisory เรื่องป้องกันเส้นประสาทบาดเจ็บ (2018) อ่านจากบทสรุปของ Medical Dialogues',
    url: 'https://speciality.medicaldialogues.in/prevention-of-perioperative-peripheral-neuropathies-asa-guideline',
  },
  upstate: {
    short: 'Upstate',
    name: 'Upstate Medical University: Positioning Patients in Surgery (อ้างอิง AORN 2020)',
    url: 'https://www.upstate.edu/medstaff/pdf/patientpositioning.pdf',
  },
  basics: {
    short: 'Upstate ฉบับก่อน',
    name: 'Upstate Medical University: The Basics of Positioning Patients in Surgery (ฉบับก่อนหน้า)',
    url: 'https://www.upstate.edu/medstaff/pdf/the-basics-of-positioning-FINAL.pdf',
  },
  frontiers: {
    short: 'Frontiers',
    name: 'Fazzalari และคณะ, Mitigating perioperative pressure injuries, Frontiers in Surgery (2025)',
    url: 'https://www.frontiersin.org/journals/surgery/articles/10.3389/fsurg.2025.1513082/full',
  },
  psnet: {
    short: 'AHRQ',
    name: 'AHRQ PSNet: Missed Compartment Syndrome after Steep Lithotomy Position (2024)',
    url: 'https://psnet.ahrq.gov/web-mm/missed-compartment-syndrome-after-steep-lithotomy-position-laparoscopic-gynecological',
  },
  vumc: {
    short: 'Vanderbilt',
    name: 'Vanderbilt Global Surgical Atlas: Lateral Decubitus Position',
    url: 'https://www.vumc.org/global-surgical-atlas/sites/default/files/public_files/PDF/Lateral%20Decubitus%20Position.pdf',
  },
  approach: {
    short: 'Vanderbilt (ตรวจก่อนปูผ้า)',
    name: 'Vanderbilt Global Surgical Atlas: Approach to Positioning the Patient and the Surgeon',
    url: 'https://www.vumc.org/global-surgical-atlas/sites/default/files/public_files/PDF/Section-%20Positioning%20the%20Patient%20and%20the%20Surgeon.pdf',
  },
  neckup: {
    short: 'Vanderbilt (นอนหงาย)',
    name: 'Vanderbilt Global Surgical Atlas: Supine Position',
    url: 'https://www.vumc.org/global-surgical-atlas/sites/default/files/public_files/PDF/Supine%20Position.pdf',
  },
  facedown: {
    short: 'Vanderbilt (นอนคว่ำ)',
    name: 'Vanderbilt Global Surgical Atlas: Prone Position',
    url: 'https://www.vumc.org/global-surgical-atlas/sites/default/files/public_files/PDF/Prone%20Position.pdf',
  },
  bjs: {
    short: 'BJS',
    name: 'Gill และคณะ, Avoiding, diagnosing and treating well leg compartment syndrome after pelvic surgery, BJS (2019)',
    url: 'https://doi.org/10.1002/bjs.11177',
  },
  nhs: {
    short: 'NHS Wales',
    name: 'Swansea Bay University Health Board: SOP for Safe Positioning of Patients Undergoing Lower Segment Caesarean Section (2025)',
    url: 'https://wisdom.nhs.wales/health-board-guidelines/swansea-bay-maternity-file/sop-for-safe-positioning-of-patients-undergoing-lower-segment-caesarean-section/',
  },
  ao: {
    short: 'AO',
    name: 'AO Surgery Reference: Supine position on fracture table',
    url: 'https://surgeryreference.aofoundation.org/orthopedic-trauma/adult-trauma/proximal-femur/preparation/supine-position-on-fracture-table',
  },
  pudendal: {
    short: 'Attenasio',
    name: 'Attenasio และคณะ, เรื่องเสาค้ำฝีเย็บกับเส้นประสาท pudendal, Patient Safety in Surgery (2023)',
    url: 'https://doi.org/10.1186/s13037-023-00355-y',
  },
  asatt: {
    short: 'ASATT',
    name: 'ASATT Sensor (Spring 2021): Nephrectomy',
    url: 'https://asatt.memberclicks.net/assets/docs/2021sensors/2021SpringSensor_Nephrectomy_withQuiz.pdf',
  },
  steris: {
    short: 'STERIS',
    name: 'STERIS: Complete Guide to Patient Positioning (เอกสารของบริษัทผู้ผลิตเตียงผ่าตัด)',
    url: 'https://www.steris.com/healthcare/knowledge-center/surgical-equipment/complete-guide-to-patient-positioning',
  },
  nerves: {
    short: 'OpenAnesthesia',
    name: 'OpenAnesthesia: Peripheral nerve injuries from positioning',
    url: 'https://www.openanesthesia.org/keywords/peripheral-nerve-injuries-from-positioning/',
  },
  nysora: {
    short: 'NYSORA',
    name: 'NYSORA: Beach chair position',
    url: 'https://nysora.com/anesthesia/beach-chair-position/',
  },
}

/** Places on the body the model can point at */
export type SpotId =
  | 'occiput' | 'face' | 'eye' | 'ear' | 'neck' | 'scapula' | 'shoulder' | 'armpit' | 'chest' | 'belly' | 'elbow' | 'wrist' | 'fingers'
  | 'perineum' | 'flank' | 'sacrum' | 'buttock' | 'hip' | 'hipbone' | 'groin' | 'knee' | 'kneeback' | 'fibula' | 'calf' | 'shin' | 'heel' | 'ankle' | 'sole' | 'toes'

/** Pressed on, a nerve pressed or stretched, or something else to keep an eye on */
export type PointKind = 'pressure' | 'nerve' | 'watch'

export const POINT_KINDS: Record<PointKind, string> = { pressure: 'จุดกดทับ', nerve: 'เส้นประสาท', watch: 'ต้องเฝ้าดู' }

/** Nerves that can be seen under the model's skin */
export type NerveId = 'plexus' | 'ulnar' | 'median' | 'radial' | 'sciatic' | 'peroneal' | 'tibial' | 'femoral' | 'lfc' | 'pudendal'

export const NERVE_NAMES: Record<NerveId, string> = {
  plexus: 'brachial plexus', ulnar: 'ulnar nerve', median: 'median nerve', radial: 'radial nerve', sciatic: 'sciatic nerve',
  peroneal: 'peroneal nerve', tibial: 'tibial nerve', femoral: 'femoral nerve', lfc: 'lateral femoral cutaneous nerve', pudendal: 'pudendal nerve',
}

export interface PosePoint {
  spot: SpotId
  /** The side of the patient it is shown on; both sides are meant unless `one` */
  side?: 'L' | 'R'
  one?: boolean
  kind: PointKind
  name: string
  why: string
  how: string
  from: SourceId[]
  /** Nerves to light up under the skin */
  nerve?: NerveId[]
}

export interface Position {
  id: PositionId
  /** On its button */
  short: string
  name: string
  en: string
  /** Operations it is often used for */
  use: string
  points: PosePoint[]
  /** Things to have in the room before the patient comes */
  prep: string[]
  /** What to look at again during the operation, and how often at the least */
  recheck: { minutes: number; what: string; from: SourceId[] }
  steps: string[]
  stepsFrom: SourceId[]
}

export const POSITIONS: Position[] = [
  {
    id: 'supine', short: POSITION_SHORT.supine, name: 'นอนหงาย', en: 'Supine',
    use: 'ช่องท้อง เต้านม คอ แขน ขา ท่าที่ใช้บ่อยที่สุด',
    points: [
      { spot: 'occiput', kind: 'pressure', name: 'ท้ายทอย', why: 'รับน้ำหนักศีรษะทั้งเคส พบแผลกดทับได้', how: 'ใช้ที่รองศีรษะแบบกระจายแรงกด ให้ศีรษะและคออยู่แนวตรง', from: ['upstate', 'aorn'] },
      { spot: 'scapula', side: 'R', kind: 'pressure', name: 'สะบัก', why: 'กระดูกชิดผิวหนัง กดกับเบาะตลอดเวลา', how: 'ใช้เบาะกระจายแรงกด และไม่ปูผ้าซ้อนหลายชั้น เพราะทำให้เบาะช่วยได้น้อยลง', from: ['upstate', 'frontiers'] },
      { spot: 'armpit', side: 'R', kind: 'nerve', name: 'รักแร้ (brachial plexus)', why: 'เส้นประสาทถูกยืดเมื่อกางแขนเกิน 90° ที่วางแขนสูงต่ำกว่าเตียง หรือศีรษะหันไปด้านข้าง', how: 'กางแขนไม่เกิน 90° ปรับที่วางแขนให้เท่าระดับเบาะ และจัดศีรษะให้ตรง', from: ['aorn', 'asa', 'upstate'], nerve: ['plexus'] },
      { spot: 'elbow', side: 'R', kind: 'nerve', name: 'ศอก (ulnar nerve)', why: 'เส้นประสาทอยู่ตื้นในร่องด้านในของศอก ถูกกดกับขอบแข็งได้ง่าย', how: 'หงายฝ่ามือบนที่วางแขนที่บุนุ่ม รองศอก ไม่เหยียดศอกจนสุด ถ้าเก็บแขนข้างตัวให้แขนท่อนล่างอยู่ท่ากลาง', from: ['asa', 'aorn', 'frontiers'], nerve: ['ulnar'] },
      { spot: 'sacrum', kind: 'pressure', name: 'กระดูกก้นกบ', why: 'รับน้ำหนักลำตัว และเจอทั้งแรงกด แรงเสียดสี และความชื้น', how: 'ใช้เบาะกระจายแรงกด และไม่ให้น้ำยาทาผิวขังใต้ตัว', from: ['upstate', 'frontiers'] },
      { spot: 'heel', side: 'R', kind: 'pressure', name: 'ส้นเท้า', why: 'พื้นที่เล็ก กระดูกชิดผิวหนัง', how: 'รองใต้น่องให้ส้นเท้าลอยพ้นเบาะ ไม่ไขว้ข้อเท้า', from: ['aorn', 'frontiers'] },
    ],
    prep: ['ที่รองศีรษะ', 'ที่วางแขนบุนุ่ม 2 ข้าง พร้อมสายรัด', 'หมอนรองใต้น่องและเข่า', 'สายกันตกพร้อมผ้ารอง'],
    recheck: { minutes: 120, what: 'ท้ายทอย ก้นกบ ส้นเท้า และมุมกางแขน', from: ['basics'] },
    steps: [
      'ศีรษะและคออยู่แนวตรง',
      'ถ้ากางแขน ให้หงายฝ่ามือ ไม่เกิน 90° และไม่ยกแขนเหนือศีรษะ',
      'งอเข่าเล็กน้อย 5–10° ขาขนานกัน ไม่ไขว้ข้อเท้า',
      'ยกส้นเท้าให้พ้นเบาะ และไม่ให้ปลายเท้าตกหรือกระดกเกิน',
      'รัดสายกันตกเหนือเข่าราว 5 ซม. มีผ้ารองระหว่างสายกับผิวหนัง',
    ],
    stepsFrom: ['aorn', 'basics'],
  },
  {
    id: 'trendelenburg', short: POSITION_SHORT.trendelenburg, name: 'นอนหงายหัวต่ำ', en: 'Trendelenburg',
    use: 'ผ่าตัดส่องกล้องในอุ้งเชิงกราน และช่องท้องส่วนล่าง',
    points: [
      { spot: 'shoulder', side: 'R', kind: 'nerve', name: 'ไหล่ (brachial plexus)', why: 'ตัวไหลลงไปทางศีรษะ ถ้ามีที่ยันไหล่จะกดและยืดเส้นประสาท', how: 'ไม่ใช้ที่ยันไหล่ (shoulder brace) กันตัวเลื่อนด้วยเบาะกันลื่นแทน', from: ['aorn', 'asa', 'upstate'], nerve: ['plexus'] },
      { spot: 'sacrum', kind: 'pressure', name: 'แผ่นหลังและก้นกบ', why: 'ตัวเลื่อนลง ผิวหนังถูกดึงรั้ง (shear) และเสียดสีกับเบาะ', how: 'รองด้วยโฟมลอน เจล หรือเบาะสุญญากาศที่ออกแบบมากันเลื่อน', from: ['aorn', 'upstate'] },
      { spot: 'eye', side: 'R', kind: 'watch', name: 'ตาและใบหน้า', why: 'เลือดคั่งที่ศีรษะ ความดันลูกตาสูงขึ้น ตา ริมฝีปาก ลิ้น และกล่องเสียงบวมได้', how: 'อยู่ท่านี้ให้สั้นที่สุดเท่าที่ทำได้ ยิ่งนานยิ่งเสี่ยงต่อการมองเห็น', from: ['upstate'] },
      { spot: 'chest', side: 'R', kind: 'watch', name: 'ทรวงอก', why: 'อวัยวะในท้องดันกะบังลม ทำให้หายใจแลกเปลี่ยนแก๊สได้น้อยลง', how: 'เอียงเตียงเท่าที่ต้องใช้ มุม 30–45° ถือว่าชันและเสี่ยงมากขึ้น', from: ['upstate'] },
      { spot: 'wrist', side: 'R', kind: 'pressure', name: 'ข้อมือ', why: 'สายที่รัดรอบข้อมือจะรับแรงดึงเมื่อตัวเลื่อน', how: 'ไม่รัดรอบข้อมือ เก็บแขนข้างตัวด้วยผ้าขวางเตียงหรือที่กั้นแขน', from: ['aorn'] },
    ],
    prep: ['เบาะกันเลื่อน เช่น โฟมลอนหรือเจล', 'ผ้าขวางเตียงหรือที่กั้นแขน', 'ที่รองศีรษะ', 'หมอนรองใต้น่อง', 'สายกันตกพร้อมผ้ารอง'],
    recheck: { minutes: 120, what: 'ตัวเลื่อนไปทางศีรษะไหม ใบหน้าบวมไหม', from: ['basics', 'neckup'] },
    steps: [
      'เก็บแขนทั้งสองข้างไว้ข้างตัว ด้วยผ้าขวางเตียงหรือที่กั้นแขน',
      'ใช้เบาะกันเลื่อน เช่น โฟมลอน เจล หรือเบาะสุญญากาศ',
      'ไม่ใช้ที่ยันไหล่ และไม่รัดรอบข้อมือ',
      'เอียงเตียงเท่าที่ต้องใช้ และให้สั้นที่สุดเท่าที่ทำได้',
    ],
    stepsFrom: ['aorn', 'upstate'],
  },
  {
    id: 'reverse', short: POSITION_SHORT.reverse, name: 'นอนหงายหัวสูง', en: 'Reverse Trendelenburg',
    use: 'ถุงน้ำดี กระเพาะอาหาร ช่องท้องส่วนบน ศีรษะและคอ',
    points: [
      { spot: 'sole', side: 'R', kind: 'nerve', name: 'ฝ่าเท้าและข้อเท้า', why: 'เท้ายันน้ำหนักตัว ข้อเท้าที่งอผิดท่ากดเส้นประสาท peroneal และ tibial ได้', how: 'ใช้ที่ยันเท้าที่บุนุ่ม และดูเท้าเป็นระยะตลอดเคส', from: ['aorn', 'upstate'], nerve: ['peroneal', 'tibial'] },
      { spot: 'sacrum', kind: 'pressure', name: 'ก้นกบ', why: 'ตัวเลื่อนลงไปทางปลายเท้า ผิวหนังถูกดึงรั้ง', how: 'รองหมอนใบเล็กใต้เข่าและหลังส่วนล่าง ช่วยกันตัวเลื่อน', from: ['upstate'] },
      { spot: 'calf', side: 'R', kind: 'watch', name: 'ขาทั้งสองข้าง', why: 'เลือดค้างที่ขาเพราะขาอยู่ต่ำกว่าหัวใจ', how: 'ผู้ป่วยผ่าตัดทุกคนเสี่ยงลิ่มเลือดในหลอดเลือดดำ ทำตามแผนป้องกันของทีม', from: ['upstate'] },
      { spot: 'heel', side: 'R', kind: 'pressure', name: 'ส้นเท้า', why: 'จุดกดทับเดียวกับท่านอนหงาย', how: 'รองใต้น่องให้ส้นเท้าลอยพ้นเบาะ', from: ['aorn', 'upstate'] },
    ],
    prep: ['ที่ยันเท้าบุนุ่ม', 'หมอนใบเล็กรองหลังส่วนล่างและใต้เข่า', 'ที่รองศีรษะ', 'ผ้าขวางเตียงหรือที่กั้นแขน', 'สายกันตกพร้อมผ้ารอง'],
    recheck: { minutes: 120, what: 'เท้า และตัวเลื่อนลงไหม ถ้ากางแขนอยู่ ตัวที่เลื่อนลงทำให้แขนกางเกิน 90° ได้', from: ['basics', 'neckup'] },
    steps: [
      'ติดที่ยันเท้าที่บุนุ่ม ให้ฝ่าเท้าวางเต็มและข้อเท้าอยู่ท่าปกติ',
      'รองหมอนใบเล็กใต้เข่าและหลังส่วนล่าง',
      'รัดสายกันตกเหนือเข่าราว 5 ซม.',
      'ดูเท้าเป็นระยะตลอดเคส',
    ],
    stepsFrom: ['aorn', 'upstate'],
  },
  {
    id: 'lithotomy', short: POSITION_SHORT.lithotomy, name: 'ขึ้นขาหยั่ง', en: 'Lithotomy',
    use: 'นรีเวช ทางเดินปัสสาวะ ทวารหนัก และฝีเย็บ',
    points: [
      { spot: 'fibula', side: 'R', kind: 'nerve', name: 'ข้างเข่าด้านนอก (peroneal nerve)', why: 'เส้นประสาทพาดผ่านหัวกระดูก fibula ถูกกดกับขาหยั่งแล้วทำให้เท้าตก (foot drop) ได้', how: 'รองนุ่มตรงหัวกระดูก fibula และไม่ให้ขาพิงเสาขาหยั่ง', from: ['asa', 'aorn', 'psnet', 'upstate'], nerve: ['peroneal'] },
      { spot: 'calf', side: 'R', kind: 'watch', name: 'น่อง (compartment syndrome)', why: 'ขายกสูง เลือดไปเลี้ยงน้อยลง เสี่ยงมากขึ้นเมื่อผ่าตัดเกิน 3 ชั่วโมง', how: 'ใช้ขาหยั่งแบบรองเท้าบูตที่รับขาเป็นพื้นที่กว้าง ไม่พันขาแน่น และปรับเตียงกลับแนวราบทุก 3 ชั่วโมง', from: ['psnet', 'aorn'] },
      { spot: 'groin', side: 'R', kind: 'nerve', name: 'สะโพกและหลังต้นขา (sciatic nerve)', why: 'งอสะโพกมากพร้อมเหยียดเข่า กล้ามเนื้อหลังต้นขาตึงและดึงเส้นประสาท', how: 'ไม่งอ หมุน หรือกางสะโพกมากเกินไป และดูมุมสะโพกกับเข่าไปพร้อมกัน', from: ['aorn', 'asa'], nerve: ['sciatic'] },
      { spot: 'sacrum', kind: 'pressure', name: 'ก้นกบ', why: 'ถ้าก้นเลยขอบเตียง ก้นกบจะไม่มีอะไรรับ', how: 'ให้ก้นอยู่พอดีรอยพับเตียงท่อนล่าง และเบาะรับก้นกบเต็มที่', from: ['aorn'] },
      { spot: 'fingers', side: 'R', kind: 'watch', name: 'นิ้วมือ', why: 'นิ้วถูกหนีบได้ตอนปรับเตียงท่อนขาขึ้นลง', how: 'วางแขนบนที่วางแขน ไม่เก็บมือไว้ข้างสะโพก และมองเห็นมือก่อนปรับเตียงทุกครั้ง', from: ['psnet', 'upstate'] },
      { spot: 'heel', side: 'R', kind: 'watch', name: 'ส้นเท้า', why: 'ขายิ่งสูง ความดันเลือดที่ขายิ่งลดลง', how: 'ให้ส้นเท้าอยู่ต่ำที่สุดเท่าที่ทำได้', from: ['aorn', 'psnet'] },
    ],
    prep: ['ขาหยั่งแบบรองเท้าบูต 2 ข้าง พร้อมตัวยึดรางเตียง', 'เจลรองก้นกบ', 'ที่วางแขนบุนุ่ม 2 ข้าง', 'ที่รองศีรษะ', 'คนช่วยยกขาอย่างน้อย 2 คน'],
    recheck: { minutes: 120, what: 'น่อง ข้างเข่า และจดเวลาที่ยกขาขึ้น', from: ['basics', 'bjs'] },
    steps: [
      'เลื่อนก้นให้พอดีรอยพับเตียงท่อนล่าง',
      'ปรับขาหยั่งสองข้างให้สูงเท่ากัน',
      'ยกขาขึ้นช้า ๆ พร้อมกันทั้งสองข้าง ใช้อย่างน้อย 1 คนต่อขา 1 ข้าง',
      'ไม่รัดสายกันตกพาดอกหรือท้อง',
      'ลองเอียงเตียงก่อนปูผ้า ดูว่าตัวเลื่อน แขนขาถูกหนีบ หรือหายใจและความดันเปลี่ยนไหม',
      'ตอนลง: เอาขาออกช้า ๆ พร้อมกัน รวบขาชิดกันก่อน แล้วค่อยลดลงพร้อมกัน ใช้อย่างน้อย 2 คน',
    ],
    stepsFrom: ['aorn', 'upstate'],
  },
  {
    id: 'lateral', short: POSITION_SHORT.lateral, name: 'นอนตะแคง', en: 'Lateral decubitus',
    use: 'ไต ทรวงอก และข้อสะโพก',
    points: [
      { spot: 'ear', side: 'R', one: true, kind: 'pressure', name: 'หูและตาข้างล่าง', why: 'ใบหูพับหรือลูกตาถูกกดได้โดยไม่มีใครเห็น', how: 'ยกศีรษะดูว่าใบหูแบนราบ ไม่มีอะไรกดตา จมูก ปาก และหนุนให้คอตรง', from: ['vumc', 'aorn'] },
      { spot: 'armpit', side: 'R', one: true, kind: 'nerve', name: 'ใต้รักแร้ข้างล่าง (brachial plexus)', why: 'น้ำหนักลำตัวกดไหล่และเส้นประสาทข้างล่าง', how: 'สอด axillary roll ใต้ทรวงอก ต่ำกว่ารักแร้ ระดับซี่โครงที่ 7–9 ไม่ใช่ในรักแร้', from: ['aorn', 'vumc', 'upstate'], nerve: ['plexus'] },
      { spot: 'elbow', side: 'L', kind: 'nerve', name: 'ศอกทั้งสองข้าง (ulnar nerve)', why: 'ร่องด้านในของศอกถูกขอบที่วางแขนกดได้', how: 'วางแขนบนที่วางแขนสองชั้นที่ขนานกัน กางน้อยกว่า 90° และดูร่องศอกให้พ้นขอบ', from: ['aorn', 'vumc'], nerve: ['ulnar'] },
      { spot: 'chest', side: 'R', kind: 'pressure', name: 'เต้านมและหน้าท้อง', why: 'ถูกทับ หรือห้อยพ้นขอบเตียงได้', how: 'จัดไม่ให้ถูกกด และไม่ให้ห้อยพ้นขอบเตียง', from: ['aorn'] },
      { spot: 'hip', side: 'R', one: true, kind: 'pressure', name: 'สะโพกข้างล่าง', why: 'ปุ่มกระดูกสะโพกรับน้ำหนักลำตัวส่วนล่างทั้งหมด', how: 'รองใต้สะโพก และคาดสายกันตกพาดสะโพก', from: ['frontiers', 'aorn', 'vumc'] },
      { spot: 'fibula', side: 'R', one: true, kind: 'nerve', name: 'ข้างเข่าข้างล่าง (peroneal nerve)', why: 'หัวกระดูก fibula กดกับเบาะโดยตรง', how: 'รองใต้เข่าข้างล่าง และสอดหมอนระหว่างขาสองข้าง', from: ['aorn', 'asa', 'vumc'], nerve: ['peroneal'] },
      { spot: 'ankle', side: 'R', one: true, kind: 'pressure', name: 'ตาตุ่มข้างล่าง', why: 'กระดูกชิดผิวหนัง กดกับเบาะตลอดเคส', how: 'รองใต้ข้อเท้าและเท้าข้างล่าง ไม่ให้เท้าห้อย', from: ['aorn', 'frontiers', 'vumc'] },
    ],
    prep: ['ที่หนุนศีรษะหนาพอให้คอตรง', 'axillary roll', 'ที่วางแขนสองชั้น', 'หมอนคั่นขา', 'เจลรองสะโพก เข่า และข้อเท้าข้างล่าง', 'สายกันตกพาดสะโพก'],
    recheck: { minutes: 120, what: 'หูและตาข้างล่าง รักแร้ข้างล่าง และหัวกระดูก fibula', from: ['basics'] },
    steps: [
      'พลิกตัวพร้อมกันทั้งทีม ให้ทีมวิสัญญีเป็นคนนำ ประคองศีรษะและท่อช่วยหายใจ',
      'หนุนศีรษะให้คอและแนวกระดูกสันหลังตรง',
      'สอด axillary roll ใต้ทรวงอก ต่ำกว่ารักแร้',
      'งอสะโพกและเข่าของขาข้างล่าง เหยียดขาข้างบน แล้วสอดหมอนคั่น (แบบ AORN ส่วน Vanderbilt งอขาข้างบนแทน ให้ถามทีมก่อน)',
      'คาดสายกันตกพาดสะโพก แล้วดูทั้งตัวจากหัวถึงเท้าอีกรอบ',
    ],
    stepsFrom: ['aorn', 'vumc'],
  },
  {
    id: 'prone', short: POSITION_SHORT.prone, name: 'นอนคว่ำ', en: 'Prone',
    use: 'กระดูกสันหลัง หลังศีรษะ ด้านหลังของแขนขา และทวารหนัก',
    points: [
      { spot: 'eye', side: 'R', kind: 'watch', name: 'ตาและใบหน้า', why: 'ลูกตาที่ถูกกดอาจทำให้ตาบอดถาวร หน้าผากกับคางก็กดทับได้', how: 'ใช้ที่รองหน้าที่ไม่กดตา ไม่ใช้แบบเกือกม้า และตรวจตาเป็นระยะ', from: ['aorn', 'frontiers', 'upstate'] },
      { spot: 'chest', side: 'R', kind: 'pressure', name: 'หน้าอกและเต้านม', why: 'น้ำหนักลำตัวกดลงด้านหน้า ทำให้หายใจลำบาก', how: 'รองหมอนยาวสองข้าง จากกระดูกไหปลาร้าถึงสันสะโพก ให้ท้องลอยและปอดขยายได้เต็มที่', from: ['aorn', 'frontiers'] },
      { spot: 'elbow', side: 'R', kind: 'nerve', name: 'ไหล่และศอก', why: 'เส้นประสาท ulnar และ brachial plexus ถูกกดหรือยืดได้ในท่านี้', how: 'วางแขนบนที่วางแขนขนานกับเตียง หรือเก็บข้างตัว และรองใต้ศอก', from: ['aorn', 'frontiers', 'asa'], nerve: ['plexus', 'ulnar'] },
      { spot: 'hipbone', side: 'R', kind: 'pressure', name: 'สันกระดูกสะโพก', why: 'รับน้ำหนักตัวส่วนล่าง และกดเส้นประสาทหน้าขา (lateral femoral cutaneous) ได้', how: 'รองนุ่มใต้สันสะโพก และจัดอวัยวะเพศไม่ให้ถูกกดหรือบิด', from: ['frontiers', 'aorn'], nerve: ['lfc'] },
      { spot: 'knee', side: 'R', kind: 'pressure', name: 'หัวเข่า', why: 'กระดูกสะบ้ากดกับเบาะโดยตรง', how: 'รองนุ่มใต้เข่าทั้งสองข้าง', from: ['aorn', 'frontiers'] },
      { spot: 'toes', side: 'R', kind: 'pressure', name: 'ปลายเท้า', why: 'นิ้วเท้ายันกับเบาะทั้งเคส', how: 'รองหมอนใต้หน้าแข้งให้ปลายเท้าลอยพ้นเบาะ', from: ['aorn', 'frontiers'] },
    ],
    prep: ['ที่รองหน้าแบบไม่กดตา', 'หมอนยาวรองอกถึงสะโพก 2 ใบ', 'ที่วางแขนบุนุ่ม 2 ข้าง', 'เจลรองเข่า', 'หมอนรองหน้าแข้ง', 'เปลนอนสำรองไว้ใกล้มือ'],
    recheck: { minutes: 60, what: 'ใบหน้าและตา โดยทีมวิสัญญี', from: ['facedown'] },
    steps: [
      'เตรียมเปลนอนไว้ใกล้มือ เผื่อต้องพลิกกลับทันที',
      'รองหมอนยาวสองข้าง จากไหปลาร้าถึงสันสะโพก',
      'ให้ศีรษะอยู่ระดับเดียวกับลำตัวหรือสูงกว่า ถ้าทำได้',
      'จัดเต้านม หน้าท้อง และอวัยวะเพศไม่ให้ถูกกดหรือบิด',
      'รองเข่า แล้วรองใต้หน้าแข้งให้ปลายเท้าลอย',
      'ตรวจตาหลังจัดท่าเสร็จ และตรวจซ้ำเป็นระยะ',
    ],
    stepsFrom: ['aorn'],
  },
  {
    id: 'sitting', short: POSITION_SHORT.sitting, name: 'กึ่งนั่ง', en: 'Beach chair / Sitting',
    use: 'ข้อไหล่ และงานศัลยกรรมประสาทบางชนิด',
    points: [
      { spot: 'ear', side: 'R', kind: 'pressure', name: 'ใบหน้า หู และคอ', why: 'ที่ยึดศีรษะและสายรัดกดหน้า หู คอได้', how: 'ดูว่าสายไม่กดหู ตา และคอไม่ก้มหรือหันมากเกินไป', from: ['upstate', 'nysora'] },
      { spot: 'neck', side: 'R', kind: 'watch', name: 'ความดันที่สมอง', why: 'สมองอยู่สูงกว่าแขนที่วัดความดัน ค่าที่สมองต่ำกว่าราว 0.77 mmHg ต่อทุก 1 ซม.', how: 'ยกศีรษะเท่าที่จำเป็น และปรับหลังเตียงพร้อมกับทีมวิสัญญี', from: ['nysora', 'aorn'] },
      { spot: 'buttock', side: 'R', kind: 'pressure', name: 'ก้น', why: 'รับน้ำหนักตัวเกือบทั้งหมด และเลื่อนลงจนผิวถูกดึงรั้ง', how: 'รองนุ่มใต้ก้น และดูสายกันตกพาดต้นขาให้แน่นพอดี', from: ['aorn', 'upstate'] },
      { spot: 'elbow', side: 'R', kind: 'nerve', name: 'แขนข้างที่ไม่ผ่า', why: 'แขนตกข้างเตียง หรือเส้นประสาทถูกกดได้', how: 'งอแขนพาดลำตัว รองศอก และยึดไว้ไม่ให้ตก', from: ['aorn', 'asa'], nerve: ['ulnar'] },
      { spot: 'kneeback', side: 'R', kind: 'nerve', name: 'ข้อพับเข่า', why: 'แรงกดหลังเข่า หรือเข่าที่เหยียดเกิน กระทบเส้นประสาท peroneal', how: 'งอเข่า 30° และรองใต้ต้นขากับน่องแทนการหนุนตรงข้อพับ', from: ['aorn', 'upstate'], nerve: ['peroneal', 'tibial'] },
      { spot: 'calf', side: 'R', kind: 'watch', name: 'ขาทั้งสองข้าง', why: 'เลือดค้างที่ขา ความดันตกได้ และมีโอกาสเกิดฟองอากาศในหลอดเลือดดำ', how: 'รองขาไว้ให้ดี และทำตามแผนป้องกันลิ่มเลือดของทีม', from: ['upstate', 'nysora'] },
    ],
    prep: ['ที่ยึดศีรษะ', 'เจลรองก้น', 'หมอนรองใต้ต้นขาและน่อง', 'สายกันตกพาดต้นขา'],
    recheck: { minutes: 120, what: 'คอ สายที่ใบหน้า ก้น และตัวเลื่อนลงไหม', from: ['basics'] },
    steps: [
      'ยกหลังเตียงเท่าที่จำเป็น',
      'งอเข่า 30°',
      'รองใต้ก้น',
      'งอแขนพาดลำตัวและยึดไว้',
      'ตรวจตำแหน่งและความแน่นของสายกันตกที่พาดต้นขา',
    ],
    stepsFrom: ['aorn'],
  },
  {
    id: 'neck', short: POSITION_SHORT.neck, name: 'นอนหงายแหงนคอ', en: 'Supine, neck extended',
    use: 'ต่อมไทรอยด์ คอ และเจาะคอ',
    points: [
      { spot: 'occiput', kind: 'watch', name: 'ท้ายทอยและกระดูกคอ', why: 'ถ้าศีรษะลอย กระดูกคอจะรับน้ำหนักศีรษะไว้เอง และบาดเจ็บได้', how: 'กดหน้าผากเบา ๆ ถ้าศีรษะขยับลงได้อีก แปลว่าคอรับน้ำหนักอยู่ ให้เสริมใต้วงรองศีรษะให้สูงขึ้น', from: ['approach', 'neckup'] },
      { spot: 'scapula', side: 'R', kind: 'pressure', name: 'หมอนใต้ไหล่', why: 'หมอนใบนี้ทำให้คอแหงน ส่วนศีรษะต้องมีวงรองรับไว้ต่างหาก', how: 'วางขวางใต้ไหล่ ใช้คู่กับวงรองศีรษะเสมอ ยิ่งแหงนมากยิ่งต้องดูว่าศีรษะมีที่รับ', from: ['neckup'] },
      { spot: 'eye', side: 'R', kind: 'watch', name: 'ตาและท่อช่วยหายใจ', why: 'เปลือกตาที่ปิดไม่สนิทและท่อที่ยึดไม่แน่นเป็นอันตราย', how: 'ปิดเปลือกตาด้วยเทป และยึดท่อช่วยหายใจให้แน่นก่อนจัดคอ', from: ['neckup'] },
      { spot: 'neck', side: 'R', kind: 'watch', name: 'ฟองอากาศในหลอดเลือดดำ', why: 'ยกหัวสูงแล้วความดันในหลอดเลือดดำที่คอต่ำ ถ้าหลอดเลือดฉีก อากาศถูกดูดเข้าไปได้', how: 'บอกทีมวิสัญญีทุกครั้งที่ปรับหัวสูง และเฝ้าดูเป็นพิเศษเมื่อผ่าใกล้หลอดเลือดดำใหญ่', from: ['neckup'] },
      { spot: 'elbow', side: 'R', kind: 'nerve', name: 'ศอก (ulnar nerve)', why: 'แขนเก็บข้างตัว ร่องศอกถูกขอบที่กั้นแขนกดได้', how: 'ให้น้ำหนักแขนอยู่บนเบาะ ไม่ใช่บนที่กั้นแขน รองนุ่ม และให้แขนท่อนล่างอยู่ท่ากลาง หัวแม่มือชี้ขึ้น', from: ['neckup', 'asa'], nerve: ['ulnar'] },
      { spot: 'heel', side: 'R', kind: 'pressure', name: 'ส้นเท้า', why: 'จุดกดทับเดียวกับท่านอนหงาย', how: 'รองใต้น่องให้ส้นเท้าลอยพ้นเบาะ', from: ['aorn', 'frontiers'] },
    ],
    prep: ['หมอนรองไหล่', 'วงรองศีรษะ และผ้าพับสำหรับเสริมให้สูงขึ้น', 'ผ้าขวางเตียงหรือที่กั้นแขน', 'หมอนรองใต้น่อง', 'สายกันตกพร้อมผ้ารอง'],
    recheck: { minutes: 120, what: 'ศีรษะยังมีวงรองรับอยู่ไหม โดยเฉพาะหลังปรับเตียง', from: ['neckup', 'basics'] },
    steps: [
      'เก็บแขนข้างตัว หัวแม่มือชี้ขึ้น ไม่ให้มีอะไรกดร่องศอก',
      'สอดหมอนขวางใต้ไหล่ให้คอแหงน',
      'รองศีรษะด้วยวงรองหรือเจล แล้วกดหน้าผากเบา ๆ ดูว่าศีรษะไม่ขยับลงอีก',
      'ปรับหัวสูงตามที่ศัลยแพทย์ต้องการ และบอกทีมวิสัญญีก่อนปรับ',
      'ทดสอบที่หน้าผากซ้ำอีกครั้งหลังปรับเตียง',
    ],
    stepsFrom: ['neckup', 'approach'],
  },
  {
    id: 'lloyd', short: POSITION_SHORT.lloyd, name: 'ขาหยั่งต่ำ หัวต่ำ', en: 'Lloyd-Davies',
    use: 'ลำไส้ตรง อุ้งเชิงกราน และผ่าตัดส่องกล้องที่ต้องเข้าทางทวารหนักหรือช่องคลอดด้วย',
    points: [
      { spot: 'calf', side: 'R', kind: 'watch', name: 'น่อง (compartment syndrome)', why: 'ขายิ่งสูงกว่าหัวใจ ความดันเลือดที่น่องยิ่งลด ราว 2 mmHg ต่อทุก 2.5 ซม.', how: 'ให้ขาอยู่ต่ำกว่าระดับหัวใจนานที่สุดเท่าที่ทำได้ ไม่ให้ขาอยู่สูงกว่าหัวใจติดกันเกิน 4 ชั่วโมง ครบแล้วลดลงต่ำกว่าหัวใจอย่างน้อย 15 นาที', from: ['bjs'] },
      { spot: 'fibula', side: 'R', kind: 'nerve', name: 'ข้างเข่าด้านนอก (peroneal nerve)', why: 'หัวกระดูก fibula ถูกขอบรองเท้าบูตหรือเสาขาหยั่งกดได้', how: 'รองนุ่มตรงหัวกระดูก fibula และไม่ให้มีแรงกดที่ข้อพับเข่ากับน่องส่วนบน', from: ['asa', 'bjs', 'aorn'], nerve: ['peroneal'] },
      { spot: 'sole', side: 'R', kind: 'watch', name: 'ข้อเท้า', why: 'มุมข้อเท้ามีผลกับแรงดันในกล้ามเนื้อน่อง', how: 'ให้ข้อเท้าอยู่ท่าปกติ หรือปลายเท้าชี้ลงเล็กน้อย ไม่กระดกขึ้น', from: ['bjs'] },
      { spot: 'shoulder', side: 'R', kind: 'nerve', name: 'ไหล่ (brachial plexus)', why: 'หัวต่ำทำให้ตัวไหลขึ้นไป ที่ยันไหล่จะกดและยืดเส้นประสาท', how: 'ไม่ใช้ที่ยันไหล่ ใช้เบาะกันเลื่อนแทน และเอียงหัวต่ำให้น้อยและสั้นที่สุด', from: ['aorn', 'asa', 'bjs'], nerve: ['plexus'] },
      { spot: 'sacrum', kind: 'pressure', name: 'ก้นกบ', why: 'รับน้ำหนักลำตัว และถูกดึงรั้งเมื่อตัวเลื่อน', how: 'ให้ก้นอยู่พอดีรอยพับเตียงท่อนล่าง และรองเจลหรือโฟมกันเลื่อน', from: ['aorn', 'upstate'] },
      { spot: 'fingers', side: 'R', kind: 'watch', name: 'นิ้วมือ', why: 'แขนเก็บข้างตัว มือจึงอยู่ใกล้รอยพับเตียง ถูกหนีบได้ตอนปรับท่อนขา', how: 'หามือให้เจอทั้งสองข้างก่อนปรับเตียงทุกครั้ง', from: ['psnet', 'upstate', 'approach'] },
    ],
    prep: ['ขาหยั่งแบบรองเท้าบูต 2 ข้าง', 'เบาะกันเลื่อน เช่น โฟมลอนหรือเจล', 'เจลรองก้นกบ', 'ผ้าขวางเตียงหรือที่กั้นแขน', 'ถุงน่องหรือเครื่องบีบขาตามแผนของทีม', 'ที่จดเวลายกขา'],
    recheck: { minutes: 120, what: 'จดเวลาที่ขาอยู่สูงกว่าหัวใจ และเตือนศัลยแพทย์เมื่อใกล้ครบ 4 ชั่วโมง', from: ['bjs'] },
    steps: [
      'ถ้าคาดว่าจะนานเกิน 2 ชั่วโมง ตกลงแผนพักขากับทีมตั้งแต่ตอน briefing',
      'ปูเบาะกันเลื่อน เลื่อนก้นให้พอดีรอยพับเตียงท่อนล่าง และเก็บแขนข้างตัว',
      'ยกขาขึ้นพร้อมกันช้า ๆ วางลงในรองเท้าบูต ใช้อย่างน้อย 1 คนต่อขา 1 ข้าง',
      'ดูว่าน่องส่วนบนและข้อพับไม่ถูกกด และข้อเท้าไม่กระดกขึ้น',
      'เอียงหัวต่ำเท่าที่ต้องใช้ แล้วจดเวลา',
      'หลังผ่าตัด ถ้าปวดขาให้รีบบอกทีมมาประเมินทันที',
    ],
    stepsFrom: ['bjs', 'aorn'],
  },
  {
    id: 'cesarean', short: POSITION_SHORT.cesarean, name: 'นอนหงายเอียงซ้าย (ผ่าคลอด)', en: 'Supine with left tilt',
    use: 'ผ่าตัดคลอด',
    points: [
      { spot: 'belly', kind: 'watch', name: 'มดลูกกดหลอดเลือดใหญ่', why: 'นอนหงายราบ มดลูกกดหลอดเลือดใหญ่ในท้อง ความดันเลือดแม่ตกได้', how: 'เอียงเตียงไปทางซ้ายไม่เกิน 15° วิสัญญีเป็นคนกำหนดมุมและบอกทีมก่อนเอียง', from: ['nhs'] },
      { spot: 'hip', side: 'L', one: true, kind: 'watch', name: 'ข้างซ้ายของเตียง', why: 'หลังฉีดยาชาเข้าสันหลังใหม่ ๆ ผู้ป่วยยังขยับได้แต่อาจไม่รู้ตำแหน่งตัวเอง เป็นช่วงที่เสี่ยงตกเตียงที่สุด', how: 'มีคนยืนชิดข้างซ้ายตลอดจนยาชาออกฤทธิ์เต็มที่ ถ้าต้องเดินออกให้บอกคนมาแทนก่อน', from: ['nhs'] },
      { spot: 'elbow', side: 'R', kind: 'nerve', name: 'ศอก (ulnar nerve)', why: 'ร่องศอกถูกขอบที่วางแขนหรือที่กั้นแขนกดได้', how: 'ใส่ที่กั้นบุนุ่มตรงศอก หงายฝ่ามือถ้าวางบนที่วางแขน และกางแขนไม่เกิน 90°', from: ['nhs', 'asa'], nerve: ['ulnar'] },
      { spot: 'calf', side: 'R', kind: 'watch', name: 'ขาที่ชาแล้ว', why: 'ตั้งแต่ลำตัวลงไปขยับเองไม่ได้ ขาจึงเลื่อนหรือตกได้โดยไม่รู้สึก', how: 'มีที่กั้นระดับน่อง ขาอยู่แนวตรง และใส่เครื่องบีบขากันลิ่มเลือด', from: ['nhs'] },
      { spot: 'sacrum', kind: 'pressure', name: 'ก้นกบ', why: 'รับน้ำหนักลำตัว และเจอทั้งแรงกดกับความชื้น', how: 'ใช้เบาะกระจายแรงกด และไม่ให้น้ำยาทาผิวขังใต้ตัว', from: ['upstate', 'frontiers'] },
      { spot: 'heel', side: 'R', kind: 'pressure', name: 'ส้นเท้า', why: 'พื้นที่เล็ก กระดูกชิดผิวหนัง', how: 'รองใต้น่องให้ส้นเท้าลอยพ้นเบาะ', from: ['aorn', 'frontiers'] },
    ],
    prep: ['ที่กั้นบุนุ่มระดับศอกและน่อง', 'เครื่องบีบขากันลิ่มเลือด', 'ที่วางแขน และแผ่นขยายเตียงกับสายรัดขาถ้า BMI สูง', 'คนยืนข้างเตียงซ้ายและขวา ข้างละ 1 คน'],
    recheck: { minutes: 120, what: 'ตัวเลื่อนไปทางซ้ายไหม แขนและขายังอยู่บนเบาะไหม', from: ['basics', 'neckup'] },
    steps: [
      'หลังดึงเข็มออก ยืนข้างเตียงข้างละ 1 คน คนหนึ่งกันหลัง อีกคนช่วยยกขาขึ้นเตียง',
      'ให้นอนหงายกลางเตียง ศีรษะสบาย สะโพกตรงกับแนวเตียง',
      'ใส่ที่กั้นบุนุ่มที่ศอกและที่น่อง',
      'วิสัญญีบอกทีมแล้วเอียงเตียงไปทางซ้าย ไม่เกิน 15° โดยมีคนอยู่ชิดข้างซ้าย',
      'หลังใส่สายสวนปัสสาวะ จัดขาแนวตรง ใส่เครื่องบีบขา และติดแผ่นจี้ไฟฟ้า',
    ],
    stepsFrom: ['nhs'],
  },
  {
    id: 'kidney', short: POSITION_SHORT.kidney, name: 'นอนตะแคงหักเตียง', en: 'Flexed lateral / Kidney',
    use: 'ไตและต่อมหมวกไตที่เข้าทางสีข้าง',
    points: [
      { spot: 'flank', side: 'R', one: true, kind: 'watch', name: 'กระดูกสันหลังช่วงเอว', why: 'หักเตียงมากเกินไปทำให้กระดูกสันหลังช่วงอกต่อเอวบาดเจ็บได้', how: 'หักเตียงช้า ๆ พร้อมมองลำตัวตลอด หยุดก่อนที่จะดูฝืนธรรมชาติ', from: ['vumc'] },
      { spot: 'ear', side: 'R', one: true, kind: 'pressure', name: 'หูและตาข้างล่าง', why: 'พอหักเตียง ศีรษะต่ำลงและเลื่อนได้ ใบหูกับตาข้างล่างจึงต้องดูใหม่', how: 'หนุนศีรษะให้คอตรงกับแนวสันหลัง และดูหูกับตาข้างล่างเป็นระยะ', from: ['asatt', 'vumc'] },
      { spot: 'armpit', side: 'R', one: true, kind: 'nerve', name: 'ใต้รักแร้ข้างล่าง (brachial plexus)', why: 'น้ำหนักลำตัวกดไหล่และเส้นประสาทข้างล่าง', how: 'สอด axillary roll ใต้ทรวงอก ต่ำกว่ารักแร้ ไม่ใช่ในรักแร้ และไม่ให้ตกร่องระหว่างเบาะ', from: ['asatt', 'vumc', 'aorn'], nerve: ['plexus'] },
      { spot: 'hip', side: 'R', one: true, kind: 'pressure', name: 'สะโพกข้างล่าง', why: 'ปุ่มกระดูกสะโพกรับน้ำหนักลำตัวส่วนล่าง', how: 'รองใต้สะโพก และคาดสายกันตกพาดสะโพก', from: ['frontiers', 'aorn', 'vumc'] },
      { spot: 'fibula', side: 'R', one: true, kind: 'nerve', name: 'ข้างเข่าข้างล่าง (peroneal nerve)', why: 'หัวกระดูก fibula กดกับเบาะโดยตรง', how: 'งอขาข้างล่างเล็กน้อย รองใต้เข่า และสอดหมอนระหว่างขาสองข้าง', from: ['asatt', 'aorn', 'asa'], nerve: ['peroneal'] },
      { spot: 'elbow', side: 'L', kind: 'nerve', name: 'แขนทั้งสองข้าง', why: 'เส้นประสาทถูกยืดหรือกดได้ถ้ากางมากหรือวางบนขอบแข็ง', how: 'วางแขนบนที่วางแขนสองชั้นที่บุนุ่ม กางไม่เกิน 90°', from: ['asatt', 'aorn', 'asa'], nerve: ['ulnar'] },
    ],
    prep: ['ที่หนุนศีรษะ', 'axillary roll', 'เบาะสุญญากาศ หรือหมอนม้วน 4 ใบ', 'ที่วางแขนสองชั้น', 'หมอนคั่นขา และเจลรองสะโพก เข่า ข้อเท้าข้างล่าง', 'เตียงที่หักได้ หรือมีที่ยกเอว (kidney rest)'],
    recheck: { minutes: 120, what: 'หูและตาข้างล่าง รักแร้ข้างล่าง และตัวเลื่อนไปตามรอยหักไหม', from: ['asatt', 'basics'] },
    steps: [
      'พลิกตัวพร้อมกันทั้งทีม โดยทีมวิสัญญีนำ',
      'จัดให้ช่องระหว่างชายโครงกับสันสะโพกอยู่ตรงรอยหักหรือที่ยกเอว',
      'สอด axillary roll วางแขน และรองขาเหมือนท่านอนตะแคง',
      'หักเตียงช้า ๆ ก่อนปูผ้า ให้ช่องสีข้างกว้างขึ้น มองลำตัวตลอดและหยุดก่อนดูฝืน',
      'หนุนศีรษะใหม่ให้คอตรง แล้วตรวจหู ตา และรักแร้ซ้ำ',
    ],
    stepsFrom: ['vumc', 'asatt', 'steris'],
  },
  {
    id: 'jackknife', short: POSITION_SHORT.jackknife, name: 'นอนคว่ำหักเตียง', en: 'Prone jackknife (Kraske)',
    use: 'ทวารหนัก ลำไส้ตรงส่วนปลาย และก้นกบ',
    points: [
      { spot: 'eye', side: 'R', kind: 'watch', name: 'ตาและใบหน้า', why: 'ลูกตาที่ถูกกดอาจทำให้ตาบอดได้ และศีรษะที่อยู่ต่ำกว่าหัวใจนานทำให้เสี่ยงมากขึ้น', how: 'ให้แรงกดอยู่ที่หน้าผากและโหนกแก้มด้านข้าง ไม่มีอะไรกดตา จมูก ปาก ทีมวิสัญญีตรวจซ้ำทุกชั่วโมง', from: ['facedown', 'aorn'] },
      { spot: 'hipbone', side: 'R', kind: 'pressure', name: 'สันสะโพกและขาหนีบ', why: 'หมอนที่วางผิดที่กดหลอดเลือดแดงที่ขาหนีบ ทำให้ขาขาดเลือด ผิวเท้าเป็นลาย', how: 'ให้หมอนอยู่ใต้สันกระดูกสะโพก ดูอวัยวะเพศกับสายสวนไม่ให้ถูกกดหรือดึง แล้วดูสีผิวเท้าทั้งสองข้าง', from: ['facedown'], nerve: ['lfc'] },
      { spot: 'knee', side: 'R', kind: 'pressure', name: 'หัวเข่า', why: 'ท่านี้ลงน้ำหนักที่เข่ามากเป็นพิเศษ', how: 'เสริมเบาะรองเข่าให้หนากว่าท่านอนคว่ำปกติ', from: ['steris', 'facedown'] },
      { spot: 'chest', side: 'R', kind: 'pressure', name: 'หน้าอกและเต้านม', why: 'น้ำหนักลำตัวกดลงด้านหน้า ทำให้หายใจลำบาก', how: 'รองให้ทรวงอกขยายได้ หมอนไม่กดคอและเต้านม แล้วฟังเสียงปอดซ้ำหลังพลิก', from: ['facedown', 'aorn'] },
      { spot: 'elbow', side: 'R', kind: 'nerve', name: 'ไหล่และศอก', why: 'ตอนเอียงเตียง ไหล่เลื่อนได้โดยไม่มีใครเห็นใต้ผ้า', how: 'กางแขนไม่เกิน 90° ร่องศอกไม่ถูกกด และดูซ้ำหลังหักเตียง', from: ['facedown', 'asa'], nerve: ['plexus', 'ulnar'] },
      { spot: 'toes', side: 'R', kind: 'pressure', name: 'ปลายเท้า', why: 'นิ้วเท้ายันกับเบาะทั้งเคส', how: 'รองใต้หน้าแข้งให้ปลายเท้าแตะเบาะเพียงเบา ๆ หรือลอย', from: ['facedown', 'aorn'] },
    ],
    prep: ['ที่รองหน้าแบบไม่กดตา', 'หมอนรองอก', 'หมอนรองใต้สันสะโพก', 'เจลหนารองเข่า', 'หมอนรองหน้าแข้ง', 'เปลนอนสำรองไว้ใกล้มือ'],
    recheck: { minutes: 60, what: 'ใบหน้าและตา โดยทีมวิสัญญี', from: ['facedown'] },
    steps: [
      'ถามทีมก่อนว่าจำเป็นต้องใช้ท่านี้ไหม บางเคสใช้ท่าขึ้นขาหยั่งแทนได้ ซึ่งปลอดภัยและเร็วกว่า',
      'ดมยาบนเปล ปิดเปลือกตา ยึดท่อให้แน่น แล้วพลิกตัวพร้อมกันโดยทีมวิสัญญีนำ',
      'วางสะโพกให้ตรงรอยหักเตียงตามที่ทีมกำหนด รองใต้สันสะโพก (แหล่งที่อ่านได้ไม่บอกตำแหน่งแน่ชัด ให้ถามศัลยแพทย์)',
      'จัดหมอนอก แขน เข่า และหน้าแข้ง',
      'หักเตียงช้า ๆ ให้สะโพกอยู่สูงสุด ศีรษะและขาต่ำกว่า',
      'ตรวจใบหน้า อวัยวะเพศ สายสวน และสีผิวเท้าซ้ำหลังหักเตียง',
    ],
    stepsFrom: ['approach', 'facedown', 'steris'],
  },
  {
    id: 'fracture', short: POSITION_SHORT.fracture, name: 'นอนหงายบนเตียงดึงขา', en: 'Fracture / Traction table',
    use: 'กระดูกสะโพกและต้นขาหักที่ต้องดึงให้เข้าที่และใช้ C-arm',
    points: [
      { spot: 'perineum', side: 'R', kind: 'nerve', name: 'ฝีเย็บ (pudendal nerve)', why: 'เสากลางกดเส้นประสาทกับกระดูกก้น ยิ่งดึงแรงและนานยิ่งเสี่ยง ผิวหนังตายก็พบได้', how: 'หุ้มเสาให้นุ่มและกว้างอย่างน้อย 9 ซม. จัดอวัยวะเพศไม่ให้ถูกกด ดึงขาเท่าที่ต้องใช้ และตรวจผิวกับความรู้สึกหลังผ่าตัด', from: ['pudendal', 'ao'], nerve: ['pudendal'] },
      { spot: 'calf', side: 'L', one: true, kind: 'watch', name: 'น่องข้างที่ไม่ผ่า', why: 'ขาที่ยกสูงกว่าหัวใจได้เลือดไปเลี้ยงน้อยลง', how: 'ยกให้ต่ำที่สุดเท่าที่ C-arm ยังเข้าได้ และจดเวลาที่ยก', from: ['bjs', 'ao'] },
      { spot: 'fibula', side: 'L', one: true, kind: 'nerve', name: 'ข้างเข่าข้างที่ไม่ผ่า (peroneal nerve)', why: 'หัวกระดูก fibula ถูกที่รองขากดได้', how: 'รองนุ่มตรงหัวกระดูก fibula และไม่ให้ขาพิงเสา', from: ['asa', 'aorn'], nerve: ['peroneal'] },
      { spot: 'ankle', side: 'R', one: true, kind: 'pressure', name: 'เท้าข้างที่ดึง', why: 'แรงดึงทั้งหมดผ่านรองเท้าดึงขาลงที่เท้าและข้อเท้า', how: 'ยึดเท้าในรองเท้าดึงขาให้มั่นคง แล้วดูผิวหนังทุกจุดที่ถูกกดหลังถอด', from: ['ao', 'upstate'] },
      { spot: 'elbow', side: 'R', one: true, kind: 'nerve', name: 'แขนข้างที่ผ่า', why: 'แขนต้องพ้นทางผ่าตัดและ C-arm แต่ห้อยหรือถูกกดไม่ได้', how: 'แขวนด้วยสายคล้องแขนพาดเหนืออก ให้สายรับแขนเป็นพื้นที่กว้าง ไม่รัดตรงร่องศอก', from: ['ao', 'asa'], nerve: ['ulnar'] },
      { spot: 'sacrum', kind: 'pressure', name: 'ก้นกบ', why: 'ไม่มีเบาะใต้ขา น้ำหนักจึงลงที่ก้นกบมากขึ้น', how: 'ใช้เบาะกระจายแรงกด และให้เชิงกรานอยู่กลางเสา ไม่เอียง', from: ['ao', 'upstate'] },
    ],
    prep: ['เสากลางพร้อมปลอกนุ่ม กว้างอย่างน้อย 9 ซม.', 'รองเท้าดึงขา และผ้ารองพันเท้า', 'ที่รองขาข้างที่ไม่ผ่า', 'สายคล้องแขนข้างที่ผ่า', 'ที่วางแขนอีกข้าง', 'C-arm พร้อมลองเข้าก่อนปูผ้า'],
    recheck: { minutes: 120, what: 'ผ่อนแรงดึงได้หรือยัง ถามศัลยแพทย์ เพราะเวลาและแรงดึงเพิ่มความเสี่ยงที่ฝีเย็บ', from: ['pudendal', 'basics'] },
    steps: [
      'ตรวจผิวหนังที่ฝีเย็บก่อนเริ่ม',
      'เลื่อนตัวลงให้เชิงกรานชิดเสากลางที่บุนุ่ม อยู่กึ่งกลาง และจัดอวัยวะเพศให้พ้นเสา',
      'สวมรองเท้าดึงขาข้างที่ผ่าให้มั่นคง',
      'วางขาอีกข้างบนที่รองขา ให้มีที่สำหรับ C-arm',
      'แขวนแขนข้างที่ผ่าด้วยสายคล้องเหนืออก อีกข้างวางบนที่วางแขน',
      'ดูว่าเชิงกรานไม่เอียง ดึงขาเท่าที่ต้องใช้ แล้วลอง C-arm ก่อนปูผ้า',
      'หลังผ่าตัด ตรวจผิวหนังและถามความรู้สึกที่ฝีเย็บ',
    ],
    stepsFrom: ['ao', 'pudendal'],
  },
]

/** What holds in every position */
export const POSITION_RULES: { text: string; from: SourceId[] }[] = [
  { text: 'ก่อนปูผ้า หยุดดูทั้งตัว 1 รอบ: ท่าดูเป็นธรรมชาติไหม ศีรษะมีที่รับไหม มีอะไรกดเส้นประสาท ตา หู เต้านม หรืออวัยวะเพศไหม สายสวนตึงไหม', from: ['approach'] },
  { text: 'ก่อนปรับเตียงทุกครั้ง ดูว่าไม่มีนิ้วมืออยู่ใกล้รอยพับเตียง และจำไว้ว่าเอียงได้แค่ไหนก่อนตัวจะเลื่อน', from: ['approach', 'psnet'] },
  { text: 'เส้นประสาทที่บาดเจ็บจากการจัดท่าบ่อยที่สุดคือ ulnar nerve ที่ศอก', from: ['nerves'] },
  { text: 'ตรวจจุดกดทับซ้ำเมื่อผ่าตัดเกิน 2 ชั่วโมง ถ้าเข้าถึงได้โดยไม่เสีย sterile field', from: ['basics'] },
  { text: 'ไม่พิงตัวผู้ป่วย และไม่วางเครื่องมือหรือสายไฟบนตัวผู้ป่วย', from: ['basics', 'upstate'] },
  { text: 'รองให้นุ่มและกว้าง แต่ไม่แน่น เพราะรองแน่นเกินไปก็กดเส้นประสาทได้', from: ['asa'] },
  { text: 'เสี่ยงมากขึ้น: ผอมหรืออ้วนมาก อายุเกิน 70 ปี ขาดสารอาหาร สูบบุหรี่ มีโรคประจำตัว หรือเคยมีแผลกดทับ', from: ['basics', 'upstate'] },
  { text: 'หลังผ่าตัด ดูผิวหนังทุกจุดที่กดทับ รอยช้ำจากแรงกดอาจเพิ่งขึ้นใน 1–4 วัน', from: ['upstate'] },
]

export const POSITION_BY_ID = new Map(POSITIONS.map((p) => [p.id, p]))
