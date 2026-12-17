import { useEffect, useState } from 'react'
import { apiClient, ApiError } from '../../services/apiClient'
import { Badge } from '../../components/dashboard/Badge'
import { Button, Card, ErrorNote, Loading } from '../../components/dashboard/ui'

type BillingStatus = Awaited<ReturnType<typeof apiClient.billingStatus>>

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

export default function Billing() {
  const [status, setStatus] = useState<BillingStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [starting, setStarting] = useState(false)

  const load = async () => {
    try { setStatus(await apiClient.billingStatus()) } catch (err) { setError(err) } finally { setLoading(false) }
  }

  useEffect(() => { void load() }, [])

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
          Widget configuration (domain allowlist, public project key) will be managed here once the integration module
          is available. Premium plans include the widget.
        </p>
      </Card>
      <p className="text-xs leading-relaxed text-label">
        Payment status shown here comes from the backend only. Closing the checkout or the browser redirect never
        activates Premium — a verified Midtrans webhook does.
      </p>
    </div>
  )
}
