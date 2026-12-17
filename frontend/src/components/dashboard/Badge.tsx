const severityStyles: Record<string, string> = {
  Critical: 'bg-red-50 text-red-900 border-red-300',
  High: 'bg-orange-50 text-orange-900 border-orange-300',
  Medium: 'bg-amber-50 text-amber-900 border-amber-300',
  Low: 'bg-teal-50 text-teal-900 border-teal-300',
}

const statusStyles: Record<string, string> = {
  Open: 'bg-sky-50 text-sky-900 border-sky-300',
  'In Progress': 'bg-amber-50 text-amber-900 border-amber-300',
  Resolved: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  completed: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  processing: 'bg-sky-50 text-sky-900 border-sky-300',
  failed: 'bg-red-50 text-red-900 border-red-300',
}

export function Badge({ label, kind }: { label: string; kind: 'severity' | 'status' | 'neutral' }) {
  const cls =
    kind === 'neutral'
      ? 'border-line bg-rule text-coal'
      : ((kind === 'severity' ? severityStyles : statusStyles)[label] ?? 'border-line bg-rule text-coal')
  return (
    <span className={`inline-block border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] ${cls}`}>
      {label}
    </span>
  )
}
