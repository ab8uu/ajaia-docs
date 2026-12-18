import type { Editor } from '@tiptap/react'
import { useEditorState } from '@tiptap/react'

interface Heading {
  level: number
  text: string
  pos: number
}

/** Clickable list of the document's headings, for moving around long documents. */
export function Outline({ editor }: { editor: Editor }) {
  const headings =
    useEditorState({
      editor,
      selector: ({ editor: e }) => {
        const found: Heading[] = []
        e.state.doc.descendants((node, pos) => {
          if (node.type.name === 'heading' && node.textContent.trim()) {
            found.push({ level: node.attrs.level as number, text: node.textContent.trim(), pos })
          }
          return node.type.name !== 'heading'
        })
        return found
      },
      equalityFn: (a, b) => JSON.stringify(a) === JSON.stringify(b),
    }) ?? []

  if (headings.length === 0) return null

  function jump(pos: number) {
    const dom = editor.view.nodeDOM(pos)
    if (dom instanceof HTMLElement) dom.scrollIntoView({ behavior: 'smooth', block: 'start' })
    editor.chain().focus().setTextSelection(pos + 1).run()
  }

  return (
    <nav aria-label="Outline" className="text-sm">
      <p className="text-faint mb-2 text-xs font-medium tracking-wide uppercase">Outline</p>
      <ul className="space-y-0.5">
        {headings.map((h, i) => (
          <li key={`${h.pos}-${i}`}>
            <button
              type="button"
              onClick={() => jump(h.pos)}
              className={`text-muted hover:bg-raised hover:text-ink w-full truncate rounded-md py-1 pr-2 text-left ${
                h.level === 1 ? 'pl-2 font-medium' : h.level === 2 ? 'pl-5' : 'pl-8'
              }`}
            >
              {h.text}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
