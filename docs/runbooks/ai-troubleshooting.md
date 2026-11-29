# Runbook: AI / RAG Troubleshooting

Background: [../architecture/ai-rag-architecture.md](../architecture/ai-rag-architecture.md).
Configuration lives in `backend/.env` (copy from `.env.example`).

## Assistant says "unavailable" / returns evidence only

1. `OLLAMA_ENABLED` defaults to `false` — generation is off. The
   assistant then returns evidence/unavailable by design Enable it:
   `OLLAMA_ENABLED=true`, restart the backend.
2. Is Ollama actually running at `OLLAMA_URL`
   (default `http://localhost:11434`)? Check
   `GET /api/ai/status` — it reports Ollama, embeddings, vector
   store and index availability. Startup validates
   that `OLLAMA_URL`/`QDRANT_URL` are well-formed http(s) URLs; a
   malformed value fails fast at boot with the variable named.
3. Model present locally? `ollama list`; pull the configured
   `OLLAMA_MODEL` (default `llama3.2:3b`) if missing.

## Slow or timing out

- Generation latency dominates: `OLLAMA_REQUEST_TIMEOUT_SECONDS`
  (default 120s). On CPU-only machines prefer a small model; do not
  raise the timeout to mask an overloaded host.
- The scheduler keeps indexing incremental; initial bulk indexing on
  a large database takes time (`RAG_INDEX_ON_STARTUP`).

## Retrieval looks wrong / stale

- Re-run indexing: `POST /api/ai/index` (admin session).
- After changing the embedding model or
  `RAG_EMBEDDING_DIMENSIONS`, a full re-index is required — old
  vectors are keyed to the old dimensions and are not silently mixed.
- `RAG_VECTOR_STORE=auto` falls back to SQLite when Qdrant is
  unreachable; behaviour is equivalent, but confirm which store is
  active before debugging retrieval (`GET /api/ai/status`).

## Embeddings failing

- Default `RAG_EMBEDDING_PROVIDER=hashing` needs no server. If you
  set `ollama`, Ollama must be running with
  `OLLAMA_EMBEDDING_MODEL` (`nomic-embed-text`) pulled; failures
  degrade to hashing where configured, otherwise to
  evidence/unavailable responses (`test_indexing_with_unreachable_ollama_never_raises`).

## Answers with wrong/missing citations

- Citations are validated against the database and unknown
  references are dropped by design. If an answer lacks citations,
  check retrieval coverage first: the assistant can only cite what
  providers have collected. Ask about a well-covered recent event
  before suspecting the pipeline.
- Prompt-injection attempts inside article text are detected and
  flagged — a "flagged" log entry is the system working as intended.

## Never do

- Do not point `OLLAMA_URL` at paid cloud endpoints — the platform
  is local-first by configuration policy.
- Do not hand-edit `rag_documents` to force an answer; fix
  collection or indexing instead.
