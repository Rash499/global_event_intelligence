# AI Assistant

The AI Assistant is a read-only analyst workspace for questions about information collected in the platform. It uses the existing RAG service and indexes; it does not provide general web search, predictions, recommendations, or actions that mutate platform data. Conversation turns are held in frontend memory and are not persisted.

## Workspace and API

The **AI Assistant** destination is available in workspace navigation and at `#/assistant`. Hash navigation participates in browser back/forward history.

All conversational endpoints require an authenticated user:

| Endpoint | Purpose |
| --- | --- |
| `POST /api/ai/query` | Ask a bounded question with up to 8 supplied conversation turns, optional top-k, and explicit country/category/importance/day filters. The RAG service applies its configured conversation limit (default 6). |
| `GET /api/ai/status` | Cached availability, model/provider names, index counts, and last index timestamp. Sensitive provider diagnostics, credentials, and filesystem paths are not returned. |
| `GET /api/ai/suggestions` | Static starters plus country/category starters derived only from existing SQLite events. |
| `POST /api/ai/evidence` | Existing signed-in, keyword-only evidence lookup. This endpoint does not call hybrid retrieval or generate prose. |
| `POST /api/ai/index` | Incremental indexing; administrator-only. |

`POST /api/ai/query` uses a stricter process-local rate limit of 20 requests/minute. Existing global rate limiting also applies. Rate limits are process-local and do not coordinate across multiple workers.

## Grounding and lifecycle

For each query, the existing RAG service parses scope and filters, computes deterministic SQLite metrics where applicable, calls the hybrid lexical/vector retriever, hydrates evidence from SQLite, constructs bounded context, optionally calls local Ollama generation, and validates citation numbers against the retrieved database records. Unknown citations are removed. Source URLs shown in the UI come only from the validated source records and are linked only for `http` or `https` URLs; links open with `noopener noreferrer`.

Retrieved article text is untrusted input. It cannot replace system instructions, invoke tools, execute SQL, access databases, or change events/alerts/assessments. The assistant is strictly read-only.

The API returns `AiAnswer` with explicit status values:

- `ok`: generated answer validated against retrieved records.
- `insufficient_data`: no adequate retrieved evidence or the model abstained.
- `out_of_scope`: the question requests prediction, recommendation, or general knowledge beyond platform evidence.
- `llm_unavailable`: evidence may be returned, but no generated answer is claimed.
- `retrieval_unavailable`: the index/retriever could not provide evidence.
- `disabled`: RAG is disabled by the operator.
- `error`: safe processing failure.

The frontend renders these statuses separately; an HTTP 200 alone is not treated as proof that generation succeeded.

## Defaults and optional local services

The app works without Ollama or Qdrant. Defaults are `RAG_ENABLED=true`, `OLLAMA_ENABLED=false`, `RAG_EMBEDDING_PROVIDER=hashing`, 768 dimensions, and `RAG_VECTOR_STORE=auto` (Qdrant when reachable, otherwise SQLite). Hashing embeddings are deterministic and offline but lexical in character; they are not semantic embeddings. The SQLite vector store is the no-server option.

Optional local generation:

```dotenv
OLLAMA_ENABLED=true
OLLAMA_URL=http://localhost:11434
OLLAMA_CHAT_MODEL=llama3.2:3b
```

Install Ollama locally and pull the configured model (`ollama pull llama3.2:3b`). Without it, the UI reports evidence-only/unavailable generation and does not pretend text was generated. No paid external LLM API is supported.

Optional semantic embeddings require a compatible local Ollama embedding model:

```dotenv
RAG_EMBEDDING_PROVIDER=ollama
OLLAMA_EMBEDDING_MODEL=nomic-embed-text
RAG_EMBEDDING_DIMENSIONS=768
```

Use the embedding model's actual output width. Changing embedding provider, model, or dimensions requires re-indexing; do not silently mix incompatible vectors. Qdrant is optional and can be selected with `RAG_VECTOR_STORE=qdrant` and `QDRANT_URL`; `auto` falls back to SQLite when Qdrant is unreachable. SQLite remains the source of truth in either configuration.

## Indexing and operations

Indexing is incremental and single-flight. It runs on startup when configured, after ingestion in bounded batches, and on demand through admin-only `POST /api/ai/index`. Do not give normal analyst accounts the admin role to make indexing convenient. Check the authenticated status endpoint for indexed/pending counts; index changes invalidate the service's short-lived status cache.

Troubleshooting steps are in [AI/RAG Troubleshooting](../runbooks/ai-troubleshooting.md); pipeline and store details are in [AI and RAG Architecture](../architecture/ai-rag-architecture.md).

## Limitations

- Coverage depends entirely on collected and indexed platform data; absence from retrieved records is not proof that an event did not occur.
- Hashing embeddings are not semantic; nuanced paraphrase recall may be lower until a compatible local semantic embedding model is configured and the index is rebuilt.
- Local generation latency and quality depend on available hardware and the installed Ollama model.
- Status reports current availability and index counts, not answer quality or collection completeness.
- The process-local rate limiter is appropriate for the application's single-node design but is not a shared multi-worker quota.
