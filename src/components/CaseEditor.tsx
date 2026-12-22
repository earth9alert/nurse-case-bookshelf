import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnatomyImageUpload } from './AnatomyImageUpload'
import { RichTextEditor } from './RichTextEditor'
import { TemplateSelector } from './TemplateSelector'
import type { AnatomyImage, Category, SectionKey, SurgicalCase } from '../types/case'
import { UNCATEGORIZED_ID } from '../types/case'
import { Icon } from './Icon'
import { ColorSwatchPicker } from './ColorSwatchPicker'
import {
  NEW_CASE, applyDraft, clearDraft, draftLostPhotos, editableFields, fingerprint, loadDraft, saveDraft, type CaseDraft, type DraftFields,
} from '../utils/caseDraft'

interface CaseEditorProps {
  initial?: SurgicalCase
  categories: Category[]
  defaultCategoryId?: string
  onSave: (surgicalCase: SurgicalCase) => void
  /** Leave without saving. A draft kept from before stays unless it was thrown away here */
  onCancel: () => void
}

const emptyCase = (categoryId: string): SurgicalCase => ({
  id: crypto.randomUUID(),
  categoryId,
  title: '',
  subtitle: '',
  color: '#c2607a',
  updatedAt: new Date().toISOString(),
  dx: '',
  operation: '',
  anatomy: '',
  roomSetup: '',
  equipment: { store: [], room: [], basket: [] },
  positioning: '',
  draping: '',
  steps: '',
  images: {},
})

const MAX_SHORT_TEXT = 200
const MAX_LONG_TEXT = 5000
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/
const DRAFT_DELAY_MS = 500

function linesToArray(text: string) {
  return text === '' ? [] : text.split('\n')
}

function arrayToLines(arr: string[]) {
  return arr.join('\n')
}

/** The eight parts of a case, for the jump bar under the editor's title */
const JUMPS = ['Dx', 'Op', 'Anatomy', 'จัดห้อง', 'อุปกรณ์', 'จัดท่า', 'ปูผ้า', 'Step']

const draftTime = (iso: string) =>
  new Date(iso).toLocaleString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** Adds or edits a case. Something left unsaved last time is offered back before the form opens */
export function CaseEditor(props: CaseEditorProps) {
  const { initial, onCancel } = props
  const draftKey = initial?.id ?? NEW_CASE
  const [offer, setOffer] = useState<CaseDraft | null>(() => loadDraft(draftKey))
  const [resumed, setResumed] = useState<CaseDraft | null>(null)

  if (!offer) return <EditorForm {...props} draftKey={draftKey} resumed={resumed} />

  const changedSince = Boolean(initial) && offer.base !== fingerprint(editableFields(initial!))
  return (
    <div className="editor-overlay" role="dialog" aria-modal="true" aria-labelledby="editor-title">
      <div className="editor-form editor-form--ask">
        <header className="editor-form__header">
          <h2 id="editor-title">{initial ? 'แก้ไขเคส' : 'เพิ่มเคสใหม่'}</h2>
          <button type="button" className="btn-close" onClick={onCancel} aria-label="ปิด">
            <Icon name="x" size={20} />
          </button>
        </header>
        <section className="draft-ask">
          <span className="draft-ask__icon" aria-hidden="true"><Icon name="pencil" size={28} /></span>
          <h3>มีร่างที่เขียนค้างไว้</h3>
          <p className="draft-ask__name">{offer.fields.title.trim() || 'ยังไม่ได้ตั้งชื่อ'}</p>
          <p>เก็บไว้เมื่อ {draftTime(offer.savedAt)}</p>
          {changedSince && (
            <p className="draft-ask__warn">
              <Icon name="alert" size={18} /> เคสนี้ถูกแก้หลังจากเขียนร่าง ถ้าเขียนต่อแล้วบันทึก เนื้อหาจะเป็นตามร่าง
            </p>
          )}
          {draftLostPhotos(initial, offer) && (
            <p className="draft-ask__warn">
              <Icon name="image" size={18} /> มีรูปที่ไม่ได้อยู่ในร่าง ถ้ายังต้องใช้ ให้เพิ่มใหม่
            </p>
          )}
          <div className="draft-ask__actions">
            <button type="button" className="btn-primary" autoFocus onClick={() => { setResumed(offer); setOffer(null) }}>
              เขียนต่อ
            </button>
            <button type="button" className="btn-secondary" onClick={() => { clearDraft(draftKey); setOffer(null) }}>
              {initial ? 'ทิ้งร่าง ใช้ฉบับที่บันทึกไว้' : 'ทิ้งร่าง เริ่มใหม่'}
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}

function EditorForm({ initial, categories, defaultCategoryId, onSave, onCancel, draftKey, resumed }: CaseEditorProps & {
  draftKey: string
  /** The draft to go on with, or null to start from the saved case */
  resumed: CaseDraft | null
}) {
  const [form, setForm] = useState<SurgicalCase>(() => {
    const saved = initial ?? emptyCase(defaultCategoryId ?? UNCATEGORIZED_ID)
    return resumed ? applyDraft(saved, resumed) : saved
  })
  const [storeText, setStoreText] = useState(() => arrayToLines(form.equipment.store))
  const [roomText, setRoomText] = useState(() => arrayToLines(form.equipment.room))
  const [basketText, setBasketText] = useState(() => arrayToLines(form.equipment.basket))
  const [showTemplates, setShowTemplates] = useState(!initial && !resumed) // show templates only for new case
  const [uploadsRunning, setUploadsRunning] = useState(0)
  const handleBusyChange = useCallback((busy: boolean) => {
    setUploadsRunning((n) => Math.max(0, n + (busy ? 1 : -1)))
  }, [])

  // Snapshot of the starting state, to warn before throwing away unsaved changes
  const [startSnapshot] = useState(() => JSON.stringify({
    form: initial ?? null,
    store: arrayToLines(initial?.equipment.store ?? []),
    room: arrayToLines(initial?.equipment.room ?? []),
    basket: arrayToLines(initial?.equipment.basket ?? []),
  }))
  const isDirty = useMemo(() => {
    // The equipment lists live in their own text boxes, compared below
    const now = JSON.stringify({
      form: initial ? { ...form, equipment: initial.equipment } : null,
      store: storeText,
      room: roomText,
      basket: basketText,
    })
    if (initial) return now !== startSnapshot
    // New case: anything typed or added counts
    return Boolean(
      form.title || form.subtitle || form.dx || form.operation || form.anatomy || form.roomSetup ||
      form.positioning || form.draping || form.steps || storeText || roomText || basketText ||
      Object.values(form.images).some((imgs) => (imgs?.length ?? 0) > 0),
    )
  }, [initial, form, storeText, roomText, basketText, startSnapshot])

  // ── Draft: kept shortly after each change, and at once when the page is hidden or left ──
  // What a draft was started from and what it lost stay with it until the case is saved, so the
  // same warnings are given each time it is offered back
  const [base] = useState(() => resumed?.base ?? (initial ? fingerprint(editableFields(initial)) : ''))
  const [photosLost] = useState(() => Boolean(resumed && draftLostPhotos(initial, resumed)))
  const [kept, setKept] = useState<'no' | 'yes' | 'no-photos' | 'full'>('no')
  const latest = useRef<{ dirty: boolean; fields: DraftFields } | null>(null)
  /** Saved or thrown away: nothing more to keep */
  const finished = useRef(false)
  useEffect(() => {
    latest.current = {
      dirty: isDirty,
      fields: {
        ...editableFields(form),
        equipment: { store: linesToArray(storeText), room: linesToArray(roomText), basket: linesToArray(basketText) },
      },
    }
  }, [isDirty, form, storeText, roomText, basketText])

  const keepDraft = useCallback(() => {
    const now = latest.current
    if (!now?.dirty || finished.current) return
    const draft = saveDraft(draftKey, now.fields, base, { saved: initial?.images, photosDropped: photosLost })
    setKept(!draft ? 'full' : draft.photosDropped ? 'no-photos' : 'yes')
  }, [draftKey, base, initial, photosLost])

  useEffect(() => {
    if (!isDirty) {
      // Everything typed was taken back out
      clearDraft(draftKey)
      setKept('no')
      return
    }
    const timer = window.setTimeout(keepDraft, DRAFT_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [isDirty, form, storeText, roomText, basketText, draftKey, keepDraft])

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') keepDraft()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', keepDraft)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', keepDraft)
      keepDraft() // the phone's Back button leaves without asking
    }
  }, [keepDraft])

  const finish = () => {
    finished.current = true
    clearDraft(draftKey)
  }

  const handleCancel = () => {
    if (isDirty && !window.confirm('ยังไม่ได้บันทึกการแก้ไข — ออกโดยไม่บันทึกใช่ไหม?')) return
    finish()
    onCancel()
  }

  const update = <K extends keyof SurgicalCase>(key: K, value: SurgicalCase[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const handleSelectTemplate = (template: Partial<SurgicalCase>) => {
    setForm((prev) => ({
      ...prev,
      ...template,
      id: prev.id, // keep original ID
      updatedAt: prev.updatedAt, // keep original timestamp
    }))
    setShowTemplates(false)
  }

  const updateImages = (sectionKey: SectionKey, imgs: AnatomyImage[]) => {
    setForm((prev) => ({
      ...prev,
      images: { ...prev.images, [sectionKey]: imgs },
    }))
  }

  const sectionImages = (key: SectionKey): AnatomyImage[] => form.images[key] ?? []

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (uploadsRunning > 0) return // wait for photos, or they would be left out of the case
    const color = HEX_COLOR_RE.test(form.color) ? form.color : '#c2607a'
    finish()
    onSave({
      ...form,
      color,
      updatedAt: new Date().toISOString(),
      equipment: {
        store: linesToArray(storeText),
        room: linesToArray(roomText),
        basket: linesToArray(basketText),
      },
    })
  }

  const imgUpload = (key: SectionKey) => (
    <AnatomyImageUpload
      images={sectionImages(key)}
      label={`เพิ่มรูป (${sectionImages(key).length} รูป)`}
      onChange={(next) => updateImages(key, next)}
      onBusyChange={handleBusyChange}
    />
  )

  return (
    <div className="editor-overlay" role="dialog" aria-modal="true" aria-labelledby="editor-title">
      <form className="editor-form" onSubmit={handleSubmit}>
        <header className="editor-form__header">
          <h2 id="editor-title">{initial ? 'แก้ไขเคส' : 'เพิ่มเคสใหม่'}</h2>
          <button type="button" className="btn-close" onClick={handleCancel} aria-label="ปิด">
            <Icon name="x" size={20} />
          </button>
          <nav className="editor-jump" aria-label="ไปที่หัวข้อ">
            {JUMPS.map((name, i) => (
              <button
                key={name}
                type="button"
                onClick={() => document.getElementById(`editor-sec-${i + 1}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              >
                <b>{i + 1}</b> {name}
              </button>
            ))}
          </nav>
        </header>

        {/* Template selector for new case */}
        {showTemplates && !initial && (
          <div style={{ padding: '0 1.5rem' }}>
            <TemplateSelector onSelectTemplate={handleSelectTemplate} />
          </div>
        )}

        {/* Meta */}
        <div className="editor-form__grid">
          <label>
            ชื่อเคส (Operation)
            <input required maxLength={MAX_SHORT_TEXT} value={form.title}
              onChange={(e) => update('title', e.target.value)}
              placeholder="เช่น Laparoscopic Cholecystectomy" />
          </label>
          <label>
            คำอธิบาย (ภาษาไทย)
            <input maxLength={MAX_SHORT_TEXT} value={form.subtitle}
              onChange={(e) => update('subtitle', e.target.value)}
              placeholder="เช่น ตัดถุงน้ำดีแบบส่องกล้อง" />
          </label>
          <label>
            หมวดหมู่
            <select value={form.categoryId} onChange={(e) => update('categoryId', e.target.value)}>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.icon} {cat.name}</option>
              ))}
            </select>
          </label>
          <div className="editor-field editor-field--wide">
            <span className="editor-field__label">สีปกหนังสือ</span>
            <ColorSwatchPicker value={form.color} onChange={(c) => update('color', c)} label="สีปกหนังสือ" />
          </div>
        </div>

        {/* Rich-text sections */}
        <fieldset id="editor-sec-1">
          <legend>1. Dx — การวินิจฉัย</legend>
          <RichTextEditor value={form.dx} onChange={(v) => update('dx', v)}
            placeholder="การวินิจฉัย อาการ และผลตรวจ" rows={4} />
          {imgUpload('dx')}
        </fieldset>

        <fieldset id="editor-sec-2">
          <legend>2. Operation — หัตถการ</legend>
          <RichTextEditor value={form.operation} onChange={(v) => update('operation', v)}
            placeholder="รายละเอียดหัตถการ approach ports เวลา" rows={4} />
          {imgUpload('operation')}
        </fieldset>

        <fieldset id="editor-sec-3">
          <legend>3. Anatomy — กายวิภาค</legend>
          <RichTextEditor value={form.anatomy} onChange={(v) => update('anatomy', v)}
            placeholder="โครงสร้างที่เกี่ยวข้อง จุดที่ต้องระวัง" rows={4} />
          {imgUpload('anatomy')}
        </fieldset>

        <fieldset id="editor-sec-4">
          <legend>4. การจัดห้อง</legend>
          <RichTextEditor value={form.roomSetup} onChange={(v) => update('roomSetup', v)}
            placeholder="ขั้นตอนเตรียมห้องผ่าตัด" rows={4} />
          {imgUpload('roomSetup')}
        </fieldset>

        {/* Equipment stays as plain textarea (line-based lists) */}
        <fieldset className="equipment-fieldset" id="editor-sec-5">
          <legend>5. อุปกรณ์</legend>
          <label>
            ของใน Store (หนึ่งรายการต่อบรรทัด)
            <textarea rows={4} maxLength={MAX_LONG_TEXT} value={storeText}
              onChange={(e) => setStoreText(e.target.value)} />
          </label>
          <label>
            ของในห้องเวช
            <textarea rows={4} maxLength={MAX_LONG_TEXT} value={roomText}
              onChange={(e) => setRoomText(e.target.value)} />
          </label>
          <label>
            ของในรถ
            <textarea rows={4} maxLength={MAX_LONG_TEXT} value={basketText}
              onChange={(e) => setBasketText(e.target.value)} />
          </label>
          {imgUpload('equipment')}
        </fieldset>

        <fieldset id="editor-sec-6">
          <legend>6. การจัดท่า</legend>
          <RichTextEditor value={form.positioning} onChange={(v) => update('positioning', v)}
            placeholder="Position ที่ใช้" rows={3} />
          {imgUpload('positioning')}
        </fieldset>

        <fieldset id="editor-sec-7">
          <legend>7. การปูผ้า</legend>
          <RichTextEditor value={form.draping} onChange={(v) => update('draping', v)}
            placeholder="ขั้นตอนการปูผ้า" rows={3} />
          {imgUpload('draping')}
        </fieldset>

        {/* Steps — rich text, user types numbers themselves */}
        <fieldset id="editor-sec-8">
          <legend>8. Step — ขั้นตอน</legend>
          <RichTextEditor value={form.steps} onChange={(v) => update('steps', v)}
            placeholder="พิมพ์ขั้นตอน เช่น&#10;1. รับ patient + Time Out&#10;2. Position + Drape" rows={6} />
          {imgUpload('steps')}
        </fieldset>

        <footer className="editor-form__footer">
          {kept !== 'no' && (
            <span className={`editor-form__draft${kept === 'yes' ? '' : ' is-warn'}`} role="status">
              {kept === 'yes' ? <><Icon name="check" size={15} /> เก็บร่างแล้ว</>
                : kept === 'no-photos' ? 'เก็บร่างแล้ว ยกเว้นรูป' : 'พื้นที่เต็ม เก็บร่างไม่ได้'}
            </span>
          )}
          <button type="button" className="btn-secondary" onClick={handleCancel}>ยกเลิก</button>
          <button type="submit" className="btn-primary" disabled={uploadsRunning > 0}>
            {uploadsRunning > 0 ? 'รอรูปอัปโหลด…' : 'บันทึก'}
          </button>
        </footer>
      </form>
    </div>
  )
}
