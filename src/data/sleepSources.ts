/** Where the advice on sleeping round a night shift comes from. Read on 31 December 2026. */
export type SleepSourceId = 'nap' | 'nioshNap' | 'inertia' | 'after' | 'glasses' | 'drive' | 'drake' | 'bma' | 'grampian' | 'mps'

const NIOSH = 'https://www.cdc.gov/niosh/work-hour-training-for-nurses/longhours'

export const SLEEP_SOURCES: Record<SleepSourceId, { short: string; name: string; url: string }> = {
  nap: { short: 'NIOSH งีบก่อนเวร', name: 'NIOSH หลักสูตรพยาบาลเวรผลัด บทงีบก่อนเวรดึก', url: `${NIOSH}/mod7/06.html` },
  nioshNap: { short: 'NIOSH งีบระหว่างเวร', name: 'NIOSH หลักสูตรพยาบาลเวรผลัด บทงีบระหว่างเวร', url: `${NIOSH}/mod7/08.html` },
  inertia: { short: 'NIOSH ช่วงมึนหลังตื่น', name: 'NIOSH หลักสูตรพยาบาลเวรผลัด บทอาการมึนหลังตื่น', url: `${NIOSH}/mod7/03.html` },
  after: { short: 'NIOSH นอนหลังเวรดึก', name: 'NIOSH หลักสูตรพยาบาลเวรผลัด บทนอนหลังเวรดึก', url: `${NIOSH}/mod9/05.html` },
  glasses: { short: 'NIOSH แสงและแว่นดำ', name: 'NIOSH หลักสูตรพยาบาลเวรผลัด บทเลี่ยงแสง', url: `${NIOSH}/mod6/07.html` },
  drive: { short: 'NIOSH ง่วงขณะขับรถ', name: 'NIOSH หลักสูตรพยาบาลเวรผลัด บทป้องกันอุบัติเหตุ', url: `${NIOSH}/mod11/04.html` },
  drake: { short: 'Drake 2013', name: 'Drake และคณะ 2013 กาแฟก่อนนอน 0, 3 และ 6 ชั่วโมง (ผู้ร่วมวิจัย 12 คน ไม่ใช่คนทำเวร)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3805807' },
  bma: { short: 'BMA', name: 'สมาคมแพทย์อังกฤษ คู่มือจัดการความล้า (2019)', url: 'https://www.bma.org.uk/media/1073/bma_fatiguesl-sleep_deprivation_guidance_oct_2019.pdf' },
  grampian: { short: 'NHS Grampian', name: 'NHS Grampian คู่มือดูแลตัวเองเวรดึก', url: 'https://www.nhsgrampian.org/globalassets/foidocument/foi-public-documents1---all-documents/night-shift-wellbeing-guide.pdf' },
  mps: { short: 'MPS', name: 'Medical Protection Society: Surviving a night shift', url: 'https://medicalprotection.org/uk/articles/surviving-a-night-shift' },
}
