import type { ModelId } from '../table3d/models'

/** What the instruments on the 3D table are called, what for, and how to tell them apart */

export type TraySourceId = 'hemo' | 'tissue' | 'scissors' | 'towel' | 'scalpels' | 'holders' | 'yankauer' | 'general' | 'jomi564' | 'jomi557' | 'army52' | 'army53' | 'sharps'

export const TRAY_SOURCES: Record<TraySourceId, { short: string; name: string; url: string }> = {
  hemo: { short: 'USask Hemostatic forceps', name: 'University of Saskatchewan: Hemostatic forceps', url: 'https://wcvm.usask.ca/vsac205/Lab1/hemostatic-forceps.php' },
  tissue: { short: 'USask Tissue forceps', name: 'University of Saskatchewan: Tissue forceps', url: 'https://wcvm.usask.ca/vsac205/Lab1/tissue-forceps.php' },
  scissors: { short: 'USask Scissors', name: 'University of Saskatchewan: Scissors', url: 'https://wcvm.usask.ca/vsac205/Lab1/scissors.php' },
  towel: { short: 'USask Towel clamps', name: 'University of Saskatchewan: Towel clamps', url: 'https://wcvm.usask.ca/vsac205/Lab1/towel-clamps.php' },
  scalpels: { short: 'USask Scalpels', name: 'University of Saskatchewan: Scalpels', url: 'https://wcvm.usask.ca/vsac205/Lab1/scalpels.php' },
  holders: { short: 'USask Needle holders', name: 'University of Saskatchewan: Needle holders', url: 'https://wcvm.usask.ca/vsac205/Lab1/needle-holders.php' },
  yankauer: { short: 'Wikipedia Yankauer', name: 'Wikipedia: Yankauer suction tip', url: 'https://en.wikipedia.org/wiki/Yankauer_suction_tip' },
  general: { short: 'Wikipedia', name: 'Wikipedia: Instruments used in general surgery', url: 'https://en.wikipedia.org/wiki/Instruments_used_in_general_surgery' },
  jomi564: { short: 'JOMI เปิดถุงน้ำดี', name: 'JOMI 564: Setup for an open cholecystectomy', url: 'https://jomi.com/article/564/setup-for-an-open-cholecystectomy-eastwick-college-ramsey-nj/transcript' },
  jomi557: { short: 'JOMI เปิดช่องท้อง', name: 'JOMI 557: Setup for an exploratory laparotomy', url: 'https://jomi.com/article/557/setup-for-an-exploratory-laparotomy-with-possible-splenectomy-south-college-knoxville-tn/transcript' },
  army52: { short: 'US Army back table', name: 'US Army MD0935: Instruments arranged on the back table', url: 'https://armymedical.tpub.com/md0935/Instruments-arranged-on-the-back-table-Routine-Procedures-for-an-Operation-52.htm' },
  army53: { short: 'US Army Mayo stand', name: 'US Army MD0935: Arrangement of instruments on the Mayo stand', url: 'https://armymedical.tpub.com/md0935/Arrangement-of-instruments-on-the-Mayo-stand-Routine-Procedures-for-an-Operation-53.htm' },
  sharps: { short: 'Infection Control Today', name: 'Infection Control Today: Handing off sharps', url: 'https://www.infectioncontroltoday.com/view/handing-sharps-0' },
}

export interface TrayItem {
  id: ModelId
  name: string
  /** What the team also calls it */
  call?: string
  use: string
  /** How to know it when you see it */
  mark: string
  /** The one it is taken for most easily */
  pair: ModelId
  /** What the surgeon says when not using its name, and what else would do as well */
  task: string
  also?: ModelId[]
  /** Finds it in her own instrument sets */
  match: RegExp
  sources: TraySourceId[]
}

export const TRAY: TrayItem[] = [
  { id: 'scalpel3', name: 'Scalpel handle No.3', call: 'ด้ามมีดเบอร์ 3', use: 'ใส่ใบมีดเบอร์ 10, 11, 12, 15', mark: 'ใบมีดเล็ก ด้ามแคบกว่าเบอร์ 4', pair: 'scalpel4', task: 'จะลงมีดที่ผิวหนัง', also: ['scalpel4'], match: /(scalpel|knife|bp|มีด).*[^\d][37]\b/i, sources: ['scalpels'] },
  { id: 'scalpel4', name: 'Scalpel handle No.4', call: 'ด้ามมีดเบอร์ 4', use: 'ใส่ใบมีดใหญ่ เบอร์ 20–24', mark: 'ใบมีดใหญ่และด้ามกว้างกว่าเบอร์ 3', pair: 'scalpel3', task: 'ขอด้ามที่ใส่ใบมีดเบอร์ 20', match: /(scalpel|knife|bp|มีด).*[^\d]4\b/i, sources: ['scalpels'] },
  { id: 'mayoCurved', name: 'Mayo scissors (curved)', call: 'กรรไกร Mayo โค้ง', use: 'ตัดเนื้อเยื่อหนา เช่น fascia', mark: 'ใบหนาและหนัก ปลายโค้ง', pair: 'metz', task: 'จะตัด fascia', also: ['mayoStraight'], match: /mayo(?!.*(straight|ตรง|ตัดไหม|stand))/i, sources: ['scissors'] },
  { id: 'mayoStraight', name: 'Mayo scissors (straight)', call: 'กรรไกรตัดไหม', use: 'ตัดไหม', mark: 'ใบหนาเหมือน Mayo โค้ง แต่ปลายตรง', pair: 'mayoCurved', task: 'จะตัดไหม', match: /mayo.*(straight|ตรง|ตัดไหม)|กรรไกรตัดไหม|suture scissors/i, sources: ['scissors'] },
  { id: 'metz', name: 'Metzenbaum scissors', call: 'กรรไกร Metz', use: 'เลาะและตัดเนื้อเยื่อบาง', mark: 'ก้านยาว ใบสั้นและบางกว่า Mayo', pair: 'mayoCurved', task: 'จะเลาะเนื้อเยื่อบาง ๆ', match: /metz/i, sources: ['scissors'] },
  { id: 'tissue', name: 'Tissue forceps (toothed)', call: 'ฟอร์เซปมีเขี้ยว', use: 'จับผิวหนังและ fascia', mark: 'ปลายมีเขี้ยว', pair: 'dressing', task: 'ขอฟอร์เซปมีเขี้ยว จับ fascia', also: ['adson'], match: /tissue forceps|toothed|มีเขี้ยว/i, sources: ['tissue'] },
  { id: 'dressing', name: 'Dressing forceps (non-toothed)', call: 'ฟอร์เซปไม่มีเขี้ยว', use: 'จับเนื้อเยื่อบอบบาง', mark: 'ปลายไม่มีเขี้ยว มีแต่ร่องขวาง', pair: 'tissue', task: 'ขอฟอร์เซปไม่มีเขี้ยว', also: ['debakey'], match: /dressing forceps|non-?toothed|smooth forceps|ไม่มีเขี้ยว/i, sources: ['tissue'] },
  { id: 'adson', name: 'Adson forceps', use: 'จับขอบผิวหนังตอนเย็บปิด', mark: 'ด้ามกว้าง แต่ปลายเล็กเรียว มีเขี้ยว 1×2', pair: 'tissue', task: 'จะเย็บผิวหนัง ขอฟอร์เซปปลายเล็ก', match: /adson/i, sources: ['tissue'] },
  { id: 'debakey', name: 'DeBakey forceps', use: 'จับหลอดเลือดและเนื้อเยื่อโดยไม่ทำให้ช้ำ', mark: 'ยาวและเรียว ปลายมีสันละเอียด ไม่มีเขี้ยว', pair: 'dressing', task: 'จะจับหลอดเลือด อย่าให้ช้ำ', match: /de\s?bakey/i, sources: ['tissue'] },
  { id: 'mosquito', name: 'Mosquito forceps', use: 'หนีบหลอดเลือดเล็ก', mark: 'ตัวเล็กที่สุดในกลุ่มที่หนีบ ร่องขวางเต็มปาก', pair: 'kelly', task: 'หนีบเส้นเลือดเล็ก ๆ ตรงนี้', match: /mosquito/i, sources: ['hemo'] },
  { id: 'kelly', name: 'Kelly forceps', use: 'หนีบหลอดเลือดและเนื้อเยื่อขนาดกลาง', mark: 'ใหญ่กว่า mosquito ร่องขวางมีแค่ช่วงปลาย', pair: 'mosquito', task: 'หนีบเส้นเลือดขนาดกลาง', match: /kelly|\bclamp\b/i, sources: ['hemo'] },
  { id: 'kocher', name: 'Kocher forceps', use: 'จับเนื้อเยื่อหนา เช่น fascia', mark: 'ปากตรงและยาว ปลายสุดมีเขี้ยว', pair: 'kelly', task: 'จับขอบ fascia ให้แน่น อย่าให้ลื่น', match: /kocher/i, sources: ['general'] },
  { id: 'allis', name: 'Allis forceps', use: 'จับเนื้อเยื่อที่จะตัดออก', mark: 'ปลายเป็นซี่เขี้ยวเล็กขบกัน', pair: 'babcock', task: 'จับชิ้นเนื้อที่จะตัดออก', match: /allis/i, sources: ['tissue'] },
  { id: 'babcock', name: 'Babcock forceps', use: 'จับลำไส้หรือท่อโดยไม่บาด', mark: 'ปลายกว้างและโปร่ง ไม่มีเขี้ยว', pair: 'allis', task: 'จับลำไส้ อย่าให้บาด', match: /babcock/i, sources: ['tissue'] },
  { id: 'needle', name: 'Needle holder', call: 'ที่จับเข็ม', use: 'จับเข็มเย็บ', mark: 'ปากสั้นเมื่อเทียบกับด้าม มีลายตาราง', pair: 'kelly', task: 'จะเย็บแล้ว', match: /needle (holder|driver)|จับเข็ม/i, sources: ['holders'] },
  { id: 'towel', name: 'Towel clip (Backhaus)', use: 'ยึดผ้าคลุม', mark: 'ปลายแหลมโค้งเข้าหากัน', pair: 'mosquito', task: 'จะยึดผ้าคลุม', match: /towel cl|backhaus|หนีบผ้า/i, sources: ['towel'] },
  { id: 'army', name: 'Army-Navy retractor', use: 'ถ่างแผลตื้น', mark: 'แผ่นแบน งอทั้งสองปลาย', pair: 'richardson', task: 'เปิดแผลชั้นตื้น', match: /army|navy/i, sources: ['general', 'jomi557'] },
  { id: 'richardson', name: 'Richardson retractor', use: 'ถ่างแผลหน้าท้อง', mark: 'มีด้ามจับ ใบงอตั้งฉากข้างเดียว', pair: 'army', task: 'รั้งผนังหน้าท้อง', match: /richardson/i, sources: ['general'] },
  { id: 'deaver', name: 'Deaver retractor', use: 'ถ่างแผลลึกในช่องท้อง', mark: 'แผ่นยาวโค้งคล้ายเครื่องหมายคำถาม', pair: 'richardson', task: 'รั้งอวัยวะลึกในช่องท้อง', match: /deaver/i, sources: ['general'] },
  { id: 'balfour', name: 'Balfour retractor', use: 'ถ่างแผลหน้าท้องค้างไว้ ไม่ต้องมีคนถือ', mark: 'มีรางเลื่อนกับแขนถ่างสองข้าง', pair: 'richardson', task: 'ถ่างหน้าท้องค้างไว้เลย', match: /balfour/i, sources: ['jomi557'] },
  { id: 'yankauer', name: 'Yankauer suction', use: 'ดูดเลือดและของเหลวในแผล', mark: 'ตัวงอ ปลายเป็นปุ่มมน', pair: 'poole', task: 'ดูดเลือดในแผล', match: /yankauer/i, sources: ['yankauer', 'jomi557'] },
  { id: 'poole', name: 'Poole suction', use: 'ดูดของเหลวในช่องท้อง', mark: 'ท่อตรง มีรูเล็กรอบตัว', pair: 'yankauer', task: 'เข้าช่องท้องแล้ว มีน้ำเยอะ ดูดหน่อย', match: /poole/i, sources: ['jomi557'] },
  { id: 'lap', name: 'ผ้าซับ (lap sponge)', use: 'ซับเลือดและกันเนื้อเยื่อ', mark: 'ผ้าหนาพับซ้อน มีสายที่มุม', pair: 'lap', task: 'ขอผ้าซับ', match: /\blaps?\b|lap sponge|ผ้าซับ|swab/i, sources: ['jomi564'] },
]

export const TRAY_BY_ID = new Map(TRAY.map((t) => [t.id, t]))

export const TABLE_TIPS: { text: string; sources: TraySourceId[] }[] = [
  { text: 'Mayo ตอนเริ่มเคส วางแค่ของที่ใช้กับแผลแรก ไม่วางแน่น', sources: ['army53'] },
  { text: 'Back table: ของที่มีห่วงเรียงบนผ้าม้วน ของเล็กไว้ด้านหน้า retractor ไว้ด้านหลังตรงกลาง', sources: ['army52'] },
  { text: 'มีดที่ลงผิวหนังแล้ว เอากลับไปไว้ back table ใช้อีกเล่มกับชั้นที่ลึกกว่า', sources: ['jomi557'] },
  { text: 'ใส่ใบมีดด้วย needle holder ไม่ใช้นิ้ว', sources: ['army53'] },
  { text: 'ของมีคมส่งทีละชิ้น บอกออกเสียง และวางในจุดพักกลาง ไม่ส่งมือต่อมือ', sources: ['sharps'] },
]
