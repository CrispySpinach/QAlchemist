import { Navbar } from '../components/Navbar'
import { Hero } from '../components/landing/Hero'
import { Workflow } from '../components/landing/Workflow'
import { Features } from '../components/landing/Features'
import { HowItWorks } from '../components/landing/HowItWorks'
import { Pricing } from '../components/landing/Pricing'
import { FAQ } from '../components/landing/FAQ'
import { Footer } from '../components/landing/Footer'

export default function Landing() {
  return (
    <div className="min-h-svh bg-paper font-sans text-coal selection:bg-acid selection:text-coal">
      <Navbar />
      <main className="relative mx-auto max-w-6xl border-x border-line">
        <div aria-hidden className="pointer-events-none absolute inset-0 hidden grid-cols-4 lg:grid">
          <div className="border-r border-rule" />
          <div className="border-r border-rule" />
          <div className="border-r border-rule" />
          <div />
        </div>
        <div className="relative">
          <Hero />
          <Workflow />
          <Features />
          <HowItWorks />
          <Pricing />
          <FAQ />
        </div>
      </main>
      <Footer />
    </div>
  )
}
