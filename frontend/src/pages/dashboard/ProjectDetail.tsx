import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { apiClient, type Report } from '../../services/apiClient'
import { Badge } from '../../components/dashboard/Badge'
import { Button, Card, EmptyState, ErrorNote, Loading } from '../../components/dashboard/ui'

const STATUSES = ['Open', 'In Progress', 'Resolved'] as const
type StatusFilter = 'All' | (typeof STATUSES)[number]
type SourceFilter = 'All' | 'dashboard' | 'widget'

export default function ProjectDetail() {
  const { projectId } = useParams()
  const [reports, setReports] = useState<Report[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All')
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('All')

  const load = useCallback(async () => {
    if (!projectId) return
    try {
      setReports((await apiClient.listReports(projectId)).reports)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => { void load() }, [load])

  if (loading) return <Loading />
  if (error) return <ErrorNote error={error} />

  const filtered = reports.filter(
    (r) => (statusFilter === 'All' || r.status === statusFilter) && (sourceFilter === 'All' || r.source_type === sourceFilter),
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-white">Bug reports</h1>
        <Link to={`/dashboard/projects/${projectId}/reports/new`}>
          <Button>New bug report</Button>
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        <FilterGroup label="Status" options={['All', ...STATUSES] as StatusFilter[]} value={statusFilter} onChange={setStatusFilter} />
        <FilterGroup label="Source" options={['All', 'dashboard', 'widget'] as SourceFilter[]} value={sourceFilter} onChange={setSourceFilter} />
      </div>

      {reports.length === 0 ? (
        <EmptyState
          title="No bug reports"
          body="Create a manual report with screenshots and logs, or install the widget on Premium to collect reports from your users."
          action={<Link to={`/dashboard/projects/${projectId}/reports/new`}><Button>Create report</Button></Link>}
        />
      ) : filtered.length === 0 ? (
        <EmptyState title="No matches" body="No reports match the selected filters." />
      ) : (
        <div className="space-y-2">
          {filtered.map((report) => (
            <Link key={report.id} to={`/dashboard/projects/${projectId}/reports/${report.id}`} className="block">
              <Card className="flex flex-wrap items-center gap-3 transition-colors hover:border-fog">
                <Badge label={report.status} kind="status" />
                <Badge label={report.source_type} kind="neutral" />
                <p className="min-w-0 flex-1 truncate font-medium text-white">{report.title}</p>
                <p className="font-mono text-xs text-fog">{new Date(report.created_at).toISOString().slice(0, 16).replace('T', ' ')} UTC</p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

function FilterGroup<T extends string>({ label, options, value, onChange }: { label: string; options: T[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="font-mono text-xs uppercase tracking-widest text-fog">{label}</span>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className={`rounded-md border px-2.5 py-1 text-xs ${option === value ? 'border-mint bg-mint/10 text-mint' : 'border-edge text-fog hover:text-white'}`}
        >
          {option}
        </button>
      ))}
    </div>
  )
}
