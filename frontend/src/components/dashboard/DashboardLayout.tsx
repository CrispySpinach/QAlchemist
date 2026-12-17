import { Navigate, NavLink, Outlet, Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'

const nav = [
  { to: '/dashboard', label: 'Overview', end: true },
  { to: '/dashboard/projects', label: 'Projects', end: false },
  { to: '/dashboard/usage', label: 'Usage & Plan', end: false },
  { to: '/dashboard/billing', label: 'Billing', end: false },
]

export default function DashboardLayout() {
  const { user, loading, signOut } = useAuth()
  if (loading)
    return (
      <div className="flex min-h-svh items-center justify-center bg-paper font-mono text-[11px] uppercase tracking-[0.14em] text-label">
        Loading…
      </div>
    )
  if (!user) return <Navigate to="/login" replace />

  return (
    <div className="flex min-h-svh bg-paper text-coal">
      <aside className="sticky top-0 hidden h-svh w-56 shrink-0 flex-col border-r border-line bg-paper p-4 sm:flex">
        <Link
          to="/"
          className="landing-focus mb-8 inline-flex items-end gap-1 pr-1 font-display text-lg font-black uppercase leading-none tracking-[-0.04em] text-coal"
        >
          QAlchemist
          <span aria-hidden className="mb-0.5 inline-block size-1.5 bg-coral" />
        </Link>
        <nav aria-label="Dashboard" className="flex flex-col">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `landing-focus border-l-2 px-3 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors duration-150 ${
                  isActive ? 'border-coral text-coal' : 'border-transparent text-label hover-ink'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto border-t border-line pt-4">
          <p className="truncate font-mono text-[11px] text-label">{user.email}</p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="landing-focus mt-2 font-mono text-[11px] uppercase tracking-[0.12em] text-label transition-colors duration-150 hover-ink"
          >
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-paper/95 px-4 backdrop-blur sm:gap-4 sm:px-6">
          <div className="flex min-w-0 flex-1 gap-4 overflow-x-auto sm:hidden">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `landing-focus whitespace-nowrap pb-0.5 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors duration-150 ${
                    isActive
                      ? 'text-coal underline decoration-coral decoration-2 underline-offset-4'
                      : 'text-label hover-ink'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
          <span className="hidden font-mono text-[11px] uppercase tracking-[0.14em] text-label sm:block">Dashboard</span>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Link
              to="/"
              className="btn-press landing-focus border border-line px-2.5 py-2 font-mono text-[10px] uppercase leading-none tracking-[0.1em] text-label transition-colors duration-150 hover-ink hover-border-coal sm:px-3 sm:text-[11px]"
            >
              ← Homepage
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="landing-focus font-mono text-[10px] uppercase tracking-[0.12em] text-label transition-colors duration-150 hover-ink sm:hidden"
            >
              Sign out
            </button>
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
