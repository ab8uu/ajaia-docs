import { CircleAlert, CloudCheck, Eye, LoaderCircle, PencilLine } from 'lucide-react'
import type { ReactNode } from 'react'
import type { SaveState } from './useAutosave'

const STATES: Record<SaveState | 'readonly', { text: string; icon: ReactNode; className: string }> = {
  saved: { text: 'All changes saved', icon: <CloudCheck size={15} aria-hidden />, className: 'text-faint' },
  unsaved: { text: 'Unsaved changes', icon: <PencilLine size={15} aria-hidden />, className: 'text-faint' },
  saving: { text: 'Saving…', icon: <LoaderCircle size={15} className="animate-spin" aria-hidden />, className: 'text-faint' },
  error: { text: 'Not saved, will retry', icon: <CircleAlert size={15} aria-hidden />, className: 'text-danger' },
  conflict: { text: 'Edited elsewhere', icon: <CircleAlert size={15} aria-hidden />, className: 'text-warn' },
  readonly: { text: 'View only', icon: <Eye size={15} aria-hidden />, className: 'text-faint' },
}

/** Live save indicator. role="status" lets screen readers hear changes without stealing focus. */
export function SaveStatus({ state }: { state: SaveState | 'readonly' }) {
  const { text, icon, className } = STATES[state]
  return (
    <span className={`flex shrink-0 items-center gap-1.5 text-xs font-medium ${className}`}>
      {icon}
      <span role="status">{text}</span>
    </span>
  )
}
