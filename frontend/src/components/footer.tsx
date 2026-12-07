import { Sparkles } from "lucide-react"

const CURRENT_YEAR = new Date().getFullYear()

export function Footer() {
  return (
    <footer className="mt-24 border-t border-border/70">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-muted-foreground sm:flex-row sm:px-8">
        <p className="flex items-center gap-2">
          <Sparkles className="size-3.5 text-primary" />
          © {CURRENT_YEAR} Summari. Clearer reading, in seconds.
        </p>
        <nav className="flex items-center gap-6">
          <a href="#summarize" className="transition-colors hover:text-foreground">
            Summarize
          </a>
          <a href="#features" className="transition-colors hover:text-foreground">
            Features
          </a>
        </nav>
      </div>
    </footer>
  )
}
