from datetime import datetime, timezone

from tests.factories import create_shared_alert_rule, authenticated_headers


def _event_and_entity(conn, canonical, aliases, category):
    stamp = datetime.now(timezone.utc).isoformat()
    event_id = conn.execute("INSERT INTO events(title,category,severity,importance_score,occurred_at,last_seen_at,updated_at,created_at) VALUES(?,?,9,90,?,?,?,?)",
                             (canonical + " report", category, stamp, stamp, stamp, stamp)).lastrowid
    entity_id = conn.execute("INSERT INTO entities(name,normalized_name,entity_type) VALUES(?,?, 'ORG')", (canonical, canonical.casefold())).lastrowid
    for alias in aliases:
        conn.execute("INSERT INTO entity_aliases(entity_id,alias,normalized_alias) VALUES(?,?,?)", (entity_id, alias, alias.casefold()))
    conn.execute("INSERT INTO event_entity_mentions(event_id,entity_id) VALUES(?,?)", (event_id, entity_id))
    return event_id


def test_entity_rule_matches_canonical_and_alias_names(client, conn):
    _event_and_entity(conn, "Hamas", ["Islamic Resistance Movement"], "entity_followup")
    create_shared_alert_rule(client, {"name": "Canonical", "category": "entity_followup", "entity": "Hamas"})
    create_shared_alert_rule(client, {"name": "Alias", "category": "entity_followup", "entity": "Islamic Resistance Movement"})
    from app.alerts.evaluator import evaluate_all_rules
    assert evaluate_all_rules(now=datetime.now(timezone.utc)) == 1
    alert = client.get("/api/alerts?limit=10").json()["items"][0]
    assert {item["name"] for item in alert["evidence"]["matched_rules"]} == {"Canonical", "Alias"}


def test_entity_rule_does_not_join_names_from_distinct_entities(client, conn):
    stamp = datetime.now(timezone.utc).isoformat()
    event_id = conn.execute("INSERT INTO events(title,category,severity,importance_score,occurred_at,last_seen_at,updated_at,created_at) VALUES('Saudi Arabia report','entity_join_followup',9,90,?,?,?,?)", (stamp, stamp, stamp, stamp)).lastrowid
    for name in ("Saudi", "Arabia"):
        entity_id = conn.execute("INSERT INTO entities(name,normalized_name,entity_type) VALUES(?,?, 'LOC')", (name, name.casefold())).lastrowid
        conn.execute("INSERT INTO event_entity_mentions(event_id,entity_id) VALUES(?,?)", (event_id, entity_id))
    create_shared_alert_rule(client, {"name": "False combination", "category": "entity_join_followup", "entity": "Saudi Arabia"})
    from app.alerts.evaluator import evaluate_all_rules
    assert evaluate_all_rules(now=datetime.now(timezone.utc)) == 0


def test_alert_rule_api_rejects_unpopulated_region_matching(client):
    response = client.post(
        "/api/alert-rules", json={"name": "Region rule", "region": "Texas"},
        headers=authenticated_headers(client),
    )
    assert response.status_code == 422


def test_migration_removes_unused_alert_recipient_suppressions(conn):
    assert conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='alert_recipient_suppressions'").fetchone() is None


def test_convergence_alert_does_not_become_normal_rule_escalation(client, conn):
    now = datetime.now(timezone.utc)
    stamp = now.isoformat()
    event_id = conn.execute("INSERT INTO events(title,category,severity,importance_score,event_state,occurred_at,last_seen_at,updated_at,created_at) VALUES('Shared signal','source_type_followup',8,90,'escalating',?,?,?,?)", (stamp, stamp, stamp, stamp)).lastrowid
    conn.execute("INSERT INTO alerts(rule_id,event_id,triggered_at,status,severity,title,evidence,peak_severity) VALUES(NULL,?,?,'new',9,'Spatial convergence','{}',9)", (event_id, stamp))
    create_shared_alert_rule(client, {"name": "Normal event rule", "category": "source_type_followup"})
    from app.alerts.evaluator import evaluate_all_rules
    assert evaluate_all_rules(now=now) == 1
    rows = conn.execute("SELECT rule_id,title FROM alerts WHERE event_id=?", (event_id,)).fetchall()
    assert any(row["rule_id"] is not None for row in rows)
    assert conn.execute("SELECT COUNT(*) FROM alert_updates WHERE event_state='escalating' AND trigger='event_state_worsened'").fetchone()[0] == 0
