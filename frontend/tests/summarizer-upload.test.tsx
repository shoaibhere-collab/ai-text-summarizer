import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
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

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response
}

function pdfFile(name = "report.pdf") {
  return new File(["%PDF-1.4 test fixture"], name, { type: "application/pdf" })
}

function upload(file: File) {
  fireEvent.change(screen.getByLabelText("Upload PDF or TXT file"), {
    target: { files: [file] },
  })
}

function textarea() {
  return screen.getByLabelText("Your text") as HTMLTextAreaElement
}

function mockPdf(pages: string[][]) {
  const destroy = vi.fn().mockResolvedValue(undefined)
  getDocumentMock.mockReturnValue({
    promise: Promise.resolve({
      numPages: pages.length,
      getPage: vi.fn(async (pageNumber: number) => ({
        getTextContent: async () => ({
          items: pages[pageNumber - 1].map((str) => ({ str, hasEOL: false })),
        }),
      })),
      destroy,
    }),
  })
  return destroy
}

beforeEach(() => {
  fetchMock.mockReset()
  getDocumentMock.mockReset()
  vi.stubGlobal("fetch", fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("Summarizer document uploads", () => {
  it("uploads a TXT file, shows its name and size, and summarizes its text", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ summary: "Uploaded summary." }))

    render(<Summarizer />)
    upload(
      new File(["An uploaded text document."], "notes.txt", {
        type: "text/plain",
      })
    )

    expect(await screen.findByText("notes.txt")).toBeTruthy()
    expect(screen.getByText(/26 characters/)).toBeTruthy()
    expect(textarea().value).toBe("An uploaded text document.")

    fireEvent.click(screen.getByRole("button", { name: "Generate summary" }))

    expect(await screen.findByText("Uploaded summary.")).toBeTruthy()

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toMatch(/\/summarize$/)
    expect(JSON.parse(String(init.body))).toEqual({
      text: "An uploaded text document.",
      length: "medium",
      format: "paragraph",
    })
  })

  it("uploads a PDF, extracts every page, and posts the text", async () => {
    const destroy = mockPdf([["First page"], ["Second page"]])
    fetchMock.mockResolvedValue(jsonResponse({ summary: "PDF summary." }))

    render(<Summarizer />)
    upload(pdfFile())

    expect(await screen.findByText("report.pdf")).toBeTruthy()
    expect(screen.getByText(/characters/)).toBeTruthy()
    expect(textarea().value).toBe("First page\n\nSecond page")

    fireEvent.click(screen.getByRole("button", { name: "Generate summary" }))
    expect(await screen.findByText("PDF summary.")).toBeTruthy()

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(String(init.body))).toEqual({
      text: "First page\n\nSecond page",
      length: "medium",
      format: "paragraph",
    })
    expect(destroy).toHaveBeenCalledTimes(1)
  })

  it("shows extraction progress and disables actions while reading a PDF", async () => {
    let resolvePdf!: (value: unknown) => void
    const pendingPdf = new Promise((resolve) => {
      resolvePdf = resolve
    })
    getDocumentMock.mockReturnValue({ promise: pendingPdf })

    render(<Summarizer />)
    upload(pdfFile())

    const extractingButton = (await screen.findByRole("button", {
      name: "Extracting text…",
    })) as HTMLButtonElement
    expect(extractingButton.disabled).toBe(true)

    await act(async () => {
      resolvePdf({
        numPages: 1,
        getPage: async () => ({
          getTextContent: async () => ({
            items: [{ str: "Loaded PDF text", hasEOL: false }],
          }),
        }),
        destroy: vi.fn().mockResolvedValue(undefined),
      })
      await pendingPdf
    })

    expect(await screen.findByText("report.pdf")).toBeTruthy()
    expect(textarea().value).toBe("Loaded PDF text")
    expect(
      (screen.getByRole("button", {
        name: "Generate summary",
      }) as HTMLButtonElement).disabled
    ).toBe(false)
  })

  it("rejects unsupported files with a clear message", async () => {
    render(<Summarizer />)
    upload(new File(["data"], "photo.png", { type: "image/png" }))

    expect(
      await screen.findByText(
        "Unsupported file type. Upload a PDF (.pdf) or text (.txt) file."
      )
    ).toBeTruthy()
    expect(textarea().value).toBe("")
    expect(
      (screen.getByRole("button", {
        name: "Generate summary",
      }) as HTMLButtonElement).disabled
    ).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("shows a clear message when a PDF has no readable text", async () => {
    mockPdf([[]])

    render(<Summarizer />)
    upload(pdfFile("scanned.pdf"))

    expect(
      await screen.findByText(
        "No readable text was found in this PDF. It may be a scanned document."
      )
    ).toBeTruthy()
    expect(screen.queryByText("scanned.pdf")).toBeNull()
  })

  it("accepts a file dropped onto the upload area", async () => {
    render(<Summarizer />)

    const dropzone = screen.getByRole("button", { name: /Upload a document/ })
    const file = new File(["Dropped text."], "dropped.txt", {
      type: "text/plain",
    })

    fireEvent.dragEnter(dropzone, { dataTransfer: { files: [file] } })
    expect(await screen.findByText("Drop your document")).toBeTruthy()
    expect(
      screen.getByText("Release to upload a PDF or TXT file")
    ).toBeTruthy()

    fireEvent.drop(dropzone, { dataTransfer: { files: [file] } })

    expect(await screen.findByText("dropped.txt")).toBeTruthy()
    expect(textarea().value).toBe("Dropped text.")
  })

  it("accepts a file dropped on the text area", async () => {
    render(<Summarizer />)

    fireEvent.drop(screen.getByLabelText("Your text"), {
      dataTransfer: {
        files: [
          new File(["Dropped on the text area."], "from-textarea.txt", {
            type: "text/plain",
          }),
        ],
      },
    })

    expect(await screen.findByText("from-textarea.txt")).toBeTruthy()
    expect(textarea().value).toBe("Dropped on the text area.")
  })

  it("clears the uploaded file details along with the text", async () => {
    render(<Summarizer />)
    upload(new File(["Some text."], "notes.txt", { type: "text/plain" }))
    await screen.findByText("notes.txt")

    fireEvent.click(screen.getByRole("button", { name: "Clear input" }))

    expect(screen.queryByText("notes.txt")).toBeNull()
    expect(textarea().value).toBe("")
  })

  it("sends the selected output format with the extracted text", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ summary: "Bulleted summary." }))

    render(<Summarizer />)
    upload(new File(["Some text."], "notes.txt", { type: "text/plain" }))
    await screen.findByText("notes.txt")

    fireEvent.click(screen.getByRole("radio", { name: "Bullets" }))
    fireEvent.click(screen.getByRole("button", { name: "Generate summary" }))
    await screen.findByText("Bulleted summary.")

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(String(init.body)).format).toBe("bullets")
  })
})
