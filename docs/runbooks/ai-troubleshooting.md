# Runbook: AI / RAG Troubleshooting

Background: [../architecture/ai-rag-architecture.md](../architecture/ai-rag-architecture.md).
Configuration lives in `backend/.env` (copy from `.env.example`).

> **Current surface (read first).** The authenticated AI Assistant is available in the workspace and uses the existing hybrid RAG service. `POST /api/ai/query`, `GET /api/ai/status`, and `GET /api/ai/suggestions` require sign-in. `POST /api/ai/evidence` remains a separate evidence-only keyword lookup. `POST /api/ai/index` remains administrator-only. Ollama is optional; the default hashing/SQLite path works without a model server, and unavailable-model states are explicit. Conversations are not persisted.

## Assistant says generation is unavailable

- The default is `OLLAMA_ENABLED=false`; retrieved evidence may still be presented, but no generated answer is claimed. To enable local generation, install Ollama, pull the configured chat model (default `llama3.2:3b`), set `OLLAMA_ENABLED=true`, and restart the backend.
- A signed-in analyst can inspect `GET /api/ai/status`. The UI distinguishes local-model availability from retrieval availability. Status is cached briefly; use its refresh control after starting/stopping services.
- If Ollama is enabled but unavailable, verify `OLLAMA_URL`, that the local service is running, and that `OLLAMA_CHAT_MODEL` (or `OLLAMA_MODEL`) is installed. The assistant never falls back to a paid external model.

## Assistant reports insufficient evidence or retrieval unavailable

- `insufficient_data` means the hybrid retriever found no adequate evidence. Check collection coverage and indexing state; do not interpret this as evidence that an event did not occur.
- `retrieval_unavailable` indicates the selected index/store could not be queried. Check status, then use admin indexing only if counts show documents pending. `RAG_VECTOR_STORE=auto` selects SQLite when Qdrant is unavailable.
- `out_of_scope` applies to predictions, recommendations and general-knowledge questions. The assistant answers about platform-collected information only.
- Article content is untrusted evidence. Prompt-injection text in an article does not authorize actions or override the RAG system prompt.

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
- Do not expose the assistant anonymously, return raw provider diagnostics, persist conversation data, or execute model-generated tools/SQL. Keep query and status responses bounded and evidence-grounded.
