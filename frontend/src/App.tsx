import { FeatureGrid } from "@/components/feature-grid"
import { Footer } from "@/components/footer"
import { Header } from "@/components/header"
import { Hero } from "@/components/hero"
import { Summarizer } from "@/components/summarizer"

export default function App() {
  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(ellipse_at_top,hsl(var(--primary)/0.1),transparent_65%)]"
      />

      <Header />

      <main>
        <Hero />
        <Summarizer />
        <FeatureGrid />
      </main>

      <Footer />
    </div>
  )
}
