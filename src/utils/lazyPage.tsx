import { lazy, useState, type ComponentType } from 'react'

export interface LazyPage<P extends object> {
  (props: P): React.JSX.Element
  /** Fetch the page's code now (shared with the first render; safe to call often) */
  preload: () => Promise<unknown>
}

/**
 * A page whose code loads on demand, like React.lazy, that can also be fetched ahead of time.
 * React.lazy suspends on its first render even when the code is already here, and React then keeps
 * the loading screen up for at least 300 ms. Once preloaded, this renders the page at once (and a
 * page change's animation shows the page itself instead of the loading screen).
 */
export function lazyPage<P extends object>(load: () => Promise<ComponentType<P>>): LazyPage<P> {
  let loaded: ComponentType<P> | null = null
  let loading: Promise<ComponentType<P>> | null = null
  const preload = () => {
    if (!loading) {
      loading = load().then((C) => (loaded = C))
      // A failed download (e.g. offline before the service worker had it) is tried again later
      loading.catch(() => { loading = null })
    }
    return loading
  }
  const Lazy = lazy(() => preload().then((C) => ({ default: C })))

  function Page(props: P) {
    // Chosen once per mount: switching from Lazy to the loaded component later would remount it
    const [Component] = useState<ComponentType<P>>(() => loaded ?? Lazy)
    return <Component {...props} />
  }
  return Object.assign(Page, { preload })
}

/**
 * Fetch these pages' code one at a time in idle moments, so opening a page never waits for it.
 * The service worker already keeps the files on the device, so this costs no extra data after
 * the first visit. Returns a function that stops the remaining fetches.
 */
export function preloadWhenIdle(pages: { preload: () => Promise<unknown> }[], delayMs = 600): () => void {
  let stopped = false
  let timer = 0
  const queue = [...pages]
  const idle = (fn: () => void) => {
    // Safari before 18.4 has no requestIdleCallback
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(fn, { timeout: 1500 })
    else timer = window.setTimeout(fn, 120)
  }
  const next = () => {
    const page = queue.shift()
    if (stopped || !page) return
    page.preload().catch(() => {}).finally(() => idle(next))
  }
  timer = window.setTimeout(() => idle(next), delayMs)
  return () => {
    stopped = true
    window.clearTimeout(timer)
  }
}
