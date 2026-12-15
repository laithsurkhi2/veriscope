# lib/agents

Pipelines that run a verification request end to end.

| Folder | Status | Used by | What it is |
|---|---|---|---|
| `langgraph/` | ✅ **Active** | `app/api/verify/route.ts` | Text / URL / social-post claim verification as a LangGraph state machine (OpenRouter `gpt-4o-mini`). Can loop back for more research (max 3 rounds). |
| `image/` | ✅ **Active** | `app/api/image/route.ts` | Image analysis entry point. |
| `legacy/` | ⏸️ **Not used** | nothing | Original single-pass text verification pipeline. Kept for rollback. |
| `shared/` | used by both text pipelines | `langgraph/`, `legacy/` | URL → text resolution, domain authority registry, stance guards, fallback claim. |

## Where to change things

| To change… | Edit |
|---|---|
| Any prompt sent to an AI model | `lib/prompts/` (one file per step) |
| Models, temperatures, token limits | `lib/config/ai.ts` |
| Research rounds, sources per round, search limits, blocked domains | `lib/config/pipeline.ts` |
| Source ranking (four factors and weights) | `lib/config/ranking.ts`, see `lib/source-ranking/README.md` |
| Credibility tiers, consensus, verdict % math | `lib/config/scoring.ts` |
| API keys | `.env.local` (names listed in `lib/config/env.ts`) |

## Switching text verification back to legacy

In `app/api/verify/route.ts`, swap:

```ts
const { runLangGraphVerificationPipeline } = await import('@/lib/agents/langgraph/pipeline');
```

for:

```ts
const { runVerificationPipeline } = await import('@/lib/agents/legacy/pipeline');
```

Both take the same input and return the same `VerificationResult`.
