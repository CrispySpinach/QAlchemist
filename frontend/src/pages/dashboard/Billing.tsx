import { useEffect, useState } from 'react'
import { apiClient, ApiError } from '../../services/apiClient'
import { Badge } from '../../components/dashboard/Badge'
import { Button, Card, ErrorNote, Field, Loading, Textarea } from '../../components/dashboard/ui'

type BillingStatus = Awaited<ReturnType<typeof apiClient.billingStatus>>
type Project = Awaited<ReturnType<typeof apiClient.listProjects>>['projects'][number]
type WidgetIntegration = Awaited<ReturnType<typeof apiClient.getWidget>>['widget']
type RotatedKey = Awaited<ReturnType<typeof apiClient.rotateWidgetKey>>

/** Loads Snap.js (URL chosen by backend environment) and opens the hosted checkout popup. */
function openSnap(opts: { token: string; clientKey: string; snapJsUrl: string; redirectUrl: string; onDone: () => void }) {
  const fallback = () => window.location.assign(opts.redirectUrl)
  const open = () => {
    const snap = (window as unknown as { snap?: { pay: (t: string, o?: Record<string, unknown>) => void } }).snap
    if (!snap) { fallback(); return }
    // onSuccess only refreshes the status display — entitlement changes come from the webhook alone.
    snap.pay(opts.token, { onSuccess: opts.onDone, onPending: opts.onDone, onError: opts.onDone, onClose: opts.onDone })
  }
  if ((window as unknown as { snap?: unknown }).snap) { open(); return }
  const script = document.createElement('script')
  script.src = opts.snapJsUrl
  script.setAttribute('data-client-key', opts.clientKey)
  script.onload = open
  script.onerror = fallback
  document.body.appendChild(script)
}

function parseDomains(value: string): string[] {
  return value.split(/[\n,]+/).map((d) => d.trim()).filter(Boolean)
}

export default function Billing() {
  const [status, setStatus] = useState<BillingStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [starting, setStarting] = useState(false)

  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [widget, setWidget] = useState<WidgetIntegration>(null)
  const [widgetPremium, setWidgetPremium] = useState(false)
  const [widgetError, setWidgetError] = useState<unknown>(null)
  const [rotatedKey, setRotatedKey] = useState<RotatedKey | null>(null)
  const [domainsText, setDomainsText] = useState('')
  const [enabled, setEnabled] = useState(false)
  const [savingWidget, setSavingWidget] = useState(false)
  const [rotating, setRotating] = useState(false)

  const load = async () => {
    try { setStatus(await apiClient.billingStatus()) } catch (err) { setError(err) } finally { setLoading(false) }
  }

  const loadWidget = async (projectId: string) => {
    try {
      const data = await apiClient.getWidget(projectId)
      setWidget(data.widget)
      setWidgetPremium(data.premium)
      setDomainsText((data.widget?.allowed_domains ?? []).join('\n'))
      setEnabled(data.widget?.enabled ?? false)
      setWidgetError(null)
    } catch (err) {
      setWidgetError(err)
    }
  }

  useEffect(() => { void load() }, [])

  useEffect(() => {
    let cancelled = false
    void apiClient.listProjects().then((data) => {
      if (cancelled) return
      setProjects(data.projects)
      if (data.projects[0]) setSelectedProjectId((current) => current || data.projects[0].id)
    }).catch((err) => { if (!cancelled) setError(err) })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!selectedProjectId) return
    setRotatedKey(null)
    void loadWidget(selectedProjectId)
  }, [selectedProjectId])

  const upgrade = async () => {
    setStarting(true)
    setError(null)
    try {
      const checkout = await apiClient.billingCheckout()
      // Hosted checkout: open Snap popup; fall back to the backend redirect URL.
      openSnap({
        token: checkout.token,
        clientKey: checkout.client_key,
        snapJsUrl: checkout.snap_js_url,
        redirectUrl: checkout.redirect_url,
        onDone: () => void load(),
      })
      // Re-fetch regardless — the webhook may already have landed.
      setTimeout(() => void load(), 3000)
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'PRICE_NOT_CONFIGURED' ? new Error('Premium pricing has not been configured yet') : err)
    } finally {
      setStarting(false)
    }
  }

  const rotateWidget = async () => {
    if (!selectedProjectId) return
    setRotating(true)
    setWidgetError(null)
    try {
      const result = await apiClient.rotateWidgetKey(selectedProjectId)
      setRotatedKey(result)
      await loadWidget(selectedProjectId)
    } catch (err) {
      setWidgetError(err)
    } finally {
      setRotating(false)
    }
  }

  const saveWidget = async () => {
    if (!selectedProjectId) return
    setSavingWidget(true)
    setWidgetError(null)
    try {
      const result = await apiClient.configureWidget(selectedProjectId, {
        allowed_domains: parseDomains(domainsText),
        enabled,
      })
      setWidget(result.widget)
      setDomainsText(result.widget.allowed_domains.join('\n'))
      setEnabled(result.widget.enabled)
    } catch (err) {
      setWidgetError(err)
    } finally {
      setSavingWidget(false)
    }
  }

  if (loading) return <Loading />

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="font-display text-3xl font-black tracking-[-0.035em] text-coal">Billing &amp; integrations</h1>
      <ErrorNote error={error} />
      {status && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-label">Subscription</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <Badge label={status.plan} kind="neutral" />
                <span className="text-sm text-body">
                  {status.subscription_status === 'active' && status.expires_at && `active until ${status.expires_at.slice(0, 10)} (UTC)`}
                  {status.subscription_status === 'expired' && 'expired — back on Freemium'}
                  {status.subscription_status === 'none' && 'no subscription yet'}
                </span>
              </div>
            </div>
            {status.plan !== 'PREMIUM' && (
              <Button onClick={() => void upgrade()} disabled={starting || !status.price_configured}>
                {starting ? 'Opening checkout…' : 'Upgrade Premium'}
              </Button>
            )}
          </div>
          {status.price_configured ? (
            <p className="mt-3 font-mono text-[11px] text-label">
              {status.price_amount?.toLocaleString('id-ID')} {status.currency} / {status.currency === 'IDR' ? 'month' : 'period'} — checkout via Midtrans Snap ({status.midtrans_environment})
            </p>
          ) : (
            <p className="mt-3 text-sm text-red-800">Harga belum dikonfigurasi — checkout belum tersedia.</p>
          )}
          {status.pending_transaction && (
            <p className="mt-2 text-xs leading-relaxed text-label">
              Pending transaction {status.pending_transaction.order_id.slice(0, 24)}… ({status.pending_transaction.amount} {status.pending_transaction.currency}) — status updates after the payment webhook.
            </p>
          )}
        </Card>
      )}
      <Card>
        <h2 className="font-display text-lg font-bold tracking-[-0.01em] text-coal">Bug-report widget</h2>
        <p className="mt-2 text-sm leading-relaxed text-body">
          Rotate the public project key, set allowed domains, and enable the SDK widget for a Premium project.
        </p>
        <ErrorNote error={widgetError} />
        {projects.length === 0 ? (
          <p className="mt-4 text-sm text-body">Create a project first to configure its widget key and allowed domains.</p>
        ) : (
          <div className="mt-4 space-y-4">
            <Field label="Project">
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full border border-label/70 bg-paper px-3 py-2.5 text-sm text-coal outline-none focus:border-coal"
              >
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>{project.name}</option>
                ))}
              </select>
            </Field>
            {!widgetPremium && (
              <p className="border border-coral/60 bg-coral/10 px-3 py-2 text-xs leading-relaxed text-coal">
                An active Premium subscription is required to enable the widget. Rotating a key is allowed now; enabling will be rejected until Premium is active.
              </p>
            )}
            {rotatedKey && (
              <div className="border border-line bg-paper p-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-label">New public project key (shown once)</p>
                <code className="mt-2 block break-all font-mono text-xs text-coal">{rotatedKey.project_key}</code>
                <p className="mt-2 text-xs text-body">{rotatedKey.note}</p>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-sm text-body">
                {widget ? (
                  <>
                    <span className="font-mono text-xs text-label">key prefix: {widget.key_prefix}</span>
                    <Badge label={widget.enabled ? 'enabled' : 'disabled'} kind={widget.enabled ? 'status' : 'neutral'} />
                  </>
                ) : (
                  <span>No widget key has been generated yet.</span>
                )}
              </div>
              <Button variant="ghost" onClick={() => void rotateWidget()} disabled={rotating}>
                {rotating ? 'Rotating…' : widget ? 'Rotate key' : 'Generate key'}
              </Button>
            </div>
            <Field label="Allowed domains" hint="one per line or comma-separated">
              <Textarea
                value={domainsText}
                onChange={(e) => setDomainsText(e.target.value)}
                placeholder={'app.example.com\nstaging.example.com'}
                className="min-h-20 font-mono text-xs"
              />
            </Field>
            <label className="flex items-center gap-2 text-sm text-body">
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
              Enable widget submissions for this project
            </label>
            <Button onClick={() => void saveWidget()} disabled={savingWidget || !widget}>
              {savingWidget ? 'Saving…' : 'Save widget settings'}
            </Button>
          </div>
        )}
      </Card>
      <p className="text-xs leading-relaxed text-label">
        Payment status shown here comes from the backend only. Closing the checkout or the browser redirect never
        activates Premium — a verified Midtrans webhook does.
      </p>
    </div>
  )
}
