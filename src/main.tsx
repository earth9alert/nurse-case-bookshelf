import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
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
// foreground; with registerType 'autoUpdate' the new version then loads by itself.
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        registration.update().catch(() => {})
      }
    })
  },
})

const rootEl = document.getElementById('root')
if (!rootEl) throw new Error('Root element #root not found in DOM')

createRoot(rootEl).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
