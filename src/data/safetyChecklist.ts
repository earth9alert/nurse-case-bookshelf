/** The WHO Surgical Safety Checklist (2009), in Thai: 3 pauses of one operation */

export type SafetyPhaseId = 'signIn' | 'timeOut' | 'signOut'

/**
 * check: confirmed or not yet
 * checkNa: confirmed, or not applicable to this case
 * risk: none, or there is one and then what was readied for it must be ticked too
 */
export type SafetyKind = 'check' | 'checkNa' | 'risk'

export interface SafetyItem {
  id: string
  text: string
  kind: SafetyKind
  /** For a risk that is there: what has to be ready */
  ready?: string
  /** Says what was asked of whom, under the text */
  hint?: string
  /** Shows the count sheet's status beside it */
  count?: boolean
}

export interface SafetyPhase {
  id: SafetyPhaseId
  name: string
  when: string
  who: string
  items: SafetyItem[]
}

export const SAFETY_PHASES: SafetyPhase[] = [
  {
    id: 'signIn',
    name: 'Sign in',
    when: 'ก่อนให้ยาระงับความรู้สึก',
    who: 'พยาบาล + วิสัญญี',
    items: [
      { id: 'si-identity', kind: 'check', text: 'ผู้ป่วยยืนยันชื่อ ตำแหน่งผ่าตัด หัตถการ และใบยินยอมแล้ว' },
      { id: 'si-site', kind: 'checkNa', text: 'ทำเครื่องหมายตำแหน่งผ่าตัดแล้ว' },
      { id: 'si-anaesthesia', kind: 'check', text: 'ตรวจเครื่องดมยาและยาระงับความรู้สึกครบแล้ว' },
      { id: 'si-oximeter', kind: 'check', text: 'ติด pulse oximeter กับผู้ป่วยและทำงานอยู่' },
      { id: 'si-allergy', kind: 'risk', text: 'ผู้ป่วยมีประวัติแพ้', ready: 'ทีมรู้แล้วว่าแพ้อะไร' },
      { id: 'si-airway', kind: 'risk', text: 'ทางเดินหายใจยาก หรือเสี่ยงสำลัก', ready: 'อุปกรณ์และคนช่วยพร้อม' },
      {
        id: 'si-blood', kind: 'risk', text: 'เสี่ยงเสียเลือดเกิน 500 มล. (เด็ก 7 มล./กก.)',
        ready: 'เปิดเส้น 2 เส้นหรือ central line และเตรียมสารน้ำแล้ว',
      },
    ],
  },
  {
    id: 'timeOut',
    name: 'Time out',
    when: 'ก่อนลงมีด',
    who: 'พยาบาล + วิสัญญี + ศัลยแพทย์',
    items: [
      { id: 'to-team', kind: 'check', text: 'ทุกคนในทีมแนะนำชื่อและหน้าที่ของตัวเองแล้ว' },
      { id: 'to-confirm', kind: 'check', text: 'ศัลยแพทย์ วิสัญญี และพยาบาลยืนยันชื่อผู้ป่วย ตำแหน่งผ่าตัด และหัตถการ' },
      { id: 'to-antibiotic', kind: 'checkNa', text: 'ให้ยาปฏิชีวนะป้องกันการติดเชื้อภายใน 60 นาทีก่อนลงมีดแล้ว' },
      {
        id: 'to-surgeon', kind: 'check', text: 'ศัลยแพทย์บอกขั้นตอนที่วิกฤต ใช้เวลานานเท่าไร และคาดว่าเสียเลือดเท่าไร',
        hint: 'เหตุการณ์ที่อาจเกิด',
      },
      { id: 'to-anaesthetist', kind: 'check', text: 'วิสัญญีบอกข้อกังวลเฉพาะของผู้ป่วยรายนี้', hint: 'เหตุการณ์ที่อาจเกิด' },
      { id: 'to-sterile', kind: 'check', text: 'พยาบาลยืนยันความปราศจากเชื้อ รวมผลตัวชี้วัดการทำให้ปราศจากเชื้อ', hint: 'เหตุการณ์ที่อาจเกิด' },
      { id: 'to-equipment', kind: 'check', text: 'พยาบาลแจ้งปัญหาหรือข้อกังวลเรื่องเครื่องมือแล้ว', hint: 'เหตุการณ์ที่อาจเกิด' },
      { id: 'to-imaging', kind: 'checkNa', text: 'เปิดแสดงภาพเอกซเรย์ที่จำเป็นแล้ว' },
    ],
  },
  {
    id: 'signOut',
    name: 'Sign out',
    when: 'ก่อนผู้ป่วยออกจากห้องผ่าตัด',
    who: 'พยาบาลทวนกับทีม',
    items: [
      { id: 'so-procedure', kind: 'check', text: 'ทวนชื่อหัตถการที่ทำจริง' },
      { id: 'so-count', kind: 'check', text: 'นับเครื่องมือ ผ้าซับ และเข็มครบ', count: true },
      { id: 'so-specimen', kind: 'checkNa', text: 'ติดป้ายสิ่งส่งตรวจแล้ว อ่านออกเสียงรวมชื่อผู้ป่วย' },
      { id: 'so-equipment', kind: 'risk', text: 'มีปัญหาเครื่องมือที่ต้องแก้', ready: 'แจ้งแล้ว' },
      { id: 'so-recovery', kind: 'check', text: 'ศัลยแพทย์ วิสัญญี และพยาบาลทวนเรื่องสำคัญในการดูแลหลังผ่าตัด' },
    ],
  },
]
