"""Lightweight language detection (master plan Phase 8).

Stopword-profile detection for the languages the evaluation set
actually covers (en/es/fr/de). The original text is always kept;
detection only labels it. Anything ambiguous is 'unknown' — a wrong
confident label is worse than none.
"""

from __future__ import annotations

import re

_PROFILES: dict[str, set[str]] = {
    "en": {"the", "and", "said", "with", "after", "were", "was", "for", "that", "from"},
    "es": {"el", "la", "de", "que", "los", "las", "una", "con", "por", "para", "según", "fueron", "del", "un", "en", "dijo"},
    "fr": {"le", "la", "de", "des", "les", "une", "avec", "pour", "dans", "sur", "ont", "aux", "du", "au", "est", "contre"},
    "de": {"der", "die", "das", "und", "von", "mit", "nach", "für", "wurden", "bei", "ein", "eine"},
}

_TOKEN = re.compile(r"[a-záéíóúñüàèêçäöüß]+")

# Words unique to one profile carry the decision: 'la'/'de' are
# shared by es/fr and must not tie the vote on their own.
_DISTINCTIVE: dict[str, set[str]] = {}
for _lang, _words in _PROFILES.items():
    _others = set().union(*(w for lang, w in _PROFILES.items() if lang != _lang))
    _DISTINCTIVE[_lang] = _words - _others


def detect_language(text: str) -> str:
    """'en' | 'es' | 'fr' | 'de' | 'unknown' from stopword evidence."""
    tokens = _TOKEN.findall((text or "").lower())
    if len(tokens) < 4:
        return "unknown"
    counts = {
        lang: sum(1 for token in tokens if token in words)
        + 2 * sum(1 for token in tokens if token in _DISTINCTIVE[lang])
        for lang, words in _PROFILES.items()
    }
    best, best_count = max(counts.items(), key=lambda item: item[1])
    if best_count < 2:
        return "unknown"
    # Require a clear winner; ties mean mixed/ambiguous text.
    runner_up = max(count for lang, count in counts.items() if lang != best)
    if runner_up >= best_count:
        return "unknown"
    return best
