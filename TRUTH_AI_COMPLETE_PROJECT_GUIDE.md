# TRUTH.AI — Complete Project Guide

Written for someone who knows basic software engineering but is not an AI or machine-learning expert.
Everything here describes the code **as it is in this repository** (checked 2026-11-05). Where something is a
limitation or a proposal, it says so.

**Contents**

- A. General system design
- B. Core verification pipeline (stage by stage)
- C. Search
- D. Embeddings
- E. Source ranking
- F. Final verdict
- G. Machine learning
- H. Testing
- I. Code walkthrough
- J. Limitations and future improvements

---

## A. General system design

### What TRUTH.AI does

A user types a claim (for example *"Coffee increases the risk of heart disease"*). TRUTH.AI:

1. works out exactly what is being claimed,
2. decides whether it needs to search the web,
3. searches the web,
4. ranks the sources it found by how useful they are,
5. asks an AI to read the best sources and say whether each one **supports** or **contradicts** the claim,
6. combines the strength of that evidence with the AI's own confidence into a verdict:
   **TRUE, LIKELY TRUE, MIXED, LIKELY FALSE, FALSE** or **UNVERIFIABLE**, with a confidence percentage,
7. shows the verdict, the explanation and the sources.

Images are handled by a separate pipeline (Section B, "Other inputs").

### Technologies and why each is used

| Technology | Used for | Why |
|---|---|---|
| **Next.js 16 + React** (TypeScript) | Website and API routes (`app/`) | One codebase for the pages and the server endpoints |
| **Clerk** | Sign-in / sign-up | Ready-made, secure authentication |
| **Supabase (PostgreSQL)** | Saving results, usage credits (`lib/db/`) | Hosted database with a simple client |
| **LangGraph** | Runs the verification steps as a graph (`lib/agents/langgraph/`) | Makes the research loop (search → judge → search again) explicit and bounded |
| **OpenRouter → GPT-4o-mini** | Every AI step (claim analysis, queries, evidence judging, verdict) | One API key for many models; GPT-4o-mini is cheap and good at structured JSON |
| **OpenRouter → text-embedding-3-small** | **New:** semantic relevance of sources | Same key and billing as the rest; ~$0.00002 per claim |
| **Tavily** | Web search (`lib/services/search/tavily.ts`) | A search API built for AI apps: returns title, URL, snippet, date |
| **Linear regression (scikit-learn, Python)** | Source usefulness model (`ml/`, used from `lib/source-ranking/regression.ts`) | Simple, explainable ranking model; trained offline, the app only multiplies four numbers |
| **Google Gemini 2.5 Flash** | Image analysis (`lib/services/image/`) | Multimodal model that can look at images |
| **zod** | Checking the AI's JSON answers have the right shape | Stops malformed AI output from crashing the pipeline |

### Architecture diagram (simple)

```mermaid
flowchart TD
    U[User: claim / link / social post / image] --> API["/api/verify  (/api/image for images)"]
    API --> A[1. Understand the claim<br/>AI: analyzeClaim]
    A --> D{2. Needs web research?<br/>AI: determineVerificationNeed}
    D -- "no (settled knowledge)" --> DD[AI answers directly<br/>confidence capped at 92%]
    D -- "yes (default)" --> Q[3. Write 2–4 search queries<br/>AI]
    Q --> S[4. Search the web<br/>Tavily API]
    S --> R[5. Rank sources<br/>4 factors + embeddings + linear regression]
    R --> E[6. Judge top 8 sources<br/>AI: supports / contradicts / neutral]
    E --> C{7. Enough evidence?<br/>ordinary code}
    C -- "not enough / conflicting<br/>(max 3 rounds)" --> Q2[New search queries<br/>AI] --> S
    C -- enough --> V[8. Final verdict + confidence<br/>AI explanation + verdict maths]
    DD --> OUT
    V --> OUT[9. Show verdict, explanation, sources<br/>save to Supabase]
```

> The diagrams use Mermaid. They render on GitHub, and in VS Code with the "Markdown Preview Mermaid Support" extension.

### How the components communicate

- **Browser → server:** the page `app/verify/page.tsx` sends `POST /api/verify` with `{ input, inputType }`.
- **API route → pipeline:** `app/api/verify/route.ts` checks sign-in (Clerk) and credits (Supabase), then calls
  `runLangGraphVerificationPipeline()` (`lib/agents/langgraph/pipeline.ts`).
- **Pipeline → services:** graph nodes call OpenRouter (AI and embeddings) and Tavily over HTTPS, using keys from `.env.local`.
- **Pipeline → API route → browser:** a `VerificationResult` object (claim, verdict, ranked sources, timings) is returned
  as JSON, saved to Supabase, and one credit is used — **only if the check didn't fail** with a system error.

---

## B. Core verification pipeline

The pipeline is a **LangGraph state machine** (`lib/agents/langgraph/graph.ts`). Every step ("node") reads a shared
state object and returns the fields it changes. Each AI step asks for JSON in a fixed shape (zod schema). If any AI
step fails, the node records an error and uses a safe fallback instead of crashing.

### Detailed internal workflow

```mermaid
flowchart TD
    START([START]) --> N1["analyzeClaim<br/><i>AI</i> — normalizedClaim, type, entities, keywords<br/>(original text kept unchanged)"]
    N1 --> N2["determineVerificationNeed<br/><i>AI</i> — verificationNecessary, verificationType"]
    N2 -->|"necessary = false"| N3["directDetermination<br/><i>AI</i> — label + confidence<br/>finalizeDirectVerdict: cap 92%, band rule"]
    N2 -->|"necessary = true or failed"| N4["generateSearchQueries<br/><i>AI</i> — 2–4 neutral queries"]
    N4 --> N5["searchSources<br/><i>Tavily API</i> — 8 results/query, dedupe by URL"]
    N5 --> RK["SourceRanker.rank<br/><i>code</i> 4 factors · <i>API</i> embeddings · <i>ML</i> regression"]
    RK --> N6["extractAndEvaluateEvidence<br/><i>AI</i> — top 8 unread sources → stance + quote<br/><i>code</i> stance guard: relevance < 25 → neutral"]
    N6 --> N7{"checkEvidenceSufficiency<br/><i>code</i> — cross-reference"}
    N7 -->|"no decisive source"| N8["additionalResearch<br/><i>AI</i> — 1–3 new queries"]
    N7 -->|"weak consensus, both sides"| N9["investigateConflict<br/><i>AI</i> — 1–3 targeted queries"]
    N8 --> N5
    N9 --> N5
    N7 -->|"sufficient, or 3rd round reached"| N10["finalVerification<br/>FactCheckEngine: <i>AI</i> verdict text<br/><i>code</i> finalizeEvidenceVerdict (maths)"]
    N3 --> N11
    N10 --> N11["generateResult<br/><i>code</i> — citations"]
    N11 --> END([END → pipeline.ts builds VerificationResult])
```

### Every stage: in, process, out, where, and what kind

| # | Stage | Goes in | What happens | Comes out | File / function | Kind |
|---|---|---|---|---|---|---|
| 1 | Submit | Text typed by user (claim, link or post text) | Sign-in + credit check | `rawInput` | `app/api/verify/route.ts` | Ordinary code |
| 2 | Understand claim | `rawInput` | AI rewrites it as a clear statement, fixes obvious spelling, lists entities and 3–8 keywords | `normalizedClaim`, `keywords`, `entities`, `claimType` (original kept as `rawText`) | `nodes.ts → analyzeClaim`, prompt `lib/prompts/claimExtraction.ts` | AI |
| 3 | Need research? | normalized claim | AI decides if this is settled knowledge (no search) or needs evidence; **any failure → research** | `verificationNecessary`, `verificationType` | `determineVerificationNeed` | AI |
| 3b | No-search answer | normalized claim | AI answers from its own knowledge | label + confidence, **max 92%** | `directDetermination`, `finalizeDirectVerdict` | AI + code |
| 4 | Search queries | claim, type, entities | AI writes 2–4 neutral queries | `searchQueries` | `generateSearchQueries` | AI |
| 5 | Search | queries | Tavily search, 8 results each, low-credibility domains excluded, duplicates removed | `Source[]` (title, URL, ~500-char snippet, date) | `searchSources`, `TavilySearchProvider` | External API |
| 6 | Rank | sources + claim | 4 factors → regression usefulness score; **new:** embedding similarity feeds relevance | `RankedSource[]` sorted best first | `SourceRanker.rank` (`lib/source-ranking/`) | Code + API + ML model |
| 7 | Judge evidence | top 8 unread sources | AI labels each source supports / contradicts / neutral / unrelated and quotes the key sentence; sources with relevance < 25 can't be decisive | stances, evidence quotes | `extractAndEvaluateEvidence`, `sourceStanceGuards.ts` | AI + code |
| 8 | Enough evidence? | all judged sources | Counts decisive sources and how strongly they agree | `sufficient` / `insufficient` / `conflicting` | `checkEvidenceSufficiency`, `crossReference.ts` | Ordinary code |
| 9 | More research | claim, previous queries, conflicts | AI writes 1–3 new queries; loops to step 5. **At most 3 rounds** (`LANGGRAPH.maxResearchIterations`) | new queries | `additionalResearch`, `investigateConflict` | AI |
| 10 | Verdict | claim + all ranked, judged sources | AI writes a verdict and explanation; code computes the final label and % from source strength + AI confidence | label, confidence, summary, scoring breakdown | `finalVerification` → `FactCheckEngine.verify` → `finalizeEvidenceVerdict` | AI + code |
| 11 | Display | `VerificationResult` | Shown on the page; saved to Supabase; 1 credit used if not an error | Result page | `pipeline.ts`, `app/verify/page.tsx` | Code |

### Other inputs (current behaviour, stated honestly)

- **Links and social-media posts:** the form accepts them, but the active pipeline **does not fetch the page**. The
  link text itself goes into the graph as if it were a claim. A URL fetcher exists (`lib/agents/shared/urlResolver.ts`)
  but is only used by the old, unused pipeline (`lib/agents/legacy/`). This is listed under limitations.
- **Images:** a separate pipeline (`app/api/image/route.ts` → `lib/agents/image/pipeline.ts` →
  `lib/services/image/`) uses Gemini to analyse the image, reads its metadata, and runs a reverse-image search through
  Tavily. It does not use the source ranking or verdict maths described below.

---

## C. Search

### How Tavily works here

Tavily is a search engine with an API. TRUTH.AI sends it a query and gets back, for each result, a **title, URL,
snippet (~500 characters of text from the page), publication date (if known) and Tavily's own relevance score**.
TRUTH.AI never downloads the full pages — everything later (ranking, AI judging) works from the title + snippet.

Settings (`lib/services/search/tavily.ts`, `lib/config/pipeline.ts`): 8 results per query, `basic` search depth,
and a short block-list of known fake-news sites (`LOW_CREDIBILITY_DOMAINS`). Everything else is filtered by ranking,
not by blocking.

### How queries are generated

The AI writes 2–4 **neutral** queries — the prompt tells it not to assume the claim is true or false, so it searches
for evidence both ways (`lib/prompts/research.ts`). If that AI call fails, the claim itself is used as the query.

### How sources are collected

All queries run in parallel; results are merged, and any URL already seen is dropped. The merged list is ranked
(Section E) before the AI reads anything.

### How the system decides more research is needed

`checkEvidenceSufficiency` (ordinary code, no AI) looks at the sources the AI has judged so far:

- **no source supports or contradicts** → `insufficient` → the AI writes new queries (`additionalResearch`);
- **sources on both sides and only weak consensus** → `conflicting` → the AI writes queries aimed at the
  disagreement (`investigateConflict`);
- otherwise → `sufficient` → verdict.

After the **3rd round** it always moves to the verdict, so the loop cannot run forever.

---

## D. Embeddings

### The problem they solve

Before this change, "relevance" was **keyword matching**: what share of the claim's keywords appear in the source's
title + snippet. That fails when a source uses different words:

> **Claim:** "Coffee increases the risk of heart disease."
> **Source:** "Research suggests a possible relationship between caffeine consumption and cardiovascular problems."

None of the keywords *coffee*, *heart*, *disease*, *risk* appears, so keyword relevance = **0%**, even though the
source is clearly on topic.

### What an embedding is

An **embedding** is a list of numbers that represents the *meaning* of a piece of text. The model we use
(`text-embedding-3-small`) turns any text into a list of **1,536 numbers**. This list is called a **vector**.

The model was trained on huge amounts of text so that texts with similar meanings get similar vectors. "Caffeine"
and "coffee" end up close; "cardiovascular" and "heart disease" end up close; "Eiffel Tower" ends up far away.

### What a vector is

A vector is just an ordered list of numbers, which you can picture as an arrow from the origin to a point. With 2
numbers it is an arrow on a flat page; with 1,536 numbers you can't picture it, but the maths is identical.

### How text becomes numbers (simplified)

1. The text is split into **tokens** (whole words or word pieces: "cardiovascular" → "card", "iovascular").
   Because unknown or misspelled words are split into pieces, a typo like "goverment" still produces pieces close
   to "government".
2. A neural network reads all tokens together (so context matters) and outputs the 1,536 numbers.
3. We don't train this network; we call it through the API.

### Cosine similarity

To compare two vectors we measure the **angle** between their arrows:

```
cosine similarity = (A · B) / (|A| × |B|)
  A · B   = a1×b1 + a2×b2 + … (the "dot product")
  |A|     = √(a1² + a2² + …)  (the arrow's length)
```

- **1** → arrows point the same way → same meaning
- **0** → at right angles → unrelated
- **−1** → opposite directions (rare for text)

Only the direction matters, not the length — a long and a short text about the same thing can still score high.

**Tiny worked example (2 numbers instead of 1,536):**

| Text | Vector |
|---|---|
| Claim: coffee & heart | A = (3, 4) |
| Source: caffeine & cardiovascular | B = (4, 3) |
| Source: Eiffel Tower | C = (4, −3) |

- A·B = 3×4 + 4×3 = 24; |A| = |B| = 5 → cos = 24 / 25 = **0.96** (very similar)
- A·C = 3×4 + 4×(−3) = 0 → cos = **0** (unrelated)

### Real measurements (text-embedding-3-small, measured 2026-11-05)

| Text compared with "Coffee increases the risk of heart disease." | Cosine |
|---|---|
| "Research suggests a possible relationship between caffeine consumption and cardiovascular problems." | **0.662** |
| "Large cohort study finds moderate coffee drinking is **not** linked to higher cardiovascular risk." | **0.594** |
| "Coffee prices rose 20% this year due to drought in Brazil." | 0.395 |
| "The Eiffel Tower was completed in 1889 for the World's Fair." | −0.088 |

And for a typo: "The **goverment** raised the minimum wage in 2024." vs "The government increased the minimum wage last year." → **0.788**.

### Why similarity is NOT agreement

Look at the second row: a study saying coffee is **not** linked to heart risk scores 0.594 — almost as high as the
supporting one. Embeddings measure **"is this about the same thing?"**, not **"does it agree?"**. That is exactly
what we want for *relevance* (a source that disproves the claim is very relevant!). Whether a source supports or
contradicts is decided **later, by the AI evidence step**, never by embeddings.

### How embeddings are used in TRUTH.AI (implemented)

File: `lib/source-ranking/embeddings.ts`, settings in `lib/config/ai.ts` (`EMBEDDINGS`) and
`lib/config/ranking.ts` (`SEMANTIC_RELEVANCE`).

1. After each search, the claim and every new source's **title + snippet** are sent in **one** request.
2. Cosine similarity between the claim vector and each source vector is computed (ordinary code).
3. The cosine is turned into a 0–100 **semantic score**: cosine ≤ 0.20 → 0, cosine ≥ 0.70 → 100, linear in between.
   (These limits come from the measurements above: unrelated ≈ 0, same subject ≈ 0.5–0.7, a rewording ≈ 0.8.)
4. **Relevance = 0.4 × keyword score + 0.6 × semantic score.**
5. Relevance then goes into the existing *relevance + recency* factor — nothing else changes.

**Coffee example:** keyword = 0, cosine 0.662 → semantic = (0.662 − 0.20) / 0.50 × 100 = 92.4 →
relevance = 0.4 × 0 + 0.6 × 92.4 = **55.4** (was **0**).

**Why blend instead of replace?** Keywords are exact and cheap, and catch specific names and numbers that embeddings
can blur (e.g. "2022" vs "2023" are close in meaning-space). Embeddings catch synonyms and paraphrases. Using both is
more robust than either alone, and the keyword score is still there if embeddings are unavailable.

**Costs and safety:**
- One request per search round, all texts batched; ~$0.000003 for 10 texts. Already-embedded texts are cached in memory.
- If the key is missing, the request fails or takes over 8 seconds, ranking silently falls back to **keyword-only
  relevance** — exactly the old behaviour. Nothing crashes; tests check this.
- Turn it off with `EMBEDDINGS=off` in `.env.local` (used for the before/after comparison).

### OpenAI Embeddings vs Sentence Transformers (the choice)

| | OpenAI `text-embedding-3-small` (via OpenRouter) — **chosen** | Sentence Transformers (e.g. `all-MiniLM-L6-v2`) |
|---|---|---|
| Where it runs | Provider's servers (API call) | Locally, inside our server |
| Cost | ~$0.02 per 1M tokens (~$0.00002 per claim) | Free per call; costs CPU/memory |
| Setup | None — works with the existing OpenRouter key (tested) | Python model, or a JS port (`transformers.js` + ONNX runtime, a large native dependency) |
| Fits this app? | Yes: the app is serverless Next.js/TypeScript and already calls OpenRouter | Harder: a Python model can't run inside the Next.js server; the JS port adds a heavy dependency and slow cold starts |
| Quality | Strong general-purpose model, 1,536 dims, handles typos via word pieces | Good, smaller (384 dims) |
| Privacy | Text is sent to the provider (it already is, for the AI steps) | Stays on our server |
| Failure mode | Network/API failure → keyword fallback | None from network; can run out of memory |

**Decision:** OpenAI embeddings via OpenRouter, because the project is TypeScript/serverless, already sends the same
text to OpenRouter, and it needed no new infrastructure. Sentence Transformers would be the better choice if cost per
call or keeping data on our own server mattered more. The code is written so another embedder could be plugged in:
`SourceRanker` takes any function with the `SemanticScorer` signature.

---

## E. Source ranking

Files: `lib/source-ranking/factors.ts` (the four factors), `scorer.ts`, `ranker.ts`, `regression.ts`,
settings in `lib/config/ranking.ts`. Ranking is **deterministic** (same input → same order) and never looks at
whether a source supports or contradicts the claim.

### The four factors (each 0–100)

**1. Relevance + recency (R)** — is the source about the claim, and is it recent enough?
- relevance = 0.4 × keyword score + 0.6 × semantic score (keyword only if embeddings are unavailable)
- keyword score = % of the claim's keywords found in the title + snippet. **New:** words are compared by stem
  ("vaccines" = "vaccination") and with small-typo tolerance ("goverment" = "government"); see Section J/typos.
- recency = 0.5 ^ (age in days ÷ half-life). The half-life depends on how time-sensitive the claim is:
  14 days (breaking news), 365 days (default), 3,650 days (stable facts).
- R = relevance × ((1 − influence) + influence × recency) — recency can only *reduce* relevance a bit, never make
  an irrelevant source relevant.

**2. Authority (A)** — how trustworthy is the website?
- Looks up the domain (and its parent domains) in a registry of rated sources (`lib/agents/shared/domainAuthorityRegistry.ts`,
  `sourceRatings.wikipedia.json`), e.g. Reuters, CDC, Nature high; known fake-news sites low.
- Unknown sites start at 50; government/university domains slightly higher; user-generated platforms lower.
- Boosts for first-party sources (e.g. the Bank of Canada's own site for a Bank of Canada claim) and topic experts.

**3. Evidence quality (E)** — does the snippet show real evidence?
- Looks for evidence signals in the snippet: figures matching the claim, attribution ("according to", "data from"),
  checkable material ("study", "report", "census", "peer-reviewed", "doi"), references/links; it penalises hearsay
  ("reportedly", "allegedly", "went viral") and opinion ("I think", "op-ed"). Only the snippet is visible, so this
  describes the snippet, not the whole article.

**4. Editorial transparency (T)** — does the source show who is responsible for it?
- Starts at 50; adds points for a published editorial/corrections policy (+15, from the registry), peer review (+10),
  an identified organisation (+10), a named author (+10) and a publication date (+5); a publisher known to be
  unreliable loses 30.

### The ranking score: linear regression

```
U = −35.1527 + 0.8241·R + 0.3133·A + 0.2481·E + 0.0044·T      (then clamped to 0–100)
```

| Symbol | Meaning | Coefficient means… |
|---|---|---|
| **U** | Predicted usefulness of the source (0–100) — the ranking score | |
| **R** | Relevance + recency (0–100) | each extra point of R adds **0.82** points of usefulness — the biggest effect |
| **A** | Authority (0–100) | each extra point adds **0.31** |
| **E** | Evidence quality (0–100) | each extra point adds **0.25** |
| **T** | Editorial transparency (0–100) | each extra point adds **0.004** — almost nothing (see below) |
| **−35.15** | Intercept | the starting point when all four factors are 0 |

**The negative intercept, in plain English:** a source with zero relevance, zero authority, zero evidence and zero
transparency would score −35 — then clamped to 0. It means a source has to *earn* its usefulness: a source needs
roughly R + A + E around 60–70 each before it reaches a middle score. It does **not** mean anything is "negative" in the
real world; it is where the fitted straight line crosses zero. (The coefficients add up to ~1.39, so a source scoring
100 on everything predicts −35.15 + 138.99 ≈ 103.8 → clamped to 100.)

**Why is T almost zero?** The training labels (Section G) were generated by a rubric where transparency has a small
weight *and* is correlated with authority (trusted outlets are also transparent). When two features carry the same
information, linear regression gives the credit to one of them. It doesn't mean transparency is worthless — only that,
in this data, it adds nothing that authority doesn't already say.

**Worked example (computed with the app's model):**

| Source | R | A | E | T | U |
|---|---|---|---|---|---|
| Relevant, authoritative news report | 80 | 90 | 70 | 75 | −35.15 + 65.93 + 28.20 + 17.37 + 0.33 = **76.67** |
| Relevant but unreliable blog | 80 | 20 | 30 | 20 | **44.57** |
| Authoritative but off-topic page | 30 | 90 | 70 | 75 | **35.47** |

So relevance dominates (the off-topic authoritative page ranks last), but authority still separates a reliable
report from an unreliable one about the same topic.

If the model file is missing or corrupted, ranking falls back to the fixed formula
`0.35·R + 0.25·A + 0.25·E + 0.15·T`.

### How embeddings fit in, without changing the formula

Embeddings change only **how R's relevance part is measured**. The four factors, the regression formula and its
coefficients are unchanged. In the coffee example, the caffeine/cardiovascular source's R rises from about 0 to
about 55, so it moves up the ranking and is more likely to be among the 8 sources the AI reads.

One honest caveat: the regression was trained with R computed from **keywords only** (Section G). With embeddings, R
values for paraphrasing sources are higher than any keyword-only R would have been. The formula still behaves
sensibly (higher relevance → higher usefulness), but strictly the model was not retrained on the new R.

### Relevance also feeds the verdict

The same relevance number is shown on each source card and is used twice later:
- **Stance guard:** a source with relevance < 25 can't count as supporting/contradicting (`sourceStanceGuards.ts`).
- **Source strength** in the verdict = credibility × relevance (Section F).

So better relevance also means paraphrasing sources count properly as evidence.

---

## F. Final verdict

File: `lib/fact-check/finalVerdict.ts` — the **one** place the label and % are decided. Settings: `lib/config/scoring.ts`.

### 1. Supporting vs opposing evidence

The AI evidence step labels each source **supports / contradicts / neutral / unrelated** and quotes the sentence it
relied on. Only *supports* and *contradicts* count. The stance guard turns low-relevance decisive sources into neutral.

### 2. Evidence strength

```
source strength   = credibility × relevance           (both as 0–1)
side strength     = 1 − (1 − s1)(1 − s2)…              ("at least one of them is right")
evidence strength = winning side − 0.5 × losing side
```

The side formula means extra sources add strength but with diminishing returns, and can never exceed 100%.

### 3. Source usefulness

The relevance-weighted average regression score (U) of the sources that took a side.

### 4. Combining

```
evidence score  = 100 × evidence strength
source-based    = 0.8 × evidence score + 0.2 × usefulness
confidence      = 0.6 × source-based + 0.4 × AI confidence
```

### 5. Selecting the label

The label is the **band** the confidence falls in, pointing the way the evidence points:

| Confidence | Evidence supports | Evidence contradicts |
|---|---|---|
| 82–100 | TRUE | FALSE |
| 62–81 | LIKELY TRUE | LIKELY FALSE |
| 42–61 | MIXED | MIXED |
| below 42 | UNVERIFIABLE (no %) | UNVERIFIABLE (no %) |

Safety rules:
1. If the AI says UNVERIFIABLE, or points the opposite way to the evidence → its confidence is ignored; sources alone decide.
2. Credible sources (credibility ≥ 65) on both sides with similar strength → **MIXED**.
3. No decisive source, or evidence strength under 20% → **UNVERIFIABLE**, however confident the AI is.
4. The no-search path (AI answers from knowledge) can never exceed **92%**.

### What each verdict means

| Verdict | Meaning |
|---|---|
| TRUE / FALSE | Strong, credible sources consistently support / contradict the claim |
| LIKELY TRUE / LIKELY FALSE | The evidence points that way but is not strong enough to be certain |
| MIXED | Credible sources disagree, or the claim is partly true and partly false |
| UNVERIFIABLE | Not enough relevant evidence to decide (not the same as false) |

### Worked example (computed with the app's code)

Claim judged FALSE by the AI with 90% confidence; four sources:

| Source | Stance | Credibility | Relevance | Strength | Usefulness U |
|---|---|---|---|---|---|
| 1 | contradicts | 92 | 90 | 0.92 × 0.90 = 0.828 | 80 |
| 2 | contradicts | 85 | 75 | 0.6375 | 70 |
| 3 | supports | 40 | 60 | 0.24 | 35 |
| 4 | neutral | 70 | 50 | (ignored) | |

- contradict side = 1 − (1 − 0.828)(1 − 0.6375) = **0.9377**; support side = **0.24**
- evidence strength = 0.9377 − 0.5 × 0.24 = **0.8177** → evidence score **81.77**
- usefulness = (90·80 + 75·70 + 60·35) / (90 + 75 + 60) = **64.67**
- source-based = 0.8 × 81.77 + 0.2 × 64.67 = **78.35**
- confidence = 0.6 × 78.35 + 0.4 × 90 = **83.0** → band 82–100, evidence contradicts → **FALSE, 83%**

---

## G. Machine learning

### What model

A **linear regression** model (scikit-learn `LinearRegression(positive=True)`), version `lr-2026-11-03-442c6629`,
stored in `lib/source-ranking/model/usefulness-model.json`. Training code: `ml/train.py`. The app does not run Python;
it reads the four coefficients and the intercept from the JSON file and computes the formula in TypeScript.

### What linear regression means

It finds the straight-line formula `U = b0 + b1·R + b2·A + b3·E + b4·T` that makes the predicted U as close as
possible to the labelled U in the training data (it minimises the sum of squared errors). `positive=True` forces every
coefficient to be ≥ 0, so a more relevant or more authoritative source can never be predicted as *less* useful.
(Without that constraint, an earlier version — v1 — learned a slightly negative authority weight and ranked an
on-topic junk site level with the CDC.)

### What it learns

How much each of the four factors should count when deciding which sources are most useful to read.

### The training data — synthetic, not human-labelled

`ml/data/synthetic/source_usefulness_{train,test}.synthetic.csv`, made by `ml/generate_synthetic_data.py`:
134 training rows and 50 test rows. Each row has the four factor scores and a **usefulness label produced by a written
rubric** (rules such as "relevance matters most; low authority caps the score"), plus noise, across source
"archetypes" (e.g. relevant-but-unreliable, authoritative-but-off-topic).

**This data is synthetic.** It was not labelled by people and is not scientifically validated. The model therefore
learns *the rubric*, not proven real-world usefulness.

### How well it fits (on the 50 held-out synthetic rows)

| | MAE | RMSE | R² |
|---|---|---|---|
| Linear regression | 7.75 | 10.72 | 0.833 |
| Old fixed formula (35/25/25/15) | 14.12 | 20.60 | 0.383 |

- **MAE** — the average size of the miss, in points (0–100 scale).
- **RMSE** — like MAE but big misses count more.
- **R²** — the share of the variation in the labels that the model explains (1 = perfect, 0 = no better than always
  guessing the average).

Per-row predictions: `ml/reports/usefulness_test_predictions.csv`.

### Limitations

- Labels are synthetic; real-world accuracy of the ranking is not measured by these numbers.
- Only four inputs; it can't see the full article.
- Linear: it can't learn interactions (e.g. "authority matters more for health claims").
- Trained on keyword-based R; not retrained on embedding-based R.

---

## H. Testing

There are two kinds of tests.

### 1. Automated code tests (no AI, no internet)

`npm test` — 146 tests (all passing on 2026-11-05) covering the verdict maths (including 5,000 random scenarios
checked against an independent re-implementation), the four ranking factors, the regression model, embeddings
(cosine maths, semantic scale, fallback when the API fails), typo/stem matching, and error handling. Plus
`npm run ml:test` for the Python training code. These prove the **code does what it is designed to do**; they don't
prove the verdicts are right about the world.

### 2. Live evaluation on 70 real claims

**How the claims were selected.** `ml/data/claims/eval_set_v1.jsonl`: 70 real claims, 10 each in politics, health,
science, technology, economics, general knowledge and history; 15 easy, 30 medium, 25 hard. Expected answers:
19 TRUE-side, 23 FALSE-side, 16 MIXED, 12 UNVERIFIABLE (genuinely unresolved questions, e.g. the origin of COVID-19).
Tags: 11 contain real typos, 18 are paraphrased, 22 are multi-part, 15 numeric.

**Where reference answers came from.** Each claim has an explanation, reference sources with URLs and dates, and a
`limitations` note. Sources are official bodies (WHO, NASA, NOAA, US Treasury, UN, National Toxicology Program),
fact-checkers (Snopes) and — for most claims — Wikipedia articles, which in turn cite primary sources. Every URL was
fetched and checked on 2026-11-05 (`npm run ml:validate -- claims <file> --check-urls`). Honest caveat: many claims
rely on a single Wikipedia reference, and a few are borderline (listed in each claim's `limitations`).

**Keeping answers separate.** The evaluation script sends **only the claim text** to the pipeline
(`runLangGraphVerificationPipeline({ rawInput: c.claim })`). Expected verdicts and reference URLs are read only
afterwards, to score the output. TRUTH.AI searches the web independently.

**Mapping six verdicts to four classes.** TRUE + LIKELY TRUE → *TRUE-side*; FALSE + LIKELY FALSE → *FALSE-side*;
MIXED; UNVERIFIABLE. (TRUE vs LIKELY TRUE is the same factual call with different certainty.) API/system failures are
counted separately and excluded from the metrics — in these runs there were none.

### The metrics, in plain English

- **Accuracy** — out of all claims, how many got the right class.
- **Precision (for a class)** — when the system says "FALSE-side", how often is it really false.
- **Recall (for a class)** — of all claims that really are false, how many did the system call false.
- **F1** — one number balancing precision and recall (harmonic mean); low if either is low.
- **Macro average** — average over the four classes, each counting equally.
- **Weighted average** — average weighted by how many claims are in each class.
- **Confusion matrix** — a table: rows = the right answer, columns = what the system said; the diagonal is correct.

### Actual results (run 2026-11-06, GPT-4o-mini, with embeddings)

Full report: `ml/reports/eval-v1/metrics.md`; charts in `ml/reports/eval-v1/`.

| | |
|---|---|
| Claims run / completed / system failures | 70 / 70 / 0 |
| Correct / incorrect | 37 / 33 |
| **Accuracy (4 classes)** | **52.9%** |
| Accepted-label rate (verdict in the claim's list of acceptable labels) | 61.4% |
| Results returned as UNVERIFIABLE | 0 |

| Class | Precision | Recall | F1 | Claims |
|---|---|---|---|---|
| TRUE-side | 50.0% | 100.0% | 66.7% | 19 |
| FALSE-side | 62.1% | 78.3% | 69.2% | 23 |
| MIXED | 0.0% | 0.0% | 0.0% | 16 |
| UNVERIFIABLE | 0.0% | 0.0% | 0.0% | 12 |
| Macro average | 28.0% | 44.6% | 34.0% | |
| Weighted average | 34.0% | 52.9% | 40.8% | |

Confusion matrix (rows = expected, columns = predicted):

| | TRUE-side | FALSE-side | MIXED | UNVERIFIABLE |
|---|---|---|---|---|
| TRUE-side | **19** | 0 | 0 | 0 |
| FALSE-side | 3 | **18** | 2 | 0 |
| MIXED | 7 | 9 | **0** | 0 |
| UNVERIFIABLE | 9 | 2 | 1 | **0** |

By subject: economics 70%, politics 60%, technology 60%, general knowledge 50%, health 50%, science 50%, history 30%
(10 claims each). By feature: claims with typos 10/11 correct, numeric 14/15, paraphrased 10/18, multi-part 11/22.

![Overall metrics](ml/reports/eval-v1/metrics.png)
![Confusion matrix](ml/reports/eval-v1/confusion_matrix.png)
![Accuracy by subject](ml/reports/eval-v1/by_category.png)

### Before vs after embeddings

Same 70 claims, same day, run once with embeddings and once with `EMBEDDINGS=off`:

| | Keyword only | With embeddings |
|---|---|---|
| Accuracy | 55.7% (39/70) | 52.9% (37/70) |
| Macro F1 | 38.2% | 34.0% |
| Weighted F1 | 45.5% | 40.8% |

![Before vs after](ml/reports/eval-v1/before_after_embeddings.png)

**This is not evidence that embeddings made things worse.** Two facts:

1. **37 of 70 claims never searched** (the AI judged them settled knowledge and answered directly), so embeddings
   could not affect them.
2. **Run-to-run noise is larger than the difference.** On the 36 claims that skipped search in both runs — where
   embeddings play no part at all — 5 verdicts still changed between runs, purely from AI randomness and live data.
   On the 30 claims that searched in both runs: 15 correct with embeddings vs 17 without — a 2-claim difference.

So the honest conclusion is: **on this test, embeddings produced no measurable change in verdict accuracy.** Their
measurable effect is on *ranking* — e.g. the AHA journal page "Caffeine and Cardiovascular Disease" went from relevance
67 to 85 for a coffee/heart claim (chart below), and in unit tests a source with zero shared keywords went from
relevance 0 to 55. A fair verdict-level comparison would need repeated runs with frozen search results.

![Ranking comparison](ml/reports/eval-v1/ranking_comparison.png)

### What the results tell us

- TRUTH.AI is good at **clear-cut claims**: every TRUE-side claim was caught, and most FALSE-side ones.
- It is **bad at nuance**: it never answered MIXED correctly and never said UNVERIFIABLE. It pushes partly-true and
  unresolved claims to TRUE or FALSE — mostly TRUE (16 of the 28 MIXED/UNVERIFIABLE claims were called TRUE-side).
- **Skipping search hurts**: over half the claims were answered from the AI's memory, where the evidence-based safety
  rules (which can force MIXED/UNVERIFIABLE) don't apply. Example: "Antibiotics are efective against viral infections"
  was answered TRUE 90% without searching — a clear mistake.
- Typos were handled well (10/11).

### What the results do not prove

- Not a precise accuracy figure: one run, 70 claims (one claim ≈ 1.4 points), live web, AI randomness.
- Not proof embeddings help or hurt verdicts (see above).
- Not a general accuracy: the claims were chosen to be hard and nuanced, and the MIXED/UNVERIFIABLE share (40%) is
  much higher than in typical everyday claims.
- Reference answers depend mostly on Wikipedia and a few official sources.

---

## I. Code walkthrough

### Important files

| File | What it does |
|---|---|
| `app/verify/page.tsx` | The claim page: form, result card (shows the original claim and "Checked as"), source cards |
| `app/api/verify/route.ts` | API endpoint: auth, credits, calls the pipeline, saves the result |
| `lib/agents/langgraph/pipeline.ts` | Runs the graph, turns the final state into a `VerificationResult`, maps AI outages to errors |
| `lib/agents/langgraph/graph.ts` | Declares the nodes and the edges (the flowchart above) |
| `lib/agents/langgraph/nodes.ts` | The code of every node |
| `lib/agents/langgraph/llm.ts` | Creates the OpenRouter chat model (GPT-4o-mini, token cap) |
| `lib/prompts/*.ts` | All prompts sent to the AI |
| `lib/services/search/tavily.ts` | Tavily search client |
| `lib/source-ranking/factors.ts` | The four factors, keyword matching (stems + typos), semantic relevance scale |
| `lib/source-ranking/embeddings.ts` | **New:** embeddings API call, cosine similarity, cache, safe fallback |
| `lib/source-ranking/ranker.ts` | Ranks sources: factors → embeddings → regression → sorted list |
| `lib/source-ranking/regression.ts` | Loads the model JSON and computes U |
| `lib/fact-check/engine.ts` | `FactCheckEngine`: verdict prompt to the AI, then calls the verdict maths |
| `lib/fact-check/finalVerdict.ts` | All verdict maths: strength, bands, safety rules, explanation |
| `lib/fact-check/crossReference.ts` | Consensus check used for "enough evidence?" |
| `lib/config/*.ts` | Every tunable number (weights, limits, bands, models) |
| `ml/train.py`, `ml/evaluate.py` | Train and evaluate the regression |
| `scripts/eval-claims.ts`, `ml/claim_metrics.py` | Run the claim evaluation and compute metrics/graphs |
| `scripts/compare-ranking.ts` | Rank the same search results with and without embeddings |

### One claim traced through the code

Input: `"The goverment of Canada froze handgun sales in 2022"` (a real run on 2026-11-05 returned **TRUE, 92%**).

1. `app/verify/page.tsx` → `fetch('/api/verify', { input, inputType: 'text' })`
2. `app/api/verify/route.ts` → validates with zod → checks credits → `runLangGraphVerificationPipeline({ rawInput })`
3. `pipeline.ts` → `graph.invoke({ originalInput })`
4. `nodes.ts › analyzeClaim` → `createReasoningLLM().withStructuredOutput(claimAnalysisSchema)` →
   normalizedClaim *"The government of Canada froze handgun sales in 2022."*, keywords, entities
5. `determineVerificationNeed` → necessary = true → `routeAfterVerificationNeed` → `generateSearchQueries`
6. `searchSources` → `TavilySearchProvider.search()` per query → merge →
   `new SourceRanker(registry, undefined, semanticSimilarities).rank(sources, context)`
   - `semanticSimilarities()` → `embedTexts()` (one OpenRouter request) → `cosineSimilarity()` per source
   - per source `scoreSource()` → `computeFactors()` → `relevanceRecency()` (`keywordCoverage()` + `semanticRelevance()`),
     `authority()`, `evidenceQuality()`, `editorialTransparency()`
   - `predictUsefulness()` → U; sort by U
   - In that run: reuters.com (keyword 67, cosine 0.73 → relevance 87), canada.ca, pm.gc.ca, …
7. `extractAndEvaluateEvidence` → AI stances for the top 8 → `downgradeLowRelevanceStance()`
8. `checkEvidenceSufficiency` → `crossReferenceSources()` → `sufficient` → `finalVerification`
9. `FactCheckEngine.verify()` → AI verdict JSON → `assessEvidence()` → `aggregateUsefulness()` →
   `finalizeEvidenceVerdict()` → TRUE 92 → (if the label changed, `explainVerdict()`)
10. `generateResult` → citations → `pipeline.ts` returns `{ status: 'verified', claim: { rawText, normalizedText }, verdict, sources }`
11. The page shows *"The goverment of Canada froze handgun sales in 2022"* and underneath *Checked as: "The government of Canada…"*.

### Formulas in one place

| Formula | Where |
|---|---|
| keyword = matched claim keywords ÷ all claim keywords × 100 | `factors.ts › keywordCoverage` |
| semantic = clamp((cos − 0.20) / 0.50, 0, 1) × 100 | `factors.ts › semanticRelevance` |
| relevance = 0.4·keyword + 0.6·semantic | `factors.ts › relevanceRecency` |
| R = relevance × ((1 − i) + i · 0.5^(age/half-life)) | same |
| U = −35.1527 + 0.8241R + 0.3133A + 0.2481E + 0.0044T | `regression.ts` |
| strength = credibility × relevance; side = 1 − Π(1 − s) | `finalVerdict.ts` |
| confidence = 0.6·(0.8·evidence + 0.2·usefulness) + 0.4·AI | `finalVerdict.ts` |

---

## J. Limitations and future improvements

### Typos — what the issue was and what was fixed

**What caused it.** The AI step (`analyzeClaim`) already corrected most typos *incidentally* — tested: "goverment" →
"government", "Vacines … autsim" → "Vaccines … autism". But three things were wrong:

1. **The prompt never asked for it**, so correction was luck, not a rule — and nothing told the AI *not* to "correct"
   names or numbers.
2. **Keyword matching was exact-word.** "vaccines" ≠ "vaccination", "handguns" ≠ "handgun", and any typo the AI left in
   the keywords scored as missing. A perfectly relevant source scored only 50% relevance in tests.
3. **The result page showed the AI's rewritten claim** as if it were what the user typed — a silent rewrite.

**What was fixed.**

1. Prompt rule (`lib/prompts/claimExtraction.ts`): correct obvious spelling in `normalizedText` and keywords only;
   never change names, numbers, dates, places or meaning; keep `rawText` exactly as typed.
2. Keyword matching (`factors.ts`): words are compared by **stem** (common endings removed: vaccines/vaccination/
   vaccinated → "vaccin") and with **small-typo tolerance** (Damerau–Levenshtein edit distance: 1 edit for words of 6+
   letters, 2 edits for 9+, same first letter required, so "price"/"prize" and "health"/"wealth" do *not* match).
3. Embeddings (Section D) are naturally typo-tolerant because they work on word pieces.
4. The result page shows the user's **original** text, with a small *"Checked as: …"* line when the system's
   interpretation differs. The original is never altered.

### Current limitations

- **Links are not fetched** by the active pipeline (Section B).
- **Only snippets are read** (~500 characters per source), never full articles.
- **The no-search path** relies on the AI's own knowledge (capped at 92%) and can be confidently wrong — it was used
  for 37 of 70 evaluation claims.
- **MIXED and UNVERIFIABLE are almost never produced correctly** (0/28 in the evaluation).
- **Multi-part claims** are judged as a whole, not split into parts.
- **Regression labels are synthetic**; the model was not retrained on embedding-based relevance.
- **Embedding scale (0.20–0.70)** was set from a handful of measured examples, not tuned on a large labelled set.
- **Live results vary**: search results change daily and the AI is not perfectly deterministic.
- **Source registry** coverage is limited; unknown domains get a neutral authority.

### Future improvements

0. **Highest value, based on the evaluation:** always search (or at least for claims with nuance words like "only",
   "always", "first", multi-part claims), so the evidence rules that produce MIXED/UNVERIFIABLE can apply; and tune the
   verdict prompt for partly-true claims.
1. Fetch and read linked pages (reuse `urlResolver.ts`) and full article text for the top sources.
2. Split multi-part claims and verify each part.
3. Collect human labels for real sources; retrain the regression on embedding-based relevance.
4. Tune the semantic scale and keyword/semantic weight on labelled data.
5. Cache search results so evaluations are repeatable.
6. Always search (or clearly label) no-search answers.
