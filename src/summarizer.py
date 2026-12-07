"""Summarization service backed by the Google Gemini API."""

import logging
import re
from dataclasses import dataclass

from google import genai
from google.genai import errors, types

from src.config import get_settings
from src.models import OutputFormat, SummaryLength, SummaryUsage
from src.prompts import build_prompt

try:  # google-genai uses httpx2, older releases use httpx.
    import httpx2 as _httpx
except ImportError:  # pragma: no cover - depends on the SDK's HTTP backend
    try:
        import httpx as _httpx
    except ImportError:  # pragma: no cover
        _httpx = None

logger = logging.getLogger(__name__)

_LABEL_PREFIX = re.compile(
    r"^(?:\*\*)?(?:summary|key points|bullet[- ]point summary)(?:\*\*)?\s*[:\-]\s*",
    flags=re.IGNORECASE,
)

_TIMEOUT_EXCEPTIONS: tuple[type[BaseException], ...] = (TimeoutError,) + (
    (_httpx.TimeoutException,) if _httpx is not None else ()
)
_CONNECTION_EXCEPTIONS: tuple[type[BaseException], ...] = (
    ((_httpx.ConnectError,) if _httpx is not None else ()) + (ConnectionError,)
)


class SummarizationError(Exception):
    """A summarization failure that maps cleanly onto an HTTP response."""

    def __init__(self, message: str, *, code: str, status_code: int) -> None:
        super().__init__(message)
        self.code = code
        self.status_code = status_code


@dataclass(frozen=True)
class SummaryResult:
    """Provider-independent outcome of a summarization request."""

    summary: str
    model: str
    usage: SummaryUsage | None


def _clean_summary(raw: str) -> str:
    """Remove code fences and leading labels the model may add."""
    text = raw.strip()

    if text.startswith("```") and text.endswith("```"):
        text = text[3:-3].strip()
        first_line, separator, remainder = text.partition("\n")
        if separator and first_line.strip().lower() in {"", "markdown", "md", "text"}:
            text = remainder.strip()

    text = _LABEL_PREFIX.sub("", text, count=1).strip()
    return text


def _extract_usage(response: types.GenerateContentResponse) -> SummaryUsage | None:
    usage = response.usage_metadata
    if usage is None:
        return None
    return SummaryUsage(
        prompt_tokens=usage.prompt_token_count,
        completion_tokens=usage.candidates_token_count,
        total_tokens=usage.total_token_count,
    )


def _provider_error(exc: errors.APIError) -> SummarizationError:
    """Map a Gemini API error onto the API's error envelope."""
    status = (exc.status or "").upper()
    message = exc.message or ""

    if (
        exc.code in (401, 403)
        or status in {"UNAUTHENTICATED", "PERMISSION_DENIED"}
        or "API_KEY_INVALID" in message
        or "api key not valid" in message.lower()
    ):
        logger.warning("Provider rejected the configured credentials: %s", exc)
        return SummarizationError(
            "The AI provider rejected the configured API credentials. Check "
            "GEMINI_API_KEY and try again.",
            code="provider_auth_failed",
            status_code=502,
        )

    if exc.code == 429 or status == "RESOURCE_EXHAUSTED":
        logger.warning("Provider rate limit hit: %s", exc)
        return SummarizationError(
            "The AI provider is rate limiting requests. Wait a moment and try again.",
            code="provider_rate_limited",
            status_code=429,
        )

    if exc.code == 504 or status == "DEADLINE_EXCEEDED":
        logger.warning("Provider request timed out: %s", exc)
        return SummarizationError(
            "The AI provider took too long to respond. Try a shorter text.",
            code="provider_timeout",
            status_code=504,
        )

    if exc.code == 404 or status == "NOT_FOUND":
        logger.warning("Provider model is unavailable: %s", exc)
        return SummarizationError(
            "The configured AI model is unavailable. Set GEMINI_MODEL to a "
            "supported model and restart the server.",
            code="provider_model_unavailable",
            status_code=502,
        )

    if exc.code == 400 or status == "INVALID_ARGUMENT":
        logger.warning("Provider rejected the request: %s", exc)
        return SummarizationError(
            "The AI provider rejected the request. The text may be too long for "
            "the configured model.",
            code="provider_rejected_request",
            status_code=502,
        )

    logger.warning("Provider returned status %s: %s", exc.code, exc)
    return SummarizationError(
        "The AI provider returned an unexpected error. Please try again.",
        code="provider_error",
        status_code=502,
    )


async def summarize(
    text: str,
    length: SummaryLength,
    output_format: OutputFormat,
) -> SummaryResult:
    """Summarize ``text`` with the configured model.

    Raises:
        SummarizationError: when the provider is unconfigured, unreachable, or
            returns an unusable response.
    """
    settings = get_settings()

    if not settings.is_configured:
        raise SummarizationError(
            "The summarization service is not configured. Set GEMINI_API_KEY "
            "in the environment and restart the server.",
            code="missing_api_key",
            status_code=503,
        )

    system_instruction, user_prompt = build_prompt(text, length, output_format)

    client = genai.Client(
        api_key=settings.api_key,
        http_options=types.HttpOptions(
            timeout=int(settings.request_timeout * 1000),
            retry_options=types.HttpRetryOptions(attempts=2),
        ),
    )

    try:
        async with client.aio as async_client:
            response = await async_client.models.generate_content(
                model=settings.model,
                contents=user_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    temperature=0.2,
                ),
            )
    except errors.APIError as exc:
        raise _provider_error(exc) from exc
    except _TIMEOUT_EXCEPTIONS as exc:
        logger.warning("Provider request timed out: %s", exc)
        raise SummarizationError(
            "The AI provider took too long to respond. Try a shorter text.",
            code="provider_timeout",
            status_code=504,
        ) from exc
    except _CONNECTION_EXCEPTIONS as exc:
        logger.warning("Could not reach the provider: %s", exc)
        raise SummarizationError(
            "Could not reach the AI provider. Check your network connection "
            "and try again.",
            code="provider_unreachable",
            status_code=502,
        ) from exc
    except Exception as exc:
        logger.warning("AI provider call failed: %s", exc)
        raise SummarizationError(
            "The AI provider call failed. Please try again.",
            code="provider_error",
            status_code=502,
        ) from exc
    finally:
        client.close()

    summary = _clean_summary(response.text or "")

    if not summary:
        raise SummarizationError(
            "The AI provider returned an empty summary. Please try again.",
            code="empty_response",
            status_code=502,
        )

    return SummaryResult(
        summary=summary,
        model=response.model_version or settings.model,
        usage=_extract_usage(response),
    )
