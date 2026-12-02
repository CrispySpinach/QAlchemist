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
      <h1 className="text-xl font-semibold text-white">Usage &amp; plan</h1>
      <Card>
        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-fog">Effective plan</p>
            <p className="mt-1 text-2xl font-semibold text-white">{usage.plan}</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-semibold text-white">
              {usage.used}<span className="text-base font-normal text-fog"> / {usage.limit}</span>
            </p>
            <p className="text-sm text-fog">{usage.remaining} remaining</p>
          </div>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-edge">
          <div className="h-full rounded-full bg-mint" style={{ width: `${pct}%` }} />
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-fog">Period start</dt>
            <dd className="font-mono text-slate-200">{usage.period_start.replace('T', ' ').slice(0, 16)} UTC</dd>
          </div>
          <div>
            <dt className="text-fog">Resets at</dt>
            <dd className="font-mono text-slate-200">{usage.period_end.replace('T', ' ').slice(0, 16)} UTC</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs text-fog">
          Only successful analyses consume quota — failed analyses are free. All values come from the backend; the quota
          period is the calendar month in UTC.
        </p>
      </Card>
    </div>
  )
}
