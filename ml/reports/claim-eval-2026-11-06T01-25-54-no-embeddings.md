# Live claim-verification evaluation — 2026-11-06T01:25:54.175Z

Dataset: `ml/data/claims/eval_set_v1.jsonl` · 70 cases · live Tavily search + openai/gpt-4o-mini · embeddings: off.
Results depend on what the web returned at run time; expected answers for time-sensitive cases are only valid as of their last_verified_at date.

**Label and confidence range correct: 45/70** · label correct (ignoring range): 45/70

| Category | Pass |
|---|---|
| politics | 8/10 |
| health | 7/10 |
| science | 6/10 |
| technology | 7/10 |
| economics | 8/10 |
| general-knowledge | 5/10 |
| history | 4/10 |

| Case | Category | Expected | Got | Conf. | Usefulness agg. | Evidence | Source-based | AI | Pass |
|---|---|---|---|---|---|---|---|---|---|
| EV-001 | politics | TRUE/LIKELY_TRUE | TRUE | 92 | 53.2 | 100 | 90.6 | 95 | ✓ |
| EV-002 | politics | FALSE/LIKELY_FALSE | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-003 | politics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-004 | politics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-005 | politics | MIXED/LIKELY_FALSE | LIKELY_FALSE | 75 | — | — | — | 75 | ✓ |
| EV-006 | politics | FALSE/LIKELY_FALSE | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-007 | politics | FALSE/LIKELY_FALSE | FALSE | 92 | 60.9 | 98.2 | 90.7 | 95 | ✓ |
| EV-008 | politics | MIXED | LIKELY_FALSE | 75 | — | — | — | 75 | ✗ |
| EV-009 | politics | MIXED/LIKELY_FALSE | LIKELY_FALSE | 75 | — | — | — | 75 | ✓ |
| EV-010 | politics | MIXED/LIKELY_FALSE | FALSE | 85 | — | — | — | 85 | ✗ |
| EV-011 | health | FALSE/LIKELY_FALSE | LIKELY_FALSE | 74 | 50.4 | 61.4 | 59.2 | 95 | ✓ |
| EV-012 | health | LIKELY_FALSE/FALSE | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-013 | health | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-014 | health | FALSE/LIKELY_FALSE | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-015 | health | TRUE/LIKELY_TRUE | TRUE | 93 | 57.4 | 99.9 | 91.4 | 95 | ✓ |
| EV-016 | health | UNVERIFIABLE/LIKELY_FALSE/MIXED | MIXED | 44 | 53.6 | 36.2 | 39.7 | 55 | ✓ |
| EV-017 | health | UNVERIFIABLE/MIXED | MIXED | 51 | 57.7 | 50.9 | 52.3 | 55 | ✓ |
| EV-018 | health | MIXED | LIKELY_TRUE | 64 | 51.1 | 58.6 | 57.1 | 75 | ✗ |
| EV-019 | health | MIXED/LIKELY_FALSE | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-020 | health | FALSE/LIKELY_FALSE | LIKELY_FALSE | 80 | 50.2 | 80 | 74.1 | 90 | ✓ |
| EV-021 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-022 | science | FALSE/LIKELY_FALSE | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-023 | science | FALSE/LIKELY_FALSE | LIKELY_FALSE | 63 | 41.2 | 41.5 | 41.4 | 95 | ✓ |
| EV-024 | science | UNVERIFIABLE | TRUE | 91 | 57.6 | 100 | 91.5 | 90 | ✗ |
| EV-025 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-026 | science | UNVERIFIABLE | LIKELY_TRUE | 77 | 50.7 | 85.2 | 78.3 | 75 | ✗ |
| EV-027 | science | FALSE/LIKELY_FALSE | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-028 | science | MIXED/LIKELY_FALSE | LIKELY_TRUE | 75 | — | — | — | 75 | ✗ |
| EV-029 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-030 | science | TRUE/LIKELY_TRUE | TRUE | 91 | 48.9 | 97.6 | 87.9 | 95 | ✓ |
| EV-031 | technology | FALSE/LIKELY_FALSE | FALSE | 92 | — | — | — | 95 | ✓ |
| EV-032 | technology | LIKELY_FALSE/FALSE/MIXED | LIKELY_FALSE | 72 | 56 | 73.4 | 69.9 | 75 | ✓ |
| EV-033 | technology | MIXED/LIKELY_FALSE | FALSE | 90 | — | — | — | 90 | ✗ |
| EV-034 | technology | UNVERIFIABLE/LIKELY_FALSE | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-035 | technology | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-036 | technology | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-037 | technology | TRUE/LIKELY_TRUE | TRUE | 90 | 55.1 | 99.6 | 90.7 | 90 | ✓ |
| EV-038 | technology | FALSE/LIKELY_FALSE | FALSE | 91 | 47.7 | 98 | 87.9 | 95 | ✓ |
| EV-039 | technology | UNVERIFIABLE/LIKELY_FALSE | LIKELY_FALSE | 71 | 49.7 | 65.1 | 62 | 85 | ✓ |
| EV-040 | technology | MIXED/LIKELY_FALSE | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-041 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-042 | economics | FALSE/LIKELY_FALSE | FALSE | 87 | 55.8 | 97.2 | 88.9 | 85 | ✓ |
| EV-043 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-044 | economics | TRUE/LIKELY_TRUE | TRUE | 91 | 59.2 | 99.4 | 91.3 | 90 | ✓ |
| EV-045 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-046 | economics | FALSE/LIKELY_FALSE | MIXED | 54 | 42.1 | 39.4 | 40 | 75 | ✗ |
| EV-047 | economics | FALSE/LIKELY_FALSE | LIKELY_FALSE | 69 | 41.9 | 62.7 | 58.5 | 85 | ✓ |
| EV-048 | economics | MIXED | MIXED | 52 | 63.2 | 50 | 52.6 | 50 | ✓ |
| EV-049 | economics | MIXED/LIKELY_FALSE | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-050 | economics | FALSE/LIKELY_FALSE | FALSE | 94 | 69.6 | 99.8 | 93.8 | 95 | ✓ |
| EV-051 | general-knowledge | TRUE/LIKELY_TRUE | TRUE | 93 | 60.9 | 100 | 92.2 | 95 | ✓ |
| EV-052 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 85 | — | — | — | 85 | ✓ |
| EV-053 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-054 | general-knowledge | FALSE/LIKELY_FALSE/MIXED | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-055 | general-knowledge | UNVERIFIABLE/MIXED | LIKELY_TRUE | 63 | 61.7 | 52.6 | 54.5 | 75 | ✗ |
| EV-056 | general-knowledge | MIXED/LIKELY_FALSE | LIKELY_TRUE | 75 | — | — | — | 75 | ✗ |
| EV-057 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 91 | 48.3 | 97.4 | 87.6 | 95 | ✓ |
| EV-058 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 85 | — | — | — | 85 | ✓ |
| EV-059 | general-knowledge | MIXED/LIKELY_TRUE | FALSE | 85 | — | — | — | 85 | ✗ |
| EV-060 | general-knowledge | MIXED/LIKELY_FALSE | LIKELY_TRUE | 62 | 48.7 | 64.9 | 61.6 | 75 | ✗ |
| EV-061 | history | TRUE/LIKELY_TRUE | TRUE | 84 | 46.6 | 93.6 | 84.2 | — | ✓ |
| EV-062 | history | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-063 | history | FALSE/LIKELY_FALSE | LIKELY_FALSE | 75 | — | — | — | 75 | ✓ |
| EV-064 | history | UNVERIFIABLE | TRUE | 83 | 50.4 | 97.2 | 87.9 | 75 | ✗ |
| EV-065 | history | UNVERIFIABLE | TRUE | 84 | 60.2 | 98.4 | 90.8 | 75 | ✗ |
| EV-066 | history | UNVERIFIABLE | MIXED | 55 | — | — | — | 55 | ✗ |
| EV-067 | history | MIXED/LIKELY_FALSE | LIKELY_TRUE | 70 | 63.6 | 67.1 | 66.4 | 75 | ✗ |
| EV-068 | history | UNVERIFIABLE | LIKELY_TRUE | 76 | 60.2 | 79.8 | 75.9 | 75 | ✗ |
| EV-069 | history | UNVERIFIABLE | MIXED | 55 | — | — | — | 55 | ✗ |
| EV-070 | history | MIXED/LIKELY_FALSE | LIKELY_FALSE | 75 | — | — | — | 75 | ✓ |
