import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  downloadSummary,
  SUMMARY_FILENAMES,
} from "@/lib/download-summary"

const createObjectURLMock = vi.fn(() => "blob:summary")
const revokeObjectURLMock = vi.fn()
let downloadedFilename: string | undefined

beforeEach(() => {
  createObjectURLMock.mockClear()
  revokeObjectURLMock.mockClear()
  downloadedFilename = undefined

  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    writable: true,
    value: createObjectURLMock,
  })
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    writable: true,
    value: revokeObjectURLMock,
  })
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
    function (this: HTMLAnchorElement) {
      downloadedFilename = this.download
    }
  )
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("summary downloads", () => {
  it("downloads the summary as summary.txt without changing its formatting", async () => {
    const summary = "First paragraph.\n\n- First point\n- Second point"

    await downloadSummary(summary, "txt")

    expect(downloadedFilename).toBe(SUMMARY_FILENAMES.txt)
    expect(createObjectURLMock).toHaveBeenCalledTimes(1)

    const blob = createObjectURLMock.mock.calls[0][0] as Blob
    expect(blob.type).toBe("text/plain;charset=utf-8")
    expect(await blob.text()).toBe(summary)
  })

  it("generates a valid PDF named summary.pdf", async () => {
    await downloadSummary(
      "An introductory paragraph.\n\n- First bullet point\n- Second bullet point",
      "pdf"
    )

    expect(downloadedFilename).toBe(SUMMARY_FILENAMES.pdf)
    expect(createObjectURLMock).toHaveBeenCalledTimes(1)

    const blob = createObjectURLMock.mock.calls[0][0] as Blob
    expect(blob.type).toContain("application/pdf")

    const header = new TextDecoder("latin1").decode(
      new Uint8Array(await blob.arrayBuffer()).slice(0, 5)
    )
    expect(header).toBe("%PDF-")
  })

  it("rejects an empty summary", async () => {
    await expect(downloadSummary("   \n  ", "txt")).rejects.toThrow(
      "There is no summary to download."
    )
    expect(createObjectURLMock).not.toHaveBeenCalled()
  })

  it("surfaces download failures", async () => {
    createObjectURLMock.mockImplementationOnce(() => {
      throw new Error("Object URLs are unavailable.")
    })

    await expect(downloadSummary("A summary.", "txt")).rejects.toThrow(
      "Object URLs are unavailable."
    )
  })
})
