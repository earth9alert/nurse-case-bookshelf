/**
 * Colonoscopy helper: the withdrawal timer, specimen jars and the Boston Bowel Preparation Scale.
 * Kept on this device only and holds nothing about the patient: no name, no HN.
 */

/** Where a specimen came from, in the order the scope meets them on the way out */
export const SCOPE_SITES = [
  { id: 'terminal-ileum', en: 'Terminal ileum', th: 'ลำไส้เล็กส่วนปลาย', short: 'TI', abbr: 'Ileum' },
  { id: 'cecum', en: 'Cecum', th: 'ซีกัม', short: 'ซีกัม', abbr: 'Cecum' },
  { id: 'ascending', en: 'Ascending colon', th: 'ส่วนขาขึ้น', short: 'ขาขึ้น', abbr: 'Ascending' },
  { id: 'hepatic-flexure', en: 'Hepatic flexure', th: 'มุมใกล้ตับ', short: 'มุมตับ', abbr: 'Hepatic' },
  { id: 'transverse', en: 'Transverse colon', th: 'ส่วนขวาง', short: 'ขวาง', abbr: 'Transverse' },
  { id: 'splenic-flexure', en: 'Splenic flexure', th: 'มุมใกล้ม้าม', short: 'มุมม้าม', abbr: 'Splenic' },
  { id: 'descending', en: 'Descending colon', th: 'ส่วนขาลง', short: 'ขาลง', abbr: 'Descending' },
  { id: 'sigmoid', en: 'Sigmoid colon', th: 'ซิกมอยด์', short: 'ซิกมอยด์', abbr: 'Sigmoid' },
  { id: 'rectum', en: 'Rectum', th: 'ไส้ตรง', short: 'ไส้ตรง', abbr: 'Rectum' },
] as const

export type SiteId = (typeof SCOPE_SITES)[number]['id']
export const SITE_BY_ID = new Map(SCOPE_SITES.map((s) => [s.id as SiteId, s]))

export type JarKind = 'polyp' | 'biopsy'
export const JAR_KINDS: { id: JarKind; th: string; en: string }[] = [
  { id: 'polyp', th: 'ติ่งเนื้อ', en: 'polyp' },
  { id: 'biopsy', th: 'ชิ้นเนื้อ', en: 'biopsy' },
]

/** How a polyp came off */
export const POLYP_METHODS = ['cold snare', 'hot snare', 'forceps', 'EMR'] as const
export type PolypMethod = (typeof POLYP_METHODS)[number]

export interface Jar {
  id: string
  site: SiteId
  kind: JarKind
  /** Pieces in the jar */
  pieces: number
  /** Polyp size in mm, as typed */
  size: string
  method: PolypMethod | ''
  /** Distance from the anal verge in cm, as typed (optional) */
  cm: string
}

/* ── Boston Bowel Preparation Scale ── */

/** The three parts of the colon that are scored, and the sites each covers */
export const BBPS_SEGMENTS = [
  { id: 'right', th: 'ด้านขวา', en: 'Right', covers: 'ซีกัม · ส่วนขาขึ้น', sites: ['cecum', 'ascending'] },
  { id: 'transverse', th: 'ส่วนขวาง', en: 'Transverse', covers: 'มุมตับ · ส่วนขวาง · มุมม้าม', sites: ['hepatic-flexure', 'transverse', 'splenic-flexure'] },
  { id: 'left', th: 'ด้านซ้าย', en: 'Left', covers: 'ส่วนขาลง · ซิกมอยด์ · ไส้ตรง', sites: ['descending', 'sigmoid', 'rectum'] },
] as const satisfies readonly { id: string; th: string; en: string; covers: string; sites: readonly SiteId[] }[]

export type BbpsScore = 0 | 1 | 2 | 3
export type Bbps = [BbpsScore | null, BbpsScore | null, BbpsScore | null]

export const BBPS_LEVELS: { score: BbpsScore; text: string }[] = [
  { score: 0, text: 'มองไม่เห็นเยื่อบุ เพราะมีอุจจาระแข็งที่ล้างและดูดไม่ออก' },
  { score: 1, text: 'เห็นเยื่อบุบางส่วน ที่เหลือมองไม่ชัดเพราะคราบ เศษอุจจาระ หรือน้ำขุ่น' },
  { score: 2, text: 'มีคราบ เศษอุจจาระ หรือน้ำขุ่นเล็กน้อย แต่เห็นเยื่อบุชัด' },
  { score: 3, text: 'เห็นเยื่อบุทั้งหมดชัดเจน ไม่มีคราบ เศษ หรือน้ำขุ่น' },
]

export const BBPS_NOTE = 'ให้คะแนนหลังล้างและดูดน้ำออกแล้ว ระหว่างถอนกล้อง แต่ละส่วนได้ 0–3 รวมเต็ม 9'

export function bbpsResult(b: Bbps): { total: number; done: boolean; adequate: boolean } | null {
  if (b.every((s) => s === null)) return null
  const done = b.every((s) => s !== null)
  const total = b.reduce<number>((t, s) => t + (s ?? 0), 0)
  // Adequate: 6 or more in all, and no part below 2
  return { total, done, adequate: done && total >= 6 && b.every((s) => (s ?? 0) >= 2) }
}

/* ── Timer ── */

/** Withdrawal-time goal: at least 6 minutes (screening colonoscopies) */
export const WITHDRAWAL_GOAL_MS = 6 * 60_000

export interface ScopeTimes {
  /** Scope in */
  inAt: number | null
  /** Reached the cecum: withdrawal starts */
  cecumAt: number | null
  /** Scope out */
  outAt: number | null
  /** Withdrawal time spent paused (polypectomy, washing) */
  pausedMs: number
  /** Paused since */
  pauseAt: number | null
}

export const NO_TIMES: ScopeTimes = { inAt: null, cecumAt: null, outAt: null, pausedMs: 0, pauseAt: null }

export type ScopePhase = 'idle' | 'in' | 'out' | 'done'

export const phaseOf = (t: ScopeTimes): ScopePhase =>
  t.outAt != null ? 'done' : t.cecumAt != null ? 'out' : t.inAt != null ? 'in' : 'idle'

/** Time to reach the cecum, if the start was marked */
export const insertionMs = (t: ScopeTimes, now: number) =>
  t.inAt == null ? null : (t.cecumAt ?? t.outAt ?? now) - t.inAt

/** Withdrawal time so far, without the paused stretches */
export function withdrawalMs(t: ScopeTimes, now: number): number | null {
  if (t.cecumAt == null) return null
  const end = t.outAt ?? now
  const paused = t.pausedMs + (t.pauseAt != null ? end - t.pauseAt : 0)
  return Math.max(0, end - t.cecumAt - paused)
}

export const pausedMsOf = (t: ScopeTimes, now: number) =>
  t.pausedMs + (t.pauseAt != null ? (t.outAt ?? now) - t.pauseAt : 0)

/** 7:05 */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/* ── Text to copy ── */

export function jarLine(j: Jar, n: number): string {
  const site = SITE_BY_ID.get(j.site)!
  const bits: string[] = [j.kind]
  if (j.kind === 'polyp' && j.size.trim()) bits.push(`${j.size.trim()} mm`)
  if (j.kind === 'polyp' && j.method) bits.push(j.method)
  if (j.pieces > 1 || j.kind === 'biopsy') bits.push(`${j.pieces} ชิ้น`)
  if (j.cm.trim()) bits.push(`${j.cm.trim()} cm จากปากทวาร`)
  return `${n}. ${site.en} — ${bits.join(', ')}`
}

export function summaryText(times: ScopeTimes, bbps: Bbps, jars: Jar[], now: number, aldrete: Aldrete = NO_ALDRETE): string {
  const lines = [`ส่องลำไส้ใหญ่ ${new Date(times.inAt ?? times.cecumAt ?? now).toLocaleDateString('th-TH')}`]
  const ins = insertionMs(times, now)
  if (ins != null && times.cecumAt != null) lines.push(`ถึง cecum: ${clock(ins)} นาที`)
  const wd = withdrawalMs(times, now)
  if (wd != null) {
    const paused = pausedMsOf(times, now)
    lines.push(`ถอนกล้อง: ${clock(wd)} นาที${paused >= 1000 ? ` (ไม่รวมช่วงพัก ${clock(paused)})` : ''}`)
  }
  const b = bbpsResult(bbps)
  if (b) {
    const parts = BBPS_SEGMENTS.map((s, i) => `${s.en} ${bbps[i] ?? '–'}`).join(' · ')
    lines.push(`Boston: ${parts} = ${b.total}${b.done ? (b.adequate ? ' (adequate)' : ' (inadequate)') : ''}`)
  }
  if (jars.length) {
    lines.push(`ขวดชิ้นเนื้อ ${jars.length} ขวด`)
    jars.forEach((j, i) => lines.push(jarLine(j, i + 1)))
  }
  const a = aldreteResult(aldrete)
  if (a) lines.push(`Aldrete: ${a.total}/10${a.done ? '' : ' (ยังให้คะแนนไม่ครบ)'}`)
  return lines.join('\n')
}

/* ── Before sending the patient back: modified Aldrete score ── */

export type AldreteScore = 0 | 1 | 2
export type Aldrete = [AldreteScore | null, AldreteScore | null, AldreteScore | null, AldreteScore | null, AldreteScore | null]
export const NO_ALDRETE: Aldrete = [null, null, null, null, null]

/** Each item scores 2, 1 or 0 (listed in that order) */
export const ALDRETE_ITEMS: { id: string; th: string; en: string; levels: [string, string, string] }[] = [
  { id: 'activity', th: 'การเคลื่อนไหว', en: 'Activity', levels: ['ขยับแขนขาได้ 4 ข้างตามสั่ง', 'ขยับได้ 2 ข้าง', 'ขยับไม่ได้'] },
  { id: 'respiration', th: 'การหายใจ', en: 'Respiration', levels: ['หายใจลึกและไอได้เต็มที่', 'หายใจตื้นหรือหายใจลำบาก', 'ไม่หายใจ'] },
  { id: 'circulation', th: 'ความดันโลหิต', en: 'Circulation', levels: ['ต่างจากก่อนให้ยาไม่เกิน 20%', 'ต่าง 20–49%', 'ต่าง 50% ขึ้นไป'] },
  { id: 'consciousness', th: 'ความรู้สึกตัว', en: 'Consciousness', levels: ['ตื่นดี', 'เรียกแล้วตื่น', 'ไม่ตอบสนอง'] },
  { id: 'spo2', th: 'ออกซิเจนในเลือด', en: 'SpO₂', levels: ['เกิน 92% ขณะหายใจอากาศปกติ', 'ต้องให้ออกซิเจนจึงได้เกิน 90%', 'ต่ำกว่า 90% แม้ให้ออกซิเจน'] },
]

/** Usual threshold for leaving recovery */
export const ALDRETE_READY = 9

export function aldreteResult(a: Aldrete): { total: number; done: boolean; ready: boolean } | null {
  if (a.every((s) => s === null)) return null
  const done = a.every((s) => s !== null)
  const total = a.reduce<number>((t, s) => t + (s ?? 0), 0)
  return { total, done, ready: done && total >= ALDRETE_READY }
}

/** Shown to the patient before going home (general advice; the unit's own leaflet comes first) */
export const GO_HOME_ADVICE = {
  sedation: [
    'วันนี้ห้ามขับรถหรือขี่มอเตอร์ไซค์ ควรมีคนพากลับบ้าน',
    'งดทำงานกับเครื่องจักร งานที่ต้องตัดสินใจ หรือเซ็นเอกสารสำคัญจนถึงพรุ่งนี้',
    'ท้องอืด ผายลมบ่อยหลังส่อง เป็นเรื่องปกติจากลมที่เป่าเข้าไป เดินไปมาจะดีขึ้น',
  ],
  urgent: [
    'ปวดท้องมาก หรือปวดมากขึ้นเรื่อย ๆ ท้องแข็ง',
    'ถ่ายเป็นเลือดมากกว่าเล็กน้อย หรือมีลิ่มเลือด',
    'มีไข้ หนาวสั่น',
    'คลื่นไส้ อาเจียนมาก',
    'หน้ามืด ใจสั่น จะเป็นลม',
  ],
  polyp: 'ถ้าตัดติ่งเนื้อ เลือดอาจออกช้าได้ถึงราว 2 สัปดาห์หลังส่อง',
  call: 'มีอาการข้างบนให้รีบมาโรงพยาบาล หรือโทร 1669',
}
