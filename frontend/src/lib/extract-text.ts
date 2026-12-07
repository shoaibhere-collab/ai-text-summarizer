/**
 * Client-side text extraction for uploaded documents.
 *
 * The extracted text is sent to the existing ``/summarize`` endpoint, so the
 * API contract and the Gemini integration stay unchanged.
 */

export const MAX_FILE_BYTES = 10 * 1024 * 1024

export const ACCEPT_ATTRIBUTE = ".pdf,.txt,application/pdf,text/plain"

const PDF_EXTENSION = ".pdf"
const TEXT_EXTENSION = ".txt"

export class DocumentExtractionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "DocumentExtractionError"
  }
}

export interface UploadedDocument {
  name: string
  size: number
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`

  const units = ["KB", "MB", "GB"]
  let value = bytes / 1024
  let unitIndex = 0

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }

  const rounded = value >= 10 ? value.toFixed(0) : value.toFixed(1)
  return `${rounded} ${units[unitIndex]}`
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".")
  return dot === -1 ? "" : name.slice(dot).toLowerCase()
}

function isPdf(file: File): boolean {
  const extension = extensionOf(file.name)
  if (extension === PDF_EXTENSION) return true
  return !extension && file.type === "application/pdf"
}

function isText(file: File): boolean {
  const extension = extensionOf(file.name)
  if (extension === TEXT_EXTENSION) return true
  return !extension && file.type === "text/plain"
}

export function validateDocument(file: File): void {
  if (!isPdf(file) && !isText(file)) {
    throw new DocumentExtractionError(
      "Unsupported file type. Upload a PDF (.pdf) or text (.txt) file."
    )
  }

  if (file.size === 0) {
    throw new DocumentExtractionError(
      "This file is empty. Upload a document that contains text."
    )
  }

  if (file.size > MAX_FILE_BYTES) {
    throw new DocumentExtractionError(
      `This file is ${formatFileSize(file.size)}. Upload a file smaller than 10 MB.`
    )
  }
}

interface PdfTextItem {
  str?: unknown
  hasEOL?: boolean
}

function joinTextItems(items: unknown[]): string {
  let text = ""

  for (const item of items) {
    const { str, hasEOL } = item as PdfTextItem
    if (typeof str !== "string") continue

    text += str
    if (hasEOL) text += "\n"
  }

  return text
}

function normalisePdfText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

function pdfErrorMessage(cause: unknown): string {
  const name =
    cause instanceof Error
      ? cause.name
      : typeof cause === "object" && cause !== null && "name" in cause
        ? String((cause as { name?: unknown }).name)
        : ""

  if (name === "PasswordException") {
    return "This PDF is password-protected. Upload a PDF without a password."
  }

  if (name === "InvalidPDFException") {
    return "This PDF couldn't be read. It may be damaged or not a valid PDF."
  }

  return "Couldn't read this PDF. It may be damaged or not a valid PDF."
}

async function extractPdfText(file: File): Promise<string> {
  let pdf: import("pdfjs-dist").PDFDocumentProxy

  try {
    const [pdfjs, worker] = await Promise.all([
      import("pdfjs-dist"),
      import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
    ])

    pdfjs.GlobalWorkerOptions.workerSrc = worker.default

    const data = new Uint8Array(await file.arrayBuffer())
    pdf = await pdfjs.getDocument({ data }).promise
  } catch (cause) {
    throw new DocumentExtractionError(pdfErrorMessage(cause))
  }

  try {
    const pages: string[] = []

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber)
      const content = await page.getTextContent()
      pages.push(joinTextItems(content.items))
    }

    const text = normalisePdfText(pages.join("\n\n"))

    if (!text) {
      throw new DocumentExtractionError(
        "No readable text was found in this PDF. It may be a scanned document."
      )
    }

    return text
  } catch (cause) {
    if (cause instanceof DocumentExtractionError) throw cause
    throw new DocumentExtractionError(
      "Couldn't read the text in this PDF. Please try again."
    )
  } finally {
    await pdf.destroy().catch(() => undefined)
  }
}

async function extractPlainText(file: File): Promise<string> {
  let raw: string

  try {
    raw = await file.text()
  } catch {
    throw new DocumentExtractionError(
      "Couldn't read this file. Please try again."
    )
  }

  const text = raw.replace(/^\uFEFF/, "").trim()

  if (!text) {
    throw new DocumentExtractionError(
      "This file doesn't contain any readable text."
    )
  }

  return text
}

/**
 * Validate an uploaded file and return its readable text.
 *
 * Raises ``DocumentExtractionError`` with a user-facing message when the file
 * is unsupported, too large, unreadable, or contains no text.
 */
export async function extractDocumentText(file: File): Promise<string> {
  validateDocument(file)

  if (isPdf(file)) return extractPdfText(file)
  return extractPlainText(file)
}
