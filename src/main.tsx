import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { AccountApp } from './AccountApp.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { PinGate } from './components/PinLock.tsx'
import { AuthGate } from './components/AuthGate.tsx'
import { registerSW } from 'virtual:pwa-register'

// Global error handler for uncaught errors and rejections
window.addEventListener('error', (event) => {
  console.error('[Global Error]', event.error)
  // Suppress btoa encoding errors
  if (event.error?.message?.includes('btoa')) {
    event.preventDefault()
  }
})

window.addEventListener('unhandledrejection', (event) => {
  console.error('[Unhandled Rejection]', event.reason)
  if (event.reason?.message?.includes('btoa')) {
    event.preventDefault()
  }
})

// Service worker: an installed PWA (e.g. on iPad) can stay open for days and would keep
// showing the old version. Check for a new deploy whenever the app comes back to the
// foreground. A new version reloads the page, so only apply it when that loses nothing:
// never while a case or room is open in an editor with unsaved typing.
let updateReady = false
const isSafeToReload = () => !document.querySelector('.editor-overlay, .category-editor, .sheet-overlay')
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    updateReady = true
    applyUpdateIfSafe()
  },
  onRegisteredSW(_url, registration) {
    if (!registration) return
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        registration.update().catch(() => {})
      }
      applyUpdateIfSafe()
    })
  },
})

function applyUpdateIfSafe() {
  if (updateReady && isSafeToReload()) {
    updateReady = false
    void updateSW(true)
  }
}

// Also apply a waiting update as soon as the editor closes (cheap: returns at once
// unless an update is actually waiting)
new MutationObserver(() => {
  if (updateReady) applyUpdateIfSafe()
}).observe(document.getElementById('root') ?? document.body, { childList: true, subtree: true })

const rootEl = document.getElementById('root')
if (!rootEl) throw new Error('Root element #root not found in DOM')

createRoot(rootEl).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthGate>
        <PinGate>
          <AccountApp />
        </PinGate>
      </AuthGate>
    </ErrorBoundary>
  </StrictMode>,
)
