import { useCallback, useEffect, useRef, useState } from 'react'
import type { HandwritingPoint, HandwritingStroke, HandwritingTool } from '../types/case'
import type { ReactNode } from 'react'
import {
  DEFAULT_HIGHLIGHTER_COLOR,
  HANDWRITING_PEN_COLORS,
  prefersStylusOnlyInput,
} from '../utils/handwriting'

interface HandwritingPadProps {
  strokes: HandwritingStroke[]
  onChange: (strokes: HandwritingStroke[]) => void
  isActive: boolean
  stylusOnly?: boolean
  children: ReactNode
}

interface ActiveStroke {
  pointerId: number
  pointerType: string
  stroke: HandwritingStroke
}

interface HandwritingCanvasProps {
  strokes: HandwritingStroke[]
  onChange: (strokes: HandwritingStroke[]) => void
  isActive: boolean
  tool: HandwritingTool
  color: string
  strokeWidth: number
  stylusOnly?: boolean
  surfaceClassName?: string
  children: ReactNode
}

interface HandwritingToolbarProps {
  tool: HandwritingTool
  color: string
  strokeWidth: number
  stylusOnly: boolean
  strokeCount: number
  onToolChange: (tool: HandwritingTool) => void
  onColorChange: (color: string) => void
  onStrokeWidthChange: (width: number) => void
  onStylusOnlyChange: (stylusOnly: boolean) => void
  onUndo: () => void
  onRedo: () => void
  redoCount: number
  onClear: () => void
}

function drawStroke(
  context: CanvasRenderingContext2D,
  stroke: HandwritingStroke,
  width: number,
  height: number,
) {
  const firstPoint = stroke.points[0]
  if (!firstPoint) return

  context.save()
  context.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over'
  context.globalAlpha = stroke.tool === 'highlighter' ? 0.3 : 1
  context.strokeStyle = stroke.color
  context.fillStyle = stroke.color
  context.lineCap = 'round'
  context.lineJoin = 'round'

  if (stroke.points.length === 1) {
    const pressure = stroke.tool === 'pen' ? stroke.points[0].pressure ?? 1 : 1
    context.lineWidth = stroke.width * width * pressure
    context.beginPath()
    context.arc(
      firstPoint.x * width,
      firstPoint.y * height,
      Math.max(0.5, context.lineWidth / 2),
      0,
      Math.PI * 2,
    )
    context.fill()
  } else if (
    stroke.tool !== 'pen' ||
    !stroke.points.some((point) => point.pressure !== undefined)
  ) {
    context.lineWidth = stroke.width * width
    context.beginPath()
    context.moveTo(firstPoint.x * width, firstPoint.y * height)
    for (let index = 1; index < stroke.points.length; index += 1) {
      const point = stroke.points[index]
      if (point) context.lineTo(point.x * width, point.y * height)
    }
    context.stroke()
  } else {
    for (let index = 1; index < stroke.points.length; index += 1) {
      const point = stroke.points[index]
      const previousPoint = stroke.points[index - 1]
      if (!point || !previousPoint) continue
      const pressure = ((previousPoint.pressure ?? 1) + (point.pressure ?? 1)) / 2
      context.lineWidth = Math.max(0.5, stroke.width * width * pressure)
      context.beginPath()
      context.moveTo(previousPoint.x * width, previousPoint.y * height)
      context.lineTo(point.x * width, point.y * height)
      context.stroke()
    }
  }
  context.restore()
}

function getPoint(event: React.PointerEvent<HTMLCanvasElement>): HandwritingPoint {
  const rect = event.currentTarget.getBoundingClientRect()
  return {
    x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
    y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    ...(event.pointerType === 'pen' ? { pressure: Math.max(0.15, event.pressure) } : {}),
  }
}

export function HandwritingCanvas({
  strokes,
  onChange,
  isActive,
  tool,
  color,
  strokeWidth,
  stylusOnly = false,
  surfaceClassName = '',
  children,
}: HandwritingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const activeStrokeRef = useRef<ActiveStroke | null>(null)
  const [canvasError, setCanvasError] = useState(false)

  const redraw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return

    const pixelRatio = window.devicePixelRatio || 1
    const pixelWidth = Math.round(width * pixelRatio)
    const pixelHeight = Math.round(height * pixelRatio)
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }

    const context = canvas.getContext('2d')
    if (!context) {
      setCanvasError(true)
      return
    }
    setCanvasError(false)
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    context.clearRect(0, 0, width, height)
    strokes.forEach((stroke) => drawStroke(context, stroke, width, height))
  }, [strokes])

  useEffect(() => {
    redraw()
    const canvas = canvasRef.current
    if (!canvas) return
    const observer = new ResizeObserver(redraw)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [isActive, redraw])

  // Fingers keep native scroll + pinch-zoom (CSS touch-action), while pen strokes must not
  // scroll the page. iPadOS also cancels Apple Pencil strokes (pointercancel) unless the
  // touch events are prevented, so block them for stylus touches and for in-progress strokes.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !isActive) return
    const onTouch = (event: TouchEvent) => {
      const touches = Array.from(event.touches)
      const isStylus = touches.some((touch) => (touch as Touch & { touchType?: string }).touchType === 'stylus')
      if (isStylus) {
        if (event.cancelable) event.preventDefault()
        return
      }
      const active = activeStrokeRef.current
      if (!active) return
      if (touches.length > 1 && active.pointerType !== 'pen') {
        // A second finger means pinch-zoom: drop the accidental stroke and let the browser zoom
        activeStrokeRef.current = null
        redraw()
        return
      }
      if (event.cancelable) event.preventDefault()
    }
    canvas.addEventListener('touchstart', onTouch, { passive: false })
    canvas.addEventListener('touchmove', onTouch, { passive: false })
    return () => {
      canvas.removeEventListener('touchstart', onTouch)
      canvas.removeEventListener('touchmove', onTouch)
    }
  }, [isActive, redraw])

  // When a pen hovers or touches down, switch off native panning for this surface (Chromium
  // reads touch-action at contact time); restore it once the pen leaves.
  const handlePointerOver = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === 'pen') event.currentTarget.style.touchAction = 'none'
  }
  const handlePointerLeave = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === 'pen' && !activeStrokeRef.current) event.currentTarget.style.touchAction = ''
  }

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    // In pen-only mode, fingers pass through: they scroll / pinch-zoom (and reach the image viewer)
    if (stylusOnly && event.pointerType !== 'pen') return
    if (activeStrokeRef.current || (!event.isPrimary && event.pointerType !== 'pen')) return
    if (event.pointerType === 'pen') event.currentTarget.style.touchAction = 'none'
    event.preventDefault()
    event.stopPropagation()

    const point = getPoint(event)
    const nextStroke: HandwritingStroke = {
      tool,
      color,
      width: tool === 'eraser' ? 0.03 : strokeWidth / 1000,
      points: [point],
    }
    const canvas = event.currentTarget
    const context = canvas.getContext('2d')
    if (!context) {
      setCanvasError(true)
      return
    }

    activeStrokeRef.current = { pointerId: event.pointerId, pointerType: event.pointerType, stroke: nextStroke }
    canvas.setPointerCapture(event.pointerId)
    drawStroke(context, nextStroke, canvas.clientWidth, canvas.clientHeight)
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const active = activeStrokeRef.current
    if (!active || active.pointerId !== event.pointerId) return
    event.preventDefault()
    event.stopPropagation()

    const canvas = event.currentTarget
    const context = canvas.getContext('2d')
    if (!context) {
      setCanvasError(true)
      return
    }
    // Fast pencil movement is batched into one event; use every sample for smooth lines
    const native = event.nativeEvent
    const samples = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : []
    const rect = canvas.getBoundingClientRect()
    const sources = samples.length > 0 ? samples : [native]
    const points = active.stroke.points

    for (const sample of sources) {
      const lastPoint = points[points.length - 1]
      if (!lastPoint) return
      const nextPoint: HandwritingPoint = {
        x: Math.min(1, Math.max(0, (sample.clientX - rect.left) / rect.width)),
        y: Math.min(1, Math.max(0, (sample.clientY - rect.top) / rect.height)),
        ...(event.pointerType === 'pen' ? { pressure: Math.max(0.15, sample.pressure) } : {}),
      }
      const distance = Math.hypot(
        (nextPoint.x - lastPoint.x) * rect.width,
        (nextPoint.y - lastPoint.y) * rect.height,
      )
      if (distance < 1) continue
      points.push(nextPoint)
      drawStroke(context, { ...active.stroke, points: [lastPoint, nextPoint] }, canvas.clientWidth, canvas.clientHeight)
    }
  }

  const finishStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const active = activeStrokeRef.current
    if (!active || active.pointerId !== event.pointerId) return
    event.preventDefault()
    event.stopPropagation()
    activeStrokeRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    // A cancelled finger stroke is usually the start of a pinch/scroll: discard it
    if (event.type === 'pointercancel' && active.pointerType !== 'pen') {
      redraw()
      return
    }
    onChange([...strokes, active.stroke])
  }

  return (
    <>
      <div className={`handwriting-pad__surface ${surfaceClassName}`}>
        {children}
        {(isActive || strokes.length > 0) && (
          <canvas
            ref={canvasRef}
            className={`handwriting-pad__canvas${isActive ? ' is-active' : ''}${stylusOnly ? ' is-stylus-only' : ''}`}
            aria-label={isActive
              ? stylusOnly ? 'เขียนบันทึกด้วยปากกาสไตลัส' : 'เขียนบันทึกด้วย Apple Pencil หรือสัมผัส'
              : 'บันทึกลายมือ'}
            aria-hidden={!isActive}
            tabIndex={isActive ? 0 : -1}
            onPointerOver={isActive ? handlePointerOver : undefined}
            onPointerLeave={isActive ? handlePointerLeave : undefined}
            onPointerDown={isActive ? handlePointerDown : undefined}
            onPointerMove={isActive ? handlePointerMove : undefined}
            onPointerUp={isActive ? finishStroke : undefined}
            onPointerCancel={isActive ? finishStroke : undefined}
          />
        )}
      </div>
      {canvasError && isActive && (
        <p className="handwriting-pad__error" role="alert">
          อุปกรณ์นี้ไม่สามารถเปิดพื้นที่เขียนได้
        </p>
      )}
    </>
  )
}

export function HandwritingToolbar({
  tool,
  color,
  strokeWidth,
  stylusOnly,
  strokeCount,
  onToolChange,
  onColorChange,
  onStrokeWidthChange,
  onStylusOnlyChange,
  onUndo,
  onRedo,
  redoCount,
  onClear,
}: HandwritingToolbarProps) {
  return (
    <div className="handwriting-pad__toolbar" role="toolbar" aria-label="เครื่องมือเขียนบันทึก">
      <button
        type="button"
        className={tool === 'pen' ? 'is-active' : ''}
        aria-pressed={tool === 'pen'}
        onClick={() => onToolChange('pen')}
      >
        ✎ ปากกา
      </button>
      <button
        type="button"
        className={tool === 'highlighter' ? 'is-active' : ''}
        aria-pressed={tool === 'highlighter'}
        onClick={() => onToolChange('highlighter')}
      >
        🖍 ไฮไลท์
      </button>
      <div className="handwriting-pad__colors" role="group" aria-label="สีปากกา">
        {HANDWRITING_PEN_COLORS.map((penColor) => (
          <button
            key={penColor.color}
            type="button"
            className={`handwriting-pad__color${color === penColor.color ? ' is-active' : ''}`}
            style={{ '--pen-color': penColor.color } as React.CSSProperties}
            aria-label={`สี${penColor.label}`}
            aria-pressed={color === penColor.color}
            onClick={() => onColorChange(penColor.color)}
          />
        ))}
      </div>
      <button
        type="button"
        className={stylusOnly ? 'is-active' : ''}
        aria-pressed={stylusOnly}
        onClick={() => onStylusOnlyChange(!stylusOnly)}
      >
        {stylusOnly ? '✎ ปากกาเท่านั้น' : '✋ ปากกา/สัมผัส'}
      </button>
      {tool !== 'eraser' && (
        <label className="handwriting-pad__size">
          <span>{tool === 'highlighter' ? 'ขนาดไฮไลท์' : 'ความหนาปากกา'}</span>
          <input
            type="range"
            min={tool === 'highlighter' ? 8 : 1}
            max={tool === 'highlighter' ? 48 : 16}
            step="1"
            value={strokeWidth}
            onChange={(event) => onStrokeWidthChange(Number(event.target.value))}
            aria-label={tool === 'highlighter' ? 'ขนาดไฮไลท์' : 'ความหนาปากกา'}
          />
          <output>{strokeWidth}px</output>
        </label>
      )}
      <button
        type="button"
        className={tool === 'eraser' ? 'is-active' : ''}
        aria-pressed={tool === 'eraser'}
        onClick={() => onToolChange('eraser')}
      >
        ▱ ยางลบ
      </button>
      <button
        type="button"
        onClick={onUndo}
        disabled={strokeCount === 0}
        aria-label="เลิกทำ"
      >
        ↶ เลิกทำ
      </button>
      <button
        type="button"
        onClick={onRedo}
        disabled={redoCount === 0}
        aria-label="ทำซ้ำ"
      >
        ↷ ทำซ้ำ
      </button>
      <button
        type="button"
        onClick={onClear}
        disabled={strokeCount === 0}
      >
        ล้างทั้งหมด
      </button>
      <span className="handwriting-pad__autosave">บันทึกอัตโนมัติ</span>
    </div>
  )
}

export function HandwritingPad({ strokes, onChange, isActive, stylusOnly = false, children }: HandwritingPadProps) {
  const [tool, setTool] = useState<HandwritingTool>('pen')
  const [penOnly, setPenOnly] = useState(() => stylusOnly || prefersStylusOnlyInput())
  const [penColor, setPenColor] = useState(HANDWRITING_PEN_COLORS[0].color)
  const [highlighterColor, setHighlighterColor] = useState(DEFAULT_HIGHLIGHTER_COLOR)
  const [penWidth, setPenWidth] = useState(4)
  const [highlighterWidth, setHighlighterWidth] = useState(25)
  const redoHistory = useRef<HandwritingStroke[]>([])
  const color = tool === 'highlighter' ? highlighterColor : penColor
  const strokeWidth = tool === 'highlighter' ? highlighterWidth : penWidth
  const updateStrokes = (nextStrokes: HandwritingStroke[]) => {
    redoHistory.current = []
    onChange(nextStrokes)
  }
  const undo = () => {
    const lastStroke = strokes[strokes.length - 1]
    if (!lastStroke) return
    redoHistory.current.push(lastStroke)
    onChange(strokes.slice(0, -1))
  }
  const redo = () => {
    const nextStroke = redoHistory.current.pop()
    if (nextStroke) onChange([...strokes, nextStroke])
  }

  const clearAll = () => {
    if (strokes.length === 0 || !window.confirm('ล้างบันทึกลายมือทั้งหมดในหัวข้อนี้หรือไม่?')) return
    redoHistory.current = []
    onChange([])
  }

  return (
    <div className="handwriting-pad">
      {isActive && (
        <HandwritingToolbar
          tool={tool}
          color={color}
          strokeWidth={strokeWidth}
          stylusOnly={penOnly}
          strokeCount={strokes.length}
          onToolChange={setTool}
          onColorChange={(nextColor) => tool === 'highlighter'
            ? setHighlighterColor(nextColor)
            : setPenColor(nextColor)}
          onStrokeWidthChange={(nextWidth) => tool === 'highlighter'
            ? setHighlighterWidth(nextWidth)
            : setPenWidth(nextWidth)}
          onStylusOnlyChange={setPenOnly}
          onUndo={undo}
          onRedo={redo}
          redoCount={redoHistory.current.length}
          onClear={clearAll}
        />
      )}
      <HandwritingCanvas
        strokes={strokes}
        onChange={updateStrokes}
        isActive={isActive}
        tool={tool}
        color={color}
        strokeWidth={strokeWidth}
        stylusOnly={penOnly}
      >
        {children}
      </HandwritingCanvas>
      {isActive && (
        <p className="handwriting-pad__hint">
          {penOnly
            ? 'เขียนด้วยปากกา · ใช้นิ้วเลื่อนหน้าและถ่างสองนิ้วเพื่อซูมได้'
            : 'เขียนด้วยปากกาหรือนิ้ว · ถ่างสองนิ้วเพื่อซูม'}
        </p>
      )}
    </div>
  )
}
