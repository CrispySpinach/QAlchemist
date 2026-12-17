import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient, type Project, type Report, type Usage } from '../../services/apiClient'
import { Card, EmptyState, ErrorNote, Loading } from '../../components/dashboard/ui'

export default function Overview() {
  const [projects, setProjects] = useState<Project[]>([])
  const [reportsByProject, setReportsByProject] = useState<Record<string, Report[]>>({})
  const [usage, setUsage] = useState<Usage | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const load = async () => {
      try {
        const { projects } = await apiClient.listProjects()
        setProjects(projects)
        const pairs = await Promise.all(projects.map(async (p) => [p.id, (await apiClient.listReports(p.id)).reports] as const))
        setReportsByProject(Object.fromEntries(pairs))
        setUsage(await apiClient.usage())
      } catch (err) {
        setError(err)
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [])

  if (loading) return <Loading />
  if (error) return <ErrorNote error={error} />

  const allReports = Object.values(reportsByProject).flat()
  const count = (status: string) => allReports.filter((r) => r.status === status).length

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-black tracking-[-0.035em] text-coal">Overview</h1>

      {usage && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-label">Plan &amp; usage this period</p>
              <p className="mt-2 font-display text-3xl font-black leading-none tracking-[-0.03em] text-coal">
                {usage.used} <span className="font-sans text-base font-normal tracking-normal text-body">/ {usage.limit} analyses used</span>
              </p>
              <p className="mt-2 font-mono text-[11px] text-label">
                {usage.plan} · {usage.remaining} remaining · resets {new Date(usage.period_end).toISOString().slice(0, 10)} (UTC)
              </p>
            </div>
            <div className="h-2 w-full max-w-xs overflow-hidden bg-line">
              <div
                className="h-full bg-coral"
                style={{ width: `${Math.min((usage.used / Math.max(usage.limit, 1)) * 100, 100)}%` }}
              />
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-px border border-line bg-line sm:grid-cols-4">
        {(['Open', 'In Progress', 'Resolved'] as const).map((status) => (
          <div key={status} className="bg-paper p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-label">{status}</p>
            <p className="mt-2 font-display text-3xl font-black leading-none tracking-[-0.03em] text-coal">{count(status)}</p>
          </div>
        ))}
        <div className="bg-paper p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-label">Projects</p>
          <p className="mt-2 font-display text-3xl font-black leading-none tracking-[-0.03em] text-coal">{projects.length}</p>
        </div>
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-coal">Recent projects</h2>
          <Link
            to="/dashboard/projects"
            className="landing-focus font-mono text-[11px] uppercase tracking-[0.12em] text-label underline decoration-coral decoration-2 underline-offset-4 transition-colors duration-150 hover-ink"
          >
            All projects
          </Link>
        </div>
        {projects.length === 0 ? (
          <EmptyState
            title="No projects yet"
            body="Create a project to start collecting bug reports and running AI analyses."
            action={
              <Link
                to="/dashboard/projects"
                className="btn-press landing-focus inline-block bg-coral px-4 py-2.5 font-mono text-[11px] font-bold uppercase leading-none tracking-[0.1em] text-night hover-coral"
              >
                Create project
              </Link>
            }
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {projects.slice(0, 6).map((project) => (
              <Link key={project.id} to={`/dashboard/projects/${project.id}`} className="landing-focus block">
                <Card className="h-full transition-colors duration-150 hover-border-coal">
                  <p className="font-semibold text-coal">{project.name}</p>
                  <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-body">{project.description ?? 'No description'}</p>
                  <p className="mt-4 font-mono text-[11px] text-label">
                    {reportsByProject[project.id]?.length ?? 0} reports
                  </p>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
