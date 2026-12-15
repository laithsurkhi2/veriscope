# Live claim-verification evaluation — 2026-11-06T01:25:57.016Z

Dataset: `ml/data/claims/eval_set_v1.jsonl` · 70 cases · live Tavily search + openai/gpt-4o-mini · embeddings: openai/text-embedding-3-small.
Results depend on what the web returned at run time; expected answers for time-sensitive cases are only valid as of their last_verified_at date.

**Label and confidence range correct: 43/70** · label correct (ignoring range): 43/70

| Category | Pass |
|---|---|
| politics | 8/10 |
| health | 6/10 |
| science | 6/10 |
| technology | 6/10 |
| economics | 7/10 |
| general-knowledge | 6/10 |
| history | 4/10 |

| Case | Category | Expected | Got | Conf. | Usefulness agg. | Evidence | Source-based | AI | Pass |
|---|---|---|---|---|---|---|---|---|---|
| EV-001 | politics | TRUE/LIKELY_TRUE | TRUE | 93 | 58.4 | 100 | 91.7 | 95 | ✓ |
| EV-002 | politics | FALSE/LIKELY_FALSE | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-003 | politics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-004 | politics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-005 | politics | MIXED/LIKELY_FALSE | LIKELY_FALSE | 75 | — | — | — | 75 | ✓ |
| EV-006 | politics | FALSE/LIKELY_FALSE | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-007 | politics | FALSE/LIKELY_FALSE | FALSE | 94 | 69.1 | 99.7 | 93.6 | 95 | ✓ |
| EV-008 | politics | MIXED | FALSE | 90 | — | — | — | 90 | ✗ |
| EV-009 | politics | MIXED/LIKELY_FALSE | LIKELY_FALSE | 75 | — | — | — | 75 | ✓ |
| EV-010 | politics | MIXED/LIKELY_FALSE | FALSE | 85 | — | — | — | 85 | ✗ |
| EV-011 | health | FALSE/LIKELY_FALSE | FALSE | 82 | 60.2 | 76.3 | 73.1 | 95 | ✓ |
| EV-012 | health | LIKELY_FALSE/FALSE | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-013 | health | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-014 | health | FALSE/LIKELY_FALSE | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-015 | health | TRUE/LIKELY_TRUE | TRUE | 93 | 63.6 | 99.7 | 92.5 | 95 | ✓ |
| EV-016 | health | UNVERIFIABLE/LIKELY_FALSE/MIXED | MIXED | 51 | 60.1 | 50.4 | 52.3 | 55 | ✓ |
| EV-017 | health | UNVERIFIABLE/MIXED | LIKELY_TRUE | 63 | 65.5 | 52.9 | 55.4 | 75 | ✗ |
| EV-018 | health | MIXED | LIKELY_TRUE | 64 | 61.1 | 55.8 | 56.9 | 75 | ✗ |
| EV-019 | health | MIXED/LIKELY_FALSE | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-020 | health | FALSE/LIKELY_FALSE | LIKELY_FALSE | 67 | 61.6 | 62.5 | 62.3 | 75 | ✓ |
| EV-021 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-022 | science | FALSE/LIKELY_FALSE | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-023 | science | FALSE/LIKELY_FALSE | MIXED | 48 | 62.7 | 44.9 | 48.5 | 75 | ✗ |
| EV-024 | science | UNVERIFIABLE | TRUE | 83 | 63.3 | 88.1 | 83.1 | — | ✗ |
| EV-025 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-026 | science | UNVERIFIABLE | TRUE | 82 | 54.2 | 94.2 | 86.2 | 75 | ✗ |
| EV-027 | science | FALSE/LIKELY_FALSE | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-028 | science | MIXED/LIKELY_FALSE | LIKELY_FALSE | 75 | — | — | — | 75 | ✓ |
| EV-029 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-030 | science | TRUE/LIKELY_TRUE | TRUE | 93 | 58.2 | 100 | 91.6 | 95 | ✓ |
| EV-031 | technology | FALSE/LIKELY_FALSE | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-032 | technology | LIKELY_FALSE/FALSE/MIXED | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-033 | technology | MIXED/LIKELY_FALSE | FALSE | 95 | 72.1 | 99.7 | 94.2 | 95 | ✗ |
| EV-034 | technology | UNVERIFIABLE/LIKELY_FALSE | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-035 | technology | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-036 | technology | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-037 | technology | TRUE/LIKELY_TRUE | TRUE | 92 | 67.9 | 99.9 | 93.5 | 90 | ✓ |
| EV-038 | technology | FALSE/LIKELY_FALSE | FALSE | 92 | 53.3 | 99.8 | 90.5 | 95 | ✓ |
| EV-039 | technology | UNVERIFIABLE/LIKELY_FALSE | FALSE | 87 | 58.2 | 96.8 | 89.1 | 85 | ✗ |
| EV-040 | technology | MIXED/LIKELY_FALSE | LIKELY_TRUE | 75 | — | — | — | 75 | ✗ |
| EV-041 | economics | TRUE/LIKELY_TRUE | TRUE | 93 | 62.2 | 99.4 | 92 | 95 | ✓ |
| EV-042 | economics | FALSE/LIKELY_FALSE | FALSE | 90 | 53.2 | 98.5 | 89.4 | 90 | ✓ |
| EV-043 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-044 | economics | TRUE/LIKELY_TRUE | TRUE | 92 | 63.8 | 99.9 | 92.7 | 90 | ✓ |
| EV-045 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-046 | economics | FALSE/LIKELY_FALSE | MIXED | 60 | 46.8 | 51.1 | 50.2 | 75 | ✗ |
| EV-047 | economics | FALSE/LIKELY_FALSE | FALSE | 86 | 46.1 | 89.4 | 80.7 | 95 | ✓ |
| EV-048 | economics | MIXED | LIKELY_FALSE | 62 | 52.1 | 53.5 | 53.2 | 75 | ✗ |
| EV-049 | economics | MIXED/LIKELY_FALSE | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-050 | economics | FALSE/LIKELY_FALSE | FALSE | 94 | 65.7 | 99.9 | 93.1 | 95 | ✓ |
| EV-051 | general-knowledge | TRUE/LIKELY_TRUE | TRUE | 94 | 66.4 | 100 | 93.3 | 95 | ✓ |
| EV-052 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 85 | — | — | — | 85 | ✓ |
| EV-053 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-054 | general-knowledge | FALSE/LIKELY_FALSE/MIXED | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-055 | general-knowledge | UNVERIFIABLE/MIXED | LIKELY_TRUE | 70 | 73.5 | 64.5 | 66.3 | 75 | ✗ |
| EV-056 | general-knowledge | MIXED/LIKELY_FALSE | LIKELY_TRUE | 75 | — | — | — | 75 | ✗ |
| EV-057 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 93 | 58.9 | 99.4 | 91.3 | 95 | ✓ |
| EV-058 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 85 | — | — | — | 85 | ✓ |
| EV-059 | general-knowledge | MIXED/LIKELY_TRUE | LIKELY_TRUE | 75 | — | — | — | 75 | ✓ |
| EV-060 | general-knowledge | MIXED/LIKELY_FALSE | LIKELY_TRUE | 74 | 53.2 | 79.7 | 74.4 | — | ✗ |
| EV-061 | history | TRUE/LIKELY_TRUE | TRUE | 83 | 52.7 | 91.1 | 83.4 | — | ✓ |
| EV-062 | history | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-063 | history | FALSE/LIKELY_FALSE | LIKELY_FALSE | 75 | — | — | — | 75 | ✓ |
| EV-064 | history | UNVERIFIABLE | TRUE | 85 | 62.9 | 99.6 | 92.3 | 75 | ✗ |
| EV-065 | history | UNVERIFIABLE | TRUE | 85 | 65.5 | 98 | 91.5 | 75 | ✗ |
| EV-066 | history | UNVERIFIABLE | TRUE | 83 | 61 | 94.4 | 87.7 | 75 | ✗ |
| EV-067 | history | MIXED/LIKELY_FALSE | FALSE | 83 | 63.2 | 87.2 | 82.4 | 85 | ✗ |
| EV-068 | history | UNVERIFIABLE | LIKELY_TRUE | 65 | 66.1 | 56.2 | 58.2 | 75 | ✗ |
| EV-069 | history | UNVERIFIABLE | LIKELY_FALSE | 75 | — | — | — | 75 | ✗ |
| EV-070 | history | MIXED/LIKELY_FALSE | LIKELY_FALSE | 75 | — | — | — | 75 | ✓ |
