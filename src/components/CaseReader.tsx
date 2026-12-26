import { useCallback, useEffect, useRef, useState } from 'react'
import { isHtmlContent, sanitizeForDisplay } from '../utils/sanitizer'
import { HighlightScope } from './HighlightScope'
import { Icon } from './Icon'
import { loadReadProgress, saveReadProgress } from '../utils/readProgress'
import { sectionLines } from '../utils/caseText'
import { recordStudyDay } from '../utils/studyStreak'
import { useReadAloud } from '../hooks/useReadAloud'
import { useWakeLock } from '../hooks/useWakeLock'
import { AnatomyGallery } from './AnatomyGallery'
import { PositionLinks } from './PositionLinks'
import type { PositionId } from '../data/positionNames'
import { SECTIONS, type SectionKey, type SectionNote, type SurgicalCase } from '../types/case'

const READING_SETTINGS_KEY = 'nurse-bookshelf-reading-settings'
const DEFAULT_READING_SETTINGS = { fontSize: 18, lineHeight: 1.8 }
const READING_FONT_SIZES = [16, 18, 20, 22, 24, 26, 28]

type ReadingSettings = typeof DEFAULT_READING_SETTINGS

const EQUIPMENT_CHECK_KEY = 'nurse-bookshelf-equipment-check'

interface CaseReaderProps {
  surgicalCase: SurgicalCase
  onUpdate: (surgicalCase: SurgicalCase) => void
  onClose: () => void
  onToggleFavorite?: () => void
  onEdit?: () => void
  onPrint?: () => void
  /** Open flashcard review for this case */
  onStudy?: () => void
  /** Open the count sheet for this case */
  onCount?: () => void
  /** Days this case was noted on the shift schedule (past days only), newest first */
  scrubDays?: string[]
  /** Instrument sets linked to this case */
  instrumentSets?: { id: string; name: string; items: number }[]
  onOpenSet?: (id: string) => void
  /** See one of the positions this case speaks of on the 3D patient */
  onOpenPosition?: (id: PositionId) => void
  /** Start at this section (from a search result) */
  initialSection?: string
}

/** What read-aloud says for a section: its title, then its text (equipment: each list) */
function speechLinesFor(c: SurgicalCase, key: SectionKey): string[] {
  const title = SECTIONS.find((s) => s.key === key)?.label.replace(' — ', ' ') ?? ''
  if (key === 'equipment') {
    const groups: [string, string[]][] = [
      ['ของใน Store', c.equipment.store],
      ['ของในห้องเวช', c.equipment.room],
      ['ของในรถ', c.equipment.basket],
    ]
    return [
      title,
      ...groups.flatMap(([name, items]) => {
        const real = items.map((i) => i.trim()).filter(Boolean)
        return real.length ? [name, ...real] : []
      }),
    ]
  }
  return [title, ...sectionLines(c[key])]
}

const isTypingTarget = (el: Element | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))

function getInitialReadingSettings(): ReadingSettings {
  try {
    const stored = localStorage.getItem(READING_SETTINGS_KEY)
    if (stored) {
      const parsed: unknown = JSON.parse(stored)
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        'fontSize' in parsed &&
        typeof parsed.fontSize === 'number' &&
        READING_FONT_SIZES.includes(parsed.fontSize) &&
        'lineHeight' in parsed &&
        typeof parsed.lineHeight === 'number' &&
        [1.8, 2].includes(parsed.lineHeight)
      ) {
        return { fontSize: parsed.fontSize, lineHeight: parsed.lineHeight }
      }
    }
  } catch (error) {
    console.warn('[CaseReader] Could not load reading preferences:', error)
  }
  return DEFAULT_READING_SETTINGS
}

function formatUpdatedAt(iso: string): string {
  try {
    return new Date(iso).toLocaleString('th-TH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

type TextSectionKey = 'dx' | 'operation' | 'anatomy' | 'roomSetup' | 'positioning' | 'draping' | 'steps'

function SectionContent({
  sectionKey,
  surgicalCase,
  onUpdateCase,
  equipmentExtra,
  positioningExtra,
}: {
  sectionKey: SectionKey
  surgicalCase: SurgicalCase
  onUpdateCase: (surgicalCase: SurgicalCase) => void
  /** Shown under the equipment checklist (the case's instrument sets) */
  equipmentExtra?: React.ReactNode
  /** Shown under the positioning text (ways into the 3D positions) */
  positioningExtra?: React.ReactNode
}) {
  // Highlights made while reading are saved straight back into the section text
  const text = (field: TextSectionKey) => (
    <TextBlock
      key={surgicalCase[field]}
      content={surgicalCase[field]}
      onChange={(html) => onUpdateCase({ ...surgicalCase, [field]: html })}
    />
  )
  const imgs = surgicalCase.images[sectionKey] ?? []
  // Map section key → gallery title
  const galleryTitle: Record<SectionKey, string> = {
    dx:          'รูปประกอบ — Dx',
    operation:   'รูปประกอบ — Operation',
    anatomy:     'รูประบบ Anatomy',
    roomSetup:   'รูปประกอบ — การจัดห้อง',
    equipment:   'รูปประกอบ — อุปกรณ์',
    positioning: 'รูปประกอบ — การจัดท่า',
    draping:     'รูปประกอบ — การปูผ้า',
    steps:       'รูปประกอบ — Step',
  }
  const title = galleryTitle[sectionKey]
  const gallery = (
    <AnatomyGallery
      images={imgs}
      title={title}
    />
  )

  switch (sectionKey) {
    case 'dx':
      return <>{text('dx')}{gallery}</>
    case 'operation':
      return <>{text('operation')}{gallery}</>
    case 'anatomy':
      return <>{text('anatomy')}{gallery}</>
    case 'roomSetup':
      return <>{text('roomSetup')}{gallery}</>
    case 'equipment':
      return (
        <>
          <EquipmentChecklist surgicalCase={surgicalCase} />
          {equipmentExtra}
          {gallery}
        </>
      )
    case 'positioning':
      return <>{text('positioning')}{positioningExtra}{gallery}</>
    case 'draping':
      return <>{text('draping')}{gallery}</>
    case 'steps':
      return (
        <>
          {text('steps')}
          {gallery}
        </>
      )
  }
}

function TextBlock({ content, onChange }: { content: string; onChange: (html: string) => void }) {
  if (!content.trim()) return <TextBlockView content={content} />
  return (
    <HighlightScope onSave={onChange}>
      <TextBlockView content={content} />
    </HighlightScope>
  )
}

function TextBlockView({ content }: { content: string }) {
  // Content may be plain text (legacy) or HTML (rich text)
  if (isHtmlContent(content)) {
    // Sanitize HTML before rendering
    const sanitized = sanitizeForDisplay(content)
    return (
      <div
        className="text-block text-block--rich"
        dangerouslySetInnerHTML={{ __html: sanitized }}
      />
    )
  }
  if (!content.trim()) {
    return <p className="text-block__empty">ยังไม่มีข้อมูลในหัวข้อนี้ — กดปุ่มแก้ไขด้านบนเพื่อเพิ่ม</p>
  }
  const bulletMarkers = content.match(/\*\s+/g)?.length ?? 0
  const bulletItems = content.split(/\*\s+/).map((item) => item.trim()).filter(Boolean)
  if (bulletMarkers >= 2 && bulletItems.length > 1) {
    return (
      <ul className="text-block__list">
        {bulletItems.map((item, i) => {
          const separatorIndex = item.indexOf('=')
          return (
            <li key={i}>
              {separatorIndex > 0 ? (
                <>
                  <strong>{item.slice(0, separatorIndex).trim()}</strong>
                  {' = '}
                  {item.slice(separatorIndex + 1).trim()}
                </>
              ) : item}
            </li>
          )
        })}
      </ul>
    )
  }
  // Group consecutive "- item" / "\u2022 item" lines into real bullet lists and
  // "1. item" lines into numbered lists so plain-text cases read like the rich ones.
  type Block =
    | { kind: 'p'; text: string }
    | { kind: 'h'; text: string }
    | { kind: 'ul' | 'ol'; items: string[]; start: number }
  const blocks: Block[] = []
  for (const line of content.split('\n')) {
    const heading = line.match(/^\s*#{1,3}\s+(.*)$/)
    if (heading) {
      blocks.push({ kind: 'h', text: heading[1] })
      continue
    }
    const bullet = line.match(/^\s*[-\u2022\u00B7]\s+(.*)$/)
    const numbered = line.match(/^\s*(\d+)[.)]\s+(.*)$/)
    const last = blocks[blocks.length - 1]
    if (bullet) {
      if (last?.kind === 'ul') last.items.push(bullet[1])
      else blocks.push({ kind: 'ul', items: [bullet[1]], start: 1 })
    } else if (numbered) {
      if (last?.kind === 'ol') last.items.push(numbered[2])
      else blocks.push({ kind: 'ol', items: [numbered[2]], start: Number(numbered[1]) })
    } else if (line.trim()) {
      blocks.push({ kind: 'p', text: line })
    }
  }
  return (
    <div className="text-block">
      {blocks.map((b, i) =>
        b.kind === 'p' ? (
          <p key={i}>{b.text}</p>
        ) : b.kind === 'h' ? (
          <h4 key={i}>{b.text}</h4>
        ) : b.kind === 'ul' ? (
          <ul key={i} className="text-block__bullets">{b.items.map((t, j) => <li key={j}>{t}</li>)}</ul>
        ) : (
          <ol key={i} className="text-block__steps" start={b.start}>{b.items.map((t, j) => <li key={j}>{t}</li>)}</ol>
        ),
      )}
    </div>
  )
}

function loadEquipmentChecks(caseId: string): Set<string> {
  try {
    const all = JSON.parse(localStorage.getItem(EQUIPMENT_CHECK_KEY) ?? '{}') as Record<string, unknown>
    const keys = all[caseId]
    return new Set(Array.isArray(keys) ? keys.filter((k): k is string => typeof k === 'string') : [])
  } catch {
    return new Set()
  }
}

function saveEquipmentChecks(caseId: string, keys: Set<string>) {
  try {
    const all = JSON.parse(localStorage.getItem(EQUIPMENT_CHECK_KEY) ?? '{}') as Record<string, string[]>
    if (keys.size > 0) all[caseId] = [...keys]
    else delete all[caseId]
    localStorage.setItem(EQUIPMENT_CHECK_KEY, JSON.stringify(all))
  } catch { /* ignore */ }
}

type EquipmentGroup = 'store' | 'room' | 'basket'

const EQUIPMENT_GROUPS: { key: EquipmentGroup; title: string; icon: string }[] = [
  { key: 'store', title: 'ของใน Store', icon: '📦' },
  { key: 'room', title: 'ของในห้องเวช', icon: '🏥' },
  { key: 'basket', title: 'ของในรถ', icon: '🛒' },
]

/** Equipment as a pre-op checklist: tap an item when it's ready. Saved on this device. */
function EquipmentChecklist({ surgicalCase }: { surgicalCase: SurgicalCase }) {
  const [checked, setChecked] = useState<Set<string>>(() => loadEquipmentChecks(surgicalCase.id))
  // Key by group + position + text, so editing the list never ticks the wrong item
  const keyOf = (group: EquipmentGroup, index: number, item: string) => `${group}:${index}:${item.trim()}`
  const allKeys = EQUIPMENT_GROUPS.flatMap(({ key }) =>
    surgicalCase.equipment[key].flatMap((item, i) => (item.trim() ? [keyOf(key, i, item)] : [])),
  )
  const doneCount = allKeys.filter((k) => checked.has(k)).length

  const update = (next: Set<string>) => {
    setChecked(next)
    saveEquipmentChecks(surgicalCase.id, next)
  }
  const toggle = (key: string) => {
    const next = new Set(checked)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    update(next)
  }

  if (allKeys.length === 0) {
    return <p className="text-block__empty">ยังไม่มีรายการอุปกรณ์ — กดปุ่มแก้ไขด้านบนเพื่อเพิ่ม</p>
  }

  const allDone = doneCount === allKeys.length

  return (
    <div className="equipment-check">
      <div className={`equipment-check__bar${allDone ? ' is-done' : ''}`}>
        <span className="equipment-check__icon" aria-hidden="true">
          <Icon name={allDone ? 'check' : 'listCheck'} size={20} />
        </span>
        <div className="equipment-check__text">
          <strong>{allDone ? 'เตรียมของครบแล้ว' : 'เช็กของก่อนเข้าเคส'}</strong>
          <span>แตะรายการที่เตรียมแล้ว · {doneCount}/{allKeys.length}</span>
        </div>
        {doneCount > 0 && (
          <button type="button" className="equipment-check__reset" onClick={() => update(new Set())}>
            เริ่มใหม่
          </button>
        )}
        <div
          className="equipment-check__meter"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={allKeys.length}
          aria-valuenow={doneCount}
          aria-label={`เตรียมแล้ว ${doneCount} จาก ${allKeys.length}`}
        >
          <span style={{ width: `${(doneCount / allKeys.length) * 100}%` }} />
        </div>
      </div>
      <div className="equipment-grid">
        {EQUIPMENT_GROUPS.map(({ key, title, icon }) => (
          <EquipmentList
            key={key}
            title={title}
            icon={icon}
            items={surgicalCase.equipment[key]}
            isChecked={(i, item) => checked.has(keyOf(key, i, item))}
            onToggle={(i, item) => toggle(keyOf(key, i, item))}
          />
        ))}
      </div>
    </div>
  )
}

function EquipmentList({
  title,
  items,
  icon,
  isChecked,
  onToggle,
}: {
  title: string
  items: string[]
  icon: string
  isChecked: (index: number, item: string) => boolean
  onToggle: (index: number, item: string) => void
}) {
  const realCount = items.filter((item) => item.trim()).length
  const done = items.filter((item, i) => item.trim() && isChecked(i, item)).length
  return (
    <div className="equipment-list">
      <h3>
        <span aria-hidden="true">{icon}</span> {title}
        {realCount > 0 && <span className="equipment-list__count">{done}/{realCount}</span>}
      </h3>
      <ul>
        {items.map((item, i) =>
          item.trim() ? (
            <li key={i}>
              <button
                type="button"
                role="checkbox"
                aria-checked={isChecked(i, item)}
                className={`equipment-item${isChecked(i, item) ? ' is-checked' : ''}`}
                onClick={() => onToggle(i, item)}
              >
                <span className="equipment-item__box" aria-hidden="true">
                  <Icon name="check" size={14} />
                </span>
                <span className="equipment-item__text">{item}</span>
              </button>
            </li>
          ) : (
            <li key={i} className="equipment-list__blank">{'\u00a0'}</li>
          ),
        )}
      </ul>
    </div>
  )
}

export function CaseReader({ surgicalCase, onUpdate, onClose, onToggleFavorite, onEdit, onPrint, onStudy, onCount, scrubDays, instrumentSets, onOpenSet, onOpenPosition, initialSection }: CaseReaderProps) {
  const readAloud = useReadAloud()
  const wakeLock = useWakeLock()
  const [activeSection, setActiveSection] = useState<SectionKey>(
    () => SECTIONS.find((s) => s.key === initialSection)?.key ?? 'dx',
  )
  const [readSections, setReadSections] = useState<Set<SectionKey>>(() => loadReadProgress(surgicalCase.id))
  const [readingSettings, setReadingSettings] = useState<ReadingSettings>(getInitialReadingSettings)
  const [isNotesOpen, setIsNotesOpen] = useState(false)
  const [isDisplayOpen, setIsDisplayOpen] = useState(false)
  const [noteScope, setNoteScope] = useState<'section' | 'general'>('section')
  /** Direction of the last section change, so the new section slides in from that side */
  const [sectionDir, setSectionDir] = useState<'next' | 'prev' | null>(null)
  const contentRef = useRef<HTMLElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem(READING_SETTINGS_KEY, JSON.stringify(readingSettings))
    } catch (error) {
      console.warn('[CaseReader] Could not save reading preferences:', error)
    }
  }, [readingSettings])

  useEffect(() => {
    saveReadProgress(surgicalCase.id, readSections)
    recordStudyDay()
  }, [surgicalCase.id, readSections])

  const markRead = useCallback((key: SectionKey) => {
    setReadSections((prev) => (prev.has(key) ? prev : new Set(prev).add(key)))
  }, [])

  const goToSection = useCallback(
    (key: SectionKey) => {
      if (key === activeSection) return
      markRead(activeSection)
      const from = SECTIONS.findIndex((s) => s.key === activeSection)
      const to = SECTIONS.findIndex((s) => s.key === key)
      setSectionDir(to > from ? 'next' : 'prev')
      setActiveSection(key)
      setNoteScope('section')
    },
    [activeSection, markRead],
  )

  const sectionIndex = SECTIONS.findIndex((s) => s.key === activeSection)
  const prevSection = SECTIONS[sectionIndex - 1]
  const nextSection = SECTIONS[sectionIndex + 1]

  const stopReading = readAloud.stop
  useEffect(() => {
    stopReading()
  }, [activeSection, stopReading])

  // New section → start at the top and keep its tab visible in the nav strip
  useEffect(() => {
    contentRef.current?.closest('.case-reader-overlay')?.scrollTo({ top: 0 })
    contentRef.current?.scrollTo?.({ top: 0 })
    navRef.current
      ?.querySelector<HTMLElement>('.section-nav__btn.active')
      ?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
  }, [activeSection])

  // ← / → switch sections (desktop & iPad keyboards)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(document.activeElement)) return
      if (document.querySelector('.anatomy-lightbox, .flashcards')) return // open overlays use ← / →
      if (e.key === 'ArrowRight' && nextSection) goToSection(nextSection.key)
      if (e.key === 'ArrowLeft' && prevSection) goToSection(prevSection.key)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goToSection, nextSection, prevSection])

  // Horizontal swipe switches sections on phones
  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1 || !(window.getSelection()?.isCollapsed ?? true)) return
    // Ignore gestures inside the image viewer, notebooks and horizontally scrolling areas
    if ((e.target as Element).closest('.anatomy-lightbox, .case-personal-notes, .anatomy-gallery__grid, table')) return
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current
    touchStart.current = null
    if (!start || !(window.getSelection()?.isCollapsed ?? true)) return
    const dx = e.changedTouches[0].clientX - start.x
    const dy = e.changedTouches[0].clientY - start.y
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8) return
    if (dx < 0 && nextSection) goToSection(nextSection.key)
    if (dx > 0 && prevSection) goToSection(prevSection.key)
  }

  const handleClose = useCallback(() => {
    markRead(activeSection)
    onClose()
  }, [activeSection, markRead, onClose])

  const activeSectionNote = surgicalCase.sectionNotes?.[activeSection]
  const updateSectionNote = (changes: Partial<SectionNote>) => {
    const sectionNotes = { ...surgicalCase.sectionNotes }
    const currentNote = sectionNotes[activeSection] ?? { text: '' }
    const nextNote = { ...currentNote, ...changes }
    if (nextNote.text || nextNote.strokes?.length) sectionNotes[activeSection] = nextNote
    else delete sectionNotes[activeSection]
    onUpdate({ ...surgicalCase, sectionNotes })
  }
  const noteText = noteScope === 'general'
    ? surgicalCase.personaNotes ?? ''
    : activeSectionNote?.text ?? ''
  const hasGeneralNotes = Boolean(surgicalCase.personaNotes)
  const updateNoteText = (text: string) => {
    if (noteScope === 'general') onUpdate({ ...surgicalCase, personaNotes: text })
    else updateSectionNote({ text })
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Escape closes the image viewer first (it handles its own key), not the whole case
      if (e.key === 'Escape' && !document.querySelector('.anatomy-lightbox, .flashcards')) handleClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [handleClose])

  const readCount = readSections.size
  const totalSections = SECTIONS.length
  const allRead = readCount >= totalSections

  // Count total images across all sections
  const totalImages = Object.values(surgicalCase.images).reduce(
    (sum, arr) => sum + (arr?.length ?? 0), 0
  )

  return (
    <div className="case-reader-overlay" role="dialog" aria-modal="true" aria-labelledby="reader-title">
      <div className="case-reader">
        <header className="case-reader__header">
          <button type="button" className="btn-back" onClick={handleClose} aria-label="กลับชั้นวาง">
            <Icon name="arrowLeft" size={20} /> <span className="btn-back__label">กลับ</span>
          </button>
          <div className="case-reader__title-block">
            <h1 id="reader-title">{surgicalCase.title}</h1>
            {surgicalCase.subtitle && <p>{surgicalCase.subtitle}</p>}
            <span className="case-reader__meta">
              อัปเดตล่าสุด: {formatUpdatedAt(surgicalCase.updatedAt)}
              {totalImages > 0 && ` · ${totalImages} รูป`}
            </span>
            {scrubDays && scrubDays.length > 0 && (
              <span className="case-reader__scrubs">
                เข้าเคสนี้มาแล้ว {scrubDays.length} ครั้ง · ล่าสุด{' '}
                {new Date(`${scrubDays[0]}T00:00:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })}
              </span>
            )}
          </div>
          <div className="case-reader__header-end">
            <div className="case-reader__tools">
              {onStudy && (
                <button
                  type="button"
                  className="reader-tool reader-tool--study"
                  onClick={onStudy}
                  aria-label="ทบทวนเคสนี้ด้วยแฟลชการ์ด"
                  title="ทบทวนด้วยแฟลชการ์ด"
                >
                  <Icon name="cards" size={20} />
                  <span className="reader-tool__label">ทบทวน</span>
                </button>
              )}
              {onCount && (
                <button type="button" className="reader-tool reader-tool--labeled" onClick={onCount} aria-label="นับเครื่องมือและผ้าซับของเคสนี้" title="นับของ">
                  <Icon name="clipboard" size={20} />
                  <span className="reader-tool__label">นับของ</span>
                </button>
              )}
              {wakeLock.supported && (
                <button
                  type="button"
                  className={`reader-tool${wakeLock.on ? ' is-on' : ''}`}
                  onClick={() => void wakeLock.toggle()}
                  aria-pressed={wakeLock.on}
                  aria-label={wakeLock.on ? 'ปิดโหมดหน้าจอไม่ดับ' : 'เปิดโหมดหน้าจอไม่ดับ'}
                  title={wakeLock.on ? 'หน้าจอไม่ดับ: เปิดอยู่' : 'หน้าจอไม่ดับ'}
                >
                  <Icon name="screenOn" size={20} />
                </button>
              )}
              {onToggleFavorite && (
                <button
                  type="button"
                  className={`reader-tool ${surgicalCase.isFavorite ? 'is-favorite' : ''}`}
                  onClick={onToggleFavorite}
                  aria-pressed={Boolean(surgicalCase.isFavorite)}
                  aria-label={surgicalCase.isFavorite ? 'เอาออกจากเคสโปรด' : 'เพิ่มเป็นเคสโปรด'}
                  title={surgicalCase.isFavorite ? 'เอาออกจากเคสโปรด' : 'เพิ่มเป็นเคสโปรด'}
                >
                  <Icon name="star" size={20} filled={Boolean(surgicalCase.isFavorite)} />
                </button>
              )}
              {onEdit && (
                <button type="button" className="reader-tool" onClick={onEdit} aria-label="แก้ไขเคสนี้" title="แก้ไข">
                  <Icon name="pencil" size={20} />
                </button>
              )}
              <button
                type="button"
                className="reader-tool"
                onClick={onPrint ?? (() => window.print())}
                aria-label="บันทึก PDF หรือพิมพ์เคสนี้"
                title="บันทึก PDF / พิมพ์"
              >
                <Icon name="printer" size={20} />
              </button>
            </div>
            <div
              className="read-progress"
              role="progressbar"
              aria-valuenow={readCount}
              aria-valuemin={0}
              aria-valuemax={totalSections}
              aria-label={`อ่านแล้ว ${readCount} จาก ${totalSections} หัวข้อ`}
            >
              <div className="read-progress__bar">
                <div className="read-progress__fill" style={{ width: `${(readCount / totalSections) * 100}%` }} />
              </div>
              <span className="read-progress__label">
                {allRead ? '✓ อ่านครบแล้ว — พร้อมเข้าเคส' : `${readCount}/${totalSections} หัวข้อ`}
              </span>
            </div>
          </div>
        </header>

        <nav className="section-nav" aria-label="หัวข้อในเคส" ref={navRef}>
          {SECTIONS.map((section, idx) => {
            const hasImages = (surgicalCase.images[section.key]?.length ?? 0) > 0
            const note = surgicalCase.sectionNotes?.[section.key]
            const hasNotes = Boolean(note?.text)
            return (
              <button
                key={section.key}
                type="button"
                className={`section-nav__btn ${activeSection === section.key ? 'active' : ''} ${readSections.has(section.key) ? 'read' : ''}`}
                onClick={() => goToSection(section.key)}
                aria-current={activeSection === section.key ? 'step' : undefined}
                title={section.label}
              >
                <span className="section-nav__num">
                  {readSections.has(section.key) ? <Icon name="check" size={13} /> : idx + 1}
                </span>
                <span className="section-nav__label">{section.shortLabel}</span>
                {(hasImages || hasNotes) && (
                  <span
                    className="section-nav__img-dot"
                    aria-label={[
                      hasImages ? 'มีรูป' : '',
                      hasNotes ? 'มีสมุดจด' : '',
                    ].filter(Boolean).join(' และ ')}
                  />
                )}
              </button>
            )
          })}
        </nav>

        <main
          className="case-reader__content"
          ref={contentRef}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          <div className="reading-controls" role="group" aria-label="ปรับแต่งการอ่าน">
            <span className="reading-controls__label">
              หัวข้อ {sectionIndex + 1}/{totalSections}
            </span>
            <button
              type="button"
              className={`reading-controls__toggle ${isDisplayOpen ? 'is-active' : ''}`}
              aria-expanded={isDisplayOpen}
              onClick={() => setIsDisplayOpen((open) => !open)}
              title="ขนาดตัวอักษรและระยะบรรทัด"
            >
              <span className="reading-controls__aa" aria-hidden="true">Aa</span> <span className="reading-controls__toggle-text">การแสดงผล</span>
            </button>
            {readAloud.supported && (
              <button
                type="button"
                className={`reading-controls__listen${readAloud.speaking ? ' is-speaking' : ''}`}
                onClick={() => readAloud.speaking
                  ? readAloud.stop()
                  : readAloud.speak(speechLinesFor(surgicalCase, activeSection))}
                aria-pressed={readAloud.speaking}
                title="ฟังเสียงอ่านหัวข้อนี้"
              >
                <Icon name={readAloud.speaking ? 'stop' : 'volume'} size={17} />
                <span className="reading-controls__toggle-text">{readAloud.speaking ? 'หยุดอ่าน' : 'ฟัง'}</span>
                {readAloud.speaking && <span className="sound-bars" aria-hidden="true"><i /><i /><i /></span>}
              </button>
            )}
            <button
              type="button"
              className="reading-controls__notes"
              aria-expanded={isNotesOpen}
              onClick={() => setIsNotesOpen((open) => !open)}
            >
              <Icon name={isNotesOpen ? 'x' : 'notebook'} size={17} /> {isNotesOpen ? 'ปิดสมุดจด' : 'สมุดจด'}
            </button>
            {isDisplayOpen && (
            <div className="reading-controls__panel">
            <div className="reading-controls__size">
              <button
                type="button"
                onClick={() => setReadingSettings((current) => ({
                  ...current,
                  fontSize: Math.max(16, current.fontSize - 2),
                }))}
                disabled={readingSettings.fontSize === 16}
                aria-label="ลดขนาดตัวอักษร"
              >
                ก−
              </button>
              <output aria-live="polite" aria-label="ขนาดตัวอักษร">
                {readingSettings.fontSize}px
              </output>
              <button
                type="button"
                onClick={() => setReadingSettings((current) => ({
                  ...current,
                  fontSize: Math.min(28, current.fontSize + 2),
                }))}
                disabled={readingSettings.fontSize === 28}
                aria-label="เพิ่มขนาดตัวอักษร"
              >
                ก+
              </button>
            </div>
            <button
              type="button"
              className="reading-controls__spacing"
              onClick={() => setReadingSettings((current) => ({
                ...current,
                lineHeight: current.lineHeight === 1.8 ? 2 : 1.8,
              }))}
              aria-pressed={readingSettings.lineHeight === 2}
              aria-label="ปรับระยะห่างบรรทัด"
            >
              ↕ <span>{readingSettings.lineHeight === 2 ? 'บรรทัดโปร่ง' : 'บรรทัดปกติ'}</span>
            </button>
            <button
              type="button"
              className="reading-controls__reset"
              onClick={() => setReadingSettings(DEFAULT_READING_SETTINGS)}
              disabled={
                readingSettings.fontSize === DEFAULT_READING_SETTINGS.fontSize &&
                readingSettings.lineHeight === DEFAULT_READING_SETTINGS.lineHeight
              }
            >
              คืนค่า
            </button>
            </div>
            )}
          </div>
          {isNotesOpen && (
            <section className="case-personal-notes" aria-labelledby="personal-notes-title">
              <header className="case-personal-notes__header">
                <div>
                <h3 id="personal-notes-title">
                  {noteScope === 'general'
                    ? 'สมุดจดทั่วไป'
                    : `สมุดจด · ${SECTIONS.find((section) => section.key === activeSection)?.label}`}
                </h3>
                  <p>บันทึกอัตโนมัติ</p>
                </div>
              </header>
              {(hasGeneralNotes || noteScope === 'general') && (
                <div className="case-personal-notes__scope" role="group" aria-label="ขอบเขตสมุดจด">
                  <button
                    type="button"
                    className={noteScope === 'section' ? 'is-active' : ''}
                    aria-pressed={noteScope === 'section'}
                    onClick={() => setNoteScope('section')}
                  >
                    ขั้นตอนนี้
                  </button>
                  <button
                    type="button"
                    className={noteScope === 'general' ? 'is-active' : ''}
                    aria-pressed={noteScope === 'general'}
                    onClick={() => setNoteScope('general')}
                  >
                    สมุดจดทั่วไป
                  </button>
                </div>
              )}
              <div className="case-personal-notes__typed">
                <textarea
                  value={noteText}
                  maxLength={5000}
                  onChange={(event) => updateNoteText(event.target.value)}
                  placeholder={noteScope === 'general'
                    ? 'พิมพ์บันทึกทั่วไปของคุณที่นี่...'
                    : 'พิมพ์บันทึกสำหรับขั้นตอนนี้...'}
                  aria-label="บันทึกแบบพิมพ์"
                />
                <span>{noteText.length}/5000</span>
              </div>
            </section>
          )}
          <h2 key={`title-${activeSection}`} className="case-reader__section-title">
            <span className="case-reader__section-num" aria-hidden="true">{sectionIndex + 1}</span>
            <span>{SECTIONS[sectionIndex]?.label}</span>
          </h2>
          <div
            key={`body-${activeSection}`}
            className={`case-reader__text section-enter${sectionDir ? ` section-enter--${sectionDir}` : ''}`}
            style={{ fontSize: `${readingSettings.fontSize}px`, lineHeight: readingSettings.lineHeight }}
          >
            <SectionContent
              sectionKey={activeSection}
              surgicalCase={surgicalCase}
              onUpdateCase={onUpdate}
              equipmentExtra={instrumentSets && instrumentSets.length > 0 && onOpenSet ? (
                <div className="case-sets">
                  <span className="case-sets__title"><Icon name="scissors" size={16} /> เซ็ตเครื่องมือของเคสนี้</span>
                  <div className="case-sets__list">
                    {instrumentSets.map((set) => (
                      <button key={set.id} type="button" onClick={() => onOpenSet(set.id)}>
                        <strong>{set.name || 'เซ็ตไม่มีชื่อ'}</strong>
                        <small>{set.items} รายการ</small>
                        <Icon name="chevronRight" size={16} />
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              positioningExtra={onOpenPosition && <PositionLinks text={surgicalCase.positioning} onOpen={onOpenPosition} />}
            />
          </div>
        </main>

        <footer className="case-reader__footer">
          <button
            type="button"
            className="btn-prev"
            onClick={() => prevSection && goToSection(prevSection.key)}
            disabled={!prevSection}
            aria-label={prevSection ? `ก่อนหน้า: ${prevSection.label}` : 'ไม่มีหัวข้อก่อนหน้า'}
          >
            <Icon name="arrowLeft" size={20} />
          </button>
          <button
            type="button"
            className="btn-mark-read"
            onClick={() => markRead(activeSection)}
            disabled={readSections.has(activeSection)}
          >
            {readSections.has(activeSection) && <Icon name="check" size={17} />} อ่านแล้ว
          </button>
          {nextSection ? (
            <button type="button" className="btn-next" onClick={() => goToSection(nextSection.key)}>
              <span className="btn-next__label">ถัดไป: {nextSection.shortLabel}</span> <Icon name="arrowRight" size={19} />
            </button>
          ) : (
            <button
              type="button"
              className="btn-next btn-next--finish"
              onClick={() => { markRead(activeSection); handleClose() }}
            >
              <Icon name="check" size={19} /> {allRead ? 'พร้อมเข้าเคส — ปิด' : 'จบแล้ว — ปิด'}
            </button>
          )}
        </footer>
      </div>
    </div>
  )
}
