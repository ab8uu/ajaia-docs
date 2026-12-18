import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Highlight } from '@tiptap/extension-highlight'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Placeholder } from '@tiptap/extension-placeholder'
import { TextAlign } from '@tiptap/extension-text-align'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import {
  ArrowLeft,
  Copy,
  Download,
  Ellipsis,
  History,
  Keyboard,
  Printer,
  RefreshCw,
  Share2,
  Star,
  Trash2,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../app/AppLayout'
import { api, queryKeys, type DocumentDetail, type VersionSummary } from '../../shared/lib/api'
import { timeAgo } from '../../shared/lib/format'
import { usePageTitle } from '../../shared/lib/hooks'
import { Alert } from '../../shared/ui/Alert'
import { Avatar } from '../../shared/ui/Avatar'
import { Button, IconButton } from '../../shared/ui/Button'
import { Dialog } from '../../shared/ui/Dialog'
import { Menu } from '../../shared/ui/Menu'
import { useToast } from '../../shared/ui/Toast'
import { useAuth } from '../auth/authContext'
import { ShareDialog } from '../sharing/ShareDialog'
import { LinkDialog } from './LinkDialog'
import { Outline } from './Outline'
import { SaveStatus } from './SaveStatus'
import { ShortcutsDialog } from './ShortcutsDialog'
import { Toolbar } from './Toolbar'
import { useAutosave } from './useAutosave'
import { VersionHistoryDialog } from './VersionHistoryDialog'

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
  const { user } = useAuth()
  const prefs = user?.preferences
  const pageWidth = prefs?.width === 'wide' ? 'max-w-[64rem]' : 'max-w-[52rem]'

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
  const [showHistory, setShowHistory] = useState(false)
  const [linkUrl, setLinkUrl] = useState<string | null>(null)
  const [actionError, setActionError] = useState('')
  const autosave = useAutosave(documentId, data?.version)
  usePageTitle(title || data?.title)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: { openOnClick: false, autolink: true, defaultProtocol: 'https', protocols: ['mailto'] },
      }),
      Highlight,
      TaskList,
      TaskItem.configure({ nested: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Placeholder.configure({ placeholder: 'Start writing, or paste text here…' }),
    ],
    content: '',
    editable: false,
    editorProps: {
      attributes: {
        id: 'document-editor',
        class: `prose max-w-none focus:outline-none ${prefs?.font === 'serif' ? 'font-serif' : ''}`,
        spellcheck: prefs?.spellcheck === false ? 'false' : 'true',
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

  function openLinkDialog() {
    if (!editor) return
    setLinkUrl((editor.getAttributes('link').href as string | undefined) ?? '')
  }

  // Ctrl/Cmd+S saves immediately, Ctrl/Cmd+K adds a link, "?" opens the shortcuts list.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey
      if (mod && event.key.toLowerCase() === 's') {
        event.preventDefault()
        if (canEdit) void autosave.saveNow()
      } else if (mod && event.key.toLowerCase() === 'k' && canEdit && editor?.isFocused) {
        event.preventDefault()
        setLinkUrl((editor.getAttributes('link').href as string | undefined) ?? '')
      } else if (event.key === '?' && !(event.target as HTMLElement).closest('input, textarea, [contenteditable="true"]')) {
        setShowShortcuts(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [autosave, canEdit, editor])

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

  const star = useMutation({
    mutationFn: (starred: boolean) => api.setStarred(documentId, starred),
    onMutate: (starred) => {
      queryClient.setQueryData<DocumentDetail>(queryKeys.document(documentId), (d) => d && { ...d, starred })
    },
    onSuccess: (_r, starred) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.documents, exact: true })
      toast(starred ? 'Added to starred' : 'Removed from starred')
    },
    onError: (err: Error, starred) => {
      queryClient.setQueryData<DocumentDetail>(queryKeys.document(documentId), (d) => d && { ...d, starred: !starred })
      setActionError(err.message)
    },
  })

  async function restoreVersion(version: VersionSummary) {
    // Save anything still pending first, so the restore is based on the latest version.
    await autosave.saveNow()
    const restored = await api.restoreVersion(documentId, version.id, autosave.currentVersion())
    queryClient.setQueryData(queryKeys.document(documentId), restored)
    editor?.commands.setContent(restored.content, { emitUpdate: false })
    lastTitle.current = null
    setTitleDraft(null)
    void queryClient.invalidateQueries({ queryKey: queryKeys.documents, exact: true })
    void queryClient.invalidateQueries({ queryKey: queryKeys.versions(documentId) })
    setShowHistory(false)
    toast('Version restored')
  }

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
    { label: 'Print or save as PDF', icon: <Printer size={16} aria-hidden />, onSelect: () => window.print() },
    { label: 'Keyboard shortcuts', icon: <Keyboard size={16} aria-hidden />, onSelect: () => setShowShortcuts(true) },
    ...(data?.access === 'owner'
      ? [{ label: 'Delete', icon: <Trash2 size={16} aria-hidden />, onSelect: () => setConfirmDelete(true), danger: true }]
      : []),
  ]
  const collaborators = shares.data ?? []
  // After a save in this session, "you, just now"; otherwise what the server last recorded.
  const edited = autosave.lastSavedAt
    ? { name: 'you', at: autosave.lastSavedAt.toISOString() }
    : data && {
        name: data.last_edited_by ? (data.last_edited_by.id === user?.id ? 'you' : data.last_edited_by.name) : '',
        at: data.updated_at,
      }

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
          <div className={`no-print mx-auto flex ${pageWidth} flex-wrap items-center gap-3 px-4 pt-6 sm:px-6`}>
            <p className="text-muted flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <Avatar name={data.owner.name} size={22} />
              {data.access === 'owner' ? 'You own this document' : `Owned by ${data.owner.name}`}
              {edited && (
                <span className="text-faint">
                  · Edited {timeAgo(edited.at)}
                  {edited.name && ` by ${edited.name}`}
                </span>
              )}
            </p>
            <div className="ml-auto flex items-center gap-1.5">
              {collaborators.length > 0 && (
                <span className="mr-1 flex -space-x-2" aria-label={`Shared with ${collaborators.map((s) => s.user.name).join(', ')}`} role="img">
                  {collaborators.slice(0, 4).map((s) => (
                    <Avatar key={s.user.id} name={s.user.name} size={26} ring />
                  ))}
                </span>
              )}
              <IconButton
                label="Star"
                aria-pressed={data.starred}
                title={data.starred ? 'Remove from starred' : 'Add to starred'}
                icon={<Star size={17} aria-hidden fill={data.starred ? 'currentColor' : 'none'} />}
                className={data.starred ? 'text-warn' : ''}
                onClick={() => star.mutate(!data.starred)}
              />
              {canEdit && (
                <IconButton
                  label="Version history"
                  title="Version history"
                  icon={<History size={17} aria-hidden />}
                  onClick={() => setShowHistory(true)}
                />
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

        <div className={`no-print mx-auto ${pageWidth} space-y-3 px-4 pt-4 sm:px-6`}>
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
              <Toolbar editor={editor} actions={{ editLink: openLinkDialog }} />
            </div>
          )}
        </div>

        <div className={`relative mx-auto ${pageWidth} px-4 pt-4 pb-6 sm:px-6`}>
          {editor && data && (
            <aside className="no-print absolute top-4 right-full bottom-0 hidden w-52 2xl:block">
              <div className="sticky top-32">
                <Outline editor={editor} />
              </div>
            </aside>
          )}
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
            <div className="no-print mt-3 flex flex-wrap items-center justify-between gap-2">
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
      {canEdit && (
        <VersionHistoryDialog
          documentId={documentId}
          open={showHistory}
          onClose={() => setShowHistory(false)}
          onRestore={restoreVersion}
        />
      )}
      <LinkDialog
        open={linkUrl !== null}
        initialUrl={linkUrl ?? ''}
        onClose={() => {
          setLinkUrl(null)
          editor?.commands.focus()
        }}
        onSave={(url) => {
          setLinkUrl(null)
          editor?.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
        }}
        onRemove={() => {
          setLinkUrl(null)
          editor?.chain().focus().extendMarkRange('link').unsetLink().run()
        }}
      />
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
