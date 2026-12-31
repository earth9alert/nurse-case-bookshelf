import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './Icon'
import { ToolArt } from './ToolArt'
import { CloudImg } from './CloudImg'
import { DocSyncStatus } from './DocSyncStatus'
import { DayCasesPicker, type CaseOption } from './DayCasesPicker'
import type { CloudDocStatus } from '../hooks/useCloudDoc'
import { processImageFile } from '../utils/imageUpload'
import {
  isBlankItem, isBlankSet, matchesSet, newInstrument, newSet, parseItemLines, starterSet,
  type Instrument, type InstrumentSet,
} from '../utils/instruments'
import { LEAST, modelsIn } from '../utils/tray'

/** Instrument photos don't need full resolution; smaller files also sync faster */
const PHOTO_WIDTH = 1000

const quizCount = (sets: InstrumentSet[]) =>
  sets.reduce((n, s) => n + s.items.reduce((m, i) => m + (i.name.trim() ? (i.image ? 1 : 0) + (i.use.trim() ? 1 : 0) : 0), 0), 0)

/** Instrument sets: what each tray holds, with photos, a name quiz and a count from the set */
export function InstrumentSets({ sets, status, onChange, caseOptions, onOpenCase, onStudy, onCount, onPractice, initialOpenId }: {
  sets: InstrumentSet[]
  status: CloudDocStatus
  onChange: (fn: (prev: InstrumentSet[]) => InstrumentSet[]) => void
  caseOptions: CaseOption[]
  onOpenCase: (id: string) => void
  /** Quiz on these sets */
  onStudy: (sets: InstrumentSet[], title: string) => void
  /** Open the count sheet filled with this set */
  onCount: (set: InstrumentSet) => void
  /** Practise handing over what is in this set, on the 3D table */
  onPractice: (set: InstrumentSet) => void
  /** Set to open on arrival (from a case) */
  initialOpenId?: string
}) {
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(initialOpenId ?? null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [confirmItem, setConfirmItem] = useState<string | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkText, setBulkText] = useState('')
  const [uploading, setUploading] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const pickFor = useRef<{ setId: string; itemId: string } | null>(null)
  const openRef = useRef<HTMLLIElement>(null)

  const caseTitle = useMemo(() => new Map(caseOptions.map((c) => [c.id, c.title])), [caseOptions])
  const list = useMemo(
    () => sets
      .filter((s) => s.id === openId || matchesSet(s, query))
      .sort((a, b) => a.name.localeCompare(b.name, 'th')),
    [sets, query, openId],
  )
  const allQuiz = quizCount(sets)

  // Arriving from a case: bring its set into view
  useEffect(() => {
    if (initialOpenId) openRef.current?.scrollIntoView({ block: 'start' })
  }, [initialOpenId])

  // Sets and rows added but never filled in don't outlive the page (Back, Escape)
  useEffect(() => () => onChange((prev) => {
    const cleaned = prev
      .filter((s) => !isBlankSet(s))
      .map((s) => (s.items.some(isBlankItem) ? { ...s, items: s.items.filter((i) => !isBlankItem(i)) } : s))
    return cleaned.length === prev.length && cleaned.every((s, i) => s === prev[i]) ? prev : cleaned
  }), [onChange])

  const touch = (s: InstrumentSet, p: Partial<InstrumentSet>): InstrumentSet => ({ ...s, ...p, updatedAt: new Date().toISOString() })
  const patchSet = (id: string, p: Partial<InstrumentSet>) =>
    onChange((prev) => prev.map((s) => (s.id === id ? touch(s, p) : s)))
  const patchItem = (setId: string, itemId: string, p: Partial<Instrument>) =>
    onChange((prev) => prev.map((s) => (s.id === setId ? touch(s, { items: s.items.map((i) => (i.id === itemId ? { ...i, ...p } : i)) }) : s)))
  const addItems = (setId: string, items: Instrument[]) =>
    onChange((prev) => prev.map((s) => (s.id === setId ? touch(s, { items: [...s.items, ...items].slice(0, 300) }) : s)))

  const resetForm = () => {
    setConfirmDelete(null)
    setConfirmItem(null)
    setBulkOpen(false)
    setBulkText('')
    setPhotoError(null)
  }

  /** Closing a set drops empty rows, and the set itself if nothing was filled in */
  const close = () => {
    const open = sets.find((s) => s.id === openId)
    if (open) {
      if (isBlankSet(open)) onChange((prev) => prev.filter((s) => s.id !== open.id))
      else if (open.items.some(isBlankItem)) patchSet(open.id, { items: open.items.filter((i) => !isBlankItem(i)) })
    }
    setOpenId(null)
    resetForm()
  }

  const openSet = (id: string) => {
    close()
    setOpenId(id)
  }

  const addSet = (s: InstrumentSet) => {
    onChange((prev) => [...prev.filter((x) => !isBlankSet(x)), s])
    resetForm()
    setQuery('')
    setOpenId(s.id)
  }

  const pickPhoto = (setId: string, itemId: string) => {
    pickFor.current = { setId, itemId }
    setPhotoError(null)
    fileRef.current?.click()
  }

  const onPhoto = async (file: File | undefined) => {
    const target = pickFor.current
    if (fileRef.current) fileRef.current.value = ''
    if (!file || !target) return
    setUploading(target.itemId)
    try {
      const url = await processImageFile(file, PHOTO_WIDTH)
      patchItem(target.setId, target.itemId, { image: url })
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'ใส่รูปไม่สำเร็จ')
    } finally {
      setUploading(null)
    }
  }

  const bulkItems = parseItemLines(bulkText)

  return (
    <main className="app-main shifts" id="main">
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        hidden
        onChange={(e) => void onPhoto(e.target.files?.[0])}
      />

      <div className="shifts__card">
        <div className="surgeons__top">
          {sets.length > 0 && (
            <label className="day-cases__search surgeons__search">
              <Icon name="search" size={16} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาเซ็ต หรือชื่อเครื่องมือ…"
                aria-label="ค้นหาเซ็ตเครื่องมือ"
              />
            </label>
          )}
          <button type="button" className="shifts__action" onClick={() => addSet(newSet())}>
            <Icon name="plus" size={18} /> เพิ่มเซ็ต
          </button>
        </div>
        {sets.length > 0 && (
          <button
            type="button"
            className="shifts__action shifts__action--ghost iset__quiz-all"
            onClick={() => onStudy(sets, 'ทายชื่อเครื่องมือ')}
            disabled={allQuiz === 0}
          >
            <Icon name="cards" size={18} /> ทายชื่อเครื่องมือ ทุกเซ็ต {allQuiz > 0 ? `(${allQuiz} ใบ)` : ''}
          </button>
        )}
        <DocSyncStatus status={status} />
      </div>

      {sets.length === 0 && (
        <section className="shifts__panel surgeons__empty">
          <span className="tool-empty__art" aria-hidden="true"><ToolArt tool="instruments" size={64} /></span>
          <h2>เก็บเซ็ตเครื่องมือไว้ดูและท่องจำ</h2>
          <p className="shifts__section-hint">
            ใส่ว่าแต่ละเซ็ตมีเครื่องมืออะไร กี่ชิ้น ถ่ายรูปแต่ละชิ้น แล้วใช้ทายชื่อจากรูปเหมือนแฟลชการ์ด ·
            ผูกเซ็ตกับเคส แล้วหน้านับของจะใส่รายการให้เอง
          </p>
          <div className="iset__empty-actions">
            <button type="button" className="shifts__action" onClick={() => addSet(starterSet())}>
              <Icon name="sparkle" size={18} /> เริ่มจากเซ็ตตัวอย่าง
            </button>
            <button type="button" className="shifts__action shifts__action--ghost" onClick={() => addSet(newSet())}>
              <Icon name="plus" size={18} /> เซ็ตเปล่า
            </button>
          </div>
        </section>
      )}

      {sets.length > 0 && list.length === 0 && <p className="shifts__section-hint">ไม่พบเซ็ตที่ตรงกับ "{query}"</p>}

      <ul className="surgeons isets">
        {list.map((s) => {
          const open = s.id === openId
          const named = s.items.filter((i) => i.name.trim())
          const photos = s.items.filter((i) => i.image)
          const linked = s.caseIds.map((id) => caseTitle.get(id)).filter(Boolean)
          // A piece total only means something once every item has its quantity
          const pieces = named.length && named.every((i) => i.qty > 0) ? named.reduce((n, i) => n + i.qty, 0) : 0
          if (!open) {
            return (
              <li key={s.id} className="surgeon iset">
                <button type="button" className="surgeon__card" onClick={() => openSet(s.id)}>
                  <span className="surgeon__head">
                    <Icon name="scissors" size={18} />
                    <strong>{s.name || 'เซ็ตไม่มีชื่อ'}</strong>
                    <span className="surgeon__tag">{named.length} รายการ{pieces ? ` · ${pieces} ชิ้น` : ''}</span>
                  </span>
                  {photos.length > 0 && (
                    <span className="iset__thumbs" aria-hidden="true">
                      {photos.slice(0, 6).map((i) => <CloudImg key={i.id} src={i.image} alt="" loading="lazy" />)}
                      {photos.length > 6 && <span>+{photos.length - 6}</span>}
                    </span>
                  )}
                  {linked.length > 0 && <span className="surgeon__notes">ใช้กับ: {linked.join(', ')}</span>}
                  {!linked.length && s.note && <span className="surgeon__notes">{s.note}</span>}
                </button>
              </li>
            )
          }

          const setQuiz = quizCount([s])
          return (
            <li key={s.id} ref={openRef} className="surgeon iset is-open">
              <div className="surgeon__form">
                <label>
                  <span>ชื่อเซ็ต</span>
                  <input type="text" value={s.name} autoFocus={!s.name} maxLength={100} placeholder="เช่น Major set, Lap chole set" onChange={(e) => patchSet(s.id, { name: e.target.value })} />
                </label>
                <label>
                  <span>หมายเหตุ</span>
                  <textarea rows={2} value={s.note} maxLength={1000} placeholder="เช่น เบิกที่ CSSD ชั้น 2 · ห่อ 2 ชั้น" onChange={(e) => patchSet(s.id, { note: e.target.value })} />
                </label>

                <div className="iset__tools">
                  <button type="button" className="shifts__action" onClick={() => onStudy([s], s.name || 'เซ็ตเครื่องมือ')} disabled={setQuiz === 0}>
                    <Icon name="cards" size={18} /> ทายชื่อ {setQuiz ? `(${setQuiz})` : ''}
                  </button>
                  <button type="button" className="shifts__action shifts__action--ghost" onClick={() => onCount(s)} disabled={named.length === 0}>
                    <Icon name="clipboard" size={18} /> นับของจากเซ็ตนี้
                  </button>
                  {modelsIn(named).length >= LEAST && (
                    <button type="button" className="shifts__action shifts__action--ghost" onClick={() => onPractice(s)}>
                      <Icon name="play" size={18} /> ฝึกส่งของ 3 มิติ
                    </button>
                  )}
                </div>
                {setQuiz === 0 && named.length > 0 && (
                  <p className="day-extra__note">ใส่รูป หรือช่อง "ใช้ทำอะไร" ของแต่ละชิ้น แล้วจะทายชื่อได้</p>
                )}

                <div className="iset__items-head">
                  <strong>เครื่องมือในเซ็ต</strong>
                  <small>{named.length} รายการ{pieces ? ` · รวม ${pieces} ชิ้น` : ''} · แตะกรอบรูปเพื่อถ่ายหรือเลือกรูป</small>
                </div>
                {photoError && <p className="anatomy-upload__error">{photoError}</p>}

                <ul className="iset-items">
                  {s.items.map((i) => {
                    const label = i.name.trim() || 'เครื่องมือนี้'
                    return (
                      <li key={i.id} className="iset-item">
                        <div className="iset-item__photo">
                          <button
                            type="button"
                            className="iset-item__pick"
                            onClick={() => pickPhoto(s.id, i.id)}
                            disabled={uploading !== null}
                            aria-label={i.image ? `เปลี่ยนรูป ${label}` : `ใส่รูป ${label}`}
                          >
                            {i.image ? <CloudImg src={i.image} alt="" loading="lazy" /> : <Icon name="camera" size={22} />}
                            {uploading === i.id && (
                              <span className="iset-item__busy"><Icon name="sync" size={20} className="icon--spin" /></span>
                            )}
                          </button>
                          {i.image && uploading !== i.id && (
                            <button type="button" className="iset-item__unphoto" onClick={() => patchItem(s.id, i.id, { image: '' })} aria-label={`เอารูปของ ${label} ออก`}>
                              <Icon name="x" size={12} />
                            </button>
                          )}
                        </div>
                        <div className="iset-item__fields">
                          <input
                            type="text"
                            className="iset-item__name"
                            value={i.name}
                            autoFocus={i.id === focusId}
                            maxLength={100}
                            placeholder="ชื่อเครื่องมือ"
                            aria-label="ชื่อเครื่องมือ"
                            onChange={(e) => patchItem(s.id, i.id, { name: e.target.value })}
                          />
                          <div className="iset-item__row">
                            <input type="text" value={i.alias} maxLength={100} placeholder="ชื่อเรียกอื่น" aria-label={`ชื่อเรียกอื่นของ ${label}`} onChange={(e) => patchItem(s.id, i.id, { alias: e.target.value })} />
                            <label className="iset-item__qty">
                              <span>จำนวน</span>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={i.qty || ''}
                                placeholder="–"
                                aria-label={`จำนวน ${label}`}
                                onFocus={(e) => e.currentTarget.select()}
                                onChange={(e) => {
                                  const t = e.target.value.replace(/\D/g, '')
                                  patchItem(s.id, i.id, { qty: t ? Math.min(999, Number(t)) : 0 })
                                }}
                              />
                            </label>
                          </div>
                          <input type="text" value={i.use} maxLength={300} placeholder="ใช้ทำอะไร" aria-label={`${label} ใช้ทำอะไร`} onChange={(e) => patchItem(s.id, i.id, { use: e.target.value })} />
                        </div>
                        <button
                          type="button"
                          className={`iset-item__remove${confirmItem === i.id ? ' is-confirm' : ''}`}
                          onClick={() => {
                            if (confirmItem !== i.id && !isBlankItem(i)) {
                              setConfirmItem(i.id)
                              return
                            }
                            patchSet(s.id, { items: s.items.filter((x) => x.id !== i.id) })
                            setConfirmItem(null)
                          }}
                          onBlur={() => setConfirmItem((c) => (c === i.id ? null : c))}
                          aria-label={confirmItem === i.id ? `แตะอีกครั้งเพื่อลบ ${label}` : `ลบ ${label}`}
                          title={confirmItem === i.id ? 'แตะอีกครั้งเพื่อลบ' : 'ลบ'}
                        >
                          <Icon name="trash" size={16} />
                        </button>
                      </li>
                    )
                  })}
                </ul>

                <div className="iset__add">
                  <button
                    type="button"
                    className="shifts__action shifts__action--ghost"
                    onClick={() => {
                      const item = newInstrument()
                      addItems(s.id, [item])
                      setFocusId(item.id)
                    }}
                    disabled={s.items.length >= 300}
                  >
                    <Icon name="plus" size={18} /> เพิ่มเครื่องมือ
                  </button>
                  <button type="button" className="iset__bulk-toggle" onClick={() => setBulkOpen((o) => !o)} aria-expanded={bulkOpen}>
                    วางรายชื่อหลายชิ้น
                  </button>
                </div>
                {bulkOpen && (
                  <div className="iset__bulk">
                    <textarea
                      rows={5}
                      value={bulkText}
                      autoFocus
                      placeholder={'ทีละบรรทัด ใส่ x ตามด้วยจำนวนได้ เช่น\nKelly x6\nAllis x4\nNeedle holder x2'}
                      aria-label="รายชื่อเครื่องมือทีละบรรทัด"
                      onChange={(e) => setBulkText(e.target.value)}
                    />
                    <button
                      type="button"
                      className="shifts__action"
                      disabled={bulkItems.length === 0}
                      onClick={() => {
                        addItems(s.id, bulkItems)
                        setBulkText('')
                        setBulkOpen(false)
                      }}
                    >
                      <Icon name="plus" size={18} /> เพิ่ม {bulkItems.length || ''} รายการ
                    </button>
                  </div>
                )}

                <DayCasesPicker
                  cases={caseOptions}
                  selected={s.caseIds}
                  heading={{ title: 'ใช้กับเคส', hint: 'กด "นับของ" ในเคสเหล่านี้ แล้วรายการของเซ็ตจะใส่ให้เอง' }}
                  onChange={(ids) => patchSet(s.id, { caseIds: ids })}
                  onOpenCase={onOpenCase}
                />

                <div className="surgeon__actions">
                  <button
                    type="button"
                    className={`surgeon__delete${confirmDelete === s.id ? ' is-confirm' : ''}`}
                    onClick={() => {
                      if (confirmDelete !== s.id) {
                        setConfirmDelete(s.id)
                        return
                      }
                      onChange((prev) => prev.filter((x) => x.id !== s.id))
                      setOpenId(null)
                      resetForm()
                    }}
                    onBlur={() => setConfirmDelete(null)}
                  >
                    <Icon name="trash" size={16} /> {confirmDelete === s.id ? 'แตะอีกครั้งเพื่อลบทั้งเซ็ต' : 'ลบเซ็ต'}
                  </button>
                  <button type="button" className="btn-primary" onClick={close}>เสร็จ</button>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </main>
  )
}
