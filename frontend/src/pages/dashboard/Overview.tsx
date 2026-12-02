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
      <h1 className="text-xl font-semibold text-white">Overview</h1>

      {usage && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-fog">Plan &amp; usage this period</p>
              <p className="mt-1 text-2xl font-semibold text-white">
                {usage.used} <span className="text-base font-normal text-fog">/ {usage.limit} analyses used</span>
              </p>
              <p className="mt-1 font-mono text-xs text-fog">
                {usage.plan} · {usage.remaining} remaining · resets {new Date(usage.period_end).toISOString().slice(0, 10)} (UTC)
              </p>
            </div>
            <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-edge">
              <div
                className="h-full rounded-full bg-mint"
                style={{ width: `${Math.min((usage.used / Math.max(usage.limit, 1)) * 100, 100)}%` }}
              />
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-4">
        {(['Open', 'In Progress', 'Resolved'] as const).map((status) => (
          <Card key={status}>
            <p className="text-sm text-fog">{status}</p>
            <p className="mt-1 text-2xl font-semibold text-white">{count(status)}</p>
          </Card>
        ))}
        <Card>
          <p className="text-sm text-fog">Projects</p>
          <p className="mt-1 text-2xl font-semibold text-white">{projects.length}</p>
        </Card>
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-medium text-white">Recent projects</h2>
          <Link to="/dashboard/projects" className="text-sm text-mint hover:underline">All projects</Link>
        </div>
        {projects.length === 0 ? (
          <EmptyState
            title="No projects yet"
            body="Create a project to start collecting bug reports and running AI analyses."
            action={<Link to="/dashboard/projects" className="inline-block rounded-md bg-mint px-4 py-2 text-sm font-medium text-ink">Create project</Link>}
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {projects.slice(0, 6).map((project) => (
              <Link key={project.id} to={`/dashboard/projects/${project.id}`} className="block">
                <Card className="transition-colors hover:border-fog">
                  <p className="font-medium text-white">{project.name}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-fog">{project.description ?? 'No description'}</p>
                  <p className="mt-3 font-mono text-xs text-fog">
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
