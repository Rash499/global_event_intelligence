"""Regression coverage for alert-list response details and bounded SQL work."""

from datetime import datetime, timedelta, timezone
import importlib
import time


def _seed_listing_alerts(conn, count=30):
    stamp = datetime.now(timezone.utc)
    shared_rule_a = conn.execute("INSERT INTO alert_rules(name,enabled) VALUES('Listing A',1)").lastrowid
    shared_rule_b = conn.execute("INSERT INTO alert_rules(name,enabled) VALUES('Listing B',1)").lastrowid
    alert_ids = []
    for index in range(count):
        event_id = conn.execute(
            "INSERT INTO events(title,category,country_code,severity) VALUES(?,?,?,?)",
            (f"Batch incident {index}", "batch_test", "LK", 8),
        ).lastrowid
        alert_id = conn.execute(
            """INSERT INTO alerts(rule_id,event_id,triggered_at,status,severity,title,evidence)
               VALUES(?,?,?,'new',8,?,'{broken-json')""",
            (shared_rule_a, event_id, stamp.isoformat(), f"Batch alert {index}"),
        ).lastrowid
        alert_ids.append(alert_id)
        conn.execute(
            "INSERT INTO alert_rule_matches(alert_id,rule_id,matched_at) VALUES(?,?,?)",
            (alert_id, shared_rule_b, stamp.isoformat()),
        )
        # Deliberately insert out of event-time order; the API sorts by
        # occurred_at and then update id, not insertion order alone.
        for offset, evidence in ((1, "{malformed"), (0, '{"ok":true}')):
            conn.execute(
                """INSERT INTO alert_updates(alert_id,occurred_at,trigger,evidence)
                   VALUES(?,?,?,?)""",
                (alert_id, (stamp + timedelta(minutes=offset)).isoformat(), "test", evidence),
            )
        # The newest URL is non-HTTP. Since the previous endpoint applied
        # LIMIT 10 before URL validation, only the next nine valid links show.
        for offset in range(11):
            url = f"javascript:bad-{index}" if offset == 0 else f"https://example.org/{index}/{offset}"
            conn.execute(
                "INSERT INTO articles(title,url,source,published_at) VALUES(?,?,?,?)",
                (
                    f"Source {index}-{offset}",
                    url,
                    "Fixture",
                    (stamp + timedelta(minutes=10 - offset)).isoformat(),
                ),
            )
            article_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
            conn.execute(
                "INSERT INTO event_articles(event_id,article_id) VALUES(?,?)", (event_id, article_id)
            )
    return alert_ids, shared_rule_a, shared_rule_b


def test_alert_listing_details_and_sql_count_are_batched(client, conn, monkeypatch):
    _alert_ids, rule_a, _rule_b = _seed_listing_alerts(conn)
    listing = importlib.import_module("app.api.intelligence.alerts.listing")
    original_get_connection = listing.get_connection
    query_count = [0]

    def traced_connection():
        db = original_get_connection()
        db.set_trace_callback(lambda _statement: query_count.__setitem__(0, query_count[0] + 1))
        return db

    monkeypatch.setattr(listing, "get_connection", traced_connection)
    profiles = []
    responses = {}
    for page_size in (0, 1, 10, 30):
        query_count[0] = 0
        url = (
            "/api/alerts?category=missing"
            if page_size == 0
            else f"/api/alerts?limit={page_size}&category=batch_test"
        )
        started = time.perf_counter()
        response = client.get(url)
        elapsed_ms = (time.perf_counter() - started) * 1000
        assert response.status_code == 200
        body = response.json()
        responses[page_size] = body
        profiles.append((page_size, query_count[0], round(elapsed_ms, 2), len(body["items"])))
    print(f"ALERT_LIST_SQL_PROFILE {profiles}")

    assert [(size, queries) for size, queries, _elapsed, _rows in profiles] == [
        (0, 2),
        (1, 5),
        (10, 5),
        (30, 5),
    ]
    assert [row_count for _size, _queries, _elapsed, row_count in profiles] == [0, 1, 10, 30]
    assert responses[0]["items"] == []
    page = responses[1]["items"][0]
    assert [item["name"] for item in page["matched_rules"]] == ["Listing A", "Listing B"]
    assert [item["trigger"] for item in page["updates"]] == ["test", "test"]
    assert set(page["updates"][0]) == {
        "id",
        "occurred_at",
        "severity",
        "event_state",
        "country_code",
        "trigger",
        "evidence",
    }
    assert page["updates"][0]["evidence"] == {"ok": True}
    assert page["updates"][1]["evidence"] == {}
    assert len(page["source_links"]) == 9
    assert all(link["url"].startswith("https://") for link in page["source_links"])
    assert all(set(link) == {"title", "url", "publisher"} for link in page["source_links"])
    orphan_id = conn.execute(
        "INSERT INTO alerts(rule_id,event_id,triggered_at,status,title,evidence) VALUES(?,999999,?,'new','Orphan','[]')",
        (rule_a, datetime.now(timezone.utc).isoformat()),
    ).lastrowid
    orphan = next(
        item for item in client.get("/api/alerts?limit=300").json()["items"] if item["id"] == orphan_id
    )
    assert orphan["matched_rules"] == [{"id": rule_a, "name": "Listing A"}]
    assert orphan["updates"] == []
    assert orphan["source_links"] == []


def test_alert_listing_preserves_combined_filter_and_cursor_semantics(client, conn):
    alert_ids, rule_a, _rule_b = _seed_listing_alerts(conn, count=4)
    # Give the first (newest ID) alert distinctive status/severity; filters
    # are intentionally combined as the public API currently allows.
    conn.execute("UPDATE alerts SET status='acknowledged',severity=9 WHERE id=?", (alert_ids[-1],))
    params = {
        "status": "acknowledged",
        "severity": "critical",
        "country": "lk",
        "category": "batch_test",
        "rule_id": rule_a,
        "since": (datetime.now(timezone.utc) - timedelta(days=1)).isoformat(),
        "until": (datetime.now(timezone.utc) + timedelta(days=1)).isoformat(),
        "q": "Batch alert",
        "limit": 1,
    }
    result = client.get("/api/alerts", params=params).json()
    assert len(result["items"]) == 1
    assert result["items"][0]["id"] == alert_ids[-1]
    cursor = result["next_cursor"]
    assert cursor == str(alert_ids[-1])  # cursor remains present when a full page is returned
    next_page = client.get("/api/alerts", params={**params, "cursor": cursor}).json()
    assert next_page["items"] == []
    assert client.get("/api/alerts", params={"category": "no-such-category"}).json()["items"] == []
