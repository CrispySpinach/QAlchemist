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
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center px-4">
      <Link to="/" className="mb-8 flex items-center gap-2 font-mono font-semibold text-white">
        <span aria-hidden className="inline-block size-2.5 rounded-sm bg-mint" />
        QAlchemist
      </Link>
      <h1 className="text-xl font-semibold text-white">{isRegister ? 'Create your account' : 'Sign in'}</h1>
      <p className="mt-1 text-sm text-fog">
        {isRegister ? 'Free plan: 10 successful analyses per month.' : 'Welcome back.'}
      </p>
      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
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
      <p className="mt-4 text-sm text-fog">
        {isRegister ? 'Already have an account? ' : 'New to QAlchemist? '}
        <Link to={isRegister ? '/login' : '/register'} className="text-mint hover:underline">
          {isRegister ? 'Sign in' : 'Get started'}
        </Link>
      </p>
    </main>
  )
}
