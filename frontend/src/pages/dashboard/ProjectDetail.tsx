import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { apiClient, type Report } from '../../services/apiClient'
import { Badge } from '../../components/dashboard/Badge'
import { GitHubRepositoryPanel } from '../../components/dashboard/GitHubRepositoryPanel'
import { ProjectKeyPanel } from '../../components/dashboard/ProjectKeyPanel'
import { Card, EmptyState, ErrorNote, Loading } from '../../components/dashboard/ui'

const STATUSES = ['Open', 'In Progress', 'Resolved'] as const
type StatusFilter = 'All' | (typeof STATUSES)[number]
type SourceFilter = 'All' | 'dashboard' | 'widget'

export default function ProjectDetail() {
  const { projectId } = useParams()
  const location = useLocation()
  const newProjectKey = (location.state as { newProjectKey?: string } | null)?.newProjectKey ?? null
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
        <h1 className="font-display text-3xl font-black tracking-[-0.035em] text-coal">Bug reports</h1>
        <Link
          to={`/dashboard/projects/${projectId}/reports/new`}
          className="btn-press landing-focus inline-block bg-coral px-3.5 py-2.5 font-mono text-[11px] font-bold uppercase leading-none tracking-[0.1em] text-night hover-coral"
        >
          New bug report
        </Link>
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <FilterGroup label="Status" options={['All', ...STATUSES] as StatusFilter[]} value={statusFilter} onChange={setStatusFilter} />
        <FilterGroup label="Source" options={['All', 'dashboard', 'widget'] as SourceFilter[]} value={sourceFilter} onChange={setSourceFilter} />
      </div>

      {projectId && <ProjectKeyPanel projectId={projectId} initialKey={newProjectKey} />}

      {projectId && <GitHubRepositoryPanel projectId={projectId} />}

      {reports.length === 0 ? (
        <EmptyState
          title="No bug reports"
          body="Create a manual report with screenshots and logs, or install the widget on Premium to collect reports from your users."
          action={
            <Link
              to={`/dashboard/projects/${projectId}/reports/new`}
              className="btn-press landing-focus inline-block bg-coral px-3.5 py-2.5 font-mono text-[11px] font-bold uppercase leading-none tracking-[0.1em] text-night hover-coral"
            >
              Create report
            </Link>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState title="No matches" body="No reports match the selected filters." />
      ) : (
        <div className="divide-y divide-line border border-line">
          {filtered.map((report) => (
            <Link
              key={report.id}
              to={`/dashboard/projects/${projectId}/reports/${report.id}`}
              className="landing-focus block transition-colors duration-150 hover:bg-rule/40"
            >
              <Card className="flex flex-wrap items-center gap-3 border-0">
                <Badge label={report.status} kind="status" />
                <Badge label={report.source_type} kind="neutral" />
                <p className="min-w-0 flex-1 truncate font-semibold text-coal">{report.title}</p>
                <p className="font-mono text-[11px] text-label">{new Date(report.created_at).toISOString().slice(0, 16).replace('T', ' ')} UTC</p>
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
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-label">{label}</span>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className={`landing-focus border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors duration-150 ${
            option === value
              ? 'border-coal bg-coal text-paper'
              : 'border-line text-label hover-ink hover-border-coal'
          }`}
        >
          {option}
        </button>
      ))}
    </div>
  )
}
