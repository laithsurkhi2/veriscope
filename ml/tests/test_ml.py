"""
Dataset and training tests.   npm run ml:test

Checks schemas, provenance, train/test separation, that held-out labels never
influence the fit, and that the metrics are computed correctly.
"""

from __future__ import annotations

import csv
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

ML = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML))

import generate_synthetic_data as gen  # noqa: E402
import train  # noqa: E402
import validate_data  # noqa: E402
from datasets import FEATURES, DatasetError, check_no_overlap, load_source_csv, regression_metrics  # noqa: E402

TRAIN = ML / "data/synthetic/source_usefulness_train.synthetic.csv"
TEST = ML / "data/synthetic/source_usefulness_test.synthetic.csv"
CLAIMS = ML / "data/claims/claim_verification_cases.jsonl"


class DatasetTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def copy_with(self, src: Path, name: str, edit) -> Path:
        rows = list(csv.DictReader(src.open()))
        edit(rows)
        out = self.tmp / name
        with out.open("w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)
        return out

    def test_synthetic_files_have_valid_schemas_and_sizes(self):
        tr, te = load_source_csv(TRAIN), load_source_csv(TEST)
        self.assertGreaterEqual(len(tr.ids), 100)
        self.assertGreaterEqual(len(te.ids), 30)
        self.assertEqual(tr.X.shape[1], 4)

    def test_train_and_test_do_not_overlap(self):
        tr, te = load_source_csv(TRAIN), load_source_csv(TEST)
        self.assertFalse(set(tr.ids) & set(te.ids))
        check_no_overlap(tr, te)  # raises if ids or identical feature rows are shared

    def test_provenance_is_visible(self):
        meta = json.loads((ML / "data/synthetic/metadata.json").read_text())
        self.assertTrue(meta["synthetic"])
        self.assertFalse(meta["human_labelled"])
        self.assertTrue(load_source_csv(TRAIN).synthetic)
        model = json.loads((ML.parent / "lib/source-ranking/model/usefulness-model.json").read_text())
        self.assertEqual(model["labelsOrigin"], "synthetic-illustrative")
        self.assertIn("SYNTHETIC", model["evaluation"]["note"])

    def test_every_archetype_and_both_stances_are_covered(self):
        rows = list(csv.DictReader(TRAIN.open()))
        self.assertEqual({r["archetype"] for r in rows}, {a[0] for a in gen.ARCHETYPES})
        self.assertTrue({"supports", "contradicts"} <= {r["stance"] for r in rows})

    def test_labels_are_not_the_rule_based_formula(self):
        tr = load_source_csv(TRAIN)
        formula = tr.X @ np.array([0.35, 0.25, 0.25, 0.15])
        self.assertGreater(np.mean(np.abs(formula - tr.y)), 5)

    def test_generation_is_reproducible_with_the_seed(self):
        a = gen.make_rows("train", np.random.default_rng(gen.SEED))
        b = gen.make_rows("train", np.random.default_rng(gen.SEED))
        self.assertEqual(a, b)
        self.assertEqual(gen.main([]), 1)  # refuses to overwrite existing files without --force

    def test_invalid_data_is_rejected_with_a_useful_error(self):
        cases = {
            "out_of_range.csv": lambda rows: rows[0].update(authority="140"),
            "not_numeric.csv": lambda rows: rows[0].update(evidence_quality="high"),
            "missing_value.csv": lambda rows: rows[0].update(usefulness_score=""),
            "duplicate_id.csv": lambda rows: rows[1].update(source_id=rows[0]["source_id"]),
        }
        for name, edit in cases.items():
            with self.assertRaises(DatasetError, msg=name):
                load_source_csv(self.copy_with(TRAIN, name, edit))
        no_col = self.tmp / "no_col.csv"
        no_col.write_text("source_id,authority\nx,1\n")
        with self.assertRaisesRegex(DatasetError, "missing required column"):
            load_source_csv(no_col)

    def test_overlapping_train_and_test_are_rejected(self):
        leaky = self.copy_with(TEST, "leaky.csv", lambda rows: rows[0].update(source_id="TR-0001"))
        with self.assertRaises(DatasetError):
            check_no_overlap(load_source_csv(TRAIN), load_source_csv(leaky))


class TrainingTests(unittest.TestCase):
    def test_held_out_labels_do_not_affect_the_fit(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            rows = list(csv.DictReader(TEST.open()))
            for r in rows:
                r["usefulness_score"] = "0"           # wipe every test label
            scrambled = tmp / "scrambled.csv"
            with scrambled.open("w", newline="") as f:
                w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
                w.writeheader()
                w.writerows(rows)
            a, b = train.train(TRAIN, TEST), train.train(TRAIN, scrambled)
            self.assertEqual(a["coefficients"], b["coefficients"])
            self.assertEqual(a["intercept"], b["intercept"])
            self.assertNotEqual(a["evaluation"]["model"], b["evaluation"]["model"])
        finally:
            shutil.rmtree(tmp)

    def test_saved_model_reproduces_sklearn_predictions(self):
        model = train.train(TRAIN, TEST)
        self.assertEqual(model["featureNames"], FEATURES)
        for row in model["parityRows"]:
            manual = model["intercept"] + sum(w * x for w, x in zip(model["coefficients"], row["features"]))
            self.assertAlmostEqual(manual, row["prediction"], places=9)

    def test_metrics_match_sklearn(self):
        y = np.array([10.0, 50.0, 80.0, 30.0])
        p = np.array([12.0, 45.0, 85.0, 30.0])
        m = regression_metrics(y, p)
        self.assertAlmostEqual(m["mae"], mean_absolute_error(y, p), places=3)
        self.assertAlmostEqual(m["rmse"], mean_squared_error(y, p) ** 0.5, places=3)
        self.assertAlmostEqual(m["r2"], r2_score(y, p), places=4)

    def test_training_is_deterministic(self):
        a, b = train.train(TRAIN, TEST), train.train(TRAIN, TEST)
        self.assertEqual(a["coefficients"], b["coefficients"])


class ClaimDatasetTests(unittest.TestCase):
    def test_claim_cases_are_valid_and_cover_every_category(self):
        cases = validate_data.validate_claims(CLAIMS)
        self.assertGreaterEqual(len(cases), 30)
        self.assertTrue({"true", "false", "mixed", "insufficient-evidence", "credible-disagreement", "time-sensitive",
                         "ambiguous", "credible-but-unsupported", "authoritative-irrelevant"} <= {c["category"] for c in cases})
        self.assertTrue(all(c["evidence_urls"] for c in cases if c["data_origin"] == "evidence-backed"))

    def test_invalid_claim_cases_are_rejected(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            good = json.loads(CLAIMS.read_text().splitlines()[0])
            for bad in ({**good, "expected_verdict": "PROBABLY"},
                        {**good, "expected_confidence_range_min": 10},      # outside TRUE's band
                        {**good, "data_origin": "evidence-backed", "evidence_urls": []}):
                f = tmp / "bad.jsonl"
                f.write_text(json.dumps(bad) + "\n")
                with self.assertRaises(DatasetError):
                    validate_data.validate_claims(f)
        finally:
            shutil.rmtree(tmp)


if __name__ == "__main__":
    unittest.main()
