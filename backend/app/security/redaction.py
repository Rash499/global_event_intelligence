"""Credential redaction for error text (QA SEC-02).

Provider failures routinely embed request URLs in exception text, and
some providers place their credential *in* the URL (FIRMS map key).
That text flows into logs, persisted collection-run errors, provider
health state, and the unauthenticated provider API — so secrets must
be stripped at the boundary, before any of those surfaces see it.

Defence in depth:
* exact configured secret values (API keys/tokens/passwords from
  ``Settings``) are replaced wherever they appear;
* common credential URL patterns (``?api_key=…``, ``token=…``,
  ``Authorization: Bearer …``) are redacted generically so an
  unconfigured-but-present credential cannot slip through either.
"""

from __future__ import annotations

import re

_REPLACEMENT = "[redacted]"

_QUERY_SECRET_RE = re.compile(
    r"([?&](?:api[_-]?key|apikey|map[_-]?key|access[_-]?token|auth[_-]?token|token|key|secret)=)[^&\s'\"]+",
    re.IGNORECASE,
)
_BEARER_RE = re.compile(r"(Bearer\s+)[^\s'\"]+", re.IGNORECASE)
_SECRET_FIELD_HINTS = ("key", "token", "secret", "password")


def _configured_secrets() -> list[str]:
    from ..config import settings

    secrets = []
    for name, value in vars(settings).items():
        if not isinstance(value, str) or len(value) < 4:
            continue
        if any(hint in name.lower() for hint in _SECRET_FIELD_HINTS):
            secrets.append(value)
    return secrets


def redact_secrets(text: str | None) -> str | None:
    """Return ``text`` with credentials removed (``None``-safe)."""
    if not text:
        return text
    redacted = str(text)
    for secret in _configured_secrets():
        redacted = redacted.replace(secret, _REPLACEMENT)
    redacted = _QUERY_SECRET_RE.sub(rf"\1{_REPLACEMENT}", redacted)
    redacted = _BEARER_RE.sub(rf"\1{_REPLACEMENT}", redacted)
    return redacted
