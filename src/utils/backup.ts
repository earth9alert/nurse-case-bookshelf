import type { SurgicalCase } from '../types/case'
import { validateCase } from './caseValidator'
import {
  DEFAULT_SETTINGS, parseExtrasMap, parseSettings, parseShiftMap,
  type ExtrasMap, type ShiftMap, type ShiftSettings,
} from './shifts'
import { parseSurgeons, type SurgeonNote } from './surgeons'
import { parseInstrumentSets, type InstrumentSet } from './instruments'
import { DEFAULT_LICENSE, parseLicense, type LicenseDoc } from './license'
import { DEFAULT_WORKOUT_DOC, parseWorkoutDoc, type WorkoutDoc } from './workout'
import { collectDocs, readDocs, type BackupDocs } from './backupDocs'

/** Shift schedule as stored in a backup file */
export interface ScheduleBackup {
  shifts: ShiftMap
  extras: ExtrasMap
  settings: ShiftSettings | null
  /** Surgeon preference notes (kept with the schedule in backups) */
  surgeons?: SurgeonNote[]
  /** Instrument sets */
  instruments?: InstrumentSet[]
  /** Licence expiry and CNEU credits */
  license?: LicenseDoc
  /** Treadmill plan settings and log */
  workouts?: WorkoutDoc
}

/** Anything entered on the licence page (an untouched one stays out of files) */
const hasLicense = (l?: LicenseDoc): l is LicenseDoc =>
  Boolean(l && (l.expiry || l.entries.length || JSON.stringify({ ...l, entries: [] }) !== JSON.stringify(DEFAULT_LICENSE)))

/** A treadmill doc with anything in it (an untouched one stays out of files) */
const hasWorkouts = (w?: WorkoutDoc): w is WorkoutDoc =>
  Boolean(w && (w.log.length || Object.keys(w.overrides).length || JSON.stringify({ ...w, log: [], overrides: {} }) !== JSON.stringify(DEFAULT_WORKOUT_DOC)))

function scheduleFields(schedule?: ScheduleBackup) {
  if (!schedule) return {}
  return {
    ...(Object.keys(schedule.shifts).length ? { shifts: schedule.shifts } : {}),
    ...(Object.keys(schedule.extras).length ? { shiftExtras: schedule.extras } : {}),
    // Untouched defaults stay out, so importing the file elsewhere can't reset rates set there
    ...(schedule.settings && JSON.stringify(parseSettings(schedule.settings)) !== JSON.stringify(DEFAULT_SETTINGS)
      ? { shiftSettings: schedule.settings }
      : {}),
    ...(schedule.surgeons?.length ? { surgeons: schedule.surgeons } : {}),
    ...(schedule.instruments?.length ? { instruments: schedule.instruments } : {}),
    ...(hasLicense(schedule.license) ? { license: schedule.license } : {}),
    ...(hasWorkouts(schedule.workouts) ? { workouts: schedule.workouts } : {}),
  }
}

const BACKUP_VERSION = 1

export interface BackupFile {
  version: number
  exportedAt: string
  cases: SurgicalCase[]
  /** Work schedule, date key → shifts (added later; older files have none) */
  shifts?: ShiftMap
  /** OT cases, PR and team per day */
  shiftExtras?: ExtrasMap
  /** Pay rates and team names */
  shiftSettings?: ShiftSettings
  surgeons?: SurgeonNote[]
  instruments?: InstrumentSet[]
  license?: LicenseDoc
  workouts?: WorkoutDoc
  /** Rooms, experience, handover, money… (added later; see backupDocs.ts) */
  docs?: BackupDocs
}

// ── Export (without images for readability) ──────────────────────────────

export function exportBackupReadable(cases: SurgicalCase[], schedule?: ScheduleBackup): string {
  // Remove images to make JSON readable
  const casesWithoutImages = cases.map(c => ({
    ...c,
    images: Object.keys(c.images).reduce((acc, key) => {
      const imgs = c.images[key as keyof typeof c.images]
      acc[key] = imgs ? `[${imgs.length} รูป]` : []
      return acc
    }, {} as any)
  }))

  const payload = {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    note: 'ไฟล์นี้ไม่มีรูปภาพ - ใช้สำหรับอ่านข้อมูลเท่านั้น ไม่สามารถนำเข้ากลับได้',
    totalCases: cases.length,
    cases: casesWithoutImages,
    ...scheduleFields(schedule),
  }

  const json = JSON.stringify(payload, null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)

  const dateStr = new Date()
    .toLocaleDateString('th-TH', { year: 'numeric', month: '2-digit', day: '2-digit' })
    .replace(/\//g, '-')

  const fileName = `nurse-cases-readable-${dateStr}.json`

  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()

  setTimeout(() => URL.revokeObjectURL(url), 10_000)

  return fileName
}

// ── Export ───────────────────────────────────────────────────────────────────

export function buildBackup(cases: SurgicalCase[], schedule?: ScheduleBackup, docs: BackupDocs = {}): BackupFile {
  return {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    cases,
    ...scheduleFields(schedule),
    ...(Object.keys(docs).length ? { docs } : {}),
  }
}

/** With the schedule: the full backup, with every synced document. Without it: the cases alone */
export function exportBackup(cases: SurgicalCase[], schedule?: ScheduleBackup): string {
  const payload = buildBackup(cases, schedule, schedule ? collectDocs() : {})

  const json = JSON.stringify(payload, null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)

  const dateStr = new Date()
    .toLocaleDateString('th-TH', { year: 'numeric', month: '2-digit', day: '2-digit' })
    .replace(/\//g, '-')

  const fileName = `nurse-cases-backup-${dateStr}.json`

  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()

  // Clean up object URL after a short delay
  setTimeout(() => URL.revokeObjectURL(url), 10_000)

  return fileName
}

// ── Export single case ────────────────────────────────────────────────────

export function exportSingleCase(surgicalCase: SurgicalCase): string {
  const payload: BackupFile = {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    cases: [surgicalCase],
  }

  const json = JSON.stringify(payload, null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)

  // Sanitize filename
  const safeName = surgicalCase.title
    .replace(/[^a-zA-Z0-9ก-๙\s-]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 40)
  const fileName = `case-${safeName}.json`

  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)

  return fileName
}

export interface ImportResult {
  ok: true
  cases: SurgicalCase[]
  skipped: number
  /** Shift schedule in the file, or null when it has none */
  schedule: ScheduleBackup | null
  /** Rooms, experience, handover, money… in the file */
  docs: BackupDocs
}

export interface ImportError {
  ok: false
  message: string
}

const MAX_IMPORT_CASES = 1000
// Full backups embed photos, so allow room for them
const MAX_FILE_SIZE_MB = 60

export async function importBackup(file: File): Promise<ImportResult | ImportError> {
  if (!file.name.toLowerCase().endsWith('.json') && file.type !== 'application/json') {
    return { ok: false, message: 'ไฟล์ต้องเป็น .json เท่านั้น' }
  }

  if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
    return { ok: false, message: `ไฟล์ใหญ่เกิน ${MAX_FILE_SIZE_MB} MB` }
  }

  let raw: string
  try {
    raw = await file.text()
  } catch {
    return { ok: false, message: 'อ่านไฟล์ไม่ได้' }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, message: 'ไฟล์ JSON ไม่ถูกต้อง' }
  }

  // Accept both the versioned backup format and a plain array of cases
  let rawCases: unknown[]
  let schedule: ScheduleBackup | null = null
  let docs: BackupDocs = {}
  if (Array.isArray(parsed)) {
    rawCases = parsed
  } else if (
    typeof parsed === 'object' &&
    parsed !== null &&
    'cases' in parsed &&
    Array.isArray((parsed as Record<string, unknown>).cases)
  ) {
    rawCases = (parsed as BackupFile).cases
    const p = parsed as Record<string, unknown>
    docs = readDocs(p.docs)
    const shifts = parseShiftMap(p.shifts)
    const extras = parseExtrasMap(p.shiftExtras)
    const settings = p.shiftSettings ? parseSettings(p.shiftSettings) : null
    const surgeons = parseSurgeons(p.surgeons)
    const instruments = parseInstrumentSets(p.instruments)
    const license = p.license ? parseLicense(p.license) : undefined
    const withLicense = hasLicense(license)
    const workouts = p.workouts ? parseWorkoutDoc(p.workouts) : undefined
    const withWorkouts = hasWorkouts(workouts)
    if (Object.keys(shifts).length || Object.keys(extras).length || settings || surgeons.length || instruments.length || withLicense || withWorkouts) {
      schedule = {
        shifts,
        extras,
        settings,
        ...(surgeons.length ? { surgeons } : {}),
        ...(instruments.length ? { instruments } : {}),
        ...(withLicense ? { license } : {}),
        ...(withWorkouts ? { workouts } : {}),
      }
    }
  } else {
    return { ok: false, message: 'รูปแบบไฟล์ไม่ถูกต้อง — ต้องเป็นไฟล์ backup จากแอปนี้' }
  }

  // Limit number of cases to prevent DoS
  if (rawCases.length > MAX_IMPORT_CASES) {
    return { ok: false, message: `ไฟล์มีเคสมากเกินไป (${rawCases.length} เคส) — อนุญาตสูงสุด ${MAX_IMPORT_CASES} เคส` }
  }

  const valid: SurgicalCase[] = []
  let skipped = 0

  for (const item of rawCases) {
    const result = validateCase(item)
    if (result !== null) {
      valid.push(result)
    } else {
      skipped++
    }
  }

  if (valid.length === 0 && !schedule && Object.keys(docs).length === 0) {
    return { ok: false, message: `ไม่พบเคสที่ถูกต้องในไฟล์ (ถูกข้าม ${skipped} รายการ)` }
  }

  return { ok: true, cases: valid, skipped, schedule, docs }
}
