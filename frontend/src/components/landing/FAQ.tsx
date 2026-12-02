import { useState } from 'react'
import { Section, SectionHeading } from '../Section'

const faqs = [
  {
    q: 'What does QAlchemist actually produce?',
    a: 'A structured bug report: severity, category, observations traced to your evidence, probable causes with confidence levels, reproduction steps, and recommended next actions. Probable causes are hypotheses based on the evidence you provide — the assistant flags missing information instead of inventing conclusions.',
  },
  {
    q: 'What counts against my quota?',
    a: 'Only successful analyses. Every analysis that completes with a valid result uses one unit of your monthly quota. Failed analyses — provider errors, timeouts, invalid output — do not consume quota. The quota period is the calendar month in UTC.',
  },
  {
    q: 'What happens when I run out of analyses?',
    a: 'You can keep browsing, tracking, and exporting your existing reports. Running new analyses resumes when the next UTC month begins, or immediately after upgrading to Premium.',
  },
  {
    q: 'What does the bug-report widget do?',
    a: 'Premium projects can install an npm package that adds a "Report Bug" button to their own web app. Their users fill in a short form with an optional screenshot; the report arrives in the project dashboard tagged as coming from the widget, with page URL and browser metadata.',
  },
  {
    q: 'Do you keep my reports when my plan changes?',
    a: 'Yes. Reports, evidence, and past analysis results remain available regardless of plan. Expiration only affects entitlement to new Premium features.',
  },
  {
    q: 'Is my evidence safe?',
    a: 'Evidence is sent to the AI provider only when you explicitly request an analysis for that report. Widget submissions are limited to what the reporter explicitly types and attaches — no stealth screenshots, DOM capture, or session recording.',
  },
]

export function FAQ() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <Section id="faq">
      <SectionHeading kicker="FAQ" title="Questions before you start" />
      <div className="mx-auto mt-10 max-w-3xl divide-y divide-edge rounded-xl border border-edge bg-panel">
        {faqs.map((faq, i) => (
          <div key={faq.q}>
            <button
              type="button"
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-medium text-white"
              aria-expanded={open === i}
              onClick={() => setOpen(open === i ? null : i)}
            >
              {faq.q}
              <span aria-hidden className={`shrink-0 text-fog transition-transform ${open === i ? 'rotate-45' : ''}`}>+</span>
            </button>
            {open === i && <p className="px-5 pb-5 text-sm leading-relaxed text-fog">{faq.a}</p>}
          </div>
        ))}
      </div>
    </Section>
  )
}
