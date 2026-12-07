import type { OutputFormat } from "@/components/format-selector"

/**
 * Make markdown-style bullet markers readable in the summary panel.
 *
 * The API may return bullets as ``*``, ``-``, or ``+`` lines. Copy and download
 * keep the original summary text; this only affects on-screen presentation.
 */
export function formatSummaryForDisplay(
  summary: string,
  format: OutputFormat
): string {
  if (format !== "bullets") return summary

  return summary.replace(/^([ \t]*)[-*+]\s+/gm, "$1• ")
}
