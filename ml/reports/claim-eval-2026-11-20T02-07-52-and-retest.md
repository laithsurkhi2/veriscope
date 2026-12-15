# Live claim-verification evaluation — 2026-11-20T02:07:52.687Z

Dataset: `ml/data/claims/eval_multipart_retest.jsonl` · 50 cases · live Tavily search + openai/gpt-4o-mini · embeddings: openai/text-embedding-3-small.
Results depend on what the web returned at run time; expected answers for time-sensitive cases are only valid as of their last_verified_at date.

**Label and confidence range correct: 40/50** · label correct (ignoring range): 40/50

| Category | Pass |
|---|---|
| politics | 8/10 |
| health | 7/8 |
| science | 6/7 |
| technology | 4/7 |
| economics | 6/7 |
| general-knowledge | 3/4 |
| history | 6/7 |

| Case | Category | Expected | Got | Conf. | Usefulness agg. | Evidence | Source-based | AI | Pass |
|---|---|---|---|---|---|---|---|---|---|
| EV-001 | politics | TRUE/LIKELY_TRUE | TRUE | 93 | 60 | 100 | 92 | 95 | ✓ |
| EV-003 | politics | TRUE/LIKELY_TRUE | LIKELY_FALSE | 76 | 74.9 | 76.4 | 76.1 | 75 | ✗ |
| EV-004 | politics | TRUE/LIKELY_TRUE | TRUE | 92 | 50.9 | 99 | 89.4 | 95 | ✓ |
| EV-008 | politics | MIXED | LIKELY_FALSE | 70 | 53.7 | 54.3 | 54.1 | 95 | ✗ |
| EV-010 | politics | MIXED/LIKELY_FALSE | MIXED | 61 | 56.2 | 98 | 89.6 | 95 | ✓ |
| EV-011 | health | FALSE/LIKELY_FALSE | LIKELY_FALSE | 73 | 63.7 | 57.9 | 59 | 95 | ✓ |
| EV-013 | health | TRUE/LIKELY_TRUE | TRUE | 95 | 74.6 | 100 | 94.9 | 95 | ✓ |
| EV-018 | health | MIXED | LIKELY_FALSE | 63 | 63.5 | 63.3 | 63.3 | 75 | ✗ |
| EV-019 | health | MIXED/LIKELY_FALSE | LIKELY_FALSE | 71 | 69.6 | 51.8 | 55.3 | 95 | ✓ |
| EV-027 | science | FALSE/LIKELY_FALSE | FALSE | 92 | 58.5 | 98.4 | 90.4 | 95 | ✓ |
| EV-028 | science | MIXED/LIKELY_FALSE | FALSE | 84 | 53.9 | 86.9 | 80.3 | 90 | ✗ |
| EV-030 | science | TRUE/LIKELY_TRUE | TRUE | 92 | 50.6 | 99.5 | 89.8 | 95 | ✓ |
| EV-035 | technology | TRUE/LIKELY_TRUE | TRUE | 95 | 75.9 | 99.5 | 94.8 | 95 | ✓ |
| EV-037 | technology | TRUE/LIKELY_TRUE | LIKELY_FALSE | 74 | 63.9 | 76.3 | 73.8 | 75 | ✗ |
| EV-040 | technology | MIXED/LIKELY_FALSE | MIXED | 61 | 65.6 | 68.2 | 67.7 | 55 | ✓ |
| EV-044 | economics | TRUE/LIKELY_TRUE | TRUE | 91 | 60.6 | 100 | 92.1 | 90 | ✓ |
| EV-049 | economics | MIXED/LIKELY_FALSE | LIKELY_FALSE | 67 | 71.1 | 65.9 | 67 | 75 | ✓ |
| EV-057 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 92 | 55.7 | 99.1 | 90.4 | 95 | ✓ |
| EV-060 | general-knowledge | MIXED/LIKELY_FALSE | MIXED | 61 | 59.3 | 52 | 53.5 | 90 | ✓ |
| EV-063 | history | FALSE/LIKELY_FALSE | FALSE | 93 | 59.1 | 99.9 | 91.7 | 95 | ✓ |
| EV-067 | history | MIXED/LIKELY_FALSE | MIXED | 60 | 62.2 | 46.5 | 49.6 | 75 | ✓ |
| EV-070 | history | MIXED/LIKELY_FALSE | LIKELY_FALSE | 62 | 60.8 | 52.1 | 53.8 | 75 | ✓ |
| EV-071 | politics | TRUE/LIKELY_TRUE | TRUE | 94 | 69.7 | 99.9 | 93.9 | 95 | ✓ |
| EV-072 | politics | MIXED/LIKELY_FALSE | MIXED | 61 | 55.9 | 100 | 91.2 | 75 | ✓ |
| EV-076 | politics | MIXED/LIKELY_FALSE | LIKELY_FALSE | 72 | 60.2 | 55.3 | 56.3 | 95 | ✓ |
| EV-078 | politics | TRUE/LIKELY_TRUE | TRUE | 95 | 76.2 | 100 | 95.2 | 95 | ✓ |
| EV-080 | politics | MIXED/LIKELY_FALSE | MIXED | 61 | 75.3 | 99.9 | 95 | 95 | ✓ |
| EV-083 | health | MIXED/LIKELY_FALSE | LIKELY_FALSE | 66 | 65.7 | 66.1 | 66 | 75 | ✓ |
| EV-085 | health | TRUE/LIKELY_TRUE | TRUE | 95 | 72.2 | 100 | 94.4 | 95 | ✓ |
| EV-087 | health | MIXED/LIKELY_FALSE | LIKELY_FALSE | 71 | 54 | 75.1 | 70.9 | 75 | ✓ |
| EV-090 | health | FALSE/LIKELY_FALSE | FALSE | 90 | 52.3 | 95.1 | 86.6 | 95 | ✓ |
| EV-093 | science | MIXED/LIKELY_FALSE | LIKELY_FALSE | 72 | 56.4 | 56.6 | 56.5 | 95 | ✓ |
| EV-095 | science | TRUE/LIKELY_TRUE | TRUE | 94 | 67.1 | 100 | 93.4 | 95 | ✓ |
| EV-098 | science | MIXED/LIKELY_FALSE | MIXED | 60 | 55.6 | 61.5 | 60.3 | 95 | ✓ |
| EV-099 | science | TRUE/LIKELY_TRUE | TRUE | 94 | 67 | 99 | 92.6 | 95 | ✓ |
| EV-103 | technology | TRUE/LIKELY_TRUE | MIXED | 61 | 59.9 | 61.7 | 61.3 | 75 | ✗ |
| EV-105 | technology | MIXED/LIKELY_FALSE | MIXED | 53 | 59.6 | 51.6 | 53.2 | 95 | ✓ |
| EV-109 | technology | MIXED/LIKELY_FALSE | FALSE | 91 | 61.7 | 99.9 | 92.2 | 90 | ✗ |
| EV-113 | technology | MIXED/LIKELY_FALSE | MIXED | 58 | 51 | 60.3 | 58.5 | 95 | ✓ |
| EV-115 | economics | FALSE/LIKELY_FALSE/MIXED | FALSE | 90 | 59.5 | 93.2 | 86.4 | 95 | ✓ |
| EV-116 | economics | MIXED/LIKELY_FALSE | LIKELY_FALSE | 73 | 59.9 | 62.6 | 62 | 90 | ✓ |
| EV-120 | economics | MIXED/LIKELY_FALSE | TRUE | 95 | 73.1 | 100 | 94.6 | 95 | ✗ |
| EV-121 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-123 | economics | FALSE/LIKELY_FALSE/MIXED | LIKELY_FALSE | 80 | 53.8 | 79.2 | 74.1 | 90 | ✓ |
| EV-127 | general-knowledge | MIXED/LIKELY_FALSE | MIXED | 59 | 53.4 | 60 | 58.7 | 75 | ✓ |
| EV-128 | general-knowledge | MIXED/LIKELY_FALSE | FALSE | 93 | 62 | 100 | 92.4 | 95 | ✗ |
| EV-137 | history | MIXED/LIKELY_FALSE | LIKELY_FALSE | 71 | 54 | 75.6 | 71.2 | 95 | ✓ |
| EV-142 | history | MIXED/LIKELY_FALSE | MIXED | 61 | 69.3 | 88.8 | 84.9 | 85 | ✓ |
| EV-144 | history | MIXED/LIKELY_FALSE | FALSE | 85 | — | — | — | 85 | ✗ |
| EV-145 | history | MIXED/LIKELY_FALSE | MIXED | 61 | 63.5 | 100 | 92.7 | 95 | ✓ |
