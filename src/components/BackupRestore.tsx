import { Fragment, useEffect, useRef, useState } from 'react'
import type { SurgicalCase } from '../types/case'
import { LOCAL_BACKUP_KEY, type SyncStatus } from '../hooks/useCases'
import { exportBackup, exportBackupReadable, importBackup } from '../utils/backup'
import { Icon } from './Icon'
import { PIN_SETTINGS_EVENT, hasPin } from '../utils/pinLock'
import { ACCOUNT_SETTINGS_EVENT } from '../utils/account'
import { SWEET_SETTINGS_EVENT } from '../utils/sweet'
import { OUR_DAYS_EVENT } from '../utils/ourDays'
import { SEASON_SETTINGS_EVENT } from '../hooks/useSeason'
import { getCurrentUserId } from '../hooks/useSupabase'
import type { ScheduleBackup } from '../utils/backup'
import { applyDocs, docLabels, docNames, docTitles, fetchMissingDocs, type BackupDocs } from '../utils/backupDocs'

interface BackupRestoreProps {
  cases: SurgicalCase[]
  onImport: (cases: SurgicalCase[], merge?: boolean) => void
  schedule: ScheduleBackup
  onImportSchedule: (schedule: ScheduleBackup, merge: boolean) => void
  onNavigate?: (view: 'lobby') => void
  open: boolean
  onClose: () => void
  syncStatus: SyncStatus
  onResetSample: () => void
}

type ImportState =
  | { status: 'idle' }
  | { status: 'confirm'; cases: SurgicalCase[]; skipped: number; fileName: string; schedule: ScheduleBackup | null; docs: BackupDocs }
  | { status: 'error'; message: string }
  | { status: 'success'; count: number; shiftDays: number; docs: string[]; left: string[]; unread: string[] }

type ExportState =
  | { status: 'idle' }
  | { status: 'done'; fileName: string; unread?: string[] }

function readLocalBackup(): { savedAt: string; cases: SurgicalCase[] } | null {
  try {
    const raw = localStorage.getItem(LOCAL_BACKUP_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { savedAt?: unknown; cases?: unknown }
    if (!Array.isArray(parsed.cases) || typeof parsed.savedAt !== 'string') return null
    return { savedAt: parsed.savedAt, cases: parsed.cases as SurgicalCase[] }
  } catch {
    return null
  }
}

export function BackupRestore({
  cases, onImport, schedule, onImportSchedule, onNavigate, open, onClose, syncStatus, onResetSample,
}: BackupRestoreProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const [importState, setImportState] = useState<ImportState>({ status: 'idle' })
  const [exportState, setExportState] = useState<ExportState>({ status: 'idle' })
  const cloudEnabled = syncStatus !== 'local'
  const canClearCache = cloudEnabled && syncStatus === 'synced'
  const imageCount = cases.reduce(
    (sum, c) => sum + Object.values(c.images).reduce((s, arr) => s + (arr?.length ?? 0), 0),
    0,
  )

  // Close on Escape and move focus into the sheet when it opens
  useEffect(() => {
    if (!open) return
    sheetRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  // Copy of this device's data kept before the cloud copy replaced it (see useCases)
  // Keep the sheet mounted briefly after closing so it can slide away instead of vanishing
  const [shown, setShown] = useState(open)
  if (open && !shown) setShown(true)
  const closing = shown && !open
  useEffect(() => {
    if (!closing) return
    const timer = window.setTimeout(() => setShown(false), 220)
    return () => window.clearTimeout(timer)
  }, [closing])

  const localBackup = shown ? readLocalBackup() : null

  const handleExportLocalBackup = () => {
    if (!localBackup) return
    const fileName = exportBackup(localBackup.cases)
    setExportState({ status: 'done', fileName })
    setTimeout(() => setExportState({ status: 'idle' }), 8000)
  }

  const handleDiscardLocalBackup = () => {
    if (!window.confirm('ลบสำเนาข้อมูลเดิมในเครื่องนี้? (ควรดาวน์โหลดเก็บไว้ก่อน)')) return
    localStorage.removeItem(LOCAL_BACKUP_KEY)
    onClose()
  }

  const handleExport = async () => {
    const unread = docTitles(await fetchMissingDocs())
    const fileName = exportBackup(cases, schedule)
    setImportState({ status: 'idle' }) // dismiss any import toast
    setExportState({ status: 'done', fileName, unread })
    // Auto-dismiss after 8s; a warning about something missing stays until it is closed
    if (unread.length === 0) setTimeout(() => setExportState({ status: 'idle' }), 8000)
  }

  const handleExportReadable = () => {
    const fileName = exportBackupReadable(cases, schedule)
    setImportState({ status: 'idle' })
    setExportState({ status: 'done', fileName })
    setTimeout(() => setExportState({ status: 'idle' }), 8000)
  }

  const handleClearLocalStorage = async () => {
    if (!canClearCache) return
    if (!window.confirm('ล้างข้อมูลแคชในเครื่องนี้แล้วโหลดใหม่จาก cloud?\n\n(ข้อมูลบน cloud ยังอยู่ครบ)')) {
      return
    }

    try {
      // Only the case cache: theme and reading settings live only on this device
      localStorage.removeItem('nurse-case-bookshelf-cases')
      localStorage.removeItem('nurse-case-bookshelf-cases_minimal')
      console.log('[BackupRestore] ✓ Cleared all local storage')
      // Stop the unload handler from writing the cache straight back
      sessionStorage.setItem('nurse-case-bookshelf-skip-flush', '1')
      window.location.reload()
    } catch (err) {
      console.error('[BackupRestore] Clear failed:', err)
      alert('❌ ล้างข้อมูลล้มเหลว')
    }
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''

    const result = await importBackup(file)
    if (!result.ok) {
      setImportState({ status: 'error', message: result.message })
      return
    }
    setImportState({
      status: 'confirm',
      cases: result.cases,
      skipped: result.skipped,
      fileName: file.name,
      schedule: result.schedule,
      docs: result.docs,
    })
  }

  /** Days with shifts or extras in the file being imported */
  const fileShiftDays = importState.status === 'confirm' && importState.schedule
    ? Object.keys({ ...importState.schedule.shifts, ...importState.schedule.extras }).length
    : 0

  /** What the file holds, for the import dialog */
  const found: string[] = []
  if (importState.status === 'confirm') {
    const s = importState.schedule
    found.push(`${importState.cases.length} เคส`)
    if (fileShiftDays > 0) found.push(`ตารางเวร ${fileShiftDays} วัน`)
    if (s?.surgeons?.length) found.push(`โน้ตหมอ ${s.surgeons.length} คน`)
    if (s?.instruments?.length) found.push(`เซ็ตเครื่องมือ ${s.instruments.length} เซ็ต`)
    if (s?.license) found.push(`ใบประกอบ / CNEU ${s.license.entries.length} รายการ`)
    if (s?.workouts) found.push(`บันทึกวิ่งลู่ ${s.workouts.log.length} ครั้ง`)
    found.push(...docLabels(importState.docs))
  }

  /** Everything from the file. A file without cases never wipes the cases here. */
  const importing = useRef(false)
  const applyImport = async (merge: boolean) => {
    if (importState.status !== 'confirm' || importing.current) return
    importing.current = true
    const unread = await fetchMissingDocs(docNames(importState.docs)).finally(() => { importing.current = false })
    const docs = { ...importState.docs }
    for (const name of unread) delete docs[name]
    if (importState.cases.length > 0) onImport(importState.cases, merge)
    if (importState.schedule) onImportSchedule(importState.schedule, merge)
    const applied = applyDocs(docs, merge)
    setImportState({
      status: 'success',
      count: importState.cases.length,
      shiftDays: importState.schedule ? Object.keys({ ...importState.schedule.shifts, ...importState.schedule.extras }).length : 0,
      docs: docLabels(applied),
      left: docLabels(docs).filter((label) => !docLabels(applied).includes(label)),
      unread: docTitles(unread),
    })
    // Navigate to lobby after 1.5s
    setTimeout(() => {
      onNavigate?.('lobby')
      // A warning about something left out stays until it is closed
      setImportState((s) => (s.status === 'success' && s.left.length + s.unread.length > 0 ? s : { status: 'idle' }))
    }, 1500)
  }

  const handleConfirmReplace = () => void applyImport(false)
  const handleConfirmMerge = () => void applyImport(true)

  const handleDismiss = () => setImportState({ status: 'idle' })

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={handleFileChange}
      />

      {shown && (
        <div className={`sheet-overlay${closing ? ' is-closing' : ''}`} onClick={onClose}>
          <div
            ref={sheetRef}
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="app-menu-title"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="sheet__header">
              <h2 id="app-menu-title">ข้อมูลของฉัน</h2>
              <button type="button" className="icon-btn" onClick={onClose} aria-label="ปิดเมนู"><Icon name="x" size={20} /></button>
            </header>

            <div className="sheet__stats">
              <div><strong>{cases.length}</strong><span>เคส</span></div>
              <div><strong>{imageCount}</strong><span>รูปภาพ</span></div>
              <div><strong><Icon name={cloudEnabled ? 'cloudCheck' : 'device'} size={22} /></strong><span>{cloudEnabled ? 'ซิงก์ cloud' : 'เก็บในเครื่อง'}</span></div>
            </div>

            <h3 className="sheet__section">สำรองข้อมูล</h3>
            <div className="sheet__list">
              <button type="button" className="sheet__item" onClick={() => { void handleExport(); onClose() }}>
                <span className="sheet__item-icon" aria-hidden="true"><Icon name="download" /></span>
                <span><strong>สำรองแบบเต็ม</strong><small>เคสพร้อมรูป ห้อง ตารางเวร โน้ต และการเงิน ใช้กู้คืนได้ · มีข้อมูลส่วนตัว ไม่ควรส่งต่อ</small></span>
              </button>
              <button type="button" className="sheet__item" onClick={() => { handleExportReadable(); onClose() }}>
                <span className="sheet__item-icon" aria-hidden="true"><Icon name="fileText" /></span>
                <span><strong>Export แบบอ่านง่าย</strong><small>ไฟล์ JSON ไม่มีรูป ขนาดเล็ก</small></span>
              </button>
              <button type="button" className="sheet__item" onClick={() => { fileInputRef.current?.click(); onClose() }}>
                <span className="sheet__item-icon" aria-hidden="true"><Icon name="upload" /></span>
                <span><strong>นำเข้าข้อมูล</strong><small>เลือกไฟล์ backup (.json) เพื่อผสมหรือแทนที่</small></span>
              </button>
            </div>

            {localBackup && (
              <>
                <h3 className="sheet__section">ข้อมูลเดิมในเครื่องนี้</h3>
                <div className="sheet__list">
                  <button type="button" className="sheet__item" onClick={() => { handleExportLocalBackup(); onClose() }}>
                    <span className="sheet__item-icon" aria-hidden="true"><Icon name="lifebuoy" /></span>
                    <span>
                      <strong>ดาวน์โหลดข้อมูลก่อนซิงก์</strong>
                      <small>
                        {localBackup.cases.length} เคส · เก็บไว้เมื่อ {new Date(localBackup.savedAt).toLocaleString('th-TH')}
                        {' '}— นำเข้าแบบ "ผสม" เพื่อกู้งานที่หายได้
                      </small>
                    </span>
                  </button>
                  <button type="button" className="sheet__item" onClick={handleDiscardLocalBackup}>
                    <span className="sheet__item-icon" aria-hidden="true"><Icon name="trash" /></span>
                    <span><strong>ลบสำเนานี้</strong><small>เมื่อกู้ข้อมูลเสร็จแล้ว</small></span>
                  </button>
                </div>
              </>
            )}

            <h3 className="sheet__section">ส่วนตัว</h3>
            <div className="sheet__list">
              <button
                type="button"
                className="sheet__item"
                onClick={() => {
                  onClose()
                  window.dispatchEvent(new Event(SWEET_SETTINGS_EVENT))
                }}
              >
                <span className="sheet__item-icon" aria-hidden="true"><Icon name="heart" /></span>
                <span>
                  <strong>ข้อความจากแฟน 💌</strong>
                  <small>คำทักทายและกำลังใจจากคนที่เป็นห่วง · เห็นเฉพาะบัญชีนี้</small>
                </span>
              </button>
              <button
                type="button"
                className="sheet__item"
                onClick={() => {
                  onClose()
                  window.dispatchEvent(new Event(OUR_DAYS_EVENT))
                }}
              >
                <span className="sheet__item-icon" aria-hidden="true"><Icon name="gift" /></span>
                <span>
                  <strong>วันพิเศษของเรา</strong>
                  <small>วันเกิด วันครบรอบ กับจดหมายที่เปิดได้เมื่อถึงวัน</small>
                </span>
              </button>
              <button
                type="button"
                className="sheet__item"
                onClick={() => {
                  onClose()
                  window.dispatchEvent(new Event(SEASON_SETTINGS_EVENT))
                }}
              >
                <span className="sheet__item-icon" aria-hidden="true"><Icon name="flower" /></span>
                <span>
                  <strong>รูปลักษณ์ตามฤดูกาล</strong>
                  <small>สีและภาพหน้าหลักเปลี่ยนตามฤดูและเทศกาลจริง หรือเลือกเอง</small>
                </span>
              </button>
            </div>

            <h3 className="sheet__section">ความปลอดภัย</h3>
            <div className="sheet__list">
              <button
                type="button"
                className="sheet__item"
                onClick={() => {
                  onClose()
                  window.dispatchEvent(new Event(PIN_SETTINGS_EVENT))
                }}
              >
                <span className="sheet__item-icon" aria-hidden="true"><Icon name="lock" /></span>
                <span>
                  <strong>ล็อกด้วยรหัส 6 หลัก</strong>
                  <small>{hasPin() ? 'เปิดใช้อยู่ · เปลี่ยนรหัส ตั้งเวลาล็อก หรือปิด' : 'ต้องใส่รหัสก่อนเปิดแอป เหมือนล็อกหน้าจอโทรศัพท์'}</small>
                </span>
              </button>
              {getCurrentUserId() && (
                <button
                  type="button"
                  className="sheet__item"
                  onClick={() => {
                    onClose()
                    window.dispatchEvent(new Event(ACCOUNT_SETTINGS_EVENT))
                  }}
                >
                  <span className="sheet__item-icon" aria-hidden="true"><Icon name="user" /></span>
                  <span>
                    <strong>บัญชีผู้ใช้</strong>
                    <small>เปลี่ยนรหัสผ่าน · ออกจากระบบและลบข้อมูลในเครื่อง</small>
                  </span>
                </button>
              )}
            </div>

            <h3 className="sheet__section">ขั้นสูง</h3>
            <div className="sheet__list">
              {cloudEnabled && (
                <button
                  type="button"
                  className="sheet__item"
                  onClick={handleClearLocalStorage}
                  disabled={!canClearCache}
                >
                  <span className="sheet__item-icon" aria-hidden="true"><Icon name="broom" /></span>
                  <span>
                    <strong>ล้างแคชในเครื่อง</strong>
                    <small>{canClearCache ? 'โหลดข้อมูลใหม่จาก cloud' : 'รอให้ซิงก์เสร็จก่อน เพื่อไม่ให้ข้อมูลหาย'}</small>
                  </span>
                </button>
              )}
              <button type="button" className="sheet__item sheet__item--danger" onClick={onResetSample}>
                <span className="sheet__item-icon" aria-hidden="true"><Icon name="rotate" /></span>
                <span><strong>รีเซ็ตเป็นเคสตัวอย่าง</strong><small>แทนที่เคสทั้งหมด — ควรสำรองก่อน</small></span>
              </button>
            </div>

            <p className="sheet__hint">
              ทางลัด: <kbd>/</kbd> ค้นหา · <kbd>D</kbd> โหมดมืด · <kbd>←</kbd><kbd>→</kbd> เปลี่ยนหัวข้อขณะอ่าน
            </p>
          </div>
        </div>
      )}

      {/* Export success toast */}
      {exportState.status === 'done' && (
        <div className="backup-toast backup-toast--export" role="status">
          <div className="backup-toast__body">
            <span className="backup-toast__title">
              {exportState.fileName === 'copied-to-clipboard' ? '📋 คัดลอกแล้ว' : '💾 บันทึกไฟล์แล้ว'}
            </span>
            {exportState.fileName !== 'copied-to-clipboard' && (
              <>
                <span className="backup-toast__filename">{exportState.fileName}</span>
                <span className="backup-toast__hint">
                  ดูได้ที่โฟลเดอร์ Downloads ในเครื่องของคุณ
                </span>
              </>
            )}
            {exportState.unread && exportState.unread.length > 0 && (
              <span className="backup-toast__hint">
                ⚠️ โหลดจาก cloud ไม่ได้ ไฟล์นี้จึงไม่มี {exportState.unread.join(' · ')} ต่อเน็ตแล้วสำรองอีกครั้ง
              </span>
            )}
            {exportState.fileName === 'copied-to-clipboard' && (
              <span className="backup-toast__hint">
                JSON อยู่ในคลิปบอร์ด — paste ได้ที่ editor หรือบันทึกเป็นไฟล์
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setExportState({ status: 'idle' })}
            aria-label="ปิด"
          >
            ✕
          </button>
        </div>
      )}

      {/* Import confirm dialog */}
      {importState.status === 'confirm' && (
        <div className="backup-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="backup-confirm-title">
          <div className="backup-modal">
            <h3 id="backup-confirm-title">นำเข้าข้อมูล</h3>
            <p className="backup-modal__file">📄 {importState.fileName}</p>
            <p>
              ในไฟล์มี {found.map((label, i) => <Fragment key={label}>{i > 0 && ' · '}<strong>{label}</strong></Fragment>)}
              {importState.skipped > 0 && (
                <span className="backup-modal__skipped"> (ข้ามไป {importState.skipped} รายการที่ไม่ถูกต้อง)</span>
              )}
            </p>
            <p className="backup-modal__warning">เลือกวิธีนำเข้า:</p>
            <div className="backup-modal__options">
              <button type="button" className="btn-import-merge" onClick={handleConfirmMerge}>
                ผสมกับข้อมูลเดิม
                <small>
                  เคสที่ ID ซ้ำจะถูกอัปเดต เคสใหม่จะถูกเพิ่ม
                  {fileShiftDays > 0 && ' · วันที่มีเวรในไฟล์จะใช้เวรจากไฟล์'}
                </small>
              </button>
              <button type="button" className="btn-import-replace" onClick={handleConfirmReplace}>
                แทนที่ข้อมูลทั้งหมด
                <small>
                  {importState.cases.length > 0
                    ? 'ลบข้อมูลเดิมทั้งหมดและใช้ข้อมูลจากไฟล์นี้'
                    : 'ไฟล์นี้ไม่มีเคส — เคสเดิมยังอยู่ครบ'}
                  {fileShiftDays > 0 ? ' · ตารางเวรเดิมจะถูกแทนที่ด้วยของในไฟล์' : ' · ตารางเวรเดิมยังอยู่ครบ'}
                </small>
              </button>
            </div>
            <button type="button" className="btn-import-cancel" onClick={handleDismiss}>
              ยกเลิก
            </button>
          </div>
        </div>
      )}

      {/* Import error */}
      {importState.status === 'error' && (
        <div className="backup-toast backup-toast--error" role="alert">
          <span>❌ {importState.message}</span>
          <button type="button" onClick={handleDismiss} aria-label="ปิด">✕</button>
        </div>
      )}

      {/* Import success */}
      {importState.status === 'success' && (
        <div className="backup-toast backup-toast--success" role="status">
          <span>
            ✅ นำเข้า {[
              importState.count > 0 ? `${importState.count} เคส` : '',
              importState.shiftDays > 0 ? `ตารางเวร ${importState.shiftDays} วัน` : '',
              ...importState.docs,
            ].filter(Boolean).join(' · ')} เรียบร้อยแล้ว
            {importState.left.length > 0 && <> · ⚠️ พื้นที่ในเครื่องเต็ม ไม่ได้นำเข้า {importState.left.join(' · ')}</>}
            {importState.unread.length > 0 && <> · ⚠️ ยังโหลดข้อมูลเดิมจาก cloud ไม่ได้ จึงไม่ได้นำเข้า {importState.unread.join(' · ')} ต่อเน็ตแล้วนำเข้าอีกครั้ง</>}
          </span>
          <button type="button" onClick={handleDismiss} aria-label="ปิด">✕</button>
        </div>
      )}
    </>
  )
}
