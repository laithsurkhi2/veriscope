"""
Train the TRUTH.AI source-usefulness model: ordinary linear regression.

    npm run ml:train
    npm run ml:train -- --train ml/data/external/my_train.csv --test ml/data/external/my_test.csv --out ml/models/external.json

    predicted_usefulness = intercept + w1·relevance_recency + w2·authority
                         + w3·evidence_quality + w4·editorial_transparency     (then clamped to 0–100 by the app)

The model is fitted on the TRAINING file only. The TEST file is loaded
separately and used only to measure the fitted model — its labels never
influence the coefficients. Features are used on their 0–100 scale (no
scaling), so each coefficient reads as "points of usefulness per feature point".

By default the result is written to lib/source-ranking/model/usefulness-model.json,
which the app loads to rank sources.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import sklearn
from sklearn.linear_model import LinearRegression

from datasets import FEATURES, DatasetError, check_no_overlap, load_source_csv, regression_metrics, rule_based_scores

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_TRAIN = ROOT / "ml/data/synthetic/source_usefulness_train.synthetic.csv"
DEFAULT_TEST = ROOT / "ml/data/synthetic/source_usefulness_test.synthetic.csv"
APP_MODEL = ROOT / "lib/source-ranking/model/usefulness-model.json"
SCHEMA = "truthai.usefulness-regression"

# Fixed feature rows whose predictions are stored with the model, so the
# TypeScript implementation can be checked against scikit-learn exactly.
PARITY_ROWS = [[0, 0, 0, 0], [100, 100, 100, 100], [50, 50, 50, 50], [90, 85, 80, 75],
               [15, 95, 70, 90], [85, 50, 25, 55], [70, 50, 85, 30], [20, 20, 20, 20]]


def rel(path: Path) -> str:
    try:
        return str(path.resolve().relative_to(ROOT))
    except ValueError:
        return str(path)


def train(train_path: Path, test_path: Path) -> dict:
    train_ds = load_source_csv(train_path)
    test_ds = load_source_csv(test_path)
    check_no_overlap(train_ds, test_ds)

    # positive=True: no factor may count AGAINST a source (a more authoritative or
    # better-evidenced source is never predicted less useful, all else equal)
    model = LinearRegression(positive=True)
    model.fit(train_ds.X, train_ds.y)          # ← the only fit; test labels are never passed in

    test_pred = np.clip(model.predict(test_ds.X), 0, 100)
    train_pred = np.clip(model.predict(train_ds.X), 0, 100)
    synthetic = train_ds.synthetic or test_ds.synthetic
    trained_at = datetime.now(timezone.utc).replace(microsecond=0).isoformat()

    return {
        "schema": SCHEMA,
        "schemaVersion": 1,
        "modelType": "LinearRegression",
        "modelVersion": f"lr-{trained_at[:10]}-{train_ds.sha256[:8]}",
        "featureNames": FEATURES,
        "target": "usefulness_score",
        "intercept": float(model.intercept_),
        "coefficients": [float(c) for c in model.coef_],
        "outputRange": [0, 100],
        "labelsOrigin": "synthetic-illustrative" if synthetic else "external",
        "trainedAt": trained_at,
        "sklearnVersion": sklearn.__version__,
        "training": {
            "file": rel(train_path), "sha256": train_ds.sha256, "rows": len(train_ds.ids),
            "synthetic": train_ds.synthetic, "fitMetrics": regression_metrics(train_ds.y, train_pred),
        },
        "evaluation": {
            "file": rel(test_path), "sha256": test_ds.sha256, "rows": len(test_ds.ids), "synthetic": test_ds.synthetic,
            "model": regression_metrics(test_ds.y, test_pred),
            "ruleBasedBaseline": regression_metrics(test_ds.y, rule_based_scores(test_ds.X)),
            "note": ("Measured against SYNTHETIC rubric labels only — not evidence of real-world accuracy."
                     if test_ds.synthetic else "Measured against the supplied held-out labels."),
        },
        "parityRows": [{"features": r, "prediction": float(p)} for r, p in zip(PARITY_ROWS, model.predict(np.array(PARITY_ROWS, dtype=float)))],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--train", type=Path, default=DEFAULT_TRAIN, help="training CSV")
    parser.add_argument("--test", type=Path, default=DEFAULT_TEST, help="held-out test CSV (never used for fitting)")
    parser.add_argument("--out", type=Path, default=APP_MODEL, help=f"model JSON (default: the app's model, {rel(APP_MODEL)})")
    args = parser.parse_args(argv)

    try:
        artifact = train(args.train, args.test)
    except DatasetError as e:
        print(f"NOT TRAINED — invalid dataset:\n{e}", file=sys.stderr)
        return 2

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(artifact, indent=2) + "\n", encoding="utf8")

    ev = artifact["evaluation"]
    w = dict(zip(FEATURES, artifact["coefficients"]))
    print(f"Model {artifact['modelVersion']} ({artifact['labelsOrigin']} labels) → {rel(args.out)}")
    print(f"  trained on {artifact['training']['rows']} rows from {artifact['training']['file']}")
    print(f"  predicted_usefulness = {artifact['intercept']:.4f}"
          + "".join(f" {'+' if c >= 0 else '−'} {abs(c):.4f}×{n}" for n, c in w.items()))
    print(f"  held-out test ({ev['rows']} rows, {ev['file']}):")
    print(f"    model:               MAE {ev['model']['mae']}  RMSE {ev['model']['rmse']}  R² {ev['model']['r2']}")
    print(f"    rule-based baseline: MAE {ev['ruleBasedBaseline']['mae']}  RMSE {ev['ruleBasedBaseline']['rmse']}  R² {ev['ruleBasedBaseline']['r2']}")
    print(f"  {ev['note']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
