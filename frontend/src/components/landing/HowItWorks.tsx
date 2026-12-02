import { Section, SectionHeading } from '../Section'

const steps = [
  {
    title: 'Create your account and project',
    body: 'Register free — every account starts on Freemium with 10 successful analyses per month.',
  },
  {
    title: 'Add the bug report and evidence',
    body: 'Write what happened, what you expected, and what actually happened. Attach screenshots and logs up to the configured size limits.',
  },
  {
    title: 'Run the analysis',
    body: 'QAlchemist examines the evidence as a whole and returns a structured report: observations, probable causes with confidence, reproduction steps, and recommended actions.',
  },
  {
    title: 'Track and share',
    body: 'Move the report through Open, In Progress, and Resolved, retry the analysis when needed, and export it as Markdown.',
  },
]

export function HowItWorks() {
  return (
    <Section id="how-it-works">
      <SectionHeading kicker="How it works" title="Four steps from evidence to insight" />
      <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, i) => (
          <li key={step.title} className="rounded-xl border border-edge bg-panel p-6">
            <p className="font-mono text-sm text-mint">Step {i + 1}</p>
            <h3 className="mt-2 font-medium text-white">{step.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-fog">{step.body}</p>
          </li>
        ))}
      </ol>
    </Section>
  )
}
