import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { ModelId } from '../table3d/models'
import type { TableShow } from '../table3d/show'
import { TRAY_BY_ID } from '../data/tray'
import { Icon } from './Icon'

/** The models are large, so they come in their own file once the page is open */
const loadTable = () => import('../table3d/show')

const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const KEYS: Record<string, [number, number]> = { ArrowLeft: [0.25, 0], ArrowRight: [-0.25, 0], ArrowUp: [0, 0.2], ArrowDown: [0, -0.2] }

/** Where the 3D table is drawn: the page says what to show through `onReady` */
export function TableStage({ label, tall, onReady, children }: {
  label: string
  tall?: boolean
  onReady: (show: TableShow | null, picture: ((id: ModelId) => string | undefined) | null) => void
  children?: ReactNode
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const ready = useRef(onReady)
  useEffect(() => { ready.current = onReady })
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [away, setAway] = useState(false)
  const [tags, setTags] = useState<{ id: ModelId; x: number; y: number }[]>([])
  const show = useRef<TableShow | null>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let gone = false
    void loadTable().then((m) => {
      if (gone) return
      const s = show.current = m.theTable()
      s.stage.still = prefersStill()
      s.onAway = setAway
      s.onTags = (next) => setTags((old) => (old.length === next.length && old.every((t, i) => t.id === next[i].id && Math.abs(t.x - next[i].x) + Math.abs(t.y - next[i].y) < 0.6) ? old : next))
      s.mount(host)
      ready.current(s, m.pictureOf)
      setState('ready')
      void m.takePictures([...TRAY_BY_ID.keys()], () => ready.current(s, m.pictureOf), () => !gone)
    }).catch(() => { if (!gone) setState('failed') })
    return () => {
      gone = true
      show.current?.unmount(host)
      show.current = null
      ready.current(null, null)
    }
  }, [])

  return (
    <div className={`table-stage is-${state}${tall ? ' is-tall' : ''}`}>
      <div
        ref={hostRef} className="table-stage__view" role="img" aria-label={label} tabIndex={state === 'ready' ? 0 : -1}
        onKeyDown={(e) => {
          const turn = KEYS[e.key], stage = show.current?.stage
          if (turn) stage?.turn(turn[0], turn[1])
          else if (e.key === '+' || e.key === '=') stage?.zoom(0.85)
          else if (e.key === '-') stage?.zoom(1.18)
          else return
          e.preventDefault()
        }}
      />
      {tags.map((t) => <span key={t.id} className="table-stage__tag" aria-hidden="true" style={{ left: t.x, top: t.y }}>{TRAY_BY_ID.get(t.id)!.name}</span>)}
      {state === 'loading' && <p className="pose-stage__wait" role="status"><span aria-hidden="true" /> กำลังปูโต๊ะ…</p>}
      {state === 'failed' && <p className="pose-stage__wait" role="status">เครื่องนี้เปิดภาพ 3 มิติไม่ได้ ดูรายการเครื่องมือด้านล่างได้ตามปกติ</p>}
      {state === 'ready' && away && <button type="button" className="knot-stage__home" onClick={() => show.current?.stage.home()} aria-label="กลับไปมุมเดิม"><Icon name="rotate" size={18} /></button>}
      {children}
    </div>
  )
}
