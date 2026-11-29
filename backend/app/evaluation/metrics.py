"""Evaluation metrics, pure standard library.

Every function is deterministic and independently unit-tested with
hand-computed examples (backend/tests/test_evaluation.py). No
scikit-learn dependency: the formulas used here are small and their
definitions are documented in docs/architecture/intelligence-evaluation.md.
"""

from __future__ import annotations

import math
from collections import Counter, defaultdict


def _safe_div(numerator: float, denominator: float) -> float:
    return numerator / denominator if denominator else 0.0


# ----------------------------------------------------------------------
# Classification
# ----------------------------------------------------------------------

def classification_metrics(y_true: list[str], y_pred: list[str]) -> dict:
    """Accuracy, per-class precision/recall/F1, macro & weighted F1,
    and a confusion matrix (rows = expected, columns = predicted)."""
    labels = sorted(set(y_true) | set(y_pred))
    confusion: dict[str, dict[str, int]] = {
        label: {other: 0 for other in labels} for label in labels
    }
    correct = 0
    for truth, predicted in zip(y_true, y_pred):
        confusion[truth][predicted] += 1
        if truth == predicted:
            correct += 1

    per_class: dict[str, dict] = {}
    for label in labels:
        tp = confusion[label][label]
        fp = sum(confusion[other][label] for other in labels if other != label)
        fn = sum(confusion[label][other] for other in labels if other != label)
        support = sum(confusion[label].values())
        precision = _safe_div(tp, tp + fp)
        recall = _safe_div(tp, tp + fn)
        f1 = _safe_div(2 * precision * recall, precision + recall)
        per_class[label] = {
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1": round(f1, 4),
            "support": support,
        }

    total = len(y_true)
    macro_f1 = _safe_div(sum(c["f1"] for c in per_class.values()), len(per_class))
    weighted_f1 = _safe_div(
        sum(c["f1"] * c["support"] for c in per_class.values()), total
    )
    confused_pairs = Counter()
    for truth, row in confusion.items():
        for predicted, count in row.items():
            if truth != predicted and count:
                confused_pairs[(truth, predicted)] += count

    return {
        "accuracy": round(_safe_div(correct, total), 4),
        "macro_f1": round(macro_f1, 4),
        "weighted_f1": round(weighted_f1, 4),
        "per_class": per_class,
        "confusion_matrix": confusion,
        "most_confused": [
            {"expected": pair[0], "predicted": pair[1], "count": count}
            for pair, count in confused_pairs.most_common(5)
        ],
        "total": total,
        "correct": correct,
    }


# ----------------------------------------------------------------------
# Pair decisions (deduplication)
# ----------------------------------------------------------------------

def pair_decision_metrics(decisions: list[tuple[bool, bool]]) -> dict:
    """Precision/recall/F1/FPR/FNR over (expected_duplicate, predicted)."""
    tp = sum(1 for e, p in decisions if e and p)
    fp = sum(1 for e, p in decisions if not e and p)
    fn = sum(1 for e, p in decisions if e and not p)
    tn = sum(1 for e, p in decisions if not e and not p)
    precision = _safe_div(tp, tp + fp)
    recall = _safe_div(tp, tp + fn)
    return {
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(_safe_div(2 * precision * recall, precision + recall), 4),
        "false_positive_rate": round(_safe_div(fp, fp + tn), 4),
        "false_negative_rate": round(_safe_div(fn, fn + tp), 4),
        "tp": tp, "fp": fp, "fn": fn, "tn": tn, "total": len(decisions),
    }


# ----------------------------------------------------------------------
# Clustering
# ----------------------------------------------------------------------

def _comb2(n: int) -> int:
    return n * (n - 1) // 2


def pairwise_clustering_metrics(true_labels: list, pred_labels: list) -> dict:
    """Pairwise precision/recall/F1, cluster purity, and ARI.

    Two items form a positive pair when they share a label. ARI is
    the Adjusted Rand Index (chance-corrected agreement), computed
    from the contingency table of true x predicted clusters.
    """
    n = len(true_labels)
    tp = fp = fn = 0
    for i in range(n):
        for j in range(i + 1, n):
            same_true = true_labels[i] == true_labels[j]
            same_pred = pred_labels[i] == pred_labels[j]
            if same_true and same_pred:
                tp += 1
            elif same_pred:
                fp += 1
            elif same_true:
                fn += 1
    precision = _safe_div(tp, tp + fp)
    recall = _safe_div(tp, tp + fn)

    # Purity: for each predicted cluster, the share of its majority
    # true label, averaged over all items.
    clusters: dict[object, list] = defaultdict(list)
    for truth, predicted in zip(true_labels, pred_labels):
        clusters[predicted].append(truth)
    purity = _safe_div(
        sum(Counter(members).most_common(1)[0][1] for members in clusters.values()),
        n,
    )

    # ARI via contingency table.
    contingency: dict[tuple, int] = Counter(zip(true_labels, pred_labels))
    true_counts = Counter(true_labels)
    pred_counts = Counter(pred_labels)
    sum_comb = sum(_comb2(v) for v in contingency.values())
    sum_true = sum(_comb2(v) for v in true_counts.values())
    sum_pred = sum(_comb2(v) for v in pred_counts.values())
    total_pairs = _comb2(n)
    expected = _safe_div(sum_true * sum_pred, total_pairs) if total_pairs else 0.0
    max_index = (sum_true + sum_pred) / 2
    ari = _safe_div(sum_comb - expected, max_index - expected) if max_index != expected else 1.0

    return {
        "pairwise_precision": round(precision, 4),
        "pairwise_recall": round(recall, 4),
        "pairwise_f1": round(_safe_div(2 * precision * recall, precision + recall), 4),
        "purity": round(purity, 4),
        "adjusted_rand_index": round(ari, 4),
        "true_clusters": len(true_counts),
        "predicted_clusters": len(pred_counts),
    }


# ----------------------------------------------------------------------
# Importance scoring
# ----------------------------------------------------------------------

def _ranks(values: list[float]) -> list[float]:
    """Average ranks (1-based), ties share the mean rank."""
    order = sorted(range(len(values)), key=lambda i: values[i])
    ranks = [0.0] * len(values)
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and values[order[j + 1]] == values[order[i]]:
            j += 1
        mean_rank = (i + j) / 2 + 1
        for k in range(i, j + 1):
            ranks[order[k]] = mean_rank
        i = j + 1
    return ranks


def _pearson(xs: list[float], ys: list[float]) -> float:
    n = len(xs)
    if n == 0:
        return 0.0
    mean_x = sum(xs) / n
    mean_y = sum(ys) / n
    cov = sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, ys))
    var_x = sum((x - mean_x) ** 2 for x in xs)
    var_y = sum((y - mean_y) ** 2 for y in ys)
    if var_x == 0 or var_y == 0:
        return 0.0
    return cov / math.sqrt(var_x * var_y)


def importance_band(score: float) -> str:
    """Band convention used across the evaluation docs: 0-3 low,
    4-6 medium, 7-10 high (on the platform's 0-10 importance scale)."""
    if score >= 7:
        return "high"
    if score >= 4:
        return "medium"
    return "low"


def importance_metrics(expected: list[float], predicted: list[float]) -> dict:
    n = len(expected)
    errors = [abs(e - p) for e, p in zip(expected, predicted)]
    mae = _safe_div(sum(errors), n)
    rmse = math.sqrt(_safe_div(sum(e * e for e in errors), n))
    exact = sum(1 for e, p in zip(expected, predicted) if e == p)
    within_one = sum(1 for e, err in zip(expected, errors) if err <= 1)
    band_hits = sum(
        1 for e, p in zip(expected, predicted)
        if importance_band(e) == importance_band(p)
    )
    return {
        "mae": round(mae, 4),
        "rmse": round(rmse, 4),
        "spearman": round(_pearson(_ranks(expected), _ranks(predicted)), 4),
        "exact_accuracy": round(_safe_div(exact, n), 4),
        "within_one_accuracy": round(_safe_div(within_one, n), 4),
        "band_accuracy": round(_safe_div(band_hits, n), 4),
        "total": n,
    }


# ----------------------------------------------------------------------
# Confidence calibration
# ----------------------------------------------------------------------

def calibration_metrics(
    confidences: list[float], outcomes: list[bool], bins: int = 10
) -> dict:
    """Expected Calibration Error, Brier score, and reliability bins.

    `outcomes` is the binary "was the system's conclusion correct"
    signal. ECE is the bin-size-weighted gap between mean confidence
    and observed accuracy. This measures calibration of the score,
    not truth: see the methodology doc for the exact outcome used.
    """
    n = len(confidences)
    brier = _safe_div(
        sum((c - (1.0 if o else 0.0)) ** 2 for c, o in zip(confidences, outcomes)), n
    )
    buckets: list[dict] = []
    ece = 0.0
    for b in range(bins):
        low, high = b / bins, (b + 1) / bins
        members = [
            (c, o) for c, o in zip(confidences, outcomes)
            if (low <= c < high) or (b == bins - 1 and c == 1.0)
        ]
        if not members:
            buckets.append({"bin": f"{low:.1f}-{high:.1f}", "count": 0,
                            "mean_confidence": None, "accuracy": None})
            continue
        mean_conf = sum(c for c, _ in members) / len(members)
        accuracy = sum(1 for _, o in members if o) / len(members)
        ece += (len(members) / n) * abs(mean_conf - accuracy) if n else 0.0
        buckets.append({
            "bin": f"{low:.1f}-{high:.1f}",
            "count": len(members),
            "mean_confidence": round(mean_conf, 4),
            "accuracy": round(accuracy, 4),
        })
    return {
        "ece": round(ece, 4),
        "brier_score": round(brier, 4),
        "reliability_bins": buckets,
        "total": n,
    }


# ----------------------------------------------------------------------
# Timing summaries
# ----------------------------------------------------------------------

def timing_summary(durations_ms: list[float]) -> dict:
    if not durations_ms:
        return {"count": 0, "mean_ms": None, "median_ms": None, "p95_ms": None}
    ordered = sorted(durations_ms)
    n = len(ordered)
    median = ordered[n // 2] if n % 2 else (ordered[n // 2 - 1] + ordered[n // 2]) / 2
    p95_index = min(n - 1, math.ceil(0.95 * n) - 1)
    return {
        "count": n,
        "mean_ms": round(sum(ordered) / n, 3),
        "median_ms": round(median, 3),
        "p95_ms": round(ordered[p95_index], 3),
    }
