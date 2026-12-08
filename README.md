# Summari — AI Text Summarizer

A full-stack AI text summarizer that turns long articles, reports, and documents into clear, faithful summaries — at the length and format you choose.

Paste text or drop in a PDF/TXT file, pick **Short**, **Medium**, or **Detailed**, choose **Paragraph** or **Bullets**, and get a summary you can copy or download in one click.

The project is split into a **FastAPI backend** that wraps the Google Gemini API and a **React + TypeScript frontend** that provides the workspace UI.

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)

---

## Overview

Summari is a two-tier application:

| Layer        | Responsibility                                                                                 |
| ------------ | ---------------------------------------------------------------------------------------------- |
| **Frontend** | Collects text or extracts it from a document, calls the API, and renders/copies/downloads the summary. |
| **Backend**  | Validates the request, builds a constrained prompt, calls Google Gemini, and normalizes the result or error. |

The API key never reaches the browser: all provider calls are made server-side.

---

## Key Features

- **Three summary lengths** — `short`, `medium`, and `detailed`, each with its own word-count guidance in the prompt.
- **Two output formats** — flowing `paragraph` prose or a self-contained `bullets` list.
- **Paste, upload, or drag & drop** — reads text directly from PDF (`.pdf`) and plain text (`.txt`) files up to 10 MB.
- **Client-side extraction** — document parsing happens in the browser with `pdfjs-dist`, so only the extracted text is sent to the API.
- **Copy to clipboard** — with a legacy fallback when clipboard permissions are denied.
- **Download as TXT or PDF** — generated in the browser; PDF export preserves paragraph breaks and renders bullets with hanging indents.
- **Live character counter** — warns as you approach the 20,000-character input limit.
- **Consistent error handling** — every failure returns the same `{ "error": { "code", "message" } }` envelope with a machine-readable code.
- **Provider failure mapping** — authentication problems, rate limits, timeouts, and unavailable models map to distinct HTTP statuses and messages.
- **Grounded prompting** — the system prompt forbids inventing facts and ignores instructions embedded in the source text (prompt-injection resistant).
- **Configurable runtime** — model, timeout, input limit, and CORS origins are all environment-driven.
- **Accessible UI** — labelled controls, `aria-live` status regions, keyboard-dismissable menus, and disabled states during work.
- **Tested on both tiers** — 20 backend tests and 43 frontend tests.

---

## Tech Stack

### Backend

| Technology                      | Purpose                                       |
| ------------------------------- | --------------------------------------------- |
| [FastAPI](https://fastapi.tiangolo.com/) | HTTP API, routing, CORS, and error handlers |
| [Uvicorn](https://www.uvicorn.org/)      | ASGI server                                |
| [Pydantic](https://docs.pydantic.dev/)   | Request/response models and validation (via FastAPI) |
| [google-genai](https://github.com/googleapis/python-genai) | Google Gemini SDK |
| [python-dotenv](https://pypi.org/project/python-dotenv/) | Loads `.env` at startup |
| pytest + httpx                  | Test suite and `TestClient` transport          |

### Frontend

| Technology                                       | Purpose                                |
| ------------------------------------------------ | -------------------------------------- |
| [React 19](https://react.dev/)                   | UI components                          |
| [TypeScript](https://www.typescriptlang.org/)    | Type safety                            |
| [Vite 8](https://vite.dev/)                      | Dev server and production build        |
| [Tailwind CSS 3](https://tailwindcss.com/)       | Styling and design tokens              |
| [Radix UI](https://www.radix-ui.com/) primitives | Accessible label and slot utilities    |
| [Lucide](https://lucide.dev/)                    | Icons                                  |
| [pdfjs-dist](https://mozilla.github.io/pdf.js/)  | PDF text extraction in the browser     |
| [jsPDF](https://github.com/parallax/jsPDF)       | PDF generation for downloads           |
| Vitest + Testing Library                         | Unit and component tests               |
| Oxlint                                           | Linting                                |

---

## How the Application Works

```
Browser (React)
   │  1. Paste text, or upload/drop a PDF/TXT file
   │  2. Extract text in the browser (pdfjs-dist)
   │  3. POST /summarize  { text, length, format }
   ▼
FastAPI backend
   │  4. Validate the payload (Pydantic)
   │  5. Build a system instruction + user prompt
   │  6. Call Google Gemini (temperature 0.2, 2 attempts)
   │  7. Clean the response (strip code fences/labels)
   ▼
JSON response { summary, length, format, model, ...counts, usage }
   │
   ▼
Browser: render, copy, or download as TXT/PDF
```

1. **Input** — the user types into the text area, or selects/drops a document. `frontend/src/lib/extract-text.ts` validates the type and size, then extracts text with `pdfjs-dist` (PDF) or `File.text()` (TXT).
2. **Request** — `frontend/src/components/summarizer.tsx` sends `POST {VITE_API_BASE_URL}/summarize` with the text, length, and format.
3. **Validation** — FastAPI validates the body against `SummarizeRequest`. Blank text, oversized text, unknown fields, and invalid enum values are rejected with `422`.
4. **Prompting** — `src/prompts.py` combines a fixed system prompt (faithful, no invention, ignore embedded instructions, reply in the source language) with length and format guidance. The source text is wrapped in `<source_text>` tags.
5. **Generation** — `src/summarizer.py` calls Gemini with a low temperature and maps any SDK/network failure onto an internal `SummarizationError`.
6. **Cleanup** — the model output is stripped of code fences and leading `Summary:` labels before being returned.
7. **Response** — the endpoint returns the summary plus the model name, character/word counts, and token usage when available.
8. **Output** — the UI displays the summary, can copy it, or download it as `summary.txt` / `summary.pdf`.

---

## Project Folder Structure

```
AI-Text-Summarizer/
├── app.py                      # FastAPI app, routes, CORS, error handlers
├── requirements.txt            # Runtime dependencies
├── requirements-dev.txt        # Runtime + test dependencies
├── .env.example                # Backend environment template
├── src/
│   ├── __init__.py
│   ├── config.py               # Environment-driven settings and limits
│   ├── models.py               # Pydantic request/response/error models
│   ├── prompts.py              # System prompt and length/format guidance
│   └── summarizer.py           # Gemini client, cleanup, error mapping
├── tests/
│   ├── test_summarize_endpoint.py   # API contract and status-code tests
│   └── test_error_mapping.py        # Provider error mapping tests
├── docs/
│   └── screenshots/            # README screenshots of the running app
│       ├── 01-home.png
│       ├── 02-workspace.png
│       ├── 03-summary.png
│       ├── 04-upload.png
│       └── 05-mobile.png
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.ts          # Dev server + "@" alias
    ├── vitest.config.ts        # Test runner configuration
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── .env.example            # Frontend environment template
    ├── public/
    │   ├── favicon.svg
    │   └── icons.svg
    ├── src/
    │   ├── main.tsx            # React entry point
    │   ├── App.tsx             # Page composition
    │   ├── index.css           # Tailwind layers and design tokens
    │   ├── components/
    │   │   ├── header.tsx
    │   │   ├── hero.tsx
    │   │   ├── summarizer.tsx      # Main workspace and API call
    │   │   ├── feature-grid.tsx
    │   │   ├── footer.tsx
    │   │   ├── length-selector.tsx
    │   │   ├── format-selector.tsx
    │   │   └── ui/                 # badge, button, card, label, textarea
    │   └── lib/
    │       ├── extract-text.ts     # PDF/TXT extraction and validation
    │       ├── download-summary.ts # TXT and PDF exports
    │       ├── format-summary.ts   # Display formatting
    │       └── utils.ts            # Class-name helper
    └── tests/
        ├── summarizer.test.tsx
        ├── summarizer-upload.test.tsx
        ├── summarizer-download.test.tsx
        ├── extract-text.test.ts
        ├── extract-text-pdf.test.ts
        ├── download-summary.test.ts
        ├── download-summary-pdf.test.ts
        ├── format-summary.test.ts
        └── fixtures/sample.pdf
```

---

## Installation and Setup

### Prerequisites

- **Python 3.10 or newer** (verified on Python 3.15)
- **Node.js 20.19+ or 22.12+** (required by Vite 8; verified on Node 24)
- **npm** (verified on npm 11)
- A **Google Gemini API key** — create one at <https://aistudio.google.com/apikey>

Both servers run independently and must be running at the same time.

### 1. Clone the repository

```bash
git clone <your-repository-url>
cd "AI-Text-Summarizer"
```

### 2. Backend setup

Create a virtual environment from the **project root**:

```bash
python -m venv .venv
```

Activate it with the command for your shell:

```bash
# Windows — PowerShell
.venv\Scripts\Activate.ps1

# Windows — Git Bash
source .venv/Scripts/activate

# macOS / Linux
source .venv/bin/activate
```

> Run all backend commands from the project root with this environment active; `deactivate` leaves it.

Install dependencies:

```bash
# Runtime only
pip install -r requirements.txt

# Or, to also run the backend tests
pip install -r requirements-dev.txt
```

Create your environment file from the template:

```bash
cp .env.example .env
```

Open `.env` and set `GEMINI_API_KEY` to your own key. Then start the API:

```bash
python app.py
```

The backend listens on **http://127.0.0.1:8000** by default.

### 3. Frontend setup

In a **second terminal**, from the `frontend` directory:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

The frontend dev server runs on **http://localhost:5173** by default.

> The included `frontend/.env.example` already points at `http://127.0.0.1:8000`, so no edits are needed for local development unless you change the backend port. In a production build the same variable defaults to the deployed Railway backend, so a deployment never calls localhost.

### 4. Verify the setup

1. Open <http://localhost:5173>.
2. Paste a few paragraphs of text.
3. Click **Generate summary**.
4. If you see **"Could not reach the summarizer API"**, the backend is not running or `VITE_API_BASE_URL` is wrong.
5. If you see an API-key error, `GEMINI_API_KEY` is missing or invalid — fix `.env` and restart the backend.

---

## Environment Variables

Environment files are **not** committed (see `.gitignore`). Only the `.example` templates are tracked. Never commit real keys.

### Backend — `.env` (project root)

Copy `.env.example` to `.env` and fill in your values:

```dotenv
GEMINI_API_KEY=your-api-key-here
GEMINI_MODEL=gemini-3.5-flash-lite

# Optional
# LLM_TIMEOUT_SECONDS=60
# MAX_INPUT_CHARS=20000
# ALLOWED_ORIGINS=http://localhost:5173
# HOST=127.0.0.1
# PORT=8000
```

| Variable             | Required | Default                 | Description                                                                 |
| -------------------- | :------: | ----------------------- | --------------------------------------------------------------------------- |
| `GEMINI_API_KEY`     |    ✅    | —                       | Google Gemini API key. Without it, `/summarize` returns `503 missing_api_key`. |
| `GEMINI_MODEL`       |    ❌    | `gemini-3.5-flash-lite` | Model used for generation. Must be a model your key can access.             |
| `LLM_TIMEOUT_SECONDS`|    ❌    | `60`                    | Provider request timeout in seconds.                                        |
| `MAX_INPUT_CHARS`    |    ❌    | `20000`                 | Maximum accepted input length.                                               |
| `ALLOWED_ORIGINS`    |    ❌    | `*`                     | Comma-separated origins allowed by CORS (e.g. `http://localhost:5173`).      |
| `HOST`               |    ❌    | `127.0.0.1`             | Bind address used by `python app.py`.                                       |
| `PORT`               |    ❌    | `8000`                  | Port used by `python app.py`.                                               |

Notes:

- `MAX_INPUT_CHARS` is read when the app is imported, so **restart the server** after changing it.
- The frontend also enforces a 20,000-character limit (`MAX_CHARACTERS` in `frontend/src/components/summarizer.tsx`). Keep the two values in sync if you change one.
- If `ALLOWED_ORIGINS` is omitted, the API accepts requests from any origin, which is convenient for local work but should be restricted in production.

### Frontend — `frontend/.env`

Copy `frontend/.env.example` to `frontend/.env`:

```dotenv
VITE_API_BASE_URL=http://127.0.0.1:8000
```

| Variable             | Required | Default                 | Description                                      |
| -------------------- | :------: | ----------------------- | ------------------------------------------------ |
| `VITE_API_BASE_URL`  |    ❌    | dev: `http://127.0.0.1:8000`<br>prod: Railway URL | Base URL of the FastAPI backend (no trailing `/`). Overrides both built-in fallbacks. |

Vite only exposes variables prefixed with `VITE_`, so never place the Gemini key here — it would be shipped to the browser.

---

## Run Commands

### Backend (from the project root, virtual environment activated)

```bash
# Option A — recommended: auto-reload during development
uvicorn app:app --reload --port 8000

# Option B — uses HOST and PORT from the environment
python app.py
```

| Command                                  | Purpose                                  |
| ---------------------------------------- | ---------------------------------------- |
| `uvicorn app:app --reload --port 8000`   | Development server with hot reload       |
| `python app.py`                          | Runs Uvicorn using `HOST` / `PORT` env vars |
| `pytest`                                 | Runs the backend test suite              |

### Frontend (from `frontend/`)

```bash
npm run dev       # Start the Vite dev server (http://localhost:5173)
npm run build     # Type-check with tsc and build to frontend/dist
npm run preview   # Serve the production build locally
npm run lint      # Lint with Oxlint
npm test          # Run the Vitest suite once
```

### Running the tests

```bash
# Backend — from the project root
pip install -r requirements-dev.txt
pytest

# Frontend — from frontend/
npm install
npm test
```

Both suites pass in this repository: **20 backend tests** and **43 frontend tests**.

---

## API Endpoint Documentation

Base URL (local): `http://127.0.0.1:8000`

Interactive documentation is generated automatically:

- **Swagger UI:** <http://127.0.0.1:8000/docs>
- **ReDoc:** <http://127.0.0.1:8000/redoc>
- **OpenAPI schema:** <http://127.0.0.1:8000/openapi.json>

### `POST /summarize`

Summarize a block of text.

#### Request body

| Field    | Type   | Required | Default      | Allowed values                                  |
| -------- | ------ | :------: | ------------ | ----------------------------------------------- |
| `text`   | string |    ✅    | —            | 1 to `MAX_INPUT_CHARS` characters; must not be blank |
| `length` | string |    ❌    | `medium`     | `short`, `medium`, `detailed`                   |
| `format` | string |    ❌    | `paragraph`  | `paragraph`, `bullets`                          |

Notes:

- Unknown fields are rejected (`extra="forbid"`), so passing `{"text": "...", "unexpected": true}` returns `422`.
- `format` also accepts the alias `output_format`, plus convenience aliases such as `prose`/`text` (treated as `paragraph`) and `list`/`bullet_points` (treated as `bullets`).
- Leading and trailing whitespace is stripped from `text` before processing.

#### Example request

```bash
curl -X POST http://127.0.0.1:8000/summarize \
  -H "Content-Type: application/json" \
  -d '{
    "text": "Paste the article or document text here.",
    "length": "short",
    "format": "bullets"
  }'
```

#### Success response — `200 OK`

```json
{
  "summary": "- Key point one.\n- Key point two.",
  "length": "short",
  "format": "bullets",
  "model": "gemini-3.5-flash-lite",
  "input_characters": 40,
  "summary_characters": 33,
  "summary_words": 8,
  "usage": {
    "prompt_tokens": 412,
    "completion_tokens": 96,
    "total_tokens": 508
  }
}
```

| Field                | Type           | Description                                                       |
| -------------------- | -------------- | ----------------------------------------------------------------- |
| `summary`            | string         | The generated summary, cleaned of code fences and leading labels. |
| `length`             | string         | Echoes the resolved length (`short`/`medium`/`detailed`).         |
| `format`             | string         | Echoes the resolved format (`paragraph`/`bullets`).               |
| `model`              | string         | Model version reported by the provider, or the configured model.  |
| `input_characters`   | integer        | Length of the trimmed input text.                                 |
| `summary_characters` | integer        | Length of the summary.                                            |
| `summary_words`      | integer        | Whitespace-separated token count of the summary (list markers included). |
| `usage`              | object \| null | Token usage when the provider reports it, otherwise `null`.       |

`usage` contains `prompt_tokens`, `completion_tokens`, and `total_tokens`, each nullable.

#### Error response

Every failure uses the same envelope:

```json
{
  "error": {
    "code": "missing_api_key",
    "message": "The summarization service is not configured. Set GEMINI_API_KEY in the environment and restart the server."
  }
}
```

| Status | `code`                       | When it happens                                                        |
| :----: | ---------------------------- | ---------------------------------------------------------------------- |
| `422`  | `invalid_request`            | Body fails validation: blank or oversized `text`, unknown field, invalid enum value. |
| `429`  | `provider_rate_limited`      | The AI provider is rate limiting or over quota.                        |
| `502`  | `provider_auth_failed`       | The provider rejected the configured credentials.                      |
| `502`  | `provider_model_unavailable` | `GEMINI_MODEL` is not available to this key.                           |
| `502`  | `provider_rejected_request`  | The provider rejected the request (for example, too long for the model). |
| `502`  | `provider_unreachable`       | The provider could not be reached (network failure).                   |
| `502`  | `provider_error`             | Any other provider-side failure.                                       |
| `502`  | `empty_response`             | The model returned an empty summary.                                   |
| `503`  | `missing_api_key`            | `GEMINI_API_KEY` is not set.                                           |
| `504`  | `provider_timeout`           | The provider did not respond within `LLM_TIMEOUT_SECONDS`.             |
| `500`  | `internal_error`             | An unexpected server error occurred.                                   |

Other request details:

- `GET /summarize` returns `405 Method Not Allowed` — the route only accepts `POST`.
- CORS allows the `POST` and `OPTIONS` methods with any headers; origins are controlled by `ALLOWED_ORIGINS`.

---

## Screenshots

Real captures of the running application, stored in [`docs/screenshots/`](docs/screenshots).
The home view is a full page captured at a 1440 px desktop viewport; the workspace
shots are cropped to the summarizer card.

### Home page

The hero, the empty summarizer workspace, and the feature cards.

![Summari home page with hero section and empty summarizer workspace](docs/screenshots/01-home.png)

### Summarizer workspace

An article pasted into the input, with **Short** length and **Bullets** format selected.
The character counter reflects the pasted text.

![Summarizer workspace filled with an article, Short length and Bullets format selected](docs/screenshots/02-workspace.png)

### Generated summary

The same request after a real `POST /summarize` call. The bullets and the
`Short bullet summary · 41 words` caption come straight from the API response.

![Generated bullet-point summary shown in the output panel](docs/screenshots/03-summary.png)

### Document upload

A `.txt` file (`remote-work-productivity.txt`, 1.0 KB) uploaded through the picker.
Text extraction happens in the browser, and the uploaded file card shows the name,
size, and character count.

![Uploaded text document with extracted text previewed in the input area](docs/screenshots/04-upload.png)

### Mobile layout

A 390 × 844 CSS-pixel phone viewport (captured at 2× pixel density) — the two-column
workspace collapses into a single column.

<img src="docs/screenshots/05-mobile.png" alt="Mobile layout with a single-column summarizer workspace" width="320">

---

## Deployment

The backend deploys to **Railway** (free plan, no credit card) and the frontend to **Vercel** (free Hobby plan). Both read their configuration from committed files: [`railway.json`](railway.json) and [`frontend/vercel.json`](frontend/vercel.json).

**Live backend:** <https://backend-production-ddce872f.up.railway.app>
**Live frontend:** <https://ai-text-summarizer-zeta-rust.vercel.app>

### 1. Backend — Railway

1. In the Railway dashboard, create a project, then **New → GitHub Repo** and connect this repository on the `main` branch. Railway reads `railway.json` for the build command, start command, and health check.
2. Set these service variables:
   - `GEMINI_API_KEY` — your Google Gemini key (secret, never commit it).
   - `GEMINI_MODEL` — optional, defaults to `gemini-3.5-flash-lite`.
   - `ALLOWED_ORIGINS` — the frontend origin, for example `https://your-app.vercel.app`. Multiple origins are comma-separated. When unset it defaults to `*`.
3. Generate a domain under **Settings → Networking → Generate Domain**, then confirm the service is live:
   ```bash
   curl https://<service>.up.railway.app/health
   # {"status":"ok"}
   ```

The start command binds Uvicorn to `0.0.0.0` on Railway's `$PORT`. Free services sleep after a few minutes without traffic, so the first request after idle can be slow.

### 2. Frontend — Vercel

1. Import the repository in Vercel and set **Root Directory** to `frontend`. The framework preset is Vite; `npm ci` and `npm run build` come from `frontend/vercel.json`.
2. Add the production environment variable:
   ```dotenv
   VITE_API_BASE_URL=https://backend-production-ddce872f.up.railway.app
   ```
   Vite inlines `VITE_*` values at build time, so redeploy after changing it. Never put the Gemini key in a `VITE_*` variable. This variable is optional: when it is unset, production builds fall back to `https://backend-production-ddce872f.up.railway.app`, while `npm run dev` keeps using `http://127.0.0.1:8000`.
3. Deploy and note the production URL. This deployment is live at `https://ai-text-summarizer-zeta-rust.vercel.app`.

### 3. Close the CORS loop

Set the backend's `ALLOWED_ORIGINS` to the exact Vercel production origin (scheme included, no trailing slash) and redeploy the backend. The API rejects browser requests from origins that are not on the list. In this deployment `ALLOWED_ORIGINS` is set to `https://ai-text-summarizer-zeta-rust.vercel.app`, and any other origin fails the preflight with `400`.

### Deployment checklist

- [x] `GET /health` returns `200 {"status":"ok"}` on the Railway URL.
- [ ] A `POST /summarize` from the Vercel site returns a summary (not a CORS or network error).
- [ ] PDF/TXT upload extracts text in the browser and summarizes.
- [ ] TXT and PDF downloads work from the generated summary panel.
- [ ] `GEMINI_API_KEY` exists only in Railway's environment, and `.env` files stay untracked.

---

## Future Improvements

- **Streaming responses** — stream tokens to the UI so long summaries appear progressively.
- **Server-side rate limiting** — protect the endpoint per IP so one client cannot exhaust the provider quota.
- **Authentication** — add user accounts or API keys if the service is exposed beyond localhost.
- **Summary history** — persist recent summaries so users can revisit or compare them.
- **More document formats** — support `.docx`, `.md`, and URL ingestion.
- **Server-side document parsing** — move PDF extraction to the backend to handle very large or scanned files.
- **Scanned-PDF support** — add OCR for image-only documents, which currently return no readable text.
- **Multi-provider support** — abstract the LLM client behind an interface to allow alternative models.
- **Response caching** — hash identical requests and reuse results to reduce cost and latency.
- **Production deployment** — containerize both tiers, add a reverse proxy, and pin `ALLOWED_ORIGINS`.
- **Observability** — structured request logging, metrics, and error tracking.
- **Internationalization** — localize the UI; summaries already follow the source language.
