import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './Icon'
import { useDialogFocus } from '../hooks/useDialogFocus'
import { loadSeasonChoice } from '../hooks/useSeason'
import { drawRoster, MONTH_LOOKS } from '../utils/rosterCanvas'
import {
  loadPictureOptions, MAX_NAME, pictureAlt, pictureFileName, rosterPicture, savePictureOptions, type PictureOptions,
} from '../utils/rosterPicture'
import { canShareFile, downloadFile } from '../utils/saveFile'
import type { ExtrasMap, ShiftMap } from '../utils/shifts'

const onPhone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
const canCopy = !onPhone && typeof ClipboardItem !== 'undefined' && Boolean(navigator.clipboard?.write)

/** While a name is being typed the picture waits for a pause */
const TYPING_MS = 350

/**
 * The month's roster as one picture, to look at before it goes into a chat. It is drawn ahead of
 * the tap on "ส่ง": iPhones open the share sheet only straight from a tap.
 */
export function RosterPictureDialog({ month, shifts, extras, onClose }: {
  month: Date
  shifts: ShiftMap
  extras: ExtrasMap
  onClose: () => void
}) {
  const [options, setOptions] = useState(loadPictureOptions)
  const [made, setMade] = useState<{ file: File; url: string; of: object } | null>(null)
  const [failed, setFailed] = useState<object | null>(null)
  const [said, setSaid] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useDialogFocus(ref)

  const picture = useMemo(() => rosterPicture(month, shifts, extras, options), [month, shifts, extras, options])
  // The one on show may be from before the last change: that one must not be sent
  const ready = made?.of === picture

  const change = (patch: Partial<PictureOptions>) => {
    const next = { ...options, ...patch }
    setOptions(next)
    savePictureOptions(next)
    setSaid(null)
  }

  const drawn = useRef(false)
  useEffect(() => {
    if (picture.empty) return
    let over = false
    const timer = window.setTimeout(() => {
      drawRoster(picture, month, loadSeasonChoice() === 'off' ? null : MONTH_LOOKS[month.getMonth()]).then((blob) => {
        if (over) return
        drawn.current = true
        const file = new File([blob], pictureFileName(picture), { type: 'image/png' })
        setMade({ file, url: URL.createObjectURL(blob), of: picture })
      }, (err: unknown) => {
        console.error('[RosterPicture]', err)
        if (!over) setFailed(picture)
      })
    }, drawn.current ? TYPING_MS : 0)
    return () => {
      over = true
      window.clearTimeout(timer)
    }
  }, [picture, month])

  const url = made?.url
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  useEffect(() => {
    ref.current?.querySelector('button')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const send = async (file: File) => {
    setSaid(null)
    try {
      await navigator.share({ files: [file] })
    } catch (err) {
      if ((err as DOMException)?.name !== 'AbortError') setSaid('เปิดเมนูแชร์ไม่ได้ กดค้างที่รูปแล้วเลือกแชร์หรือบันทึกแทน')
    }
  }
  const save = (file: File) => {
    downloadFile(file)
    setSaid('บันทึกแล้ว อยู่ในโฟลเดอร์ดาวน์โหลด')
  }
  const copy = async (file: File) => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ [file.type]: file })])
      setSaid('คัดลอกรูปแล้ว วางในแชตได้เลย')
    } catch {
      setSaid('คัดลอกไม่ได้ กดบันทึกรูปแทน')
    }
  }

  const file = ready ? made.file : null
  const shares = onPhone && made !== null && canShareFile(made.file)
  return (
    <div className="pinlock pinlock--settings" role="dialog" aria-modal="true" aria-labelledby="picture-title" ref={ref}>
      <div className="pinlock__inner roster-picture">
        <div className="pinlock__bar">
          <h2 id="picture-title"><Icon name="image" size={20} /> ส่งตารางเป็นรูป</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="ปิด"><Icon name="x" size={20} /></button>
        </div>

        {picture.empty ? (
          <p className="pinset__note">{picture.title} ยังไม่มีเวร ใส่เวรในตารางก่อน แล้วกลับมาทำรูปได้เลย</p>
        ) : (
          <>
            <div className="roster-picture__view" aria-busy={!ready && failed !== picture}>
              {made && <img src={made.url} alt={pictureAlt(picture)} className={ready ? '' : 'is-old'} />}
              {!made && failed !== picture && <p role="status">กำลังวาดรูป…</p>}
              {failed === picture && <p role="alert">วาดรูปไม่สำเร็จ ปิดหน้านี้แล้วลองใหม่อีกครั้ง</p>}
            </div>

            <div className="roster-picture__side">
              <div className="roster-picture__actions">
                {shares ? (
                  <button type="button" className="shifts__action" disabled={!file} onClick={() => file && void send(file)}>
                    <Icon name="upload" size={18} /> ส่งรูป
                  </button>
                ) : (
                  <button type="button" className="shifts__action" disabled={!file} onClick={() => file && save(file)}>
                    <Icon name="download" size={18} /> บันทึกรูป
                  </button>
                )}
                {canCopy && (
                  <button type="button" className="shifts__action shifts__action--ghost" disabled={!file} onClick={() => file && void copy(file)}>
                    <Icon name="copy" size={18} /> คัดลอกรูป
                  </button>
                )}
              </div>
              <p className="pinset__note" role="status">
                {said ?? (shares ? 'เลือก LINE หรือแอปที่จะส่งในเมนูถัดไป จะเก็บลงเครื่องก็เลือกบันทึกภาพได้' : 'ได้ไฟล์ PNG ไปแนบในแชตหรือพิมพ์ได้')}
              </p>

              <label className="auth__field">
                <span>ชื่อบนรูป (ไม่ใส่ก็ได้)</span>
                <input type="text" value={options.name} maxLength={MAX_NAME} placeholder="เช่น สมาย" autoComplete="off" onChange={(e) => change({ name: e.target.value })} />
              </label>
              <label className="roster-picture__check">
                <input type="checkbox" checked={options.team} onChange={(e) => change({ team: e.target.checked })} />
                <span>ใส่ทีมและหน้าที่เวรบ่าย</span>
              </label>
              <label className="roster-picture__check">
                <input type="checkbox" checked={options.swap} onChange={(e) => change({ swap: e.target.checked })} />
                <span>บอกวันที่แลกเวร</span>
              </label>
              <p className="pinset__note">ในรูปไม่มีเรื่องเงิน OT เคส ชื่อเพื่อนร่วมงาน และไม่บอกว่าเป็นลาแบบไหน</p>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
