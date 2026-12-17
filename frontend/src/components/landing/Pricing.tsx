import { Section, SectionHeading } from '../Section'
import { GetStartedLink } from '../CTALinks'

const plans = [
  {
    name: 'Freemium',
    price: 'Free',
    quota: '10 successful analyses / month',
    highlight: false,
    features: ['Full analysis workflow', 'Screenshot & log evidence', 'Report status tracking', 'Markdown export'],
  },
  {
    name: 'Premium',
    price: 'Pricing details coming soon',
    quota: '100 successful analyses / month',
    highlight: true,
    features: [
      'Everything in Freemium',
      'Client bug-report widget for your web app',
      'Report intake with page metadata',
      'Priority model routing',
    ],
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
      <div className="mt-12 grid max-w-4xl gap-5 lg:grid-cols-2">
        {plans.map((plan) => (
          <div
            key={plan.name}
            className={`flex flex-col p-6 sm:p-8 ${
              plan.highlight ? 'border border-night-line bg-night text-paper' : 'border border-line bg-paper text-coal'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className={`font-mono text-[11px] uppercase tracking-[0.14em] ${plan.highlight ? 'text-night-fog' : 'text-label'}`}>{plan.name}</h3>
              {plan.highlight && (
                <span className="border border-coral px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-coral">
                  Widget included
                </span>
              )}
            </div>
            <p
              className={`mt-4 flex min-h-[4.25rem] items-start font-display font-black leading-[0.95] tracking-[-0.035em] ${
                plan.highlight ? 'text-3xl text-paper sm:text-4xl' : 'text-5xl text-coal'
              }`}
            >
              {plan.price}
            </p>
            <p className={`mt-3 font-mono text-[11px] uppercase tracking-[0.12em] ${plan.highlight ? 'text-night-fog' : 'text-label'}`}>
              {plan.quota}
            </p>
            <ul className={`mt-6 space-y-2.5 border-t pt-5 text-sm ${plan.highlight ? 'border-night-line text-paper/90' : 'border-rule text-body'}`}>
              {plan.features.map((feature) => (
                <li key={feature} className="flex gap-2.5">
                  <span aria-hidden className="text-coral">✓</span>
                  {feature}
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-8">
              {plan.highlight ? (
                <span className="block border border-night-line px-4 py-3 text-center font-mono text-[11px] uppercase tracking-[0.1em] text-paper/80">
                  Checkout opens with billing — coming soon
                </span>
              ) : (
                <GetStartedLink className="btn-press landing-focus block bg-coral px-4 py-3 text-center font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-night hover-coral" />
              )}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-6 max-w-4xl text-sm leading-relaxed text-label">
        Premium pricing has not been finalized — the checkout experience will appear here once it is announced.
      </p>
    </Section>
  )
}
