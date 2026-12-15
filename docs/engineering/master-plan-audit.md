# Master Plan — Repository Audit & Implementation Plan

Companion to the *Global Event Intelligence — Deep Research & Project
Enhancement Report* (58 pp.) and `global_event_intelligence_deep_research_report.pdf`
(14 pp.). Both PDFs were read in full for this audit; they contain no
embedded images or image links — their map-workspace concept (list /
map / context panel / bottom timeline) matches the shipped workspace.
This document records what already exists, what is partial, and what is
genuinely new, so phases build on the codebase instead of duplicating it.

Produced per §22 of the master plan: **audit first, Phase 1 only after**.

## 1. Current implementation inventory

| Area | State | Evidence |
|---|---|---|
| Ingestion (16 providers, canonical pipeline, per-provider coordination, stage observability) | ✅ Exists | `app/ingestion/`, PRs #64/#65 |
| Evaluation framework (versioned datasets, dev/holdout split, classification + confusion matrix, dedup pairs, pairwise clustering, geography, importance, calibration, source scenarios, baseline regression gate in CI) | ✅ Exists, small data | `app/evaluation/`, `evaluation/datasets` (dev 24, holdout 8) |
| Deduplication (exact/near/same-event, explainable multi-signal matcher with per-signal evidence) | ✅ Exists | `intelligence/deduplication.py`, `clustering.py:compare_events` |
| Clustering (same/related/similar/independent typing) | ✅ Exists, no analyst merge/split UI | `intelligence/clustering.py` |
| Geolocation (country/city resolution, `location_precision` incl. `country`/`unknown`, no false precision) | ✅ Exists | `intelligence/geolocation.py`, map legend |
| Provenance (content/canonical/description hashes, provider + record id, language, syndication links, independence flags, source tier) | ✅ Exists on articles | `articles` schema |
| Source independence / syndication handling in corroboration | ✅ Exists | `syndication_of`, `is_independent`, source scenarios |
| Entities, aliases, relationships (typed, with confidence/evidence), entity profiles UI | ✅ Exists (Phase 3 foundation) | `entities`, `entity_relationships`, `EntitiesView` |
| Source verification scenarios; claim-level extraction/verification states | ⚠️ Partial (source-level only) | `intelligence/verification.py` |
| Situations as first-class objects (lifecycle, situation timelines) | ❌ New (Phase 2) | only ad-hoc country summaries |
| Investigation cases, evidence boards, report generation | ❌ New (Phase 9) | saved searches/alerts exist |
| Alerts: rules, saved searches, ownership scoping (SEC-01), explainable triggers | ✅ Exists; watchlist areas/infra, quiet periods, assignment ❌ | `api/intelligence.py`, PR #70 |
| Knowledge graph store | ⚠️ Partial — relationships in SQLite tables, no graph explorer | Phase 11 builds UI on existing tables |
| AI/RAG (Ollama, evidence-grounded retrieval, admin indexing) | ✅ Optional grounded assistant and evidence lookup are implemented through authenticated `/api/ai/*` routes; cite-or-abstain safeguards and read-only boundaries are documented. Paid external LLM integrations are not implemented. | `app/rag/`, `app/api/ai.py`, `docs/features/ai-assistant.md` |
| Map-first workspace (globe + flat, layers, clustering, timeline modes, country focus) | ✅ Exists | `MapView`, `globe/` |
| Scheduler lifecycle, credential redaction, CSP, retention floors | ✅ Exists | PR #70 |
| Multilingual pipeline (language stored; classification/extraction EN-centric) | ⚠️ Partial (Phase 8) | measured by new dev cases |

## 2. Gap analysis (Phase 1 focus)

1. **Evaluation data is too small to steer by**: 24 dev / 8 holdout,
   15 easy / 7 medium / 2 hard, no tagged difficult-case taxonomy
   (multilingual, syndication, similar-but-distinct, cross-border,
   ambiguous place names, structured-vs-news). → This PR: +18 tagged
   dev cases, +4 duplicate pairs, dataset 1.1.0, baseline regenerated
   through the documented human-approved process. Holdout untouched.
   Path to 300–500: add ~25 reviewed cases per release cycle; never
   tune against holdout.
2. **No per-tag metrics**: failures in one difficult class were
   invisible in aggregate. → This PR: `metrics.by_tag` in the engine.
3. **Geolocation uncertainty evaluation** exists at country level
   (accuracy, unresolved accuracy, coordinate error); city/admin-level
   and precision-class accuracy remain future Phase 1 work.
4. **Analyst cluster/situation correction** (merge/split with audit)
   is Phase 2/3 work, gated on situations existing.

## 3. Dependency map (abridged)

Evaluation/provenance (P1) → situations (P2) → actors/relationships UI
depth (P3) → claims/evidence (P4) → GEOINT layers (P5) → impact (P6)
→ early warning (P7, needs history + evaluation) ; multilingual (P8)
feeds P1 metrics; investigations (P9) need P2+P4; alerts (P10) need
P2+P7 indicators; graph explorer (P11) needs P3+P4; AI assistant
(P12) needs P4 evidence + citation evaluation; UI integration (P13),
pipeline performance (P14) and ops maturity (P15) are continuous.

## 4. Database / API / frontend change plan

- **This PR**: no schema change, no API change. Dataset JSON +
  engine metrics are backward compatible (`by_tag` is additive in
  the run record; persisted runs tolerate extra keys).
- Future phases: situations/claims/cases each get additive
  migrations (next free version 15+), owner-scoped like alerts
  (PR #70 pattern), additive API namespaces, no contract breaks.

## 5. Risk assessment

| Risk | Mitigation |
|---|---|
| New golden cases encode wrong labels → false "regressions" | Labels authored conservatively (explicit category/country in text); failures reported as measured findings, labels never edited to match pipeline output |
| Baseline regeneration hides a real regression | Baseline written only via `--write-baseline` with CHANGELOG entry; deltas reported in the PR |
| Scope creep across 15 phases | One phase per PR; this PR is audit + Phase 1 increment only |

## 6. Test plan (this PR)

- Engine unit test for `by_tag` aggregation.
- Full backend suite (incl. CI baseline-regression gate) and
  frontend suite; evaluation run before/after with deltas reported.
- Holdout is **not** run for tuning and is left byte-identical.

## 7. Recommended phase breakdown

P1 (this PR + dataset growth cadence + precision-class metrics) →
P2 situations (migration 15, lifecycle, workspace view) → P3 entity
graph explorer on existing tables → P4 claims → P5–P15 as scoped in
the master plan, each as its own PR with acceptance criteria.
