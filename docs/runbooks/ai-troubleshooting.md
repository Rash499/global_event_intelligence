# Runbook: AI / RAG Troubleshooting

Background: [../architecture/ai-rag-architecture.md](../architecture/ai-rag-architecture.md).
Configuration lives in `backend/.env` (copy from `.env.example`).

> **Current surface (read first).** The conversational assistant was
> removed by product decision (2026-11-29): `POST /api/ai/query`,
> `GET /api/ai/status` and `GET /api/ai/suggestions` return 404, and
> there is no chat UI. What remains is internal: evidence indexing
> (`POST /api/ai/index`, admin only), analyst evidence retrieval
> (`POST /api/ai/evidence`, signed-in — returns cited stored events
> or abstains), and optional Ollama classification assist. Older
> revisions of this runbook described the removed assistant; the
> sections below cover the current internal pipeline only.

## Indexing is stale or empty

- Re-run indexing: `POST /api/ai/index` (admin session).
- After changing the embedding model or
  `RAG_EMBEDDING_DIMENSIONS`, a full re-index is required — old
  vectors are keyed to the old dimensions and are not silently mixed.
- `RAG_VECTOR_STORE=auto` falls back to SQLite when Qdrant is
  unreachable; behaviour is equivalent, but confirm which store is
  active before debugging indexing via the ingestion/status views.
- The scheduler keeps indexing incremental; initial bulk indexing on
  a large database takes time (`RAG_INDEX_ON_STARTUP`).

## Evidence retrieval returns nothing

- `POST /api/ai/evidence` abstains by design when no stored event
  matches the query terms — an empty result with a reason is the
  correct behaviour, not an outage. Check collection coverage first:
  retrieval can only return what providers have collected.
- It requires a signed-in session; anonymous calls return 401.

## Embeddings failing

- Default `RAG_EMBEDDING_PROVIDER=hashing` needs no server. If you
  set `ollama`, Ollama must be running with
  `OLLAMA_EMBEDDING_MODEL` (`nomic-embed-text`) pulled; failures
  degrade to hashing where configured
  (`test_indexing_with_unreachable_ollama_never_raises`).

## Ollama classification assist slow or timing out

- `OLLAMA_REQUEST_TIMEOUT_SECONDS` (default 120s) bounds calls. On
  CPU-only machines prefer a small model; do not raise the timeout
  to mask an overloaded host.
- Startup validates that `OLLAMA_URL`/`QDRANT_URL` are well-formed
  http(s) URLs; a malformed value fails fast at boot with the
  variable named.

## Never do

- Do not point `OLLAMA_URL` at paid cloud endpoints — the platform
  is local-first by configuration policy.
- Do not hand-edit `rag_documents` to force retrieval results; fix
  collection or indexing instead.
- Do not reintroduce conversational endpoints without a product
  decision; `test_rag.py::test_chatbot_endpoints_are_removed` pins
  their 404 contract.
