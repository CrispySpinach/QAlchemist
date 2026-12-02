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
]

export function Features() {
  return (
    <Section id="features">
      <SectionHeading
        kicker="What you get"
        title="From scattered evidence to a report your team can act on"
        sub="Everything below is produced from the evidence you supply — the assistant works cautiously and flags what is missing instead of guessing."
      />
      <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((f) => (
          <div key={f.title} className="rounded-xl border border-edge bg-panel p-6">
            <h3 className="font-medium text-white">{f.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-fog">{f.body}</p>
          </div>
        ))}
        <div className="rounded-xl border border-edge bg-panel p-6">
          <h3 className="font-medium text-white">Markdown export</h3>
          <p className="mt-2 text-sm leading-relaxed text-fog">
            Export any report — with its analyses — as Markdown for your issue tracker, docs, or handoff notes.
          </p>
        </div>
      </div>
    </Section>
  )
}
