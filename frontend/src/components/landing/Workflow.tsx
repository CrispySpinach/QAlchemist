const steps = [
  {
    label: 'Raw Evidence',
    hint: 'Screenshots, logs, description',
    code: 'report.png · server.log · description',
  },
  {
    label: 'AI Analysis',
    hint: 'Evidence examined as a whole',
    code: 'facts ⇄ hypotheses ⇄ gaps',
  },
  {
    label: 'Structured Report',
    hint: 'Ready to act on and track',
    code: 'severity · category · next steps',
  },
]

/** Static illustration of the product flow — not a live product surface. */
export function Workflow() {
  return (
    <section className="border-t border-line px-4 py-12 sm:px-6" aria-label="How evidence becomes a report">
      <div className="grid gap-px border border-line bg-line sm:grid-cols-3">
        {steps.map((step, i) => (
          <div key={step.label} className="flex flex-col bg-paper p-6">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-label">
              <span className="text-coal">0{i + 1}</span> / {step.label}
            </p>
            <p className="mt-3 text-lg font-semibold leading-snug tracking-[-0.01em] text-coal">{step.hint}</p>
            <pre className="mt-auto overflow-hidden whitespace-pre-wrap pt-6 font-mono text-xs text-label">{step.code}</pre>
          </div>
        ))}
      </div>
    </section>
  )
}
