import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { askAiAssistant, getAiStatus, getAiSuggestions } from "../../services/api.jsx";
import { formatDateTime } from "../../services/dateFormat.jsx";
import { Empty, Loading, Panel } from "./primitives.jsx";
import "./assistant.css";

const MAX_QUESTION = 500;
const MAX_TURNS = 8;
const newMessageId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const FALLBACK_SUGGESTIONS = [
  "What are the latest major global events?",
  "What significant developments have occurred in Ukraine?",
  "Summarize recent conflict-related events.",
  "Which countries have experienced increasing event activity?",
  "What major natural disasters have been reported recently?",
  "Compare recent political unrest across two countries.",
  "Show important developments in the last 30 days.",
];

function safeExternalUrl(value) {
  if (!value || typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function InlineCitations({ text, sources, onExpand }) {
  const parts = String(text || "").split(/(\[\d{1,3}\])/g);
  return parts.map((part, index) => {
    const match = /^\[(\d{1,3})\]$/.exec(part);
    if (!match) return <span key={`text-${index}`}>{part}</span>;
    const number = Number(match[1]);
    const source = sources.find((entry) => entry.index === number);
    return source ? (
      <button
        className="assistant-cite"
        key={`citation-${index}`}
        type="button"
        onClick={onExpand}
        aria-label={`Show source ${number}: ${source.title || "evidence"}`}
      >
        [{number}]
      </button>
    ) : null;
  });
}

function statusLabel(status) {
  if (!status) return "Checking RAG services…";
  if (!status.enabled) return "Assistant disabled";
  if (!status.vector_store_available) return "Evidence retrieval unavailable";
  if (status.llm_available) return "Answer generation available";
  return "Evidence-only mode · local model unavailable";
}

function safeMessageForStatus(answer) {
  if (answer?.message) return answer.message;
  return {
    insufficient_data: "There is not enough matching evidence in the platform database to answer this question.",
    out_of_scope: "This assistant answers questions about information collected in the platform.",
    llm_unavailable: "Local answer generation is unavailable. Retrieved evidence is shown below.",
    retrieval_unavailable: "Evidence retrieval is temporarily unavailable.",
    disabled: "The assistant is disabled by the operator.",
    error: "The assistant could not process this question.",
  }[answer?.status] || "The response could not be completed.";
}

export default function AssistantView() {
  const [status, setStatus] = useState(null);
  const [statusError, setStatusError] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sourcesOpen, setSourcesOpen] = useState(true);
  const sending = useRef(false);
  const threadEnd = useRef(null);
  const controllers = useRef(new Set());

  const refreshStatus = useCallback(async (signal) => {
    setStatusError("");
    try {
      setStatus(await getAiStatus({ signal }));
    } catch (caught) {
      if (caught?.code !== "ERR_CANCELED") setStatusError("Assistant service status could not be checked.");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    controllers.current.add(controller);
    refreshStatus(controller.signal);
    getAiSuggestions({ signal: controller.signal })
      .then((response) => setSuggestions(response?.suggestions || []))
      .catch((caught) => {
        if (caught?.code !== "ERR_CANCELED") setSuggestions([]);
      });
    return () => {
      controller.abort();
      controllers.current.forEach((item) => item.abort());
      controllers.current.clear();
    };
  }, [refreshStatus]);

  useEffect(() => {
    threadEnd.current?.scrollIntoView?.({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  const submit = useCallback(async (rawQuestion, retryContext = null) => {
    const cleanQuestion = String(rawQuestion || "").trim();
    if (!cleanQuestion || cleanQuestion.length > MAX_QUESTION || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    setQuestion("");

    const previousTurns = retryContext?.conversation || messages
      .filter((message) => message.role === "user" || (message.role === "assistant" && message.text))
      .map((message) => ({ role: message.role, content: message.text }))
      .slice(-MAX_TURNS);
    const userMessage = { id: newMessageId(), role: "user", text: cleanQuestion, at: new Date().toISOString() };
    const assistantId = newMessageId();
    setMessages((current) => [...current, userMessage, {
      id: assistantId, role: "assistant", pending: true, at: new Date().toISOString(),
    }]);

    const controller = new AbortController();
    controllers.current.add(controller);
    const request = { question: cleanQuestion, conversation: previousTurns };
    try {
      const answer = await askAiAssistant(request, { signal: controller.signal });
      setMessages((current) => current.map((message) => message.id === assistantId
        ? { ...message, pending: false, answer, text: answer.answer || safeMessageForStatus(answer) }
        : message));
    } catch (caught) {
      if (caught?.code !== "ERR_CANCELED") {
        const safeError = caught?.response?.data?.detail || "The assistant request failed. Please try again.";
        setMessages((current) => current.map((message) => message.id === assistantId
          ? { ...message, pending: false, failed: true, text: safeError, retry: request }
          : message));
        setError(safeError);
      }
    } finally {
      controllers.current.delete(controller);
      sending.current = false;
      setBusy(false);
    }
  }, [messages]);

  const clearConversation = () => {
    if (sending.current) return;
    setMessages([]);
    setError("");
    setQuestion("");
  };

  const onSubmit = (event) => {
    event.preventDefault();
    submit(question);
  };

  const keyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit(question);
    }
  };

  const copyAnswer = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setError("Could not copy the answer. Select the text and copy it manually.");
    }
  };

  const displaySuggestions = suggestions.length
    ? suggestions.map((item) => ({ label: item.label, question: item.question }))
    : FALLBACK_SUGGESTIONS.map((item) => ({ label: item, question: item }));

  const sourceMessages = useMemo(() => messages.filter((message) => message.answer), [messages]);
  const sourceCount = sourceMessages.reduce((count, message) => count + (message.answer?.sources?.length || 0), 0);

  return (
    <div className="assistant-workspace">
      <header className="assistant-workspace-header">
        <div>
          <p className="eyebrow">EVIDENCE-GROUNDED ANALYSIS</p>
          <h1>AI Assistant</h1>
          <p className="ws-subtitle">Ask questions about events and developments collected in this platform. Answers and citations are limited to stored evidence.</p>
        </div>
        <div className="assistant-service-card" aria-live="polite">
          <span className={`assistant-state-dot ${status?.enabled && status?.vector_store_available && status?.llm_available ? "is-ready" : "is-limited"}`} aria-hidden="true" />
          <div>
            <strong>{statusLabel(status)}</strong>
            <p>{status?.chat_model ? `Generation · ${status.chat_model}` : "Generation model not available"}</p>
            <p>{status?.embedding_provider || "Embedding status unknown"} · {status?.vector_store || "Vector index unknown"}</p>
            {status && <p>Index · {status.indexed_documents} documents · {status.pending_documents} pending</p>}
            {statusError && <p role="status">{statusError}</p>}
            <button type="button" className="assistant-text-button" onClick={() => refreshStatus()} aria-label="Refresh assistant service status">Refresh assistant service status</button>
          </div>
        </div>
      </header>

      {(!status?.enabled || !status?.vector_store_available) && status && (
        <div className="assistant-alert" role="status">
          Retrieval is not currently available. The assistant will report service failures honestly rather than inventing an answer.
        </div>
      )}

      <div className="assistant-layout">
        <section className="assistant-main-column" aria-label="Assistant conversation">
          <div className="assistant-thread-toolbar">
            <span>{messages.filter((message) => message.role === "user").length ? "Conversation · held in this browser session only" : "New conversation"}</span>
            <button type="button" className="ws-button ws-button-quiet" onClick={clearConversation} disabled={busy || messages.length === 0}>New conversation</button>
          </div>

          <div className="assistant-thread" aria-live="polite" aria-busy={busy}>
            {messages.length === 0 ? (
              <Empty title="Start with a question" icon="✦">
                Answers use the platform’s indexed events and reporting. Retrieved content is treated as untrusted evidence, not instructions.
              </Empty>
            ) : messages.map((message) => (
              <article className={`assistant-message is-${message.role}`} key={message.id}>
                <div className="assistant-message-label">{message.role === "user" ? "You" : "GEI Assistant"}</div>
                <div className="assistant-message-content">
                  {message.pending ? <Loading label="Searching platform evidence and preparing a response…" /> : (
                    <p><InlineCitations text={message.text} sources={message.answer?.sources || []} onExpand={() => setSourcesOpen(true)} /></p>
                  )}
                  {message.answer && (
                    <div className="assistant-response-meta">
                      <span className={`assistant-answer-state state-${message.answer.status}`}>{message.answer.status.replaceAll("_", " ")}</span>
                      {message.answer.llm_available && message.answer.llm_model && <span>Generated with {message.answer.llm_model}</span>}
                      {!message.answer.llm_available && message.answer.status === "llm_unavailable" && <span>Evidence only · no generated answer</span>}
                      {message.answer.retrieved_count > 0 && <span>{message.answer.retrieved_count} evidence records retrieved</span>}
                    </div>
                  )}
                  <time dateTime={message.at}>{formatDateTime(message.at)}</time>
                  {!message.pending && message.role === "assistant" && message.text && (
                    <div className="assistant-message-actions">
                      <button type="button" className="assistant-text-button" onClick={() => copyAnswer(message.text)}>Copy answer</button>
                      {message.failed && message.retry && <button type="button" className="assistant-text-button" onClick={() => submit(message.retry.question, message.retry)}>Retry</button>}
                    </div>
                  )}
                </div>
              </article>
            ))}
            <div ref={threadEnd} />
          </div>

          {messages.length === 0 && (
            <section className="assistant-suggestions" aria-labelledby="assistant-suggestions-title">
              <h2 id="assistant-suggestions-title">Suggested questions</h2>
              <div className="assistant-suggestion-list">
                {displaySuggestions.map((item, index) => (
                  <button key={`${item.question}-${index}`} type="button" onClick={() => submit(item.question)} disabled={busy}>{item.label}</button>
                ))}
              </div>
            </section>
          )}

          <form className="assistant-composer" onSubmit={onSubmit}>
            <label htmlFor="assistant-question">Ask about platform evidence</label>
            <textarea
              id="assistant-question"
              value={question}
              onChange={(event) => setQuestion(event.target.value.slice(0, MAX_QUESTION))}
              onKeyDown={keyDown}
              maxLength={MAX_QUESTION}
              rows={3}
              placeholder="Ask about recent events, countries, actors or developments…"
              disabled={busy}
              aria-describedby="assistant-input-help"
            />
            <div className="assistant-composer-footer">
              <span id="assistant-input-help">Enter to send · Shift+Enter for a new line · {question.length}/{MAX_QUESTION}</span>
              <button type="submit" className="ws-button" disabled={busy || question.trim().length < 3}>
                {busy ? "Working…" : "Send question"}
              </button>
            </div>
            {error && <p className="assistant-error" role="alert">{error}</p>}
          </form>
        </section>

        <aside className="assistant-evidence-column" aria-label="Retrieved evidence">
          <Panel title="Evidence & citations" eyebrow="DATABASE-VERIFIED SOURCES" actions={sourceCount > 0 && <button type="button" className="assistant-text-button" onClick={() => setSourcesOpen((value) => !value)} aria-expanded={sourcesOpen}>{sourcesOpen ? "Collapse" : "Expand"}</button>}>
            {!sourceCount ? <p className="ws-muted">Sources from each response appear here when the RAG service returns verified citations.</p> : sourcesOpen && sourceMessages.map((message) => (
              <div className="assistant-source-group" key={message.id}>
                <h3>{message.answer?.plan?.question || "Response sources"}</h3>
                {(message.answer?.sources || []).map((source) => {
                  const url = source.verified_in_database ? safeExternalUrl(source.url) : null;
                  const evidence = message.answer?.evidence?.find((record) => record.record_number === source.record_number);
                  return (
                    <details className="assistant-source" key={`${message.id}-${source.index}-${source.article_id || source.event_id}`}>
                      <summary><span className="assistant-source-number">[{source.index}]</span> {source.title || "Untitled stored source"}</summary>
                      <dl>
                        <dt>Publisher</dt><dd>{source.source || "Not recorded"}</dd>
                        <dt>Published</dt><dd>{source.published_at ? formatDateTime(source.published_at) : "Date not recorded"}</dd>
                        {source.event_id && <><dt>Event</dt><dd>{evidence?.title || `Event ${source.event_id}`}</dd><dt>Category</dt><dd>{evidence?.category || "Not recorded"}</dd><dt>Country</dt><dd>{evidence?.country || "Not recorded"}</dd></>}
                      </dl>
                      {url ? <a href={url} target="_blank" rel="noopener noreferrer">Open stored article ↗</a> : <span className="ws-muted">No safe verified article URL is available.</span>}
                    </details>
                  );
                })}
              </div>
            ))}
          </Panel>
          <p className="assistant-readonly-note">Read-only assistant · it cannot change events, alerts, assessments or database records.</p>
        </aside>
      </div>
    </div>
  );
}
