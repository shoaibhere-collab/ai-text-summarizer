"""FastAPI application for the AI Text Summarizer backend."""

import logging
import os

import uvicorn
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from src.config import get_settings
from src.models import (
    ErrorDetail,
    ErrorResponse,
    SummarizeRequest,
    SummarizeResponse,
)
from src.summarizer import SummarizationError, summarize

logger = logging.getLogger(__name__)


def _error(status_code: int, code: str, message: str) -> JSONResponse:
    payload = ErrorResponse(error=ErrorDetail(code=code, message=message))
    return JSONResponse(status_code=status_code, content=payload.model_dump(mode="json"))


def _validation_message(errors: list[dict]) -> str:
    parts: list[str] = []
    for error in errors:
        location = ".".join(
            str(item) for item in error.get("loc", ()) if item not in ("body", "query")
        )
        message = str(error.get("msg", "Invalid value")).rstrip(".")
        parts.append(f"{location}: {message}" if location else message)
    return "; ".join(parts) or "The request body is invalid."


def create_app() -> FastAPI:
    """Build and configure the FastAPI application."""
    settings = get_settings()

    app = FastAPI(
        title="AI Text Summarizer API",
        version="1.0.0",
        description="Summarize text into short, medium, or detailed output as "
        "paragraphs or bullet points.",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.allowed_origins),
        allow_methods=["POST", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.exception_handler(SummarizationError)
    async def _handle_summarization_error(
        _request: Request, exc: SummarizationError
    ) -> JSONResponse:
        return _error(exc.status_code, exc.code, str(exc))

    @app.exception_handler(RequestValidationError)
    async def _handle_validation_error(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        return _error(422, "invalid_request", _validation_message(exc.errors()))

    @app.exception_handler(Exception)
    async def _handle_unexpected_error(
        _request: Request, exc: Exception
    ) -> JSONResponse:
        logger.exception("Unhandled error while summarizing", exc_info=exc)
        return _error(
            500,
            "internal_error",
            "An unexpected error occurred while processing the request.",
        )

    @app.get("/health", summary="Health check")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.post(
        "/summarize",
        response_model=SummarizeResponse,
        summary="Summarize a block of text",
        responses={
            422: {"model": ErrorResponse, "description": "Invalid request body"},
            429: {"model": ErrorResponse, "description": "Provider rate limit"},
            502: {"model": ErrorResponse, "description": "Provider failure"},
            503: {"model": ErrorResponse, "description": "Service not configured"},
            504: {"model": ErrorResponse, "description": "Provider timeout"},
        },
    )
    async def summarize_text(payload: SummarizeRequest) -> SummarizeResponse:
        result = await summarize(payload.text, payload.length, payload.format)
        return SummarizeResponse(
            summary=result.summary,
            length=payload.length,
            format=payload.format,
            model=result.model,
            input_characters=len(payload.text),
            summary_characters=len(result.summary),
            summary_words=len(result.summary.split()),
            usage=result.usage,
        )

    return app


app = create_app()


if __name__ == "__main__":
    uvicorn.run(
        "app:app",
        host=os.getenv("HOST", "127.0.0.1"),
        port=int(os.getenv("PORT", "8000")),
    )
