import { useEffect } from 'react'

export interface ToastState {
  id: number
  message: string
  tone?: 'info' | 'success' | 'error'
  actionLabel?: string
  onAction?: () => void
  duration?: number
}

interface ToastProps {
  toast: ToastState | null
  onDismiss: () => void
}

export function Toast({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(onDismiss, toast.duration ?? 3500)
    return () => clearTimeout(timer)
  }, [toast, onDismiss])

  if (!toast) return null

  return (
    <div className="toast-region" role="status" aria-live="polite">
      <div key={toast.id} className={`toast toast--${toast.tone ?? 'info'}`}>
        <span className="toast__message">{toast.message}</span>
        {toast.actionLabel && toast.onAction && (
          <button
            type="button"
            className="toast__action"
            onClick={() => {
              toast.onAction?.()
              onDismiss()
            }}
          >
            {toast.actionLabel}
          </button>
        )}
        <button type="button" className="toast__close" onClick={onDismiss} aria-label="ปิดการแจ้งเตือน">
          ✕
        </button>
      </div>
    </div>
  )
}
