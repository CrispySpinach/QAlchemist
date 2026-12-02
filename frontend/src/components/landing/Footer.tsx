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
    <footer className="border-t border-edge">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="flex flex-col gap-8 sm:flex-row sm:justify-between">
          <div>
            <p className="flex items-center gap-2 font-mono font-semibold text-white">
              <span aria-hidden className="inline-block size-2.5 rounded-sm bg-mint" />
              QAlchemist
            </p>
            <p className="mt-2 max-w-sm text-sm text-fog">
              Turning raw evidence into actionable engineering insights.
            </p>
            <GetStartedLink className="mt-4 inline-block rounded-lg bg-mint px-4 py-2 text-sm font-medium text-ink hover:opacity-90" />
          </div>
          <nav aria-label="Footer" className="flex flex-col gap-2 text-sm">
            {links.map((link) => (
              <a key={link.href} href={link.href} className="text-fog hover:text-white">{link.label}</a>
            ))}
            <Link to="/login" className="text-fog hover:text-white">Sign In</Link>
          </nav>
        </div>
        <p className="mt-10 border-t border-edge pt-6 text-xs leading-relaxed text-fog">
          QAlchemist is an AI-assisted QA tool. Analysis output contains hypotheses based on the evidence
          you supply — always review findings before acting on them. Widget submissions only include what
          the reporter explicitly provides. No testimonials, customer names, or usage statistics are shown
          on this page because none have been collected yet.
        </p>
      </div>
    </footer>
  )
}
