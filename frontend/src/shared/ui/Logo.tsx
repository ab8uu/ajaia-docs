export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="8" className="fill-ink" />
        <path d="M10 8h8l5 5v11a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z" className="fill-on-ink" />
        <path d="M18 8v5h5" fill="none" className="stroke-ink" strokeWidth="1.6" />
        <path d="M11.5 17h9M11.5 20.5h6" className="stroke-accent" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <span className="font-display text-[17px] font-semibold tracking-tight">Ajaia Docs</span>
    </span>
  )
}
