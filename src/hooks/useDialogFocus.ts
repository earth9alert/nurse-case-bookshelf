import { useEffect, type RefObject } from 'react'

const STOPS = 'button, a[href], input, select, textarea, summary, [tabindex]'

/**
 * Keeps Tab going round inside an open dialog, and puts the focus back where it was when the
 * dialog closes. `backTo` can name a better place than the control that opened it; pass one
 * function that stays the same between renders.
 */
export function useDialogFocus(
  ref: RefObject<HTMLElement | null>,
  backTo?: (opener: Element, dialog: HTMLElement) => HTMLElement | null,
) {
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const opener = document.activeElement

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const stops = [...dialog.querySelectorAll<HTMLElement>(STOPS)]
        .filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length > 0)
      const at = stops.indexOf(document.activeElement as HTMLElement)
      const end = e.shiftKey ? 0 : stops.length - 1
      if (at !== -1 && at !== end) return
      e.preventDefault()
      stops.at(e.shiftKey ? -1 : 0)?.focus()
    }
    window.addEventListener('keydown', onKey, true)

    return () => {
      window.removeEventListener('keydown', onKey, true)
      const back = (opener && backTo?.(opener, dialog)) ?? opener
      if (back instanceof HTMLElement) back.focus({ preventScroll: true })
    }
  }, [ref, backTo])
}
