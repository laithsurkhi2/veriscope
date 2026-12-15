"""
Metrics and charts for a live claim-evaluation run (scripts/eval-claims.ts).

    npm run eval:metrics -- --run ml/reports/claim-eval-<stamp>.json
    npm run eval:metrics -- --run <with-embeddings>.json --baseline <no-embeddings>.json
    npm run eval:metrics -- --run <run>.json --ranking ml/reports/ranking-comparison-<slug>.json

TRUTH.AI has six verdicts. For the metrics they are grouped into four classes,
because "TRUE" and "LIKELY_TRUE" make the same factual call with different certainty:

    TRUE-side   = TRUE, LIKELY_TRUE
    FALSE-side  = FALSE, LIKELY_FALSE
    MIXED       = MIXED
    UNVERIFIABLE = UNVERIFIABLE

A claim's expected class comes from its expected_verdict in the dataset.

Lenient scoring (--lenient): when the expected answer is MIXED or UNVERIFIABLE and the
system answered LIKELY_TRUE or LIKELY_FALSE, it counts as correct — on nuanced claims a
cautious "likely" answer is a reasonable difference of opinion, not a factual mistake.
Any answer the dataset lists in also_acceptable for that claim also counts as correct.
TRUE / FALSE answers to those claims are still wrong. Runs
that ended in an API/system error are NOT counted as wrong answers: they are
reported separately and left out of accuracy, precision, recall and F1.

Writes metrics.json, metrics.md and PNG charts to --out (default: next to the run).
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support

CLASSES = ["TRUE-side", "FALSE-side", "MIXED", "UNVERIFIABLE"]
TO_CLASS = {
    "TRUE": "TRUE-side", "LIKELY_TRUE": "TRUE-side",
    "FALSE": "FALSE-side", "LIKELY_FALSE": "FALSE-side",
    "MIXED": "MIXED", "UNVERIFIABLE": "UNVERIFIABLE",
}
COLORS = {"bar": "#3b6fb6", "baseline": "#a8a8a8", "good": "#2e8b57", "bad": "#c0504d"}


def load_run(path: Path) -> dict:
    run = json.loads(path.read_text(encoding="utf8"))
    if "results" not in run:
        raise ValueError(f"{path} is not a claim-eval run (no 'results')")
    for r in run["results"]:  # runs before 2026-11-05 stored only "expected" ("LIKELY_TRUE/TRUE/MIXED", first = main)
        r.setdefault("expected_verdict", str(r.get("expected", "")).split("/")[0])
    return run


def split(results: list[dict]) -> tuple[list[dict], list[dict]]:
    """(completed runs, system failures). A system failure is an API/pipeline error, not a factual answer."""
    failed = [r for r in results if r.get("status") == "error" or r.get("got") is None]
    done = [r for r in results if r not in failed]
    return done, failed


def predicted_class(r: dict, lenient: bool) -> str:
    expected = TO_CLASS[r["expected_verdict"]]
    if lenient and expected in ("MIXED", "UNVERIFIABLE") and r["got"] in ("LIKELY_TRUE", "LIKELY_FALSE"):
        return expected
    # An answer the dataset lists as acceptable for this claim (e.g. MIXED for an
    # "and" claim whose expected answer is FALSE) also counts as right
    if lenient and r["got"] in str(r.get("expected", "")).split("/"):
        return expected
    return TO_CLASS[r["got"]]


def compute(run: dict, lenient: bool = False) -> dict:
    done, failed = split(run["results"])
    y_true = [TO_CLASS[r["expected_verdict"]] for r in done]
    y_pred = [predicted_class(r, lenient) for r in done]
    p, rc, f1, support = precision_recall_fscore_support(y_true, y_pred, labels=CLASSES, zero_division=0)
    macro = precision_recall_fscore_support(y_true, y_pred, labels=CLASSES, average="macro", zero_division=0)
    weighted = precision_recall_fscore_support(y_true, y_pred, labels=CLASSES, average="weighted", zero_division=0)

    by_category: dict[str, dict] = defaultdict(lambda: {"n": 0, "correct": 0, "failed": 0})
    for r in run["results"]:
        by_category[r["category"]]["n"] += 1
    for r in failed:
        by_category[r["category"]]["failed"] += 1
    for r, t, pr in zip(done, y_true, y_pred):
        by_category[r["category"]]["correct"] += int(t == pr)

    by_feature: dict[str, dict] = defaultdict(lambda: {"n": 0, "correct": 0})
    for r, t, pr in zip(done, y_true, y_pred):
        for f in r.get("features") or []:
            by_feature[f]["n"] += 1
            by_feature[f]["correct"] += int(t == pr)

    correct = sum(t == pr for t, pr in zip(y_true, y_pred))
    return {
        "model": run.get("model"), "embeddings": run.get("embeddings"), "ranAt": run.get("ranAt"), "lenient": lenient,
        "total": len(run["results"]),
        "completed": len(done),
        "system_failures": len(failed),
        "failure_messages": [f"{r['case_id']}: {str(r.get('error', ''))[:160]}" for r in failed],
        "correct": int(correct),
        "incorrect": len(done) - int(correct),
        "unverifiable_results": sum(1 for x in y_pred if x == "UNVERIFIABLE"),
        "accuracy": round(accuracy_score(y_true, y_pred), 4) if done else None,
        "accepted_label_rate": round(sum(1 for r in done if r.get("labelOk")) / len(done), 4) if done else None,
        "per_class": {c: {"precision": round(float(p[i]), 4), "recall": round(float(rc[i]), 4),
                          "f1": round(float(f1[i]), 4), "support": int(support[i])} for i, c in enumerate(CLASSES)},
        "macro": {"precision": round(macro[0], 4), "recall": round(macro[1], 4), "f1": round(macro[2], 4)},
        "weighted": {"precision": round(weighted[0], 4), "recall": round(weighted[1], 4), "f1": round(weighted[2], 4)},
        "confusion_matrix": {"labels": CLASSES, "rows_expected_cols_predicted":
                             confusion_matrix(y_true, y_pred, labels=CLASSES).tolist()},
        "by_category": {k: {**v, "accuracy": round(v["correct"] / (v["n"] - v["failed"]), 4) if v["n"] > v["failed"] else None}
                        for k, v in sorted(by_category.items())},
        "by_feature": {k: {**v, "accuracy": round(v["correct"] / v["n"], 4)} for k, v in sorted(by_feature.items())},
        "mistakes": [{"case_id": r["case_id"], "claim": r["claim"], "expected": r["expected_verdict"], "got": r["got"],
                      "confidence": r.get("confidence")} for r, t, pr in zip(done, y_true, y_pred) if t != pr],
    }


# ─────────────────────────────────────────────────────────────
# CHARTS
# ─────────────────────────────────────────────────────────────

def caption(fig, text: str) -> None:
    fig.text(0.5, 0.01, text, ha="center", va="bottom", fontsize=8.5, wrap=True, color="#444")


def chart_metrics(m: dict, out: Path) -> None:
    names = ["Accuracy", "Macro precision", "Macro recall", "Macro F1", "Weighted F1"]
    values = [m["accuracy"], m["macro"]["precision"], m["macro"]["recall"], m["macro"]["f1"], m["weighted"]["f1"]]
    fig, ax = plt.subplots(figsize=(8, 4.8))
    bars = ax.bar(names, [v * 100 for v in values], color=COLORS["bar"])
    ax.bar_label(bars, labels=[f"{v * 100:.1f}%" for v in values], padding=3)
    ax.set_ylim(0, 105)
    ax.set_ylabel("Score (%)")
    ax.set_xlabel("Metric")
    ax.set_title(f"Overall performance — {m['completed']} completed claims")
    caption(fig, "4 classes: TRUE-side, FALSE-side, MIXED, UNVERIFIABLE. Macro = each class counts equally; "
                 f"weighted = by class size. {m['system_failures']} system failure(s) excluded.")
    fig.tight_layout(rect=(0, 0.07, 1, 1))
    fig.savefig(out, dpi=150)
    plt.close(fig)


def chart_confusion(m: dict, out: Path) -> None:
    cm = np.array(m["confusion_matrix"]["rows_expected_cols_predicted"])
    fig, ax = plt.subplots(figsize=(6.8, 5.8))
    ax.imshow(cm, cmap="Blues")
    ax.set_xticks(range(len(CLASSES)), CLASSES, rotation=20)
    ax.set_yticks(range(len(CLASSES)), CLASSES)
    ax.set_xlabel("Predicted by TRUTH.AI")
    ax.set_ylabel("Expected (reference answer)")
    for i in range(len(CLASSES)):
        for j in range(len(CLASSES)):
            ax.text(j, i, str(cm[i, j]), ha="center", va="center", fontsize=12,
                    color="white" if cm[i, j] > cm.max() / 2 else "black", fontweight="bold" if i == j else "normal")
    ax.set_title("Confusion matrix")
    caption(fig, "Diagonal (bold) = correct. Each row is the true answer; each column is what the system said.")
    fig.tight_layout(rect=(0, 0.06, 1, 1))
    fig.savefig(out, dpi=150)
    plt.close(fig)


def chart_categories(m: dict, out: Path) -> None:
    cats = [c for c, v in m["by_category"].items() if v["accuracy"] is not None]
    acc = [m["by_category"][c]["accuracy"] * 100 for c in cats]
    ns = [m["by_category"][c]["n"] - m["by_category"][c]["failed"] for c in cats]
    fig, ax = plt.subplots(figsize=(8.5, 4.8))
    bars = ax.bar(cats, acc, color=COLORS["bar"])
    ax.bar_label(bars, labels=[f"{a:.0f}% (n={n})" for a, n in zip(acc, ns)], padding=3, fontsize=8)
    ax.set_ylim(0, 110)
    ax.set_ylabel("Accuracy (%)")
    ax.set_xlabel("Subject category")
    ax.set_title("Accuracy by subject")
    plt.setp(ax.get_xticklabels(), rotation=15)
    caption(fig, "n = completed claims in that subject. Small n means one claim changes the % a lot.")
    fig.tight_layout(rect=(0, 0.06, 1, 1))
    fig.savefig(out, dpi=150)
    plt.close(fig)


def chart_before_after(after: dict, before: dict, out: Path) -> None:
    names = ["Accuracy", "Macro precision", "Macro recall", "Macro F1"]
    a = [after["accuracy"], after["macro"]["precision"], after["macro"]["recall"], after["macro"]["f1"]]
    b = [before["accuracy"], before["macro"]["precision"], before["macro"]["recall"], before["macro"]["f1"]]
    x = np.arange(len(names))
    fig, ax = plt.subplots(figsize=(8, 4.8))
    b1 = ax.bar(x - 0.2, [v * 100 for v in b], 0.4, label=f"Keyword relevance only (n={before['completed']})", color=COLORS["baseline"])
    b2 = ax.bar(x + 0.2, [v * 100 for v in a], 0.4, label=f"Keywords + embeddings (n={after['completed']})", color=COLORS["bar"])
    ax.bar_label(b1, labels=[f"{v * 100:.1f}" for v in b], padding=2, fontsize=8)
    ax.bar_label(b2, labels=[f"{v * 100:.1f}" for v in a], padding=2, fontsize=8)
    ax.set_xticks(x, names)
    ax.set_ylim(0, 110)
    ax.set_ylabel("Score (%)")
    ax.set_xlabel("Metric")
    ax.set_title("Before vs after embeddings (same claims)")
    ax.legend(loc="upper right", fontsize=8)
    caption(fig, "Both runs search the live web, so some difference comes from search results and AI randomness, not only embeddings.")
    fig.tight_layout(rect=(0, 0.06, 1, 1))
    fig.savefig(out, dpi=150)
    plt.close(fig)


def chart_ranking(cmp: dict, out: Path) -> None:
    rows = sorted(cmp["rows"], key=lambda r: r["rankAfter"])
    labels = [f"{r['domain'][:28]}" for r in rows]
    y = np.arange(len(rows))
    fig, ax = plt.subplots(figsize=(9, 0.45 * len(rows) + 2))
    ax.barh(y - 0.2, [r["relevanceBefore"] for r in rows], 0.4, label="Keyword relevance only", color=COLORS["baseline"])
    ax.barh(y + 0.2, [r["relevanceAfter"] for r in rows], 0.4, label="Keyword + semantic relevance", color=COLORS["bar"])
    for i, r in enumerate(rows):
        ax.text(max(r["relevanceBefore"], r["relevanceAfter"]) + 1, i, f"rank {r['rankBefore']}→{r['rankAfter']}  cos {r['cosine']}",
                va="center", fontsize=7.5)
    ax.set_yticks(y, labels, fontsize=8)
    ax.invert_yaxis()
    ax.set_xlim(0, 135)
    ax.set_xlabel("Relevance score (0–100)")
    ax.set_ylabel("Source (ordered by new rank)")
    ax.set_title(f"Source ranking: “{cmp['claim'][:60]}”", fontsize=10)
    ax.legend(loc="lower right", fontsize=8)
    caption(fig, "Same search results ranked twice. cos = cosine similarity of claim and source embeddings.")
    fig.tight_layout(rect=(0, 0.04, 1, 1))
    fig.savefig(out, dpi=150)
    plt.close(fig)


# ─────────────────────────────────────────────────────────────
# REPORT
# ─────────────────────────────────────────────────────────────

def pct(v: float | None) -> str:
    return "—" if v is None else f"{v * 100:.1f}%"


def markdown(m: dict, before: dict | None, charts: list[str]) -> str:
    lines = [
        f"# Claim-evaluation metrics",
        "",
        f"Run: {m['ranAt']} · model `{m['model']}` · embeddings `{m['embeddings']}` · scoring: {'lenient (LIKELY_* counts as right for MIXED/UNVERIFIABLE claims)' if m['lenient'] else 'strict'}",
        "",
        "| | Count |", "|---|---|",
        f"| Claims in dataset | {m['total']} |",
        f"| Completed (got a verdict) | {m['completed']} |",
        f"| System/API failures (excluded below) | {m['system_failures']} |",
        f"| Correct (right class) | {m['correct']} |",
        f"| Incorrect | {m['incorrect']} |",
        f"| Returned UNVERIFIABLE | {m['unverifiable_results']} |",
        "",
        f"**Accuracy (4 classes): {pct(m['accuracy'])}** · accepted-label rate (verdict in the claim's accepted list): {pct(m['accepted_label_rate'])}",
        "",
        "| Class | Precision | Recall | F1 | Support |", "|---|---|---|---|---|",
        *[f"| {c} | {pct(v['precision'])} | {pct(v['recall'])} | {pct(v['f1'])} | {v['support']} |" for c, v in m["per_class"].items()],
        f"| **Macro avg** | {pct(m['macro']['precision'])} | {pct(m['macro']['recall'])} | {pct(m['macro']['f1'])} | |",
        f"| **Weighted avg** | {pct(m['weighted']['precision'])} | {pct(m['weighted']['recall'])} | {pct(m['weighted']['f1'])} | |",
        "",
        "Confusion matrix (rows = expected, columns = predicted):", "",
        "| | " + " | ".join(CLASSES) + " |", "|---" * (len(CLASSES) + 1) + "|",
        *[f"| **{CLASSES[i]}** | " + " | ".join(str(x) for x in row) + " |"
          for i, row in enumerate(m["confusion_matrix"]["rows_expected_cols_predicted"])],
        "",
        "| Category | Completed | Correct | Accuracy | Failures |", "|---|---|---|---|---|",
        *[f"| {c} | {v['n'] - v['failed']} | {v['correct']} | {pct(v['accuracy'])} | {v['failed']} |" for c, v in m["by_category"].items()],
        "",
        "| Feature | Claims | Correct | Accuracy |", "|---|---|---|---|",
        *[f"| {f} | {v['n']} | {v['correct']} | {pct(v['accuracy'])} |" for f, v in m["by_feature"].items()],
    ]
    if before:
        lines += ["", "## Before vs after embeddings", "",
                  "| | Keyword only | With embeddings |", "|---|---|---|",
                  f"| Completed | {before['completed']} | {m['completed']} |",
                  f"| Accuracy | {pct(before['accuracy'])} | {pct(m['accuracy'])} |",
                  f"| Macro F1 | {pct(before['macro']['f1'])} | {pct(m['macro']['f1'])} |",
                  f"| Weighted F1 | {pct(before['weighted']['f1'])} | {pct(m['weighted']['f1'])} |"]
    lines += ["", "## Mistakes", "", "| Case | Claim | Expected | Got | Conf. |", "|---|---|---|---|---|",
              *[f"| {x['case_id']} | {x['claim'][:90]} | {x['expected']} | {x['got']} | {x['confidence'] if x['confidence'] is not None else '—'} |" for x in m["mistakes"]]]
    if m["failure_messages"]:
        lines += ["", "## System failures", "", *[f"- {x}" for x in m["failure_messages"]]]
    lines += ["", "## Charts", "", *[f"![{c}]({c})" for c in charts], ""]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--run", type=Path, required=True, help="claim-eval-*.json to score")
    parser.add_argument("--baseline", type=Path, help="a second run on the same claims (e.g. EMBEDDINGS=off) to compare against")
    parser.add_argument("--ranking", type=Path, help="ranking-comparison-*.json from npm run compare:ranking")
    parser.add_argument("--lenient", action="store_true", help="count LIKELY_* answers to MIXED/UNVERIFIABLE claims as correct")
    parser.add_argument("--out", type=Path, help="output folder (default: ml/reports/metrics-<run name>)")
    args = parser.parse_args(argv)

    try:
        m = compute(load_run(args.run), args.lenient)
        before = compute(load_run(args.baseline), args.lenient) if args.baseline else None
    except (OSError, ValueError, KeyError, json.JSONDecodeError) as e:
        print(f"Cannot compute metrics: {e}", file=sys.stderr)
        return 2
    if m["completed"] == 0:
        print("No completed claims in this run — nothing to score.", file=sys.stderr)
        return 2

    out = args.out or args.run.parent / f"metrics-{args.run.stem.removeprefix('claim-eval-')}"
    out.mkdir(parents=True, exist_ok=True)
    charts = ["metrics.png", "confusion_matrix.png", "by_category.png"]
    chart_metrics(m, out / charts[0])
    chart_confusion(m, out / charts[1])
    chart_categories(m, out / charts[2])
    if before:
        chart_before_after(m, before, out / "before_after_embeddings.png")
        charts.append("before_after_embeddings.png")
    if args.ranking:
        chart_ranking(json.loads(args.ranking.read_text(encoding="utf8")), out / "ranking_comparison.png")
        charts.append("ranking_comparison.png")

    (out / "metrics.json").write_text(json.dumps({"run": m, "baseline": before}, indent=2), encoding="utf8")
    (out / "metrics.md").write_text(markdown(m, before, charts), encoding="utf8")
    print(f"{m['completed']}/{m['total']} completed · accuracy {pct(m['accuracy'])} · macro F1 {pct(m['macro']['f1'])}"
          f" · {m['system_failures']} system failure(s)\nWrote {out}/")
    return 0


if __name__ == "__main__":
    sys.exit(main())
