import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'

interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg'
}

/**
 * Modal built on the native <dialog> element: the browser traps focus inside,
 * makes the page behind inert, closes on Escape, and returns focus to the
 * control that opened it (WCAG 2.1.2, 2.4.3).
 */
export function Dialog({ open, onClose, title, description, children, footer, size = 'md' }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => event.target === ref.current && onClose()}
      className={`modal bg-surface text-ink shadow-float m-auto w-[calc(100%-2rem)] rounded-2xl p-0 ${{ sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-4xl' }[size]}`}
    >
      {open && (
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id={titleId} className="font-display text-lg font-semibold">
                {title}
              </h2>
              {description && (
                <p id={descriptionId} className="text-muted mt-1 text-sm">
                  {description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="text-muted hover:bg-raised hover:text-ink -mt-1 -mr-2 flex h-8 w-8 items-center justify-center rounded-lg"
            >
              <X size={18} aria-hidden />
            </button>
          </div>
          <div className="mt-5">{children}</div>
          {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
        </div>
      )}
    </dialog>
  )
}
