// @vitest-environment node
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { describe, expect, it, vi } from "vitest"

import { extractDocumentText } from "@/lib/extract-text"

// pdf.js requires its legacy build under Node; the browser build is covered by
// the production build and the upload-flow tests.
vi.mock("pdfjs-dist", async () => await import("pdfjs-dist/legacy/build/pdf.mjs"))

// Vite turns the worker import into a URL; in Node, point pdf.js at the real
// worker module so the fake-worker path can parse the fixture.
vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({
  default: new URL(
    "../node_modules/pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).href,
}))

describe("real PDF extraction", () => {
  it("parses the text from a real PDF file", async () => {
    const bytes = readFileSync(
      fileURLToPath(new URL("./fixtures/sample.pdf", import.meta.url))
    )
    const file = new File([bytes], "sample.pdf", { type: "application/pdf" })

    await expect(extractDocumentText(file)).resolves.toContain(
      "Hello from a real PDF document."
    )
  })
})
