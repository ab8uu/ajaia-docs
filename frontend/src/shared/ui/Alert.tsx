import { CircleCheck, Info, TriangleAlert, X } from 'lucide-react'
import type { ReactNode } from 'react'

type Tone = 'error' | 'success' | 'warning' | 'info'

const TONES: Record<Tone, { className: string; icon: ReactNode }> = {
  error: { className: 'border-danger/25 bg-danger-soft text-danger', icon: <TriangleAlert size={17} aria-hidden /> },
  warning: { className: 'border-warn/25 bg-warn-soft text-warn', icon: <TriangleAlert size={17} aria-hidden /> },
  success: { className: 'border-ok/25 bg-ok-soft text-ok', icon: <CircleCheck size={17} aria-hidden /> },
  info: { className: 'border-line bg-raised text-muted', icon: <Info size={17} aria-hidden /> },
}

interface AlertProps {
  tone: Tone
  children: ReactNode
  action?: ReactNode
  onDismiss?: () => void
  className?: string
}

/** Inline message. Errors and warnings are announced immediately (role="alert"). */
export function Alert({ tone, children, action, onDismiss, className = '' }: AlertProps) {
  const urgent = tone === 'error' || tone === 'warning'
  return (
    <div
      role={urgent ? 'alert' : 'status'}
      className={`animate-rise flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${TONES[tone].className} ${className}`}
    >
      <span className="mt-0.5 shrink-0">{TONES[tone].icon}</span>
      <div className="flex-1">{children}</div>
      {action}
      {onDismiss && (
        <button
          type="button"
          aria-label="Dismiss message"
          onClick={onDismiss}
          className="-m-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md opacity-75 hover:opacity-100"
        >
          <X size={15} aria-hidden />
        </button>
      )}
    </div>
  )
}
