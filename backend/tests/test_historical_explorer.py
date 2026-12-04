"""Historical Event Explorer API tests (brief Phase 1/16.1).

Covers occurrence-timestamp semantics, boundary handling, combined
filters, search, sorting, pagination and statistics synchronization
against the real migrated schema.
"""
from tests.factories import insert_event

START = "2026-11-30T00:00:00Z"
END = "2026-12-03T00:00:00Z"


def explore(client, **params):
    query = {"start": START, "end": END, **params}
    return client.get("/api/intelligence/explore", params=query)


def raw_event(conn, title, occurred_at, *, created_at="2026-12-02T00:00:00Z",
              event_time=None, **fields):
    columns = {
        "title": title, "summary": fields.pop("summary", ""),
        "category": fields.pop("category", "conflict_security"),
        "country": fields.pop("country", "Sri Lanka"),
        "country_code": fields.pop("country_code", "LK"),
        "importance": fields.pop("importance", 5),
        "confidence": fields.pop("confidence", 0.5),
        "article_count": fields.pop("article_count", 1),
        "occurred_at": occurred_at, "event_time": event_time,
        "created_at": created_at, "updated_at": fields.pop("updated_at", created_at),
    }
    columns.update(fields)
    names = ",".join(columns)
    marks = ",".join("?" * len(columns))
    cursor = conn.execute(
        f"INSERT INTO events ({names}) VALUES ({marks})", tuple(columns.values())
    )
    return cursor.lastrowid


def test_range_uses_occurrence_time_not_ingestion_time(client, conn):
    in_window = raw_event(conn, "Occurred in window", "2026-12-01T10:00:00Z")
    # Occurred before the window but only ingested inside it: a
    # created_at fallback would wrongly include this event.
    raw_event(conn, "Old event ingested recently", "2026-11-01T10:00:00Z",
              created_at="2026-12-01T10:00:00Z")
    # No occurrence time at all: excluded, and reported in data_quality.
    raw_event(conn, "No occurrence timestamp", None)

    response = explore(client)
    assert response.status_code == 200
    body = response.json()
    assert [item["id"] for item in body["items"]] == [in_window]
    assert body["data_quality"]["events_without_occurrence_time"] == 1


def test_range_boundaries_start_inclusive_end_exclusive(client, conn):
    raw_event(conn, "At start", START)
    raw_event(conn, "At end", END)
    raw_event(conn, "Just before start", "2026-11-29T23:59:59Z")
    body = explore(client).json()
    assert [item["title"] for item in body["items"]] == ["At start"]


def test_invalid_inputs_are_rejected(client, conn):
    assert explore(client, start=END, end=START).status_code == 422
    assert explore(client, start="not-a-date").status_code == 422
    assert explore(client, sort="title; DROP TABLE events").status_code == 422
    assert explore(client, direction="sideways").status_code == 422
    assert explore(client, countries="LKA").status_code == 422
    assert explore(client, regions="Atlantis").status_code == 422
    assert explore(client, actors="not-an-int").status_code == 422
    assert explore(client, min_confidence=2).status_code == 422
    assert explore(client, page_size=500).status_code == 422


def test_combined_filters_all_apply(client, conn):
    keep = raw_event(conn, "Harbour protest grows", "2026-12-01T09:00:00Z",
                     category="protest_unrest", importance=9)
    raw_event(conn, "Harbour protest small", "2026-12-01T10:00:00Z",
              category="protest_unrest", importance=3)
    raw_event(conn, "Harbour storm damage", "2026-12-01T11:00:00Z",
              category="natural_disaster", importance=9)
    raw_event(conn, "Harbour protest abroad", "2026-12-01T12:00:00Z",
              category="protest_unrest", importance=9,
              country="India", country_code="IN")

    body = explore(client, search="harbour", countries="LK",
                   categories="protest_unrest", min_importance=5).json()
    assert [item["id"] for item in body["items"]] == [keep]
    assert body["total"] == 1
    assert body["statistics"]["summary"]["events"] == 1


def test_search_matches_actor_and_article_title(client, conn):
    event_id = raw_event(conn, "Port workers strike", "2026-12-01T09:00:00Z")
    conn.execute("INSERT INTO entities (id, name, entity_type, normalized_name) VALUES (5, 'Dock Workers Union', 'organization', 'dock workers union')")
    conn.execute("INSERT INTO event_entity_mentions (event_id, entity_id) VALUES (?, 5)", (event_id,))
    article = conn.execute(
        "INSERT INTO articles (title, url, source, published_at) VALUES ('Union ballot announced', 'https://wire.example/1', 'Wire Service', '2026-12-01T10:00:00Z')"
    )
    conn.execute("INSERT INTO event_articles (event_id, article_id) VALUES (?, ?)",
                 (event_id, article.lastrowid))

    assert explore(client, search="dock workers").json()["total"] == 1
    assert explore(client, search="BALLOT").json()["total"] == 1  # case-insensitive
    assert explore(client, search="  ballot  ").json()["total"] == 1  # trimmed
    assert explore(client, actors="5").json()["total"] == 1
    assert explore(client, sources="Wire Service").json()["total"] == 1
    assert explore(client, sources="Other Outlet").json()["total"] == 0
    item = explore(client).json()["items"][0]
    assert item["sources"] == ["Wire Service"]


def test_confidence_filter_excludes_unscored_events(client, conn):
    raw_event(conn, "Scored", "2026-12-01T09:00:00Z", confidence=0.9)
    raw_event(conn, "Unscored", "2026-12-01T10:00:00Z", confidence=None)
    raw_event(conn, "Low", "2026-12-01T11:00:00Z", confidence=0.2)

    body = explore(client, min_confidence=0.5).json()
    assert [item["title"] for item in body["items"]] == ["Scored"]

    unfiltered = explore(client).json()
    summary = unfiltered["statistics"]["summary"]
    assert summary["confidence_coverage"] == round(2 / 3, 3)
    assert abs(summary["average_confidence"] - 0.55) < 1e-9


def test_sorting_modes_and_missing_value_handling(client, conn):
    raw_event(conn, "Low importance", "2026-12-01T09:00:00Z", importance=2,
              confidence=None, article_count=9, updated_at="2026-12-01T00:00:00Z")
    raw_event(conn, "High importance", "2026-12-02T09:00:00Z", importance=9,
              confidence=0.4, article_count=2, updated_at="2026-12-02T12:00:00Z")

    def titles(**params):
        return [i["title"] for i in explore(client, **params).json()["items"]]

    assert titles(sort="importance") == ["High importance", "Low importance"]
    assert titles(sort="importance", direction="asc") == ["Low importance", "High importance"]
    # Missing confidence sorts last even descending — never as zero.
    assert titles(sort="confidence") == ["High importance", "Low importance"]
    assert titles(sort="reporting_volume") == ["Low importance", "High importance"]
    assert titles(sort="recently_updated") == ["High importance", "Low importance"]
    assert titles(sort="event_date") == ["High importance", "Low importance"]


def test_pagination_is_stable_and_counted(client, conn):
    for index in range(7):
        insert_event(conn, index, hours_ago=1)
    conn.execute("UPDATE events SET occurred_at = '2026-12-01T10:00:00Z'")
    conn.commit()

    page1 = explore(client, page=1, page_size=3).json()
    page2 = explore(client, page=2, page_size=3).json()
    page3 = explore(client, page=3, page_size=3).json()
    assert page1["total"] == 7 and page1["total_pages"] == 3
    ids = [i["id"] for i in page1["items"] + page2["items"] + page3["items"]]
    assert len(ids) == 7 and len(set(ids)) == 7


def test_statistics_trend_and_facets_share_the_filter_scope(client, conn):
    raw_event(conn, "Asia one", "2026-12-01T09:00:00Z", article_count=3)
    raw_event(conn, "Asia two", "2026-12-02T09:00:00Z", article_count=4,
              category="natural_disaster")
    raw_event(conn, "Europe one", "2026-12-02T10:00:00Z",
              country="United Kingdom", country_code="GB")

    body = explore(client, regions="Asia").json()
    assert body["total"] == 2
    assert body["statistics"]["summary"]["events"] == 2
    assert body["statistics"]["summary"]["articles"] == 7
    assert sum(row["events"] for row in body["trend"]) == 2
    categories = {row["category"]: row["count"] for row in body["facets"]["categories"]}
    assert categories == {"conflict_security": 1, "natural_disaster": 1}
    # The country facet is not narrowed by the region selection itself.
    facet_codes = {row["code"] for row in body["facets"]["countries"]}
    assert facet_codes == {"LK", "GB"}


def test_empty_result_is_a_valid_response(client, conn):
    body = explore(client, search="nothing matches this").json()
    assert body["total"] == 0 and body["items"] == []
    assert body["statistics"]["summary"]["events"] == 0
    assert body["statistics"]["summary"]["average_confidence"] is None


def test_search_matches_article_descriptions_without_duplicates(client, conn):
    event_id = raw_event(conn, "Rail services suspended", "2026-12-01T09:00:00Z",
                         importance=7)
    # Two articles whose descriptions both match: the event must still
    # appear exactly once (EXISTS, not JOIN).
    for index, url in enumerate(("https://a.example/1", "https://b.example/2")):
        article = conn.execute(
            "INSERT INTO articles (title, url, source, published_at, description)"
            " VALUES (?, ?, 'Wire', '2026-12-01T10:00:00Z', ?)",
            (f"Update {index}", url, "Crews inspect the submerged rail yard overnight."),
        )
        conn.execute("INSERT INTO event_articles (event_id, article_id) VALUES (?, ?)",
                     (event_id, article.lastrowid))

    body = explore(client, search="submerged rail").json()
    assert body["total"] == 1
    assert [item["id"] for item in body["items"]] == [event_id]
    # Case-insensitive and combined with the other filters.
    assert explore(client, search="SUBMERGED RAIL", min_importance=5).json()["total"] == 1
    assert explore(client, search="submerged rail", min_importance=9).json()["total"] == 0
    assert explore(client, search="submerged rail",
                   categories="natural_disaster").json()["total"] == 0


def test_summary_includes_canonical_severity_bands(client, conn):
    severities = [9.0, 8.5, 7.0, 5.0, 3.0, 1.0]
    for index, severity in enumerate(severities):
        raw_event(conn, f"Band {index}", "2026-12-01T10:00:00Z", severity=severity)
    unassessed = raw_event(conn, "Unassessed band", "2026-12-01T11:00:00Z", severity=5.0)
    conn.execute("UPDATE events SET severity = NULL WHERE id = ?", (unassessed,))
    conn.commit()
    body = explore(client).json()
    bands = body["statistics"]["summary"]["severity_bands"]
    assert bands == {
        "critical": 2, "high": 1, "moderate": 1,
        "low": 1, "minimal": 1, "unassessed": 1,
    }
    # Bands account for every event in the window exactly once.
    assert sum(bands.values()) == body["statistics"]["summary"]["events"]
