"""API-level tests for ``POST /summarize``."""

import pytest
from fastapi.testclient import TestClient

import app as app_module
from src.config import MAX_INPUT_CHARS
from src.models import OutputFormat, SummaryLength, SummaryUsage
from src.summarizer import SummarizationError, SummaryResult


@pytest.fixture
def client() -> TestClient:
    return TestClient(app_module.app)


def _mock_summary(
    monkeypatch: pytest.MonkeyPatch,
    *,
    summary: str = "A concise summary.",
    model: str = "gemini-test",
) -> None:
    async def fake_summarize(
        text: str,
        length: SummaryLength,
        output_format: OutputFormat,
    ) -> SummaryResult:
        assert text
        return SummaryResult(
            summary=summary,
            model=model,
            usage=SummaryUsage(
                prompt_tokens=10, completion_tokens=4, total_tokens=14
            ),
        )

    monkeypatch.setattr(app_module, "summarize", fake_summarize)


def test_summarize_success_returns_expected_payload(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    _mock_summary(monkeypatch)

    response = client.post(
        "/summarize",
        json={
            "text": "  The original text to summarize.  ",
            "length": "short",
            "format": "bullets",
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["summary"] == "A concise summary."
    assert body["length"] == "short"
    assert body["format"] == "bullets"
    assert body["model"] == "gemini-test"
    assert body["input_characters"] == len("The original text to summarize.")
    assert body["summary_characters"] == len("A concise summary.")
    assert body["summary_words"] == 3
    assert body["usage"] == {
        "prompt_tokens": 10,
        "completion_tokens": 4,
        "total_tokens": 14,
    }


def test_summarize_uses_defaults_and_normalises_aliases(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    seen: dict[str, object] = {}

    async def fake_summarize(
        text: str,
        length: SummaryLength,
        output_format: OutputFormat,
    ) -> SummaryResult:
        seen.update(text=text, length=length, format=output_format)
        return SummaryResult(summary="Summary.", model="gemini-test", usage=None)

    monkeypatch.setattr(app_module, "summarize", fake_summarize)

    response = client.post(
        "/summarize", json={"text": "Some text.", "output_format": "prose"}
    )

    assert response.status_code == 200
    assert seen == {
        "text": "Some text.",
        "length": SummaryLength.MEDIUM,
        "format": OutputFormat.PARAGRAPH,
    }
    assert response.json()["format"] == "paragraph"
    assert response.json()["usage"] is None


@pytest.mark.parametrize(
    ("payload", "message_fragment"),
    [
        ({"text": "   "}, "text: string should have at least 1 character"),
        ({"text": ""}, "text: string should have at least 1 character"),
        ({}, "text"),
        ({"text": "Valid text.", "length": "epic"}, "length"),
        ({"text": "Valid text.", "format": "table"}, "format"),
        (
            {"text": "x" * (MAX_INPUT_CHARS + 1)},
            "text",
        ),
        ({"text": "Valid text.", "unexpected": True}, "unexpected"),
    ],
)
def test_invalid_requests_return_422_envelope(
    client: TestClient,
    payload: dict[str, object],
    message_fragment: str,
) -> None:
    response = client.post("/summarize", json=payload)

    assert response.status_code == 422
    body = response.json()
    assert body["error"]["code"] == "invalid_request"
    assert message_fragment in body["error"]["message"].lower()


def test_missing_api_key_returns_503(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    with TestClient(app_module.app) as client:
        response = client.post("/summarize", json={"text": "Some text."})

    assert response.status_code == 503
    body = response.json()
    assert body["error"]["code"] == "missing_api_key"
    assert "GEMINI_API_KEY" in body["error"]["message"]


def test_provider_error_is_returned_in_error_envelope(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def failing_summarize(
        text: str,
        length: SummaryLength,
        output_format: OutputFormat,
    ) -> SummaryResult:
        raise SummarizationError(
            "The AI provider is rate limiting requests.",
            code="provider_rate_limited",
            status_code=429,
        )

    monkeypatch.setattr(app_module, "summarize", failing_summarize)

    response = client.post("/summarize", json={"text": "Some text."})

    assert response.status_code == 429
    assert response.json() == {
        "error": {
            "code": "provider_rate_limited",
            "message": "The AI provider is rate limiting requests.",
        }
    }


def test_unexpected_error_returns_500_envelope(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def crashing_summarize(
        text: str,
        length: SummaryLength,
        output_format: OutputFormat,
    ) -> SummaryResult:
        raise RuntimeError("boom")

    monkeypatch.setattr(app_module, "summarize", crashing_summarize)

    with TestClient(app_module.app, raise_server_exceptions=False) as client:
        response = client.post("/summarize", json={"text": "Some text."})

    assert response.status_code == 500
    body = response.json()
    assert body["error"]["code"] == "internal_error"
    assert "unexpected" in body["error"]["message"].lower()
