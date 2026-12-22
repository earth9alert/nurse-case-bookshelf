/**
 * Colonoscopy: the large bowel as the scope meets it, from the anal verge to the terminal ileum,
 * and what the nurse does when the scope loops. Drawn in the same 200 × 450 body coordinates as
 * anatomy.ts (front view: the viewer's left is the patient's RIGHT), shown zoomed on the abdomen.
 *
 * The centimetre figures are the usual teaching values with a straightened scope; they vary
 * from person to person and say nothing once the scope loops.
 */
import type { BodyPart } from './anatomy'
import { cutPolyline, samplePath, type Point } from '../utils/pathGeom'

/* Centre lines of each segment, in the order the scope passes them */
const ANAL = 'M100 268 L100 260'
const RECTUM = 'M100 260 L100 242'
const SIGMOID = 'M100 242 C99 232 88 234 90 226 C92 216 112 216 116 226 C119 234 125 236 127 226'
const DESCENDING = 'M127 226 L128 176'
const SPLENIC = 'M128 176 C129 164 124 158 117 163'
const TRANSVERSE = 'M117 163 C112 188 88 192 80 172'
const HEPATIC = 'M80 172 C77 165 70 166 70 176'
const ASCENDING = 'M70 176 L70 222'
const CECUM_PATH = 'M70 222 L71 231'
const ILEUM_PATH = 'M71 231 L77 227 C86 224 90 216 94 210'

const ell = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${rx * 2} 0 a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`

export type ScopeViewKind =
  | 'anal' | 'rectum' | 'sigmoid' | 'tube' | 'splenic' | 'triangle' | 'hepatic' | 'wide'
  | 'cecum' | 'icv' | 'appendix' | 'ileum'

const TUBE = 6.4

export const COLON_PARTS: BodyPart[] = [
  {
    id: 'anal-canal', system: 'colon', th: 'ช่องทวารหนัก', en: 'Anal canal',
    cm: [0, 4], scopePath: ANAL, scopeView: 'anal',
    info: 'ช่องสั้น ๆ ราว 3–4 ซม. จากปากทวาร (anal verge) ถึง dentate line มีหูรูดชั้นในและชั้นนอกล้อมรอบ',
    facts: [
      { label: 'ภาพในกล้อง', text: 'ดูได้ดีที่สุดตอนหมอกลับกล้อง (retroflexion) ในไส้ตรง จะเห็นตัวกล้องเองอยู่กลางภาพ และริดสีดวงภายในเหนือ dentate line' },
      { label: 'ท่า', text: 'ตะแคงซ้าย งอเข่าชิดอก (left lateral / Sims) ก้นชิดขอบเตียง' },
    ],
    note: 'ก่อนสอดกล้องหมอจะตรวจทางทวาร (DRE) — เตรียมถุงมือ เจลหล่อลื่น และทาเจลที่ปลายกล้อง บอกผู้ป่วยก่อนสอดทุกครั้ง ช่วงนี้เจ็บง่าย',
    front: [{ d: ANAL, tube: TUBE }],
  },
  {
    id: 'rectum', system: 'colon', th: 'ไส้ตรง', en: 'Rectum',
    cm: [4, 15], scopePath: RECTUM, scopeView: 'rectum',
    info: 'ยาวราว 12–15 ซม. วางตามความโค้งของกระดูก sacrum มีรอยพับรูปพระจันทร์เสี้ยว 3 อัน (valves of Houston)',
    facts: [
      { label: 'ภาพในกล้อง', text: 'ท่อกว้าง เห็นรอยพับ Houston และหลอดเลือดใต้เยื่อบุชัดเจน' },
    ],
    note: 'ก้อนในไส้ตรงบอกตำแหน่งเป็น ซม. จากปากทวาร ศัลยแพทย์ใช้ตัวเลขนี้วางแผนผ่าตัด (เช่น LAR หรือ APR) — ถ้าเจอก้อน ช่วยจดระยะให้ตรง',
    front: [{ d: RECTUM, tube: TUBE }],
  },
  {
    id: 'sigmoid', system: 'colon', th: 'ลำไส้ใหญ่ส่วนซิกมอยด์', en: 'Sigmoid colon',
    cm: [15, 35], scopePath: SIGMOID, scopeView: 'sigmoid',
    info: 'ขดเป็นรูปตัว S ในอุ้งเชิงกราน มีมีเซนเทอรี (sigmoid mesocolon) ห้อยอยู่ จึงขยับได้มาก — เป็นจุดที่กล้องขดเป็นห่วงบ่อยที่สุด',
    facts: [
      { label: 'ภาพในกล้อง', text: 'ช่องแคบ คดเคี้ยว เลี้ยวหลายรอบ รอยพับวงกลมถี่ พบถุงผนังลำไส้ (diverticula) และติ่งเนื้อได้บ่อย' },
    ],
    note: 'ผ่านส่วนนี้ผู้ป่วยมักปวดที่สุด ถ้ากล้องขด หมอจะขอให้ช่วยกดท้องน้อยซ้ายหรือเหนือหัวหน่าว — ดู "ช่วยหมอเมื่อกล้องขด"',
    front: [{ d: SIGMOID, tube: TUBE, bands: true }],
  },
  {
    id: 'descending', system: 'colon', th: 'ลำไส้ใหญ่ส่วนขาลง', en: 'Descending colon',
    cm: [35, 45], scopePath: DESCENDING, scopeView: 'tube',
    info: 'ยึดติดผนังท้องด้านหลังซ้าย (retroperitoneal) ไม่ค่อยขยับ กล้องจึงมักวิ่งได้ตรง',
    facts: [
      { label: 'ภาพในกล้อง', text: 'ท่อตรงยาว ช่องกลม รอยพับวงกลมเรียงสม่ำเสมอ' },
      { label: 'ท่าที่ช่วยให้ลมโป่ง', text: 'ตะแคงขวา (ลำไส้ด้านซ้ายอยู่ด้านบน)' },
    ],
    front: [{ d: DESCENDING, tube: TUBE, bands: true }],
  },
  {
    id: 'splenic-flexure', system: 'colon', th: 'มุมลำไส้ใหญ่ใกล้ม้าม', en: 'Splenic flexure',
    cm: [45, 50], scopePath: SPLENIC, scopeView: 'splenic',
    info: 'มุมเลี้ยวที่สูงที่สุดของลำไส้ใหญ่ อยู่ใต้ชายโครงซ้ายติดม้าม มุมหักแหลม',
    facts: [
      { label: 'ภาพในกล้อง', text: 'โค้งหักมุม บางครั้งเห็นเงาสีน้ำเงินอมเทาของม้ามผ่านผนังลำไส้' },
      { label: 'ท่าที่ช่วยให้ลมโป่ง', text: 'ตะแคงขวา — มุมนี้อยู่ด้านบน ลมลอยไปโป่ง มุมจะเปิด' },
    ],
    note: 'ผ่านยาก เพราะแรงดันกล้องมักไปดัน sigmoid ให้กลับมาขด — ช่วยกดท้องน้อยซ้ายค้างไว้ระหว่างหมอดันผ่านมุม',
    front: [{ d: SPLENIC, tube: TUBE, bands: true }],
  },
  {
    id: 'transverse', system: 'colon', th: 'ลำไส้ใหญ่ส่วนขวาง', en: 'Transverse colon',
    cm: [50, 60], scopePath: TRANSVERSE, scopeView: 'triangle',
    info: 'พาดขวางช่องท้องจากซ้ายไปขวา มีมีเซนเทอรียาว (transverse mesocolon) จึงห้อยหย่อนได้มาก บางคนหย่อนลงถึงอุ้งเชิงกราน',
    facts: [
      { label: 'ภาพในกล้อง', text: 'ช่องเป็นรูปสามเหลี่ยม เพราะมีแถบกล้ามเนื้อตามยาว (taeniae coli) 3 แถบ รอยพับสามเหลี่ยมซ้อนกันเป็นชั้น' },
      { label: 'ท่าที่ช่วยให้ลมโป่ง', text: 'นอนหงาย (ส่วนขวางอยู่ด้านบน)' },
    ],
    note: 'ถ้าลำไส้หย่อน กล้องจะดันลงเป็นห่วง (gamma loop) — ช่วยกดใต้สะดือ ดันขึ้นไปทางลิ้นปี่',
    front: [{ d: TRANSVERSE, tube: TUBE, bands: true }],
  },
  {
    id: 'hepatic-flexure', system: 'colon', th: 'มุมลำไส้ใหญ่ใกล้ตับ', en: 'Hepatic flexure',
    cm: [60, 65], scopePath: HEPATIC, scopeView: 'hepatic',
    info: 'มุมเลี้ยวใต้ตับด้านขวา ต่อจากส่วนขวางลงไปเป็นส่วนขาขึ้น',
    facts: [
      { label: 'ภาพในกล้อง', text: 'เห็นเงาสีน้ำเงินอมม่วงของตับผ่านผนังลำไส้ เป็นจุดสังเกตที่ชัด' },
      { label: 'ท่าที่ช่วยให้ลมโป่ง', text: 'ตะแคงซ้าย (มุมนี้อยู่ด้านบน) หรือนอนหงาย' },
    ],
    note: 'หมอมักดูดลมออกแล้วถอยกล้องให้ตรง กล้องจะไหลเข้า ascending เอง (paradoxical advance) — ไม่ต้องตกใจที่หมอถอยแต่ภาพเดินหน้า',
    front: [{ d: HEPATIC, tube: TUBE, bands: true }],
  },
  {
    id: 'ascending', system: 'colon', th: 'ลำไส้ใหญ่ส่วนขาขึ้น', en: 'Ascending colon',
    cm: [65, 72], scopePath: ASCENDING, scopeView: 'wide',
    info: 'ยึดติดผนังท้องด้านหลังขวา (retroperitoneal) ช่องกว้าง ผนังบาง',
    facts: [
      { label: 'ภาพในกล้อง', text: 'ช่องกว้าง รอยพับหนาและลึก' },
      { label: 'ท่าที่ช่วยให้ลมโป่ง', text: 'ตะแคงซ้าย (ลำไส้ด้านขวาอยู่ด้านบน)' },
    ],
    note: 'รอยโรคแบนราบ (sessile serrated lesion) มักซ่อนหลังรอยพับของลำไส้ด้านขวา ตอนถอยกล้องหมออาจดูส่วนนี้ซ้ำหรือกลับกล้องดู',
    front: [{ d: ASCENDING, tube: TUBE, bands: true }],
  },
  {
    id: 'cecum', system: 'colon', th: 'ซีกัม (ลำไส้ใหญ่ส่วนต้น)', en: 'Cecum',
    cm: [72, 80], scopePath: CECUM_PATH, scopeView: 'cecum', z: 2,
    info: 'ถุงปลายตันส่วนแรกของลำไส้ใหญ่ อยู่ท้องน้อยขวา ผนังบางที่สุดของลำไส้ใหญ่',
    facts: [
      { label: 'ภาพในกล้อง', text: 'ปลายตัน รอยพับ 3 แถบมาบรรจบกันเป็นรูปตัว Y (triradiate fold) มีรูไส้ติ่งอยู่ตรงกลาง และลิ้น ileocecal อยู่บนรอยพับใกล้ ๆ' },
    ],
    note: 'ยืนยันว่าถึง cecum ด้วยการเห็นรูไส้ติ่งและลิ้น ileocecal แล้วถ่ายภาพเก็บไว้ (cecal intubation เป็นตัวชี้วัดคุณภาพ ควรได้ 90–95% ขึ้นไป) ผนังบาง เป่าลมมากเสี่ยงทะลุ',
    front: [{ d: 'M65.5 220 Q62 236 70 239.5 Q78.5 241 78.5 230 L74 220Z' }],
  },
  {
    id: 'icv', system: 'colon', th: 'ลิ้นไอลีโอซีคัล', en: 'Ileocecal valve', z: 3,
    info: 'รอยต่อระหว่างลำไส้เล็กส่วนปลาย (ileum) กับ cecum อยู่บนรอยพับหนาที่ผนังด้านใน',
    scopeView: 'icv',
    facts: [
      { label: 'ภาพในกล้อง', text: 'รอยพับหนาเป็นปุ่ม มีรูเป็นร่องคล้ายปาก บางคนเห็นเป็นสีเหลืองจากไขมัน' },
    ],
    note: 'ถ้าหมอจะดู terminal ileum (เช่น สงสัยลำไส้อักเสบ Crohn’s) จะสอดกล้องผ่านลิ้นนี้ — เตรียมขวดชิ้นเนื้อแยกไว้',
    front: [{ d: ell(77.6, 227.5, 2.4, 1.9) }],
  },
  {
    id: 'appendix-orifice', system: 'colon', th: 'รูไส้ติ่ง', en: 'Appendiceal orifice', z: 1,
    info: 'รูเปิดของไส้ติ่งที่ก้นถุง cecum ตรงจุดที่รอยพับ 3 แถบมาบรรจบกัน',
    scopeView: 'appendix',
    facts: [
      { label: 'ภาพในกล้อง', text: 'รูเล็กรูปพระจันทร์เสี้ยวหรือวงกลม มีรอยพับล้อมเป็นวง' },
    ],
    note: 'ผู้ป่วยที่เคยตัดไส้ติ่งอาจเห็นเป็นตอแผลแทนรู — เป็นภาพที่ต้องถ่ายเก็บเพื่อยืนยันว่าถึง cecum',
    front: [{ d: 'M70 239 C70 245 74 249 80 250', line: true }],
  },
  {
    id: 'terminal-ileum', system: 'colon', th: 'ลำไส้เล็กส่วนปลาย', en: 'Terminal ileum',
    cm: [80, 85], scopePath: ILEUM_PATH, scopeView: 'ileum', z: 1,
    info: 'ปลายสุดของลำไส้เล็ก ต่อเข้าลำไส้ใหญ่ที่ลิ้น ileocecal',
    facts: [
      { label: 'ภาพในกล้อง', text: 'ช่องแคบกว่า ผิวนุ่มเป็นกำมะหยี่ (villi) มีตุ่มต่อมน้ำเหลือง (Peyer’s patches) โดยเฉพาะในคนอายุน้อย' },
    ],
    note: 'เป็นตำแหน่งที่พบรอยโรคของ Crohn’s disease บ่อย ชิ้นเนื้อจากตรงนี้ใส่ขวดแยกและเขียนป้ายให้ชัด',
    front: [{ d: 'M77 227 C86 224 90 216 94 210', tube: 4.6 }],
  },
]

/* ── Helping when the scope loops ── */

export interface PressPoint {
  x: number
  y: number
  /** Direction to push, in the picture (x right, y down); none = press straight in */
  dir?: [number, number]
  label: string
}

export interface LoopScenario {
  id: string
  /** Chip label */
  short: string
  title: string
  signs: string
  doctor: string
  /** What the nurse does; numbered like the hands on the picture */
  nurse: string[]
  position: string
  why: string
  highlight: string[]
  presses: PressPoint[]
  /** How far the scope is in (cm), drawn along the bowel… */
  depth?: number
  /** …or the scope's own shape when it loops, ending at its tip */
  scope?: string
  tip?: [number, number]
}

const LLQ: PressPoint = { x: 121, y: 233, dir: [-1, 0.35], label: '1' }
const BELOW_NAVEL: PressPoint = { x: 100, y: 227, dir: [0, -1], label: '1' }

export const LOOP_SCENARIOS: LoopScenario[] = [
  {
    id: 'sigmoid-loop',
    short: 'ขดที่ sigmoid',
    title: 'กล้องขดเป็นห่วงที่ sigmoid',
    signs: 'ดันกล้องเข้าไปแล้วภาพไม่เดินหน้า หรือกล้องเข้าไปเกิน 40 ซม. แต่ยังไม่พ้น sigmoid ผู้ป่วยปวดท้องน้อยหรือบิดตัว',
    doctor: 'ถอยกล้องพร้อมบิดตามเข็มนาฬิกาเพื่อคลายห่วงให้ตรง (reduce loop) ดูดลมออก แล้วค่อย ๆ ดันเข้าใหม่',
    nurse: [
      'กดท้องน้อยซ้ายด้วยฝ่ามือ ดันเข้าหากลางท้องและลึกลงไปทางอุ้งเชิงกราน กันไม่ให้ sigmoid โก่งขึ้น',
      'หรือกดเหนือหัวหน่าวกดลึกลงไป ถ้าหมอขอตำแหน่งนี้',
    ],
    position: 'กดแล้วยังไม่ผ่าน ให้พลิกนอนหงาย (บางรายตะแคงขวา หรือคว่ำในคนอ้วน)',
    why: 'sigmoid มีมีเซนเทอรีห้อยอยู่ ไม่ได้ยึดกับผนังท้อง แรงดันกล้องจึงดันลำไส้ให้โก่งขึ้นเป็นห่วงแทนที่ปลายกล้องจะเดินหน้า มือที่กดทำหน้าที่เป็นผนังกันไม่ให้โก่ง',
    highlight: ['sigmoid'],
    presses: [LLQ, { x: 100, y: 247, label: '2' }],
    scope: 'M100 268 L100 242 C96 222 82 198 98 190 C116 182 126 206 127 226 L128 204',
    tip: [128, 204],
  },
  {
    id: 'splenic',
    short: 'ผ่าน splenic flexure',
    title: 'ดันผ่านมุม splenic flexure ไม่ได้',
    signs: 'ถึงมุมซ้ายบนแล้วดันต่อไม่ไป หรือดันแล้ว sigmoid กลับมาขดใหม่ ผู้ป่วยปวดท้องด้านซ้าย',
    doctor: 'ถอยให้กล้องตรง ดูดลมออกบ้าง แล้วบิดกล้องผ่านมุมที่หักแหลม',
    nurse: ['กดท้องน้อยซ้ายค้างไว้ กัน sigmoid กลับมาขด ระหว่างที่หมอดันกล้องผ่านมุม'],
    position: 'ตะแคงขวา — มุม splenic อยู่ด้านบน ลมลอยขึ้นไปโป่งตรงนั้น มุมจะเปิดกว้างขึ้น',
    why: 'แรงดันกล้องที่มุมนี้มักย้อนไปดัน sigmoid ที่ยังขยับได้ให้โก่ง ปลายกล้องจึงไม่ขยับ',
    highlight: ['splenic-flexure', 'sigmoid'],
    presses: [LLQ],
    depth: 47,
  },
  {
    id: 'transverse-sag',
    short: 'transverse หย่อน',
    title: 'ส่วนขวางหย่อนลง (gamma loop)',
    signs: 'กล้องเข้าส่วนขวางแล้วดันไปไม่ถึงมุมขวา ลำไส้หย่อนเป็นห่วงลงไปถึงท้องน้อย ภาพไม่เดินหน้า',
    doctor: 'ดูดลมออก ถอยกล้องพร้อมบิดเพื่อยกส่วนขวางขึ้น (กล้องมักเดินหน้าเองตอนถอย)',
    nurse: ['กดใต้สะดือด้วยฝ่ามือ ดันขึ้นไปทางลิ้นปี่ ช่วยยกลำไส้ที่หย่อนขึ้น'],
    position: 'นอนหงาย — ส่วนขวางอยู่ด้านบน ลมโป่งส่วนนี้ (คนอ้วนบางรายคว่ำแล้วดีขึ้น)',
    why: 'ส่วนขวางมีมีเซนเทอรียาว ห้อยหย่อนได้มาก โดยเฉพาะในผู้หญิงและผู้สูงอายุ',
    highlight: ['transverse'],
    presses: [{ x: 100, y: 233, dir: [0, -1], label: '1' }],
    scope: `${ANAL} ${RECTUM} ${SIGMOID} ${DESCENDING} ${SPLENIC} M117 163 C113 238 84 238 80 174`,
    tip: [80, 174],
  },
  {
    id: 'hepatic',
    short: 'ผ่าน hepatic flexure',
    title: 'ผ่านมุม hepatic flexure ไม่ได้',
    signs: 'เห็นเงาสีน้ำเงินของตับแล้ว แต่เลี้ยวลงไปส่วนขาขึ้นไม่ได้',
    doctor: 'ดูดลมออกให้ลำไส้ยุบ แล้วถอยกล้องช้า ๆ ให้ตรง กล้องมักไหลเข้าส่วนขาขึ้นเอง (paradoxical advance)',
    nurse: [
      'กดใต้สะดือดันขึ้นไปทางลิ้นปี่ กันส่วนขวางหย่อน',
      'บางหมอให้กดใต้ชายโครงขวาแทน',
    ],
    position: 'ตะแคงซ้าย — มุม hepatic อยู่ด้านบน หรือนอนหงาย',
    why: 'มุมนี้หักแหลม ลมยิ่งมากลำไส้ยิ่งยืดยาวและมุมยิ่งหัก การดูดลมออกทำให้ลำไส้สั้นลงและตรงขึ้น',
    highlight: ['hepatic-flexure'],
    presses: [BELOW_NAVEL, { x: 82, y: 186, label: '2' }],
    depth: 62,
  },
  {
    id: 'reach-cecum',
    short: 'ไปไม่ถึง cecum',
    title: 'เห็นส่วนขาขึ้นแล้ว แต่ไปไม่ถึง cecum',
    signs: 'เห็นก้นถุงอยู่ข้างหน้า แต่ดันแล้วปลายกล้องไม่เข้าไป',
    doctor: 'ดูดลมออก (ลำไส้ยุบแล้ว cecum จะเลื่อนเข้าหากล้อง) ถอยให้กล้องตรงแล้วดันใหม่',
    nurse: [
      'กดรอบสะดือหรือใต้สะดือ กันส่วนขวางหรือ sigmoid กลับมาขด',
      'หรือกดท้องน้อยขวา ถ้าหมอขอตำแหน่งนี้',
    ],
    position: 'ตะแคงซ้ายหรือนอนหงาย (ลำไส้ด้านขวาอยู่ด้านบน)',
    why: 'แรงดันที่ปลายกล้องมักหายไปกับห่วงที่ sigmoid หรือส่วนขวาง ตำแหน่งที่กดจึงขึ้นกับว่าห่วงอยู่ตรงไหน ถามหมอได้เลย',
    highlight: ['ascending', 'cecum'],
    presses: [{ x: 100, y: 222, label: '1' }, { x: 75, y: 233, label: '2' }],
    depth: 70,
  },
  {
    id: 'confirm-cecum',
    short: 'ยืนยันถึง cecum',
    title: 'ช่วยยืนยันว่าถึง cecum',
    signs: 'หมอคิดว่าถึงก้นถุงแล้ว ต้องการยืนยันตำแหน่งและถ่ายภาพเก็บ',
    doctor: 'หาให้เห็นรูไส้ติ่งและลิ้น ileocecal ถ่ายภาพไว้ บางครั้งสอดเข้าไปดู terminal ileum',
    nurse: [
      'ใช้ปลายนิ้วกดท้องน้อยขวาเบา ๆ เป็นจังหวะ ให้หมอเห็นรอยนิ้วบุ๋มบนจอ',
      'ถ้าหมอขอ หรี่ไฟห้อง: แสงจากกล้องที่ลอดผนังท้องออกมา (transillumination) ตรงท้องน้อยขวาช่วยบอกตำแหน่ง',
    ],
    position: 'ท่าเดิมได้',
    why: 'รอยนิ้วกดและแสงลอดผนังท้องช่วยบอกทาง แต่ยังไม่พอยืนยัน ต้องเห็นรูไส้ติ่งกับลิ้น ileocecal',
    highlight: ['cecum', 'icv', 'appendix-orifice'],
    presses: [{ x: 75, y: 233, label: '1' }],
    depth: 76,
  },
]

export const SCENARIO_BY_ID = new Map(LOOP_SCENARIOS.map((s) => [s.id, s]))

/** Signs that the scope is looping rather than going forward */
export const LOOP_SIGNS = [
  'ดันกล้องเข้าไปแต่ภาพในจอไม่เดินหน้า (เสียการเคลื่อนที่แบบ 1 ต่อ 1)',
  'ถอยกล้องแล้วภาพกลับเดินหน้า (paradoxical movement)',
  'กล้องเข้าไปยาวกว่าที่ควรเป็นสำหรับส่วนที่เห็นอยู่',
  'ผู้ป่วยปวดท้อง บิดตัว หรือหมอรู้สึกกล้องฝืด',
  'ห้องที่มีเครื่องแสดงรูปกล้อง (เช่น ScopeGuide) จะเห็นห่วงบนจอ',
]

/** Turning the patient: air rises to whatever part of the bowel is on top */
export const POSITION_RULES = [
  { where: 'ลำไส้ด้านขวา (cecum, ส่วนขาขึ้น, มุม hepatic)', position: 'ตะแคงซ้าย' },
  { where: 'ส่วนขวาง', position: 'นอนหงาย' },
  { where: 'ลำไส้ด้านซ้าย (มุม splenic, ส่วนขาลง)', position: 'ตะแคงขวา' },
]

/** Pressing well and safely */
export const PRESS_TIPS = [
  'ใช้ฝ่ามือแบนหรือปลายนิ้วรวมกัน กดนิ่ง ๆ แล้วค่อย ๆ เพิ่มแรง ไม่กดกระแทก',
  'บอกผู้ป่วยก่อนกด ถามหมอว่าได้ผลไหม แล้วค่อยขยับตำแหน่งทีละนิด',
  'ยืนบนสเต็ปให้ตัวอยู่เหนือมือ ใช้น้ำหนักตัวแทนแรงข้อมือ ลดปวดหลังและข้อมือ',
  'ผู้ป่วยปวดมากหรือหน้าท้องแข็งตึงขึ้นเรื่อย ๆ ให้บอกหมอทันที',
  'ถามหมอก่อนกดในผู้ป่วยที่มีแผลผ่าตัดหน้าท้องใหม่ ไส้เลื่อน ทวารเทียม (stoma) หรือหลอดเลือดแดงใหญ่ในท้องโป่งพอง',
]

export const COLON_DISCLAIMER =
  'ตัวเลข ซม. เป็นค่าประมาณเมื่อกล้องตรงไม่ขด แต่ละคนต่างกัน ส่วนตำแหน่งกดและท่าเป็นแนวทางทั่วไป หมอแต่ละคนอาจขอต่างกัน — จดวิธีของแต่ละหมอไว้ในโน้ตของฉันได้'

/* ── The scope's way in ── */

/** Segments the scope passes, in order, each with its cm range and centre line */
export const SCOPE_SEGMENTS = COLON_PARTS.filter((p) => p.cm && p.scopePath)

const SEGMENT_POINTS = new Map(SCOPE_SEGMENTS.map((p) => [p.id, samplePath(p.scopePath!)]))

/** The slider's end: into the terminal ileum */
export const MAX_DEPTH = SCOPE_SEGMENTS[SCOPE_SEGMENTS.length - 1].cm![1]

/** Where the tip is at this depth (cm from the anal verge, scope straight) */
export function segmentAt(depth: number): BodyPart {
  return SCOPE_SEGMENTS.find((p) => depth < p.cm![1]) ?? SCOPE_SEGMENTS[SCOPE_SEGMENTS.length - 1]
}

/** The scope drawn along the bowel up to this depth; the last point is its tip */
export function scopeRoute(depth: number): Point[] {
  const out: Point[] = []
  for (const p of SCOPE_SEGMENTS) {
    const [from, to] = p.cm!
    if (depth <= from) break
    const pts = cutPolyline(SEGMENT_POINTS.get(p.id)!, (depth - from) / (to - from))
    out.push(...(out.length ? pts.slice(1) : pts))
  }
  return out
}
