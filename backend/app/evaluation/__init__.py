"""Intelligence evaluation framework.

Reproducible, offline evaluation of the deterministic intelligence
pipeline (classification, geolocation, severity/importance,
confidence, deduplication, clustering, source independence) against
versioned golden datasets in `backend/evaluation/datasets/`.

Nothing in this package calls live providers, Ollama, or the
network: the same functions the ingestion pipeline uses are executed
directly, so CI can run the full evaluation deterministically.
"""
