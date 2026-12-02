import { GetStartedLink, SignInLink } from '../CTALinks'

export function Hero() {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-16 pt-20 sm:px-6 sm:pt-28">
      <div className="mx-auto max-w-3xl text-center">
        <p className="inline-flex items-center gap-2 rounded-full border border-edge bg-panel px-3 py-1 font-mono text-xs text-fog">
          <span aria-hidden className="size-1.5 rounded-full bg-mint" />
          AI Software QA &amp; Engineering Assistant
        </p>
        <h1 className="mt-6 text-4xl font-semibold leading-tight tracking-tight text-white sm:text-5xl">
          Turn raw bug evidence into{' '}
          <span className="text-mint">actionable engineering insights</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-fog">
          QAlchemist reads your screenshots, logs, and descriptions, then returns a structured
          bug report with observed facts, root-cause hypotheses, and recommended next steps —
          built for QA testers and developers.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <GetStartedLink className="rounded-lg bg-mint px-5 py-3 font-medium text-ink hover:opacity-90" />
          <SignInLink className="rounded-lg border border-edge px-5 py-3 text-slate-200 hover:border-fog" />
        </div>
        <p className="mt-4 text-sm text-fog">Start free — 10 successful analyses per month, no card required.</p>
      </div>
    </section>
  )
}
