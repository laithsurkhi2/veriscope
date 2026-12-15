"""
Validate datasets before training or evaluation. Never modifies any file.

    npm run ml:validate                                   # synthetic train/test + claim cases
    npm run ml:validate -- sources --train A.csv --test B.csv
    npm run ml:validate -- claims ml/data/claims/claim_verification_cases.jsonl [--check-urls]

Source files: schema, numeric 0–100 values, missing values, duplicate ids/rows,
and overlap between train and test.
Claim files: required fields, valid verdict labels, confidence ranges that
match the app's bands (read from lib/config/scoring.ts), unique case ids,
evidence URLs for evidence-backed cases, ISO dates. --check-urls also checks
each evidence URL answers (HTTP < 400) — it does not check what the page says.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.request
from datetime import date
from pathlib import Path

from datasets import DatasetError, check_no_overlap, load_source_csv

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_TRAIN = ROOT / "ml/data/synthetic/source_usefulness_train.synthetic.csv"
DEFAULT_TEST = ROOT / "ml/data/synthetic/source_usefulness_test.synthetic.csv"
DEFAULT_CLAIMS = ROOT / "ml/data/claims/claim_verification_cases.jsonl"

CLAIM_FIELDS = ["case_id", "claim", "expected_verdict", "expected_confidence_range_min", "expected_confidence_range_max",
                "category", "explanation", "evidence_requirements", "data_origin", "last_verified_at"]
LABELS = ["TRUE", "LIKELY_TRUE", "MIXED", "LIKELY_FALSE", "FALSE", "UNVERIFIABLE"]
ORIGINS = ["evidence-backed", "synthetic-demo"]


def app_bands() -> dict[str, tuple[int, int]]:
    """CONFIDENCE_BANDS from lib/config/scoring.ts — one definition of the ranges."""
    text = (ROOT / "lib/config/scoring.ts").read_text(encoding="utf8")
    found = {k: (int(a), int(b)) for k, a, b in re.findall(r"(definite|likely|mixed):\s*\{\s*min:\s*(\d+),\s*max:\s*(\d+)", text)}
    if set(found) != {"definite", "likely", "mixed"}:
        raise DatasetError("could not read CONFIDENCE_BANDS from lib/config/scoring.ts")
    return {"TRUE": found["definite"], "FALSE": found["definite"], "LIKELY_TRUE": found["likely"],
            "LIKELY_FALSE": found["likely"], "MIXED": found["mixed"]}


def validate_claims(path: Path, check_urls: bool = False) -> list[dict]:
    if not path.exists():
        raise DatasetError(f"{path}: file not found")
    bands = app_bands()
    problems: list[str] = []
    cases, ids = [], set()
    for n, line in enumerate(path.read_text(encoding="utf8").splitlines(), start=1):
        if not line.strip():
            continue
        try:
            c = json.loads(line)
        except json.JSONDecodeError as e:
            problems.append(f"line {n}: invalid JSON ({e.msg})")
            continue
        cid = c.get("case_id", f"line {n}")
        missing = [f for f in CLAIM_FIELDS if f not in c or c[f] in ("", None) and not f.startswith("expected_confidence")]
        if missing:
            problems.append(f"{cid}: missing {missing}")
        if cid in ids:
            problems.append(f"{cid}: duplicate case_id")
        ids.add(cid)

        label = c.get("expected_verdict")
        allowed = [label, *c.get("also_acceptable", [])]
        bad = [l for l in allowed if l not in LABELS]
        if bad:
            problems.append(f"{cid}: invalid verdict label(s) {bad}; use {LABELS}")
        lo, hi = c.get("expected_confidence_range_min"), c.get("expected_confidence_range_max")
        if label == "UNVERIFIABLE" and not c.get("also_acceptable"):
            if lo is not None or hi is not None:
                problems.append(f"{cid}: UNVERIFIABLE has no confidence %, so both range fields must be null")
        elif label in LABELS:
            if not isinstance(lo, (int, float)) or not isinstance(hi, (int, float)) or not 0 <= lo <= hi <= 100:
                problems.append(f"{cid}: confidence range must be numbers with 0 ≤ min ≤ max ≤ 100")
            else:
                scored = [l for l in allowed if l != "UNVERIFIABLE"]
                band_lo = min(bands[l][0] for l in scored)
                band_hi = max(bands[l][1] for l in scored)
                if lo < band_lo or hi > band_hi:
                    problems.append(f"{cid}: range {lo}–{hi} is outside the app's bands for {scored} ({band_lo}–{band_hi})")

        if c.get("data_origin") not in ORIGINS:
            problems.append(f"{cid}: data_origin must be one of {ORIGINS}")
        if c.get("data_origin") == "evidence-backed" and not c.get("evidence_urls"):
            problems.append(f"{cid}: evidence-backed cases need evidence_urls")
        try:
            date.fromisoformat(str(c.get("last_verified_at")))
        except ValueError:
            problems.append(f"{cid}: last_verified_at must be YYYY-MM-DD")
        cases.append(c)

    if check_urls:
        for c in cases:
            for url in c.get("evidence_urls", []):
                try:
                    req = urllib.request.Request(url, method="GET", headers={"User-Agent": "Mozilla/5.0 (TRUTH.AI dataset check)"})
                    with urllib.request.urlopen(req, timeout=20) as r:
                        if r.status >= 400:
                            problems.append(f"{c['case_id']}: {url} answered HTTP {r.status}")
                except Exception as e:  # noqa: BLE001 — report any network failure per URL
                    problems.append(f"{c['case_id']}: {url} could not be fetched ({e})")

    if problems:
        raise DatasetError(f"{path.name}: {len(problems)} problem(s):\n  " + "\n  ".join(problems))
    return cases


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="kind")
    s = sub.add_parser("sources")
    s.add_argument("--train", type=Path, default=DEFAULT_TRAIN)
    s.add_argument("--test", type=Path, default=DEFAULT_TEST)
    c = sub.add_parser("claims")
    c.add_argument("file", type=Path, nargs="?", default=DEFAULT_CLAIMS)
    c.add_argument("--check-urls", action="store_true")
    args = parser.parse_args(argv)

    try:
        if args.kind in (None, "sources"):
            train = load_source_csv(getattr(args, "train", DEFAULT_TRAIN))
            test = load_source_csv(getattr(args, "test", DEFAULT_TEST))
            check_no_overlap(train, test)
            print(f"OK sources: {len(train.ids)} training rows ({train.path.name}), {len(test.ids)} test rows ({test.path.name}), no overlap")
        if args.kind in (None, "claims"):
            cases = validate_claims(getattr(args, "file", DEFAULT_CLAIMS), getattr(args, "check_urls", False))
            origins = {o: sum(1 for x in cases if x["data_origin"] == o) for o in ORIGINS}
            print(f"OK claims: {len(cases)} cases {origins}" + (" — all evidence URLs reachable" if getattr(args, "check_urls", False) else ""))
    except DatasetError as e:
        print(f"INVALID: {e}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
