"""
Generate the SYNTHETIC source-usefulness datasets (train + held-out test).

    npm run ml:generate            # writes ml/data/synthetic/*.csv (refuses to overwrite)
    npm run ml:generate -- --force # regenerate (same seed → identical files)

These rows are ILLUSTRATIVE, not human-labelled. Each row is a made-up source
described only by its four ranking features (0–100) plus a usefulness label
produced by the rubric below. No real publisher, URL or claim is involved.

LABEL RUBRIC (how "usefulness for investigating a claim" was scored)
  1. Relevance gates everything: an off-topic source is close to useless however
     authoritative it is →  gate = 1 / (1 + e^-((relevance_recency − 35) / 8))
  2. Within that gate, relevance and evidence quality matter most, authority
     nearly as much, transparency least:
        core = 0.40·rr + 0.35·eq + 0.30·au + 0.10·tr       (max 115 → scaled to 100)
  3. An unreliable publisher (authority < 30) that repeats the claim is not a
     useful source to investigate it with:  core × 0.6
     Strong evidence from a small but not unreliable publisher is still worth
     reading:  core += 4 if eq ≥ 70 and 30 ≤ au < 60
  4. usefulness = gate × core + noise(σ = 5), clamped to 0–100, 1 decimal.

v2 (2026-11-02): v1 had no on-topic unreliable sources and rewarded low authority
with +6, so the model learned a NEGATIVE authority weight and ranked on-topic junk
(Infowars, keyword spam) level with the CDC. v2 adds that archetype and the rule 3 penalty.

The rubric is non-linear (the gate, the bonus, the noise), so it is NOT the
app's 35/25/25/15 rule-based formula and a linear model cannot fit it exactly —
the regression has to learn an approximation. Stance (supports / contradicts)
is recorded but never used in the label: usefulness ≠ agreement.

Only ml/data/synthetic/ is written. External datasets (ml/data/external/) are never touched.
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

import numpy as np

SEED = 20261015
OUT_DIR = Path(__file__).resolve().parent / "data" / "synthetic"
TRAIN_FILE = OUT_DIR / "source_usefulness_train.synthetic.csv"
TEST_FILE = OUT_DIR / "source_usefulness_test.synthetic.csv"
META_FILE = OUT_DIR / "metadata.json"
FEATURES = ["relevance_recency", "authority", "evidence_quality", "editorial_transparency"]
COLUMNS = ["source_id", *FEATURES, "usefulness_score", "archetype", "stance", "data_origin"]

# (name, ranges for rr, au, eq, tr, train count, test count)
ARCHETYPES = [
    ("strong_credible",                 (75, 98), (80, 98), (70, 95), (70, 95), 16, 6),
    ("relevant_less_established",       (70, 95), (40, 60), (45, 80), (40, 65), 14, 5),
    ("authoritative_but_irrelevant",    (5, 30),  (80, 98), (50, 85), (70, 95), 14, 5),
    ("relevant_little_evidence",        (70, 95), (40, 80), (15, 40), (40, 70), 14, 5),
    ("strong_evidence_low_transparency", (55, 90), (40, 65), (70, 95), (20, 45), 12, 5),
    ("transparent_weak_article",        (40, 75), (65, 90), (15, 40), (75, 98), 12, 5),
    ("mixed_features",                  (30, 75), (30, 75), (30, 75), (30, 75), 16, 6),
    ("relevant_but_unreliable",         (70, 99), (0, 30),  (20, 55), (10, 45), 14, 5),
    ("low_quality",                     (5, 40),  (5, 35),  (5, 35),  (5, 40),  12, 4),
    ("incomplete_information",          (20, 90), (20, 90), (20, 90), (20, 90), 10, 4),
]
STANCES = ["supports", "contradicts", "neutral"]


def label(rr: float, au: float, eq: float, tr: float, rng: np.random.Generator) -> float:
    gate = 1 / (1 + np.exp(-(rr - 35) / 8))
    core = (0.40 * rr + 0.35 * eq + 0.30 * au + 0.10 * tr) / 1.15
    if au < 30:
        core *= 0.6
    elif eq >= 70 and au < 60:
        core += 4
    return round(float(np.clip(gate * core + rng.normal(0, 5), 0, 100)), 1)


def make_rows(split: str, rng: np.random.Generator) -> list[dict]:
    prefix = "TR" if split == "train" else "TE"
    rows, n = [], 0
    for name, rr_r, au_r, eq_r, tr_r, n_train, n_test in ARCHETYPES:
        for _ in range(n_train if split == "train" else n_test):
            rr, au, eq, tr = (round(float(rng.uniform(*r)), 1) for r in (rr_r, au_r, eq_r, tr_r))
            if name == "incomplete_information":
                # The ranking scores unknown information as neutral (50): mimic 1–2 unknown features
                for i in rng.choice(4, size=int(rng.integers(1, 3)), replace=False):
                    rr, au, eq, tr = [50.0 if j == i else v for j, v in enumerate((rr, au, eq, tr))]
            n += 1
            rows.append({
                "source_id": f"{prefix}-{n:04d}",
                "relevance_recency": rr, "authority": au, "evidence_quality": eq, "editorial_transparency": tr,
                "usefulness_score": label(rr, au, eq, tr, rng),
                "archetype": name,
                "stance": STANCES[int(rng.integers(0, 3))],
                "data_origin": "synthetic-illustrative",
            })
    return rows


def write(path: Path, rows: list[dict]) -> None:
    with path.open("w", newline="", encoding="utf8") as f:
        writer = csv.DictWriter(f, fieldnames=COLUMNS)
        writer.writeheader()
        writer.writerows(rows)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--force", action="store_true", help="overwrite existing synthetic files")
    args = parser.parse_args(argv)

    if not args.force and (TRAIN_FILE.exists() or TEST_FILE.exists()):
        print(f"Synthetic datasets already exist in {OUT_DIR}. Use --force to regenerate them.", file=sys.stderr)
        return 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    # Separate random streams, so the test rows are drawn independently of the training rows
    train = make_rows("train", np.random.default_rng(SEED))
    test = make_rows("test", np.random.default_rng(SEED + 1))
    write(TRAIN_FILE, train)
    write(TEST_FILE, test)
    META_FILE.write_text(json.dumps({
        "dataset": "TRUTH.AI source usefulness — synthetic illustrative data",
        "synthetic": True,
        "human_labelled": False,
        "seed": SEED,
        "generator": "ml/generate_synthetic_data.py",
        "label_rubric": "v2: gate(relevance) × (0.40·rr + 0.35·eq + 0.30·au + 0.10·tr)/1.15 (×0.6 if au<30; +4 if eq≥70 and 30≤au<60) + N(0, 5), clamped 0–100",
        "files": {"train": TRAIN_FILE.name, "test": TEST_FILE.name},
        "rows": {"train": len(train), "test": len(test)},
        "warning": "Labels come from a rubric, not from people judging real sources. Metrics on this data do not show real-world accuracy.",
    }, indent=2) + "\n", encoding="utf8")
    print(f"Wrote {len(train)} training rows → {TRAIN_FILE.name}, {len(test)} test rows → {TEST_FILE.name} (seed {SEED})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
