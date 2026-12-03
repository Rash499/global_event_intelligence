"""Ingestion orchestration.

Responsibilities, in order:

1. run the requested providers (each isolated, retried, health-recorded);
2. normalise and validate every record;
3. deduplicate articles against what is already stored;
4. classify, geolocate and assess articles;
5. cluster articles into events, or upsert structured observations;
6. recompute event statistics, assessments, timeline and relationships;
7. evaluate alert rules and schedule RAG indexing.

Provider isolation is enforced by ``asyncio.gather(..., return_exceptions=True)``
per provider *and* by the adapter's own error handling: one failing source can
never prevent the others from collecting.
"""

from __future__ import annotations

import asyncio
import json
import logging
import sqlite3
import time
import uuid
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from ..config import settings
from ..database.db import get_connection, write_connection
from ..intelligence.assessment import build_event_assessment, record_timeline_entry
from ..intelligence.classification import classify_article
from ..intelligence.clustering import (
    SAME_EVENT,
    _anchors as _event_anchors,
    _tokens as _event_tokens,
    compare_events,
    derive_event_state,
    find_related_events,
)
from ..intelligence.deduplication import (
    NEAR_DUPLICATE_WINDOW_HOURS,
    _parse_datetime as _parse_article_datetime,
    _tokens as _article_tokens,
    assess_independence,
    compare_articles,
    normalize_title as _normalize_title,
)
from ..intelligence.urls import canonicalize_url
from ..intelligence.geolocation import extract_location
from ..intelligence.importance import calculate_importance_score
from ..intelligence.source_catalog import credibility_score, source_metadata
from ..intelligence.taxonomy import TAXONOMY_VERSION
from .normalize import normalize_article, parse_timestamp, to_utc_iso, utc_now
from .providers.base import DEGRADED, CollectionResult
from .registry import PROVIDERS, record_run
from .stages import StageTracker

logger = logging.getLogger(__name__)

_background_tasks: set[asyncio.Task] = set()

# Providers run on every manual/bulk collection cycle. Structured providers are
# cheaper and more valuable, so they are included by default too.
DEFAULT_CYCLE_PROVIDERS = ("rss", "gdelt", "google_news", "usgs", "who")


def _schedule_rag_indexing() -> None:
    if not settings.rag_enabled:
        return
    try:
        from ..rag.indexer import index_after_ingestion

        task = asyncio.create_task(index_after_ingestion())
        _background_tasks.add(task)
        task.add_done_callback(_background_tasks.discard)
    except Exception as exc:  # noqa: BLE001
        logger.warning("[RAG] Could not schedule post-ingestion indexing: %s", exc)


# ----------------------------------------------------------------------
# Article storage
# ----------------------------------------------------------------------
def _load_existing_articles(conn) -> list[dict]:
    return [
        dict(row)
        for row in conn.execute(
            """
            SELECT id, title, url, canonical_url, source, publisher, publisher_domain,
                   provider, provider_record_id, published_at, description,
                   content_hash, image_url, first_seen_at, language, reporting_type
            FROM articles
            ORDER BY id DESC
            LIMIT 5000
            """
        ).fetchall()
    ]


class _ArticleDedupeIndex:
    """Candidate index over stored articles for one ingestion cycle.

    ``store_article`` used to run the full pairwise ``compare_articles``
    against every stored article (5,000) for every new article (60) —
    100k+ comparisons per cycle, each re-canonicalising URLs and
    re-tokenising titles. But a duplicate verdict is only reachable via
    an exact canonical URL / provider record / content hash / normalised
    title, or via fuzzy title matching, which needs at least one shared
    title token. Indexing those keys once per cycle reduces the pairwise
    scan to a handful of plausible candidates per article. Iterating the
    candidates in stored order preserves the original first-match
    semantics exactly.
    """

    def __init__(self, existing: list[dict]) -> None:
        self._by_url: dict[str, set[int]] = {}
        self._by_provider_record: dict[tuple, set[int]] = {}
        self._by_hash: dict[str, set[int]] = {}
        self._by_title: dict[str, set[int]] = {}
        self._by_token: dict[str, set[int]] = {}
        self._by_id: dict[int, dict] = {}
        self._times: dict[int, object] = {}
        for article in existing:
            self.add(article)

    @staticmethod
    def _title_of(article: dict) -> str:
        return _normalize_title(article.get("title") or article.get("event_title") or "")

    def add(self, article: dict) -> None:
        article_id = article.get("id")
        if article_id is None:
            return
        self._by_id[article_id] = article
        # Parsed once here so the per-candidate window check below is a
        # datetime comparison, not two ISO parses per candidate pair.
        self._times[article_id] = _parse_article_datetime(
            article.get("published_at") or article.get("event_time") or article.get("first_seen_at")
        )
        canonical = canonicalize_url(article.get("url"))
        if canonical:
            self._by_url.setdefault(canonical, set()).add(article_id)
        if article.get("provider_record_id"):
            key = (article.get("provider"), article.get("provider_record_id"))
            self._by_provider_record.setdefault(key, set()).add(article_id)
        content_hash = article.get("content_hash") or article.get("hash")
        if content_hash:
            self._by_hash.setdefault(content_hash, set()).add(article_id)
        title = self._title_of(article)
        if title:
            self._by_title.setdefault(title, set()).add(article_id)
            for token in _article_tokens(title):
                self._by_token.setdefault(token, set()).add(article_id)

    def candidate_ids(self, article: dict) -> set[int]:
        ids: set[int] = set()
        canonical = canonicalize_url(article.get("url"))
        if canonical:
            ids |= self._by_url.get(canonical, set())
        if article.get("provider_record_id"):
            key = (article.get("provider"), article.get("provider_record_id"))
            ids |= self._by_provider_record.get(key, set())
        content_hash = article.get("content_hash") or article.get("hash")
        if content_hash:
            ids |= self._by_hash.get(content_hash, set())
        title = self._title_of(article)
        if title:
            ids |= self._by_title.get(title, set())
            # Fuzzy title/description matching additionally requires the
            # pair to fall inside the near-duplicate time window
            # (compare_articles returns False before scoring otherwise),
            # so token-sharing candidates outside it can be skipped.
            # Exact matches above are window-independent, as in
            # compare_articles itself.
            token_ids: set[int] = set()
            for token in _article_tokens(title):
                token_ids |= self._by_token.get(token, set())
            left_time = _parse_article_datetime(
                article.get("published_at") or article.get("event_time") or article.get("first_seen_at")
            )
            if left_time is not None:
                window = timedelta(hours=NEAR_DUPLICATE_WINDOW_HOURS)
                for candidate_id in token_ids:
                    right_time = self._times.get(candidate_id)
                    if right_time is not None and abs(left_time - right_time) <= window:
                        ids.add(candidate_id)
        return ids


def store_article(conn, article: dict, existing: list[dict], index: _ArticleDedupeIndex | None = None) -> tuple[int | None, dict]:
    """Insert or refresh an article. Returns ``(article_id, verdict)``."""
    if index is not None:
        candidate_ids = index.candidate_ids(article)
        candidates = [c for c in existing if c.get("id") in candidate_ids]
    else:
        candidates = existing
    for candidate in candidates:
        verdict = compare_articles(article, candidate)
        if verdict.is_duplicate:
            conn.execute(
                """
                UPDATE articles
                SET last_seen_at = ?,
                    provider = COALESCE(provider, ?)
                WHERE id = ?
                """,
                (to_utc_iso(utc_now()), article.get("provider"), candidate["id"]),
            )
            return None, {"duplicate": True, "kind": verdict.kind, "of": candidate["id"]}

    source_facts = source_metadata(article.get("publisher_domain"), article.get("publisher") or article.get("source"))
    article.update(source_facts)
    article_id = conn.execute(
        """
        INSERT INTO articles (
            title, url, canonical_url, source, publisher, publisher_domain, provider,
            provider_record_id, published_at, source_record_at, description, image_url,
            content_hash, description_hash, language, author, extraction_status,
            reporting_type, syndication_of, event_time, event_time_precision,
            first_seen_at, last_seen_at, is_independent, raw_metadata,
            source_tier, propaganda_risk, state_affiliated, source_region
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            article["title"],
            article["url"],
            article.get("canonical_url"),
            article.get("source"),
            article.get("publisher"),
            article.get("publisher_domain"),
            article.get("provider"),
            article.get("provider_record_id"),
            article.get("published_at"),
            article.get("source_record_at"),
            article.get("description"),
            article.get("image_url"),
            article.get("content_hash"),
            article.get("description_hash"),
            article.get("language"),
            article.get("author"),
            article.get("extraction_status"),
            article.get("reporting_type"),
            article.get("syndication_of"),
            article.get("event_time"),
            article.get("event_time_precision"),
            article.get("first_seen_at"),
            article.get("last_seen_at"),
            article.get("is_independent", 1),
            json.dumps(article.get("raw_metadata"), default=str)
            if article.get("raw_metadata")
            else None,
            article.get("source_tier", "undeclared"),
            article.get("propaganda_risk", "medium"),
            int(bool(article.get("state_affiliated", False))),
            article.get("source_region"),
        ),
    ).lastrowid
    stored = {**article, "id": article_id}
    existing.append(stored)
    if index is not None:
        index.add(stored)
    return article_id, {"duplicate": False}


# ----------------------------------------------------------------------
# Event classification of an article
# ----------------------------------------------------------------------
def _ai_classification_allowed() -> bool:
    return bool(settings.ollama_enabled and settings.ai_classification_enabled)


async def classify_for_ingestion(article: dict, ai_budget: dict) -> dict:
    """Deterministic classification, optionally refined by the model."""
    deterministic = classify_article(article)

    if (
        not _ai_classification_allowed()
        or ai_budget["remaining"] <= 0
        or deterministic["confidence"] >= settings.ai_classification_min_confidence
    ):
        return deterministic

    try:
        from ..ai.ollama import analyze_with_ollama
        from ..intelligence.classification import merge_ai_classification

        ai_budget["remaining"] -= 1
        response = await analyze_with_ollama(
            title=article.get("title", ""),
            description=article.get("description", ""),
            source=article.get("source", ""),
            url=article.get("url", ""),
        )
        if not response:
            return deterministic
        ai_response_category = response.get("category")
        if ai_response_category is None:
            return deterministic
        return merge_ai_classification(
            deterministic,
            ai_response_category,
            response.get("confidence"),
            response.get("subcategory"),
        )
    except Exception as exc:  # noqa: BLE001 - AI is optional
        logger.warning("[AI] classification failed for %s: %s", article.get("url"), exc)
        return deterministic


class _EventCandidateIndex:
    """Candidate index over stored events for one ingestion cycle.

    The article loop used to run ``compare_events`` against every stored
    event (2,000) for every new article. But a non-independent decision
    is only reachable when the pair shares a title token or anchor
    (same/similar-event), shares a country (related-event), or lies
    within the 200 km clustering window. Indexing those keys once per
    cycle — title tokens, title anchors, country, and a 2-degree
    lat/lon grid (a 3x3 neighbourhood covers 200 km at any latitude) —
    shrinks the pairwise scan to a handful of plausible events while
    preserving the full scan's decisions and first-best ordering.
    """

    _CELL_DEGREES = 2.0

    def __init__(self, events: list[dict]) -> None:
        self._by_token: dict[str, set[int]] = {}
        self._by_anchor: dict[str, set[int]] = {}
        self._by_country: dict[str, set[int]] = {}
        self._by_cell: dict[tuple[int, int], set[int]] = {}
        for event in events:
            self.add(event)

    @staticmethod
    def _coords(item: dict) -> tuple[float, float] | None:
        try:
            lat = float(item.get("latitude"))
            lon = float(item.get("longitude"))
        except (TypeError, ValueError):
            return None
        return lat, lon

    def _cell(self, lat: float, lon: float) -> tuple[int, int]:
        import math

        return (math.floor(lat / self._CELL_DEGREES), math.floor(lon / self._CELL_DEGREES))

    def add(self, event: dict) -> None:
        event_id = event.get("id")
        if event_id is None:
            return
        title = _normalize_title(event.get("title") or event.get("event_title") or "")
        for token in _event_tokens(title):
            self._by_token.setdefault(token, set()).add(event_id)
        for anchor in _event_anchors(event):
            self._by_anchor.setdefault(anchor, set()).add(event_id)
        country = (event.get("country_code") or "").upper()
        if country:
            self._by_country.setdefault(country, set()).add(event_id)
        coords = self._coords(event)
        if coords:
            self._by_cell.setdefault(self._cell(*coords), set()).add(event_id)

    def candidate_ids(self, payload: dict) -> set[int]:
        ids: set[int] = set()
        title = _normalize_title(payload.get("title") or payload.get("event_title") or "")
        for token in _event_tokens(title):
            ids |= self._by_token.get(token, set())
        for anchor in _event_anchors(payload):
            ids |= self._by_anchor.get(anchor, set())
        country = (payload.get("country_code") or "").upper()
        if country:
            ids |= self._by_country.get(country, set())
        coords = self._coords(payload)
        if coords:
            cell_lat, cell_lon = self._cell(*coords)
            for d_lat in (-1, 0, 1):
                for d_lon in (-1, 0, 1):
                    ids |= self._by_cell.get((cell_lat + d_lat, cell_lon + d_lon), set())
        return ids


# ----------------------------------------------------------------------
# Event upsert
# ----------------------------------------------------------------------
def _event_payload(article: dict, classification: dict) -> dict:
    text = f"{article.get('title', '')}. {article.get('description', '')}"
    location = extract_location(
        text,
        fallback_country=article.get("country"),
        fallback_country_code=article.get("country_code"),
    )
    return {
        "title": article.get("title") or "Untitled",
        "summary": (article.get("description") or article.get("title") or "")[:1200],
        "category": classification["category"],
        "subcategory": classification.get("subcategory") or "unclassified",
        "classification_confidence": classification.get("confidence"),
        "classification_method": classification.get("method", "deterministic"),
        "country": location.country,
        "country_code": location.country_code,
        "latitude": location.latitude,
        "longitude": location.longitude,
        "location_precision": location.precision,
        "location_text": location.location_text,
        "geocoding_source": location.source,
        "geocoding_confidence": location.confidence,
        "occurred_at": article.get("event_time") or article.get("published_at"),
        "occurred_at_precision": article.get("event_time_precision") or (
            "timestamp" if article.get("published_at") else "unknown"
        ),
        "provider_key": article.get("provider"),
    }


def _recompute_event_statistics(conn, event_id: int, before_views: dict | None = None) -> dict:
    """Recompute everything derived from the event's articles.

    When ``before_views`` is given, the pre-recompute row is captured
    into it (first writer wins) so the real-time publisher can later
    classify the change (importance/status/location) honestly.
    """
    if before_views is not None and event_id not in before_views:
        row = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
        if row is not None:
            before_views[event_id] = dict(row)
    articles = [
        dict(row)
        for row in conn.execute(
            """
            SELECT a.id, a.title, a.url, a.description, a.source, a.publisher,
                   a.publisher_domain, a.published_at, a.first_seen_at,
                   a.reporting_type, a.content_hash, a.is_independent, a.provider,
                   a.source_tier, a.propaganda_risk, a.state_affiliated, a.source_region
            FROM articles a
            JOIN event_articles ea ON ea.article_id = a.id
            WHERE ea.event_id = ?
            ORDER BY COALESCE(a.published_at, a.first_seen_at), a.id
            """,
            (event_id,),
        ).fetchall()
    ]
    event = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    if not event:
        return {}
    # Structured observations (USGS record, CAP alert) legitimately have no news
    # article attached; their assessment must still be computed.
    if not articles and not event["is_structured_observation"]:
        return {}

    independence = assess_independence(articles, settings.syndication_domain_set)

    # Provenance and statistics. Structured observations have no articles,
    # so keep the provider attribution stored at upsert time; overwriting
    # it with an empty join would erase provider_keys (breaking structured
    # dedupe, provider boosts and advisory/conflict-history floors).
    providers = sorted({a["provider"] for a in articles if a.get("provider")})
    if not providers and event["provider_keys"]:
        providers = [
            key.strip()
            for key in str(event["provider_keys"]).split(",")
            if key.strip()
        ]
    source_domains = ", ".join(independence.publisher_families)
    if not source_domains and event["source_domains"]:
        source_domains = event["source_domains"]
    published = [a["published_at"] for a in articles if a.get("published_at")]
    first_seen = min(
        [a.get("first_seen_at") or a.get("published_at") for a in articles if a.get("first_seen_at") or a.get("published_at")],
        default=None,
    )
    last_seen = (
        max(published, default=None)
        or event["updated_at"]
        or event["last_seen_at"]
        or to_utc_iso(utc_now())
    )
    first_seen = first_seen or event["first_seen_at"] or event["created_at"]

    reported_casualties = None
    if event["is_structured_observation"]:
        try:
            attributes = json.loads(event["data_sources"]) if event["data_sources"] else {}
        except (TypeError, ValueError):
            attributes = {}
        reported_casualties = attributes.get("fatalities") if isinstance(attributes, dict) else None
    if not reported_casualties:
        from .normalize import extract_reported_casualties

        candidates = [
            extract_reported_casualties(f"{a['title']}. {a['description'] or ''}")
            for a in articles
        ]
        candidates = [value for value in candidates if value]
        reported_casualties = max(candidates) if candidates else None

    assessment = build_event_assessment(
        event=dict(event),
        articles=articles,
        independence=independence,
        reported_casualties=reported_casualties,
    )
    credibility = credibility_score(articles)
    entity_names = [row[0] for row in conn.execute(
        "SELECT e.name FROM event_entity_mentions m JOIN entities e ON e.id=m.entity_id WHERE m.event_id=?",
        (event_id,),
    ).fetchall()]
    ranking = calculate_importance_score(dict(event), articles, entity_names)

    now_iso = to_utc_iso(utc_now())
    conn.execute(
        """
        UPDATE events SET
            article_count = ?, source_count = ?, unique_source_count = ?,
            independent_source_count = ?, syndicated_source_count = ?,
            corroboration_level = ?, first_seen_at = ?, last_seen_at = ?,
            source_domains = ?, provider_keys = ?,
            severity = ?, severity_label = ?, severity_components = ?,
            confidence = ?, confidence_components = ?, confidence_explanation = ?,
            priority_score = ?, priority_label = ?,
            importance = ?, importance_score = ?, credibility_score = ?, assessment_updated_at = ?,
            event_state = ?, event_state_updated_at = ?, updated_at = ?
        WHERE id = ?
        """,
        (
            len(articles),
            len(independence.publisher_families) or 1,
            independence.independent_publishers or 1,
            independence.independent_publishers,
            independence.syndicated_publishers,
            assessment["corroboration_level"],
            first_seen,
            last_seen,
            source_domains,
            ", ".join(providers),
            assessment["severity"]["score"],
            assessment["severity"]["label"],
            json.dumps(assessment["severity"]),
            assessment["confidence"]["score"],
            json.dumps(assessment["confidence"]),
            json.dumps(assessment["confidence_explanation"]),
            assessment["priority"]["score"],
            assessment["priority"]["label"],
            assessment["importance"],
            ranking["score"],
            credibility,
            now_iso,
            assessment["state"],
            now_iso,
            now_iso,
            event_id,
        ),
    )

    if not event["occurred_at"]:
        conn.execute(
            "UPDATE events SET occurred_at = COALESCE(?, occurred_at) WHERE id = ?",
            (event["event_time"] or first_seen, event_id),
        )

    for note in independence.notes:
        record_timeline_entry(
            conn, event_id, now_iso, "provenance_update", note
        )

    # Entity intelligence: extracted deterministically, never merged on name
    # similarity alone (type is part of the identity key).
    try:
        from ..intelligence.entities import extract_for_event

        extract_for_event(conn, dict(event), articles)
    except Exception:  # noqa: BLE001 - entity extraction must not break ingestion
        logger.exception("[ENTITIES] extraction failed for event %s", event_id)

    return assessment


def _create_event_from_article(conn, article: dict, payload: dict) -> int:
    now_iso = to_utc_iso(utc_now())
    event_id = conn.execute(
        """
        INSERT INTO events (
            title, summary, category, subcategory, taxonomy_version,
            classification_method, classification_confidence,
            country, country_code, latitude, longitude,
            location_precision, location_text, geocoding_source, geocoding_confidence,
            importance, confidence, article_count, source_count, unique_source_count,
            independent_source_count, syndicated_source_count, corroboration_level,
            first_seen_at, last_seen_at, source_domains, provider_keys,
            event_time, occurred_at, occurred_at_precision, observed_at,
            event_state, event_state_updated_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 5, 0.3, 1, 1, 1, 0, 0, 'single',
                  ?, ?, ?, ?, ?, ?, ?, ?, 'newly_detected', ?, ?, ?)
        """,
        (
            payload["title"],
            payload["summary"],
            payload["category"],
            payload["subcategory"],
            TAXONOMY_VERSION,
            payload["classification_method"],
            payload["classification_confidence"],
            payload["country"],
            payload["country_code"],
            payload["latitude"],
            payload["longitude"],
            payload["location_precision"],
            payload.get("location_text"),
            payload.get("geocoding_source"),
            payload.get("geocoding_confidence"),
            article.get("first_seen_at") or article.get("published_at") or now_iso,
            article.get("published_at") or now_iso,
            ", ".join([article.get("publisher_domain") or article.get("source") or ""]).strip(", "),
            payload.get("provider_key"),
            payload.get("occurred_at") or article.get("published_at"),
            payload.get("occurred_at"),
            payload.get("occurred_at_precision") or "unknown",
            article.get("first_seen_at") or now_iso,
            now_iso,
            now_iso,
            now_iso,
        ),
    ).lastrowid
    return event_id


def _merge_article(conn, event_id: int, article_id: int) -> None:
    conn.execute(
        "INSERT OR IGNORE INTO event_articles (event_id, article_id) VALUES (?, ?)",
        (event_id, article_id),
    )


def _store_relationship(conn, source_id: int, target_id: int, relationship: str, confidence: float, reason: str, evidence: dict) -> None:
    conn.execute(
        """
        INSERT INTO event_relationships (
            source_event_id, target_event_id, relationship, confidence, reason, evidence
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(source_event_id, target_event_id, relationship) DO UPDATE SET
            confidence = excluded.confidence,
            reason = excluded.reason,
            evidence = excluded.evidence
        """,
        (source_id, target_id, relationship, confidence, reason, json.dumps(evidence, default=str)),
    )


def _validate_observation(observation: dict) -> str | None:
    """Classify a structured observation before persistence (Phase 2 §3).

    Returns an error category, or ``None`` when the observation may be
    persisted. Malformed observations are *rejected* with a category —
    they are not unexpected processing failures.
    """
    if not isinstance(observation, dict) or not observation.get("title"):
        return "invalid_payload"
    if not (observation.get("provider_record_id") or observation.get("url")):
        return "missing_identifier"
    latitude, longitude = observation.get("latitude"), observation.get("longitude")
    if latitude is not None or longitude is not None:
        try:
            lat_f, lon_f = float(latitude), float(longitude)
        except (TypeError, ValueError):
            return "invalid_coordinates"
        if not (-90.0 <= lat_f <= 90.0 and -180.0 <= lon_f <= 180.0):
            return "invalid_coordinates"
    timestamp = observation.get("event_time") or observation.get("published_at")
    if timestamp and parse_timestamp(timestamp) is None:
        return "invalid_timestamp"
    return None


def _record_observation_failure(
    result: CollectionResult,
    observation: dict,
    stage: str,
    category: str,
    message: str,
    run_id: str,
) -> None:
    """Bounded, sanitised per-observation failure record (no payloads)."""
    failures = result.details.setdefault("observation_failures", [])
    if len(failures) >= 10:
        return
    failures.append(
        {
            "provider": result.provider,
            "observation_id": observation.get("provider_record_id")
            or observation.get("url"),
            "stage": stage,
            "category": category,
            "error": message[:200],
            "at": to_utc_iso(utc_now()),
            "run_id": run_id,
        }
    )


def _upsert_structured_observation(conn, observation: dict) -> tuple[int, bool]:
    """Create or update an event from a structured provider record."""
    provider = observation.get("provider")
    record_id = observation.get("provider_record_id") or observation.get("url")
    existing = conn.execute(
        """
        SELECT id FROM events
        WHERE provider_keys = ? AND (
            title = ? OR (source_domains LIKE ? AND occurred_at = ?)
        )
        ORDER BY id DESC LIMIT 1
        """,
        (provider, observation.get("title"), f"%{provider}%", observation.get("event_time")),
    ).fetchone()

    now_iso = to_utc_iso(utc_now())
    occurred = observation.get("event_time") or observation.get("published_at")
    attributes = observation.get("attributes") or {}

    if existing:
        event_id = existing["id"]
        conn.execute(
            """
            UPDATE events SET
                title = ?, summary = ?, updated_at = ?, last_seen_at = ?,
                occurred_at = COALESCE(?, occurred_at),
                data_sources = ?, severity = COALESCE(?, severity)
            WHERE id = ?
            """,
            (
                observation.get("title"),
                observation.get("summary"),
                now_iso,
                now_iso,
                occurred,
                json.dumps(attributes, default=str),
                observation.get("severity_hint"),
                event_id,
            ),
        )
        record_timeline_entry(
            conn, event_id, now_iso, "observation_update",
            f"Provider {provider} updated record {record_id}."
        )
        return event_id, False

    event_id = conn.execute(
        """
        INSERT INTO events (
            title, summary, category, subcategory, taxonomy_version,
            classification_method, classification_confidence,
            country, country_code, latitude, longitude,
            location_precision, location_text, geocoding_source, geocoding_confidence,
            importance, confidence, article_count, source_count, unique_source_count,
            independent_source_count, corroboration_level, source_domains, provider_keys,
            data_sources, is_structured_observation,
            event_time, occurred_at, occurred_at_precision, observed_at,
            event_state, event_state_updated_at, first_seen_at, last_seen_at,
            created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'provider_structured', 0.9, ?, ?, ?, ?, ?, ?, ?, ?,
                  5, 0.5, 0, 1, 1, 1, 'single', ?, ?, ?, 1,
                  ?, ?, ?, ?, 'newly_detected', ?, ?, ?, ?, ?)
        """,
        (
            observation.get("title"),
            observation.get("summary"),
            observation.get("category"),
            observation.get("subcategory"),
            TAXONOMY_VERSION,
            observation.get("country"),
            observation.get("country_code"),
            observation.get("latitude"),
            observation.get("longitude"),
            observation.get("location_precision") or "unknown",
            observation.get("location_text"),
            provider,
            0.9,
            provider,
            provider,
            json.dumps(attributes, default=str),
            occurred,
            occurred,
            "timestamp",
            observation.get("observed_at"),
            now_iso,
            now_iso,
            now_iso,
            now_iso,
            now_iso,
        ),
    ).lastrowid

    record_timeline_entry(
        conn, event_id, occurred or now_iso, "initial_detection",
        f"First structured observation received from {provider}."
    )
    return event_id, True


# ----------------------------------------------------------------------
# Provider execution
# ----------------------------------------------------------------------
async def _run_provider(key: str, trigger: str):
    """Collect one provider. Never raises: failures become a result object."""
    provider = PROVIDERS.get(key)
    if provider is None:
        return None
    try:
        return await provider.collect(trigger=trigger)
    except asyncio.CancelledError:
        raise
    except Exception as exc:  # noqa: BLE001 - one provider must not break the cycle
        from .providers.base import CollectionResult

        logger.exception("[PROVIDER] %s raised during collection", key)
        return CollectionResult(
            provider=key, status="unavailable", errors=[f"{type(exc).__name__}: {exc}"]
        ).finish("unavailable")


async def collect_providers(keys: list[str] | None = None, trigger: str = "manual") -> list:
    # ``None`` means the default cycle; an explicit empty list means
    # "no providers" (e.g. every requested provider was skipped by the
    # coordination layer) and must not fall back to the defaults.
    keys = list(DEFAULT_CYCLE_PROVIDERS) if keys is None else keys
    results = await asyncio.gather(
        *(_run_provider(key, trigger) for key in keys), return_exceptions=True
    )
    return [result for result in results if result is not None and not isinstance(result, Exception)]


# ----------------------------------------------------------------------
# Main entry point
# ----------------------------------------------------------------------
async def ingest(providers: list[str] | None = None, trigger: str = "manual") -> dict:
    """Run one ingestion cycle under shared provider coordination.

    Manual (API) and scheduled runs both come through here, so a
    provider can never be processed by two runs at once (Phase 2 §1).
    Providers already running are reported as explicitly *skipped* —
    never as successful empty collections. Locks are released in a
    ``finally`` block, including on cancellation.
    """
    from .coordination import release_providers, try_acquire_providers

    requested = list(providers) if providers else list(DEFAULT_CYCLE_PROVIDERS)
    acquired, skipped_keys = await try_acquire_providers(requested)
    run_id = uuid.uuid4().hex
    skipped_results = []
    for key in skipped_keys:
        result = CollectionResult(
            provider=key,
            status="skipped",
            skipped_reason="already_running",
            processing_status="skipped",
        ).finish("skipped")
        result.details["run_id"] = run_id
        skipped_results.append(result)
    try:
        return await _ingest_cycle(acquired, trigger, run_id, skipped_results)
    finally:
        release_providers(acquired)


async def _ingest_cycle(
    providers: list[str],
    trigger: str,
    run_id: str,
    skipped_results: list[CollectionResult],
) -> dict:
    started = utc_now()
    tracker = StageTracker(run_id, trigger)
    collect_started = time.perf_counter()
    results = await collect_providers(providers, trigger=trigger)
    tracker.add(
        "collection",
        (time.perf_counter() - collect_started) * 1000,
        received=sum(r.records_received for r in results),
        processed=len(results),
        accepted=sum(r.records_accepted for r in results),
        failures=sum(1 for r in results if r.status == "unavailable"),
    )
    tracker.add(
        "normalization",
        sum(r.details.get("normalization_ms", 0.0) for r in results),
        received=sum(r.records_received for r in results),
        processed=sum(r.records_received for r in results),
        accepted=sum(r.records_accepted for r in results),
        rejected=sum(r.records_rejected for r in results),
    )
    # Validation shares the normalisation pass in provider adapters;
    # its counts are real but its duration is not separately measured.
    tracker.add(
        "validation",
        received=sum(r.records_received for r in results),
        processed=sum(r.records_received for r in results),
        accepted=sum(r.records_accepted for r in results),
        rejected=sum(r.records_rejected for r in results),
        status="measured_with_normalization",
    )

    ai_budget = {"remaining": max(0, settings.ai_classification_max_per_cycle)}
    counters = {
        "providers_run": len(results),
        "articles_seen": 0,
        "articles_inserted": 0,
        "duplicates_removed": 0,
        "articles_rejected": 0,
        "events_created": 0,
        "events_updated": 0,
        "structured_events_created": 0,
        "structured_events_updated": 0,
        "ai_analyzed": 0,
        "ai_failed": 0,
        "provider_errors": [],
    }
    per_provider: list[dict] = []

    article_records: list[dict] = []
    observation_records: list[dict] = []
    # Per-provider processing attribution (Phase 2 §2). Every record
    # keeps its originating provider key; event creation/update counts
    # are derived from these maps at the end of the cycle, never from
    # cycle-wide totals.
    by_provider: dict[str, CollectionResult] = {r.provider: r for r in results}
    created_events: dict[str, set[int]] = defaultdict(set)
    updated_events: dict[str, set[int]] = defaultdict(set)
    prov_processing_ms: dict[str, float] = defaultdict(float)

    for result in results:
        per_provider.append(result.as_dict())
        counters["provider_errors"].extend(result.errors)
        counters["articles_rejected"] += result.records_rejected
        provider = PROVIDERS.get(result.provider)
        if provider and provider.produces_structured_observations:
            result.observations_received = len(result.articles)
            observation_records.extend(result.articles)
        else:
            article_records.extend(result.articles)

    max_articles = max(1, settings.ingestion_max_articles_per_cycle)
    if len(article_records) > max_articles:
        kept = article_records[:max_articles]
        kept_counts: dict[str, int] = defaultdict(int)
        for record in kept:
            kept_counts[record.get("provider")] += 1
        seen_counts: dict[str, int] = defaultdict(int)
        for record in article_records:
            seen_counts[record.get("provider")] += 1
        for key, total in seen_counts.items():
            owner = by_provider.get(key)
            if owner is not None:
                owner.records_skipped += total - kept_counts.get(key, 0)
        article_records = kept
    counters["articles_seen"] = len(article_records)

    # Stage accumulators for the interleaved per-article loop.
    dedup_ms = classification_ms = geolocation_ms = matching_ms = persistence_ms = 0.0

    processing_started = time.perf_counter()
    with write_connection() as conn:
        existing_articles = _load_existing_articles(conn)
        article_index = _ArticleDedupeIndex(existing_articles)
        existing_events = [
            dict(row)
            for row in conn.execute(
                """
                SELECT id, title, summary, category, subcategory, country, country_code,
                       latitude, longitude, location_precision, importance, confidence,
                       event_time, occurred_at, article_count, independent_source_count
                FROM events
                WHERE is_structured_observation = 0
                ORDER BY event_time DESC
                LIMIT 2000
                """
            ).fetchall()
        ]
        event_index = _EventCandidateIndex(existing_events)

        new_relationships: list[dict] = []
        # Statistics are recomputed once per touched event after all
        # articles are stored, not once per article: in a corroborated
        # cycle most articles merge into events that were already
        # recomputed moments earlier in the same transaction.
        touched_event_ids: dict[int, None] = {}
        # Real-time publication bookkeeping (Phase 5): one coalesced
        # change per touched event per cycle, classified against the
        # pre-recompute snapshot, published only after commit.
        change_kinds: dict[int, str] = {}
        before_views: dict[int, dict] = {}

        for article in article_records:
            article_started = time.perf_counter()
            owner = by_provider.get(article.get("provider"))
            stage_mark = time.perf_counter()
            article_id, verdict = store_article(conn, article, existing_articles, article_index)
            dedup_ms += (time.perf_counter() - stage_mark) * 1000
            if article_id is None:
                counters["duplicates_removed"] += 1
                if owner is not None:
                    owner.articles_duplicate += 1
                continue
            counters["articles_inserted"] += 1
            if owner is not None:
                owner.articles_created += 1

            stage_mark = time.perf_counter()
            classification = await classify_for_ingestion(article, ai_budget)
            classification_ms += (time.perf_counter() - stage_mark) * 1000
            if classification.get("method") == "ai_assisted":
                counters["ai_analyzed"] += 1

            stage_mark = time.perf_counter()
            payload = _event_payload(article, classification)
            geolocation_ms += (time.perf_counter() - stage_mark) * 1000

            stage_mark = time.perf_counter()
            match_candidates = event_index.candidate_ids(payload)
            best_event, best_score = None, 0.0
            for event in existing_events:
                if event["id"] not in match_candidates:
                    continue
                comparison = compare_events(payload, event)
                if comparison.decision == SAME_EVENT and comparison.score > best_score:
                    best_event, best_score = event, comparison.score
                elif comparison.decision in {"related_event", "similar_event"}:
                    new_relationships.append(
                        {
                            "target_title": event.get("title"),
                            "target_id": event.get("id"),
                            "relationship": "related_to"
                            if comparison.decision == "related_event"
                            else "similar_to",
                            "confidence": comparison.score,
                            "reason": comparison.reason,
                            "evidence": comparison.signals,
                        }
                    )

            matching_ms += (time.perf_counter() - stage_mark) * 1000
            stage_mark = time.perf_counter()
            if best_event:
                event_id = best_event["id"]
                _merge_article(conn, event_id, article_id)
                counters["events_updated"] += 1
                # Attribution policy (Phase 2 §2): an update is credited
                # to a provider once per distinct event it contributed
                # evidence to, unless that provider created the event
                # itself in this same cycle.
                if owner is not None and event_id not in created_events[owner.provider]:
                    updated_events[owner.provider].add(event_id)
                if change_kinds.get(event_id) != "created":
                    change_kinds[event_id] = "cluster_expanded"
            else:
                event_id = _create_event_from_article(conn, article, payload)
                _merge_article(conn, event_id, article_id)
                if owner is not None:
                    created_events[owner.provider].add(event_id)
                change_kinds[event_id] = "created"
                existing_events.append(
                    {
                        "id": event_id,
                        "title": payload["title"],
                        "summary": payload["summary"],
                        "category": payload["category"],
                        "subcategory": payload["subcategory"],
                        "country": payload["country"],
                        "country_code": payload["country_code"],
                        "latitude": payload["latitude"],
                        "longitude": payload["longitude"],
                        "location_precision": payload["location_precision"],
                        "event_time": payload["occurred_at"],
                        "occurred_at": payload["occurred_at"],
                        "article_count": 1,
                    }
                )
                counters["events_created"] += 1
                event_index.add(existing_events[-1])
                record_timeline_entry(
                    conn, event_id, article.get("published_at") or to_utc_iso(utc_now()),
                    "initial_report",
                    f"First report from {article.get('publisher') or article.get('source') or 'unknown source'}.",
                    article_id=article_id,
                )

            touched_event_ids[event_id] = None

            for relationship in new_relationships[-3:]:
                if relationship["target_id"] and relationship["target_id"] != event_id:
                    _store_relationship(
                        conn, event_id, relationship["target_id"],
                        relationship["relationship"], relationship["confidence"],
                        relationship["reason"], relationship["evidence"],
                    )

            persistence_ms += (time.perf_counter() - stage_mark) * 1000
            if owner is not None:
                prov_processing_ms[owner.provider] += (
                    time.perf_counter() - article_started
                ) * 1000

        tracker.add(
            "deduplication", dedup_ms,
            received=counters["articles_seen"],
            processed=counters["articles_seen"],
            accepted=counters["articles_inserted"],
            skipped=counters["duplicates_removed"],
        )
        tracker.add(
            "classification", classification_ms,
            processed=counters["articles_inserted"],
            accepted=counters["articles_inserted"],
        )
        tracker.add(
            "geolocation", geolocation_ms,
            processed=counters["articles_inserted"],
            accepted=counters["articles_inserted"],
        )
        tracker.add(
            "event_matching", matching_ms,
            processed=counters["articles_inserted"],
            accepted=counters["articles_inserted"],
        )
        tracker.add(
            "article_persistence", persistence_ms,
            processed=counters["articles_inserted"],
            accepted=counters["articles_inserted"],
        )

        # Structured observations (USGS, WHO, CAP, FIRMS, ReliefWeb, ACLED).
        # Failure isolation (Phase 2 §3): every observation is validated
        # and tracked individually; one malformed or failing record
        # never terminates the batch, and failures are attributed to
        # the provider with a category instead of only being logged.
        observation_ms = 0.0
        obs_accepted = obs_rejected = obs_failed = 0
        obs_categories: dict[str, int] = defaultdict(int)
        for observation in observation_records:
            obs_started = time.perf_counter()
            owner = by_provider.get(observation.get("provider"))
            category = _validate_observation(observation)
            if category is not None:
                obs_rejected += 1
                obs_categories[category] += 1
                if owner is not None:
                    owner.observations_rejected += 1
                    _record_observation_failure(
                        owner, observation, "validation", category,
                        f"Observation rejected: {category}", run_id,
                    )
                observation_ms += (time.perf_counter() - obs_started) * 1000
                continue
            try:
                event_id, created = _upsert_structured_observation(conn, observation)
            except Exception as exc:  # noqa: BLE001 - isolation per observation
                category = (
                    "database_failure"
                    if isinstance(exc, sqlite3.Error)
                    else "unexpected_failure"
                )
                obs_failed += 1
                obs_categories[category] += 1
                if owner is not None:
                    owner.observations_failed += 1
                    _record_observation_failure(
                        owner, observation, "persistence", category,
                        f"{type(exc).__name__}: {exc}", run_id,
                    )
                observation_ms += (time.perf_counter() - obs_started) * 1000
                logger.exception("[INGESTION] structured observation failed")
                continue
            obs_accepted += 1
            if created:
                counters["structured_events_created"] += 1
                counters["events_created"] += 1
                change_kinds[event_id] = "created"
                if owner is not None:
                    owner.observations_created += 1
                    created_events[owner.provider].add(event_id)
            else:
                # Re-delivery of a known observation updates its event:
                # deduplicated, not a failure.
                counters["structured_events_updated"] += 1
                counters["events_updated"] += 1
                change_kinds.setdefault(event_id, "updated")
                if owner is not None:
                    owner.observations_updated += 1
                    if event_id not in created_events[owner.provider]:
                        updated_events[owner.provider].add(event_id)
            touched_event_ids[event_id] = None
            observation_ms += (time.perf_counter() - obs_started) * 1000
            if owner is not None:
                prov_processing_ms[owner.provider] += (
                    time.perf_counter() - obs_started
                ) * 1000
        tracker.add(
            "structured_observation_persistence", observation_ms,
            received=sum(r.observations_received for r in results),
            processed=obs_accepted + obs_rejected + obs_failed,
            accepted=obs_accepted,
            rejected=obs_rejected,
            failures=obs_failed,
            error_categories=dict(obs_categories),
        )

        # One statistics recompute per touched event, after every article
        # and observation is stored (see touched_event_ids above).
        assessment_started = time.perf_counter()
        for touched_id in touched_event_ids:
            _recompute_event_statistics(conn, touched_id, before_views)
        tracker.add(
            "intelligence_assessment",
            (time.perf_counter() - assessment_started) * 1000,
            processed=len(touched_event_ids),
            accepted=len(touched_event_ids),
        )

        # Assign global real-time sequences inside this transaction,
        # after processing and persistence, so every published
        # sequence refers to a committed row (Phase 5 §2).
        from ..realtime.publisher import assign_sequences

        sequences = assign_sequences(conn, list(touched_event_ids))

        # Per-provider event attribution (Phase 2 §2): each provider is
        # credited only with events its own records created, and with
        # distinct pre-existing events its records updated. Cycle totals
        # below are the sums of these attributions.
        for result in results:
            result.events_created = len(created_events.get(result.provider, ()))
            result.events_updated = len(updated_events.get(result.provider, ()))

    processing_ms = round((time.perf_counter() - processing_started) * 1000, 2)

    # Real-time publication happens strictly after the write
    # transaction commits: clients only ever hear about processed,
    # persisted events, never raw articles (Phase 5 §2). Publication
    # failures are recorded by the publisher and never raised here.
    publication_started = time.perf_counter()
    try:
        from ..database.db import get_connection as _get_connection
        from ..database.queries import select_event as _select_event
        from ..realtime.publisher import publish_event_change

        ordered_ids = sorted(touched_event_ids, key=lambda i: sequences.get(i, 0))
        read_conn = _get_connection()
        try:
            for touched_id in ordered_ids:
                view = _select_event(read_conn, touched_id)
                if view is not None:
                    await publish_event_change(
                        change_kinds.get(touched_id, "updated"),
                        before_views.get(touched_id),
                        view,
                    )
        finally:
            read_conn.close()
    except Exception:  # noqa: BLE001 - publication must never break ingestion
        logger.exception("[REALTIME] publication pass failed")

    publication_ms = round((time.perf_counter() - publication_started) * 1000, 2)

    # Alert evaluation + RAG indexing happen after the write transaction.
    alerts_created = 0
    alerts_started = time.perf_counter()
    try:
        from ..alerts.evaluator import evaluate_all_rules

        alerts_created = evaluate_all_rules()
    except Exception:  # noqa: BLE001 - alerts must never break ingestion
        logger.exception("[ALERTS] evaluation failed")
    alerts_ms = round((time.perf_counter() - alerts_started) * 1000, 2)

    rag_started = time.perf_counter()
    _schedule_rag_indexing()
    tracker.add(
        "realtime_publication", publication_ms,
        processed=len(touched_event_ids), accepted=len(touched_event_ids),
    )
    tracker.add(
        "alert_evaluation", alerts_ms,
        processed=1, accepted=alerts_created,
    )
    tracker.add(
        "rag_indexing", (time.perf_counter() - rag_started) * 1000,
        processed=len(touched_event_ids),
        status="scheduled" if settings.rag_enabled else "not_applicable",
    )

    # Overall totals are sums of provider attributions (Phase 2 §2).
    counters["events_created"] = sum(r.events_created for r in results)
    counters["events_updated"] = sum(r.events_updated for r in results)
    counters["structured_events_created"] = sum(
        r.observations_created for r in results
    )
    counters["structured_events_updated"] = sum(
        r.observations_updated for r in results
    )
    counters["articles_inserted"] = sum(r.articles_created for r in results)
    counters["duplicates_removed"] = sum(r.articles_duplicate for r in results)
    counters["providers_run"] = len(results)
    counters["providers_skipped"] = len(skipped_results)

    stage_snapshot = tracker.snapshot()
    for result in results:
        # Processing outcome is distinguishable from collection outcome:
        # a provider can collect successfully yet partially fail to
        # process, which downgrades its recorded status to degraded.
        succeeded = (
            result.articles_created
            + result.observations_created
            + result.observations_updated
        )
        failures = result.observations_failed
        if result.status in {"unavailable"}:
            result.processing_status = "collection_failed"
        elif result.status in {"not_configured", "disabled"}:
            result.processing_status = "not_run"
        elif failures and succeeded:
            result.processing_status = "partial"
        elif failures:
            result.processing_status = "failed"
        elif result.observations_rejected:
            # Some records were rejected during processing: the batch
            # only partially succeeded even though nothing raised.
            result.processing_status = "partial"
        elif result.records_received == 0:
            result.processing_status = "empty"
        else:
            result.processing_status = "success"
        if failures and result.status == "healthy":
            result.status = DEGRADED
        result.details["run_id"] = run_id
        result.details["processing_status"] = result.processing_status
        result.details["processing_ms"] = round(
            prov_processing_ms.get(result.provider, 0.0), 2
        )
        result.details["stages"] = stage_snapshot
        # Backward-compatible coarse timings (pre-Phase-2 consumers).
        result.details["stages_ms"] = {
            "collect_ms": result.duration_ms,
            "processing_ms": processing_ms,
            "publication_ms": publication_ms,
            "alerts_ms": alerts_ms,
        }

    all_results = results + skipped_results

    # Exactly one run row per provider per cycle, written after counters are set.
    for result in all_results:
        try:
            record_run(result, trigger=trigger)
        except Exception:  # noqa: BLE001 - health persistence must not break ingest
            logger.exception("[PROVIDER] failed to record run for %s", result.provider)

    try:
        from ..intelligence.digest_cache import invalidate_snapshots
        invalidate_snapshots()
    except Exception:  # noqa: BLE001 - cache invalidation cannot fail ingestion
        logger.exception("[CACHE] digest invalidation failed after ingestion")

    # Rebuilt now that event counters and stage timings are final:
    # the earlier snapshot predates the write transaction and would
    # report zero events for every provider.
    per_provider = [result.as_dict() for result in all_results]

    finished = utc_now()
    return {
        **counters,
        "run_id": run_id,
        "trigger": trigger,
        "stages": stage_snapshot,
        "providers_skipped": [r.provider for r in skipped_results],
        "alerts_created": alerts_created,
        "providers": per_provider,
        "started_at": to_utc_iso(started),
        "finished_at": to_utc_iso(finished),
        "duration_ms": round((finished - started).total_seconds() * 1000, 2),
    }


async def ingest_provider(key: str, trigger: str = "manual") -> dict:
    return await ingest(providers=[key], trigger=trigger)
