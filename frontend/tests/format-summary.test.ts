import { describe, expect, it } from "vitest"

import { formatSummaryForDisplay } from "@/lib/format-summary"

describe("summary display formatting", () => {
  it("leaves paragraph summaries unchanged", () => {
    const summary = "A paragraph with * emphasis and a - dash."

    expect(formatSummaryForDisplay(summary, "paragraph")).toBe(summary)
  })

  it("renders markdown bullet markers as visible bullets", () => {
    const summary = "* First point\n- Second point\n+ Third point"

    expect(formatSummaryForDisplay(summary, "bullets")).toBe(
      "• First point\n• Second point\n• Third point"
    )
  })

  it("preserves indentation and regular inline punctuation", () => {
    const summary = "  * Nested point\nA sentence with * stars."

    expect(formatSummaryForDisplay(summary, "bullets")).toBe(
      "  • Nested point\nA sentence with * stars."
    )
  })
})
