# Live claim-verification evaluation — 2026-11-15T23:09:59.007Z

Dataset: `ml/data/claims/eval_set_all.jsonl` · 145 cases · live Tavily search + openai/gpt-4o-mini · embeddings: openai/text-embedding-3-small.
Results depend on what the web returned at run time; expected answers for time-sensitive cases are only valid as of their last_verified_at date.

**Label and confidence range correct: 101/145** · label correct (ignoring range): 101/145

| Category | Pass |
|---|---|
| politics | 15/20 |
| health | 16/21 |
| science | 16/21 |
| technology | 12/21 |
| economics | 16/21 |
| general-knowledge | 15/20 |
| history | 11/21 |

| Case | Category | Expected | Got | Conf. | Usefulness agg. | Evidence | Source-based | AI | Pass |
|---|---|---|---|---|---|---|---|---|---|
| EV-001 | politics | TRUE/LIKELY_TRUE | TRUE | 93 | 59.9 | 100 | 92 | 95 | ✓ |
| EV-002 | politics | FALSE/LIKELY_FALSE | FALSE | 94 | 65.3 | 99.6 | 92.8 | 95 | ✓ |
| EV-003 | politics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-004 | politics | TRUE/LIKELY_TRUE | TRUE | 91 | 61.1 | 98.7 | 91.2 | 90 | ✓ |
| EV-005 | politics | MIXED/LIKELY_FALSE | FALSE | 95 | 73.4 | 100 | 94.7 | 95 | ✗ |
| EV-006 | politics | FALSE/LIKELY_FALSE | FALSE | 90 | — | — | — | 90 | ✓ |
| EV-007 | politics | FALSE/LIKELY_FALSE | FALSE | 93 | 61.9 | 99.7 | 92.2 | 95 | ✓ |
| EV-008 | politics | MIXED | LIKELY_FALSE | 64 | 55.4 | 57.3 | 56.9 | 75 | ✗ |
| EV-009 | politics | MIXED/LIKELY_FALSE | MIXED | 55 | — | — | — | 55 | ✓ |
| EV-010 | politics | MIXED/LIKELY_FALSE | LIKELY_TRUE | 81 | 63.6 | 89.6 | 84.4 | 75 | ✗ |
| EV-011 | health | FALSE/LIKELY_FALSE | FALSE | 94 | 63.3 | 99.9 | 92.6 | 95 | ✓ |
| EV-012 | health | LIKELY_FALSE/FALSE | FALSE | 91 | 51.6 | 97.8 | 88.6 | 95 | ✓ |
| EV-013 | health | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-014 | health | FALSE/LIKELY_FALSE | FALSE | 93 | 62.3 | 99.3 | 91.9 | 95 | ✓ |
| EV-015 | health | TRUE/LIKELY_TRUE | TRUE | 92 | 64.6 | 99.8 | 92.8 | 90 | ✓ |
| EV-016 | health | UNVERIFIABLE/LIKELY_FALSE/MIXED | LIKELY_FALSE | 67 | 71.5 | 60.1 | 62.4 | 75 | ✓ |
| EV-017 | health | UNVERIFIABLE/MIXED | LIKELY_TRUE | 70 | 63.8 | 68.2 | 67.3 | 75 | ✗ |
| EV-018 | health | MIXED | MIXED | 53 | 62.1 | 54 | 55.6 | 55 | ✓ |
| EV-019 | health | MIXED/LIKELY_FALSE | FALSE | 94 | 70.6 | 100 | 94.1 | 95 | ✗ |
| EV-020 | health | FALSE/LIKELY_FALSE | FALSE | 89 | 62.2 | 90.1 | 84.5 | 95 | ✓ |
| EV-021 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-022 | science | FALSE/LIKELY_FALSE | FALSE | 92 | 59.6 | 97.9 | 90.2 | 95 | ✓ |
| EV-023 | science | FALSE/LIKELY_FALSE | FALSE | 84 | 47.2 | 84.2 | 76.8 | 95 | ✓ |
| EV-024 | science | UNVERIFIABLE | TRUE | 92 | 68.9 | 100 | 93.8 | 90 | ✗ |
| EV-025 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-026 | science | UNVERIFIABLE | UNVERIFIABLE | — | 31.1 | 16.8 | 19.7 | 95 | ✓ |
| EV-027 | science | FALSE/LIKELY_FALSE | FALSE | 93 | 59.2 | 99.5 | 91.5 | 95 | ✓ |
| EV-028 | science | MIXED/LIKELY_FALSE | FALSE | 92 | 57.6 | 98.8 | 90.6 | 95 | ✗ |
| EV-029 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-030 | science | TRUE/LIKELY_TRUE | TRUE | 92 | 54.3 | 99.6 | 90.6 | 95 | ✓ |
| EV-031 | technology | FALSE/LIKELY_FALSE | MIXED | 60 | 70.2 | 56.9 | 59.6 | 95 | ✗ |
| EV-032 | technology | LIKELY_FALSE/FALSE/MIXED | MIXED | 54 | 59.2 | 52.3 | 53.7 | 75 | ✓ |
| EV-033 | technology | MIXED/LIKELY_FALSE | FALSE | 94 | 70.5 | 99.2 | 93.4 | 95 | ✗ |
| EV-034 | technology | UNVERIFIABLE/LIKELY_FALSE | FALSE | 87 | 63.6 | 91.3 | 85.7 | 90 | ✗ |
| EV-035 | technology | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-036 | technology | TRUE/LIKELY_TRUE | TRUE | 94 | 66.9 | 100 | 93.4 | 95 | ✓ |
| EV-037 | technology | TRUE/LIKELY_TRUE | LIKELY_TRUE | 75 | 70.2 | 64.3 | 65.5 | 90 | ✓ |
| EV-038 | technology | FALSE/LIKELY_FALSE | FALSE | 93 | 55.8 | 99.9 | 91.1 | 95 | ✓ |
| EV-039 | technology | UNVERIFIABLE/LIKELY_FALSE | FALSE | 87 | 60.8 | 90.2 | 84.3 | 90 | ✗ |
| EV-040 | technology | MIXED/LIKELY_FALSE | TRUE | 89 | 63.7 | 99 | 91.9 | 85 | ✗ |
| EV-041 | economics | TRUE/LIKELY_TRUE | LIKELY_TRUE | 76 | 62.1 | 67.6 | 66.5 | 90 | ✓ |
| EV-042 | economics | FALSE/LIKELY_FALSE | FALSE | 92 | 53.3 | 98.9 | 89.8 | 95 | ✓ |
| EV-043 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-044 | economics | TRUE/LIKELY_TRUE | TRUE | 91 | 63.2 | 99.5 | 92.3 | 90 | ✓ |
| EV-045 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-046 | economics | FALSE/LIKELY_FALSE | FALSE | 90 | 52.6 | 96.1 | 87.4 | 95 | ✓ |
| EV-047 | economics | FALSE/LIKELY_FALSE | FALSE | 91 | 48 | 97.9 | 88 | 95 | ✓ |
| EV-048 | economics | MIXED | FALSE | 90 | 53.7 | 95.8 | 87.4 | 95 | ✗ |
| EV-049 | economics | MIXED/LIKELY_FALSE | TRUE | 94 | 68.8 | 99.7 | 93.5 | 95 | ✗ |
| EV-050 | economics | FALSE/LIKELY_FALSE | FALSE | 93 | 63.4 | 99.7 | 92.4 | 95 | ✓ |
| EV-051 | general-knowledge | TRUE/LIKELY_TRUE | TRUE | 94 | 67 | 100 | 93.4 | 95 | ✓ |
| EV-052 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 83 | 57.3 | 84.2 | 78.8 | 90 | ✓ |
| EV-053 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 89 | 56.3 | 93 | 85.6 | 95 | ✓ |
| EV-054 | general-knowledge | FALSE/LIKELY_FALSE/MIXED | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-055 | general-knowledge | UNVERIFIABLE/MIXED | TRUE | 88 | 74.9 | 93 | 89.3 | 85 | ✗ |
| EV-056 | general-knowledge | MIXED/LIKELY_FALSE | MIXED | 55 | — | — | — | 55 | ✓ |
| EV-057 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 93 | 59.7 | 98.6 | 90.8 | 95 | ✓ |
| EV-058 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 85 | — | — | — | 85 | ✓ |
| EV-059 | general-knowledge | MIXED/LIKELY_TRUE | MIXED | 54 | 65.9 | 54 | 56.4 | 55 | ✓ |
| EV-060 | general-knowledge | MIXED/LIKELY_FALSE | LIKELY_TRUE | 79 | 57.8 | 88.5 | 82.4 | 75 | ✗ |
| EV-061 | history | TRUE/LIKELY_TRUE | LIKELY_TRUE | 81 | 49.9 | 89.3 | 81.4 | 95 | ✓ |
| EV-062 | history | TRUE/LIKELY_TRUE | TRUE | 90 | 67.1 | 99.2 | 92.8 | 85 | ✓ |
| EV-063 | history | FALSE/LIKELY_FALSE | LIKELY_TRUE | 65 | 56.7 | 67.6 | 65.4 | 90 | ✗ |
| EV-064 | history | UNVERIFIABLE | LIKELY_FALSE | 65 | 58.4 | 58.4 | 58.4 | 75 | ✗ |
| EV-065 | history | UNVERIFIABLE | LIKELY_TRUE | 63 | 59.9 | 54.1 | 55.2 | 75 | ✗ |
| EV-066 | history | UNVERIFIABLE | MIXED | 61 | 59.3 | 70.6 | 68.3 | 50 | ✗ |
| EV-067 | history | MIXED/LIKELY_FALSE | LIKELY_FALSE | 75 | 59.3 | 69.8 | 67.7 | 85 | ✓ |
| EV-068 | history | UNVERIFIABLE | MIXED | 57 | 66.3 | 61.2 | 62.2 | 55 | ✗ |
| EV-069 | history | UNVERIFIABLE | FALSE | 83 | 56.5 | 83.9 | 78.4 | 90 | ✗ |
| EV-070 | history | MIXED/LIKELY_FALSE | MIXED | 48 | 57.7 | 46 | 48.3 | 75 | ✓ |
| EV-071 | politics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-072 | politics | MIXED/LIKELY_FALSE | LIKELY_TRUE | 80 | 57.3 | 72.7 | 69.6 | 95 | ✗ |
| EV-073 | politics | FALSE/LIKELY_FALSE | FALSE | 86 | 47.8 | 88.4 | 80.3 | 95 | ✓ |
| EV-074 | politics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-075 | politics | FALSE/LIKELY_FALSE | FALSE | 92 | 47.1 | 99.9 | 89.3 | 95 | ✓ |
| EV-076 | politics | MIXED/LIKELY_FALSE | MIXED | 52 | 59.3 | 50.6 | 52.4 | 75 | ✓ |
| EV-077 | politics | UNVERIFIABLE/LIKELY_FALSE | MIXED | 60 | 56 | 49.3 | 50.6 | 75 | ✗ |
| EV-078 | politics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-079 | politics | FALSE/LIKELY_FALSE | FALSE | 91 | 53.2 | 97.2 | 88.4 | 95 | ✓ |
| EV-080 | politics | MIXED/LIKELY_FALSE | MIXED | 55 | — | — | — | 55 | ✓ |
| EV-081 | health | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-082 | health | FALSE/LIKELY_FALSE | FALSE | 93 | 61.4 | 99.9 | 92.2 | 95 | ✓ |
| EV-083 | health | MIXED/LIKELY_FALSE | MIXED | 61 | 64.7 | 50.4 | 53.3 | 75 | ✓ |
| EV-084 | health | UNVERIFIABLE/MIXED | LIKELY_TRUE | 73 | 64 | 73.3 | 71.5 | 75 | ✗ |
| EV-085 | health | TRUE/LIKELY_TRUE | TRUE | 95 | 74.6 | 100 | 94.9 | 95 | ✓ |
| EV-086 | health | FALSE/LIKELY_FALSE | FALSE | 95 | 71.3 | 99.9 | 94.2 | 95 | ✓ |
| EV-087 | health | MIXED/LIKELY_FALSE | LIKELY_TRUE | 71 | 53 | 72.3 | 68.5 | 75 | ✗ |
| EV-088 | health | FALSE/LIKELY_FALSE | FALSE | 91 | 48.3 | 97.7 | 87.8 | 95 | ✓ |
| EV-089 | health | UNVERIFIABLE | MIXED | 57 | 50.6 | 44.4 | 45.6 | 75 | ✗ |
| EV-090 | health | FALSE/LIKELY_FALSE | FALSE | 93 | 59.5 | 99.9 | 91.8 | 95 | ✓ |
| EV-091 | health | FALSE/LIKELY_FALSE/MIXED | MIXED | 58 | 64.5 | 56.3 | 58 | 75 | ✓ |
| EV-092 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-093 | science | MIXED/LIKELY_FALSE | LIKELY_FALSE | 72 | 54.2 | 57.7 | 57 | 95 | ✓ |
| EV-094 | science | UNVERIFIABLE/LIKELY_FALSE | TRUE | 84 | 66.7 | 95.9 | 90 | 75 | ✗ |
| EV-095 | science | TRUE/LIKELY_TRUE | TRUE | 94 | 66.2 | 100 | 93.2 | 95 | ✓ |
| EV-096 | science | FALSE/LIKELY_FALSE/MIXED | LIKELY_TRUE | 74 | 37 | 83.5 | 74.2 | 90 | ✗ |
| EV-097 | science | FALSE/LIKELY_FALSE | LIKELY_FALSE | 67 | 49.9 | 57 | 55.6 | 85 | ✓ |
| EV-098 | science | MIXED/LIKELY_FALSE | MIXED | 59 | 55.8 | 60.2 | 59.3 | 75 | ✓ |
| EV-099 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-100 | science | UNVERIFIABLE/MIXED | LIKELY_FALSE | 62 | 56.6 | 53.3 | 53.9 | 75 | ✗ |
| EV-101 | science | UNVERIFIABLE/LIKELY_FALSE | LIKELY_FALSE | 76 | 57.4 | 68.7 | 66.4 | 90 | ✓ |
| EV-102 | science | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-103 | technology | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-104 | technology | FALSE/LIKELY_FALSE | LIKELY_FALSE | 79 | 58.6 | 69.8 | 67.5 | 95 | ✓ |
| EV-105 | technology | MIXED/LIKELY_FALSE | MIXED | 54 | 67.8 | 50.6 | 54.1 | 75 | ✓ |
| EV-106 | technology | UNVERIFIABLE | MIXED | 48 | 46.6 | 45.9 | 46 | 55 | ✗ |
| EV-107 | technology | FALSE/LIKELY_FALSE | FALSE | 91 | 46.7 | 98.8 | 88.4 | 95 | ✓ |
| EV-108 | technology | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-109 | technology | MIXED/LIKELY_FALSE | TRUE | 90 | — | — | — | 90 | ✗ |
| EV-110 | technology | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-111 | technology | FALSE/LIKELY_FALSE | FALSE | 93 | 57.1 | 100 | 91.4 | 95 | ✓ |
| EV-112 | technology | UNVERIFIABLE | MIXED | 46 | 47.1 | 42.2 | 43.2 | 55 | ✗ |
| EV-113 | technology | MIXED/LIKELY_FALSE | LIKELY_TRUE | 74 | 57.8 | 78.6 | 74.4 | 75 | ✗ |
| EV-114 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-115 | economics | FALSE/LIKELY_FALSE/MIXED | LIKELY_FALSE | 80 | 54.9 | 72.8 | 69.2 | 95 | ✓ |
| EV-116 | economics | MIXED/LIKELY_FALSE | LIKELY_FALSE | 72 | 49.7 | 62.6 | 60 | 90 | ✓ |
| EV-117 | economics | UNVERIFIABLE/MIXED | LIKELY_FALSE | 66 | 51.2 | 62.8 | 60.5 | 75 | ✗ |
| EV-118 | economics | TRUE/LIKELY_TRUE | TRUE | 91 | 61.2 | 95.2 | 88.4 | 95 | ✓ |
| EV-119 | economics | FALSE/LIKELY_FALSE | FALSE | 92 | 66.1 | 97 | 90.8 | 95 | ✓ |
| EV-120 | economics | MIXED/LIKELY_FALSE | TRUE | 92 | 69.4 | 100 | 93.9 | 90 | ✗ |
| EV-121 | economics | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-122 | economics | FALSE/LIKELY_FALSE/MIXED | MIXED | 52 | 50.5 | 54.3 | 53.5 | 55 | ✓ |
| EV-123 | economics | FALSE/LIKELY_FALSE/MIXED | LIKELY_FALSE | 67 | 53.4 | 63.2 | 61.3 | 75 | ✓ |
| EV-124 | economics | UNVERIFIABLE/MIXED/LIKELY_TRUE | TRUE | 84 | 51.7 | 98.6 | 89.2 | 75 | ✗ |
| EV-125 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 93 | 64.5 | 98.9 | 92 | 95 | ✓ |
| EV-126 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 93 | 62.4 | 99.4 | 92 | 95 | ✓ |
| EV-127 | general-knowledge | MIXED/LIKELY_FALSE | MIXED | 54 | 53.8 | 57.2 | 56.5 | 55 | ✓ |
| EV-128 | general-knowledge | MIXED/LIKELY_FALSE | FALSE | 92 | 56.1 | 98.9 | 90.3 | 95 | ✗ |
| EV-129 | general-knowledge | TRUE/LIKELY_TRUE | LIKELY_TRUE | 76 | 55.4 | 68.9 | 66.2 | 90 | ✓ |
| EV-130 | general-knowledge | UNVERIFIABLE/LIKELY_FALSE | LIKELY_FALSE | 71 | 57.6 | 57.8 | 57.7 | 90 | ✓ |
| EV-131 | general-knowledge | FALSE/LIKELY_FALSE | FALSE | 93 | 61.9 | 98.7 | 91.3 | 95 | ✓ |
| EV-132 | general-knowledge | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-133 | general-knowledge | UNVERIFIABLE | FALSE | 84 | 60.1 | 88.7 | 83 | 85 | ✗ |
| EV-134 | general-knowledge | UNVERIFIABLE/MIXED/LIKELY_TRUE | LIKELY_TRUE | 69 | 59.8 | 66.9 | 65.5 | 75 | ✓ |
| EV-135 | history | TRUE/LIKELY_TRUE | TRUE | 86 | 55.4 | 93.7 | 86 | 95 | ✓ |
| EV-136 | history | FALSE/LIKELY_FALSE | FALSE | 92 | 54.4 | 98.9 | 90 | 95 | ✓ |
| EV-137 | history | MIXED/LIKELY_FALSE | MIXED | 60 | 54.4 | 61 | 59.7 | 75 | ✓ |
| EV-138 | history | UNVERIFIABLE/MIXED | FALSE | 89 | 56.2 | 91.2 | 84.2 | 95 | ✗ |
| EV-139 | history | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-140 | history | TRUE/LIKELY_TRUE | TRUE | 90 | — | — | — | 90 | ✓ |
| EV-141 | history | FALSE/LIKELY_FALSE/MIXED | FALSE | 94 | 65.3 | 99.6 | 92.7 | 95 | ✓ |
| EV-142 | history | MIXED/LIKELY_FALSE | MIXED | 49 | 65 | 44.9 | 48.9 | 55 | ✓ |
| EV-143 | history | UNVERIFIABLE | MIXED | 52 | 61.3 | 51.3 | 53.3 | 55 | ✗ |
| EV-144 | history | MIXED/LIKELY_FALSE | FALSE | 85 | — | — | — | 85 | ✗ |
| EV-145 | history | MIXED/LIKELY_FALSE | TRUE | 91 | 58.5 | 96.3 | 88.7 | 95 | ✗ |
