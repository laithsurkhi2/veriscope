# Source ranking

Decides **which sources the evidence step reads first**. Every source gets four rule-based factor
scores (below). A **linear-regression model** trained offline (`ml/README.md`) turns those four scores
into a predicted usefulness score (0–100), and sources are sorted by that prediction. If the model file
is unavailable, the rule-based weighted score below is used instead, and each source records which
method ranked it (`rankingFactors.rankingMethod`). No AI calls are made during ranking.

The ranking score is **not a verdict** and **not a probability that the claim is true**. Whether a
source supports or contradicts the claim is decided later by the evidence-analysis step (GPT-4o-mini).

| File | What it does |
|---|---|
| `lib/config/ranking.ts` | The four weights and every rule constant (one place to tune) |
| `factors.ts` | Scores each factor 0–100 and writes a one-line explanation |
| `scorer.ts` | Combines the four into the rule-based score |
| `regression.ts` | Loads the trained model (`model/usefulness-model.json`) and predicts usefulness |
| `ranker.ts` | Looks up authority, applies the model (or the rule-based fallback), sorts, flags repeated reports, logs a breakdown in development |

Both pipelines (LangGraph and legacy) use this same `SourceRanker`.

## Formulas

```
ranking score   = regression prediction  (intercept + Σ learned weight × factor, clamped 0–100)
fallback score  = relevanceRecency × 0.35 + authority × 0.25 + evidenceQuality × 0.25 + editorialTransparency × 0.15
```

`rankingFactors` on each source shows `finalScore` (the rule-based score), `regressionScore`,
`rankingScore` (what it was sorted by), `rankingMethod` and `modelVersion`.

- Each factor is 0–100, rounded to 2 decimals, so the final score is exactly the sum of the four weighted terms.
- The weights must sum to 100%. This is checked when the config loads and again in the tests.
- Sources are sorted highest first. **Exact ties** go alphabetically by domain, then by URL. This tie-break
  isn't part of the score.

## The four factors

### 1. Relevance + recency (35%)

```
relevance  = % of the claim's keywords found in the title + snippet         (no keywords → 50)
recency    = 0.5 ^ (age in days / half-life)                                 (no date → 0.5, neutral)
combined   = relevance × ((1 − influence) + influence × recency)
```

How time-sensitive the claim is comes from the LangGraph "needs a web search?" step (`verificationType`).
When that step hasn't run, it comes from time words in the claim ("this week", "today", "latest"…).

| Claim | Half-life | Recency influence |
|---|---|---|
| high (recent event, "this week", current rates) | 14 days | 0.6 |
| medium (current entities, statistics, default) | 1 year | 0.3 |
| low (stable, established facts) | 10 years | 0.05 |

Recency multiplies relevance, so a brand-new but irrelevant source still scores low. Future-dated
sources count as undated.

### 2. Source authority (25%)

**Starting value:**

| Source | Authority |
|---|---|
| On TRUTH.AI's own list (88 hand-scored sites, `lib/agents/shared/domainAuthorityRegistry.ts`) | its score; takes priority |
| On Wikipedia's Perennial Sources list (~690 more domains, `sourceRatings.wikipedia.json`) | generally reliable **80** · no consensus **55** · generally unreliable **30** · deprecated **10** |
| (either list) subdomains | inherit their closest listed parent (`pmc.ncbi.nlm.nih.gov` → `nih.gov`) |
| Unlisted government, university or `.int` site | **60**: a small step above unknown, since the extension alone proves little |
| Open publishing platforms (social media, Medium, Substack, Blogspot…) | **30** |
| Any other unlisted site | **50**: neutral, neither trusted nor distrusted |

The Wikipedia ratings are editors' consensus on citing each outlet on Wikipedia (CC BY-SA 4.0), not a
TRUTH.AI judgement. Refresh them with `npm run ratings:update`. For outlets with several rows, the main
row wins ("The Guardian" over "The Guardian blogs"); otherwise the most cautious rating wins.

**Adjustments:**
- **−40** for publishers the registry rates as **conspiracy or satire**. That's a reliability rating.
  **Political leaning is never penalised or rewarded.**
- **+10 for relevant expertise**, at most once:
  - a first-party source for an organisation named in the claim (e.g. `bankofcanada.ca`)
  - an official or research source for a statistical claim
  - a news outlet for a time-sensitive claim
- **Not used:** website traffic and popularity.

Authority describes the publisher, not whether a given statement is correct.

### 3. Evidence quality (25%)

Only the title and a roughly 500-character snippet are available, so this scores **what the snippet
shows**, not the whole article. It starts at **50** (neutral). Each **kind** of evidence counts
once, so a snippet full of numbers gets no extra credit for quantity.

| Signal | Points |
|---|---|
| The claim's own figure appears (e.g. "300,000") | +20 |
| Other specific figures, only when the snippet covers at least half the claim's keywords | +10 |
| Clear attribution ("according to", "said in a statement") | +10 |
| Checkable material (study, report, dataset, records, official statistics) | +10 |
| A reference (`[1]`, "source:", a link) | +5 |
| A direct quotation | +5 |
| Hearsay ("reportedly", "unconfirmed", "went viral") | −20 |
| Opinion ("I think", "in my opinion") | −20 |

A snippet under 80 characters stays at 50 rather than being called poor. Citations count only
here; there is no separate citation factor.

### 4. Editorial transparency (15%)

Starts at **50**. Something the snippet doesn't show is unknown, not missing.

| Signal | Points |
|---|---|
| Editorial or corrections policy (registry) | +15 |
| Peer-reviewed publisher (registry) | +10 |
| Responsible organisation identified (registry entry, government/university site, or first-party). Primary sources get this without a newsroom policy. | +10 |
| Named author or "By Name" byline | +10 |
| Publication date | +5 |
| Publisher rated conspiracy or satire | −30 |

## Other information on each ranked source

- **`relevanceScore`:** the keyword relevance on its own. It's shown as **Relevance** on the card and
  used by the stance guard (under 25 means the source can't count as supports or contradicts).
- **`credibilityScore`:** the authority factor. It's shown as **Credibility** and used by the verdict.
- **`compositeScore`:** the final score, rounded.
- **`rankingFactors`:**
  - the four scores and `finalScore`
  - `primarySource`: government, research or first-party
  - `sameReportAs`: other sources whose title and snippet are near-copies (shared words ÷ all distinct
    words ≥ 0.6), such as syndicated wire stories. It's a hint only; snippets can't prove two sources
    are independent.
  - `explanation`: one line per factor, **outside production only**

## How the ranking affects the verdict

**Directly:** the verdict's source-based score is 80% evidence score plus 20% the relevance-weighted
mean ranking score (regression usefulness) of the sources that supported or contradicted the claim.
See `ml/README.md` §6. The source **order** itself doesn't enter the calculation. The ranking also
affects the verdict **indirectly** in four ways:

1. **Which sources the AI reads:** the LangGraph evidence step reads the 8 best-ranked sources it
   hasn't read yet each round, and the legacy pipeline reads the top 12.
2. **The order of sources in the verdict prompt.**
3. **Credibility:** the verdict uses `credibilityScore`, which is the authority factor above.
4. **Conflict wording:** the conflict description names the first two sources on each side.

`sameReportAs` is informational for now. The verdict still treats every source as independent.

## Inspecting the ranking

- **Development:** with `npm run dev`, every ranking prints a table to the server console. It shows
  each source's domain, date, four factor scores, final score and the explanation lines.
- **API response:** each source in the `/api/verify` response carries `rankingFactors` with the same
  numbers.
- **Tests:** `npm test` runs `tests/ranking/ranking.test.ts`, with no network access and no API credits.
