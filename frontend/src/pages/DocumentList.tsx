import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, type DocumentSummary } from '../api'
import Header from '../components/Header'

const ACCEPTED = '.txt,.md,.docx'

function formatDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

function DocumentRow({ doc, showOwner }: { doc: DocumentSummary; showOwner: boolean }) {
  return (
    <li>
      <Link
        to={`/documents/${doc.id}`}
        className="flex items-center justify-between gap-4 rounded-lg px-4 py-3 hover:bg-stone-50"
      >
        <div className="min-w-0">
          <p className="truncate font-medium text-stone-900">{doc.title}</p>
          <p className="text-xs text-stone-500">
            {showOwner ? `Owned by ${doc.owner.name} · ` : ''}Edited {formatDate(doc.updated_at)}
          </p>
        </div>
        {showOwner && (
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
              doc.access === 'editor' ? 'bg-blue-50 text-blue-700' : 'bg-stone-100 text-stone-600'
            }`}
          >
            {doc.access === 'editor' ? 'Can edit' : 'View only'}
          </span>
        )}
      </Link>
    </li>
  )
}

function Section({
  title,
  docs,
  empty,
  showOwner,
}: {
  title: string
  docs: DocumentSummary[]
  empty: string
  showOwner: boolean
}) {
  return (
    <section className="rounded-2xl bg-white p-2 ring-1 ring-stone-200">
      <h2 className="px-4 pt-3 pb-2 text-sm font-semibold tracking-wide text-stone-500 uppercase">
        {title} <span className="font-normal">({docs.length})</span>
      </h2>
      {docs.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-stone-500">{empty}</p>
      ) : (
        <ul>
          {docs.map((d) => (
            <DocumentRow key={d.id} doc={d} showOwner={showOwner} />
          ))}
        </ul>
      )}
    </section>
  )
}

export default function DocumentList() {
  const navigate = useNavigate()
  const fileInput = useRef<HTMLInputElement>(null)
  const [lists, setLists] = useState<{ owned: DocumentSummary[]; shared: DocumentSummary[] } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    api
      .listDocuments()
      .then(setLists)
      .catch((err: Error) => setError(err.message))
  }, [])

  useEffect(load, [load])

  async function createDocument() {
    setBusy(true)
    setError('')
    try {
      const doc = await api.createDocument()
      navigate(`/documents/${doc.id}`)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  async function importFile(file: File) {
    setBusy(true)
    setError('')
    try {
      const doc = await api.importDocument(file)
      navigate(`/documents/${doc.id}`)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  return (
    <div className="min-h-screen bg-stone-100">
      <Header />
      <main className="mx-auto max-w-3xl space-y-6 px-6 py-8">
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => void createDocument()}
            disabled={busy}
            className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            + New document
          </button>
          <button
            onClick={() => fileInput.current?.click()}
            disabled={busy}
            className="rounded-lg border border-stone-300 bg-white px-4 py-2 font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-60"
          >
            Import file
          </button>
          <span className="text-xs text-stone-500">Supports .txt, .md and .docx, up to 2 MB</span>
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPTED}
            className="hidden"
            onChange={(e) => e.target.files?.[0] && void importFile(e.target.files[0])}
          />
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {!lists ? (
          !error && <p className="text-stone-500">Loading documents…</p>
        ) : (
          <>
            <Section
              title="My documents"
              docs={lists.owned}
              empty="You have no documents yet. Create one or import a file."
              showOwner={false}
            />
            <Section
              title="Shared with me"
              docs={lists.shared}
              empty="Nothing has been shared with you yet."
              showOwner
            />
          </>
        )}
      </main>
    </div>
  )
}
