import { Link } from 'react-router-dom'
import { GetStartedLink, SignInLink } from './CTALinks'

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-edge bg-ink/80 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2 font-mono text-base font-semibold text-white">
          <span aria-hidden className="inline-block size-2.5 rounded-sm bg-mint" />
          QAlchemist
        </Link>
        <div className="flex items-center gap-2 text-sm">
          <a href="#how-it-works" className="hidden rounded-md px-3 py-2 text-fog hover:text-white sm:block">How it works</a>
          <a href="#pricing" className="hidden rounded-md px-3 py-2 text-fog hover:text-white sm:block">Pricing</a>
          <a href="#faq" className="hidden rounded-md px-3 py-2 text-fog hover:text-white sm:block">FAQ</a>
          <SignInLink className="rounded-md px-3 py-2 text-fog hover:text-white" />
          <GetStartedLink className="rounded-md bg-mint px-3.5 py-2 font-medium text-ink hover:opacity-90" />
        </div>
      </nav>
    </header>
  )
}
