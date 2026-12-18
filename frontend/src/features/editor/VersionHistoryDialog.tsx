import { useQuery } from '@tanstack/react-query'
import { History, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { api, queryKeys, type VersionSummary } from '../../shared/lib/api'
import { fullDate, timeAgo } from '../../shared/lib/format'
import { Alert } from '../../shared/ui/Alert'
import { Avatar } from '../../shared/ui/Avatar'
import { Button } from '../../shared/ui/Button'
import { Dialog } from '../../shared/ui/Dialog'

const REASONS: Record<VersionSummary['reason'], string> = {
  edit: 'Edited',
  created: 'Created',
  imported: 'Imported from a file',
  copied: 'Copied from another document',
  restored: 'Restored an earlier version',
}

interface Props {
  documentId: number
  open: boolean
  onClose: () => void
  /** Saves any pending edits, restores the version and reloads the editor. */
  onRestore: (version: VersionSummary) => Promise<void>
}

export function VersionHistoryDialog({ documentId, open, onClose, onRestore }: Props) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Version history"
      description="Saves within a few minutes of each other are grouped. Restoring keeps the current version in the history."
      size="lg"
    >
      {open && <HistoryBody documentId={documentId} onRestore={onRestore} />}
    </Dialog>
  )
}

function HistoryBody({ documentId, onRestore }: Pick<Props, 'documentId' | 'onRestore'>) {
  const versions = useQuery({
    queryKey: queryKeys.versions(documentId),
    queryFn: () => api.listVersions(documentId),
    staleTime: 0,
  })
  const [picked, setPicked] = useState<number | null>(null)
  const list = versions.data ?? []
  const selectedId = picked ?? list[0]?.id ?? null
  const selected = list.find((v) => v.id === selectedId)
  const isCurrent = selectedId !== null && selectedId === list[0]?.id

  const preview = useQuery({
    queryKey: [...queryKeys.versions(documentId), selectedId],
    queryFn: () => api.getVersion(documentId, selectedId as number),
    enabled: selectedId !== null,
  })
  const [restoring, setRestoring] = useState(false)
  const [error, setError] = useState('')

  async function restore() {
    if (!selected) return
    setRestoring(true)
    setError('')
    try {
      await onRestore(selected)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setRestoring(false)
    }
  }

  if (versions.isPending) {
    return (
      <p role="status" className="text-muted py-10 text-center text-sm">
        Loading history…
      </p>
    )
  }
  if (versions.isError) return <Alert tone="error">{versions.error.message}</Alert>
  if (list.length === 0) {
    return (
      <div className="py-10 text-center">
        <History size={28} aria-hidden className="text-faint mx-auto" />
        <p className="mt-3 font-medium">No saved versions yet</p>
        <p className="text-muted mt-1 text-sm">Versions appear here as you edit.</p>
      </div>
    )
  }

  return (
    <div className="grid gap-4 md:grid-cols-[16rem_1fr]">
      <ul aria-label="Versions" className="max-h-[55vh] space-y-1 overflow-y-auto pr-1">
        {list.map((v, i) => (
          <li key={v.id}>
            <button
              type="button"
              aria-current={v.id === selectedId ? 'true' : undefined}
              onClick={() => setPicked(v.id)}
              className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors ${
                v.id === selectedId ? 'border-accent bg-accent-soft' : 'hover:bg-raised border-transparent'
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <time dateTime={v.updated_at} title={fullDate(v.updated_at)} className="text-sm font-medium">
                  {timeAgo(v.updated_at)}
                </time>
                {i === 0 && (
                  <span className="bg-ok-soft text-ok rounded-full px-2 py-0.5 text-xs font-medium">Current</span>
                )}
              </span>
              <span className="text-muted mt-1 flex items-center gap-1.5 text-xs">
                {v.author && <Avatar name={v.author.name} size={16} />}
                {v.author?.name ?? 'Unknown'} · {REASONS[v.reason]}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div className="flex min-w-0 flex-col">
        <div className="border-line bg-sunken max-h-[55vh] min-h-48 overflow-y-auto rounded-xl border px-5 py-4">
          {preview.isPending && (
            <p role="status" className="text-muted text-sm">
              Loading preview…
            </p>
          )}
          {preview.data && (
            <article aria-label={`Preview: ${preview.data.title}`} className="doc-sheet">
              <p className="text-faint mb-2 text-xs">Title: {preview.data.title}</p>
              {/* Content was sanitised by the server when it was saved. */}
              <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: preview.data.content }} />
            </article>
          )}
        </div>
        {error && (
          <Alert tone="error" className="mt-3">
            {error}
          </Alert>
        )}
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-faint text-xs">
            {selected && `${fullDate(selected.updated_at)} by ${selected.author?.name ?? 'unknown'}`}
          </p>
          <Button
            variant="primary"
            icon={<RotateCcw size={15} aria-hidden />}
            disabled={isCurrent || !preview.data}
            loading={restoring}
            onClick={() => void restore()}
          >
            {isCurrent ? 'This is the current version' : 'Restore this version'}
          </Button>
        </div>
      </div>
    </div>
  )
}
