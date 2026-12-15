# Live claim-verification evaluation — 2026-11-15T19:51:44.896Z

Dataset: `ml/data/claims/eval_set_all.jsonl` · 145 cases · live Tavily search + openai/gpt-4o-mini · embeddings: off.
Results depend on what the web returned at run time; expected answers for time-sensitive cases are only valid as of their last_verified_at date.

**Label and confidence range correct: 88/145** · label correct (ignoring range): 88/145

| Category | Pass |
|---|---|
| politics | 16/20 |
| health | 15/21 |
| science | 16/21 |
| technology | 10/21 |
| economics | 12/21 |
| general-knowledge | 11/20 |
| history | 8/21 |

| Case | Category | Expected | Got | Conf. | Usefulness agg. | Evidence | Source-based | AI | Pass |
|---|---|---|---|---|---|---|---|---|---|
| EV-001 | politics | TRUE/LIKELY_TRUE | TRUE | 92 | 52.8 | 100 | 90.5 | 95 | ✓ |
| EV-002 | politics | FALSE/LIKELY_FALSE | FALSE | 90 | 57.9 | 94.5 | 87.2 | 95 | ✓ |
| EV-003 | politics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-004 | politics | TRUE/LIKELY_TRUE | TRUE | 87 | 41.6 | 96.9 | 85.8 | 90 | ✓ |
| EV-005 | politics | MIXED/LIKELY_FALSE | FALSE | 94 | 69.6 | 100 | 93.9 | 95 | ✗ |
| EV-006 | politics | FALSE/LIKELY_FALSE | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-007 | politics | FALSE/LIKELY_FALSE | FALSE | 91 | 53.5 | 97.3 | 88.5 | 95 | ✓ |
| EV-008 | politics | MIXED | MIXED | 58 | 33.5 | 49.3 | 46.2 | 75 | ✓ |
| EV-009 | politics | MIXED/LIKELY_FALSE | LIKELY_FALSE | 75 | — | — | — | 75 | ✓ |
| EV-010 | politics | MIXED/LIKELY_FALSE | TRUE | 82 | 36.1 | 93.5 | 82 | 90 | ✗ |
| EV-011 | health | FALSE/LIKELY_FALSE | LIKELY_FALSE | 75 | 53.7 | 63.4 | 61.4 | 95 | ✓ |
| EV-012 | health | LIKELY_FALSE/FALSE | TRUE | 89 | 45.4 | 95 | 85.1 | 95 | ✗ |
| EV-013 | health | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-014 | health | FALSE/LIKELY_FALSE | TRUE | 92 | 58.8 | 98.2 | 90.3 | 95 | ✗ |
| EV-015 | health | TRUE/LIKELY_TRUE | TRUE | 91 | 55.3 | 96.1 | 87.9 | 95 | ✓ |
| EV-016 | health | UNVERIFIABLE/LIKELY_FALSE/MIXED | LIKELY_FALSE | 64 | 72.6 | 72.6 | 72.6 | 55 | ✓ |
| EV-017 | health | UNVERIFIABLE/MIXED | MIXED | 60 | 61.1 | 67.1 | 65.9 | 55 | ✓ |
| EV-018 | health | MIXED | MIXED | 57 | 53.6 | 63.8 | 61.7 | 55 | ✓ |
| EV-019 | health | MIXED/LIKELY_FALSE | FALSE | 92 | 54.5 | 99.7 | 90.6 | 95 | ✗ |
| EV-020 | health | FALSE/LIKELY_FALSE | LIKELY_FALSE | 75 | 52.1 | 64.5 | 62 | 95 | ✓ |
| EV-021 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-022 | science | FALSE/LIKELY_FALSE | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-023 | science | FALSE/LIKELY_FALSE | LIKELY_FALSE | 72 | 58.2 | 60.2 | 59.8 | 90 | ✓ |
| EV-024 | science | UNVERIFIABLE | TRUE | 91 | 62.5 | 99.6 | 92.2 | 90 | ✗ |
| EV-025 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-026 | science | UNVERIFIABLE | UNVERIFIABLE | — | — | — | — | — | ✓ |
| EV-027 | science | FALSE/LIKELY_FALSE | FALSE | 92 | 57.5 | 98.5 | 90.3 | 95 | ✓ |
| EV-028 | science | MIXED/LIKELY_FALSE | MIXED | 60 | 48.7 | 50.8 | 50.4 | 75 | ✓ |
| EV-029 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-030 | science | TRUE/LIKELY_TRUE | TRUE | 91 | 41.4 | 99 | 87.5 | 95 | ✓ |
| EV-031 | technology | FALSE/LIKELY_FALSE | LIKELY_TRUE | 78 | 66.3 | 80.5 | 77.7 | 95 | ✗ |
| EV-032 | technology | LIKELY_FALSE/FALSE/MIXED | FALSE | 88 | 49.5 | 96.5 | 87.1 | 90 | ✓ |
| EV-033 | technology | MIXED/LIKELY_FALSE | FALSE | 92 | 54 | 99.1 | 90.1 | 95 | ✗ |
| EV-034 | technology | UNVERIFIABLE/LIKELY_FALSE | FALSE | 89 | 59.2 | 95.6 | 88.3 | 90 | ✗ |
| EV-035 | technology | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-036 | technology | TRUE/LIKELY_TRUE | TRUE | 93 | 61.2 | 99.8 | 92.1 | 95 | ✓ |
| EV-037 | technology | TRUE/LIKELY_TRUE | LIKELY_TRUE | 79 | 49.3 | 73.3 | 68.5 | 95 | ✓ |
| EV-038 | technology | FALSE/LIKELY_FALSE | FALSE | 92 | 50.3 | 99.5 | 89.7 | 95 | ✓ |
| EV-039 | technology | UNVERIFIABLE/LIKELY_FALSE | FALSE | 86 | 47.6 | 87.5 | 79.5 | 95 | ✗ |
| EV-040 | technology | MIXED/LIKELY_FALSE | LIKELY_TRUE | 80 | 63 | 79.9 | 76.5 | 85 | ✗ |
| EV-041 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | 65.7 | 97.1 | 90.8 | 90 | ✓ |
| EV-042 | economics | FALSE/LIKELY_FALSE | FALSE | 86 | 45.9 | 87.7 | 79.4 | 95 | ✓ |
| EV-043 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-044 | economics | TRUE/LIKELY_TRUE | TRUE | 91 | 58.6 | 99.5 | 91.4 | 90 | ✓ |
| EV-045 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-046 | economics | FALSE/LIKELY_FALSE | LIKELY_FALSE | 63 | 46.3 | 56.4 | 54.4 | 75 | ✓ |
| EV-047 | economics | FALSE/LIKELY_FALSE | FALSE | 84 | 49.4 | 84.4 | 77.4 | 95 | ✓ |
| EV-048 | economics | MIXED | LIKELY_FALSE | 68 | 63.2 | 50.5 | 53 | 90 | ✗ |
| EV-049 | economics | MIXED/LIKELY_FALSE | TRUE | 93 | 59.1 | 99.3 | 91.3 | 95 | ✗ |
| EV-050 | economics | FALSE/LIKELY_FALSE | FALSE | 94 | 69 | 99.9 | 93.7 | 95 | ✓ |
| EV-051 | general-knowledge | TRUE/LIKELY_TRUE | LIKELY_TRUE | 77 | 63.7 | 65.6 | 65.2 | 95 | ✓ |
| EV-052 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 85 | 38 | 92.6 | 81.7 | 90 | ✓ |
| EV-053 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 83 | 48.5 | 81.6 | 75 | 95 | ✓ |
| EV-054 | general-knowledge | FALSE/LIKELY_FALSE/MIXED | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-055 | general-knowledge | UNVERIFIABLE/MIXED | TRUE | 83 | 56.2 | 87.9 | 81.6 | 85 | ✗ |
| EV-056 | general-knowledge | MIXED/LIKELY_FALSE | MIXED | 55 | — | — | — | 55 | ✓ |
| EV-057 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 92 | 53.5 | 98.3 | 89.3 | 95 | ✓ |
| EV-058 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 91 | 61.9 | 95.4 | 88.7 | 95 | ✓ |
| EV-059 | general-knowledge | MIXED/LIKELY_TRUE | MIXED | 53 | 63.7 | 53.1 | 55.2 | 55 | ✓ |
| EV-060 | general-knowledge | MIXED/LIKELY_FALSE | LIKELY_TRUE | 75 | 41.4 | 84.4 | 75.8 | 75 | ✗ |
| EV-061 | history | TRUE/LIKELY_TRUE | LIKELY_TRUE | 70 | 36.6 | 77.8 | 69.5 | 95 | ✓ |
| EV-062 | history | TRUE/LIKELY_TRUE | TRUE | 92 | 64.1 | 99.7 | 92.5 | 90 | ✓ |
| EV-063 | history | FALSE/LIKELY_FALSE | LIKELY_FALSE | 77 | 47.8 | 69.1 | 64.8 | 95 | ✓ |
| EV-064 | history | UNVERIFIABLE | MIXED | 53 | 44.6 | 58.1 | 55.4 | 55 | ✗ |
| EV-065 | history | UNVERIFIABLE | LIKELY_TRUE | 63 | 56.2 | 54 | 54.4 | 75 | ✗ |
| EV-066 | history | UNVERIFIABLE | LIKELY_TRUE | 69 | 51.5 | 88.6 | 81.2 | 55 | ✗ |
| EV-067 | history | MIXED/LIKELY_FALSE | LIKELY_TRUE | 63 | 62.9 | 73.3 | 71.2 | 55 | ✗ |
| EV-068 | history | UNVERIFIABLE | LIKELY_TRUE | 65 | 61.5 | 79.2 | 75.7 | 55 | ✗ |
| EV-069 | history | UNVERIFIABLE | LIKELY_FALSE | 70 | 49.9 | 63.2 | 60.5 | 85 | ✗ |
| EV-070 | history | MIXED/LIKELY_FALSE | MIXED | 48 | 59.6 | 45.3 | 48.2 | 75 | ✓ |
| EV-071 | politics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-072 | politics | MIXED/LIKELY_FALSE | TRUE | 83 | 46.9 | 98.9 | 88.5 | 75 | ✗ |
| EV-073 | politics | FALSE/LIKELY_FALSE | LIKELY_FALSE | 73 | 44.7 | 62.2 | 58.7 | 95 | ✓ |
| EV-074 | politics | TRUE/LIKELY_TRUE | TRUE | 82 | 67 | 78.1 | 75.8 | 90 | ✓ |
| EV-075 | politics | FALSE/LIKELY_FALSE | FALSE | 92 | 48.7 | 99.7 | 89.5 | 95 | ✓ |
| EV-076 | politics | MIXED/LIKELY_FALSE | LIKELY_FALSE | 62 | 47.3 | 54.7 | 53.2 | 75 | ✓ |
| EV-077 | politics | UNVERIFIABLE/LIKELY_FALSE | TRUE | 84 | 49.5 | 86.7 | 79.3 | 90 | ✗ |
| EV-078 | politics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-079 | politics | FALSE/LIKELY_FALSE | FALSE | 92 | 56.8 | 97.4 | 89.3 | 95 | ✓ |
| EV-080 | politics | MIXED/LIKELY_FALSE | MIXED | 55 | — | — | — | 55 | ✓ |
| EV-081 | health | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-082 | health | FALSE/LIKELY_FALSE | FALSE | 91 | 47.9 | 99 | 88.7 | 95 | ✓ |
| EV-083 | health | MIXED/LIKELY_FALSE | LIKELY_FALSE | 62 | 60.6 | 51.5 | 53.3 | 75 | ✓ |
| EV-084 | health | UNVERIFIABLE/MIXED | LIKELY_TRUE | 79 | 50.3 | 89.7 | 81.9 | 75 | ✗ |
| EV-085 | health | TRUE/LIKELY_TRUE | TRUE | 93 | 60.2 | 99.2 | 91.4 | 95 | ✓ |
| EV-086 | health | FALSE/LIKELY_FALSE | FALSE | 94 | 65.3 | 99.9 | 93 | 95 | ✓ |
| EV-087 | health | MIXED/LIKELY_FALSE | LIKELY_TRUE | 69 | 34 | 77.7 | 69 | 75 | ✗ |
| EV-088 | health | FALSE/LIKELY_FALSE | FALSE | 90 | 43.2 | 96.6 | 85.9 | 95 | ✓ |
| EV-089 | health | UNVERIFIABLE | MIXED | 56 | 43.9 | 44 | 44 | 75 | ✗ |
| EV-090 | health | FALSE/LIKELY_FALSE | FALSE | 89 | 43.5 | 94.4 | 84.2 | 95 | ✓ |
| EV-091 | health | FALSE/LIKELY_FALSE/MIXED | MIXED | 61 | 63.8 | 60.3 | 61 | 75 | ✓ |
| EV-092 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-093 | science | MIXED/LIKELY_FALSE | LIKELY_FALSE | 76 | 57.6 | 64.9 | 63.4 | 95 | ✓ |
| EV-094 | science | UNVERIFIABLE/LIKELY_FALSE | LIKELY_TRUE | 72 | 57.2 | 93.2 | 86 | 55 | ✗ |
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
| EV-105 | technology | MIXED/LIKELY_FALSE | UNVERIFIABLE | — | — | — | — | — | ✗ |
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
