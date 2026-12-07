import { describe, expect, it, vi } from "vitest"

import {
  DocumentExtractionError,
  MAX_FILE_BYTES,
  extractDocumentText,
  formatFileSize,
  validateDocument,
} from "@/lib/extract-text"

const { getDocumentMock } = vi.hoisted(() => ({ getDocumentMock: vi.fn() }))

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: getDocumentMock,
}))

vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({
  default: "pdf.worker.mjs",
}))

function pdfFile(name = "report.pdf") {
  return new File(["%PDF-1.4 test fixture"], name, { type: "application/pdf" })
}

function mockPdf(pages: string[][]) {
  const destroy = vi.fn().mockResolvedValue(undefined)
  const getPage = vi.fn(async (pageNumber: number) => ({
    getTextContent: async () => ({
      items: pages[pageNumber - 1].map((str) => ({ str, hasEOL: false })),
    }),
  }))

  getDocumentMock.mockReturnValue({
    promise: Promise.resolve({
      numPages: pages.length,
      getPage,
      destroy,
    }),
  })

  return { destroy, getPage }
}

describe("extractDocumentText", () => {
  it("extracts and trims the text from a TXT file", async () => {
    const file = new File(["\uFEFF  A plain text document.  "], "notes.txt", {
      type: "text/plain",
    })

    await expect(extractDocumentText(file)).resolves.toBe(
      "A plain text document."
    )
  })

  it("extracts text from every page of a PDF", async () => {
    const { destroy, getPage } = mockPdf([["First page"], ["Second page"]])

    await expect(extractDocumentText(pdfFile())).resolves.toBe(
      "First page\n\nSecond page"
    )
    expect(getPage).toHaveBeenCalledTimes(2)
    expect(destroy).toHaveBeenCalledTimes(1)
  })

  it("rejects a PDF that contains no readable text", async () => {
    mockPdf([[]])

    await expect(extractDocumentText(pdfFile())).rejects.toThrow(
      "No readable text was found in this PDF."
    )
  })

  it("explains when a PDF is password-protected", async () => {
    const error = new Error("Password required")
    error.name = "PasswordException"
    getDocumentMock.mockReturnValue({ promise: Promise.reject(error) })

    await expect(extractDocumentText(pdfFile())).rejects.toThrow(
      "This PDF is password-protected."
    )
  })

  it("rejects an empty text file", async () => {
    const file = new File(["   "], "empty.txt", { type: "text/plain" })

    await expect(extractDocumentText(file)).rejects.toThrow(
      "This file doesn't contain any readable text."
    )
  })
})

describe("validateDocument", () => {
  it("rejects unsupported file types", () => {
    const file = new File(["data"], "notes.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    })

    expect(() => validateDocument(file)).toThrow(DocumentExtractionError)
    expect(() => validateDocument(file)).toThrow("Unsupported file type")
  })

  it("rejects empty files", () => {
    const file = new File([], "empty.txt", { type: "text/plain" })

    expect(() => validateDocument(file)).toThrow(
      "This file is empty. Upload a document that contains text."
    )
  })

  it("rejects files above the size limit", () => {
    const file = {
      name: "large.txt",
      type: "text/plain",
      size: MAX_FILE_BYTES + 1,
    } as File

    expect(() => validateDocument(file)).toThrow("smaller than 10 MB")
  })

  it("accepts PDF and TXT files", () => {
    expect(() => validateDocument(pdfFile())).not.toThrow()
    expect(() =>
      validateDocument(new File(["text"], "notes.txt", { type: "text/plain" }))
    ).not.toThrow()
  })
})

describe("formatFileSize", () => {
  it("formats bytes, kilobytes and megabytes", () => {
    expect(formatFileSize(512)).toBe("512 B")
    expect(formatFileSize(2_048)).toBe("2.0 KB")
    expect(formatFileSize(2 * 1024 * 1024)).toBe("2.0 MB")
  })
})
