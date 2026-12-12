import csv
import io
import re
from datetime import date
from html import escape

import pytest

from app.reports.export import EVENT_FIELDS, report_to_csv, report_to_html


def _report(url="https://news.example.test/story", title="A source"):
    return {
        "title": "Weekly report",
        "generated_at": "2026-12-12T08:00:00Z",
        "reporting_period": {"start": "2026-12-01", "end": "2026-12-12"},
        "executive_summary": "Summary",
        "key_developments": [],
        "all_events": [],
        "sources": [{"publisher": "Publisher", "title": title, "url": url}],
        "coverage": {},
        "methodology": "Stored records",
        "contradictions_and_uncertainty": [],
    }


@pytest.mark.parametrize("url", [
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "https:///missing-host",
    "https://example.test:invalid/path",
    "https://%zz/path",
    "https://example.test/%zz",
    "//example.test/path",
    "/relative/path",
    "",
    " https://example.test/space in path ",
    "https://example.test\\@evil.test/path",
])
def test_html_export_renders_invalid_source_urls_as_plain_text(url):
    html = report_to_html(_report(url=url))
    assert "<a " not in html
    if url:
        assert escape(url) in html


@pytest.mark.parametrize("url", [
    "http://news.example.test/story",
    "HTTPS://news.example.test/story?q=one&other=\"two\"",
])
def test_html_export_keeps_valid_http_source_links_and_escapes_attributes(url):
    html = report_to_html(_report(url=url, title="A <source> & \"title\""))
    assert "<a href=\"" in html
    assert "&lt;source&gt; &amp; &quot;title&quot;" in html
    hrefs = re.findall(r'<a href="([^"]*)"', html)
    assert len(hrefs) == 1
    assert hrefs[0].startswith(("http://", "https://"))
    assert "&amp;" in hrefs[0] if "&" in url else True
    assert "<source>" not in html


def test_html_export_escapes_untrusted_report_text_and_plain_url():
    html = report_to_html(_report(url="javascript:alert('&')", title="<img src=x onerror=alert(1)>"))
    assert "<img src=x" not in html
    assert "&lt;img src=x onerror=alert(1)&gt;" in html
    assert "javascript:alert(&#x27;&amp;&#x27;)" in html
    assert "<a " not in html


def test_csv_export_sanitizes_untrusted_strings_and_preserves_typed_values():
    report = _report()
    report.update({
        "title": "=HYPERLINK(\"https://bad\")",
        "generated_at": "2026-12-12T08:00:00Z",
        "methodology": "\t@SUM(1,1)",
        "contradictions_and_uncertainty": ["\x00+cmd|' /C calc'!A0"],
        "all_events": [{
            "id": 17,
            "title": "=1+1",
            "category": "+cmd",
            "subcategory": "-cmd",
            "country": "@SUM(A1:A2)",
            "country_code": "  =1+1",
            "location_precision": "\t+1+1",
            "latitude": -12.5,
            "longitude": 44.25,
            "severity": -2,
            "severity_label": "Normal text",
            "confidence": 0.5,
            "priority_label": "",
            "event_state": None,
            "corroboration_level": "preliminary",
            "independent_source_count": 2,
            "occurred_at": "2026-12-12T08:00:00Z",
        }],
        "sources": [{
            "publisher": "=Publisher",
            "publisher_domain": "normal.example",
            "title": "+Source title",
            "url": "https://news.example/story",
            "published_at": "2026-12-12T08:00:00Z",
            "reporting_type": "@wire",
            "event_id": 17,
        }],
    })

    output = report_to_csv(report)
    parsed = list(csv.reader(io.StringIO(output)))
    assert parsed[0] == ["report_title", "'=HYPERLINK(\"https://bad\")"]
    assert parsed[1] == ["generated_at", "2026-12-12T08:00:00Z"]
    event_header_index = parsed.index([header for _, header in EVENT_FIELDS])
    event = parsed[event_header_index + 1]
    assert event[:7] == ["17", "'=1+1", "'+cmd", "'-cmd", "'@SUM(A1:A2)", "'  =1+1", "'\t+1+1"]
    assert event[7:10] == ["-12.5", "44.25", "-2"]
    assert event[10] == "Normal text"
    assert event[16] == "2026-12-12T08:00:00Z"
    assert parsed[-2] == ["methodology", "'\t@SUM(1,1)"]
    assert parsed[-1] == ["limitation", "'\x00+cmd|' /C calc'!A0"]
    source_row = parsed[parsed.index(["publisher", "publisher_domain", "title", "url", "published_at", "reporting_type", "event_id"]) + 1]
    assert source_row == ["'=Publisher", "normal.example", "'+Source title", "https://news.example/story", "2026-12-12T08:00:00Z", "'@wire", "17"]


def test_csv_formula_check_preserves_empty_null_and_typed_date_values():
    # Strings get protected; actual numeric and date objects keep csv.writer's
    # ordinary representation, including negative and decimal values.
    report = _report()
    report["all_events"] = [{
        "id": 1, "title": "Normal text", "latitude": -1, "longitude": 1.25,
        "occurred_at": date(2026, 12, 12), "confidence": None,
    }]
    rows = list(csv.reader(io.StringIO(report_to_csv(report))))
    header = [header for _, header in EVENT_FIELDS]
    event = rows[rows.index(header) + 1]
    assert event[1] == "Normal text"
    assert event[7:9] == ["-1", "1.25"]
    assert event[11] == ""
    assert event[16] == "2026-12-12"
