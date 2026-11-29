# AI Assistant

Status: `PARTIALLY IMPLEMENTED` — implemented and tested, but
optional and off by default for generation; see
[../architecture/ai-rag-architecture.md](../architecture/ai-rag-architecture.md).

## Purpose

Answer analyst questions over the evidence the platform has actually
collected, with citations to that evidence — never from model memory.

## User-facing functionality

- Question/answer panel (workspace Overview + "AI Assistant" surface).
- Answers carry citations validated against the database; unknowns
  and gaps render as "insufficient evidence".
- Explicit unavailable states: without Ollama the feature returns
  evidence or an unavailable response — never an empty or invented
  answer.
- Availability is exposed (`GET /api/ai/status`); indexing is an
  administrator action (`POST /api/ai/index`).

## Implementation

- Frontend: `components/assistant/GlobalIntelligenceAssistant.jsx`
  (mounted from `App.jsx`).
- Backend: `POST /api/ai/query`, `POST /api/ai/index` (admin),
  `GET /api/ai/status` (Ollama / embeddings / vector store / index
  availability), `GET /api/ai/suggestions`; pipeline in
  `backend/app/rag/` (hybrid vector+lexical retrieval, context
  construction, Ollama generation, citation validation).

## Database and external dependencies

`rag_documents` (+ vector tables) over the SQLite store; optional
self-hosted Qdrant; optional local Ollama (`OLLAMA_URL`). No paid
external AI service exists in this system.

## Tests

`backend/tests/test_rag.py`: embeddings (hashing/Ollama),
retrieval relevance, context limits, citation validation,
prompt-injection flagging, Ollama-down fallbacks.

## Known limitations

- Quality is bounded by collected reporting and by the local model;
  `llama3.2:3b` is the default generation model.
- Generation requires a local Ollama install; many deployments will
  run evidence-only mode (still useful, but say so in the UI when
  that is the case).
