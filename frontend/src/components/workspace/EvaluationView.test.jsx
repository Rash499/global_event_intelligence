import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getEvaluationDatasets: vi.fn(),
  getEvaluationRuns: vi.fn(),
  getEvaluationRun: vi.fn(),
  startEvaluationRun: vi.fn(),
  compareEvaluationRuns: vi.fn(),
  evaluationExportUrl: (runId, format) => `/api/evaluation/runs/${runId}/export?format=${format}`,
}));

vi.mock("../../services/api.jsx", () => api);

const { default: EvaluationView } = await import("./EvaluationView.jsx");

const datasets = {
  items: [
    { dataset: "golden_dev", version: "1.0.0", split: "development", cases: 24, reviewed_cases: 23, unreviewed_cases: 1 },
    { dataset: "golden_holdout", version: "1.0.0", split: "held_out", cases: 8, reviewed_cases: 8, unreviewed_cases: 0 },
  ],
};

const runSummary = {
  run_id: "eval-20261129T120000Z-abcd1234",
  executed_at: "2026-11-29T12:00:00Z",
  dataset: { dataset: "golden_dev", version: "1.0.0", split: "development" },
  counts: { total: 24, passed: 16, failed: 8, errors: 0 },
  metrics: {
    classification: { accuracy: 0.8333, macro_f1: 0.6718 },
    deduplication: { f1: 0.5 },
    clustering: { pairwise_f1: 0.4 },
    geography: { country_accuracy: 0.7895, unresolved_accuracy: 0.8, coordinate_error_km: { median: 0.39 } },
    importance: { mae: 1.29 },
    confidence_calibration: { ece: 0.1869 },
    source_verification: { accuracy: 1.0 },
  },
};

const runDetail = {
  ...runSummary,
  case_results: [],
  failures: [
    {
      case_id: "dev-008",
      review_status: "reviewed",
      errors: ["category: expected natural_disaster, got severe_weather"],
    },
  ],
  metrics: {
    ...runSummary.metrics,
    classification: {
      ...runSummary.metrics.classification,
      per_class: {
        natural_disaster: { precision: 0.8, recall: 0.75, f1: 0.774, support: 4 },
      },
      most_confused: [
        { expected: "natural_disaster", predicted: "severe_weather", count: 1 },
      ],
    },
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  api.getEvaluationDatasets.mockResolvedValue(datasets);
  api.getEvaluationRuns.mockResolvedValue({ items: [], count: 0 });
  api.getEvaluationRun.mockResolvedValue(runDetail);
});

describe("EvaluationView", () => {
  it("shows dataset inventory and the honest empty state when no runs exist", async () => {
    render(<EvaluationView />);

    expect(await screen.findByText("No evaluation runs yet")).toBeInTheDocument();
    expect(screen.getByText(/24 cases · 23 reviewed · 1 unreviewed/)).toBeInTheDocument();
    expect(screen.getByText(/held-out split is for measurement only/i)).toBeInTheDocument();
  });

  it("renders real metrics, per-category rows and failed cases from a stored run", async () => {
    api.getEvaluationRuns.mockResolvedValue({ items: [runSummary], count: 1 });

    render(<EvaluationView />);

    expect(await screen.findByText("Classification accuracy")).toBeInTheDocument();
    expect(screen.getByText("83.3%")).toBeInTheDocument();
    expect(screen.getByText("natural disaster")).toBeInTheDocument();
    expect(screen.getByText("dev-008")).toBeInTheDocument();
    expect(
      screen.getByText(/category: expected natural_disaster, got severe_weather/),
    ).toBeInTheDocument();
    // Export links point at the real API export endpoints.
    expect(screen.getByRole("link", { name: "Export CSV" })).toHaveAttribute(
      "href",
      "/api/evaluation/runs/eval-20261129T120000Z-abcd1234/export?format=csv",
    );
  });

  it("running an evaluation posts the chosen dataset and surfaces admin refusal honestly", async () => {
    api.startEvaluationRun.mockRejectedValue({ response: { status: 403, data: {} } });

    render(<EvaluationView />);
    await screen.findByText("No evaluation runs yet");

    fireEvent.click(screen.getByRole("button", { name: "Run evaluation" }));

    await waitFor(() => {
      expect(api.startEvaluationRun).toHaveBeenCalledWith("dev");
    });
    expect(
      await screen.findByText("Running an evaluation requires an administrator session."),
    ).toBeInTheDocument();
  });

  it("selecting the held-out dataset warns against tuning before running", async () => {
    render(<EvaluationView />);
    await screen.findByText("No evaluation runs yet");

    fireEvent.change(screen.getByLabelText("Dataset"), { target: { value: "holdout" } });

    expect(
      screen.getByText(/tuning against these cases is prohibited/i),
    ).toBeInTheDocument();
  });
});
