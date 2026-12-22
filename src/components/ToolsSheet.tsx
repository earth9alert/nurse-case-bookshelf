import { useEffect, useRef } from 'react'
import { Icon } from './Icon'
import { ToolGrid } from './ToolGrid'
import { HOME_TOOLS, MORE_TOOLS, type ToolId } from '../data/tools'

const ALL_TOOLS = [...HOME_TOOLS, ...MORE_TOOLS]

/** Every tool, one tap from any page (the last tab of the phone's bottom bar) */
export function ToolsSheet({ onOpen, onClose }: { onOpen: (id: ToolId) => void; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const before = document.activeElement
    closeRef.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Only close the sheet: the app's own Escape would leave the page
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      if (before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }, [onClose])

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet tools-sheet" role="dialog" aria-modal="true" aria-labelledby="tools-sheet-title" onClick={(e) => e.stopPropagation()}>
        <header className="sheet__header">
          <h2 id="tools-sheet-title">เครื่องมือ</h2>
          <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="ปิด"><Icon name="x" size={20} /></button>
        </header>
        <ToolGrid tools={ALL_TOOLS} onOpen={onOpen} />
      </div>
    </div>
  )
}
