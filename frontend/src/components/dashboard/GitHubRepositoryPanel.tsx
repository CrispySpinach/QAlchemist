import { useCallback, useEffect, useState } from 'react'
import { apiClient, ApiError, type ProjectGitHubData } from '../../services/apiClient'
import { Badge } from './Badge'
import { Button, Card, ErrorNote, Field, Input } from './ui'

const GITHUB_ERRORS: Record<string, string> = {
  GITHUB_NOT_FOUND: 'Repository or branch not found. Check the name and that it is public (or that the server has access).',
  GITHUB_RATE_LIMITED: 'GitHub rate limit reached. Try again later or configure a server-side GitHub token.',
  GITHUB_UNAUTHORIZED: 'GitHub rejected the configured credentials. Check the server GitHub token.',
  GITHUB_UNAVAILABLE: 'GitHub is unreachable right now. Try again shortly.',
}

export function GitHubRepositoryPanel({ projectId, onLinkedChange }: { projectId: string; onLinkedChange?: (linked: boolean) => void }) {
  const [data, setData] = useState<ProjectGitHubData | null>(null)
  const [repository, setRepository] = useState('')
  const [branch, setBranch] = useState<string | undefined>()
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const describe = (err: unknown) =>
    err instanceof ApiError && GITHUB_ERRORS[err.code] ? new Error(GITHUB_ERRORS[err.code]) : err

  const load = useCallback(async (selected?: string) => {
    try {
      setData(await apiClient.getProjectGitHub(projectId, selected))
      setError(null)
    } catch (err) {
      setError(describe(err))
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => { void load() }, [load])

  const link = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!repository.trim()) return
    setBusy(true)
    setError(null)
    try {
      const linked = await apiClient.linkProjectGitHub(projectId, repository.trim())
      setData(linked)
      setBranch(linked.selectedBranch ?? undefined)
      setRepository('')
      onLinkedChange?.(true)
    } catch (err) {
      setError(describe(err))
    } finally {
      setBusy(false)
    }
  }

  const unlink = async () => {
    setBusy(true)
    setError(null)
    try {
      await apiClient.unlinkProjectGitHub(projectId)
      setData({ repository: null, branches: [], commits: [], selectedBranch: null })
      setBranch(undefined)
      onLinkedChange?.(false)
    } catch (err) {
      setError(describe(err))
    } finally {
      setBusy(false)
    }
  }

  const selectBranch = async (next: string) => {
    setBranch(next)
    setError(null)
    try {
      setData(await apiClient.getProjectGitHub(projectId, next))
    } catch (err) {
      setError(describe(err))
    }
  }

  if (loading) return <Card><p className="text-sm text-body">Loading repository…</p></Card>

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-label">GitHub repository</p>
          {data?.repository ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <a href={data.repository.htmlUrl} target="_blank" rel="noreferrer" className="landing-focus font-semibold text-coal underline-offset-2 hover:underline">
                {data.repository.fullName}
              </a>
              <Badge label={data.repository.private ? 'private' : 'public'} kind="neutral" />
              {data.repository.description && <span className="text-sm text-body">{data.repository.description}</span>}
            </div>
          ) : (
            <p className="mt-2 text-sm text-body">Link a repository to read its branches and commit history alongside bug reports.</p>
          )}
        </div>
        {data?.repository && (
          <Button variant="ghost" onClick={() => void unlink()} disabled={busy}>
            {busy ? 'Working…' : 'Unlink'}
          </Button>
        )}
      </div>

      <ErrorNote error={error} />

      {!data?.repository ? (
        <form onSubmit={link} className="mt-4 max-w-lg space-y-3">
          <Field label="Repository" hint="owner/repo or full GitHub URL">
            <Input value={repository} onChange={(e) => setRepository(e.target.value)} placeholder="octocat/Hello-World" />
          </Field>
          <Button type="submit" disabled={busy || !repository.trim()}>
            {busy ? 'Linking…' : 'Link repository'}
          </Button>
        </form>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-label">Branch</span>
            <select
              value={branch ?? data.selectedBranch ?? ''}
              onChange={(e) => void selectBranch(e.target.value)}
              className="border border-label/70 bg-paper px-3 py-2 text-sm text-coal outline-none focus:border-coal"
            >
              {data.branches.length === 0 && <option value="">{data.selectedBranch ?? 'default'}</option>}
              {data.branches.map((b) => (
                <option key={b.name} value={b.name}>{b.name}{b.protected ? ' (protected)' : ''}</option>
              ))}
            </select>
            <span className="font-mono text-[11px] text-label">{data.branches.length} branch{data.branches.length === 1 ? '' : 'es'}</span>
          </div>

          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-label">Recent commits</p>
            {data.commits.length === 0 ? (
              <p className="mt-2 text-sm text-body">No commits found for this branch.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line border border-line">
                {data.commits.map((commit) => (
                  <li key={commit.sha} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2.5">
                    <a href={commit.url} target="_blank" rel="noreferrer" className="landing-focus font-mono text-[11px] text-coral hover:underline">
                      {commit.shortSha}
                    </a>
                    <p className="min-w-0 flex-1 truncate text-sm text-coal">{commit.message}</p>
                    <span className="font-mono text-[11px] text-label">{commit.authorLogin ?? commit.authorName}</span>
                    <span className="font-mono text-[11px] text-label">
                      {commit.date ? new Date(commit.date).toISOString().slice(0, 16).replace('T', ' ') : '—'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}
