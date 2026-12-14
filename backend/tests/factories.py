"""Reusable synthetic-data factories for backend tests.

Deterministic, offline fixtures: no live providers, no network, no
production database (callers pass the isolated ``conn`` fixture).
Existing test files keep their local seeding helpers; new tests
should build on these factories so scenarios stay comparable.

The category/country spread mirrors the platform taxonomy and world
regions (Asia, Europe, North America, South America, Africa, Middle
East, Oceania), including events with exact coordinates, country-only
precision, and missing geography — the three cases the pipeline must
handle honestly.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import uuid

# (category, subcategory) pairs drawn from the platform taxonomy.
CATEGORIES = [
    ("natural_disaster", "earthquake"),
    ("natural_disaster", "flood"),
    ("conflict_security", "armed_conflict"),
    ("protest_unrest", "riot"),
    ("political_development", "legislative_development"),
    ("economic", "market_volatility"),
    ("health", "disease_outbreak"),
    ("environment", "wildfire"),
    ("technology", "cyber_incident"),
    ("science", "space_launch"),
]

# (country, ISO code, latitude, longitude) across world regions.
PLACES = [
    ("Japan", "JP", 35.68, 139.69),          # Asia
    ("Sri Lanka", "LK", 6.93, 79.86),        # Asia
    ("Germany", "DE", 52.52, 13.40),         # Europe
    ("United States", "US", 38.90, -77.04),  # North America
    ("Brazil", "BR", -15.79, -47.88),        # South America
    ("Kenya", "KE", -1.29, 36.82),           # Africa
    ("Egypt", "EG", 30.04, 31.24),           # Middle East
    ("Australia", "AU", -33.87, 151.21),     # Oceania
]

_EVENT_COLUMNS = (
    "title, summary, category, subcategory, country, country_code, "
    "latitude, longitude, location_precision, severity, severity_label, "
    "confidence, priority_score, priority_label, importance, event_state, "
    "occurred_at, event_time, first_seen_at, last_seen_at, created_at"
)


def _iso(hours_ago: float) -> str:
    moment = datetime.now(timezone.utc) - timedelta(hours=hours_ago)
    return moment.isoformat().replace("+00:00", "Z")


def event_values(
    index: int = 0,
    *,
    located: bool = True,
    hours_ago: float = 2.0,
    **overrides,
) -> tuple:
    """One INSERT-ready events row, cycled deterministically.

    ``located=False`` produces a country-precision event with no
    coordinates (must never be plotted as an incident location).
    """
    category, subcategory = CATEGORIES[index % len(CATEGORIES)]
    country, code, lat, lon = PLACES[index % len(PLACES)]
    severity = overrides.pop("severity", 3.0 + (index % 7))
    values = {
        "title": f"Synthetic event {index}: {subcategory.replace('_', ' ')} in {country}",
        "summary": f"Deterministic test event number {index}.",
        "category": category,
        "subcategory": subcategory,
        "country": country,
        "country_code": code,
        "latitude": lat if located else None,
        "longitude": lon if located else None,
        "location_precision": "exact" if located else "country",
        "severity": severity,
        "severity_label": "high" if severity >= 6.5 else "moderate",
        "confidence": 0.5 + (index % 5) * 0.1,
        "priority_score": severity,
        "priority_label": "elevated",
        "importance": round(severity),
        "event_state": "ongoing",
        "occurred_at": _iso(hours_ago),
    }
    values.update(overrides)
    stamp = values["occurred_at"]
    return (
        values["title"], values["summary"], values["category"],
        values["subcategory"], values["country"], values["country_code"],
        values["latitude"], values["longitude"],
        values["location_precision"], values["severity"],
        values["severity_label"], values["confidence"],
        values["priority_score"], values["priority_label"],
        values["importance"], values["event_state"],
        stamp, stamp, stamp, stamp, stamp,
    )


def insert_event(conn, index: int = 0, **kwargs) -> int:
    """Insert one synthetic event and return its id."""
    cursor = conn.execute(
        f"INSERT INTO events ({_EVENT_COLUMNS}) "
        f"VALUES ({','.join('?' * 21)})",
        event_values(index, **kwargs),
    )
    return cursor.lastrowid


def insert_events(conn, count: int, *, located_ratio: float = 0.8) -> list[int]:
    """Bulk-insert ``count`` deterministic events; returns their ids.

    Roughly ``located_ratio`` get exact coordinates; the rest are
    country-precision, matching real collection mixes.
    """
    rows = [
        event_values(i, located=(i % 10) < round(located_ratio * 10),
                     hours_ago=1.0 + (i % 48))
        for i in range(count)
    ]
    conn.executemany(
        f"INSERT INTO events ({_EVENT_COLUMNS}) "
        f"VALUES ({','.join('?' * 21)})",
        rows,
    )
    return [row[0] for row in conn.execute(
        "SELECT id FROM events ORDER BY id DESC LIMIT ?", (count,)
    ).fetchall()][::-1]


def authenticated_headers(client, *, admin: bool = False) -> dict[str, str]:
    """Create a disposable account (optionally admin) for API tests."""
    from app.database.db import get_connection

    email = f"test-{uuid.uuid4().hex}@example.com"
    response = client.post(
        "/api/auth/register",
        json={"email": email, "password": "password123", "display_name": "Test User"},
    )
    assert response.status_code == 201
    if admin:
        conn = get_connection()
        try:
            conn.execute("UPDATE users SET role='admin' WHERE email=?", (email,))
            conn.commit()
        finally:
            conn.close()
        login = client.post(
            "/api/auth/login", json={"email": email, "password": "password123"}
        )
        assert login.status_code == 200
        response = login
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def admin_headers_for_test(client) -> dict[str, str]:
    """Return one reusable synthetic admin session for the current test."""
    headers = getattr(client, "_test_admin_headers", None)
    if headers is None:
        headers = authenticated_headers(client, admin=True)
        client._test_admin_headers = headers
    return headers


def create_shared_alert_rule(client, payload: dict):
    """Create a global rule as a synthetic admin for evaluator/API tests."""
    headers = admin_headers_for_test(client)
    response = client.post("/api/alert-rules?shared=true", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response
