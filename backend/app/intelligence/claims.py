"""Claim extraction and agreement analysis (master plan Phase 4).

A news article contains multiple claims with different reliability.
This module extracts *atomic quantified claims* (death tolls, injury
counts, displacement figures, earthquake magnitudes) from article
text linked to an event, keeping the exact supporting passage.
Claim verification state is deliberately separate from source
reliability and from event confidence — a reputable publisher is
not proof that an individual claim is true.

Extraction is deterministic and conservative: a claim is only
recorded when a number is grammatically bound to its measure.
Agreement analysis compares values across independent articles:
one value repeated by several articles suggests (never proves)
corroboration; materially different values suggest a dispute.
Analysts make the final call through the verification workflow.
"""

from __future__ import annotations

import re

VERIFICATION_STATES = (
    "unverified",
    "partially_corroborated",
    "corroborated",
    "disputed",
    "contradicted",
    "withdrawn",
)

_SENTENCE_SPLIT = re.compile(r"(?<=[.!?])\s+")

_PATTERNS: list[tuple[str, re.Pattern, float]] = [
    # claim_type, pattern with the number in group 1, confidence
    ("deaths", re.compile(r"(?:at least\s+)?(\d[\d,]*)\s+(?:people\s+|persons\s+)?(?:were\s+)?(?:killed|dead|died)", re.I), 0.85),
    ("deaths", re.compile(r"(?:death toll|toll)\s+(?:rose\s+)?(?:to|at)\s+(\d[\d,]*)", re.I), 0.8),
    ("injuries", re.compile(r"(\d[\d,]*)\s+(?:people\s+)?(?:were\s+)?(?:injured|wounded|hurt)", re.I), 0.85),
    ("displaced", re.compile(r"(\d[\d,]*)\s+(?:people\s+)?(?:were\s+)?displaced", re.I), 0.8),
    ("magnitude", re.compile(r"magnitude\s+(\d+(?:\.\d+)?)", re.I), 0.9),
]


def _sentences(text: str) -> list[str]:
    return [s.strip() for s in _SENTENCE_SPLIT.split(text or "") if s.strip()]


def extract_claims(text: str) -> list[dict]:
    """Atomic claims in one article's text, each with its passage."""
    claims: list[dict] = []
    seen: set[tuple[str, str]] = set()
    for sentence in _sentences(text):
        for claim_type, pattern, confidence in _PATTERNS:
            for match in pattern.finditer(sentence):
                value = match.group(1).replace(",", "")
                key = (claim_type, value)
                if key in seen:
                    continue
                seen.add(key)
                claims.append({
                    "claim_type": claim_type,
                    "value": value,
                    "passage": sentence[:400],
                    "extraction_confidence": confidence,
                })
    return claims


def extract_event_claims(conn, event_id: int) -> dict:
    """Extract claims from every article linked to the event.

    Idempotent: an (event, article, type, value) claim is stored once."""
    articles = conn.execute(
        """
        SELECT a.id, a.title, a.description FROM articles a
        JOIN event_articles ea ON ea.article_id = a.id
        WHERE ea.event_id = ?
        """,
        (event_id,),
    ).fetchall()
    created = 0
    for article in articles:
        text = f"{article['title'] or ''}. {article['description'] or ''}"
        for claim in extract_claims(text):
            existing = conn.execute(
                "SELECT 1 FROM event_claims WHERE event_id = ? AND article_id = ? "
                "AND claim_type = ? AND value = ?",
                (event_id, article["id"], claim["claim_type"], claim["value"]),
            ).fetchone()
            if existing:
                continue
            conn.execute(
                "INSERT INTO event_claims (event_id, article_id, claim_type, value, passage, extraction_confidence) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (event_id, article["id"], claim["claim_type"], claim["value"],
                 claim["passage"], claim["extraction_confidence"]),
            )
            created += 1
    conn.commit()
    return {"created": created, "articles_scanned": len(articles)}


def _numeric(value) -> float | None:
    try:
        return float(str(value).replace(",", ""))
    except (TypeError, ValueError):
        return None


def agreement_summary(claims: list[dict]) -> dict:
    """Per claim-type agreement across articles.

    Suggestion only: 'corroborated' requires >=2 articles agreeing on
    a value; 'disputed' when distinct values differ materially
    (>25% relative for counts, >0.3 for magnitudes)."""
    by_type: dict[str, list[dict]] = {}
    for claim in claims:
        by_type.setdefault(claim["claim_type"], []).append(claim)
    summary: dict[str, dict] = {}
    for claim_type, items in by_type.items():
        values = [v for v in (_numeric(i["value"]) for i in items) if v is not None]
        articles = {i["article_id"] for i in items}
        distinct = sorted(set(values))
        suggested = "unverified"
        if len(distinct) >= 2:
            spread = (max(distinct) - min(distinct)) / max(max(distinct), 1e-9)
            threshold = 0.3 if claim_type == "magnitude" else 0.25
            # Magnitudes compare absolutely, counts relatively.
            disputed = (
                (max(distinct) - min(distinct)) > threshold
                if claim_type == "magnitude"
                else spread > threshold
            )
            suggested = "disputed" if disputed else "partially_corroborated"
        elif len(articles) >= 2:
            suggested = "corroborated"
        summary[claim_type] = {
            "claims": len(items),
            "articles": len(articles),
            "distinct_values": [str(v) for v in distinct],
            "suggested_status": suggested,
        }
    return summary
