import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { Summarizer } from "@/components/summarizer"

const { getDocumentMock } = vi.hoisted(() => ({ getDocumentMock: vi.fn() }))

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: getDocumentMock,
}))

vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({
  default: "pdf.worker.mjs",
}))

const fetchMock = vi.fn()
const createObjectURLMock = vi.fn(() => "blob:summary")
const revokeObjectURLMock = vi.fn()
let downloadedFilename: string | undefined

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response
}

async function generateSummary() {
  fetchMock.mockResolvedValue(
    jsonResponse({ summary: "A generated summary." })
  )

  render(<Summarizer />)
  fireEvent.change(screen.getByLabelText("Your text"), {
    target: { value: "The source text." },
  })
  fireEvent.click(
    screen.getByRole("button", { name: "Generate summary" })
  )

  expect(await screen.findByText("A generated summary.")).toBeTruthy()
}

function downloadButton() {
  return screen.getByRole("button", { name: "Download summary" })
}

beforeEach(() => {
  fetchMock.mockReset()
  getDocumentMock.mockReset()
  createObjectURLMock.mockClear()
  revokeObjectURLMock.mockClear()
  downloadedFilename = undefined

  vi.stubGlobal("fetch", fetchMock)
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
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("Summarizer summary downloads", () => {
  it("disables Download until a summary exists", async () => {
    render(<Summarizer />)

    expect((downloadButton() as HTMLButtonElement).disabled).toBe(true)

    fireEvent.change(screen.getByLabelText("Your text"), {
      target: { value: "The source text." },
    })
    fetchMock.mockResolvedValue(
      jsonResponse({ summary: "A generated summary." })
    )
    fireEvent.click(
      screen.getByRole("button", { name: "Generate summary" })
    )

    expect(await screen.findByText("A generated summary.")).toBeTruthy()
    expect((downloadButton() as HTMLButtonElement).disabled).toBe(false)
  })

  it("downloads a TXT file and confirms success", async () => {
    await generateSummary()

    fireEvent.click(downloadButton())
    const menu = screen.getByRole("menu", { name: "Download summary" })
    fireEvent.click(
      within(menu).getByRole("menuitem", { name: "Download as TXT" })
    )

    expect(await screen.findByText("Downloaded summary.txt.")).toBeTruthy()
    expect(downloadedFilename).toBe("summary.txt")
    expect(screen.queryByRole("menu")).toBeNull()
  })

  it("writes visible bullet characters to the TXT file", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ summary: "* First point\n* Second point" })
    )
    render(<Summarizer />)
    fireEvent.change(screen.getByLabelText("Your text"), {
      target: { value: "The source text." },
    })
    fireEvent.click(screen.getByRole("radio", { name: "Bullets" }))
    fireEvent.click(
      screen.getByRole("button", { name: "Generate summary" })
    )
    expect(await screen.findByText(/First point/)).toBeTruthy()

    fireEvent.click(downloadButton())
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Download as TXT" })
    )

    expect(await screen.findByText("Downloaded summary.txt.")).toBeTruthy()
    const blob = createObjectURLMock.mock.calls[0][0] as Blob
    expect(await blob.text()).toBe("• First point\n• Second point")
  })

  it(
    "downloads a PDF file and confirms success",
    async () => {
      await generateSummary()

      fireEvent.click(downloadButton())
      fireEvent.click(
        screen.getByRole("menuitem", { name: "Download as PDF" })
      )

      expect(await screen.findByText("Downloaded summary.pdf.")).toBeTruthy()
      expect(downloadedFilename).toBe("summary.pdf")
    },
    15_000
  )

  it("downloads a summary generated from an uploaded PDF", async () => {
    getDocumentMock.mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: vi.fn(async () => ({
          getTextContent: async () => ({
            items: [{ str: "The uploaded PDF text.", hasEOL: false }],
          }),
        })),
        destroy: vi.fn().mockResolvedValue(undefined),
      }),
    })
    fetchMock.mockResolvedValue(
      jsonResponse({ summary: "A summary from an uploaded PDF." })
    )

    render(<Summarizer />)
    fireEvent.change(screen.getByLabelText("Upload PDF or TXT file"), {
      target: {
        files: [
          new File(["%PDF-1.4 test"], "report.pdf", {
            type: "application/pdf",
          }),
        ],
      },
    })

    expect(await screen.findByText("report.pdf")).toBeTruthy()
    fireEvent.click(
      screen.getByRole("button", { name: "Generate summary" })
    )
    expect(await screen.findByText("A summary from an uploaded PDF.")).toBeTruthy()

    fireEvent.click(downloadButton())
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Download as TXT" })
    )

    expect(await screen.findByText("Downloaded summary.txt.")).toBeTruthy()
    expect(downloadedFilename).toBe("summary.txt")
  })

  it("shows an error when the download cannot be prepared", async () => {
    createObjectURLMock.mockImplementationOnce(() => {
      throw new Error("Object URLs are unavailable.")
    })
    await generateSummary()

    fireEvent.click(downloadButton())
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Download as TXT" })
    )

    expect(
      await screen.findByText(
        "Couldn't download the summary. Please try again."
      )
    ).toBeTruthy()
  })
})
