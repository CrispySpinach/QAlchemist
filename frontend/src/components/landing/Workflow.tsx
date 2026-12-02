const steps = [
  {
    label: 'Raw Evidence',
    hint: 'Screenshots, logs, description',
    code: 'report.png · server.log · description',
    tone: 'text-amber',
  },
  {
    label: 'AI Analysis',
    hint: 'Evidence examined as a whole',
    code: 'facts ⇄ hypotheses ⇄ gaps',
    tone: 'text-mint',
  },
  {
    label: 'Structured Report',
    hint: 'Ready to act on and track',
    code: 'severity · category · next steps',
    tone: 'text-white',
  },
]

/** Static illustration of the product flow — not a live product surface. */
export function Workflow() {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-8 sm:px-6" aria-label="How evidence becomes a report">
      <div className="grid gap-4 sm:grid-cols-3">
        {steps.map((step, i) => (
          <div key={step.label} className="relative rounded-xl border border-edge bg-panel p-5">
            <p className={`font-mono text-xs uppercase tracking-widest ${step.tone}`}>0{i + 1} · {step.label}</p>
            <p className="mt-2 text-sm text-slate-200">{step.hint}</p>
            <pre className="mt-3 overflow-hidden rounded-lg bg-ink p-3 font-mono text-xs text-fog">{step.code}</pre>
            {i < steps.length - 1 && (
              <span aria-hidden className="absolute -right-3 top-1/2 hidden -translate-y-1/2 text-fog sm:block">→</span>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
