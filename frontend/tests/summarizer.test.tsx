import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { Summarizer } from "@/components/summarizer"

const fetchMock = vi.fn()
const writeTextMock = vi.fn()
const clipboardDescriptor = Object.getOwnPropertyDescriptor(
  navigator,
  "clipboard"
)
const execCommandDescriptor = Object.getOwnPropertyDescriptor(
  document,
  "execCommand"
)

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response
}

function renderSummarizer() {
  render(<Summarizer />)
  return {
    textarea: screen.getByLabelText("Your text"),
    generateButton: () =>
      screen.getByRole("button", { name: "Generate summary" }),
  }
}

beforeEach(() => {
  fetchMock.mockReset()
  writeTextMock.mockReset()
  vi.stubGlobal("fetch", fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  if (clipboardDescriptor) {
    Object.defineProperty(navigator, "clipboard", clipboardDescriptor)
  } else {
    Reflect.deleteProperty(navigator, "clipboard")
  }
  if (execCommandDescriptor) {
    Object.defineProperty(document, "execCommand", execCommandDescriptor)
  } else {
    Reflect.deleteProperty(document, "execCommand")
  }
})

describe("Summarizer API integration", () => {
  it("disables Generate until non-blank text is entered", () => {
    const { textarea, generateButton } = renderSummarizer()

    expect((generateButton() as HTMLButtonElement).disabled).toBe(true)

    fireEvent.change(textarea, { target: { value: "A source article." } })
    expect((generateButton() as HTMLButtonElement).disabled).toBe(false)

    fireEvent.change(textarea, { target: { value: "   " } })
    expect((generateButton() as HTMLButtonElement).disabled).toBe(true)
  })

  it("posts text, length and format, then renders the summary", async () => {
    let resolveRequest!: (response: Response) => void
    const pendingRequest = new Promise<Response>((resolve) => {
      resolveRequest = resolve
    })
    fetchMock.mockReturnValue(pendingRequest)

    const { textarea, generateButton } = renderSummarizer()

    fireEvent.click(screen.getByRole("radio", { name: "Short" }))
    fireEvent.change(textarea, { target: { value: "The source text." } })
    fireEvent.click(generateButton())

    const loadingButton = screen.getByRole("button", {
      name: "Summarizing…",
    }) as HTMLButtonElement
    expect(loadingButton.disabled).toBe(true)
    expect((textarea as HTMLTextAreaElement).disabled).toBe(true)
    expect(screen.getByText("Summarizing your text")).toBeTruthy()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toMatch(/\/summarize$/)
    expect(init.method).toBe("POST")
    expect(init.headers).toEqual({ "Content-Type": "application/json" })
    expect(JSON.parse(String(init.body))).toEqual({
      text: "The source text.",
      length: "short",
      format: "paragraph",
    })

    await act(async () => {
      resolveRequest(jsonResponse({ summary: "Mocked Gemini summary." }))
      await pendingRequest
    })

    expect(screen.getByText("Mocked Gemini summary.")).toBeTruthy()
    expect(screen.getByText("Short summary · 3 words")).toBeTruthy()
    expect((textarea as HTMLTextAreaElement).disabled).toBe(false)
    expect((generateButton() as HTMLButtonElement).disabled).toBe(false)
  })

  it("shows the backend error message for a failed response", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "provider_rate_limited",
            message: "The AI provider is rate limiting requests.",
          },
        },
        429
      )
    )

    const { textarea, generateButton } = renderSummarizer()
    fireEvent.change(textarea, { target: { value: "The source text." } })
    fireEvent.click(generateButton())

    expect(
      await screen.findByText("The AI provider is rate limiting requests.")
    ).toBeTruthy()
    expect(screen.getByText("Couldn't generate a summary")).toBeTruthy()
    expect(screen.getByText("Check the message above and try again.")).toBeTruthy()
  })

  it("falls back to a status message when the error body is not JSON", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => {
        throw new SyntaxError("Unexpected token")
      },
    } as Response)

    const { textarea, generateButton } = renderSummarizer()
    fireEvent.change(textarea, { target: { value: "The source text." } })
    fireEvent.click(generateButton())

    expect(
      await screen.findByText("The summarizer returned an error (502).")
    ).toBeTruthy()
  })

  it("shows a user-friendly message when the backend is unreachable", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))

    const { textarea, generateButton } = renderSummarizer()
    fireEvent.change(textarea, { target: { value: "The source text." } })
    fireEvent.click(generateButton())

    expect(
      await screen.findByText(/Could not reach the summarizer API/)
    ).toBeTruthy()
  })

  it("clears the text and generated summary", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ summary: "Mocked Gemini summary." })
    )

    const { textarea, generateButton } = renderSummarizer()
    fireEvent.change(textarea, { target: { value: "The source text." } })
    fireEvent.click(generateButton())
    await screen.findByText("Mocked Gemini summary.")

    fireEvent.click(screen.getByRole("button", { name: "Clear input" }))

    expect((textarea as HTMLTextAreaElement).value).toBe("")
    expect(screen.queryByText("Mocked Gemini summary.")).toBeNull()
    expect(screen.getByText("No summary yet")).toBeTruthy()
    expect((generateButton() as HTMLButtonElement).disabled).toBe(true)
    expect(document.activeElement).toBe(textarea)
  })

  it("copies bullet summaries with the visible bullet characters", async () => {
    writeTextMock.mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    })
    fetchMock.mockResolvedValue(
      jsonResponse({ summary: "* First point\n* Second point" })
    )

    const { textarea, generateButton } = renderSummarizer()
    fireEvent.change(textarea, { target: { value: "The source text." } })
    fireEvent.click(screen.getByRole("radio", { name: "Bullets" }))
    fireEvent.click(generateButton())

    expect(await screen.findByText(/First point/)).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Copy" }))

    expect(
      await screen.findByText("Summary copied to clipboard.")
    ).toBeTruthy()
    expect(writeTextMock).toHaveBeenCalledWith("• First point\n• Second point")
  })

  it("copies the summary and announces success", async () => {
    writeTextMock.mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    })
    fetchMock.mockResolvedValue(
      jsonResponse({ summary: "Mocked Gemini summary." })
    )

    const { textarea, generateButton } = renderSummarizer()
    fireEvent.change(textarea, { target: { value: "The source text." } })
    fireEvent.click(generateButton())
    await screen.findByText("Mocked Gemini summary.")

    fireEvent.click(screen.getByRole("button", { name: "Copy" }))

    expect(writeTextMock).toHaveBeenCalledWith("Mocked Gemini summary.")
    expect(
      await screen.findByText("Summary copied to clipboard.")
    ).toBeTruthy()
    expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy()
  })

  it("explains when the summary could not be copied", async () => {
    writeTextMock.mockRejectedValue(new Error("Clipboard permission denied"))
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    })
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: vi.fn(() => false),
    })
    fetchMock.mockResolvedValue(
      jsonResponse({ summary: "Mocked Gemini summary." })
    )

    const { textarea, generateButton } = renderSummarizer()
    fireEvent.change(textarea, { target: { value: "The source text." } })
    fireEvent.click(generateButton())
    await screen.findByText("Mocked Gemini summary.")

    fireEvent.click(screen.getByRole("button", { name: "Copy" }))

    expect(
      await screen.findByText(/Couldn't copy automatically/)
    ).toBeTruthy()
  })
})
