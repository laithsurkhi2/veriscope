# TRUTH.AI

Fact-checking web app: a user submits a claim, TRUTH.AI searches the web (Tavily), ranks the sources,
has GPT-4o-mini (via OpenRouter, orchestrated with LangGraph) judge what each source says, and returns a
verdict (TRUE, LIKELY TRUE, MIXED, LIKELY FALSE, FALSE or UNVERIFIABLE) with a verification confidence score.

## Commands

| Task | Command |
|---|---|
| Run the app | `npm run dev` |
| Production build | `npm run build` |
| Type-check | `npm run type-check` |
| Lint | `npm run lint` |
| Automated tests (TypeScript, no network or API keys) | `npm test` |
| One-time ML setup (Python venv + scikit-learn in `ml/.venv`) | `npm run ml:setup` |
| Validate the datasets | `npm run ml:validate` |
| Train the linear-regression model | `npm run ml:train` |
| Evaluate the model on held-out data | `npm run ml:evaluate` |
| Python dataset/training tests | `npm run ml:test` |
| Regenerate the synthetic datasets | `npm run ml:generate -- --force` |
| Claim-verification evaluation: dry run | `npm run eval:claims` |
| Claim-verification evaluation: live (uses API credits) | `npm run eval:claims -- --live` |

Python is only needed for training and offline evaluation. The app itself runs on Node.js only.

## Where things are

| | |
|---|---|
| Linear regression: what it is, the datasets, the results, using your own data | [`ml/README.md`](ml/README.md) |
| Source ranking: four factors and how the model is applied | [`lib/source-ranking/README.md`](lib/source-ranking/README.md) |
| Pipelines, prompts and settings | [`lib/agents/README.md`](lib/agents/README.md) |
| Verdict and confidence calculation | `lib/fact-check/finalVerdict.ts`, settings in `lib/config/scoring.ts` |
| Live evaluation reports | `ml/reports/` |

## Environment

Create `.env.local` with `OPENROUTER_API_KEY` and `TAVILY_API_KEY`, plus the Clerk and Supabase keys.
Key names are listed in `lib/config/env.ts`.
