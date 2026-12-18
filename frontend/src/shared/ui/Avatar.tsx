import { initials } from '../lib/format'

// Fixed palette chosen for 4.5:1 contrast with white text.
const COLORS = ['#1f5fbf', '#0a6e4f', '#8a3fb0', '#b4371f', '#7a5a00', '#2f6b7a', '#a1305f']

export function Avatar({ name, size = 32, ring = false }: { name: string; size?: number; ring?: boolean }) {
  // Stable per name, and well spread (a plain character sum gives many collisions).
  const hash = [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)
  const color = COLORS[hash % COLORS.length]
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white select-none ${ring ? 'ring-surface ring-2' : ''}`}
      style={{ width: size, height: size, fontSize: size * 0.38, background: color }}
    >
      {initials(name)}
    </span>
  )
}
