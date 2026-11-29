import { useCallback, useEffect, useRef, useState } from 'react'
import { sanitizeForDisplay } from '../utils/sanitizer'
import { AnatomyGallery } from './AnatomyGallery'
import { HandwritingPad } from './HandwritingPad'
import { SECTIONS, type HandwritingStroke, type SectionKey, type SectionNote, type SurgicalCase } from '../types/case'

const READING_SETTINGS_KEY = 'nurse-bookshelf-reading-settings'
const DEFAULT_READING_SETTINGS = { fontSize: 18, lineHeight: 1.8 }
const READING_FONT_SIZES = [16, 18, 20, 22, 24, 26, 28]

type ReadingSettings = typeof DEFAULT_READING_SETTINGS

const READ_PROGRESS_KEY = 'nurse-bookshelf-read-progress'

interface CaseReaderProps {
  surgicalCase: SurgicalCase
  onUpdate: (surgicalCase: SurgicalCase) => void
  onClose: () => void
  onToggleFavorite?: () => void
  onEdit?: () => void
  onPrint?: () => void
}

function loadReadProgress(caseId: string): Set<SectionKey> {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(READ_PROGRESS_KEY) ?? '{}')
    const keys = (all as Record<string, unknown>)?.[caseId]
    if (Array.isArray(keys)) {
      const valid = new Set(SECTIONS.map((s) => s.key))
      return new Set(keys.filter((k): k is SectionKey => valid.has(k)))
    }
  } catch { /* ignore */ }
  return new Set()
}

function saveReadProgress(caseId: string, keys: Set<SectionKey>) {
  try {
    const all = JSON.parse(localStorage.getItem(READ_PROGRESS_KEY) ?? '{}') as Record<string, string[]>
    all[caseId] = [...keys]
    localStorage.setItem(READ_PROGRESS_KEY, JSON.stringify(all))
  } catch { /* ignore */ }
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

function SectionContent({
  sectionKey,
  surgicalCase,
  onUpdateCase,
}: {
  sectionKey: SectionKey
  surgicalCase: SurgicalCase
  onUpdateCase: (surgicalCase: SurgicalCase) => void
}) {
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
      onUpdateImage={(image) => {
        const sectionImages = surgicalCase.images[sectionKey] ?? []
        onUpdateCase({
          ...surgicalCase,
          images: {
            ...surgicalCase.images,
            [sectionKey]: sectionImages.map((existing) => existing.id === image.id ? image : existing),
          },
        })
      }}
    />
  )

  switch (sectionKey) {
    case 'dx':
      return <><TextBlock content={surgicalCase.dx} />{gallery}</>
    case 'operation':
      return <><TextBlock content={surgicalCase.operation} />{gallery}</>
    case 'anatomy':
      return <><TextBlock content={surgicalCase.anatomy} />{gallery}</>
    case 'roomSetup':
      return <><TextBlock content={surgicalCase.roomSetup} />{gallery}</>
    case 'equipment':
      return (
        <>
          <div className="equipment-grid">
            <EquipmentList title="ของใน Store" items={surgicalCase.equipment.store} icon="📦" />
            <EquipmentList title="ของในห้องเวช" items={surgicalCase.equipment.room} icon="🏥" />
            <EquipmentList title="ของในตะกร้า" items={surgicalCase.equipment.basket} icon="🧺" />
          </div>
          {gallery}
        </>
      )
    case 'positioning':
      return <><TextBlock content={surgicalCase.positioning} />{gallery}</>
    case 'draping':
      return <><TextBlock content={surgicalCase.draping} />{gallery}</>
    case 'steps':
      return (
        <>
          <TextBlock content={surgicalCase.steps} />
          {gallery}
        </>
      )
  }
}

function TextBlock({ content }: { content: string }) {
  // Content may be plain text (legacy) or HTML (rich text)
  const isHtml = /<[a-z][\s\S]*>/i.test(content)
  if (isHtml) {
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
    return <p className="text-block__empty">ยังไม่มีข้อมูลในหัวข้อนี้ — กด ✏️ แก้ไข เพื่อเพิ่ม</p>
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
  type Block = { kind: 'p'; text: string } | { kind: 'ul' | 'ol'; items: string[]; start: number }
  const blocks: Block[] = []
  for (const line of content.split('\n')) {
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
        ) : b.kind === 'ul' ? (
          <ul key={i} className="text-block__bullets">{b.items.map((t, j) => <li key={j}>{t}</li>)}</ul>
        ) : (
          <ol key={i} className="text-block__steps" start={b.start}>{b.items.map((t, j) => <li key={j}>{t}</li>)}</ol>
        ),
      )}
    </div>
  )
}

function EquipmentList({ title, items, icon }: { title: string; items: string[]; icon: string }) {
  return (
    <div className="equipment-list">
      <h3><span aria-hidden="true">{icon}</span> {title}</h3>
      <ul>
        {items.map((item, i) => (
          <li key={i} className={item.trim() ? undefined : 'equipment-list__blank'}>
            {item.trim() ? item : '\u00a0'}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function CaseReader({ surgicalCase, onUpdate, onClose, onToggleFavorite, onEdit, onPrint }: CaseReaderProps) {
  const [activeSection, setActiveSection] = useState<SectionKey>('dx')
  const [readSections, setReadSections] = useState<Set<SectionKey>>(() => loadReadProgress(surgicalCase.id))
  const [readingSettings, setReadingSettings] = useState<ReadingSettings>(getInitialReadingSettings)
  const [isWritingOpen, setIsWritingOpen] = useState(false)
  const [isNotesOpen, setIsNotesOpen] = useState(false)
  const [isDisplayOpen, setIsDisplayOpen] = useState(false)
  const [noteMode, setNoteMode] = useState<'type' | 'write'>('type')
  const [noteScope, setNoteScope] = useState<'section' | 'general'>('section')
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
  }, [surgicalCase.id, readSections])

  const markRead = useCallback((key: SectionKey) => {
    setReadSections((prev) => (prev.has(key) ? prev : new Set(prev).add(key)))
  }, [])

  const goToSection = useCallback(
    (key: SectionKey) => {
      if (key === activeSection) return
      markRead(activeSection)
      setActiveSection(key)
      setNoteScope('section')
    },
    [activeSection, markRead],
  )

  const sectionIndex = SECTIONS.findIndex((s) => s.key === activeSection)
  const prevSection = SECTIONS[sectionIndex - 1]
  const nextSection = SECTIONS[sectionIndex + 1]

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
      if (e.key === 'ArrowRight' && nextSection) goToSection(nextSection.key)
      if (e.key === 'ArrowLeft' && prevSection) goToSection(prevSection.key)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goToSection, nextSection, prevSection])

  // Horizontal swipe switches sections on phones (disabled while drawing)
  const onTouchStart = (e: React.TouchEvent) => {
    if (isWritingOpen || e.touches.length !== 1) return
    // Ignore gestures inside the image viewer, notebooks and horizontally scrolling areas
    if ((e.target as Element).closest('.anatomy-lightbox, .case-personal-notes, .anatomy-gallery__grid, table')) return
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current
    touchStart.current = null
    if (!start || isWritingOpen) return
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

  const sectionStrokes = surgicalCase.annotations?.[activeSection] ?? []
  const activeSectionNote = surgicalCase.sectionNotes?.[activeSection]
  const updateSectionStrokes = (strokes: HandwritingStroke[]) => {
    const annotations = { ...surgicalCase.annotations }
    if (strokes.length > 0) annotations[activeSection] = strokes
    else delete annotations[activeSection]
    onUpdate({ ...surgicalCase, annotations })
  }
  const updatePersonalNoteStrokes = (strokes: HandwritingStroke[]) => {
    const updatedCase = { ...surgicalCase }
    if (strokes.length > 0) updatedCase.personalNoteStrokes = strokes
    else delete updatedCase.personalNoteStrokes
    onUpdate(updatedCase)
  }
  const updateSectionNote = (changes: Partial<SectionNote>) => {
    const sectionNotes = { ...surgicalCase.sectionNotes }
    const currentNote = sectionNotes[activeSection] ?? { text: '' }
    const nextNote = { ...currentNote, ...changes }
    if (nextNote.text || nextNote.strokes?.length) sectionNotes[activeSection] = nextNote
    else delete sectionNotes[activeSection]
    onUpdate({ ...surgicalCase, sectionNotes })
  }
  const generalNoteStrokes = surgicalCase.personalNoteStrokes ?? []
  const noteText = noteScope === 'general'
    ? surgicalCase.personaNotes ?? ''
    : activeSectionNote?.text ?? ''
  const noteStrokes = noteScope === 'general'
    ? generalNoteStrokes
    : activeSectionNote?.strokes ?? []
  const hasGeneralNotes = Boolean(surgicalCase.personaNotes || generalNoteStrokes.length > 0)
  const updateNoteText = (text: string) => {
    if (noteScope === 'general') onUpdate({ ...surgicalCase, personaNotes: text })
    else updateSectionNote({ text })
  }
  const updateNoteStrokes = (strokes: HandwritingStroke[]) => {
    if (noteScope === 'general') updatePersonalNoteStrokes(strokes)
    else updateSectionNote(strokes.length > 0 ? { strokes } : { strokes: undefined })
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose()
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
            ← <span className="btn-back__label">กลับ</span>
          </button>
          <div className="case-reader__title-block">
            <h1 id="reader-title">{surgicalCase.title}</h1>
            {surgicalCase.subtitle && <p>{surgicalCase.subtitle}</p>}
            <span className="case-reader__meta">
              อัปเดตล่าสุด: {formatUpdatedAt(surgicalCase.updatedAt)}
              {totalImages > 0 && ` · 🖼 ${totalImages} รูป`}
            </span>
          </div>
          <div className="case-reader__header-end">
            <div className="case-reader__tools">
              {onToggleFavorite && (
                <button
                  type="button"
                  className={`reader-tool ${surgicalCase.isFavorite ? 'is-favorite' : ''}`}
                  onClick={onToggleFavorite}
                  aria-pressed={Boolean(surgicalCase.isFavorite)}
                  aria-label={surgicalCase.isFavorite ? 'เอาออกจากเคสโปรด' : 'เพิ่มเป็นเคสโปรด'}
                  title={surgicalCase.isFavorite ? 'เอาออกจากเคสโปรด' : 'เพิ่มเป็นเคสโปรด'}
                >
                  {surgicalCase.isFavorite ? '★' : '☆'}
                </button>
              )}
              {onEdit && (
                <button type="button" className="reader-tool" onClick={onEdit} aria-label="แก้ไขเคสนี้" title="แก้ไข">
                  ✏️
                </button>
              )}
              <button
                type="button"
                className="reader-tool"
                onClick={onPrint ?? (() => window.print())}
                aria-label="บันทึก PDF หรือพิมพ์เคสนี้"
                title="บันทึก PDF / พิมพ์"
              >
                🖨️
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
            const hasHandwriting = (surgicalCase.annotations?.[section.key]?.length ?? 0) > 0
            const note = surgicalCase.sectionNotes?.[section.key]
            const hasNotes = Boolean(note?.text || note?.strokes?.length)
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
                  {readSections.has(section.key) ? '✓' : idx + 1}
                </span>
                <span className="section-nav__label">{section.shortLabel}</span>
                {(hasImages || hasHandwriting || hasNotes) && (
                  <span
                    className="section-nav__img-dot"
                    aria-label={[
                      hasImages ? 'มีรูป' : '',
                      hasHandwriting ? 'มีบันทึกลายมือ' : '',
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
              <span aria-hidden="true">Aa</span> <span className="reading-controls__toggle-text">การแสดงผล</span>
            </button>
            <button
              type="button"
              className="reading-controls__notes"
              aria-expanded={isNotesOpen}
              onClick={() => setIsNotesOpen((open) => !open)}
            >
              {isNotesOpen ? '✕ ปิดสมุดจด' : '📝 สมุดจด'}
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
                    : `สมุดจด — ${SECTIONS.find((section) => section.key === activeSection)?.label}`}
                </h3>
                  <p>จดเพิ่มได้ทั้งแบบพิมพ์และเขียนด้วยมือ · บันทึกอัตโนมัติ</p>
                </div>
                <div className="case-personal-notes__modes" role="group" aria-label="วิธีจดบันทึก">
                  <button
                    type="button"
                    className={noteMode === 'type' ? 'is-active' : ''}
                    aria-pressed={noteMode === 'type'}
                    onClick={() => setNoteMode('type')}
                  >
                    พิมพ์
                  </button>
                  <button
                    type="button"
                    className={noteMode === 'write' ? 'is-active' : ''}
                    aria-pressed={noteMode === 'write'}
                    onClick={() => setNoteMode('write')}
                  >
                    ✎ เขียน
                  </button>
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
              {noteMode === 'type' ? (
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
              ) : (
                <HandwritingPad
                  strokes={noteStrokes}
                  onChange={updateNoteStrokes}
                  isActive
                  stylusOnly
                >
                  <div className="case-personal-notes__paper" aria-label={`พื้นที่เขียนบันทึก ${SECTIONS.find((section) => section.key === activeSection)?.label} ด้วยมือ`} />
                </HandwritingPad>
              )}
            </section>
          )}
          <h2 key={`title-${activeSection}`} className="case-reader__section-title">{SECTIONS[sectionIndex]?.label}</h2>
          <section className="case-handwriting" aria-label="บันทึกลายมือประจำหัวข้อ">
            <button
              type="button"
              className="case-handwriting__toggle"
              aria-expanded={isWritingOpen}
              onClick={() => setIsWritingOpen((open) => !open)}
            >
              <span>{isWritingOpen ? '✕ ปิดโหมดเขียน' : '✎ เขียนทับบนเนื้อหา'}</span>
              {sectionStrokes.length > 0 && (
                <span className="case-handwriting__count">{sectionStrokes.length} เส้น</span>
              )}
            </button>
          </section>
          <div
            key={`body-${activeSection}`}
            className="case-reader__text case-reader__text--annotated section-enter"
            style={{ fontSize: `${readingSettings.fontSize}px`, lineHeight: readingSettings.lineHeight }}
          >
            <HandwritingPad
              strokes={sectionStrokes}
              onChange={updateSectionStrokes}
              isActive={isWritingOpen}
            >
              <SectionContent
                sectionKey={activeSection}
                surgicalCase={surgicalCase}
                onUpdateCase={onUpdate}
              />
            </HandwritingPad>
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
            ←
          </button>
          <button
            type="button"
            className="btn-mark-read"
            onClick={() => markRead(activeSection)}
            disabled={readSections.has(activeSection)}
          >
            {readSections.has(activeSection) ? 'อ่านแล้ว ✓' : 'อ่านแล้ว'}
          </button>
          {nextSection ? (
            <button type="button" className="btn-next" onClick={() => goToSection(nextSection.key)}>
              <span className="btn-next__label">ถัดไป: {nextSection.shortLabel}</span> →
            </button>
          ) : (
            <button
              type="button"
              className="btn-next btn-next--finish"
              onClick={() => { markRead(activeSection); handleClose() }}
            >
              {allRead ? '✓ พร้อมเข้าเคส' : 'จบแล้ว'} — ปิด
            </button>
          )}
        </footer>
      </div>
    </div>
  )
}
