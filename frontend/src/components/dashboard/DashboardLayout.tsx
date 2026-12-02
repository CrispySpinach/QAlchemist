import { Navigate, Outlet, Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'

const nav = [
  { to: '/dashboard', label: 'Overview' },
  { to: '/dashboard/projects', label: 'Projects' },
  { to: '/dashboard/usage', label: 'Usage & Plan' },
  { to: '/dashboard/billing', label: 'Billing' },
]

export default function DashboardLayout() {
  const { user, loading, signOut } = useAuth()
  if (loading) return <div className="flex min-h-svh items-center justify-center text-fog">Loading…</div>
  if (!user) return <Navigate to="/login" replace />

  return (
    <div className="flex min-h-svh">
      <aside className="hidden w-56 shrink-0 flex-col border-r border-edge bg-panel p-4 sm:flex">
        <Link to="/" className="mb-8 flex items-center gap-2 font-mono font-semibold text-white">
          <span aria-hidden className="inline-block size-2.5 rounded-sm bg-mint" />
          QAlchemist
        </Link>
        <nav className="flex flex-col gap-1">
          {nav.map((item) => (
            <Link key={item.to} to={item.to} className="rounded-md px-3 py-2 text-sm text-fog hover:bg-ink hover:text-white">
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto border-t border-edge pt-4 text-sm">
          <p className="truncate text-fog">{user.email}</p>
          <button type="button" onClick={() => void signOut()} className="mt-2 text-fog hover:text-white">
            Sign out
          </button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-edge px-4 sm:px-6">
          <div className="flex gap-4 overflow-x-auto sm:hidden">
            {nav.map((item) => (
              <Link key={item.to} to={item.to} className="whitespace-nowrap text-sm text-fog hover:text-white">
                {item.label}
              </Link>
            ))}
          </div>
          <span className="hidden text-sm text-fog sm:block">Dashboard</span>
          <button type="button" onClick={() => void signOut()} className="text-sm text-fog hover:text-white sm:hidden">
            Sign out
          </button>
        </header>
        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
