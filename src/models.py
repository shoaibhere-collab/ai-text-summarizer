"""Pydantic models for the summarization API contract."""

from enum import Enum
from typing import Any, Mapping

from pydantic import (
    AliasChoices,
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from src.config import MAX_INPUT_CHARS


class SummaryLength(str, Enum):
    """Requested level of detail for a summary."""

    SHORT = "short"
    MEDIUM = "medium"
    DETAILED = "detailed"


class OutputFormat(str, Enum):
    """How the summary should be formatted."""

    PARAGRAPH = "paragraph"
    BULLETS = "bullets"


_FORMAT_ALIASES = {
    "paragraph": OutputFormat.PARAGRAPH,
    "prose": OutputFormat.PARAGRAPH,
    "text": OutputFormat.PARAGRAPH,
    "bullets": OutputFormat.BULLETS,
    "bullet": OutputFormat.BULLETS,
    "bullet_point": OutputFormat.BULLETS,
    "bullet_points": OutputFormat.BULLETS,
    "bullet_list": OutputFormat.BULLETS,
    "list": OutputFormat.BULLETS,
}


def _normalise_format(value: Any) -> Any:
    if not isinstance(value, str):
        return value
    key = value.strip().lower().replace("-", "_").replace(" ", "_")
    return _FORMAT_ALIASES.get(key, key)


class SummarizeRequest(BaseModel):
    """Payload accepted by ``POST /summarize``."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    text: str = Field(
        ...,
        min_length=1,
        max_length=MAX_INPUT_CHARS,
        description="The text to summarize.",
        examples=["The quick brown fox jumps over the lazy dog."],
    )
    length: SummaryLength = Field(
        default=SummaryLength.MEDIUM,
        description="Short, medium, or detailed.",
        examples=["medium"],
    )
    format: OutputFormat = Field(
        default=OutputFormat.PARAGRAPH,
        validation_alias=AliasChoices("format", "output_format"),
        description="Paragraph prose or bullet points.",
        examples=["paragraph"],
    )

    @model_validator(mode="before")
    @classmethod
    def _normalise_input(cls, data: Any) -> Any:
        if not isinstance(data, Mapping):
            return data

        normalised = dict(data)

        for key in ("format", "output_format"):
            if key in normalised:
                normalised[key] = _normalise_format(normalised[key])

        length = normalised.get("length")
        if isinstance(length, str):
            normalised["length"] = length.strip().lower()

        return normalised

    @field_validator("text")
    @classmethod
    def _require_content(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("text must not be blank.")
        return value


class SummaryUsage(BaseModel):
    """Token usage reported by the model provider, when available."""

    prompt_tokens: int | None = None
    completion_tokens: int | None = None
    total_tokens: int | None = None


class SummarizeResponse(BaseModel):
    """Successful summarization result."""

    summary: str
    length: SummaryLength
    format: OutputFormat
    model: str
    input_characters: int
    summary_characters: int
    summary_words: int
    usage: SummaryUsage | None = None


class ErrorDetail(BaseModel):
    """Machine-readable error code plus a human-readable message."""

    code: str
    message: str


class ErrorResponse(BaseModel):
    """Consistent error envelope for every failure response."""

    error: ErrorDetail
