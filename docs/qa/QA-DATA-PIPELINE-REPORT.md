# Data Pipeline QA Report

## Source-verified provider inventory

`app.ingestion.registry.build_providers()` instantiates 16 providers. Under the inspected default settings, **10 were enabled and configuration-satisfied**:

`rss`, `gdelt`, `google_news`, `usgs`, `eonet`, `gdacs`, `who`, `unhcr`, `ofac`, `state_advisories`.

The remaining providers are off or require explicit configuration: ReliefWeb (pre-approved `appname`), FIRMS (MAP_KEY), CAP (feed URLs), ACLED (access token/licence), UCDP (access token), and Polymarket (opt-in/disabled). This is a source/configuration snapshot, not evidence that a live source currently responds.

## Automated evidence

The full backend suite passed **371 tests**. Provider/ingestion-related suites include normalization, invalid-record rejection, retries, permanent-error handling, circuit breaker behavior, disabled/not-configured/idle states, provider parsing, scheduled/manual ingestion consistency, deduplication, structured-observation updates, rejection reasons, failure isolation, and ingestion summary counts. Test adapters use deterministic or mocked inputs; no repeated public-service calls were made.

The full test suite also exercises event classification/assessment, persistence, source/provider health state, and realtime publication paths. The active frontend provider page has **0% measured line coverage** in the configured frontend coverage set; this is a UI test gap, not proof that provider collection is broken.

## Pipeline stages reviewed

Source and test inspection cover provider configuration/validation, HTTP retry and failure handling, parsing/normalization, duplicate suppression, event matching/creation, structured observations, enrichment/assessment, and persisted collection-run health. Provider-specific quality and the configured scheduler cadences are code/configuration reviewed; they were not run against the providers in this audit.

## Operational posture and gaps

- No source credentials or private provider data were used.
- Scheduler, Ollama, and RAG startup were disabled in local smoke/performance runs. No scheduled provider cycle was allowed to hit the network.
- Providers requiring an access token, subscription, feed URL, or vendor approval remain explicitly unavailable unless configured by the operator.
- Provider freshness, rate-limit behavior against live services, upstream schema drift, source terms/licensing, and sustained failure recovery were not verified. Mock tests do not replace provider contract monitoring.
- User-facing data accuracy is separately measured by the deterministic golden-set evaluation; it has material classification/geography/deduplication misses (see [Intelligence Evaluation](QA-INTELLIGENCE-EVALUATION.md)).

## Conclusion

Offline parsing, normalization, retry, circuit-breaker, dedupe, persistence, and failure-isolation tests passed. The current registry is transparent about disabled and unconfigured sources. Live ingestion health and end-to-end data freshness remain unverified; no provider should be reported as operational solely because it is enabled/configured.
