import { cn } from "@/lib/utils"

export const OUTPUT_FORMATS = [
  { value: "paragraph", label: "Paragraph" },
  { value: "bullets", label: "Bullets" },
] as const

export type OutputFormat = (typeof OUTPUT_FORMATS)[number]["value"]

interface FormatSelectorProps {
  value: OutputFormat
  onChange: (value: OutputFormat) => void
  disabled?: boolean
}

export function FormatSelector({
  value,
  onChange,
  disabled = false,
}: FormatSelectorProps) {
  return (
    <div className="space-y-2">
      <span
        id="output-format-label"
        className="block text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground"
      >
        Output format
      </span>
      <div
        role="radiogroup"
        aria-labelledby="output-format-label"
        className="inline-flex w-full rounded-lg bg-muted p-1 sm:w-auto"
      >
        {OUTPUT_FORMATS.map((option) => {
          const isActive = option.value === value

          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isActive}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={cn(
                "flex-1 rounded-md px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none",
                isActive
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
