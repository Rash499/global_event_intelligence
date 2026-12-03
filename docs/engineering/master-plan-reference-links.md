# Master Plan — Reference Links & Image-Link Inventory (checked)

The two research PDFs hide most references in **link annotations**, not
in extractable text. Inventory (extracted programmatically, 2026-12-03):

- Big report (58 pp.): **85 link annotations** — 39 unique named
  reference links + **35 image links** on `images.openai.com`
  (opaque CDN URLs; the *names below are their in-PDF captions*) +
  duplicates. **0 embedded image files.**
- Blueprint (14 pp.): 27 named reference links (data/standards below).

Rule for this project: **never hotlink the OpenAI CDN image URLs**
(they are opaque, unsigned-purpose `?purpose=inline` links with no
stability guarantee). They are research screenshots; cite the named
source instead. Product names were verified against official sites.

## Named product references in the PDFs (official links, verified)

| Name (as captioned in the PDF) | Official link | Pattern worth learning (not copying) |
|---|---|---|
| World Monitor Blog \| Real-Time Intelligence, OSINT, Geopolitics & Markets | https://www.worldmonitor.app/blog/posts/what-is-worldmonitor-real-time-global-intelligence/ | Map-first live dashboard; many signals converging on one map; country briefs; convergence → "something that matters" |
| C3 AI Intelligence Analysis | https://c3.ai/products/c3-ai-intelligence-analysis/ | Link-analysis graph of entities/relationships; case building; anomaly/threat alerts with recommended actions |
| Global Eye: OSINT Analysis Software, Social Monitoring \| Sintelix | https://sintelix.com/solutions/global-eye/ | News+social entity extraction into a knowledge graph; event/entity/link identification; source-credibility analysis; real-time alerts |

Also captioned in the big report: *World Monitor — Free Real-Time
Global Intelligence Dashboard*, network-graph/Quantifind portfolio
(jareds.myportfolio.com), Meedan/Syrian Archive OSINT investigation
(medium.com/meedan-updates), Tookitaki investigators' command center,
Cerebro Dynamic, ACLED early-warning (LinkedIn), EyesPro
(abdallahjawadk-code.github.io/eyespro).

## The governing product example (big report, Feature 1)

> Demonstrations in a city · transport disruptions in the same region ·
> government emergency announcements · demonstrations in nearby cities ·
> internet-connectivity disruptions · police deployments —
> **instead of showing six unrelated events, the system should
> identify a potentially connected developing situation.**

This is the Phase 2 (Situation Intelligence) design north star, and it
constrains Phase 1: evaluation pairs/clusters must distinguish
*same event* (merge), *related events in one situation* (link, never
merge), and *independent events* (no link).

## Data-source & standards links carried in the PDFs (for Phases 5–7, 14)

GDELT (gdeltproject.org), ACLED (acleddata.com + codebook/API docs),
UCDP (ucdp.uu.se + API docs), GDACS (+ API swagger), HDX/HDX HAPI
(data.humdata.org, hapi.humdata.org, hdx-hapi.readthedocs.io),
ReliefWeb API (apidoc.reliefweb.int), UNHCR refugee data API
(refugeedata.unhcr.org), Copernicus EMS mapping
(mapping.emergency.copernicus.eu), NASA FIRMS
(firms.modaps.eosdis.nasa.gov), WHO Disease Outbreak News,
World Bank Open Data/API, IMF Data/API, WMO CAP,
Bellingcat toolkit (bellingcat.gitbook.io/toolkit),
Verification Handbook (verificationhandbook.com),
RFC 7946 GeoJSON, OGC API Features / GeoPackage (ogc.org),
W3C PROV (w3.org/TR/prov-overview), FIRST TLP (first.org/tlp).

Full raw annotation list: re-extract with
`pypdf` page `/Annots` → `/A` → `/URI` from the two PDFs in the
project uploads; counts above are the checksum to verify against.
