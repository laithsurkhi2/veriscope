# Claim-verification evaluation cases

`claim_verification_cases.jsonl` — 36 cases for testing the whole TRUTH.AI pipeline (not for training).

- 32 **evidence-backed** cases: real, checkable claims across politics, history, science, health,
  geography, sport and economics. Each lists `evidence_urls` (all checked reachable with
  `npm run ml:validate -- claims --check-urls` on 2026-10-15; that confirms the pages exist, not their wording).
  The expected answers are well-established facts as documented on those pages.
- 4 **synthetic-demo** cases (CV-024, CV-025, CV-026, CV-035): deliberately uncheckable claims to test that
  missing evidence gives UNVERIFIABLE rather than FALSE. They have no evidence URLs by design.
- `time_sensitive: true` cases (current office-holders) were correct as of `last_verified_at` and must be re-checked later.
- `also_acceptable` lists neighbouring verdicts that are also reasonable (e.g. LIKELY_TRUE for a TRUE fact).

Run them: `npm run eval:claims -- --live` (uses API credits; results depend on what the web returns that day).

## eval_set_v1.jsonl (added 2026-11-05)

70 real claims for measuring the whole pipeline (10 per subject: politics, health, science, technology, economics,
general-knowledge, history). Expected: 19 TRUE, 21 FALSE, 2 LIKELY_FALSE, 16 MIXED, 12 UNVERIFIABLE. Tags in `features`
(typo 11, paraphrase 18, multi-part 22, numeric 15). Each case has `reference_sources` (name, URL, date) and
`limitations`; all URLs checked reachable with `--check-urls` on 2026-11-05. Many cases rely on one Wikipedia page.

Run: `npm run eval:claims -- --live --file ml/data/claims/eval_set_v1.jsonl --tag embeddings`, then
`npm run eval:metrics -- --run ml/reports/claim-eval-<stamp>.json`. Results: `ml/reports/eval-v1/metrics.md`.
