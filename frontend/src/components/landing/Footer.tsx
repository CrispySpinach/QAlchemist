import { Link } from 'react-router-dom'
import { GetStartedLink } from '../CTALinks'

const links = [
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Features', href: '#features' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'FAQ', href: '#faq' },
]

export function Footer() {
  return (
    <footer className="border-t border-line bg-paper">
      <div className="mx-auto max-w-6xl border-x border-line px-4 py-12 sm:px-6">
        <div className="flex flex-col gap-8 sm:flex-row sm:justify-between">
          <div>
            <p className="flex items-end gap-1 font-display text-lg font-black uppercase tracking-[-0.04em] text-coal">
              QAlchemist
              <span aria-hidden className="mb-0.5 inline-block size-1.5 bg-coral" />
            </p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-body">
              Turning raw evidence into actionable engineering insights.
            </p>
            <GetStartedLink className="btn-press landing-focus mt-5 inline-block bg-coral px-4 py-3 font-mono text-[11px] font-bold uppercase leading-none tracking-[0.1em] text-night hover-coral" />
          </div>
          <nav aria-label="Footer" className="flex flex-col items-start gap-2.5">
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="landing-focus font-mono text-[11px] uppercase tracking-[0.12em] text-label transition-colors duration-150 hover-ink"
              >
                {link.label}
              </a>
            ))}
            <Link
              to="/login"
              className="landing-focus font-mono text-[11px] uppercase tracking-[0.12em] text-label transition-colors duration-150 hover-ink"
            >
              Sign in
            </Link>
          </nav>
        </div>
        <p className="mt-10 border-t border-line pt-6 text-xs leading-relaxed text-label">
          QAlchemist is an AI-assisted QA tool. Analysis output contains hypotheses based on the evidence you supply —
          always review findings before acting on them. Widget submissions only include what the reporter explicitly
          provides. No testimonials, customer names, or usage statistics are shown on this page because none have been
          collected yet.
        </p>
      </div>
    </footer>
  )
}
