import { Section, SectionHeading } from '../Section'
import { GetStartedLink } from '../CTALinks'

const plans = [
  {
    name: 'Freemium',
    price: 'Free',
    quota: '10 successful analyses / month',
    highlight: false,
    features: ['Full analysis workflow', 'Screenshot & log evidence', 'Report status tracking', 'Markdown export'],
    cta: <GetStartedLink className="mt-6 block rounded-lg bg-mint px-4 py-2.5 text-center font-medium text-ink hover:opacity-90" />,
  },
  {
    name: 'Premium',
    price: 'Pricing details coming soon',
    quota: '100 successful analyses / month',
    highlight: true,
    features: ['Everything in Freemium', 'Client bug-report widget for your web app', 'Report intake with page metadata', 'Priority model routing'],
    cta: <span className="mt-6 block rounded-lg border border-edge px-4 py-2.5 text-center text-fog">Checkout opens with billing — coming soon</span>,
  },
]

export function Pricing() {
  return (
    <Section id="pricing">
      <SectionHeading
        kicker="Plans"
        title="Start free, upgrade when your volume grows"
        sub="Quota counts successful analyses per calendar month (UTC). Failed analyses never consume quota."
      />
      <div className="mx-auto mt-12 grid max-w-3xl gap-4 sm:grid-cols-2">
        {plans.map((plan) => (
          <div
            key={plan.name}
            className={`rounded-xl border bg-panel p-6 ${plan.highlight ? 'border-mint/40' : 'border-edge'}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-medium text-white">{plan.name}</h3>
              {plan.highlight && <span className="rounded-full border border-mint/40 px-2 py-0.5 font-mono text-xs text-mint">widget included</span>}
            </div>
            <p className="mt-3 text-2xl font-semibold text-white">{plan.price}</p>
            <p className="mt-1 font-mono text-xs uppercase tracking-widest text-fog">{plan.quota}</p>
            <ul className="mt-4 space-y-2 text-sm text-slate-200">
              {plan.features.map((feature) => (
                <li key={feature} className="flex gap-2">
                  <span aria-hidden className="text-mint">✓</span>
                  {feature}
                </li>
              ))}
            </ul>
            {plan.cta}
          </div>
        ))}
      </div>
      <p className="mt-6 text-center text-sm text-fog">
        Premium pricing has not been finalized — the checkout experience will appear here once it is announced.
      </p>
    </Section>
  )
}
