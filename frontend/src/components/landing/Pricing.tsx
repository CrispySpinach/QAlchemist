import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Section, SectionHeading } from '../Section'
import { GetStartedLink } from '../CTALinks'
import { useAuth } from '../../hooks/useAuth'
import { apiClient, type PlanInfo } from '../../services/apiClient'

function formatPrice(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount)
  } catch {
    return `${amount} ${currency}`
  }
}

const features = {
  FREEMIUM: ['Full analysis workflow', 'Screenshot & log evidence', 'Report status tracking', 'Markdown export'],
  PREMIUM: [
    'Everything in Freemium',
    'Client bug-report widget for your web app',
    'Report intake with page metadata',
    'Priority model routing',
  ],
} as const

export function Pricing() {
  const { user } = useAuth()
  const [plans, setPlans] = useState<PlanInfo[] | null>(null)

  useEffect(() => {
    apiClient.plans().then((res) => setPlans(res.plans)).catch(() => setPlans(null))
  }, [])

  const premium = plans?.find((p) => p.code === 'PREMIUM')
  const premiumPriced = Boolean(premium?.price_configured && premium.price_amount !== null && premium.currency)

  return (
    <Section id="pricing">
      <SectionHeading
        kicker="Plans"
        title="Start free, upgrade when your volume grows"
        sub="Quota counts successful analyses per calendar month (UTC). Failed analyses never consume quota."
      />
      <div className="mt-12 grid max-w-4xl gap-5 lg:grid-cols-2">
        {(['FREEMIUM', 'PREMIUM'] as const).map((code) => {
          const plan = plans?.find((p) => p.code === code)
          const highlight = code === 'PREMIUM'
          const name = plan?.display_name ?? (highlight ? 'Premium' : 'Freemium')
          const quota = `${plan?.quota_limit ?? (highlight ? 100 : 10)} successful analyses / month`
          const priceLabel = highlight
            ? premiumPriced
              ? formatPrice(premium!.price_amount!, premium!.currency!)
              : 'Pricing details coming soon'
            : 'Free'
          return (
            <div
              key={code}
              className={`flex flex-col p-6 sm:p-8 ${
                highlight ? 'border border-night-line bg-night text-paper' : 'border border-line bg-paper text-coal'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className={`font-mono text-[11px] uppercase tracking-[0.14em] ${highlight ? 'text-night-fog' : 'text-label'}`}>{name}</h3>
                {highlight && (
                  <span className="border border-coral px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-coral">
                    Widget included
                  </span>
                )}
              </div>
              <p
                className={`mt-4 flex min-h-[4.25rem] items-start font-display font-black leading-[0.95] tracking-[-0.035em] ${
                  highlight ? 'text-3xl text-paper sm:text-4xl' : 'text-5xl text-coal'
                }`}
              >
                {priceLabel}
              </p>
              <p className={`mt-3 font-mono text-[11px] uppercase tracking-[0.12em] ${highlight ? 'text-night-fog' : 'text-label'}`}>
                {quota}
              </p>
              <ul className={`mt-6 space-y-2.5 border-t pt-5 text-sm ${highlight ? 'border-night-line text-paper/90' : 'border-rule text-body'}`}>
                {features[code].map((feature) => (
                  <li key={feature} className="flex gap-2.5">
                    <span aria-hidden className="text-coral">✓</span>
                    {feature}
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-8">
                {highlight ? (
                  premiumPriced ? (
                    <Link
                      to={user ? '/dashboard/billing' : '/register'}
                      className="btn-press landing-focus block bg-coral px-4 py-3 text-center font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-night hover-coral"
                    >
                      {user ? 'Upgrade to Premium' : 'Get started'} <span aria-hidden>→</span>
                    </Link>
                  ) : (
                    <span className="block border border-night-line px-4 py-3 text-center font-mono text-[11px] uppercase tracking-[0.1em] text-paper/80">
                      Checkout opens with billing — coming soon
                    </span>
                  )
                ) : (
                  <GetStartedLink className="btn-press landing-focus block bg-coral px-4 py-3 text-center font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-night hover-coral" />
                )}
              </div>
            </div>
          )
        })}
      </div>
      <p className="mt-6 max-w-4xl text-sm leading-relaxed text-label">
        {premiumPriced
          ? `Premium is billed ${premium!.duration_days === 30 ? 'monthly' : `every ${premium!.duration_days} days`} in ${premium!.currency} via Midtrans. Premium activates only after the payment notification is verified by the backend.`
          : 'Premium pricing has not been finalized — the checkout experience will appear here once it is announced.'}
      </p>
    </Section>
  )
}
