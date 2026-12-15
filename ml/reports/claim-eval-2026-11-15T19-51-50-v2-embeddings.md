# Live claim-verification evaluation — 2026-11-15T19:51:50.546Z

Dataset: `ml/data/claims/eval_set_all.jsonl` · 145 cases · live Tavily search + openai/gpt-4o-mini · embeddings: openai/text-embedding-3-small.
Results depend on what the web returned at run time; expected answers for time-sensitive cases are only valid as of their last_verified_at date.

**Label and confidence range correct: 86/145** · label correct (ignoring range): 86/145

| Category | Pass |
|---|---|
| politics | 15/20 |
| health | 16/21 |
| science | 14/21 |
| technology | 11/21 |
| economics | 11/21 |
| general-knowledge | 10/20 |
| history | 9/21 |

| Case | Category | Expected | Got | Conf. | Usefulness agg. | Evidence | Source-based | AI | Pass |
|---|---|---|---|---|---|---|---|---|---|
| EV-001 | politics | TRUE/LIKELY_TRUE | TRUE | 93 | 59.1 | 100 | 91.8 | 95 | ✓ |
| EV-002 | politics | FALSE/LIKELY_FALSE | FALSE | 93 | 63.2 | 99.3 | 92.1 | 95 | ✓ |
| EV-003 | politics | TRUE/LIKELY_TRUE | TRUE | 94 | 66.4 | 100 | 93.2 | 95 | ✓ |
| EV-004 | politics | TRUE/LIKELY_TRUE | TRUE | 88 | 51.6 | 95.9 | 87 | 90 | ✓ |
| EV-005 | politics | MIXED/LIKELY_FALSE | FALSE | 95 | 75.7 | 100 | 95.1 | 95 | ✗ |
| EV-006 | politics | FALSE/LIKELY_FALSE | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-007 | politics | FALSE/LIKELY_FALSE | FALSE | 93 | 61.4 | 99.5 | 91.9 | 95 | ✓ |
| EV-008 | politics | MIXED | LIKELY_FALSE | 64 | 53.7 | 56.6 | 56 | 75 | ✗ |
| EV-009 | politics | MIXED/LIKELY_FALSE | LIKELY_TRUE | 75 | — | — | — | 75 | ✗ |
| EV-010 | politics | MIXED/LIKELY_FALSE | MIXED | 57 | 55.5 | 64.1 | 62.4 | 50 | ✓ |
| EV-011 | health | FALSE/LIKELY_FALSE | LIKELY_FALSE | 73 | 62.6 | 57.9 | 58.8 | 95 | ✓ |
| EV-012 | health | LIKELY_FALSE/FALSE | LIKELY_TRUE | 70 | 54.2 | 73.7 | 69.8 | 95 | ✗ |
| EV-013 | health | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-014 | health | FALSE/LIKELY_FALSE | FALSE | 93 | 62.5 | 99.2 | 91.9 | 95 | ✓ |
| EV-015 | health | TRUE/LIKELY_TRUE | TRUE | 94 | 66 | 99.7 | 93 | 95 | ✓ |
| EV-016 | health | UNVERIFIABLE/LIKELY_FALSE/MIXED | LIKELY_FALSE | 62 | 69.7 | 69.1 | 69.2 | 55 | ✓ |
| EV-017 | health | UNVERIFIABLE/MIXED | MIXED | 53 | 67.1 | 52.8 | 55.6 | 55 | ✓ |
| EV-018 | health | MIXED | LIKELY_TRUE | 63 | 62.5 | 54.2 | 55.8 | 75 | ✗ |
| EV-019 | health | MIXED/LIKELY_FALSE | LIKELY_FALSE | 69 | 70 | 63.3 | 64.6 | 75 | ✓ |
| EV-020 | health | FALSE/LIKELY_FALSE | FALSE | 88 | 61.5 | 93 | 86.7 | 90 | ✓ |
| EV-021 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-022 | science | FALSE/LIKELY_FALSE | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-023 | science | FALSE/LIKELY_FALSE | FALSE | 84 | 54.1 | 82.5 | 76.8 | 95 | ✓ |
| EV-024 | science | UNVERIFIABLE | TRUE | 95 | 72.2 | 100 | 94.4 | 95 | ✗ |
| EV-025 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-026 | science | UNVERIFIABLE | MIXED | 59 | 43.8 | 40.5 | 41.2 | 85 | ✗ |
| EV-027 | science | FALSE/LIKELY_FALSE | FALSE | 92 | 58 | 97.3 | 89.4 | 95 | ✓ |
| EV-028 | science | MIXED/LIKELY_FALSE | FALSE | 92 | 54.7 | 99.8 | 90.8 | 95 | ✗ |
| EV-029 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-030 | science | TRUE/LIKELY_TRUE | TRUE | 93 | 56.2 | 99.9 | 91.2 | 95 | ✓ |
| EV-031 | technology | FALSE/LIKELY_FALSE | TRUE | 94 | 68.5 | 99.6 | 93.4 | 95 | ✗ |
| EV-032 | technology | LIKELY_FALSE/FALSE/MIXED | LIKELY_FALSE | 74 | 56.5 | 69.1 | 66.6 | 85 | ✓ |
| EV-033 | technology | MIXED/LIKELY_FALSE | FALSE | 93 | 61.3 | 99.7 | 92 | 95 | ✗ |
| EV-034 | technology | UNVERIFIABLE/LIKELY_FALSE | LIKELY_FALSE | 76 | 60.4 | 67.9 | 66.4 | 90 | ✓ |
| EV-035 | technology | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-036 | technology | TRUE/LIKELY_TRUE | TRUE | 94 | 66.2 | 99.9 | 93.1 | 95 | ✓ |
| EV-037 | technology | TRUE/LIKELY_TRUE | TRUE | 93 | 58.8 | 100 | 91.8 | 95 | ✓ |
| EV-038 | technology | FALSE/LIKELY_FALSE | FALSE | 92 | 50.4 | 99.8 | 89.9 | 95 | ✓ |
| EV-039 | technology | UNVERIFIABLE/LIKELY_FALSE | FALSE | 87 | 59.7 | 92.2 | 85.7 | 90 | ✗ |
| EV-040 | technology | MIXED/LIKELY_FALSE | TRUE | 85 | 57.2 | 91.8 | 84.9 | 85 | ✗ |
| EV-041 | economics | TRUE/LIKELY_TRUE | LIKELY_TRUE | 78 | 62.2 | 68.3 | 67.1 | 95 | ✓ |
| EV-042 | economics | FALSE/LIKELY_FALSE | LIKELY_TRUE | 63 | 51.1 | 65.4 | 62.5 | 75 | ✗ |
| EV-043 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-044 | economics | TRUE/LIKELY_TRUE | TRUE | 91 | 60.7 | 99.9 | 92 | 90 | ✓ |
| EV-045 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-046 | economics | FALSE/LIKELY_FALSE | FALSE | 93 | 57.4 | 99.7 | 91.2 | 95 | ✓ |
| EV-047 | economics | FALSE/LIKELY_FALSE | FALSE | 90 | 47.8 | 96.8 | 87 | 95 | ✓ |
| EV-048 | economics | MIXED | LIKELY_FALSE | 69 | 53.5 | 68.9 | 65.8 | 75 | ✗ |
| EV-049 | economics | MIXED/LIKELY_FALSE | LIKELY_TRUE | 70 | 68.4 | 65.5 | 66.1 | 75 | ✗ |
| EV-050 | economics | FALSE/LIKELY_FALSE | FALSE | 93 | 62.5 | 99.9 | 92.4 | 95 | ✓ |
| EV-051 | general-knowledge | TRUE/LIKELY_TRUE | LIKELY_TRUE | 78 | 66 | 67.2 | 67 | 95 | ✓ |
| EV-052 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 89 | 50.3 | 98.5 | 88.9 | 90 | ✓ |
| EV-053 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 90 | 55 | 94.9 | 86.9 | 95 | ✓ |
| EV-054 | general-knowledge | FALSE/LIKELY_FALSE/MIXED | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-055 | general-knowledge | UNVERIFIABLE/MIXED | TRUE | 88 | 75.1 | 93.3 | 89.7 | 85 | ✗ |
| EV-056 | general-knowledge | MIXED/LIKELY_FALSE | MIXED | 55 | — | — | — | 55 | ✓ |
| EV-057 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 93 | 58.1 | 99.3 | 91.1 | 95 | ✓ |
| EV-058 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 85 | — | — | — | 85 | ✓ |
| EV-059 | general-knowledge | MIXED/LIKELY_TRUE | TRUE | 86 | 67.4 | 99.8 | 93.3 | 75 | ✗ |
| EV-060 | general-knowledge | MIXED/LIKELY_FALSE | LIKELY_TRUE | 66 | 54.1 | 83.2 | 77.3 | 50 | ✗ |
| EV-061 | history | TRUE/LIKELY_TRUE | LIKELY_TRUE | 78 | 57.5 | 82.6 | 77.6 | — | ✓ |
| EV-062 | history | TRUE/LIKELY_TRUE | TRUE | 92 | 65.8 | 99.8 | 93 | 90 | ✓ |
| EV-063 | history | FALSE/LIKELY_FALSE | LIKELY_FALSE | 71 | 59.6 | 58.1 | 58.4 | 90 | ✓ |
| EV-064 | history | UNVERIFIABLE | MIXED | 61 | 64 | 68.4 | 67.5 | 55 | ✗ |
| EV-065 | history | UNVERIFIABLE | TRUE | 85 | 62.3 | 98.8 | 91.5 | 75 | ✗ |
| EV-066 | history | UNVERIFIABLE | LIKELY_TRUE | 67 | 60.3 | 83.4 | 78.7 | 50 | ✗ |
| EV-067 | history | MIXED/LIKELY_FALSE | LIKELY_TRUE | 71 | 65.6 | 89.6 | 84.8 | 55 | ✗ |
| EV-068 | history | UNVERIFIABLE | LIKELY_TRUE | 67 | 65.8 | 60.9 | 61.8 | 75 | ✗ |
| EV-069 | history | UNVERIFIABLE | UNVERIFIABLE | — | 48.9 | 38 | 40.2 | — | ✓ |
| EV-070 | history | MIXED/LIKELY_FALSE | MIXED | 55 | 57.5 | 54 | 54.7 | 75 | ✓ |
| EV-071 | politics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-072 | politics | MIXED/LIKELY_FALSE | LIKELY_TRUE | 78 | 59.3 | 68.2 | 66.4 | 95 | ✗ |
| EV-073 | politics | FALSE/LIKELY_FALSE | FALSE | 89 | 53.7 | 92.1 | 84.4 | 95 | ✓ |
| EV-074 | politics | TRUE/LIKELY_TRUE | LIKELY_TRUE | 78 | 77 | 63.1 | 65.9 | 95 | ✓ |
| EV-075 | politics | FALSE/LIKELY_FALSE | FALSE | 89 | 47.8 | 93.7 | 84.5 | 95 | ✓ |
| EV-076 | politics | MIXED/LIKELY_FALSE | LIKELY_FALSE | 70 | 58.4 | 51.5 | 52.8 | 95 | ✓ |
| EV-077 | politics | UNVERIFIABLE/LIKELY_FALSE | MIXED | 55 | 59.5 | 57.7 | 58.1 | 55 | ✗ |
| EV-078 | politics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-079 | politics | FALSE/LIKELY_FALSE | FALSE | 93 | 59.1 | 99.8 | 91.6 | 95 | ✓ |
| EV-080 | politics | MIXED/LIKELY_FALSE | MIXED | 55 | — | — | — | 55 | ✓ |
| EV-081 | health | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-082 | health | FALSE/LIKELY_FALSE | FALSE | 93 | 62.9 | 99.8 | 92.4 | 95 | ✓ |
| EV-083 | health | MIXED/LIKELY_FALSE | MIXED | 53 | 61.9 | 51 | 53.2 | 75 | ✓ |
| EV-084 | health | UNVERIFIABLE/MIXED | LIKELY_TRUE | 78 | 58.6 | 85.1 | 79.8 | 75 | ✗ |
| EV-085 | health | TRUE/LIKELY_TRUE | TRUE | 95 | 71.6 | 100 | 94.3 | 95 | ✓ |
| EV-086 | health | FALSE/LIKELY_FALSE | FALSE | 94 | 68.6 | 100 | 93.7 | 95 | ✓ |
| EV-087 | health | MIXED/LIKELY_FALSE | TRUE | 84 | 52.1 | 99.6 | 90.1 | 75 | ✗ |
| EV-088 | health | FALSE/LIKELY_FALSE | FALSE | 90 | 49.5 | 95.4 | 86.2 | 95 | ✓ |
| EV-089 | health | UNVERIFIABLE | MIXED | 57 | 50.6 | 44.4 | 45.6 | 75 | ✗ |
| EV-090 | health | FALSE/LIKELY_FALSE | FALSE | 92 | 59.7 | 97.6 | 90 | 95 | ✓ |
| EV-091 | health | FALSE/LIKELY_FALSE/MIXED | MIXED | 55 | 64.3 | 52.2 | 54.7 | 75 | ✓ |
| EV-092 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-093 | science | MIXED/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-094 | science | UNVERIFIABLE/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✓ |
| EV-095 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-096 | science | FALSE/LIKELY_FALSE/MIXED | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-097 | science | FALSE/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-098 | science | MIXED/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-099 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-100 | science | UNVERIFIABLE/MIXED | UNVERIFIABLE | — | — | — | — | — | ✓ |
| EV-101 | science | UNVERIFIABLE/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✓ |
| EV-102 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-103 | technology | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-104 | technology | FALSE/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-105 | technology | MIXED/LIKELY_FALSE | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-106 | technology | UNVERIFIABLE | UNVERIFIABLE | — | — | — | — | — | ✓ |
| EV-107 | technology | FALSE/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-108 | technology | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-109 | technology | MIXED/LIKELY_FALSE | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-110 | technology | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-111 | technology | FALSE/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-112 | technology | UNVERIFIABLE | UNVERIFIABLE | — | — | — | — | — | ✓ |
| EV-113 | technology | MIXED/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-114 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-115 | economics | FALSE/LIKELY_FALSE/MIXED | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-116 | economics | MIXED/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-117 | economics | UNVERIFIABLE/MIXED | UNVERIFIABLE | — | — | — | — | — | ✓ |
| EV-118 | economics | TRUE/LIKELY_TRUE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-119 | economics | FALSE/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-120 | economics | MIXED/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-121 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-122 | economics | FALSE/LIKELY_FALSE/MIXED | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-123 | economics | FALSE/LIKELY_FALSE/MIXED | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-124 | economics | UNVERIFIABLE/MIXED/LIKELY_TRUE | UNVERIFIABLE | — | — | — | — | — | ✓ |
| EV-125 | general-knowledge | FALSE/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-126 | general-knowledge | FALSE/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-127 | general-knowledge | MIXED/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-128 | general-knowledge | MIXED/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-129 | general-knowledge | TRUE/LIKELY_TRUE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-130 | general-knowledge | UNVERIFIABLE/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✓ |
| EV-131 | general-knowledge | FALSE/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-132 | general-knowledge | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-133 | general-knowledge | UNVERIFIABLE | UNVERIFIABLE | — | — | — | — | — | ✓ |
| EV-134 | general-knowledge | UNVERIFIABLE/MIXED/LIKELY_TRUE | UNVERIFIABLE | — | — | — | — | — | ✓ |
| EV-135 | history | TRUE/LIKELY_TRUE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-136 | history | FALSE/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-137 | history | MIXED/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-138 | history | UNVERIFIABLE/MIXED | UNVERIFIABLE | — | — | — | — | — | ✓ |
| EV-139 | history | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-140 | history | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-141 | history | FALSE/LIKELY_FALSE/MIXED | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-142 | history | MIXED/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
| EV-143 | history | UNVERIFIABLE | UNVERIFIABLE | — | — | — | — | — | ✓ |
| EV-144 | history | MIXED/LIKELY_FALSE | FALSE | 85 | — | — | — | 85 | ✗ |
| EV-145 | history | MIXED/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
