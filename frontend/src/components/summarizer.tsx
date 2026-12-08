import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent as ReactDragEvent,
} from "react"
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  FileText,
  FileType,
  LoaderCircle,
  Sparkles,
  TriangleAlert,
  Upload,
  X,
} from "lucide-react"

import {
  FormatSelector,
  type OutputFormat,
} from "@/components/format-selector"
import {
  LengthSelector,
  SUMMARY_LENGTHS,
  type SummaryLength,
} from "@/components/length-selector"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  downloadSummary,
  type SummaryDownloadFormat,
} from "@/lib/download-summary"
import { formatSummaryForDisplay } from "@/lib/format-summary"
import {
  ACCEPT_ATTRIBUTE,
  DocumentExtractionError,
  extractDocumentText,
  formatFileSize,
  type UploadedDocument,
} from "@/lib/extract-text"
import { cn } from "@/lib/utils"

const MAX_CHARACTERS = 20_000
const LOCAL_API_BASE_URL = "http://127.0.0.1:8000"
const PRODUCTION_API_BASE_URL =
  "https://backend-production-ddce872f.up.railway.app"
// `VITE_API_BASE_URL` always wins. When it is unset, the dev server talks to a
// local backend and production builds talk to the deployed Railway backend, so
// a deployment never falls back to localhost.
const CONFIGURED_API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").trim()
const API_BASE_URL = (
  CONFIGURED_API_BASE_URL ||
  (import.meta.env.DEV ? LOCAL_API_BASE_URL : PRODUCTION_API_BASE_URL)
).replace(/\/+$/, "")

interface SummarizeResponse {
  summary: string
}

interface ApiErrorResponse {
  error?: { code?: string; message?: string }
}

type CopyState = "idle" | "copied" | "failed"

interface DownloadFeedback {
  tone: "success" | "error"
  message: string
}

async function copyToClipboard(value: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value)
      return true
    } catch {
      // Fall through to the legacy path when clipboard access is denied.
    }
  }

  if (typeof document.execCommand !== "function") return false

  const textarea = document.createElement("textarea")
  textarea.value = value
  textarea.setAttribute("readonly", "")
  textarea.style.position = "fixed"
  textarea.style.top = "0"
  textarea.style.left = "-9999px"
  textarea.style.opacity = "0"
  document.body.appendChild(textarea)
  textarea.select()
  textarea.setSelectionRange(0, value.length)

  try {
    return document.execCommand("copy")
  } finally {
    document.body.removeChild(textarea)
  }
}

export function Summarizer() {
  const [text, setText] = useState("")
  const [length, setLength] = useState<SummaryLength>("medium")
  const [format, setFormat] = useState<OutputFormat>("paragraph")
  const [summary, setSummary] = useState("")
  const [error, setError] = useState("")
  const [isGenerating, setIsGenerating] = useState(false)
  const [copyState, setCopyState] = useState<CopyState>("idle")
  const [downloadFeedback, setDownloadFeedback] =
    useState<DownloadFeedback | null>(null)
  const [isDownloadOpen, setIsDownloadOpen] = useState(false)
  const [isDownloading, setIsDownloading] = useState(false)
  const [uploadedFile, setUploadedFile] = useState<UploadedDocument | null>(
    null
  )
  const [fileError, setFileError] = useState("")
  const [isExtracting, setIsExtracting] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)
  const downloadMenuRef = useRef<HTMLDivElement>(null)
  const copyResetTimer = useRef<number | null>(null)
  const downloadResetTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyResetTimer.current !== null) {
        window.clearTimeout(copyResetTimer.current)
      }
      if (downloadResetTimer.current !== null) {
        window.clearTimeout(downloadResetTimer.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!isDownloadOpen) return

    function handlePointerDown(event: MouseEvent) {
      if (!downloadMenuRef.current?.contains(event.target as Node)) {
        setIsDownloadOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsDownloadOpen(false)
    }

    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [isDownloadOpen])

  // Keep the browser from navigating away when a file is dropped anywhere on
  // the page. Drops on the summarizer card are handled by the section below.
  useEffect(() => {
    function isFileDrag(event: DragEvent) {
      return Array.from(event.dataTransfer?.types ?? []).includes("Files")
    }

    function preventFileDrop(event: DragEvent) {
      if (isFileDrag(event)) event.preventDefault()
    }

    window.addEventListener("dragover", preventFileDrop)
    window.addEventListener("drop", preventFileDrop)

    return () => {
      window.removeEventListener("dragover", preventFileDrop)
      window.removeEventListener("drop", preventFileDrop)
    }
  }, [])

  const characterCount = text.length
  const nearLimit = characterCount >= MAX_CHARACTERS * 0.9
  const lengthLabel =
    SUMMARY_LENGTHS.find((option) => option.value === length)?.label ?? "Medium"
  const displaySummary = formatSummaryForDisplay(summary, format)

  function resetCopyFeedback() {
    if (copyResetTimer.current !== null) {
      window.clearTimeout(copyResetTimer.current)
      copyResetTimer.current = null
    }
    setCopyState("idle")
  }

  function resetDownloadFeedback() {
    if (downloadResetTimer.current !== null) {
      window.clearTimeout(downloadResetTimer.current)
      downloadResetTimer.current = null
    }
    setDownloadFeedback(null)
  }

  function scheduleDownloadFeedbackReset() {
    if (downloadResetTimer.current !== null) {
      window.clearTimeout(downloadResetTimer.current)
    }
    downloadResetTimer.current = window.setTimeout(() => {
      setDownloadFeedback(null)
      downloadResetTimer.current = null
    }, 3500)
  }

  function handleTextChange(value: string) {
    setText(value)
    if (error) setError("")
    if (copyState !== "idle") resetCopyFeedback()
  }

  function handleClear() {
    if (isExtracting || isGenerating) return
    setText("")
    setSummary("")
    setError("")
    setUploadedFile(null)
    setFileError("")
    setIsDownloadOpen(false)
    resetCopyFeedback()
    resetDownloadFeedback()
    if (fileInputRef.current) fileInputRef.current.value = ""
    textareaRef.current?.focus()
  }

  function handleLengthChange(nextLength: SummaryLength) {
    if (isGenerating || isExtracting) return
    setLength(nextLength)
    setSummary("")
    setError("")
    resetCopyFeedback()
  }

  function handleFormatChange(nextFormat: OutputFormat) {
    if (isGenerating || isExtracting) return
    setFormat(nextFormat)
    setSummary("")
    setError("")
    resetCopyFeedback()
  }

  async function handleFileSelected(file: File) {
    if (isExtracting || isGenerating) return

    setIsExtracting(true)
    setUploadedFile(null)
    setFileError("")
    setError("")
    resetCopyFeedback()

    try {
      const extracted = await extractDocumentText(file)

      if (extracted.length > MAX_CHARACTERS) {
        throw new DocumentExtractionError(
          `This document contains ${extracted.length.toLocaleString()} characters, which exceeds the ${MAX_CHARACTERS.toLocaleString()}-character limit. Try a shorter document.`
        )
      }

      setText(extracted)
      setUploadedFile({ name: file.name, size: file.size })
      setSummary("")
    } catch (cause) {
      setUploadedFile(null)
      setFileError(
        cause instanceof Error
          ? cause.message
          : "Couldn't read this file. Please try again."
      )
    } finally {
      setIsExtracting(false)
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // Reset the input so re-selecting the same file still triggers a change.
    event.target.value = ""
    if (file) void handleFileSelected(file)
  }

  function resetDragState() {
    dragDepth.current = 0
    setIsDragging(false)
  }

  function handleDragEnter(event: ReactDragEvent<HTMLElement>) {
    event.preventDefault()
    if (isExtracting || isGenerating) return

    dragDepth.current += 1
    setIsDragging(true)
  }

  function handleDragOver(event: ReactDragEvent<HTMLElement>) {
    event.preventDefault()
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect =
        isExtracting || isGenerating ? "none" : "copy"
    }
  }

  function handleDragLeave(event: ReactDragEvent<HTMLElement>) {
    event.preventDefault()
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setIsDragging(false)
  }

  function handleDrop(event: ReactDragEvent<HTMLElement>) {
    event.preventDefault()
    resetDragState()
    if (isExtracting || isGenerating) return

    const file = event.dataTransfer?.files?.[0]
    if (file) void handleFileSelected(file)
  }

  function handleRemoveFile() {
    if (isExtracting || isGenerating) return
    setUploadedFile(null)
    setFileError("")
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  async function handleGenerate() {
    if (!text.trim() || isGenerating || isExtracting) return

    setIsGenerating(true)
    setSummary("")
    setError("")
    setIsDownloadOpen(false)
    resetCopyFeedback()
    resetDownloadFeedback()

    try {
      const response = await fetch(`${API_BASE_URL}/summarize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, length, format }),
      })

      const payload = (await response.json().catch(() => null)) as
        | (Partial<SummarizeResponse> & ApiErrorResponse)
        | null

      if (!response.ok) {
        throw new Error(
          payload?.error?.message ||
            `The summarizer returned an error (${response.status}).`
        )
      }

      if (!payload?.summary) {
        throw new Error("The summarizer returned an empty response.")
      }

      setSummary(payload.summary)
    } catch (cause) {
      setError(
        cause instanceof TypeError
          ? "Could not reach the summarizer API. Make sure the backend is running, then try again."
          : cause instanceof Error
            ? cause.message
            : "Something went wrong while summarizing. Please try again."
      )
    } finally {
      setIsGenerating(false)
    }
  }

  async function handleCopy() {
    if (!summary) return

    setIsDownloadOpen(false)
    resetDownloadFeedback()

    const copied = await copyToClipboard(displaySummary)
    setCopyState(copied ? "copied" : "failed")

    if (copyResetTimer.current !== null) {
      window.clearTimeout(copyResetTimer.current)
    }
    copyResetTimer.current = window.setTimeout(() => {
      setCopyState("idle")
      copyResetTimer.current = null
    }, 3000)
  }

  async function handleDownload(format: SummaryDownloadFormat) {
    if (!summary || isDownloading) return

    setIsDownloadOpen(false)
    setIsDownloading(true)
    resetCopyFeedback()
    resetDownloadFeedback()

    try {
      const filename = await downloadSummary(displaySummary, format)
      setDownloadFeedback({
        tone: "success",
        message: `Downloaded ${filename}.`,
      })
    } catch {
      setDownloadFeedback({
        tone: "error",
        message: "Couldn't download the summary. Please try again.",
      })
    } finally {
      setIsDownloading(false)
      scheduleDownloadFeedbackReset()
    }
  }

  return (
    <section
      id="summarize"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="mx-auto w-full max-w-6xl px-5 sm:px-8"
    >
      <div className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-[0_1px_2px_rgba(24,24,27,0.04),0_24px_48px_-24px_rgba(24,24,27,0.18)]">
        <div className="grid lg:grid-cols-2">
          {/* Input */}
          <div className="flex min-w-0 flex-col gap-5 border-b border-border/80 p-5 sm:p-7 lg:border-b-0 lg:border-r">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <Label htmlFor="source-text" className="text-sm font-semibold">
                  Your text
                </Label>
                <p className="text-pretty text-xs text-muted-foreground">
                  Paste text, or upload or drop a PDF or TXT file.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {(text.length > 0 || uploadedFile) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleClear}
                    disabled={isGenerating || isExtracting}
                    aria-label="Clear input"
                    title="Clear input"
                    className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <X />
                    Clear
                  </Button>
                )}
                <span
                  className={cn(
                    "rounded-md px-1.5 py-0.5 text-xs tabular-nums",
                    nearLimit
                      ? "bg-amber-100 text-amber-700"
                      : "text-muted-foreground"
                  )}
                >
                  {characterCount.toLocaleString()}
                  <span className="hidden text-muted-foreground/60 sm:inline">
                    {" "}
                    / {MAX_CHARACTERS.toLocaleString()}
                  </span>
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT_ATTRIBUTE}
                aria-label="Upload PDF or TXT file"
                onChange={handleFileChange}
                disabled={isExtracting || isGenerating}
                className="sr-only"
              />

              <div
                className={cn(
                  "rounded-xl transition-shadow",
                  isDragging &&
                    "ring-2 ring-primary/50 ring-offset-2 ring-offset-background"
                )}
              >
                {uploadedFile ? (
                  <div className="flex items-center gap-3 rounded-xl border border-border/80 bg-background/60 px-3 py-2.5">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <FileText className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-sm font-medium"
                        title={uploadedFile.name}
                      >
                        {uploadedFile.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {isDragging
                          ? "Drop to replace this file"
                          : `${formatFileSize(uploadedFile.size)} · ${characterCount.toLocaleString()} characters`}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleRemoveFile}
                      disabled={isGenerating || isExtracting}
                      aria-label="Remove uploaded file"
                      title="Remove uploaded file"
                      className="h-7 shrink-0 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <X />
                      <span className="hidden sm:inline">Remove</span>
                    </Button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isExtracting || isGenerating}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl border border-dashed border-border bg-background/40 px-3 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
                      isDragging && "border-primary/60 bg-primary/5"
                    )}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      {isExtracting ? (
                        <LoaderCircle className="size-4 animate-spin" />
                      ) : (
                        <Upload className="size-4" />
                      )}
                    </span>
                    <span className="min-w-0 space-y-0.5">
                      <span className="block text-sm font-medium">
                        {isExtracting
                          ? "Extracting text…"
                          : isDragging
                            ? "Drop your document"
                            : "Upload a document"}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {isExtracting
                          ? "Reading your file."
                          : isDragging
                            ? "Release to upload a PDF or TXT file"
                            : "PDF or TXT, up to 10 MB"}
                      </span>
                    </span>
                  </button>
                )}
              </div>

              {fileError && (
                <p
                  role="alert"
                  className="flex items-start gap-1.5 text-xs text-destructive"
                >
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                  {fileError}
                </p>
              )}
            </div>

            <Textarea
              ref={textareaRef}
              id="source-text"
              value={text}
              onChange={(event) => handleTextChange(event.target.value)}
              maxLength={MAX_CHARACTERS}
              disabled={isExtracting || isGenerating}
              placeholder="Paste the text you want to summarize…"
              className="min-h-[240px] flex-1 resize-none rounded-xl border-border/80 bg-background/60 p-4 text-[15px] leading-relaxed shadow-none placeholder:text-muted-foreground/70 focus-visible:ring-1 focus-visible:ring-primary/40 focus-visible:ring-offset-0"
            />

            <div className="mt-auto flex flex-col gap-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
                <LengthSelector
                  value={length}
                  onChange={handleLengthChange}
                  disabled={isGenerating || isExtracting}
                />
                <FormatSelector
                  value={format}
                  onChange={handleFormatChange}
                  disabled={isGenerating || isExtracting}
                />
              </div>
              <Button
                size="lg"
                onClick={handleGenerate}
                disabled={!text.trim() || isGenerating || isExtracting}
                className="w-full shadow-sm sm:w-auto sm:self-end"
              >
                {isGenerating || isExtracting ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <Sparkles />
                )}
                {isExtracting
                  ? "Extracting text…"
                  : isGenerating
                    ? "Summarizing…"
                    : "Generate summary"}
              </Button>
            </div>
          </div>

          {/* Output */}
          <div className="flex min-h-[340px] min-w-0 flex-col bg-muted/40 p-5 sm:min-h-[380px] sm:p-7">
            <div className="flex items-center justify-between gap-3 pb-4">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold">Summary</h2>
                <Badge variant="secondary" className="hidden sm:inline-flex">
                  {lengthLabel}
                </Badge>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCopy}
                  disabled={!summary}
                  className="h-8 gap-1.5 px-2.5 text-muted-foreground"
                >
                  {copyState === "copied" ? (
                    <Check className="text-emerald-600" />
                  ) : (
                    <Copy />
                  )}
                  {copyState === "copied" ? "Copied" : "Copy"}
                </Button>

                <div ref={downloadMenuRef} className="relative">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsDownloadOpen((open) => !open)}
                    disabled={!summary || isDownloading}
                    aria-label="Download summary"
                    aria-haspopup="menu"
                    aria-expanded={isDownloadOpen}
                    aria-controls="summary-download-menu"
                    className="h-8 gap-1.5 px-2.5 text-muted-foreground"
                  >
                    {isDownloading ? (
                      <LoaderCircle className="animate-spin" />
                    ) : (
                      <Download />
                    )}
                    <span className="hidden min-[380px]:inline">Download</span>
                    <ChevronDown className="size-3.5 opacity-60" />
                  </Button>

                  {isDownloadOpen && (
                    <div
                      id="summary-download-menu"
                      role="menu"
                      aria-label="Download summary"
                      className="absolute right-0 top-full z-20 mt-1 w-48 rounded-lg border border-border/80 bg-card p-1 shadow-lg"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleDownload("txt")}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                      >
                        <FileText className="size-3.5 text-muted-foreground" />
                        Download as TXT
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleDownload("pdf")}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                      >
                        <FileType className="size-3.5 text-muted-foreground" />
                        Download as PDF
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div
              aria-live="polite"
              aria-busy={isGenerating}
              className="flex flex-1 rounded-xl border border-border/80 bg-background/70"
            >
              {summary ? (
                <p className="max-h-none w-full animate-fade-in overflow-y-auto whitespace-pre-wrap break-words p-5 text-[15px] leading-7 text-foreground/90 lg:max-h-[320px]">
                  {displaySummary}
                </p>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-12 text-center">
                  <div
                    className={cn(
                      "flex size-11 items-center justify-center rounded-full",
                      error
                        ? "bg-destructive/10 text-destructive"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {isGenerating ? (
                      <LoaderCircle className="size-5 animate-spin" />
                    ) : error ? (
                      <TriangleAlert className="size-5" />
                    ) : (
                      <FileText className="size-5" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-foreground">
                      {isGenerating
                        ? "Summarizing your text"
                        : error
                          ? "Couldn't generate a summary"
                          : "No summary yet"}
                    </p>
                    <p className="mx-auto max-w-[36ch] text-sm leading-relaxed text-muted-foreground">
                      {isGenerating
                        ? "Putting the key points together."
                        : error ||
                          "Add your text, choose a length, and generate a summary."}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <p
              role="status"
              aria-live="polite"
              className={cn(
                "mt-3 flex min-h-4 items-center gap-1.5 text-xs",
                downloadFeedback?.tone === "success" ||
                  (!downloadFeedback && copyState === "copied")
                  ? "text-emerald-600"
                  : downloadFeedback?.tone === "error" ||
                      (!downloadFeedback && copyState === "failed")
                    ? "text-destructive"
                    : "text-muted-foreground"
              )}
            >
              {downloadFeedback ? (
                <>
                  {downloadFeedback.tone === "success" ? (
                    <Check className="size-3.5 shrink-0" />
                  ) : (
                    <TriangleAlert className="size-3.5 shrink-0" />
                  )}
                  {downloadFeedback.message}
                </>
              ) : copyState === "copied" ? (
                <>
                  <Check className="size-3.5 shrink-0" />
                  Summary copied to clipboard.
                </>
              ) : copyState === "failed" ? (
                <>
                  <TriangleAlert className="size-3.5 shrink-0" />
                  Couldn't copy automatically. Select the summary and copy it
                  manually.
                </>
              ) : summary ? (
                `${lengthLabel} ${
                  format === "bullets" ? "bullet summary" : "summary"
                } · ${summary.trim().split(/\s+/).length.toLocaleString()} words`
              ) : error ? (
                "Check the message above and try again."
              ) : (
                "Your generated summary will appear here."
              )}
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
