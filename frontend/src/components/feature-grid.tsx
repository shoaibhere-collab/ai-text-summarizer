import { Copy, SlidersHorizontal, Zap } from "lucide-react"

import { Card, CardContent } from "@/components/ui/card"

const features = [
  {
    icon: SlidersHorizontal,
    title: "Your length, your call",
    description:
      "Short, medium, or detailed — choose how much of the story you need.",
  },
  {
    icon: Zap,
    title: "Built for focus",
    description:
      "A distraction-free workspace that turns dense reading into quick understanding.",
  },
  {
    icon: Copy,
    title: "One-click copy",
    description:
      "Take the finished summary anywhere, cleanly formatted and ready to use.",
  },
]

export function FeatureGrid() {
  return (
    <section
      id="features"
      className="mx-auto mt-16 grid max-w-6xl gap-4 px-5 sm:grid-cols-3 sm:px-8"
    >
      {features.map(({ icon: Icon, title, description }) => (
        <Card key={title} className="bg-card/70 shadow-none">
          <CardContent className="p-5">
            <div className="mb-4 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Icon className="size-4" />
            </div>
            <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          </CardContent>
        </Card>
      ))}
    </section>
  )
}
