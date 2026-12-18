import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Placeholder } from '@tiptap/extension-placeholder'
import { api, ApiError, type DocumentDetail } from '../api'
import Header from '../components/Header'
import ShareDialog from '../components/ShareDialog'
import Toolbar from '../components/Toolbar'

type SaveState = 'saved' | 'unsaved' | 'saving' | 'error' | 'conflict'

const SAVE_DELAY_MS = 800

const SAVE_LABEL: Record<SaveState, string> = {
  saved: 'All changes saved',
  unsaved: 'Unsaved changes…',
  saving: 'Saving…',
  error: 'Could not save. Retrying on your next edit.',
  conflict: 'Someone else changed this document.',
}

export default function EditorPage() {
  const { id } = useParams()
  const documentId = Number(id)
  const navigate = useNavigate()

  const [doc, setDoc] = useState<DocumentDetail | null>(null)
  const [fetchError, setFetchError] = useState('')
  const loadError = Number.isInteger(documentId) && documentId > 0 ? fetchError : 'Document not found.'
  const [title, setTitle] = useState('')
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [saveError, setSaveError] = useState('')
  const [sharing, setSharing] = useState(false)

  // The version we last loaded or saved; the server rejects saves based on an older one.
  const version = useRef(0)
  const timer = useRef<number | undefined>(undefined)
  const pending = useRef<{ title?: string; content?: string }>({})

  const canEdit = doc?.access === 'owner' || doc?.access === 'editor'

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current)
    const changes = pending.current
    if (!changes.title && changes.content === undefined) return
    pending.current = {}
    setSaveState('saving')
    try {
      const saved = await api.updateDocument(documentId, { ...changes, base_version: version.current })
      version.current = saved.version
      setSaveError('')
      // Only report "saved" if nothing new was typed while the request was in flight.
      setSaveState(pending.current.title || pending.current.content !== undefined ? 'unsaved' : 'saved')
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setSaveState('conflict')
        return
      }
      // Put the changes back so the next edit retries them.
      pending.current = { ...changes, ...pending.current }
      setSaveState('error')
      setSaveError((err as Error).message)
    }
  }, [documentId])

  const schedule = useCallback(
    (changes: { title?: string; content?: string }) => {
      pending.current = { ...pending.current, ...changes }
      setSaveState('unsaved')
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS)
    },
    [flush],
  )

  const editor = useEditor({
    extensions: [StarterKit, Placeholder.configure({ placeholder: 'Start writing…' })],
    content: '',
    editable: false,
    editorProps: {
      attributes: {
        class: 'prose prose-stone max-w-none min-h-[60vh] px-12 py-10',
        'aria-label': 'Document content',
      },
    },
    onUpdate: ({ editor: e }) => schedule({ content: e.getHTML() }),
  })

  // Load the document.
  useEffect(() => {
    if (!Number.isInteger(documentId) || documentId <= 0) return
    api
      .getDocument(documentId)
      .then((loaded) => {
        setDoc(loaded)
        setTitle(loaded.title)
        version.current = loaded.version
      })
      .catch((err: Error) => setFetchError(err.message))
  }, [documentId])

  // Put the loaded content into the editor without triggering a save.
  useEffect(() => {
    if (!editor || !doc) return
    editor.commands.setContent(doc.content, { emitUpdate: false })
    editor.setEditable(doc.access !== 'viewer', false)
  }, [editor, doc])

  // Save on leave, and warn if there is unsaved work.
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (pending.current.title || pending.current.content !== undefined) event.preventDefault()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      void flush()
    }
  }, [flush])

  function onTitleChange(value: string) {
    setTitle(value)
    if (value.trim()) schedule({ title: value.trim() })
  }

  async function deleteDocument() {
    if (!doc || !window.confirm(`Delete "${doc.title}"? This cannot be undone.`)) return
    try {
      await api.deleteDocument(doc.id)
      navigate('/')
    } catch (err) {
      setSaveError((err as Error).message)
    }
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-stone-100">
        <Header />
        <main className="mx-auto max-w-3xl px-6 py-16 text-center">
          <p className="text-lg text-stone-700">{loadError}</p>
          <button onClick={() => navigate('/')} className="mt-4 text-blue-600 hover:underline">
            Back to documents
          </button>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-stone-100">
      <Header>
        {doc && (
          <>
            <input
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              onBlur={() => !title.trim() && setTitle(doc.title)}
              readOnly={!canEdit}
              maxLength={200}
              aria-label="Document title"
              className="min-w-0 flex-1 rounded-md px-2 py-1 text-base font-medium text-stone-900 hover:bg-stone-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none read-only:hover:bg-transparent"
            />
            <span
              role="status"
              className={`hidden shrink-0 text-xs md:inline ${
                saveState === 'error' || saveState === 'conflict' ? 'text-red-600' : 'text-stone-500'
              }`}
            >
              {canEdit ? SAVE_LABEL[saveState] : 'View only'}
            </span>
          </>
        )}
      </Header>

      {doc && (
        <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 bg-white px-6 py-2 text-sm">
          <span className="text-stone-500">
            {doc.access === 'owner' ? 'You own this document' : `Owned by ${doc.owner.name}`}
          </span>
          <div className="ml-auto flex gap-2">
            <button
              onClick={() => void api.exportMarkdown(doc.id, title).catch((e: Error) => setSaveError(e.message))}
              className="rounded-lg px-3 py-1 text-stone-700 hover:bg-stone-100"
            >
              Export .md
            </button>
            {doc.access === 'owner' && (
              <>
                <button
                  onClick={() => void deleteDocument()}
                  className="rounded-lg px-3 py-1 text-red-600 hover:bg-red-50"
                >
                  Delete
                </button>
                <button
                  onClick={() => setSharing(true)}
                  className="rounded-lg bg-blue-600 px-4 py-1 font-medium text-white hover:bg-blue-700"
                >
                  Share
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {saveState === 'conflict' && (
        <div role="alert" className="flex items-center gap-3 bg-amber-50 px-6 py-3 text-sm text-amber-900">
          Someone else saved a newer version while you were editing. Your latest change was not saved.
          <button onClick={() => window.location.reload()} className="font-medium underline">
            Load the latest version
          </button>
        </div>
      )}
      {saveError && saveState !== 'conflict' && (
        <p role="alert" className="bg-red-50 px-6 py-2 text-sm text-red-700">
          {saveError}
        </p>
      )}
      {doc?.access === 'viewer' && (
        <p className="bg-stone-200/60 px-6 py-2 text-sm text-stone-700">
          You have view-only access. Ask {doc.owner.name} for edit access.
        </p>
      )}

      <main className="mx-auto max-w-4xl py-8">
        {!doc ? (
          <p className="text-center text-stone-500">Loading document…</p>
        ) : (
          <div className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-stone-200">
            {canEdit && editor && <Toolbar editor={editor} />}
            <EditorContent editor={editor} />
          </div>
        )}
      </main>

      {sharing && doc && <ShareDialog documentId={doc.id} onClose={() => setSharing(false)} />}
    </div>
  )
}
