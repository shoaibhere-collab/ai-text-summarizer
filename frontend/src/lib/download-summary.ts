/**
 * Download helpers for generated summaries.
 *
 * TXT downloads preserve the summary exactly as returned by the API. PDF
 * downloads keep paragraph breaks and render markdown-style bullets as a
 * readable list with hanging indents.
 */

export type SummaryDownloadFormat = "txt" | "pdf"

export const SUMMARY_FILENAMES: Record<SummaryDownloadFormat, string> = {
  txt: "summary.txt",
  pdf: "summary.pdf",
}

const PDF_MARGIN = 56
const PDF_FONT_SIZE = 11
const PDF_LINE_HEIGHT = 16
const PDF_PARAGRAPH_GAP = 8
const PDF_BULLET_INDENT = 16

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")

  anchor.href = url
  anchor.download = filename
  anchor.style.display = "none"
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()

  // Give the browser a moment to start the download before releasing the URL.
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function downloadText(summary: string): void {
  const blob = new Blob([summary], { type: "text/plain;charset=utf-8" })
  triggerDownload(blob, SUMMARY_FILENAMES.txt)
}

export async function createSummaryPdf(summary: string): Promise<Blob> {
  const { jsPDF } = await import("jspdf")
  const doc = new jsPDF({ unit: "pt", format: "a4" })

  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const maxWidth = pageWidth - PDF_MARGIN * 2

  doc.setFont("helvetica", "normal")
  doc.setFontSize(PDF_FONT_SIZE)
  doc.setTextColor(30, 30, 30)

  let y = PDF_MARGIN

  function ensureSpace(height: number) {
    if (y + height > pageHeight - PDF_MARGIN) {
      doc.addPage()
      y = PDF_MARGIN
    }
  }

  function writeWrappedLines(lines: string[], x: number) {
    for (const line of lines) {
      ensureSpace(PDF_LINE_HEIGHT)
      doc.text(line, x, y)
      y += PDF_LINE_HEIGHT
    }
  }

  const lines = summary.replace(/\r\n?/g, "\n").split("\n")

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+$/, "")

    if (!line.trim()) {
      if (y > PDF_MARGIN) y += PDF_PARAGRAPH_GAP
      continue
    }

    const bulletMatch = line.match(/^\s*([-*•]|\d+[.)])\s+(.*)$/)

    if (bulletMatch) {
      const marker = /^\d/.test(bulletMatch[1]) ? bulletMatch[1] : "•"
      ensureSpace(PDF_LINE_HEIGHT)
      doc.text(marker, PDF_MARGIN, y)
      writeWrappedLines(
        doc.splitTextToSize(
          bulletMatch[2],
          maxWidth - PDF_BULLET_INDENT
        ),
        PDF_MARGIN + PDF_BULLET_INDENT
      )
    } else {
      writeWrappedLines(
        doc.splitTextToSize(line.trim(), maxWidth),
        PDF_MARGIN
      )
    }
  }

  return doc.output("blob")
}

/**
 * Trigger a browser download of the summary.
 *
 * Returns the filename that was downloaded so callers can show feedback.
 * Throws when the summary is empty or the PDF cannot be generated.
 */
export async function downloadSummary(
  summary: string,
  format: SummaryDownloadFormat
): Promise<string> {
  if (!summary.trim()) {
    throw new Error("There is no summary to download.")
  }

  if (format === "txt") {
    downloadText(summary)
    return SUMMARY_FILENAMES.txt
  }

  const blob = await createSummaryPdf(summary)
  triggerDownload(blob, SUMMARY_FILENAMES.pdf)
  return SUMMARY_FILENAMES.pdf
}
