import { Section, SectionHeading } from '../Section'

const features = [
  {
    title: 'Multimodal evidence',
    body: 'Upload screenshots and logs alongside your description. The analysis weighs all supplied evidence together, not just the text.',
  },
  {
    title: 'Root-cause hypotheses',
    body: 'The report separates observed facts from probable causes, each with supporting evidence and a confidence level — hypotheses grounded in your evidence, never claimed as proven root causes.',
  },
  {
    title: 'Structured reports',
    body: 'Every analysis returns a normalized structure: severity, category, observations, reproduction steps, recommended actions, and missing information.',
  },
  {
    title: 'Report management',
    body: 'Track each report through Open, In Progress, and Resolved. Re-run analysis when new evidence arrives, and export reports as Markdown.',
  },
  {
    title: 'Client bug-report widget',
    body: 'Premium projects get an npm widget that lets users of your web app submit bug reports — with page URL, browser, and viewport metadata — straight into your project.',
  },
  {
    title: 'Markdown export',
    body: 'Export any report — with its analyses — as Markdown for your issue tracker, docs, or handoff notes.',
  },
]

export function Features() {
  return (
    <Section id="features">
      <SectionHeading
        kicker="What you get"
        title="From scattered evidence to a report your team can act on"
        sub="Everything below is produced from the evidence you supply — the assistant works cautiously and flags what is missing instead of guessing."
      />
      <div className="mt-12 grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
        {features.map((f) => (
          <div key={f.title} className="bg-paper p-6">
            <h3 className="flex items-start gap-2.5 text-lg font-semibold leading-snug tracking-[-0.01em] text-coal">
              <span aria-hidden className="mt-[0.45em] size-1.5 shrink-0 bg-coral" />
              {f.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-body">{f.body}</p>
          </div>
        ))}
      </div>
    </Section>
  )
}
