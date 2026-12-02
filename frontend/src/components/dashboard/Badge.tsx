const severityStyles: Record<string, string> = {
  Critical: 'bg-red-500/15 text-red-300 border-red-500/30',
  High: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  Medium: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Low: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
}

const statusStyles: Record<string, string> = {
  Open: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  'In Progress': 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Resolved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  completed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  processing: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  failed: 'bg-red-500/15 text-red-300 border-red-500/30',
}

export function Badge({ label, kind }: { label: string; kind: 'severity' | 'status' | 'neutral' }) {
  const cls = kind === 'neutral' ? 'bg-edge text-fog border-edge' : (kind === 'severity' ? severityStyles : statusStyles)[label] ?? 'bg-edge text-fog border-edge'
  return <span className={`inline-block rounded-full border px-2 py-0.5 font-mono text-xs ${cls}`}>{label}</span>
}
