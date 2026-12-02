import { useEffect } from 'react'
import { Icon } from './Icon'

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
      <div
        key={toast.id}
        className={`toast toast--${toast.tone ?? 'info'}`}
        style={{ '--toast-duration': `${toast.duration ?? 3500}ms` } as React.CSSProperties}
      >
        <span className="toast__icon" aria-hidden="true">
          <Icon name={toast.tone === 'success' ? 'check' : toast.tone === 'error' ? 'alert' : toast.actionLabel ? 'trash' : 'sparkle'} size={18} />
        </span>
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
          <Icon name="x" size={16} />
        </button>
        {/* Time left before the toast (and its undo) goes away */}
        <span className="toast__timer" aria-hidden="true" />
      </div>
    </div>
  )
}
