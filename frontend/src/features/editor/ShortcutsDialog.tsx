import { Dialog } from '../../shared/ui/Dialog'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const MOD = isMac ? '⌘' : 'Ctrl'

const SHORTCUTS: [string, string[]][] = [
  ['Save now', [MOD, 'S']],
  ['Bold', [MOD, 'B']],
  ['Italic', [MOD, 'I']],
  ['Underline', [MOD, 'U']],
  ['Heading 1 / 2', [MOD, 'Alt', '1 / 2']],
  ['Bulleted list', [MOD, 'Shift', '8']],
  ['Numbered list', [MOD, 'Shift', '7']],
  ['Checklist', [MOD, 'Shift', '9']],
  ['Highlight', [MOD, 'Shift', 'H']],
  ['Add link', [MOD, 'K']],
  ['Align left / centre / right', [MOD, 'Shift', 'L / E / R']],
  ['Undo / Redo', [MOD, 'Z / Y']],
  ['Move between toolbar buttons', ['←', '→']],
  ['Show this list', ['?']],
]

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Keyboard shortcuts" size="sm">
      <table className="w-full text-sm">
        <caption className="sr-only">Keyboard shortcuts</caption>
        <tbody>
          {SHORTCUTS.map(([action, keys]) => (
            <tr key={action} className="border-line border-b last:border-0">
              <th scope="row" className="py-2 pr-4 text-left font-normal">
                {action}
              </th>
              <td className="py-2 text-right whitespace-nowrap">
                {keys.map((key, i) => (
                  <span key={key}>
                    {i > 0 && <span className="text-faint px-0.5">+</span>}
                    <kbd className="border-line bg-sunken rounded-md border px-1.5 py-0.5 font-mono text-xs">{key}</kbd>
                  </span>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Dialog>
  )
}
