# Documentation — Global Event Intelligence

Central index for all project documentation. The root
[`AGENTS.md`](../AGENTS.md) is the mandatory starting point for AI
coding agents; this index organizes everything else.

Status labels used across the docs: `IMPLEMENTED`,
`PARTIALLY IMPLEMENTED`, `EXPERIMENTAL`, `PLANNED`, `NOT IMPLEMENTED`,
`NEEDS VERIFICATION`. Only source-verified behaviour is labelled
`IMPLEMENTED`.

## Architecture

| Document | Contents |
| --- | --- |
| [system-overview.md](architecture/system-overview.md) | Purpose, capabilities, high-level architecture, runtime shape |
| [backend-architecture.md](architecture/backend-architecture.md) | FastAPI entry points, lifecycle, route organization, services, errors, logging |
| [frontend-architecture.md](architecture/frontend-architecture.md) | React shell, navigation, views, state, API client, map surfaces |
| [database-design.md](architecture/database-design.md) | SQLite configuration, tables, relationships, migrations, retention, backup |
| [ingestion-pipeline.md](architecture/ingestion-pipeline.md) | All 16 providers, scheduling, normalization, dedupe, retries, circuit breaker, health |
| [intelligence-pipeline.md](architecture/intelligence-pipeline.md) | Dedup/clustering, classification, geolocation, scoring, relationships, alerts, history |
| [intelligence-evaluation.md](architecture/intelligence-evaluation.md) | Golden datasets, evaluation engine/metrics, baselines, regression gates, dashboard (Phase 4) |
| [realtime-system.md](architecture/realtime-system.md) | WebSocket protocol, publication lifecycle, recovery, heat formula, historical mode (Phase 5) |
| [ai-rag-architecture.md](architecture/ai-rag-architecture.md) | Ollama, embeddings, vector stores, hybrid retrieval, citations, failure modes |

## Design

| Document | Contents |
| --- | --- |
| [design/README.md](design/README.md) | Design folder map, build commands, provenance of mockup content |
| [design/DESIGN-SYSTEM.md](design/DESIGN-SYSTEM.md) | Token system (colour roles, type scale, space/radius), layout invariants, component rules, contrast tables, migration plan |
| [design/ANALYSE-REDESIGN-REPORT.md](design/ANALYSE-REDESIGN-REPORT.md) | Analyse section audit, information architecture and decisions |
| [design/ANALYSE-IMPLEMENTATION-REPORT.md](design/ANALYSE-IMPLEMENTATION-REPORT.md) | Analyse implementation inventory and executed test results |
| [design/ANALYSE-UI-POLISH-REPORT.md](design/ANALYSE-UI-POLISH-REPORT.md) | Analyse UI polish (KPI chips, hero trend, insights, gauges) — changes, deliberate non-changes, verification limits |

The design sources are generated from `docs/design/src/theme.js`; the Figma
file (`figma.com/design/tmnFkmakdm4lkVvbLguWpb`) is rebuilt from them by
`docs/design/figma-plugin/`. Proposal status — no `frontend/src` file is
affected until the migration plan is approved.

## Engineering

| Document | Contents |
| --- | --- |
| [coding-standards.md](engineering/coding-standards.md) | Existing Python/JS conventions, naming, layering, error handling |
| [testing-strategy.md](engineering/testing-strategy.md) | Suites per layer, fixtures, commands, how to add tests |
| [security-guidelines.md](engineering/security-guidelines.md) | Implemented protections vs. residual risks (auth, SSRF, rate limits, config guards) |
| [agent-workflow.md](engineering/agent-workflow.md) | The single-agent workflow: six sequential roles, task template, engineering checklist |
| [change-management.md](engineering/change-management.md) | Branch/PR/commit practice, risk classification, approval gates, migration & API-compat review, rollback |
| [github-branch-protection.md](engineering/github-branch-protection.md) | Manual GitHub settings for protecting `master` — NOT yet configured |

See also [engineering-practices.md](engineering-practices.md) (repo
tooling: API type generation, git hooks, E2E demo data).

## Features

| Document | Contents |
| --- | --- |
| [geoint.md](features/geoint.md) | Map workspace, markers, clustering, heatmap, filters, panel |
| [event-investigation.md](features/event-investigation.md) | Event detail, timeline, related events, sources, entities |
| [country-intelligence.md](features/country-intelligence.md) | Country pages, risk, instability score, severity distribution, country comparison |
| [analytics-overview.md](features/analytics-overview.md) | Analyse entry point: period KPIs with previous-period change chips, insight strip, hero trend, distributions |
| [historical-intelligence.md](features/historical-intelligence.md) | Historical Explorer: occurrence-time search, filters, synchronized stats, period comparison |
| [situations.md](features/situations.md) | Situation intelligence |
| [analyst-intelligence.md](features/analyst-intelligence.md) | Analyst intelligence features |
| [platform-intelligence.md](features/platform-intelligence.md) | Platform-level intelligence features |
| [alerts.md](features/alerts.md) | Alert rules, evaluation gates, preferences, delivery |

Deep dives that predate this structure (kept, still authoritative for
their topics):

- [scoring-and-source-credibility.md](scoring-and-source-credibility.md) — scoring & credibility methodology
- [alert-gates.md](alert-gates.md) — alert evaluation gates
- [anomaly-baselines.md](anomaly-baselines.md) — anomaly baselines
- [country-instability-score.md](country-instability-score.md) — weighted country indicator
- [geographic-convergence.md](geographic-convergence.md) — 1° spatial convergence
- [provider-freshness-and-gaps.md](provider-freshness-and-gaps.md) — freshness, silent-zero
- [digest-cache.md](digest-cache.md) — precomputed digest snapshots
- [data-sources.md](data-sources.md) — provider cost/licence posture, deferred sources
- [map-first-workspace.md](map-first-workspace.md) — map workspace design & refinement history

## QA and release evidence

| Document | Contents |
| --- | --- |
| [Full project QA report (2026-12-12)](qa/FULL_PROJECT_QA_REPORT_2026-12-12.md) | Consolidated six-workstream evidence, exact-checkout results, production-readiness decision, and open release gates |

## Runbooks

| Document | Contents |
| --- | --- |
| [local-development.md](runbooks/local-development.md) | Setup, run, test, build — verified commands |
| [database-recovery.md](runbooks/database-recovery.md) | Backups, migration failure recovery, integrity checks |
| [provider-troubleshooting.md](runbooks/provider-troubleshooting.md) | Diagnosing provider failures, staleness, silent zeros |
| [ai-troubleshooting.md](runbooks/ai-troubleshooting.md) | Ollama/embeddings/index/retrieval problems |

## Historical / reference documents

These predate the current architecture documentation. They are kept
for context; where they conflict with `AGENTS.md` or the docs above,
the newer documents and the source code win.

- [../Global_Event_Intelligence_System_Architecture.md](../Global_Event_Intelligence_System_Architecture.md) — early system design & run guide (`NEEDS VERIFICATION` per section)
- [../Ollama_intergration.md](../Ollama_intergration.md) — early AI-integration proposal, not an implementation description
- [DELIVERY_REPORT.md](DELIVERY_REPORT.md), [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md), [WORLDMONITOR_UPGRADE_REPORT.md](WORLDMONITOR_UPGRADE_REPORT.md) — delivery/upgrade reports for past phases
- [../README.md](../README.md) — project readme (product overview + quickstart)

## Recommended reading order

**New developers**

1. `../AGENTS.md` (overview + repository map)
2. [system-overview.md](architecture/system-overview.md)
3. [local-development.md](runbooks/local-development.md) — get it running
4. [backend-architecture.md](architecture/backend-architecture.md) and [frontend-architecture.md](architecture/frontend-architecture.md)
5. [database-design.md](architecture/database-design.md), [ingestion-pipeline.md](architecture/ingestion-pipeline.md), [intelligence-pipeline.md](architecture/intelligence-pipeline.md)
6. Feature docs for the area you will touch.

**AI coding agents**

1. `../AGENTS.md` in full (mandatory rules, scope control, completion report)
2. [agent-workflow.md](engineering/agent-workflow.md)
3. The architecture/feature doc for the task area
4. [testing-strategy.md](engineering/testing-strategy.md) and [security-guidelines.md](engineering/security-guidelines.md) before changing behaviour
5. Source code of the exact files involved — documentation never replaces reading the implementation.
