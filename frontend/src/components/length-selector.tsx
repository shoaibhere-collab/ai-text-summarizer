import { cn } from "@/lib/utils"

export const SUMMARY_LENGTHS = [
  { value: "short", label: "Short" },
  { value: "medium", label: "Medium" },
  { value: "detailed", label: "Detailed" },
] as const

export type SummaryLength = (typeof SUMMARY_LENGTHS)[number]["value"]

interface LengthSelectorProps {
  value: SummaryLength
  onChange: (value: SummaryLength) => void
  disabled?: boolean
}

export function LengthSelector({
  value,
  onChange,
  disabled = false,
}: LengthSelectorProps) {
  return (
    <div className="space-y-2">
      <span
        id="summary-length-label"
        className="block text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground"
      >
        Summary length
      </span>
      <div
        role="radiogroup"
        aria-labelledby="summary-length-label"
        className="inline-flex w-full rounded-lg bg-muted p-1 sm:w-auto"
      >
        {SUMMARY_LENGTHS.map((option) => {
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
