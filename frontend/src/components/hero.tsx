import { Sparkles } from "lucide-react"

export function Hero() {
  return (
    <section className="mx-auto max-w-4xl px-5 pb-10 pt-16 text-center sm:pt-24">
      <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border/80 bg-card/80 px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm backdrop-blur">
        <Sparkles className="size-3.5 text-primary" />
        AI-powered summaries
      </div>

      <h1 className="text-balance text-4xl font-semibold leading-[1.08] tracking-[-0.03em] sm:text-5xl md:text-6xl">
        Long text in. <span className="text-primary">Clear summaries</span> out.
      </h1>

      <p className="mx-auto mt-6 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
        Paste an article, report, or document and get the essential points in
        seconds — at exactly the length you need.
      </p>
    </section>
  )
}
