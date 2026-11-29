# Coding Standards

Status: descriptive (documents the conventions the codebase already
follows; deviations found in review are flagged, not silently
"fixed"). Follow the neighbouring file's style before inventing your own.

## Python (backend)

- Python 3.11+, FastAPI + Pydantic v2 models for request/response
  validation at the route boundary; `Settings` (pydantic-settings)
  is the only configuration source — read settings from
  `app.config.settings`, never `os.environ` directly in feature code.
- Ruff is the linter (`python -m ruff check app tests scripts`).
  No formatter is enforced beyond Ruff's checks; keep diffs minimal.
- Layering: `api/` (routes, thin) → domain packages (`ingestion/`,
  `intelligence/`, `alerts/`, `rag/`, `weather/`, `reports/`) →
  `database/` (`db.py` connections, `queries.py` read models,
  `migrations.py` schema). Routes do not write SQL directly where a
  query helper exists.
- SQL is always parameterized. `sqlite3.Row` has no `.get()` —
  convert with `dict(row)`. Writes go through `write_connection`;
  schema changes only via new ordered migrations (never edit an
  applied migration; never `executescript` inside one).
- Errors: raise `HTTPException` with a caller-safe `detail` at the
  API boundary; domain errors use typed exceptions (e.g.
  `SsrfError`); unexpected failures are logged with context and
  surfaced generically. Never leak stack traces, internal addresses
  or secrets into responses or logs.
- Logging: stdlib `logging`, module logger
  (`logging.getLogger(__name__)`), configured centrally in
  `logging_config.py`. No secrets, tokens or full URLs with
  credentials in logs.
- Async where the framework needs it (routes, ingestion); blocking
  calls in request paths are the exception (SQLite via sync
  connections is the established pattern).

## JavaScript / TypeScript (frontend)

- Components are JSX; TypeScript is used for the entry point, Vite
  config, and the generated API contracts (`generatedApi.ts` — do
  not edit by hand; `npm run types:api`).
- Biome lints sources (`npm run lint`); `tsc -b` type-checks the TS
  surface. Both must pass.
- Single HTTP boundary: `services/api.jsx`. New endpoints get a
  function there, not ad-hoc `fetch`/`axios` calls in components.
- Shared UI from `components/workspace/primitives.jsx` before new
  markup; icons from `components/shell/icons.jsx` (stroke SVG set;
  icons are `aria-hidden`, accessible names come from visible text —
  axe enforces `label-content-name-mismatch`).
- Null-safety rules (honesty conventions, enforced by review):
  missing severity/importance/confidence render as
  unassessed/not-scored/"—", **never 0**; backend JSON component
  fields (`severity_components`, `confidence_explanation`, …) arrive
  as objects — render them field-by-field (`ConfidenceExplanation`),
  never interpolate an object into JSX.
- State: local component state + `useApiResource`; gate retained
  (stale) data on payload identity when keyed by a selection.

## Naming and organization

- Backend modules are lowercase snake_case; providers keyed by short
  names (`gdelt`, `firms`, …) matching `PROVIDERS` registry keys and
  `<KEY>_ENABLED` settings.
- Frontend components are PascalCase files; hooks `useX`; tests are
  colocated `*.test.jsx` / `*.test.ts(x)`.
- Database: tables snake_case plural; migrations numbered
  `Migration(N, "snake_name", fn)`; JSON component columns end in
  `_components` / `_explanation`.

## Dependencies

- Do not add or upgrade dependencies without need and a note in the
  PR. Frontend deps are in `frontend/package.json`; backend in
  `backend/requirements.txt` (pinned). The only sanctioned generated
  dependency artefact is `generatedApi.ts`.
