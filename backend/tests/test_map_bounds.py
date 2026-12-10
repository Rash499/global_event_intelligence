"""Viewport bounds for /api/map/events (frontend performance Phase 1)."""
from datetime import datetime, timezone

# Factory PLACES cycle includes Japan (35.7, 139.7), Sri Lanka (7.9, 80.8),
# Kenya (1.3, 36.8), Brazil (-14.2, -51.9), UK (54.7, -3.4) etc. Insert
# directly for exact control of coordinates instead.


def located(conn, title, lat, lng, **overrides):
    # Keep rows inside the endpoint's default 7-day window regardless of
    # the calendar date on which this test suite runs.
    timestamp = datetime.now(timezone.utc).isoformat()
    fields = {
        "title": title, "summary": "", "category": "conflict_security",
        "country": "X", "country_code": "JP", "latitude": lat, "longitude": lng,
        "location_precision": "exact", "severity": 5.0, "confidence": 0.5,
        "importance": 5, "occurred_at": timestamp,
        "event_time": timestamp, "created_at": timestamp,
    }
    fields.update(overrides)
    names = ",".join(fields)
    cursor = conn.execute(
        f"INSERT INTO events ({names}) VALUES ({','.join('?' * len(fields))})",
        tuple(fields.values()),
    )
    return cursor.lastrowid


def get(client, **params):
    query = {"days": 7, **params}
    return client.get("/api/map/events", params=query)


def test_bounds_filter_to_viewport(client, conn):
    tokyo = located(conn, "Tokyo event", 35.7, 139.7)
    located(conn, "Sydney event", -33.9, 151.2)
    body = get(client, north=40, south=30, west=135, east=145).json()
    assert [item["id"] for item in body["items"]] == [tokyo]
    assert body["bounds"] == {"north": 40.0, "south": 30.0, "east": 145.0, "west": 135.0}


def test_bounds_crossing_antimeridian(client, conn):
    fiji = located(conn, "Fiji event", -17.8, 178.4)
    samoa = located(conn, "Samoa event", -13.8, -171.7)
    located(conn, "Tokyo event", 35.7, 139.7)
    body = get(client, north=0, south=-30, west=170, east=-170).json()
    assert {item["id"] for item in body["items"]} == {fiji, samoa}


def test_bounds_validation(client, conn):
    assert get(client, north=40).status_code == 422  # partial bounds
    assert get(client, north=10, south=20, west=0, east=10).status_code == 422  # inverted lat
    assert get(client, north=120, south=0, west=0, east=10).status_code == 422  # out of range
    assert get(client, north=40, south=30, west=0, east=190).status_code == 422


def test_bounds_compose_with_other_filters(client, conn):
    located(conn, "Tokyo protest", 35.7, 139.7, category="protest_unrest")
    located(conn, "Tokyo quake", 35.6, 139.6, category="natural_disaster")
    body = get(client, north=40, south=30, west=135, east=145,
               categories="natural_disaster").json()
    assert [item["title"] for item in body["items"]] == ["Tokyo quake"]
    # Without bounds the response shape is unchanged (bounds: null).
    plain = get(client).json()
    assert plain["bounds"] is None
    assert len(plain["items"]) == 2
