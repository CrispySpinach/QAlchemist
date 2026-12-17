import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiClient, ApiError } from '../services/apiClient'
import { useAuth } from '../hooks/useAuth'
import { Button, ErrorNote, Field, Input } from '../components/dashboard/ui'

export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const isRegister = mode === 'register'
  const { refresh } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})
  const [submitting, setSubmitting] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const next: typeof fieldErrors = {}
    if (!/^\S+@\S+\.\S+$/.test(email)) next.email = 'Enter a valid email address'
    if (password.length < 8) next.password = 'Password must be at least 8 characters'
    setFieldErrors(next)
    if (Object.keys(next).length) return

    setSubmitting(true)
    setError(null)
    try {
      if (isRegister) await apiClient.register({ email, password })
      else await apiClient.login({ email, password })
      await refresh()
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? new Error('Invalid email or password') : err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-svh flex-col bg-paper font-sans text-coal">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between border-x border-line px-4 sm:px-6">
          <Link
            to="/"
            className="landing-focus inline-flex items-end gap-1 pr-1 font-display text-lg font-black uppercase leading-none tracking-[-0.04em] text-coal"
          >
            QAlchemist
            <span aria-hidden className="mb-0.5 inline-block size-1.5 bg-coral" />
          </Link>
          <Link
            to="/"
            className="landing-focus font-mono text-[11px] uppercase tracking-[0.12em] text-label transition-colors duration-150 hover-ink"
          >
            ← Back to site
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:py-16">
        <div className="relative w-full max-w-md">
          <div aria-hidden className="absolute inset-0 translate-x-3 -translate-y-3 bg-coral" />
          <div className="relative border border-line bg-paper p-6 sm:p-8">
            <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-label">
              <span aria-hidden className="size-1.5 bg-coral" />
              {isRegister ? 'Starter account' : 'Account access'}
            </p>
            <h1 className="mt-4 font-display text-4xl font-black leading-[0.95] tracking-[-0.035em] text-coal">
              {isRegister ? 'Create your account' : 'Sign in'}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-body">
              {isRegister ? 'Free plan: 10 successful analyses per month.' : 'Welcome back.'}
            </p>

            <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
              <Field label="Email" error={fieldErrors.email}>
                <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label="Password" error={fieldErrors.password} hint={isRegister ? 'min. 8 characters' : undefined}>
                <Input
                  type="password"
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
              <ErrorNote error={error} />
              <Button type="submit" disabled={submitting} className="w-full">
                {submitting ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
              </Button>
            </form>

            <p className="mt-5 border-t border-line pt-4 text-sm text-body">
              {isRegister ? 'Already have an account? ' : 'New to QAlchemist? '}
              <Link
                to={isRegister ? '/login' : '/register'}
                className="landing-focus font-semibold text-coal underline decoration-coral decoration-2 underline-offset-4 transition-colors duration-150 hover-ink"
              >
                {isRegister ? 'Sign in' : 'Get started'}
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}
