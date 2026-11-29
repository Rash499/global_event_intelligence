import { useMemo, useState } from "react";

import {
  compareEvaluationRuns,
  evaluationExportUrl,
  getEvaluationDatasets,
  getEvaluationRun,
  getEvaluationRuns,
  startEvaluationRun,
} from "../../services/api.jsx";
import { formatNumber } from "../../services/format.jsx";
import useApiResource from "../../hooks/useApiResource";
import { Badge, Empty, ErrorState, Loading, Panel, SourceNote, Stat } from "./primitives.jsx";

/**
 * Intelligence Evaluation (Phase 4).
 *
 * Every number on this page comes from a persisted evaluation run of
 * the real pipeline against the golden datasets — there are no
 * placeholder metrics. With no runs stored yet, the page says so and
 * offers to execute the first one (administrator action, matching
 * the backend's require_admin gate).
 */

const pct = (value) =>
  value === null || value === undefined ? "—" : `${formatNumber(value * 100, 1)}%`;
const num = (value, digits = 3) =>
  value === null || value === undefined ? "—" : formatNumber(value, digits);

export default function EvaluationView() {
  const datasets = useApiResource(() => getEvaluationDatasets(), []);
  const runs = useApiResource(() => getEvaluationRuns(50), []);
  const [selectedRunId, setSelectedRunId] = useState(null);
  const [datasetChoice, setDatasetChoice] = useState("dev");
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState("");
  const [compareBase, setCompareBase] = useState("");
  const [compareCandidate, setCompareCandidate] = useState("");
  const [comparison, setComparison] = useState(null);
  const [compareError, setCompareError] = useState("");

  const runItems = runs.data?.items || [];
  const activeRunId = selectedRunId || runItems[0]?.run_id || null;
  const detail = useApiResource(
    () => (activeRunId ? getEvaluationRun(activeRunId) : Promise.resolve(null)),
    [activeRunId],
  );
  const run = detail.data;
  const metrics = run?.metrics || {};

  const runEvaluation = async () => {
    setRunning(true);
    setRunError("");
    try {
      const created = await startEvaluationRun(datasetChoice);
      setSelectedRunId(created.run_id);
      await runs.reload();
    } catch (caught) {
      setRunError(
        caught?.response?.status === 401 || caught?.response?.status === 403
          ? "Running an evaluation requires an administrator session."
          : caught?.response?.data?.detail || "The evaluation run failed. Check the backend logs.",
      );
    } finally {
      setRunning(false);
    }
  };

  const runComparison = async () => {
    setCompareError("");
    setComparison(null);
    try {
      setComparison(await compareEvaluationRuns(compareBase, compareCandidate));
    } catch (caught) {
      setCompareError(caught?.response?.data?.detail || "Comparison failed.");
    }
  };

  const perClass = useMemo(
    () => Object.entries(metrics.classification?.per_class || {}),
    [metrics],
  );

  return (
    <div className="ws-view ws-evaluation">
      <header className="ws-view-head">
        <div className="ws-title-block">
          <p className="eyebrow">INTELLIGENCE EVALUATION</p>
          <h1>Evaluation</h1>
          <p className="ws-subtitle">
            Reproducible measurement of classification, deduplication, clustering, geography,
            importance, confidence and source verification against versioned golden datasets.
            Deterministic pipeline only — no live feeds, no model required.
          </p>
        </div>
      </header>

      <Panel title="Golden datasets" eyebrow="GROUND TRUTH">
        {datasets.error ? (
          <ErrorState error={datasets.error} onRetry={datasets.reload} />
        ) : datasets.loading && !datasets.data ? (
          <Loading label="Loading datasets" />
        ) : (
          <div className="ws-stat-grid">
            {(datasets.data?.items || []).map((item) => (
              <Stat
                key={item.dataset}
                label={`${item.dataset} v${item.version} (${item.split})`}
                value={`${item.cases} cases · ${item.reviewed_cases} reviewed · ${item.unreviewed_cases} unreviewed`}
              />
            ))}
          </div>
        )}
        <SourceNote>
          The held-out split is for measurement only. Never tune rules, prompts, or thresholds
          against it; dataset changes are versioned in backend/evaluation/datasets/CHANGELOG.md.
        </SourceNote>
      </Panel>

      <Panel
        title="Run evaluation"
        eyebrow="DETERMINISTIC"
        actions={
          <div className="ws-toolbar">
            <label className="ws-field">
              <span>Dataset</span>
              <select value={datasetChoice} onChange={(event) => setDatasetChoice(event.target.value)}>
                <option value="dev">Development (golden_dev)</option>
                <option value="holdout">Held-out (golden_holdout)</option>
              </select>
            </label>
            <button type="button" className="ws-button" onClick={runEvaluation} disabled={running}>
              {running ? "Running…" : "Run evaluation"}
            </button>
          </div>
        }
      >
        {runError && <p className="ws-error-text" role="alert">{runError}</p>}
        {datasetChoice === "holdout" && (
          <p className="ws-muted ws-small">
            Held-out run: results are recorded, but tuning against these cases is prohibited.
          </p>
        )}
      </Panel>

      {runs.error ? (
        <Panel title="Evaluation runs" eyebrow="HISTORY">
          <ErrorState error={runs.error} onRetry={runs.reload} />
        </Panel>
      ) : runs.loading && !runs.data ? (
        <Panel title="Evaluation runs" eyebrow="HISTORY">
          <Loading label="Loading evaluation runs" />
        </Panel>
      ) : runItems.length === 0 ? (
        <Panel title="Evaluation runs" eyebrow="HISTORY">
          <Empty title="No evaluation runs yet">
            Nothing has been measured yet. Run the development evaluation above to establish
            the first results — an administrator session is required.
          </Empty>
        </Panel>
      ) : (
        <>
          <Panel title="Run history" eyebrow="HISTORY" actions={
            activeRunId ? (
              <span className="ws-toolbar">
                <a className="ws-button" href={evaluationExportUrl(activeRunId, "csv")}>Export CSV</a>
                <a className="ws-button" href={evaluationExportUrl(activeRunId, "json")}>Export JSON</a>
              </span>
            ) : null
          }>
            <div className="ws-table-wrap">
              <table className="ws-table">
                <thead>
                  <tr><th>Run</th><th>Dataset</th><th>When</th><th>Passed</th><th>Failed</th><th>Macro F1</th><th></th></tr>
                </thead>
                <tbody>
                  {runItems.map((item) => (
                    <tr key={item.run_id} className={item.run_id === activeRunId ? "is-active" : ""}>
                      <td>{item.run_id}</td>
                      <td>{item.dataset?.dataset} v{item.dataset?.version}</td>
                      <td>{item.executed_at}</td>
                      <td>{item.counts?.passed}</td>
                      <td>{item.counts?.failed}</td>
                      <td>{num(item.metrics?.classification?.macro_f1)}</td>
                      <td>
                        <button type="button" className="ws-link" onClick={() => setSelectedRunId(item.run_id)}>
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {detail.loading && !run ? (
            <Loading label="Loading run details" />
          ) : run ? (
            <>
              <Panel title="Latest results" eyebrow={run.run_id}>
                <div className="ws-stat-grid">
                  <Stat label="Classification accuracy" value={pct(metrics.classification?.accuracy)} />
                  <Stat label="Classification macro F1" value={num(metrics.classification?.macro_f1)} />
                  <Stat label="Deduplication F1" value={num(metrics.deduplication?.f1)} />
                  <Stat label="Clustering pairwise F1" value={num(metrics.clustering?.pairwise_f1)} />
                  <Stat label="Country accuracy" value={pct(metrics.geography?.country_accuracy)} />
                  <Stat label="Unresolved-location accuracy" value={pct(metrics.geography?.unresolved_accuracy)} />
                  <Stat label="Importance MAE" value={num(metrics.importance?.mae, 2)} />
                  <Stat label="Confidence ECE" value={num(metrics.confidence_calibration?.ece)} />
                  <Stat label="Source verification" value={pct(metrics.source_verification?.accuracy)} />
                  <Stat label="Median coordinate error" value={
                    metrics.geography?.coordinate_error_km?.median == null
                      ? "—"
                      : `${num(metrics.geography.coordinate_error_km.median, 1)} km`
                  } />
                </div>
              </Panel>

              <div className="ws-grid-main-aside">
                <Panel title="Classification by category" eyebrow="PRECISION / RECALL / F1">
                  {perClass.length === 0 ? (
                    <Empty title="No classification metrics in this run" />
                  ) : (
                    <div className="ws-table-wrap">
                      <table className="ws-table">
                        <thead>
                          <tr><th>Category</th><th>Precision</th><th>Recall</th><th>F1</th><th>Support</th></tr>
                        </thead>
                        <tbody>
                          {perClass.map(([category, values]) => (
                            <tr key={category}>
                              <td>{category.replace(/_/g, " ")}</td>
                              <td>{num(values.precision)}</td>
                              <td>{num(values.recall)}</td>
                              <td>{num(values.f1)}</td>
                              <td>{values.support}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {(metrics.classification?.most_confused || []).length > 0 && (
                    <p className="ws-muted ws-small">
                      Most confused: {metrics.classification.most_confused
                        .map((pair) => `${pair.expected.replace(/_/g, " ")} → ${pair.predicted.replace(/_/g, " ")} (${pair.count})`)
                        .join("; ")}
                    </p>
                  )}
                </Panel>

                <Panel title="Failed cases" eyebrow="NEVER DISCARDED">
                  {(run.failures || []).length === 0 ? (
                    <Empty title="No failed cases in this run" />
                  ) : (
                    <ul className="ws-alert-list">
                      {run.failures.map((failure) => (
                        <li key={failure.case_id}>
                          <div className="ws-alert-head">
                            <Badge tone="danger">{failure.case_id}</Badge>
                            {failure.review_status && <Badge tone="muted">{failure.review_status}</Badge>}
                          </div>
                          <p className="ws-small">{(failure.errors || []).join("; ")}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              </div>

              <Panel title="Compare runs" eyebrow="REGRESSION CHECK">
                <div className="ws-toolbar">
                  <label className="ws-field">
                    <span>Baseline run</span>
                    <select value={compareBase} onChange={(event) => setCompareBase(event.target.value)}>
                      <option value="">Select run…</option>
                      {runItems.map((item) => (
                        <option key={item.run_id} value={item.run_id}>{item.run_id}</option>
                      ))}
                    </select>
                  </label>
                  <label className="ws-field">
                    <span>Candidate run</span>
                    <select value={compareCandidate} onChange={(event) => setCompareCandidate(event.target.value)}>
                      <option value="">Select run…</option>
                      {runItems.map((item) => (
                        <option key={item.run_id} value={item.run_id}>{item.run_id}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="ws-button"
                    onClick={runComparison}
                    disabled={!compareBase || !compareCandidate}
                  >
                    Compare
                  </button>
                </div>
                {compareError && <p className="ws-error-text" role="alert">{compareError}</p>}
                {comparison && (
                  <>
                    <p>
                      {comparison.regression_detected ? (
                        <Badge tone="danger">Regression beyond stored thresholds</Badge>
                      ) : (
                        <Badge tone="muted">No regression beyond stored thresholds</Badge>
                      )}
                    </p>
                    <div className="ws-table-wrap">
                      <table className="ws-table">
                        <thead>
                          <tr><th>Metric</th><th>Baseline</th><th>Candidate</th><th>Delta</th></tr>
                        </thead>
                        <tbody>
                          {Object.entries(comparison.deltas || {}).map(([name, info]) => (
                            <tr key={name}>
                              <td>{name.replace(/_/g, " ")}</td>
                              <td>{num(info.baseline)}</td>
                              <td>{num(info.candidate)}</td>
                              <td>{info.delta == null ? "—" : num(info.delta)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </Panel>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
