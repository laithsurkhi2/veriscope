"""
Evaluate a saved model on a held-out source-usefulness CSV (never trains).

    npm run ml:evaluate                                           # app model on the synthetic test set
    npm run ml:evaluate -- --test ml/data/external/my_test.csv    # app model on your own labelled data
    npm run ml:evaluate -- --model ml/models/external.json --test ml/data/external/my_test.csv
    npm run ml:evaluate -- --out ml/reports/usefulness_test_predictions.csv   # also save every row's predictions

Prints MAE / RMSE / R² for the model and for the rule-based 35/25/25/15
formula on the same rows, so two models (or model vs. rules) can be compared
fairly on the same held-out data.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np

from datasets import FEATURES, DatasetError, load_source_csv, regression_metrics, rule_based_scores

ROOT = Path(__file__).resolve().parents[1]


def predict(model: dict, X: np.ndarray) -> np.ndarray:
    if model.get("featureNames") != FEATURES:
        raise DatasetError(f"model features {model.get('featureNames')} do not match {FEATURES}")
    return np.clip(model["intercept"] + X @ np.array(model["coefficients"]), 0, 100)


def save_predictions(out: Path, test_csv: Path, y: np.ndarray, pred: np.ndarray, rules: np.ndarray) -> None:
    import csv
    with test_csv.open(encoding="utf8") as f:
        rows = list(csv.DictReader(f))
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", encoding="utf8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["source_id", "archetype", *FEATURES, "actual", "model_pred", "model_error", "rules_pred", "rules_error"])
        for r, a, p, b in zip(rows, y, pred, rules):
            w.writerow([r["source_id"], r.get("archetype", ""), *(r[k] for k in FEATURES),
                        round(a, 1), round(p, 1), round(p - a, 1), round(b, 1), round(b - a, 1)])


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--model", type=Path, default=ROOT / "lib/source-ranking/model/usefulness-model.json")
    parser.add_argument("--test", type=Path, default=ROOT / "ml/data/synthetic/source_usefulness_test.synthetic.csv")
    parser.add_argument("--out", type=Path, help="also write each row's actual vs. predicted scores to this CSV")
    args = parser.parse_args(argv)

    try:
        model = json.loads(args.model.read_text(encoding="utf8"))
        test = load_source_csv(args.test)
        if model.get("training", {}).get("sha256") == test.sha256:
            raise DatasetError("this is the model's TRAINING file — evaluate on held-out data")
        pred, rules = predict(model, test.X), rule_based_scores(test.X)
        m = regression_metrics(test.y, pred)
        b = regression_metrics(test.y, rules)
    except (DatasetError, OSError, json.JSONDecodeError, KeyError) as e:
        print(f"Cannot evaluate: {e}", file=sys.stderr)
        return 2

    print(f"Model {model.get('modelVersion')} ({model.get('labelsOrigin')} labels) on {args.test.name} — {m['rows']} rows")
    print(f"  model:               MAE {m['mae']}  RMSE {m['rmse']}  R² {m['r2']}")
    print(f"  rule-based baseline: MAE {b['mae']}  RMSE {b['rmse']}  R² {b['r2']}")
    if args.out:
        save_predictions(args.out, args.test, test.y, pred, rules)
        print(f"  per-row predictions: {args.out}")
    if test.synthetic:
        print("  Labels are SYNTHETIC — these numbers say nothing about real-world accuracy.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
