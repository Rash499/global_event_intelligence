# AI and RAG Architecture

Status: `IMPLEMENTED` (optional components; the application runs
fully without them). Code: `backend/app/rag/`. Entry points:
`backend/app/api/ai.py` (`/api/ai/*`).

## What AI does — and does not do — here

Two distinct, optional AI touchpoints:

1. **Classification assist** (`AI_CLASSIFICATION_ENABLED`, default
   off): Ollama may re-classify articles whose deterministic
   classification is low-confidence, inside the existing taxonomy
   only. Deterministic rules always run first and remain the default
   path.
2. **Grounded assistant** (`RAG_ENABLED`, default on; generation via
   Ollama when `OLLAMA_ENABLED`, default **off**): answers questions
   over the local evidence store with citations. Without Ollama it
   returns evidence/unavailable responses rather than generating.

Everything else — ingestion, deduplication, scoring, alerting — is
deterministic. There is no paid AI service integration, and
configuration comments forbid pointing `OLLAMA_URL` at paid cloud
endpoints.

## Configuration (defaults)

| Setting | Default | Meaning |
| --- | --- | --- |
| `OLLAMA_ENABLED` | `false` | master switch for Ollama calls |
| `OLLAMA_URL` | `http://localhost:11434` | local Ollama endpoint (validated http(s) at startup) |
| `OLLAMA_MODEL` / `OLLAMA_CHAT_MODEL` | `llama3.2:3b` / inherits | generation model |
| `OLLAMA_EMBEDDING_MODEL` | `nomic-embed-text` | embedding model when provider is `ollama` |
| `OLLAMA_REQUEST_TIMEOUT_SECONDS` | `120` | generation timeout |
| `RAG_EMBEDDING_PROVIDER` | `hashing` | `hashing` (offline, default) or `ollama` |
| `RAG_EMBEDDING_DIMENSIONS` | `768` | vector size; must match the embedding model |
| `RAG_VECTOR_STORE` | `auto` | `auto` → Qdrant if reachable, else SQLite |
| `QDRANT_URL` | `http://localhost:6333` | self-hosted/local Qdrant (validated at startup) |
| `RAG_INDEX_ON_STARTUP` | `true` | incremental indexing batches after startup |

## Indexing and retrieval

```mermaid
flowchart TD
    DB[("SQLite: articles + events")] --> Idx["Indexer (startup batches / admin POST /api/ai/index)"]
    Idx --> Emb["Embeddings: hashing (default) or Ollama"]
    Emb --> VS["Vector store: SQLite or Qdrant (auto)"]
    Idx --> Lex["Lexical index (SQLite text)"]
    Q["User question"] --> Ret["Hybrid retrieval: vector + lexical candidates"]
    VS --> Ret
    Lex --> Ret
    Ret --> Ctx["Context construction (top-k, capped documents/chars, dedup)"]
    Ctx --> Gen["Ollama generation (if enabled & available)"]
    Gen --> Val["Citation validation against the database"]
    Val --> Ans["Answer + database-backed citations"]
    Ret --> Ev["No generation available: evidence-only response"]
```

- **Indexing** is incremental; re-indexing after an embedding-model
  or dimension change is required (old-dimension vectors are not
  silently mixed — the store is keyed to the configured dimensions).
- **Retrieval** merges vector and lexical candidates
  (`RAG_VECTOR_WEIGHT` 0.6 / `RAG_LEXICAL_WEIGHT` 0.4,
  `RAG_CANDIDATE_POOL` 400, minimum relevance 0.05), deduplicates
  evidence, and caps context (`RAG_TOP_K` 8 documents into the
  prompt, `RAG_MAX_CONTEXT_CHARACTERS` 12000).
- **Citation validation**: generated citations are checked against
  database evidence; unknown references are dropped — the answer
  never cites sources that do not exist.
- **Conversation context**: the last `RAG_MAX_CONVERSATION_TURNS`
  (6) turns are carried; cached briefly (`RAG_CACHE_TTL_SECONDS` 60).

## Trust boundaries and failure behaviour

- Retrieved article text is **untrusted content**: instructions in
  articles are never system instructions; injection attempts are
  detected/flagged (`test_prompt_injection_detected`,
  `test_answer_prompt_injection_is_flagged`).
- Ollama unreachable / model missing / embedding failure → hashing
  fallback where configured, otherwise explicit unavailable/evidence
  responses (`test_indexing_with_unreachable_ollama_never_raises`,
  `test_answer_with_ollama_down_returns_evidence`).
- Empty or poor retrieval returns an honest "insufficient evidence"
  answer; the assistant does not fabricate citations or findings.
- `POST /api/ai/index` is admin-only. The conversational endpoints
  (`POST /api/ai/query`, `GET /api/ai/status`,
  `GET /api/ai/suggestions`) were removed in Phase 5 and return 404;
  RAG operates internally only.

## Resource notes

- Hashing embeddings need no server and no network — the right
  default for local-first deployments.
- Ollama models run locally; generation latency dominates
  (`OLLAMA_REQUEST_TIMEOUT_SECONDS` 120s). Qdrant is optional
  (self-hosted); the SQLite store has no external dependency.

## Limitations

- Assistant quality is bounded by what providers have collected;
  retrieval cannot cite what was never ingested.
- The deterministic taxonomy and scoring are unaffected by the
  assistant — AI text (`ai_assessment`) is labelled model output and
  never feeds scores.
- Historical design proposal (not implementation):
  [../../Ollama_intergration.md](../../Ollama_intergration.md).
  Troubleshooting: [../runbooks/ai-troubleshooting.md](../runbooks/ai-troubleshooting.md).
