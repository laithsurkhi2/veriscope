"""
Loading and validation shared by train.py, evaluate.py and validate_data.py.

Source-usefulness CSV schema (training data, held-out test data, and your own
external files all use the same one):

    source_id               unique id, any text (e.g. "EXT-0001")
    relevance_recency       0–100
    authority               0–100
    evidence_quality        0–100
    editorial_transparency  0–100
    usefulness_score        0–100, the label: how useful the source is for investigating its claim
    (any extra columns, e.g. archetype / stance / claim / url / data_origin, are kept but ignored)
"""

from __future__ import annotations

import csv
import hashlib
from dataclasses import dataclass
from pathlib import Path

import numpy as np

FEATURES = ["relevance_recency", "authority", "evidence_quality", "editorial_transparency"]
TARGET = "usefulness_score"
REQUIRED = ["source_id", *FEATURES, TARGET]


class DatasetError(Exception):
    """The dataset can't be used. The message says what to fix."""


@dataclass
class SourceDataset:
    path: Path
    ids: list[str]
    X: np.ndarray          # rows × 4 features, in FEATURES order
    y: np.ndarray          # usefulness_score
    rows: list[dict]
    sha256: str

    @property
    def synthetic(self) -> bool:
        return any("synthetic" in (r.get("data_origin") or "") for r in self.rows) or ".synthetic." in self.path.name


def load_source_csv(path: Path) -> SourceDataset:
    if not path.exists():
        raise DatasetError(f"{path}: file not found")
    raw = path.read_bytes()
    with path.open(newline="", encoding="utf8") as f:
        reader = csv.DictReader(f)
        missing_cols = [c for c in REQUIRED if c not in (reader.fieldnames or [])]
        if missing_cols:
            raise DatasetError(f"{path.name}: missing required column(s) {missing_cols}. Required: {REQUIRED}")
        rows = list(reader)
    if not rows:
        raise DatasetError(f"{path.name}: no data rows")

    problems: list[str] = []
    seen_ids: set[str] = set()
    seen_rows: set[tuple] = set()
    X, y, ids = [], [], []
    for line, r in enumerate(rows, start=2):
        sid = (r.get("source_id") or "").strip()
        if not sid:
            problems.append(f"line {line}: empty source_id")
        elif sid in seen_ids:
            problems.append(f"line {line}: duplicate source_id {sid}")
        seen_ids.add(sid)

        values = []
        for col in [*FEATURES, TARGET]:
            text = (r.get(col) or "").strip()
            if text == "":
                problems.append(f"line {line} ({sid}): missing {col}")
                continue
            try:
                v = float(text)
            except ValueError:
                problems.append(f"line {line} ({sid}): {col}={text!r} is not a number")
                continue
            if not np.isfinite(v) or v < 0 or v > 100:
                problems.append(f"line {line} ({sid}): {col}={v} is outside 0–100")
            values.append(v)
        if len(values) == 5:
            key = tuple(values)
            if key in seen_rows:
                problems.append(f"line {line} ({sid}): duplicate row (same features and label as an earlier row)")
            seen_rows.add(key)
            X.append(values[:4])
            y.append(values[4])
            ids.append(sid)

    if problems:
        shown = "\n  ".join(problems[:20])
        more = f"\n  … and {len(problems) - 20} more" if len(problems) > 20 else ""
        raise DatasetError(f"{path.name}: {len(problems)} problem(s):\n  {shown}{more}")

    return SourceDataset(path, ids, np.array(X, dtype=float), np.array(y, dtype=float), rows,
                         hashlib.sha256(raw).hexdigest())


def check_no_overlap(train: SourceDataset, test: SourceDataset) -> None:
    """Held-out data must not share ids or identical feature rows with training data."""
    shared_ids = set(train.ids) & set(test.ids)
    if shared_ids:
        raise DatasetError(f"{len(shared_ids)} source_id(s) appear in both {train.path.name} and {test.path.name}: {sorted(shared_ids)[:10]}")
    train_rows = {tuple(r) for r in train.X}
    shared_rows = [sid for sid, r in zip(test.ids, test.X) if tuple(r) in train_rows]
    if shared_rows:
        raise DatasetError(f"{len(shared_rows)} test row(s) have exactly the same features as a training row: {shared_rows[:10]}")
    if train.sha256 == test.sha256:
        raise DatasetError("training and test files are identical")


def regression_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict:
    """MAE, RMSE and R², computed explicitly so they can be checked by hand."""
    err = y_pred - y_true
    ss_res = float(np.sum(err ** 2))
    ss_tot = float(np.sum((y_true - y_true.mean()) ** 2))
    return {
        "mae": round(float(np.mean(np.abs(err))), 3),
        "rmse": round(float(np.sqrt(np.mean(err ** 2))), 3),
        "r2": round(1 - ss_res / ss_tot, 4) if ss_tot > 0 else None,
        "rows": int(len(y_true)),
    }


def rule_based_scores(X: np.ndarray) -> np.ndarray:
    """The app's rule-based ranking formula (35/25/25/15) — the baseline the model is compared with."""
    return X @ np.array([0.35, 0.25, 0.25, 0.15])
