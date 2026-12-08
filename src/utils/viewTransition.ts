import { flushSync } from 'react-dom'

/** forward = going deeper (slide in from the right), back = returning, fade = same level */
export type NavDirection = 'forward' | 'back' | 'fade'

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

/**
 * Apply a React state change with a smooth animated transition between the old and new
 * screen (View Transitions API: Safari/iPadOS 18+, Chrome). Browsers without it, or
 * people who asked for reduced motion, get the change immediately.
 * `afterUpdate` runs once the new screen is rendered (e.g. to restore where it was scrolled to).
 */
export function runViewTransition(update: () => void, direction: NavDirection = 'fade', afterUpdate?: () => void): void {
  if (
    typeof document.startViewTransition !== 'function' ||
    prefersReducedMotion() ||
    document.visibilityState !== 'visible'
  ) {
    if (afterUpdate) {
      flushSync(update)
      afterUpdate()
    } else update()
    return
  }
  const root = document.documentElement
  root.dataset.nav = direction
  const transition = document.startViewTransition(() => {
    flushSync(update)
    // Runs on the new screen before it is captured, e.g. to restore its scroll position
    afterUpdate?.()
  })
  // A transition started while another runs skips the first one (its update still applies);
  // that rejects these promises, which is expected and not an error.
  transition.ready.catch(() => {})
  transition.updateCallbackDone.catch(() => {})
  transition.finished
    .catch(() => {})
    .finally(() => {
      if (root.dataset.nav === direction) delete root.dataset.nav
    })
}
