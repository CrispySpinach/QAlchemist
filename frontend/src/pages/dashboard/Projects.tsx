import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient, ApiError, type Project } from '../../services/apiClient'
import { Button, Card, EmptyState, ErrorNote, Field, Input, Loading, Textarea } from '../../components/dashboard/ui'

export default function Projects() {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [creating, setCreating] = useState(false)
  const [showForm, setShowForm] = useState(false)

  const load = async () => {
    try {
      setProjects((await apiClient.listProjects()).projects)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setCreating(true)
    setError(null)
    try {
      await apiClient.createProject({ name: name.trim(), description: description.trim() || undefined })
      setName('')
      setDescription('')
      setShowForm(false)
      await load()
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'VALIDATION_ERROR' ? new Error('Project name is required (max 150 chars)') : err)
    } finally {
      setCreating(false)
    }
  }

  if (loading) return <Loading />

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-white">Projects</h1>
        <Button onClick={() => setShowForm((v) => !v)}>{showForm ? 'Cancel' : 'New project'}</Button>
      </div>

      {showForm && (
        <Card>
          <form onSubmit={create} className="max-w-lg space-y-4">
            <Field label="Name">
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={150} placeholder="Web app QA" />
            </Field>
            <Field label="Description" hint="optional">
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={5000} />
            </Field>
            <ErrorNote error={error} />
            <Button type="submit" disabled={creating || !name.trim()}>
              {creating ? 'Creating…' : 'Create project'}
            </Button>
          </form>
        </Card>
      )}

      {!showForm && <ErrorNote error={error} />}

      {projects.length === 0 && !showForm ? (
        <EmptyState
          title="No projects yet"
          body="A project groups your bug reports, evidence, and analyses."
          action={<Button onClick={() => setShowForm(true)}>Create your first project</Button>}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <Link key={project.id} to={`/dashboard/projects/${project.id}`}>
              <Card className="transition-colors hover:border-fog">
                <p className="font-medium text-white">{project.name}</p>
                <p className="mt-1 line-clamp-2 text-sm text-fog">{project.description ?? 'No description'}</p>
                <p className="mt-3 font-mono text-xs text-fog">Created {new Date(project.created_at).toISOString().slice(0, 10)}</p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
