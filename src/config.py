"""Application settings loaded from environment variables.

All credentials and provider details come from the environment (or a local
``.env`` file). Nothing is hardcoded.
"""

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, TypeVar

from dotenv import load_dotenv

# Anchor the .env lookup to the project root so the settings load the same way
# regardless of the working directory the server is started from.
ENV_FILE = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(ENV_FILE)

DEFAULT_MODEL = "gemini-3.5-flash-lite"
DEFAULT_TIMEOUT_SECONDS = 60.0
DEFAULT_MAX_INPUT_CHARS = 20_000

_T = TypeVar("_T")


def _env_number(name: str, default: _T, cast: Callable[[str], _T]) -> _T:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        return cast(raw.strip())
    except ValueError as exc:
        raise RuntimeError(
            f"Environment variable {name} must be a number, got {raw!r}."
        ) from exc


def _env_list(name: str, default: tuple[str, ...]) -> tuple[str, ...]:
    raw = os.getenv(name, "")
    values = tuple(item.strip() for item in raw.split(",") if item.strip())
    return values or default


# Read at import time so request models can validate against the same limit
# the rest of the application uses.
MAX_INPUT_CHARS = _env_number("MAX_INPUT_CHARS", DEFAULT_MAX_INPUT_CHARS, int)


@dataclass(frozen=True)
class Settings:
    """Runtime configuration for the summarization backend."""

    api_key: str
    model: str
    max_input_chars: int
    request_timeout: float
    allowed_origins: tuple[str, ...]

    @property
    def is_configured(self) -> bool:
        return bool(self.api_key)


def get_settings() -> Settings:
    """Read settings from the environment on every call."""
    return Settings(
        api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        model=(os.getenv("GEMINI_MODEL") or DEFAULT_MODEL).strip(),
        max_input_chars=MAX_INPUT_CHARS,
        request_timeout=_env_number(
            "LLM_TIMEOUT_SECONDS", DEFAULT_TIMEOUT_SECONDS, float
        ),
        allowed_origins=_env_list("ALLOWED_ORIGINS", ("*",)),
    )
