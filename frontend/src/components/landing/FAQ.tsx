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
      <div className="mt-10 max-w-3xl divide-y divide-line border-y border-line">
        {faqs.map((faq, i) => {
          const isOpen = open === i
          return (
            <div key={faq.q}>
              <button
                type="button"
                id={`faq-q-${i}`}
                aria-expanded={isOpen}
                aria-controls={`faq-a-${i}`}
                className="landing-focus flex w-full items-start justify-between gap-4 py-5 text-left text-base font-semibold text-coal sm:text-lg"
                onClick={() => setOpen(isOpen ? null : i)}
              >
                {faq.q}
                <span
                  aria-hidden
                  className={`mt-0.5 shrink-0 font-mono text-lg leading-none text-label transition-transform duration-200 ease-[var(--ease-out)] motion-reduce:transition-none ${isOpen ? 'rotate-45' : ''}`}
                >
                  +
                </span>
              </button>
              <div
                id={`faq-a-${i}`}
                role="region"
                aria-labelledby={`faq-q-${i}`}
                className={`grid transition-[grid-template-rows] duration-200 ease-[var(--ease-out)] motion-reduce:transition-none ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
              >
                <div className="overflow-hidden">
                  <p className="max-w-2xl pb-5 text-sm leading-relaxed text-body sm:text-base">{faq.a}</p>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </Section>
  )
}
