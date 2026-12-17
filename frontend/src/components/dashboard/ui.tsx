import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react'

export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' }) {
  const styles = {
    primary: 'bg-coral font-bold text-night hover-coral',
    ghost: 'border border-line text-label hover-ink hover-border-coal',
    danger: 'border border-red-400 text-red-800 hover:bg-red-50',
  }[variant]
  return (
    <button
      {...props}
      className={`btn-press landing-focus inline-block px-3.5 py-2.5 text-center font-mono text-[11px] uppercase leading-none tracking-[0.1em] disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
    />
  )
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-label">{label}</span>
      {hint && <span className="ml-2 font-mono text-[10px] tracking-normal text-label/80">{hint}</span>}
      <div className="mt-2">{children}</div>
      {error && <span className="mt-1.5 block text-xs text-red-800">{error}</span>}
    </label>
  )
}

const inputCls =
  'w-full border border-label/70 bg-paper px-3 py-2.5 text-sm text-coal outline-none transition-colors duration-150 placeholder:text-label/50 focus:border-coal focus-visible:ring-2 focus-visible:ring-coal/20'

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputCls} ${props.className ?? ''}`} />
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${inputCls} min-h-24 ${props.className ?? ''}`} />
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`border border-line bg-paper p-5 sm:p-6 ${className}`}>{children}</div>
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="border border-dashed border-line p-8 text-center">
      <p className="font-display text-lg font-bold tracking-[-0.01em] text-coal">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-body">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null
  const message = error instanceof Error ? error.message : 'Something went wrong'
  return <p role="alert" className="border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{message}</p>
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-label">{label}</p>
}
