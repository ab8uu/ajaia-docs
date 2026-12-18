import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FilePlus2, FileText, Search, Upload } from 'lucide-react'
import { useMemo, useRef, useState, type DragEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AppLayout } from '../../app/AppLayout'
import { api, queryKeys, type DocumentSummary } from '../../shared/lib/api'
import { fullDate, timeAgo } from '../../shared/lib/format'
import { useFocusOnMount, usePageTitle } from '../../shared/lib/hooks'
import { Alert } from '../../shared/ui/Alert'
import { Avatar } from '../../shared/ui/Avatar'
import { Button } from '../../shared/ui/Button'

const ACCEPTED_EXTENSIONS = ['.txt', '.md', '.docx']
const MAX_BYTES = 2 * 1024 * 1024

type Filter = 'all' | 'owned' | 'shared'
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'owned', label: 'Owned by me' },
  { value: 'shared', label: 'Shared with me' },
]

/** Check type and size before uploading, so the user gets instant feedback. */
function validateFile(file: File): string | null {
  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
  if (!ACCEPTED_EXTENSIONS.includes(extension)) {
    return `"${file.name}" is not supported. Allowed: ${ACCEPTED_EXTENSIONS.join(', ')}.`
  }
  if (file.size > MAX_BYTES) return `"${file.name}" is larger than 2 MB.`
  return null
}

function AccessBadge({ access }: { access: DocumentSummary['access'] }) {
  if (access === 'owner') return null
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
        access === 'editor' ? 'bg-accent-soft text-accent' : 'bg-raised text-muted'
      }`}
    >
      {access === 'editor' ? 'Can edit' : 'View only'}
    </span>
  )
}

function DocumentRow({ doc }: { doc: DocumentSummary }) {
  return (
    <li>
      <Link
        to={`/documents/${doc.id}`}
        className="group hover:bg-raised grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-1 rounded-xl px-3 py-3 sm:grid-cols-[auto_1fr_10rem_8rem]"
      >
        <span className="bg-accent-soft text-accent flex h-9 w-9 items-center justify-center rounded-lg">
          <FileText size={18} aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate font-medium group-hover:underline">{doc.title}</span>
            <AccessBadge access={doc.access} />
          </span>
          <span className="text-faint text-xs sm:hidden">{timeAgo(doc.updated_at)}</span>
        </span>
        <span className="text-muted hidden min-w-0 items-center gap-2 text-sm sm:flex">
          <Avatar name={doc.owner.name} size={22} />
          <span className="truncate">{doc.access === 'owner' ? 'You' : doc.owner.name}</span>
        </span>
        <time dateTime={doc.updated_at} title={fullDate(doc.updated_at)} className="text-faint text-right text-sm">
          <span className="hidden sm:inline">{timeAgo(doc.updated_at)}</span>
        </time>
      </Link>
    </li>
  )
}

export default function DocumentsPage() {
  usePageTitle('Documents')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const fileInput = useRef<HTMLInputElement>(null)
  const heading = useFocusOnMount<HTMLHeadingElement>()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)

  const documents = useQuery({ queryKey: queryKeys.documents, queryFn: api.listDocuments })

  const onCreated = (id: number) => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.documents })
    navigate(`/documents/${id}`)
  }
  const create = useMutation({
    mutationFn: () => api.createDocument(),
    onSuccess: (doc) => onCreated(doc.id),
    onError: (err: Error) => setError(err.message),
  })
  const importFile = useMutation({
    mutationFn: (file: File) => api.importDocument(file),
    onSuccess: (doc) => onCreated(doc.id),
    onError: (err: Error) => setError(err.message),
  })

  function startImport(file: File | undefined) {
    if (fileInput.current) fileInput.current.value = ''
    if (!file) return
    const problem = validateFile(file)
    setError(problem ?? '')
    if (!problem) importFile.mutate(file)
  }

  function onDrop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    startImport(event.dataTransfer.files[0])
  }

  const rows = useMemo(() => {
    if (!documents.data) return []
    const all = [...documents.data.owned, ...documents.data.shared]
      .filter((d) => filter === 'all' || (filter === 'owned') === (d.access === 'owner'))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    const needle = query.trim().toLowerCase()
    return needle ? all.filter((d) => d.title.toLowerCase().includes(needle) || d.owner.name.toLowerCase().includes(needle)) : all
  }, [documents.data, filter, query])

  const busy = create.isPending || importFile.isPending
  const total = documents.data ? documents.data.owned.length + documents.data.shared.length : 0

  return (
    <AppLayout>
      <main
        id="main"
        className="relative mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6"
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
        onDrop={onDrop}
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 ref={heading} tabIndex={-1} className="font-display text-2xl font-semibold outline-none">
              Documents
            </h1>
            <p className="text-muted mt-1 text-sm">Create, import and share documents with your team.</p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              icon={<Upload size={16} aria-hidden />}
              onClick={() => fileInput.current?.click()}
              loading={importFile.isPending}
              disabled={busy}
            >
              Import file
            </Button>
            <Button
              variant="primary"
              icon={<FilePlus2 size={16} aria-hidden />}
              onClick={() => create.mutate()}
              loading={create.isPending}
              disabled={busy}
            >
              New document
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept={ACCEPTED_EXTENSIONS.join(',')}
              className="sr-only"
              tabIndex={-1}
              aria-label="Choose a file to import"
              onChange={(e) => startImport(e.target.files?.[0])}
            />
          </div>
        </div>
        <p className="text-faint mt-3 text-xs">
          Import supports .txt, .md and .docx up to 2 MB. You can also drop a file anywhere on this page.
        </p>

        {error && (
          <Alert tone="error" onDismiss={() => setError('')} className="mt-5">
            {error}
          </Alert>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <div className="relative min-w-56 flex-1">
            <Search size={16} aria-hidden className="text-faint pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
            <label htmlFor="doc-search" className="sr-only">
              Search documents
            </label>
            <input
              id="doc-search"
              type="search"
              placeholder="Search by title or owner"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="border-line bg-surface placeholder:text-faint focus:border-line-strong focus:ring-accent/15 h-10 w-full rounded-xl border pr-3 pl-9 text-sm outline-none focus:ring-4"
            />
          </div>
          <div role="radiogroup" aria-label="Show" className="border-line bg-surface flex rounded-xl border p-1">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                role="radio"
                aria-checked={filter === f.value}
                onClick={() => setFilter(f.value)}
                className={`h-8 rounded-lg px-3 text-sm font-medium transition-colors ${
                  filter === f.value ? 'bg-ink text-on-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <section aria-labelledby="list-heading" className="border-line bg-surface shadow-card mt-4 rounded-2xl border p-2">
          <h2 id="list-heading" className="sr-only">
            {FILTERS.find((f) => f.value === filter)?.label} documents
          </h2>
          <div
            aria-hidden
            className="text-faint hidden grid-cols-[auto_1fr_10rem_8rem] gap-x-4 px-3 pt-2 pb-1 text-xs font-medium tracking-wide uppercase sm:grid"
          >
            <span className="w-9" />
            <span>Name</span>
            <span>Owner</span>
            <span className="text-right">Last edited</span>
          </div>

          {documents.isPending && (
            <p role="status" className="text-muted px-3 py-10 text-center text-sm">
              Loading documents…
            </p>
          )}
          {documents.isError && (
            <Alert tone="error" className="m-2">
              {documents.error.message}
            </Alert>
          )}
          {documents.data && rows.length === 0 && (
            <div className="px-3 py-14 text-center">
              <FileText size={28} aria-hidden className="text-faint mx-auto" />
              <p className="mt-3 font-medium">
                {total === 0 ? 'No documents yet' : query ? `No documents match "${query}"` : 'Nothing here yet'}
              </p>
              <p className="text-muted mt-1 text-sm">
                {total === 0 ? 'Create a document or import a file to get started.' : 'Try another search or filter.'}
              </p>
            </div>
          )}
          {rows.length > 0 && (
            <ul aria-label="Documents">
              {rows.map((doc) => (
                <DocumentRow key={doc.id} doc={doc} />
              ))}
            </ul>
          )}
        </section>
        <p className="sr-only" role="status">
          {documents.data ? `${rows.length} documents shown` : ''}
        </p>

        {dragging && (
          <div className="border-accent bg-accent-soft pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-3xl border-2 border-dashed backdrop-blur-sm">
            <p className="text-accent flex items-center gap-2 font-medium">
              <Upload size={18} aria-hidden /> Drop to import as a new document
            </p>
          </div>
        )}
      </main>
    </AppLayout>
  )
}
