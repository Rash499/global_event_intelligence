# Runbook: Provider Troubleshooting

Provider state is observable, not guessable: start with
`GET /api/providers` (Providers view / System view in the UI). It
reports enablement, last run, health status, freshness and
collection outcomes. Background:
[../architecture/ingestion-pipeline.md](../architecture/ingestion-pipeline.md).

## Triage steps

1. **Enabled?** `<KEY>_ENABLED` in `backend/.env`; several providers
   are off by default (ACLED, UCDP, FIRMS, ReliefWeb API,
   Polymarket). Restart the backend after env changes.
2. **Configured?** Credential-gated providers report
   `not_configured` without credentials (`FIRMS_MAP_KEY`,
   `ACLED_ACCESS_TOKEN`, `UCDP_ACCESS_TOKEN`,
   `RELIEFWEB_APPNAME` — ReliefWeb also returns 403 until the app
   name is approved by ReliefWeb).
3. **Healthy / fresh?** The provider record shows the circuit state
   (opens after `PROVIDER_CIRCUIT_FAILURE_THRESHOLD` 4 consecutive
   failures, cools down for `PROVIDER_CIRCUIT_COOLDOWN_SECONDS`
   900s) and freshness; **silent-zero** flags after 3+ consecutive
   successful-but-empty runs (usually an upstream format/endpoint
   change, e.g. the retired WHO RSS).
4. **Errors from the last run**: `GET /api/ingestion/status`
   reports whether a cycle is running, the enabled providers and
   recent run summaries; run records show the outcome class
   (`unavailable`, `disabled`, `not_configured`, ...). Provider
   errors never abort the whole cycle.
5. **Manual trigger**: `POST /api/ingestion/run` (admin session)
   runs a serialized cycle; a 409-style busy outcome means a cycle
   is already running (in-process lock).

## Known upstream behaviours

- **GDELT** self-paces (≥5s between calls); HTTP 429 is normal under
  parallel calls and is honoured with `Retry-After` + backoff,
  bounded retry budget per fetch; per-profile circuit isolation.
- **WHO** publishes via OData JSON now (RSS is dead upstream).
- **ReliefWeb** 403 = unapproved `appname`, not a code bug.
- **GDELT/RSS images**: article images are discovered through the
  SSRF-guarded fetcher; expect `image_url` to be absent (honestly)
  when discovery fails or the fetch is blocked.

## When a provider changes format / goes down

1. Confirm with `GET /api/providers` + last-run errors.
2. Do **not** lower the global retry/timeout settings to mask it —
   per-provider handling (retries, circuit, silent-zero) already
   contains the damage.
3. If the upstream retired the integration (format gone for good),
   disable that provider (`<KEY>_ENABLED=false`) and open an issue
   with the observed response; updating a provider parser is a code
   change requiring tests, not a config tweak.
