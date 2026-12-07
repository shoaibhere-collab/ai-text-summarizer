"""Unit tests for mapping Gemini API errors onto the API error envelope."""

import pytest
from google.genai import errors

from src.summarizer import _provider_error


def _api_error(code: int, status: str, message: str) -> errors.APIError:
    return errors.APIError(
        code,
        {"error": {"code": code, "status": status, "message": message}},
    )


@pytest.mark.parametrize(
    ("api_error", "expected_code", "expected_status"),
    [
        (
            _api_error(401, "UNAUTHENTICATED", "Request had invalid authentication"),
            "provider_auth_failed",
            502,
        ),
        (
            _api_error(403, "PERMISSION_DENIED", "Permission denied"),
            "provider_auth_failed",
            502,
        ),
        (
            _api_error(
                400,
                "INVALID_ARGUMENT",
                "API key not valid. Please pass a valid API key.",
            ),
            "provider_auth_failed",
            502,
        ),
        (
            _api_error(429, "RESOURCE_EXHAUSTED", "Quota exceeded"),
            "provider_rate_limited",
            429,
        ),
        (
            _api_error(504, "DEADLINE_EXCEEDED", "Deadline exceeded"),
            "provider_timeout",
            504,
        ),
        (
            _api_error(404, "NOT_FOUND", "Model is no longer available"),
            "provider_model_unavailable",
            502,
        ),
        (
            _api_error(400, "INVALID_ARGUMENT", "Request contains an invalid argument"),
            "provider_rejected_request",
            502,
        ),
        (
            _api_error(500, "INTERNAL", "Internal error"),
            "provider_error",
            502,
        ),
    ],
)
def test_provider_error_mapping(
    api_error: errors.APIError,
    expected_code: str,
    expected_status: int,
) -> None:
    mapped = _provider_error(api_error)

    assert mapped.code == expected_code
    assert mapped.status_code == expected_status
    assert str(mapped)
