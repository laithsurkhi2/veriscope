# TRUTH.AI evaluation results (updated 2026-11-02)

## 1. Source-usefulness regression: synthetic evaluation

Model `lr-2026-11-03-442c6629`, scikit-learn `LinearRegression(positive=True)`, label rubric v2. Trained
on 134 synthetic rows and tested on 50 separate synthetic rows that were never used for fitting.
(v1, `lr-2026-10-16-890b3d51`, had authority −0.06 and ranked on-topic junk level with the CDC; see ml/README.md.)

```
usefulness = −35.1527 + 0.8241×relevance_recency + 0.3133×authority + 0.2481×evidence_quality + 0.0044×editorial_transparency
```

| On the 50 held-out rows | MAE | RMSE | R² |
|---|---|---|---|
| Linear regression | 7.747 | 10.722 | 0.833 |
| Rule-based 35/25/25/15 formula | 14.118 | 20.604 | 0.3834 |

**These labels are synthetic, made from a written rubric.** The numbers show how well the model learned
that rubric, **not** how well it ranks real sources.

## 2. Source-usefulness regression: real-world evaluation

**Not done yet:** no human-labelled external data has been supplied. See `ml/README.md` §8.

## 3. Claim verification, live end-to-end run

This was a real run: 36 cases from `ml/data/claims/claim_verification_cases.jsonl` through the live
pipeline (Tavily + GPT-4o-mini). Full table: `claim-eval-2026-10-16T00-41-09.md`.

**Overall: 27/36 matched the expected verdict and confidence range.**

| Category | Matched |
|---|---|
| true | 10/10 |
| false | 8/9 (CV-011, "Great Wall visible from the Moon", came back TRUE 90%) |
| mixed (part true, part false) | 0/4 (all came back TRUE or FALSE; the app has no "partly true" logic) |
| insufficient evidence | 1/2 |
| credible-sounding but unsupported | 1/2 |
| credible disagreement | 1/3 |
| time-sensitive | 3/3 |
| ambiguous | 2/2 |
| authoritative but irrelevant source | 1/1 |

**Important:**
- **The regression only applied to 12 of the 36 claims.** The other 24 never searched the web: LangGraph's
  existing "needs a web search?" step treated them as settled facts, so GPT-4o-mini answered from its own
  knowledge, with no sources and no regression involved. CV-011's wrong answer came from that path.
- **On the 12 claims that searched, the regression measurably changed the confidence.** For example,
  CV-036 (FALSE, 92%): evidence score 100, regression usefulness 52, so the source-based score was
  0.8×100 + 0.2×52 = 90.4, and the final was 0.6×90.4 + 0.4×95 = 92. Without the regression term it would
  have been 98.
- **Results depend on the day.** They depend on what the web and the AI returned on that run, and
  time-sensitive cases are only valid as of their `last_verified_at` date.

## 4. Automated checks

| Check | Result |
|---|---|
| `npm test` (mocked search and AI, full pipeline, plus `tests/stress/`: 5,000 random scenarios, ranking, regression, AI failures) | 131/131 pass |
| `npm run ml:test` | 14/14 pass |
| `npm run ml:validate` | OK |
| `npm run type-check` | 0 errors |
| `npm run build` | passes |
| `npm run lint` | runs; 33 issues, almost all in the existing page code (`app/`) |

## Claim evaluation v1 — 70 real claims (2026-11-06)

`ml/data/claims/eval_set_v1.jsonl`, GPT-4o-mini, embeddings on. 70/70 completed, 0 system failures.
**Accuracy (4 classes) 52.9% (37/70)**, macro F1 34.0%, weighted F1 40.8%. TRUE-side recall 100%, FALSE-side 78%,
MIXED 0/16, UNVERIFIABLE 0/12. 37 of 70 claims were answered without a web search.
Keyword-only run (EMBEDDINGS=off): 55.7% (39/70) — within run-to-run noise. Full report and charts: `ml/reports/eval-v1/`.
