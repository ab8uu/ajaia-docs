// A small palette for giving each document its own colour, so lists are easy to
// scan. Every pair keeps at least 4.5:1 contrast for the icon on its background,
// in both themes (the light/dark values live in index.css as --tint-*).

export const TINTS = ['blue', 'green', 'violet', 'amber', 'rose', 'teal'] as const
export type Tint = (typeof TINTS)[number]

/** Stable colour for any string (a title, a name): the same input always gets the same tint. */
export function tintFor(key: string | number): Tint {
  const text = String(key)
  let hash = 7
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return TINTS[hash % TINTS.length]
}
