# Summari — AI Text Summarizer

> Turn long articles, reports, and documents into clear, faithful summaries — at the length and format you choose.

<p align="center">
  <a href="https://ai-text-summarizer-zeta-rust.vercel.app/">
    <img src="https://img.shields.io/badge/▶_Live_Demo-Visit_App-000000?style=for-the-badge" alt="Live Demo" />
  </a>
  <a href="https://github.com/shoaibhere-collab/ai-text-summarizer">
    <img src="https://img.shields.io/badge/GitHub-Source_Code-181717?style=for-the-badge&logo=github" alt="GitHub Repository" />
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white" alt="Python" />
  <img src="https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/React_19-61DAFB?logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/Vite_8-646CFF?logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Tailwind_CSS_3-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Gemini_API-4285F4?logo=google&logoColor=white" alt="Gemini API" />
  <img src="https://img.shields.io/badge/License-MIT-green" alt="MIT License" />
</p>

**Live app:** <https://ai-text-summarizer-zeta-rust.vercel.app/>

![Summari home page with hero section and the empty summarizer workspace](docs/screenshots/01-home.png)

---

## Project Overview

Summari is a full-stack AI summarization tool. Paste text or drop in a PDF/TXT file, choose **Short**, **Medium**, or **Detailed**, pick **Paragraph** or **Bullets**, and get a summary you can copy or download in one click.

The project is split into two independently deployable tiers:

| Layer        | Responsibility                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| **Frontend** | React + TypeScript workspace: collects or extracts text, calls the API, renders, copies, and downloads. |
| **Backend**  | FastAPI service: validates requests, builds a constrained prompt, calls Google Gemini, normalizes results and errors. |

All provider calls happen server-side, so the **API key never reaches the browser**.

---

## Key Features

- **Three summary lengths** — short, medium, and detailed, each with word-count guidance in the prompt.
- **Two output formats** — flowing paragraphs or self-contained bullet points.
- **Paste, upload, or drag & drop** — reads `.pdf` and `.txt` files up to 10 MB.
- **Client-side extraction** — PDF parsing runs in the browser, so only extracted text is sent to the API.
- **Copy to clipboard** — includes a fallback when clipboard permissions are denied.
- **Download as TXT or PDF** — generated in the browser with preserved paragraphs and hanging-indent bullets.
- **Live character counter** — warns as you approach the 20,000-character limit.
- **Consistent error handling** — every failure returns `{ "error": { "code", "message" } }`.
- **Provider failure mapping** — auth, rate-limit, timeout, and unavailable-model errors map to distinct statuses.
- **Grounded prompting** — the system prompt forbids invented facts and ignores instructions embedded in the source text.
- **Environment-driven configuration** — model, timeout, input limit, and CORS origins are all configurable.
- **Accessible UI** — labelled controls, `aria-live` status regions, keyboard-dismissable menus, and clear disabled states.
- **Tested on both tiers** — 20 backend tests and 43 frontend tests.

---

## Screenshots

| Workspace                                   | Generated Summary                                |
| ------------------------------------------- | ------------------------------------------------ |
| ![Filled workspace](docs/screenshots/02-workspace.png) | ![Generated summary](docs/screenshots/03-summary.png) |

| Document Upload                             | Mobile Layout                                    |
| ------------------------------------------- | ------------------------------------------------ |
| ![Document upload](docs/screenshots/04-upload.png) | ![Mobile layout](docs/screenshots/05-mobile.png) |

---

## Tech Stack

**Frontend**

| Technology | Purpose |
| --- | --- |
| React 19 + TypeScript | UI components and type safety |
| Vite 8 | Dev server and production build |
| Tailwind CSS 3 | Styling and design tokens |
| Radix UI + Lucide | Accessible primitives and icons |
| `pdfjs-dist` | PDF text extraction in the browser |
| `jsPDF` | TXT/PDF export |
| Vitest + Testing Library, Oxlint | Tests and linting |

**Backend**

| Technology | Purpose |
| --- | --- |
| FastAPI + Uvicorn | HTTP API, routing, CORS, ASGI server |
| Pydantic | Request validation and response models |
| `google-genai` | Google Gemini API SDK |
| `python-dotenv` | Loads `.env` at startup |
| pytest + httpx | Test suite and `TestClient` transport |

---

## How It Works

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
JSON { summary, length, format, model, counts, usage }
   │
   ▼
Browser: render, copy, or download as TXT/PDF
```

---

## Project Structure

```
ai-text-summarizer/
├── app.py                      # FastAPI app, routes, CORS, error handlers
├── requirements.txt            # Runtime dependencies
├── requirements-dev.txt        # Runtime + test dependencies
├── railway.json                # Backend deployment config
├── .env.example                # Backend environment template
├── src/
│   ├── config.py               # Environment-driven settings and limits
│   ├── models.py               # Pydantic request/response/error models
│   ├── prompts.py              # System prompt and length/format guidance
│   └── summarizer.py           # Gemini client, cleanup, error mapping
├── tests/                      # Backend API and error-mapping tests
├── docs/screenshots/           # README screenshots
└── frontend/
    ├── vite.config.ts          # Dev server and "@" alias
    ├── vercel.json             # Frontend deployment config
    ├── .env.example            # Frontend environment template
    ├── src/
    │   ├── App.tsx             # Page composition
    │   ├── components/         # Hero, header, summarizer workspace, UI primitives
    │   └── lib/                # Text extraction, downloads, formatting
    └── tests/                  # Vitest unit and component tests
```

---

## Getting Started

### Prerequisites

- **Python 3.10+**
- **Node.js 20.19+ or 22.12+** (required by Vite 8) and **npm**
- A **Google Gemini API key** — create one at <https://aistudio.google.com/apikey>

Both servers must run at the same time.

### 1. Clone the repository

```bash
git clone https://github.com/shoaibhere-collab/ai-text-summarizer.git
cd ai-text-summarizer
```

### 2. Backend setup

From the **project root**, create and activate a virtual environment:

```bash
python -m venv .venv

# Windows — PowerShell
.venv\Scripts\Activate.ps1

# Windows — Git Bash
source .venv/Scripts/activate

# macOS / Linux
source .venv/bin/activate
```

Install dependencies and create your environment file:

```bash
pip install -r requirements.txt      # add -r requirements-dev.txt to run tests
cp .env.example .env                 # then set GEMINI_API_KEY in .env
```

Start the API:

```bash
python app.py
# or: uvicorn app:app --reload --port 8000
```

The backend listens on **http://127.0.0.1:8000**. Interactive docs: `/docs`.

### 3. Frontend setup

In a **second terminal**:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

The app runs on **http://localhost:5173**. The included `frontend/.env.example` already points at `http://127.0.0.1:8000`, so local development needs no edits unless you change the backend port.

### 4. Verify

1. Open <http://localhost:5173>.
2. Paste a few paragraphs and click **Generate summary**.
3. **“Could not reach the summarizer API”** → the backend is not running or `VITE_API_BASE_URL` is wrong.
4. **API-key error** → `GEMINI_API_KEY` is missing or invalid; fix `.env` and restart the backend.

### Useful commands

| Location    | Command                      | Purpose                       |
| ----------- | ---------------------------- | ----------------------------- |
| Project root | `uvicorn app:app --reload --port 8000` | Dev server with hot reload    |
| Project root | `pytest`                     | Run the backend tests         |
| `frontend/` | `npm run dev`                | Start the Vite dev server     |
| `frontend/` | `npm run build`              | Type-check and build to `dist` |
| `frontend/` | `npm test`                   | Run the Vitest suite          |
| `frontend/` | `npm run lint`               | Lint with Oxlint              |

---

## Environment Variables

Environment files are **never committed** — only the `.example` templates are tracked. Replace every placeholder with your own values and keep secrets out of version control.

### Backend — `.env` (project root)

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

| Variable | Required | Default | Description |
| --- | :---: | --- | --- |
| `GEMINI_API_KEY` | ✅ | — | Google Gemini key. Without it, `/summarize` returns `503 missing_api_key`. |
| `GEMINI_MODEL` | ❌ | `gemini-3.5-flash-lite` | Model used for generation. |
| `LLM_TIMEOUT_SECONDS` | ❌ | `60` | Provider request timeout. |
| `MAX_INPUT_CHARS` | ❌ | `20000` | Maximum accepted input length (restart after changing). |
| `ALLOWED_ORIGINS` | ❌ | `*` | Comma-separated CORS origins allowed to call the API. |
| `HOST` / `PORT` | ❌ | `127.0.0.1` / `8000` | Bind address used by `python app.py`. |

### Frontend — `frontend/.env`

```dotenv
VITE_API_BASE_URL=http://127.0.0.1:8000
```

| Variable | Required | Description |
| --- | :---: | --- |
| `VITE_API_BASE_URL` | ❌ | Base URL of the FastAPI backend (no trailing `/`). Defaults to the local API in dev and the deployed backend in production. |

> Vite exposes only `VITE_*` variables to the browser, so **never** put the Gemini key there. Provider calls are made exclusively by the backend.

---

## API Reference

**`POST /summarize`**

```bash
curl -X POST http://127.0.0.1:8000/summarize \
  -H "Content-Type: application/json" \
  -d '{"text": "Paste the article text here.", "length": "short", "format": "bullets"}'
```

| Field | Type | Required | Default | Allowed values |
| --- | --- | :---: | --- | --- |
| `text` | string | ✅ | — | 1 to `MAX_INPUT_CHARS` characters, not blank |
| `length` | string | ❌ | `medium` | `short`, `medium`, `detailed` |
| `format` | string | ❌ | `paragraph` | `paragraph`, `bullets` |

Success returns the summary plus metadata:

```json
{
  "summary": "- Key point one.\n- Key point two.",
  "length": "short",
  "format": "bullets",
  "model": "gemini-3.5-flash-lite",
  "input_characters": 40,
  "summary_characters": 33,
  "summary_words": 8,
  "usage": { "prompt_tokens": 412, "completion_tokens": 96, "total_tokens": 508 }
}
```

Failures use one envelope:

```json
{
  "error": {
    "code": "missing_api_key",
    "message": "The summarization service is not configured. Set GEMINI_API_KEY in the environment and restart the server."
  }
}
```

| Status | Codes |
| :---: | --- |
| `422` | `invalid_request` |
| `429` | `provider_rate_limited` |
| `502` | `provider_auth_failed`, `provider_model_unavailable`, `provider_rejected_request`, `provider_unreachable`, `provider_error`, `empty_response` |
| `503` | `missing_api_key` |
| `504` | `provider_timeout` |
| `500` | `internal_error` |

`GET /health` returns `{ "status": "ok" }` for uptime checks.

---

## Live Demo

**Application:** <https://ai-text-summarizer-zeta-rust.vercel.app/>
**Backend API:** <https://backend-production-ddce872f.up.railway.app>
**API docs:** <https://backend-production-ddce872f.up.railway.app/docs>

The frontend is deployed on **Vercel** (static Vite build) and the backend on **Railway** (Dockerless Railpack runtime). Configuration lives in [`railway.json`](railway.json) and [`frontend/vercel.json`](frontend/vercel.json). The backend sleeps after inactivity on the free plan, so the first request after idle can be slow.

**Repository:** <https://github.com/shoaibhere-collab/ai-text-summarizer>

---

## License

Released under the [MIT License](LICENSE).
