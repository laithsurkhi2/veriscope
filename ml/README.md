# TRUTH.AI — linear regression for source usefulness

This folder trains the small machine-learning model TRUTH.AI uses to decide **which web sources are
most useful for checking a claim**. That decision then feeds into the verdict's confidence. The model
is ordinary **linear regression**, trained with scikit-learn.

> **Current status:** the model is trained on **synthetic, illustrative labels** made from a documented
> rubric, **not** on human judgements of real sources. It works end to end in the real app, but its
> accuracy on real-world sources has **not** been established. See [What the results prove](#what-the-results-do-and-do-not-prove).

## 1. Why linear regression

- **Simple and explainable.** The whole model is one equation with five numbers you can read and check
  by hand.
- **The target is a number.** Usefulness is scored 0–100, so this is a regression problem, not
  classification.
- **Cheap at runtime.** The trained model is a JSON file of five numbers. The app applies the equation
  in TypeScript, so Python is never needed to answer a claim.
- **Learned, not hand-picked.** The weights come from fitting labelled examples, unlike the app's
  hand-chosen rule-based formula (35/25/25/15). That formula is still used as the fallback and as a
  baseline to compare against.

## 2. What the model predicts

**Target:** `usefulness_score` (0–100) — how useful a source is for *investigating* a claim.
This is **not** whether the source agrees with the claim. A reliable source that disproves a claim is
very useful.

**Features:** the four source-ranking factors the app already computes for every source, each 0–100
(`lib/source-ranking/factors.ts`):

| Feature | Meaning |
|---|---|
| `relevance_recency` | % of the claim's keywords in the source, discounted if it's too old for a time-sensitive claim |
| `authority` | How authoritative the publisher is (registry score, subdomains, institutional sites, topic expertise) |
| `evidence_quality` | Signs of checkable evidence in the snippet: the claim's own figures, attribution, studies or official data |
| `editorial_transparency` | Editorial policy, identified organisation, named author, publication date |

## 3. The equation and the learned coefficients

```
predicted_usefulness = intercept + w1·relevance_recency + w2·authority + w3·evidence_quality + w4·editorial_transparency
                       (clamped to 0–100)
```

Actual values learned by `npm run ml:train` (model `lr-2026-11-03-442c6629`, trained with `positive=True` so no factor can count against a source):

| Term | Value | Reading |
|---|---|---|
| intercept | **−35.1527** | prediction when all features are 0 (clamped to 0) |
| w1 relevance_recency | **+0.8241** | each extra point of relevance adds ~0.82 usefulness points: the strongest effect |
| w2 authority | **+0.3133** | a reliable publisher adds real usefulness (see below) |
| w3 evidence_quality | **+0.2481** | strong evidence adds usefulness |
| w4 editorial_transparency | **+0.0044** | almost no extra effect once the others are known |

**How to read the coefficients:**
- The features aren't rescaled, so each coefficient means **"usefulness points per feature point,
  with the other three features held fixed."** They aren't percentages and don't add up to 1.
- **Why authority used to be negative (model v1, −0.06):** the v1 training data had no on-topic
  unreliable sources and gave small publishers a +6 bonus, so the model learned that authority didn't
  matter. Stress tests showed the result: Infowars and keyword spam ranked level with or above the CDC.
  Label rubric v2 adds a `relevant_but_unreliable` archetype and a ×0.6 penalty for authority < 30, and
  training now uses `positive=True`. Authority is now +0.31, and the CDC/NIH outrank Infowars and spam.
- **These are still synthetic-data values.** Correlated features share credit, and real labelled data
  may give different values.

## 4. The datasets

| File | Rows | What it is |
|---|---|---|
| `data/synthetic/source_usefulness_train.synthetic.csv` | 134 | **Synthetic** training data |
| `data/synthetic/source_usefulness_test.synthetic.csv` | 50 | **Synthetic** held-out test data, never used for fitting |
| `data/synthetic/metadata.json` | — | Seed, rubric, and `"human_labelled": false` |
| `data/claims/claim_verification_cases.jsonl` | 36 | **Real** claims with expected verdicts, for testing the whole app (§8) |
| `data/external/` | — | Put your own datasets here; nothing in this folder is ever overwritten |

### How the synthetic source data was made and labelled

`generate_synthetic_data.py` (fixed seed 20261015) draws feature values for 9 kinds of source:
- credible and relevant
- relevant but less established
- **authoritative but irrelevant**
- relevant but with little evidence
- strong evidence but low transparency
- transparent but weak
- mixed
- low quality
- incomplete information, where unknown features are 50, as in the app

Each row also has a random stance (supports / contradicts / neutral). The **label is never based on
stance**.

The label comes from a written rubric, not from the app's formula:

```
gate       = 1 / (1 + e^-((relevance_recency − 35) / 8))        off-topic sources are near-useless
core       = (0.45·rr + 0.40·eq + 0.20·au + 0.10·tr) / 1.15     relevance and evidence matter most
core      += 6  if evidence_quality ≥ 70 and authority < 60     good evidence from a small publisher still counts
usefulness = clamp(gate × core + noise(σ = 5), 0, 100)
```

Because of the gate, the bonus and the noise, the labels **can't** be reproduced exactly by any
straight-line formula. The regression has to learn an approximation. A test checks that the labels
aren't just the 35/25/25/15 formula.

**These labels are illustrative.** No person judged real sources to make them. They demonstrate that
the pipeline learns from data. They don't establish what makes a real source useful.

## 5. Training and evaluation

```bash
npm run ml:setup      # one-time: creates ml/.venv with scikit-learn (not committed)
npm run ml:generate   # regenerate the synthetic CSVs (refuses to overwrite; add -- --force)
npm run ml:validate   # check every dataset (schema, 0–100 values, duplicates, train/test overlap, claim cases)
npm run ml:train      # fit LinearRegression on the training file, evaluate on the test file, save the model
npm run ml:evaluate   # re-evaluate the saved model on a held-out file
npm run ml:test       # Python tests for the datasets and training
```

**What `train.py` does:**
1. Validates both files and rejects missing columns, non-numeric or out-of-range values, duplicate ids
   or rows, and any overlap between train and test.
2. Calls `LinearRegression().fit(X_train, y_train)`. This is the only fit. A test proves that changing
   every test label leaves the coefficients unchanged.
3. Measures MAE, RMSE and R² on the held-out file, along with the rule-based formula on the same rows.
4. Writes `lib/source-ranking/model/usefulness-model.json`, a 3 KB file containing:
   - the coefficients, intercept and feature order
   - the dataset files and their SHA-256 hashes
   - the metrics
   - the label origin (`synthetic-illustrative`)
   - 8 "parity rows" that TypeScript must reproduce exactly

**Actual results** (50 held-out synthetic rows):

| | MAE | RMSE | R² |
|---|---|---|---|
| Linear regression | **7.747** | **10.722** | **0.833** |
| Rule-based 35/25/25/15 formula | 14.118 | 20.604 | 0.3834 |
| (Regression on its own 134 training rows) | 8.205 | 10.413 | 0.8544 |

## 6. How the app uses the model

### Ranking (`lib/source-ranking/ranker.ts`, `regression.ts`)

1. **Search:** Tavily returns sources for the claim.
2. **Four features:** each source gets its four feature scores.
3. **Predict:** `predictUsefulness()` applies the equation using the feature order stored in the model
   file, rejects invalid inputs, and clamps the result to 0–100.
4. **Sort:** sources are sorted by the prediction, highest first. Exact ties go by domain, then URL.
5. **Which sources the AI reads:** the evidence step reads the top-ranked sources first (8 per round),
   so **the prediction decides which sources the AI examines**.
6. **Fallback:** if the model file is missing, corrupt or trained on different features, the app logs
   why and ranks by the rule-based score instead. Every source records
   `rankingMethod: "linear-regression" | "rule-based"`.

### Verdict confidence (`lib/fact-check/finalVerdict.ts`)

The AI (GPT-4o-mini) still reads each source and decides whether it **supports** or **contradicts**
the claim. The model adds a usefulness term to the confidence:

```
evidence score  = 100 × (supporting strength − 0.5 × contradicting strength)   [strength = credibility × relevance]
usefulness      = relevance-weighted mean of the regression scores of the sources that took a side
source-based    = 0.8 × evidence score + 0.2 × usefulness          ← regression enters here (80/20, configurable)
confidence      = 0.6 × source-based + 0.4 × AI confidence         ← existing 60/40, unchanged
verdict         = the band the confidence falls in, pointed the way the evidence points:
                  82–100 TRUE/FALSE · 62–81 LIKELY TRUE/LIKELY FALSE · 42–61 MIXED · below 42 UNVERIFIABLE
```

**What usefulness can and can't do:**
- **Direction comes from the evidence.** Usefulness only scales how sure the verdict is. Which way it
  points comes from the supporting and contradicting evidence.
- **It can't make a claim TRUE.** The minimum-evidence rule runs on the evidence alone. One weak source
  with high usefulness is still UNVERIFIABLE.
- **It can't make a claim FALSE.** Low usefulness lowers confidence; it never flips the direction.
- **The safety checks are unchanged:** real conflicts stay MIXED, an AI that contradicts clear evidence
  is overruled, and too little evidence gives UNVERIFIABLE.
- **The 80/20 split is an engineering starting point,** not a validated optimum. It's set in
  `SOURCE_SCORE_BLEND` in `lib/config/scoring.ts`.
- **The % is TRUTH.AI's verification confidence score,** not a calibrated probability that the claim is true.

### Worked example (real output of the current code and model)

Claim: *"The Bank of Canada cut its interest rate this week."* Three search results:

| Rank | Source | rel+rec | auth | evid | transp | Rule-based | **Regression** |
|---|---|---|---|---|---|---|---|
| 1 | reuters.com (rate cut story) | 94.34 | 100 | 70 | 80 | 87.52 | **91.65** |
| 2 | theglobeandmail.com (rate cut story) | 75.47 | 50 | 60 | 65 | 63.66 | **57.88** |
| 3 | nasa.gov (Mars rover story, off-topic) | 0 | 96 | 60 | 80 | 51.00 | **10.17** |

**The Reuters prediction, by hand:**

```
−35.1527 + 0.8241×94.34 + 0.3133×100 + 0.2481×70 + 0.0044×80 = 91.65
```

**NASA:** 10.17 (the old formula gave it 51). It's very authoritative but irrelevant, so it ranks last.

**The verdict:** the AI marks Reuters and the Globe and Mail as supporting and says TRUE, confidence 90:

```
evidence score = 100                                   (two strong supporting sources, nothing against)
usefulness     = (91.65×100 + 57.88×80) / (100 + 80) = 76.64
source-based   = 0.8×100 + 0.2×76.64                  = 95.33
confidence     = 0.6×95.33 + 0.4×90                   = 93.20  →  TRUE 93%
```

If the regression scores were lower (say both 10), the source-based score would be 82 and the result
TRUE 85%. The model visibly moves the final percentage, but within limits.

## 7. What the results do and do not prove

- ✅ **The pipeline works end to end:** a real `LinearRegression` model is trained, saved, loaded by the
  app, used to rank real search results, and feeds into the real confidence percentage. 65 TypeScript
  tests check this with mocked search and AI.
- ✅ **On held-out synthetic data,** the regression approximates the rubric much better than the
  hand-written formula (R² 0.83 vs 0.38).
- ❌ **It does not prove the model ranks real sources well.** The labels are synthetic, so the metrics
  only show how well the model learned the rubric.
- ❌ **It does not prove the verdicts are calibrated or accurate in general.** For that, see the
  live claim evaluation in `ml/reports/` and your own external datasets.

## 8. Testing with your own datasets

Put files in `ml/data/external/`. Nothing there is generated, overwritten or trained on automatically.

**A. Source usefulness, for training (CSV):**

```
source_id,relevance_recency,authority,evidence_quality,editorial_transparency,usefulness_score
EXT-0001,82.5,90,70,85,88
```

- **Required:** these six columns. Every number must be 0–100, and every `source_id` must be unique.
- **Optional:** extra columns such as `claim`, `url`, `stance`, `labeller` or `data_origin`. They're
  kept but ignored.
- **The four feature values:** compute them with the app's own scorer, so they match what it computes
  at runtime. The dev server prints them for every search (`npm run dev`), and they're also in each
  source's `rankingFactors` in the `/api/verify` response.
- **`usefulness_score`:** your human judgement of how useful the source is for checking its claim,
  **whether it supports or contradicts the claim**.

**B. Held-out source test data:** the same format in a **separate** file. It must not share ids or
identical rows with the training file. The validator checks this.

**C. Claim-verification cases (JSONL, one per line):** the same fields as
`data/claims/claim_verification_cases.jsonl`:

```json
{"case_id":"EXT-C-001","claim":"…","expected_verdict":"FALSE","also_acceptable":["LIKELY_FALSE"],
 "expected_confidence_range_min":62,"expected_confidence_range_max":100,"category":"false","topic":"politics",
 "time_sensitive":false,"explanation":"…","evidence_requirements":"…","evidence_urls":["https://…"],
 "data_origin":"evidence-backed","last_verified_at":"2026-10-15"}
```

- **`expected_verdict`:** one of `TRUE`, `LIKELY_TRUE`, `MIXED`, `LIKELY_FALSE`, `FALSE` or `UNVERIFIABLE`.
- **Confidence range:** it must sit inside the app's bands. For UNVERIFIABLE use `null` / `null`.
- **`data_origin`:** `evidence-backed` (needs `evidence_urls`) or `synthetic-demo`.

**Workflow:**

```bash
npm run ml:validate -- sources --train ml/data/external/train.csv --test ml/data/external/test.csv
npm run ml:train    -- --train ml/data/external/train.csv --test ml/data/external/test.csv --out ml/models/external.json
npm run ml:evaluate -- --model ml/models/external.json --test ml/data/external/test.csv   # compare new model…
npm run ml:evaluate -- --test ml/data/external/test.csv                                    # …with the current one
npm run ml:train    -- --train ml/data/external/train.csv --test ml/data/external/test.csv # adopt it (writes the app's model)

npm run ml:validate -- claims ml/data/external/claims.jsonl --check-urls
npm run eval:claims -- --live --file ml/data/external/claims.jsonl     # real pipeline, uses API credits
```

Expected verdicts are used **only to score** the claim evaluation. They are never model inputs, and
the regression is never trained on them.
