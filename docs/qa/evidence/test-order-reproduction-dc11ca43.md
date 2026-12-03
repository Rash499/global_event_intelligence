# Backend test-order reproduction

Target: `dc11ca43ae71dfcf13aee8d9f291759ec974b9ce` (exact extracted snapshot).

## Failing selection/order

```sh
ENVIRONMENT=development DEMO_DATA_ENABLED=false PYTHONDONTWRITEBYTECODE=1 \
  ../.venv-qa/bin/python -m pytest -q -rf \
  tests/test_api.py tests/test_api_validation.py \
  tests/test_providers_and_ingestion.py tests/test_pipeline_phase2.py \
  tests/test_article_pipeline.py tests/test_phase8_providers.py
```

Observed: **127 passed, 1 failed**. The failure was `test_manual_and_scheduled_cannot_overlap_either_direction`: it expected `"rss" not in runner._last_run`, but a prior `test_providers_and_ingestion.py` test had left `runner._last_run["rss"]` in module-global state. The assertion fails before checking the skip behavior; the provider was correctly skipped because it was already running.

## Controls

- The failing test alone: **1 passed**.
- `tests/test_pipeline_phase2.py` alone: **13 passed**.
- The same six test files with `test_pipeline_phase2.py` collected before `test_providers_and_ingestion.py`: **128 passed**.
- The full backend suite on the same target: **416 passed**.

## Assessment

This is a test-isolation/order dependency involving process-global scheduler state, not a reproduced application behavior failure. It is recorded as P3. No test or application code was changed during this audit. A follow-up should make the test independent of unrelated collection order (for example, snapshot/reset/restore module-global scheduler state in a fixture), without weakening the assertions.
