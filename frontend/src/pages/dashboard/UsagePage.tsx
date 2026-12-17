import { useEffect, useState } from 'react'
import { apiClient, type Usage } from '../../services/apiClient'
import { Card, ErrorNote, Loading } from '../../components/dashboard/ui'

export default function UsagePage() {
  const [usage, setUsage] = useState<Usage | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    apiClient.usage().then(setUsage).catch(setError).finally(() => setLoading(false))
  }, [])

  if (loading) return <Loading />
  if (error) return <ErrorNote error={error} />
  if (!usage) return null

  const pct = Math.min((usage.used / Math.max(usage.limit, 1)) * 100, 100)

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="font-display text-3xl font-black tracking-[-0.035em] text-coal">Usage &amp; plan</h1>
      <Card>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-label">Effective plan</p>
            <p className="mt-2 font-display text-3xl font-black leading-none tracking-[-0.03em] text-coal">{usage.plan}</p>
          </div>
          <div className="text-right">
            <p className="font-display text-3xl font-black leading-none tracking-[-0.03em] text-coal">
              {usage.used}<span className="font-sans text-base font-normal tracking-normal text-body"> / {usage.limit}</span>
            </p>
            <p className="mt-1.5 text-sm text-body">{usage.remaining} remaining</p>
          </div>
        </div>
        <div className="mt-4 h-2 overflow-hidden bg-line">
          <div className="h-full bg-coral" style={{ width: `${pct}%` }} />
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 text-sm">
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-label">Period start</dt>
            <dd className="mt-1.5 font-mono text-[11px] text-coal">{usage.period_start.replace('T', ' ').slice(0, 16)} UTC</dd>
          </div>
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-label">Resets at</dt>
            <dd className="mt-1.5 font-mono text-[11px] text-coal">{usage.period_end.replace('T', ' ').slice(0, 16)} UTC</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs leading-relaxed text-label">
          Only successful analyses consume quota — failed analyses are free. All values come from the backend; the quota
          period is the calendar month in UTC.
        </p>
      </Card>
    </div>
  )
}
