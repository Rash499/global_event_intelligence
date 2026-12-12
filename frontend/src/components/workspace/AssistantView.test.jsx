import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  askAiAssistant: vi.fn(),
  getAiStatus: vi.fn(),
  getAiSuggestions: vi.fn(),
}));
vi.mock("../../services/api.jsx", () => api);

const { default: AssistantView } = await import("./AssistantView.jsx");

const healthyStatus = {
  enabled: true,
  llm_available: true,
  chat_model: "local-test-model",
  embedding_provider: "hashing",
  vector_store: "sqlite",
  vector_store_available: true,
  indexed_documents: 12,
  pending_documents: 0,
};
const answer = (overrides = {}) => ({
  status: "ok",
  answer: "Two developments were reported [1].",
  message: null,
  llm_available: true,
  llm_model: "local-test-model",
  retrieved_count: 1,
  sources: [{
    index: 1,
    record_number: 1,
    document_type: "article",
    article_id: 42,
    event_id: 5,
    title: "Stored article",
    source: "Example News",
    url: "https://example.test/story",
    published_at: "2026-12-10T08:00:00Z",
    verified_in_database: true,
  }],
  evidence: [{ record_number: 1, event_id: 5, title: "Reported development", category: "political", country: "Japan" }],
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  api.getAiStatus.mockResolvedValue(healthyStatus);
  api.getAiSuggestions.mockResolvedValue({ suggestions: [{ label: "Latest events", question: "What are the latest major global events?" }] });
  api.askAiAssistant.mockResolvedValue(answer());
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
});

describe("AssistantView", () => {
  it("loads service status and sends a suggested question through the API", async () => {
    const user = userEvent.setup();
    render(<AssistantView />);
    expect(await screen.findByText("Answer generation available")).toBeInTheDocument();
    expect(screen.getByText("Generation · local-test-model")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Latest events" }));
    expect(await screen.findByText("Two developments were reported")).toBeInTheDocument();
    expect(api.askAiAssistant).toHaveBeenCalledWith(
      expect.objectContaining({ question: "What are the latest major global events?", conversation: [] }),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("renders database citations and opens only safe verified URLs", async () => {
    render(<AssistantView />);
    await screen.findByText("Answer generation available");
    fireEvent.change(screen.getByLabelText("Ask about platform evidence"), { target: { value: "Tell me about recent events" } });
    fireEvent.click(screen.getByRole("button", { name: "Send question" }));
    expect(await screen.findByRole("link", { name: "Open stored article ↗" })).toHaveAttribute("href", "https://example.test/story");
    expect(screen.getByRole("link", { name: "Open stored article ↗" })).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByText("Reported development")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show source 1: Stored article" })).toBeInTheDocument();
  });

  it("shows an explicit unavailable-model state without a green indicator", async () => {
    api.getAiStatus.mockResolvedValue({ ...healthyStatus, llm_available: false });
    api.askAiAssistant.mockResolvedValue(answer({
      status: "llm_unavailable",
      answer: "Local answer generation is unavailable. Retrieved platform evidence is shown below.",
      llm_available: false,
    }));
    const user = userEvent.setup();
    render(<AssistantView />);
    expect(await screen.findByText("Evidence-only mode · local model unavailable")).toBeInTheDocument();
    expect(document.querySelector(".assistant-state-dot")).toHaveClass("is-limited");
    await user.click(screen.getByRole("button", { name: "Latest events" }));
    expect(await screen.findByText("Evidence only · no generated answer")).toBeInTheDocument();
  });

  it("renders insufficient evidence as a non-generated response", async () => {
    api.askAiAssistant.mockResolvedValue({
      status: "insufficient_data", answer: null,
      message: "Not enough matching evidence.", sources: [], evidence: [], retrieved_count: 0,
      llm_available: false,
    });
    const user = userEvent.setup();
    render(<AssistantView />);
    await user.click(await screen.findByRole("button", { name: "Latest events" }));
    expect(await screen.findByText("Not enough matching evidence.")).toBeInTheDocument();
    expect(screen.getByText("insufficient data")).toBeInTheDocument();
  });

  it("sends follow-up turns as bounded conversation context and clears the thread", async () => {
    const user = userEvent.setup();
    render(<AssistantView />);
    await user.click(await screen.findByRole("button", { name: "Latest events" }));
    await screen.findByText("Two developments were reported");
    const input = screen.getByLabelText("Ask about platform evidence");
    await user.type(input, "What about Japan?{enter}");
    await waitFor(() => expect(api.askAiAssistant).toHaveBeenCalledTimes(2));
    expect(api.askAiAssistant.mock.calls[1][0].conversation).toEqual([
      { role: "user", content: "What are the latest major global events?" },
      { role: "assistant", content: "Two developments were reported [1]." },
    ]);
    await user.click(screen.getByRole("button", { name: "New conversation" }));
    expect(screen.getByText("Start with a question")).toBeInTheDocument();
  });

  it("supports retry and copy actions", async () => {
    api.askAiAssistant.mockRejectedValueOnce(new Error("network"));
    const user = userEvent.setup();
    const clipboardWrite = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: clipboardWrite } });
    render(<AssistantView />);
    await user.click(await screen.findByRole("button", { name: "Latest events" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The assistant request failed");
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Two developments were reported")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Copy answer" }).at(-1));
    expect(clipboardWrite).toHaveBeenCalledWith("Two developments were reported [1].");
  });

  it("uses Enter to send and Shift+Enter to keep a newline", async () => {
    const user = userEvent.setup();
    render(<AssistantView />);
    await screen.findByText("Answer generation available");
    const input = screen.getByLabelText("Ask about platform evidence");
    await user.type(input, "Question line{shift>}{enter}{/shift}continued");
    expect(input).toHaveValue("Question line\ncontinued");
    await user.keyboard("{enter}");
    await waitFor(() => expect(api.askAiAssistant).toHaveBeenCalledTimes(1));
  });

  it("does not make an unsafe URL clickable", async () => {
    api.askAiAssistant.mockResolvedValue(answer({
      sources: [{ index: 1, title: "Unsafe", url: "javascript:alert(1)", verified_in_database: true }],
    }));
    const user = userEvent.setup();
    render(<AssistantView />);
    await user.click(await screen.findByRole("button", { name: "Latest events" }));
    expect(await screen.findByText("Unsafe")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open stored article ↗" })).not.toBeInTheDocument();
    expect(screen.getByText("No safe verified article URL is available.")).toBeInTheDocument();
  });
});
