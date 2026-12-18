import type { Editor } from '@tiptap/react'
import { useEditorState } from '@tiptap/react'

interface ButtonSpec {
  label: string
  title: string
  isActive: (e: Editor) => boolean
  run: (e: Editor) => void
  className?: string
}

const BUTTONS: ButtonSpec[] = [
  { label: 'B', title: 'Bold (Ctrl+B)', className: 'font-bold', isActive: (e) => e.isActive('bold'), run: (e) => e.chain().focus().toggleBold().run() },
  { label: 'I', title: 'Italic (Ctrl+I)', className: 'italic', isActive: (e) => e.isActive('italic'), run: (e) => e.chain().focus().toggleItalic().run() },
  { label: 'U', title: 'Underline (Ctrl+U)', className: 'underline', isActive: (e) => e.isActive('underline'), run: (e) => e.chain().focus().toggleUnderline().run() },
  { label: 'H1', title: 'Heading 1', isActive: (e) => e.isActive('heading', { level: 1 }), run: (e) => e.chain().focus().toggleHeading({ level: 1 }).run() },
  { label: 'H2', title: 'Heading 2', isActive: (e) => e.isActive('heading', { level: 2 }), run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run() },
  { label: '• List', title: 'Bulleted list', isActive: (e) => e.isActive('bulletList'), run: (e) => e.chain().focus().toggleBulletList().run() },
  { label: '1. List', title: 'Numbered list', isActive: (e) => e.isActive('orderedList'), run: (e) => e.chain().focus().toggleOrderedList().run() },
]

export default function Toolbar({ editor }: { editor: Editor }) {
  // Re-render only when the active formatting changes.
  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => BUTTONS.map((b) => b.isActive(e)),
  })

  return (
    <div role="toolbar" aria-label="Formatting" className="flex flex-wrap gap-1 border-b border-stone-200 bg-white px-4 py-2">
      {BUTTONS.map((b, i) => (
        <button
          key={b.title}
          type="button"
          title={b.title}
          aria-label={b.title}
          aria-pressed={active[i]}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => b.run(editor)}
          className={`min-w-9 rounded-md px-2 py-1 text-sm ${b.className ?? ''} ${
            active[i] ? 'bg-blue-100 text-blue-800' : 'text-stone-700 hover:bg-stone-100'
          }`}
        >
          {b.label}
        </button>
      ))}
      <span className="mx-1 w-px bg-stone-200" />
      <button
        type="button"
        title="Undo (Ctrl+Z)"
        onClick={() => editor.chain().focus().undo().run()}
        className="rounded-md px-2 py-1 text-sm text-stone-700 hover:bg-stone-100"
      >
        Undo
      </button>
      <button
        type="button"
        title="Redo (Ctrl+Y)"
        onClick={() => editor.chain().focus().redo().run()}
        className="rounded-md px-2 py-1 text-sm text-stone-700 hover:bg-stone-100"
      >
        Redo
      </button>
    </div>
  )
}
