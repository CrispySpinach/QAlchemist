type SectionHeadingProps = {
  kicker: string
  title: string
  sub?: string
}

export function SectionHeading({ kicker, title, sub }: SectionHeadingProps) {
  return (
    <div className="max-w-3xl">
      <p className="flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-label">
        <span aria-hidden className="size-1.5 shrink-0 bg-coral" />
        {kicker}
      </p>
      <h2 className="mt-4 text-balance font-display text-4xl font-black leading-[0.98] tracking-[-0.035em] text-coal sm:text-5xl">
        {title}
      </h2>
      {sub && <p className="mt-4 max-w-2xl text-base leading-relaxed text-body sm:text-lg">{sub}</p>}
    </div>
  )
}

export function Section({ id, children, className = '' }: { id?: string; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={`scroll-mt-16 border-t border-line px-4 py-14 sm:px-6 sm:py-20 ${className}`}>
      {children}
    </section>
  )
}
