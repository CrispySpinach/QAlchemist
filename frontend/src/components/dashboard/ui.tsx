import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react'

export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' }) {
  const styles = {
    primary: 'bg-mint text-ink hover:opacity-90',
    ghost: 'border border-edge text-slate-200 hover:border-fog',
    danger: 'border border-red-500/40 text-red-300 hover:bg-red-500/10',
  }[variant]
  return <button {...props} className={`rounded-md px-3.5 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`} />
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-200">{label}</span>
      {hint && <span className="ml-2 text-xs text-fog">{hint}</span>}
      <div className="mt-1.5">{children}</div>
      {error && <span className="mt-1 block text-xs text-red-300">{error}</span>}
    </label>
  )
}

const inputCls = 'w-full rounded-md border border-edge bg-ink px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-fog/60 focus:border-mint'

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputCls} ${props.className ?? ''}`} />
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${inputCls} min-h-24 ${props.className ?? ''}`} />
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-edge bg-panel p-5 ${className}`}>{children}</div>
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-edge p-8 text-center">
      <p className="font-medium text-white">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-fog">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null
  const message = error instanceof Error ? error.message : 'Something went wrong'
  return <p role="alert" className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">{message}</p>
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <p className="text-sm text-fog">{label}</p>
}
