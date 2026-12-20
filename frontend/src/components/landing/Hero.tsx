import { useState } from 'react'
import { GetStartedLink } from '../CTALinks'

const tabs = ['Report', 'Analysis'] as const
type Tab = (typeof tabs)[number]

const analysis = [
  ['Severity', 'High'],
  ['Category', 'UI'],
  ['Observed', 'Button stays disabled after a failed payment; re-enables only after reload.'],
  ['Hypothesis', 'Error state is not reset after the failed request — confidence medium.'],
  ['Next steps', 'Reset the error state on failure; capture the console log around the click.'],
] as const

function HeroMockup() {
  const [tab, setTab] = useState<Tab>('Report')

  return (
    <div className="rise-in relative w-full max-w-xl justify-self-center lg:max-w-none" style={{ animationDelay: '100ms' }}>
      <div aria-hidden className="absolute inset-0 translate-x-3 -translate-y-3 bg-coral sm:translate-x-4 sm:-translate-y-4" />
      <figure className="relative rounded-[4px] border border-night-line bg-night text-paper">
        <figcaption className="flex items-center justify-between gap-3 border-b border-night-line px-4 py-3">
          <span className="flex items-center gap-1.5" aria-hidden>
            <span className="size-2.5 rounded-full bg-night-line" />
            <span className="size-2.5 rounded-full bg-night-line" />
            <span className="size-2.5 rounded-full bg-coral" />
          </span>
          <span role="group" aria-label="Sample report view" className="flex border border-night-line p-0.5">
            {tabs.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tab === t}
                onClick={() => setTab(t)}
                className={`landing-focus px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors duration-150 ${
                  tab === t ? 'bg-paper text-night' : 'text-night-fog hover-paper'
                }`}
              >
                {t}
              </button>
            ))}
          </span>
        </figcaption>

        <div className="flex items-center justify-between gap-3 border-b border-night-line px-4 py-2.5">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-night-fog">Evidence</span>
          <span className="flex items-center gap-2 border border-night-line px-2 py-0.5 font-mono text-[10px] text-paper">
            <span aria-hidden className="size-1.5 rounded-full bg-coral" />
            screenshot.png · server.log
          </span>
        </div>

        {tab === 'Report' ? (
          <div className="min-h-[196px] space-y-3 px-4 py-5 text-sm">
            <p className="ml-auto max-w-[85%] rounded-[4px] bg-paper px-3.5 py-2.5 leading-relaxed text-coal">
              Checkout button stays disabled after a failed payment.
            </p>
            <div className="max-w-[92%] space-y-2 rounded-[4px] border border-night-line bg-night-2 px-3.5 py-3 leading-relaxed text-paper/95">
              <p>
                <span className="font-semibold text-paper">Observed:</span> the button re-enables only after a reload.
              </p>
              <p>
                <span className="font-semibold text-paper">Probable cause:</span> error state is not reset after the
                failed request.
              </p>
              <p>
                <span className="font-semibold text-paper">Missing:</span> console log around the click.
              </p>
            </div>
          </div>
        ) : (
          <dl className="min-h-[196px] divide-y divide-night-line px-4 py-2 text-sm">
            {analysis.map(([label, value]) => (
              <div key={label} className="grid gap-1 py-2.5 sm:grid-cols-[88px_1fr] sm:gap-3">
                <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-night-fog">{label}</dt>
                <dd className="leading-relaxed text-paper/90">{value}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="border-t border-night-line px-4 py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-night-fog">
          Facts come from your evidence. Hypotheses are labelled.
        </div>
      </figure>
    </div>
  )
}

export function Hero() {
  return (
    <section className="px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-20">
      <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
        <div>
          <p className="rise-in flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-label">
            <span aria-hidden className="size-2 shrink-0 bg-coral" />
            AI software QA · Engineering assistant
            <span aria-hidden className="h-px flex-1 bg-line" />
          </p>

          <h1
            className="rise-in mt-6 font-display text-[clamp(2.5rem,6vw,4.25rem)] font-black leading-[0.93] tracking-[-0.045em] text-coal"
            style={{ animationDelay: '60ms' }}
          >
            Raw evidence,
            <br />
            actionable
            <br />
            <span className="mt-1 inline-block bg-acid px-2 pb-1 leading-[1.02]">insights.</span>
          </h1>

          <p
            className="rise-in mt-6 max-w-xl text-base leading-relaxed text-body sm:text-lg"
            style={{ animationDelay: '120ms' }}
          >
            QAlchemist reads your screenshots, logs, and descriptions, then returns a structured bug report with
            observed facts, root-cause hypotheses, and recommended next steps — built for QA testers and developers.
          </p>

          <div
            className="rise-in mt-8 flex flex-wrap items-center gap-x-6 gap-y-3"
            style={{ animationDelay: '180ms' }}
          >
            <GetStartedLink className="btn-press landing-focus border-b-2 border-coal pb-1 font-mono text-xs font-bold uppercase tracking-[0.12em] text-coal hover-coral-text" />
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-label">
              No card required
            </span>
          </div>

          <div className="rise-in mt-6 max-w-xl" style={{ animationDelay: '210ms' }}>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-label mb-2">Install the bug-report widget</p>
            <pre className="overflow-x-auto border border-night-line bg-night px-3.5 py-3 font-mono text-xs text-paper">
              <code>
                <span className="select-none text-coral" aria-hidden>$ </span>
                npm install @qalchemist/bug-report
              </code>
            </pre>
          </div>

          <dl
            className="rise-in mt-10 grid gap-6 border-t border-line pt-6 sm:grid-cols-2"
            style={{ animationDelay: '240ms' }}
          >
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-label">Starter plan</dt>
              <dd className="mt-1.5 text-sm font-semibold text-coal sm:text-base">
                10 successful analyses per month, free
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-label">Report output</dt>
              <dd className="mt-1.5 text-sm font-semibold text-coal sm:text-base">
                Observed facts, hypotheses &amp; next steps
              </dd>
            </div>
          </dl>
        </div>

        <HeroMockup />
      </div>
    </section>
  )
}
