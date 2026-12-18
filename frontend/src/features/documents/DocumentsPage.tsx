import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FilePlus2, FileText, Search, Star, Upload } from 'lucide-react'
import { useMemo, useRef, useState, type DragEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AppLayout } from '../../app/AppLayout'
import { api, queryKeys, type DocumentLists, type DocumentSummary } from '../../shared/lib/api'
import { tintFor } from '../../shared/lib/colors'
import { fullDate, timeAgo } from '../../shared/lib/format'
import { useFocusOnMount, usePageTitle } from '../../shared/lib/hooks'
import { Alert } from '../../shared/ui/Alert'
import { Avatar } from '../../shared/ui/Avatar'
import { Button } from '../../shared/ui/Button'
import { useAuth } from '../auth/authContext'
import { templates, type Template } from './templates'

const ACCEPTED_EXTENSIONS = ['.txt', '.md', '.docx']
const MAX_BYTES = 2 * 1024 * 1024

type Filter = 'all' | 'owned' | 'shared' | 'starred'
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'owned', label: 'Owned by me' },
  { value: 'shared', label: 'Shared with me' },
  { value: 'starred', label: 'Starred' },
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

function greeting(now = new Date()): string {
  const hour = now.getHours()
  if (hour < 5) return 'Working late'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function AccessBadge({ access }: { access: DocumentSummary['access'] }) {
  if (access === 'owner') return null
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
        access === 'editor' ? 'bg-accent-soft text-accent' : 'bg-raised text-muted'
      }`}
    >
      {access === 'editor' ? 'Can edit' : 'View only'}
    </span>
  )
}

/** "Edited 5 minutes ago by Bob Martin" (or "by you"). */
function editedText(doc: DocumentSummary, myId: number | undefined): string {
  const who = doc.last_edited_by
  const by = who ? ` by ${who.id === myId ? 'you' : who.name}` : ''
  return `Edited ${timeAgo(doc.updated_at)}${by}`
}

function StarButton({ doc, onToggle }: { doc: DocumentSummary; onToggle: (doc: DocumentSummary) => void }) {
  return (
    <button
      type="button"
      aria-pressed={doc.starred}
      aria-label={`Star ${doc.title}`}
      title={doc.starred ? 'Remove from starred' : 'Add to starred'}
      onClick={() => onToggle(doc)}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
        doc.starred ? 'text-warn hover:bg-raised' : 'text-faint hover:bg-raised hover:text-ink'
      }`}
    >
      <Star size={17} aria-hidden fill={doc.starred ? 'currentColor' : 'none'} />
    </button>
  )
}

function DocumentRow({
  doc,
  myId,
  onToggleStar,
}: {
  doc: DocumentSummary
  myId: number | undefined
  onToggleStar: (doc: DocumentSummary) => void
}) {
  return (
    <li className="hover:bg-raised flex items-center gap-2 rounded-xl pr-2 transition-colors">
      <Link
        to={`/documents/${doc.id}`}
        className="group grid min-w-0 flex-1 grid-cols-[auto_1fr_auto] items-center gap-x-4 rounded-xl px-3 py-3 sm:grid-cols-[auto_1fr_10rem_9rem]"
      >
        <span className={`tint tint-${tintFor(doc.id)} flex h-10 w-10 items-center justify-center rounded-xl`}>
          <FileText size={19} aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate font-medium group-hover:underline">{doc.title}</span>
            <AccessBadge access={doc.access} />
          </span>
          <span className="text-faint block truncate text-xs">
            {doc.snippet || 'Empty document'}
            <span className="sm:hidden"> · {timeAgo(doc.updated_at)}</span>
          </span>
        </span>
        <span className="text-muted hidden min-w-0 items-center gap-2 text-sm sm:flex">
          <Avatar name={doc.owner.name} size={22} />
          <span className="truncate">{doc.access === 'owner' ? 'You' : doc.owner.name}</span>
        </span>
        <time
          dateTime={doc.updated_at}
          title={`${editedText(doc, myId)} (${fullDate(doc.updated_at)})`}
          className="text-faint hidden text-right text-sm sm:block"
        >
          {timeAgo(doc.updated_at)}
        </time>
      </Link>
      <StarButton doc={doc} onToggle={onToggleStar} />
    </li>
  )
}

function StarredCard({ doc, myId }: { doc: DocumentSummary; myId: number | undefined }) {
  return (
    <li>
      <Link
        to={`/documents/${doc.id}`}
        className="group border-line bg-surface shadow-card hover:shadow-float flex h-full flex-col rounded-2xl border p-4 transition-shadow"
      >
        <span className="flex items-center gap-3">
          <span className={`tint tint-${tintFor(doc.id)} flex h-9 w-9 shrink-0 items-center justify-center rounded-xl`}>
            <FileText size={18} aria-hidden />
          </span>
          <span className="truncate font-medium group-hover:underline">{doc.title}</span>
        </span>
        <span className="text-muted mt-3 line-clamp-2 text-sm">{doc.snippet || 'Empty document'}</span>
        <span className="text-faint mt-auto pt-3 text-xs">{editedText(doc, myId)}</span>
      </Link>
    </li>
  )
}

function TemplateCard({ template, onPick, disabled }: { template: Template; onPick: () => void; disabled: boolean }) {
  const Icon = template.icon
  return (
    <li>
      <button
        type="button"
        onClick={onPick}
        disabled={disabled}
        className="group border-line bg-surface shadow-card hover:shadow-float hover:border-line-strong flex h-full w-full flex-col overflow-hidden rounded-2xl border text-left transition disabled:opacity-60"
      >
        {/* A tiny "page" preview in the template's colour. */}
        <span aria-hidden className={`tint tint-${template.tint} relative block h-20 w-full overflow-hidden`}>
          <span className="bg-surface absolute top-3 left-1/2 h-20 w-24 -translate-x-1/2 rounded-md shadow-sm transition-transform group-hover:-translate-y-1">
            <span className="flex items-center gap-1.5 px-2.5 pt-2.5">
              <Icon size={13} className="shrink-0" />
              <span className="h-1.5 flex-1 rounded-full bg-current opacity-40" />
            </span>
            <span className="bg-line mx-2.5 mt-2 block h-1 rounded-full" />
            <span className="bg-line mx-2.5 mt-1.5 block h-1 w-3/4 rounded-full" />
            <span className="bg-line mx-2.5 mt-1.5 block h-1 w-1/2 rounded-full" />
          </span>
        </span>
        <span className="block px-3.5 pt-3 pb-3.5">
          <span className="block text-sm font-medium">{template.name}</span>
          <span className="text-faint block text-xs">{template.description}</span>
        </span>
      </button>
    </li>
  )
}

export default function DocumentsPage() {
  usePageTitle('Documents')
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const fileInput = useRef<HTMLInputElement>(null)
  const heading = useFocusOnMount<HTMLHeadingElement>()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const [announcement, setAnnouncement] = useState('')

  const documents = useQuery({ queryKey: queryKeys.documents, queryFn: api.listDocuments })

  const onCreated = (id: number) => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.documents })
    navigate(`/documents/${id}`)
  }
  const create = useMutation({
    mutationFn: (template?: Template) =>
      api.createDocument(template?.title ? { title: template.title, content: template.content } : {}),
    onSuccess: (doc) => onCreated(doc.id),
    onError: (err: Error) => setError(err.message),
  })
  const importFile = useMutation({
    mutationFn: (file: File) => api.importDocument(file),
    onSuccess: (doc) => onCreated(doc.id),
    onError: (err: Error) => setError(err.message),
  })

  // Starring updates the list at once (optimistic) and rolls back if the server refuses.
  const star = useMutation({
    mutationFn: (doc: DocumentSummary) => api.setStarred(doc.id, !doc.starred),
    onMutate: async (doc) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.documents, exact: true })
      const previous = queryClient.getQueryData<DocumentLists>(queryKeys.documents)
      const flip = (d: DocumentSummary) => (d.id === doc.id ? { ...d, starred: !doc.starred } : d)
      if (previous) {
        queryClient.setQueryData<DocumentLists>(queryKeys.documents, {
          owned: previous.owned.map(flip),
          shared: previous.shared.map(flip),
        })
      }
      setAnnouncement(doc.starred ? `Removed ${doc.title} from starred` : `Added ${doc.title} to starred`)
      return { previous }
    },
    onError: (err: Error, _doc, context) => {
      if (context?.previous) queryClient.setQueryData(queryKeys.documents, context.previous)
      setError(err.message)
    },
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

  const all = useMemo(
    () =>
      documents.data
        ? [...documents.data.owned, ...documents.data.shared].sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        : [],
    [documents.data],
  )
  const starred = all.filter((d) => d.starred)
  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return all
      .filter((d) => {
        if (filter === 'owned') return d.access === 'owner'
        if (filter === 'shared') return d.access !== 'owner'
        if (filter === 'starred') return d.starred
        return true
      })
      .filter(
        (d) =>
          !needle ||
          d.title.toLowerCase().includes(needle) ||
          d.owner.name.toLowerCase().includes(needle) ||
          d.snippet.toLowerCase().includes(needle),
      )
  }, [all, filter, query])

  const busy = create.isPending || importFile.isPending
  const sharedCount = documents.data?.shared.length ?? 0
  const firstName = user?.name.split(' ')[0]

  return (
    <AppLayout>
      <main
        id="main"
        className="relative flex-1"
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
        onDrop={onDrop}
      >
        <div aria-hidden className="hero-glow pointer-events-none absolute inset-x-0 top-0 h-72" />
        <div className="relative mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-accent text-sm font-medium">
                {greeting()}
                {firstName ? `, ${firstName}` : ''}
              </p>
              <h1 ref={heading} tabIndex={-1} className="font-display mt-1 text-3xl font-semibold outline-none">
                Documents
              </h1>
              <p className="text-muted mt-1 text-sm">
                {documents.data
                  ? `${all.length} ${all.length === 1 ? 'document' : 'documents'}${
                      sharedCount ? `, ${sharedCount} shared with you` : ''
                    }. Create, import and share with your team.`
                  : 'Create, import and share documents with your team.'}
              </p>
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
                onClick={() => create.mutate(undefined)}
                loading={create.isPending && !create.variables}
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

          {error && (
            <Alert tone="error" onDismiss={() => setError('')} className="mt-5">
              {error}
            </Alert>
          )}

          <section aria-labelledby="templates-heading" className="mt-8">
            <h2 id="templates-heading" className="text-sm font-semibold">
              Start something new
            </h2>
            <ul className="stagger mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {templates().map((t) => (
                <TemplateCard
                  key={t.id}
                  template={t}
                  disabled={busy}
                  onPick={() => create.mutate(t.id === 'blank' ? undefined : t)}
                />
              ))}
            </ul>
            <p className="text-faint mt-3 text-xs">
              Or import a .txt, .md or .docx file (up to 2 MB). You can also drop a file anywhere on this page.
            </p>
          </section>

          {starred.length > 0 && (
            <section aria-labelledby="starred-heading" className="mt-8">
              <h2 id="starred-heading" className="flex items-center gap-1.5 text-sm font-semibold">
                <Star size={15} aria-hidden className="text-warn" fill="currentColor" /> Starred
              </h2>
              <ul className="stagger mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {starred.slice(0, 6).map((doc) => (
                  <StarredCard key={doc.id} doc={doc} myId={user?.id} />
                ))}
              </ul>
            </section>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <h2 className="mr-auto text-sm font-semibold">All documents</h2>
            <div className="relative w-full sm:w-72">
              <Search
                size={16}
                aria-hidden
                className="text-faint pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
              />
              <label htmlFor="doc-search" className="sr-only">
                Search documents
              </label>
              <input
                id="doc-search"
                type="search"
                placeholder="Search titles, owners and text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="border-line bg-surface placeholder:text-faint focus:border-line-strong focus:ring-accent/15 h-10 w-full rounded-xl border pr-3 pl-9 text-sm outline-none focus:ring-4"
              />
            </div>
            <div role="radiogroup" aria-label="Show" className="border-line bg-surface flex flex-wrap rounded-xl border p-1">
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

          <section aria-labelledby="list-heading" className="border-line bg-surface shadow-card mt-3 rounded-2xl border p-2">
            <h2 id="list-heading" className="sr-only">
              {FILTERS.find((f) => f.value === filter)?.label} documents
            </h2>
            <div
              aria-hidden
              className="text-faint hidden grid-cols-[auto_1fr_10rem_9rem] gap-x-4 pt-2 pr-12 pb-1 pl-3 text-xs font-medium tracking-wide uppercase sm:grid"
            >
              <span className="w-10" />
              <span>Name</span>
              <span>Owner</span>
              <span className="text-right">Last edited</span>
            </div>

            {documents.isPending && (
              <div role="status" aria-label="Loading documents" className="space-y-1 p-1">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex animate-pulse items-center gap-4 px-2 py-3">
                    <span className="bg-raised h-10 w-10 rounded-xl" />
                    <span className="bg-raised h-3 w-1/3 rounded-full" />
                  </div>
                ))}
              </div>
            )}
            {documents.isError && (
              <Alert tone="error" className="m-2">
                {documents.error.message}
              </Alert>
            )}
            {documents.data && rows.length === 0 && (
              <div className="px-3 py-14 text-center">
                <span
                  className={`tint tint-${filter === 'starred' ? 'amber' : 'blue'} mx-auto flex h-14 w-14 items-center justify-center rounded-2xl`}
                >
                  {filter === 'starred' ? <Star size={26} aria-hidden /> : <FileText size={26} aria-hidden />}
                </span>
                <p className="mt-4 font-medium">
                  {all.length === 0
                    ? 'No documents yet'
                    : query
                      ? `No documents match "${query}"`
                      : filter === 'starred'
                        ? 'No starred documents'
                        : 'Nothing here yet'}
                </p>
                <p className="text-muted mt-1 text-sm">
                  {all.length === 0
                    ? 'Pick a template above, or import a file to get started.'
                    : filter === 'starred' && !query
                      ? 'Select the star next to a document to keep it here.'
                      : 'Try another search or filter.'}
                </p>
              </div>
            )}
            {rows.length > 0 && (
              <ul aria-label="Documents" className="stagger">
                {rows.map((doc) => (
                  <DocumentRow key={doc.id} doc={doc} myId={user?.id} onToggleStar={(d) => star.mutate(d)} />
                ))}
              </ul>
            )}
          </section>
          <p className="sr-only" role="status">
            {documents.data ? `${rows.length} documents shown` : ''}
          </p>
          <p className="sr-only" role="status">
            {announcement}
          </p>
        </div>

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
