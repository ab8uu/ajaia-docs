import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Placeholder } from '@tiptap/extension-placeholder'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { ArrowLeft, Copy, Download, Ellipsis, Keyboard, RefreshCw, Share2, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../app/AppLayout'
import { api, queryKeys } from '../../shared/lib/api'
import { usePageTitle } from '../../shared/lib/hooks'
import { Alert } from '../../shared/ui/Alert'
import { Avatar } from '../../shared/ui/Avatar'
import { Button } from '../../shared/ui/Button'
import { Dialog } from '../../shared/ui/Dialog'
import { Menu } from '../../shared/ui/Menu'
import { useToast } from '../../shared/ui/Toast'
import { ShareDialog } from '../sharing/ShareDialog'
import { SaveStatus } from './SaveStatus'
import { ShortcutsDialog } from './ShortcutsDialog'
import { Toolbar } from './Toolbar'
import { useAutosave } from './useAutosave'

const WORDS_PER_MINUTE = 230

function DocumentStats({ editor }: { editor: ReturnType<typeof useEditor> }) {
  const text = useEditorState({ editor, selector: ({ editor: e }) => e?.getText() ?? '' }) ?? ''
  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  const minutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE))
  const format = new Intl.NumberFormat()
  return (
    <p className="text-faint text-xs">
      {format.format(words)} {words === 1 ? 'word' : 'words'} · {format.format(text.length)} characters ·{' '}
      {minutes} min read
    </p>
  )
}

export default function EditorPage() {
  const documentId = Number(useParams().id)
  const validId = Number.isInteger(documentId) && documentId > 0
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()

  const doc = useQuery({
    queryKey: queryKeys.document(documentId),
    queryFn: () => api.getDocument(documentId),
    enabled: validId,
    // Always fetch fresh when a document is opened (gcTime 0: no stale copy is kept),
    // then never refetch while open: the editor owns the content from then on.
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
  const data = doc.data
  const canEdit = data?.access === 'owner' || data?.access === 'editor'

  // null = not edited yet, so the title comes straight from the loaded document.
  const [titleDraft, setTitleDraft] = useState<string | null>(null)
  const title = titleDraft ?? data?.title ?? ''
  // Last non-empty title the user typed: restored if they clear the field and leave it.
  const lastTitle = useRef<string | null>(null)
  const [sharing, setSharing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [actionError, setActionError] = useState('')
  const autosave = useAutosave(documentId, data?.version)
  usePageTitle(title || data?.title)

  const editor = useEditor({
    extensions: [StarterKit, Placeholder.configure({ placeholder: 'Start writing, or paste text here…' })],
    content: '',
    editable: false,
    editorProps: {
      attributes: {
        id: 'document-editor',
        class: 'prose max-w-none focus:outline-none',
        'aria-label': 'Document content',
        'aria-multiline': 'true',
        role: 'textbox',
      },
    },
    onUpdate: ({ editor: e }) => autosave.queue({ content: e.getHTML() }),
  })

  // Load content into the editor once, without counting it as an edit.
  const loaded = useRef(false)
  useEffect(() => {
    if (!editor || !data || loaded.current) return
    loaded.current = true
    editor.commands.setContent(data.content, { emitUpdate: false })
    editor.setEditable(data.access !== 'viewer', false)
  }, [editor, data])

  // Ctrl/Cmd+S saves immediately; "?" opens the shortcuts list.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        if (canEdit) void autosave.saveNow()
      } else if (event.key === '?' && !(event.target as HTMLElement).closest('input, textarea, [contenteditable="true"]')) {
        setShowShortcuts(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [autosave, canEdit])

  const shares = useQuery({
    queryKey: queryKeys.shares(documentId),
    queryFn: () => api.listShares(documentId),
    enabled: Boolean(data),
  })

  const remove = useMutation({
    mutationFn: () => api.deleteDocument(documentId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.documents })
      toast('Document deleted')
      navigate('/')
    },
    onError: (err: Error) => setActionError(err.message),
  })
  const duplicate = useMutation({
    mutationFn: async () => {
      await autosave.saveNow()
      return api.duplicateDocument(documentId)
    },
    onSuccess: (copy) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.documents })
      toast('Copy created')
      navigate(`/documents/${copy.id}`)
    },
    onError: (err: Error) => setActionError(err.message),
  })

  function onTitleChange(value: string) {
    setTitleDraft(value)
    if (value.trim()) {
      lastTitle.current = value
      autosave.queue({ title: value.trim() })
    }
  }

  const loadError = !validId ? 'This document does not exist.' : doc.error?.message
  if (loadError) {
    return (
      <AppLayout>
        <main id="main" className="mx-auto max-w-md flex-1 px-6 py-20 text-center">
          <h1 className="font-display text-xl font-semibold">Document unavailable</h1>
          <p className="text-muted mt-2 text-sm">{loadError}</p>
          <Link to="/" className="text-accent mt-6 inline-block font-medium hover:underline">
            Back to documents
          </Link>
        </main>
      </AppLayout>
    )
  }

  const menuItems = [
    { label: 'Make a copy', icon: <Copy size={16} aria-hidden />, onSelect: () => duplicate.mutate() },
    {
      label: 'Download as Markdown',
      icon: <Download size={16} aria-hidden />,
      onSelect: () => void api.exportMarkdown(documentId, title).catch((e: Error) => setActionError(e.message)),
    },
    { label: 'Keyboard shortcuts', icon: <Keyboard size={16} aria-hidden />, onSelect: () => setShowShortcuts(true) },
    ...(data?.access === 'owner'
      ? [{ label: 'Delete', icon: <Trash2 size={16} aria-hidden />, onSelect: () => setConfirmDelete(true), danger: true }]
      : []),
  ]
  const collaborators = shares.data ?? []

  return (
    <AppLayout
      center={
        data && (
          <>
            <Link
              to="/"
              aria-label="Back to documents"
              title="Back to documents"
              className="text-muted hover:bg-raised hover:text-ink hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:flex"
            >
              <ArrowLeft size={17} aria-hidden />
            </Link>
            <input
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              onBlur={() => !title.trim() && setTitleDraft(lastTitle.current)}
              readOnly={!canEdit}
              maxLength={200}
              aria-label="Document title"
              className="hover:border-line focus:border-line-strong focus:ring-accent/15 min-w-0 flex-1 truncate rounded-lg border border-transparent px-2 py-1 text-[15px] font-semibold outline-none read-only:hover:border-transparent focus:ring-4"
            />
            <span className="hidden md:inline-flex">
              <SaveStatus state={canEdit ? autosave.state : 'readonly'} />
            </span>
          </>
        )
      }
    >
      <main id="main" className="flex-1">
        {data && (
          <div className="mx-auto flex max-w-[52rem] flex-wrap items-center gap-3 px-4 pt-6 sm:px-6">
            <p className="text-muted flex items-center gap-2 text-sm">
              <Avatar name={data.owner.name} size={22} />
              {data.access === 'owner' ? 'You own this document' : `Owned by ${data.owner.name}`}
            </p>
            <div className="ml-auto flex items-center gap-2">
              {collaborators.length > 0 && (
                <span className="mr-1 flex -space-x-2" aria-label={`Shared with ${collaborators.map((s) => s.user.name).join(', ')}`} role="img">
                  {collaborators.slice(0, 4).map((s) => (
                    <Avatar key={s.user.id} name={s.user.name} size={26} ring />
                  ))}
                </span>
              )}
              {data.access === 'owner' && (
                <Button variant="accent" size="sm" icon={<Share2 size={15} aria-hidden />} onClick={() => setSharing(true)}>
                  Share
                </Button>
              )}
              <Menu label="More actions" trigger={<Ellipsis size={18} aria-hidden />} items={menuItems} />
            </div>
          </div>
        )}

        <div className="mx-auto max-w-[52rem] space-y-3 px-4 pt-4 sm:px-6">
          {autosave.state === 'conflict' && (
            <Alert
              tone="warning"
              action={
                <Button size="sm" icon={<RefreshCw size={14} aria-hidden />} onClick={() => window.location.reload()}>
                  Load latest
                </Button>
              }
            >
              Someone else saved a newer version while you were editing, so your latest change was not saved.
            </Alert>
          )}
          {autosave.error && autosave.state === 'error' && <Alert tone="error">{autosave.error}</Alert>}
          {actionError && (
            <Alert tone="error" onDismiss={() => setActionError('')}>
              {actionError}
            </Alert>
          )}
          {data?.access === 'viewer' && (
            <Alert tone="info">
              You have view-only access. Ask {data.owner.name} for edit access, or use <strong>Make a copy</strong> in
              the ⋯ menu to get your own editable version.
            </Alert>
          )}
          {canEdit && editor && (
            <div className="sticky top-16 z-10">
              <Toolbar editor={editor} />
            </div>
          )}
        </div>

        <div className="mx-auto max-w-[52rem] px-4 pt-4 pb-6 sm:px-6">
          {doc.isPending ? (
            <p role="status" className="text-muted py-20 text-center text-sm">
              Loading document…
            </p>
          ) : (
            <article
              aria-label={title || 'Document'}
              className="doc-sheet border-line bg-surface shadow-page rounded-sm border px-6 py-10 sm:px-16 sm:py-14"
            >
              <EditorContent editor={editor} />
            </article>
          )}
          {data && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <DocumentStats editor={editor} />
              <span className="md:hidden">
                <SaveStatus state={canEdit ? autosave.state : 'readonly'} />
              </span>
              <button
                type="button"
                onClick={() => setShowShortcuts(true)}
                className="text-faint hover:text-ink hidden text-xs underline-offset-2 hover:underline md:inline"
              >
                Press <kbd className="font-mono">?</kbd> for keyboard shortcuts
              </button>
            </div>
          )}
        </div>
      </main>

      {data?.access === 'owner' && (
        <ShareDialog documentId={documentId} documentTitle={title} open={sharing} onClose={() => setSharing(false)} />
      )}
      <ShortcutsDialog open={showShortcuts} onClose={() => setShowShortcuts(false)} />
      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this document?"
        description={`"${title}" will be deleted for you and everyone it is shared with. This cannot be undone.`}
        size="sm"
        footer={
          <>
            <Button onClick={() => setConfirmDelete(false)}>Cancel</Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
              Delete document
            </Button>
          </>
        }
      >
        <span />
      </Dialog>
    </AppLayout>
  )
}
