// @vitest-environment node
import { describe, expect, it, vi } from "vitest"

import { createSummaryPdf } from "@/lib/download-summary"

vi.mock("pdfjs-dist", async () => await import("pdfjs-dist/legacy/build/pdf.mjs"))

vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({
  default: new URL(
    "../node_modules/pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).href,
}))

describe("summary PDF content", () => {
  it("keeps paragraphs and bullet text in the generated PDF", async () => {
    const blob = await createSummaryPdf(
      "An introductory paragraph.\n\n- First bullet point\n- Second bullet point"
    )
    const pdfjs = await import("pdfjs-dist")
    const pdf = await pdfjs.getDocument({
      data: new Uint8Array(await blob.arrayBuffer()),
    }).promise

    const page = await pdf.getPage(1)
    const content = await page.getTextContent()
    const text = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ")

    expect(text).toContain("An introductory paragraph.")
    expect(text).toContain("First bullet point")
    expect(text).toContain("Second bullet point")

    await pdf.destroy()
  })
})
