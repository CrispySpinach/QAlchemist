import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { GetStartedLink, SignInLink } from './CTALinks'
import { useAuth } from '../hooks/useAuth'

const links = [
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Features', href: '#features' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'FAQ', href: '#faq' },
]

const closeMenu = (e: React.MouseEvent<HTMLElement>) => {
  e.currentTarget.closest('details')?.removeAttribute('open')
}

export function Navbar() {
  const { user, signOut } = useAuth()
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 border-x border-line px-4 sm:px-6">
        <Link
          to="/"
          className="landing-focus inline-flex items-end gap-1 pr-1 font-display text-lg font-black uppercase leading-none tracking-[-0.04em] text-coal"
        >
          QAlchemist
          <span aria-hidden className="mb-0.5 inline-block size-1.5 bg-coral" />
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-4 lg:flex">
          {links.map((link, i) => (
            <Fragment key={link.href}>
              {i > 0 && <span aria-hidden className="h-3 w-px bg-line" />}
              <a
                href={link.href}
                className="landing-focus font-mono text-[11px] uppercase tracking-[0.12em] text-label transition-colors duration-150 hover-ink"
              >
                {link.label}
              </a>
            </Fragment>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-4">
          {user ? (
            <Link
              to="/dashboard"
              className="landing-focus hidden items-center gap-2 border border-line px-2.5 py-1.5 transition-colors duration-150 hover-border-coal sm:flex"
            >
              <span
                aria-hidden
                className="flex size-5 shrink-0 items-center justify-center bg-coal font-mono text-[10px] font-bold uppercase text-paper"
              >
                {user.email.slice(0, 1)}
              </span>
              <span className="max-w-36 truncate font-mono text-[11px] text-coal">{user.email}</span>
            </Link>
          ) : (
            <SignInLink className="landing-focus hidden px-1 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-label transition-colors duration-150 hover-ink sm:block" />
          )}
          {user ? (
            <button
              type="button"
              onClick={() => void signOut()}
              className="btn-press landing-focus bg-coral px-3.5 py-2.5 font-mono text-[11px] font-bold uppercase leading-none tracking-[0.1em] text-night hover-coral"
            >
              Log out
            </button>
          ) : (
            <GetStartedLink className="btn-press landing-focus bg-coral px-3.5 py-2.5 font-mono text-[11px] font-bold uppercase leading-none tracking-[0.1em] text-night hover-coral" />
          )}

          <details className="relative lg:hidden">
            <summary className="landing-focus flex cursor-pointer list-none items-center border border-line px-2.5 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-coal [&::-webkit-details-marker]:hidden">
              Menu
            </summary>
            <nav
              aria-label="Mobile"
              className="absolute right-0 top-full z-50 mt-2 flex w-48 flex-col border border-line bg-paper p-1.5"
            >
              {links.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={closeMenu}
                  className="landing-focus px-3 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-label transition-colors duration-150 hover-ink"
                >
                  {link.label}
                </a>
              ))}
              {user ? (
                <Link
                  to="/dashboard"
                  onClick={closeMenu}
                  className="landing-focus border-t border-rule px-3 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-label transition-colors duration-150 hover-ink"
                >
                  Dashboard
                </Link>
              ) : (
                <Link
                  to="/login"
                  onClick={closeMenu}
                  className="landing-focus border-t border-rule px-3 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-label transition-colors duration-150 hover-ink"
                >
                  Sign in
                </Link>
              )}
            </nav>
          </details>
        </div>
      </div>
    </header>
  )
}
