import { useState, type FormEvent } from 'react'
import { Button } from '../../shared/ui/Button'
import { Dialog } from '../../shared/ui/Dialog'
import { TextField } from '../../shared/ui/TextField'

/** Adds "https://" when no scheme is given; rejects anything but web and mail links. */
function normaliseUrl(raw: string): string | null {
  const value = raw.trim()
  if (!value) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`
  try {
    const url = new URL(withScheme)
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : null
  } catch {
    return null
  }
}

interface LinkDialogProps {
  open: boolean
  initialUrl: string
  onClose: () => void
  onSave: (url: string) => void
  onRemove: () => void
}

/** Form for adding, changing or removing the link on the selected text. */
export function LinkDialog({ open, initialUrl, onClose, onSave, onRemove }: LinkDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title={initialUrl ? 'Edit link' : 'Add link'} size="sm">
      {/* Keyed so the field starts from the current link each time the dialog opens. */}
      {open && <LinkForm key={initialUrl} initialUrl={initialUrl} onClose={onClose} onSave={onSave} onRemove={onRemove} />}
    </Dialog>
  )
}

function LinkForm({ initialUrl, onClose, onSave, onRemove }: Omit<LinkDialogProps, 'open'>) {
  const [value, setValue] = useState(initialUrl)
  const [error, setError] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    const url = normaliseUrl(value)
    if (!url) {
      setError('Enter a web address such as ajaia.ai or https://example.com, or an email link (mailto:).')
      return
    }
    onSave(url)
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextField
        label="Web address"
        value={value}
        onChange={(e) => {
          setValue(e.target.value)
          setError('')
        }}
        placeholder="https://"
        inputMode="url"
        autoFocus
        error={error}
      />
      <div className="flex flex-wrap justify-end gap-2">
        {initialUrl && (
          <Button variant="danger" className="mr-auto" onClick={onRemove}>
            Remove link
          </Button>
        )}
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" type="submit">
          Save link
        </Button>
      </div>
    </form>
  )
}
