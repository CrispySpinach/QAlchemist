import { useEffect, useState } from 'react'
import { apiClient, ApiError } from '../../services/apiClient'
import { Badge } from '../../components/dashboard/Badge'
import { Button, Card, ErrorNote, Loading } from '../../components/dashboard/ui'

type BillingStatus = Awaited<ReturnType<typeof apiClient.billingStatus>>

/** Loads Snap.js and opens the hosted checkout popup with the backend's token. */
function openSnap(token: string, clientKey: string, onDone: () => void) {
  const open = () => {
    const snap = (window as unknown as { snap?: { pay: (t: string, opts?: Record<string, unknown>) => void } }).snap
    if (!snap) return
    // onSuccess only refreshes the status display — entitlement changes come from the webhook alone.
    snap.pay(token, { onSuccess: onDone, onPending: onDone, onError: onDone, onClose: onDone })
  }
  if ((window as unknown as { snap?: unknown }).snap) { open(); return }
  const script = document.createElement('script')
  script.src = 'https://app.sandbox.midtrans.com/snap/snap.js'
  script.setAttribute('data-client-key', clientKey)
  script.onload = open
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
      try { openSnap(checkout.token, checkout.client_key, () => void load()) } catch { window.location.assign(checkout.redirect_url) }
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
      <h1 className="text-xl font-semibold text-white">Billing &amp; integrations</h1>
      <ErrorNote error={error} />
      {status && (
        <Card>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-mono text-xs uppercase tracking-widest text-fog">Subscription</p>
              <div className="mt-2 flex items-center gap-2">
                <Badge label={status.plan} kind="neutral" />
                <span className="text-sm text-fog">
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
            <p className="mt-3 font-mono text-xs text-fog">
              {status.price_amount} {status.currency} / {status.currency === 'IDR' ? 'month' : 'period'} — checkout via Midtrans Snap (sandbox)
            </p>
          ) : (
            <p className="mt-3 text-sm text-amber-300">Harga belum dikonfigurasi — checkout belum tersedia.</p>
          )}
          {status.pending_transaction && (
            <p className="mt-2 text-xs text-fog">
              Pending transaction {status.pending_transaction.order_id.slice(0, 24)}… ({status.pending_transaction.amount} {status.pending_transaction.currency}) — status updates after the payment webhook.
            </p>
          )}
        </Card>
      )}
      <Card>
        <h2 className="font-medium text-white">Bug-report widget</h2>
        <p className="mt-2 text-sm text-fog">
          Widget configuration (domain allowlist, public project key) will be managed here once the integration module
          is available. Premium plans include the widget.
        </p>
      </Card>
      <p className="text-xs text-fog">
        Payment status shown here comes from the backend only. Closing the checkout or the browser redirect never
        activates Premium — a verified Midtrans webhook does.
      </p>
    </div>
  )
}
