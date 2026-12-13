import { useCallback, useEffect, useRef, useState } from 'react'
import type { AnatomyImage } from '../types/case'
import { Icon } from './Icon'
import { CloudImg } from './CloudImg'

interface AnatomyGalleryProps {
  images: AnatomyImage[]
  title?: string
}

interface PointerPosition {
  x: number
  y: number
}

interface PinchStart {
  distance: number
  zoom: number
  pan: PointerPosition
  midpoint: PointerPosition
}

export function AnatomyGallery({ images, title }: AnatomyGalleryProps) {
  const [lightbox, setLightbox] = useState<AnatomyImage | null>(null)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null)
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 })
  const pointerStart = useRef<{ pointerId: number; x: number; y: number } | null>(null)
  const activePointers = useRef(new Map<number, PointerPosition>())
  const pinchStart = useRef<PinchStart | null>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  /** Where a one-finger swipe started (only used at 100% zoom, to flip between images) */
  const swipeStart = useRef<{ pointerId: number; x: number; y: number } | null>(null)

  const openLightbox = (image: AnatomyImage) => {
    setLightbox(image)
    setZoom(1)
    setPan({ x: 0, y: 0 })
    setNaturalSize(null)
  }

  const closeLightbox = useCallback(() => {
    setLightbox(null)
    setZoom(1)
    setPan({ x: 0, y: 0 })
    setNaturalSize(null)
    pointerStart.current = null
    activePointers.current.clear()
    pinchStart.current = null
    setDragging(false)
  }, [])

  const currentIndex = lightbox ? images.findIndex((img) => img.id === lightbox.id) : -1
  const showImageAt = useCallback((index: number) => {
    const next = images[index]
    if (!next) return
    setLightbox(next)
    setZoom(1)
    setPan({ x: 0, y: 0 })
    setNaturalSize(null)
  }, [images])

  /** Keep the zoomed image covering the frame: it cannot be dragged away off screen */
  const limitPan = useCallback((p: PointerPosition, z: number): PointerPosition => {
    const viewport = viewportRef.current
    const layer = viewport?.firstElementChild as HTMLElement | null
    if (!viewport || !layer || z <= 1) return { x: 0, y: 0 }
    const maxX = Math.max(0, (layer.offsetWidth * z - viewport.clientWidth) / 2)
    const maxY = Math.max(0, (layer.offsetHeight * z - viewport.clientHeight) / 2)
    return { x: Math.min(maxX, Math.max(-maxX, p.x)), y: Math.min(maxY, Math.max(-maxY, p.y)) }
  }, [])

  /** Zoom to `next`, keeping the point `at` (from the frame's middle, in px) where it is */
  const zoomTo = useCallback((next: number, at: PointerPosition = { x: 0, y: 0 }) => {
    const z = Math.min(3, Math.max(1, next))
    setZoom(z)
    setPan(limitPan({ x: at.x - ((at.x - pan.x) * z) / zoom, y: at.y - ((at.y - pan.y) * z) / zoom }, z))
  }, [limitPan, pan, zoom])

  const changeZoom = useCallback((amount: number) => {
    zoomTo(Number((zoom + amount).toFixed(2)))
  }, [zoom, zoomTo])

  const resetZoom = () => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }

  const beginPinch = () => {
    const [first, second] = [...activePointers.current.values()]
    if (!first || !second) return
    pinchStart.current = {
      distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
      zoom,
      pan,
      midpoint: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    }
    pointerStart.current = null
    setDragging(true)
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // While writing on the image, the pen draws; fingers may still pan/pinch in pen-only mode
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    e.currentTarget.setPointerCapture(e.pointerId)
    if (activePointers.current.size >= 2) {
      if (!pinchStart.current) beginPinch()
      return
    }
    if (zoom > 1) {
      pointerStart.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY }
      setDragging(true)
    } else {
      swipeStart.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY }
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pointers = activePointers.current
    if (!pointers.has(e.pointerId)) return
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

    const pinch = pinchStart.current
    if (pinch && pointers.size >= 2) {
      const [first, second] = [...pointers.values()]
      if (!first || !second) return
      const distance = Math.hypot(second.x - first.x, second.y - first.y)
      const nextZoom = Math.min(3, Math.max(1, (pinch.zoom * distance) / pinch.distance))
      setZoom(nextZoom)
      if (nextZoom === 1) {
        setPan({ x: 0, y: 0 })
        return
      }

      const viewport = viewportRef.current?.getBoundingClientRect()
      if (!viewport) return
      const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }
      const centerX = viewport.left + viewport.width / 2
      const centerY = viewport.top + viewport.height / 2
      setPan(limitPan({
        x: midpoint.x - centerX - ((pinch.midpoint.x - centerX - pinch.pan.x) / pinch.zoom) * nextZoom,
        y: midpoint.y - centerY - ((pinch.midpoint.y - centerY - pinch.pan.y) / pinch.zoom) * nextZoom,
      }, nextZoom))
      return
    }

    const start = pointerStart.current
    if (!start || start.pointerId !== e.pointerId) return
    setPan((current) => limitPan({
      x: current.x + e.clientX - start.x,
      y: current.y + e.clientY - start.y,
    }, zoom))
    pointerStart.current = { ...start, x: e.clientX, y: e.clientY }
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    // A horizontal swipe at normal size flips to the neighbouring image
    const swipe = swipeStart.current
    swipeStart.current = null
    if (swipe && swipe.pointerId === e.pointerId && zoom === 1 && activePointers.current.size === 1) {
      const dx = e.clientX - swipe.x
      const dy = e.clientY - swipe.y
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        showImageAt(currentIndex + (dx < 0 ? 1 : -1))
      }
    }
    activePointers.current.delete(e.pointerId)
    pinchStart.current = null
    pointerStart.current = null

    if (activePointers.current.size >= 2) {
      beginPinch()
      return
    }
    if (activePointers.current.size === 1 && zoom > 1) {
      const [pointerId, position] = [...activePointers.current.entries()][0] ?? []
      if (pointerId !== undefined && position) {
        pointerStart.current = { pointerId, ...position }
        setDragging(true)
        return
      }
    }
    setDragging(false)
  }

  // The wheel (and trackpad pinch) zooms by how far it turned, around the pointer
  const handleWheel = useCallback((e: WheelEvent) => {
    e.preventDefault()
    const viewport = viewportRef.current?.getBoundingClientRect()
    if (!viewport) return
    const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1)
    zoomTo(zoom * Math.exp(-Math.max(-240, Math.min(240, px)) * 0.0022), {
      x: e.clientX - viewport.left - viewport.width / 2,
      y: e.clientY - viewport.top - viewport.height / 2,
    })
  }, [zoom, zoomTo])

  useEffect(() => {
    if (!lightbox) return
    const viewport = viewportRef.current
    if (!viewport) return
    viewport.addEventListener('wheel', handleWheel, { passive: false })
    return () => viewport.removeEventListener('wheel', handleWheel)
  }, [lightbox, handleWheel])

  useEffect(() => {
    if (!lightbox) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox()
      if (e.key === 'ArrowRight') showImageAt(currentIndex + 1)
      if (e.key === 'ArrowLeft') showImageAt(currentIndex - 1)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [lightbox, closeLightbox, showImageAt, currentIndex])

  useEffect(() => {
    if (!lightbox) return
    const viewport = viewportRef.current
    if (!viewport) return
    const updateSize = () => setViewportSize({
      width: viewport.clientWidth,
      height: viewport.clientHeight,
    })
    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [lightbox])

  const imageScale = naturalSize && viewportSize.width > 0 && viewportSize.height > 0
    ? Math.min(viewportSize.width / naturalSize.width, viewportSize.height / naturalSize.height)
    : 1
  const fittedSize = naturalSize && viewportSize.width > 0 && viewportSize.height > 0
    ? { width: naturalSize.width * imageScale, height: naturalSize.height * imageScale }
    : null


  if (images.length === 0) return null

  return (
    <>
      <div className="anatomy-gallery">
        {title && <h3>{title}</h3>}
        <div className="anatomy-gallery__grid">
          {images.map((img) => (
            <button
              key={img.id}
              type="button"
              className="anatomy-gallery__item"
              onClick={() => openLightbox(img)}
              aria-label={img.caption ? `ดูรูป: ${img.caption}` : 'ดูรูป anatomy ขนาดใหญ่'}
            >
              <CloudImg src={img.imageUrl} alt={img.caption || 'รูป anatomy'} loading="lazy" />
              <span className="anatomy-gallery__zoom" aria-hidden="true"><Icon name="search" size={16} /></span>
              {img.caption && <span className="anatomy-gallery__caption">{img.caption}</span>}
            </button>
          ))}
        </div>
      </div>

      {lightbox && (
        <div
          className="anatomy-lightbox"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lightbox-caption"
          onClick={closeLightbox}
        >
          <button
            type="button"
            className="anatomy-lightbox__close"
            onClick={closeLightbox}
            aria-label="ปิด"
          >
            <Icon name="x" size={22} />
          </button>
          {images.length > 1 && (
            <>
              <button
                type="button"
                className="anatomy-lightbox__nav anatomy-lightbox__nav--prev"
                onClick={(e) => { e.stopPropagation(); showImageAt(currentIndex - 1) }}
                disabled={currentIndex <= 0}
                aria-label="รูปก่อนหน้า"
              >
                <Icon name="arrowLeft" size={22} />
              </button>
              <button
                type="button"
                className="anatomy-lightbox__nav anatomy-lightbox__nav--next"
                onClick={(e) => { e.stopPropagation(); showImageAt(currentIndex + 1) }}
                disabled={currentIndex >= images.length - 1}
                aria-label="รูปถัดไป"
              >
                <Icon name="arrowRight" size={22} />
              </button>
            </>
          )}
          <figure onClick={(e) => e.stopPropagation()}>
            <div
              ref={viewportRef}
              className={`anatomy-lightbox__viewport${zoom > 1 ? ' is-zoomed' : ''}${dragging ? ' is-dragging' : ''}`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              <div
                className="anatomy-lightbox__image-layer"
                style={{
                  width: fittedSize?.width ?? '100%',
                  height: fittedSize?.height ?? '100%',
                  // Moved only by transform, so the GPU does it without laying the page out again
                  left: '50%',
                  top: '50%',
                  transform: `translate(${pan.x}px, ${pan.y}px) translate(-50%, -50%) scale(${zoom})`,
                }}
              >
                                <CloudImg
                  className="anatomy-lightbox__image"
                  src={lightbox.imageUrl}
                  alt={lightbox.caption || 'รูป anatomy'}
                  draggable={false}
                  onLoad={(event) => {
                    setNaturalSize({
                      width: event.currentTarget.naturalWidth,
                      height: event.currentTarget.naturalHeight,
                    })
                  }}
                />
              </div>
            </div>
            <div className="anatomy-lightbox__zoom-controls" role="group" aria-label="ควบคุมการซูมรูปภาพ">
              <button
                type="button"
                onClick={() => changeZoom(-0.25)}
                disabled={zoom === 1}
                aria-label="ย่อรูปภาพ"
              >
                −
              </button>
              <output aria-live="polite" aria-label="ระดับการซูม">
                {Math.round(zoom * 100)}%
              </output>
              <button
                type="button"
                onClick={() => changeZoom(0.25)}
                disabled={zoom === 3}
                aria-label="ขยายรูปภาพ"
              >
                +
              </button>
              <button
                type="button"
                className="anatomy-lightbox__reset"
                onClick={resetZoom}
                disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
              >
                พอดีจอ
              </button>
              {images.length > 1 && (
                <span className="anatomy-lightbox__counter" aria-live="polite">
                  {currentIndex + 1} / {images.length}
                </span>
              )}
            </div>
            {lightbox.caption && (
              <figcaption id="lightbox-caption">{lightbox.caption}</figcaption>
            )}
          </figure>
        </div>
      )}
    </>
  )
}
