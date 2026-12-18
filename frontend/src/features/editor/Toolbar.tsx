import type { Editor } from '@tiptap/react'
import { useEditorState } from '@tiptap/react'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Highlighter,
  Link2,
  ListChecks,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Pilcrow,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  type LucideIcon,
} from 'lucide-react'
import { Fragment, useRef, useState, type KeyboardEvent } from 'react'

export interface ToolbarActions {
  /** Opens the dialog for adding or editing a link. */
  editLink: () => void
}

interface Tool {
  label: string
  icon: LucideIcon
  run: (e: Editor, actions: ToolbarActions) => void
  isActive?: (e: Editor) => boolean
  canRun?: (e: Editor) => boolean
}

const GROUPS: Tool[][] = [
  [
    { label: 'Undo (Ctrl+Z)', icon: Undo2, run: (e) => e.chain().focus().undo().run(), canRun: (e) => e.can().undo() },
    { label: 'Redo (Ctrl+Y)', icon: Redo2, run: (e) => e.chain().focus().redo().run(), canRun: (e) => e.can().redo() },
  ],
  [
    { label: 'Normal text', icon: Pilcrow, run: (e) => e.chain().focus().setParagraph().run(), isActive: (e) => e.isActive('paragraph') },
    { label: 'Heading 1', icon: Heading1, run: (e) => e.chain().focus().toggleHeading({ level: 1 }).run(), isActive: (e) => e.isActive('heading', { level: 1 }) },
    { label: 'Heading 2', icon: Heading2, run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(), isActive: (e) => e.isActive('heading', { level: 2 }) },
  ],
  [
    { label: 'Bold (Ctrl+B)', icon: Bold, run: (e) => e.chain().focus().toggleBold().run(), isActive: (e) => e.isActive('bold') },
    { label: 'Italic (Ctrl+I)', icon: Italic, run: (e) => e.chain().focus().toggleItalic().run(), isActive: (e) => e.isActive('italic') },
    { label: 'Underline (Ctrl+U)', icon: Underline, run: (e) => e.chain().focus().toggleUnderline().run(), isActive: (e) => e.isActive('underline') },
    { label: 'Strikethrough', icon: Strikethrough, run: (e) => e.chain().focus().toggleStrike().run(), isActive: (e) => e.isActive('strike') },
    { label: 'Highlight', icon: Highlighter, run: (e) => e.chain().focus().toggleHighlight().run(), isActive: (e) => e.isActive('highlight') },
    { label: 'Link (Ctrl+K)', icon: Link2, run: (_e, actions) => actions.editLink(), isActive: (e) => e.isActive('link') },
  ],
  [
    { label: 'Bulleted list', icon: List, run: (e) => e.chain().focus().toggleBulletList().run(), isActive: (e) => e.isActive('bulletList') },
    { label: 'Numbered list', icon: ListOrdered, run: (e) => e.chain().focus().toggleOrderedList().run(), isActive: (e) => e.isActive('orderedList') },
    { label: 'Checklist', icon: ListChecks, run: (e) => e.chain().focus().toggleTaskList().run(), isActive: (e) => e.isActive('taskList') },
    { label: 'Quote', icon: Quote, run: (e) => e.chain().focus().toggleBlockquote().run(), isActive: (e) => e.isActive('blockquote') },
  ],
  [
    { label: 'Align left', icon: AlignLeft, run: (e) => e.chain().focus().setTextAlign('left').run(), isActive: (e) => e.isActive({ textAlign: 'left' }) },
    { label: 'Align centre', icon: AlignCenter, run: (e) => e.chain().focus().setTextAlign('center').run(), isActive: (e) => e.isActive({ textAlign: 'center' }) },
    { label: 'Align right', icon: AlignRight, run: (e) => e.chain().focus().setTextAlign('right').run(), isActive: (e) => e.isActive({ textAlign: 'right' }) },
  ],
]
const TOOLS = GROUPS.flat()
const GROUP_START = GROUPS.map((_, g) => GROUPS.slice(0, g).reduce((n, group) => n + group.length, 0))

/**
 * Formatting toolbar following the WAI-ARIA "toolbar" pattern: one Tab stop,
 * arrow keys move between buttons, toggle buttons expose aria-pressed.
 */
export function Toolbar({ editor, actions }: { editor: Editor; actions: ToolbarActions }) {
  const [focused, setFocused] = useState(0)
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => TOOLS.map((t) => ({ active: t.isActive?.(e) ?? false, enabled: t.canRun?.(e) ?? true })),
  })

  function onKeyDown(event: KeyboardEvent) {
    const last = TOOLS.length - 1
    const next: Record<string, number> = {
      ArrowRight: focused === last ? 0 : focused + 1,
      ArrowLeft: focused === 0 ? last : focused - 1,
      Home: 0,
      End: last,
    }
    if (event.key in next) {
      event.preventDefault()
      setFocused(next[event.key])
      refs.current[next[event.key]]?.focus()
    }
  }

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      aria-controls="document-editor"
      onKeyDown={onKeyDown}
      className="border-line bg-surface/95 flex flex-wrap items-center gap-0.5 rounded-xl border p-1 shadow-card backdrop-blur"
    >
      {GROUPS.map((group, g) => (
        <Fragment key={g}>
          {g > 0 && <span aria-hidden className="bg-line mx-1 h-5 w-px" />}
          {group.map((tool, t) => {
            const i = GROUP_START[g] + t
            const { active, enabled } = state[i]
            const Icon = tool.icon
            return (
              <button
                key={tool.label}
                ref={(el) => {
                  refs.current[i] = el
                }}
                type="button"
                aria-label={tool.label}
                title={tool.label}
                aria-pressed={tool.isActive ? active : undefined}
                disabled={!enabled}
                tabIndex={i === focused ? 0 : -1}
                onFocus={() => setFocused(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => tool.run(editor, actions)}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors disabled:opacity-35 ${
                  active ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-raised hover:text-ink'
                }`}
              >
                <Icon size={17} aria-hidden />
              </button>
            )
          })}
        </Fragment>
      ))}
    </div>
  )
}
