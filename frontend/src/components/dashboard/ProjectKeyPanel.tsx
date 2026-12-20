import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient, type WidgetIntegration } from '../../services/apiClient'
import { Badge } from './Badge'
import { Button, Card, ErrorNote } from './ui'

export function ProjectKeyPanel({ projectId, initialKey }: { projectId: string; initialKey?: string | null }) {
  const [widget, setWidget] = useState<WidgetIntegration | null>(null)
  const [premium, setPremium] = useState(false)
  const [key, setKey] = useState<string | null>(initialKey ?? null)
  const [error, setError] = useState<unknown>(null)
  const [rotating, setRotating] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let cancelled = false
    apiClient
      .getWidget(projectId)
      .then((data) => {
        if (cancelled) return
        setWidget(data.widget)
        setPremium(data.premium)
      })
      .catch((err) => {
        if (!cancelled) setError(err)
      })
    return () => {
      cancelled = true
    }
  }, [projectId])

  const rotate = async () => {
    setRotating(true)
    setError(null)
    setCopied(false)
    try {
      const result = await apiClient.rotateWidgetKey(projectId)
      setKey(result.project_key)
      setWidget((current) =>
        current
          ? { ...current, key_prefix: result.key_prefix }
          : { key_prefix: result.key_prefix, allowed_domains: [], enabled: false },
      )
    } catch (err) {
      setError(err)
    } finally {
      setRotating(false)
    }
  }

  const copy = async () => {
    if (!key) return
    try {
      await navigator.clipboard.writeText(key)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard can be unavailable; the key remains selectable */
    }
  }

  const displayKey = key ?? `${widget?.key_prefix ?? 'qak_pub_'}…`

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-label">Project key · npm SDK</p>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-body">
            Use this public project key in <code className="font-mono text-xs text-coal">@qalchemist/bug-report</code> to
            send widget reports to this backend. It identifies the project only — never use it as a secret.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {widget && <Badge label={widget.enabled ? 'enabled' : 'disabled'} kind={widget.enabled ? 'status' : 'neutral'} />}
          <Button variant="ghost" onClick={() => void rotate()} disabled={rotating}>
            {rotating ? 'Generating…' : widget ? 'Rotate key' : 'Generate key'}
          </Button>
        </div>
      </div>

      <ErrorNote error={error} />

      <div className="mt-4 border border-line bg-paper p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <code className="break-all font-mono text-xs text-coal">{displayKey}</code>
          <div className="flex items-center gap-2">
            {key && (
              <Button variant="ghost" onClick={() => void copy()} className="px-2 py-1.5 text-[10px]">
                {copied ? 'Copied' : 'Copy key'}
              </Button>
            )}
          </div>
        </div>
        {key ? (
          <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.1em] text-coral">
            Shown once — store it now; rotating invalidates this key.
          </p>
        ) : (
          <p className="mt-2 text-xs leading-relaxed text-label">
            Full keys are only shown when generated. Rotate to create a new key for this existing project.
          </p>
        )}
      </div>

      <div className="mt-4 grid gap-3 text-xs leading-relaxed text-body sm:grid-cols-2">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-label">Install</p>
          <pre className="mt-1 overflow-x-auto border border-line bg-night px-3 py-2 font-mono text-[11px] text-paper">
            npm install @qalchemist/bug-report
          </pre>
        </div>
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-label">Send reports from your app</p>
          <pre className="mt-1 overflow-x-auto border border-line bg-night px-3 py-2 font-mono text-[11px] text-paper">
            {`createQAlchemistWidget({\n  projectKey: '${displayKey}',\n  apiBaseUrl: '<backend-url>',\n})`}
          </pre>
        </div>
      </div>

      <p className="mt-4 text-xs leading-relaxed text-label">
        {widget?.enabled
          ? 'Widget submissions are enabled for the configured domains.'
          : 'Widget submissions stay disabled until you enable the widget and set allowed domains in '}
        {!widget?.enabled && (
          <Link to="/dashboard/billing" className="landing-focus text-coral underline-offset-2 hover:underline">
            Billing &amp; integrations
          </Link>
        )}
        {!widget?.enabled && (premium ? '.' : ' (requires an active Premium plan).')}
      </p>
    </Card>
  )
}
