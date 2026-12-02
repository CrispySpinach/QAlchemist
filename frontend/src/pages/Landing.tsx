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
    <div className="min-h-svh">
      <Navbar />
      <main>
        <Hero />
        <Workflow />
        <Features />
        <HowItWorks />
        <Pricing />
        <FAQ />
      </main>
      <Footer />
    </div>
  )
}
