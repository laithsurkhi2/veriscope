# Claim-evaluation metrics

Run: 2026-11-15T23:09:59.005Z · model `openai/gpt-4o-mini` · embeddings `openai/text-embedding-3-small` · scoring: lenient (LIKELY_* counts as right for MIXED/UNVERIFIABLE claims)

| | Count |
|---|---|
| Claims in dataset | 145 |
| Completed (got a verdict) | 145 |
| System/API failures (excluded below) | 0 |
| Correct (right class) | 110 |
| Incorrect | 35 |
| Returned UNVERIFIABLE | 11 |

**Accuracy (4 classes): 75.9%** · accepted-label rate (verdict in the claim's accepted list): 69.7%

| Class | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| TRUE-side | 76.5% | 100.0% | 86.7% | 39 |
| FALSE-side | 76.0% | 84.4% | 80.0% | 45 |
| MIXED | 66.7% | 64.7% | 65.7% | 34 |
| UNVERIFIABLE | 100.0% | 40.7% | 57.9% | 27 |
| **Macro avg** | 79.8% | 72.5% | 72.6% | |
| **Weighted avg** | 78.4% | 75.9% | 74.3% | |

Confusion matrix (rows = expected, columns = predicted):

| | TRUE-side | FALSE-side | MIXED | UNVERIFIABLE |
|---|---|---|---|---|
| **TRUE-side** | 39 | 0 | 0 | 0 |
| **FALSE-side** | 3 | 38 | 4 | 0 |
| **MIXED** | 5 | 7 | 22 | 0 |
| **UNVERIFIABLE** | 4 | 5 | 7 | 11 |

| Category | Completed | Correct | Accuracy | Failures |
|---|---|---|---|---|
| economics | 21 | 16 | 76.2% | 0 |
| general-knowledge | 20 | 16 | 80.0% | 0 |
| health | 21 | 18 | 85.7% | 0 |
| history | 21 | 13 | 61.9% | 0 |
| politics | 20 | 18 | 90.0% | 0 |
| science | 21 | 17 | 81.0% | 0 |
| technology | 21 | 12 | 57.1% | 0 |

| Feature | Claims | Correct | Accuracy |
|---|---|---|---|
| date-trap | 22 | 19 | 86.4% |
| hypothetical | 15 | 6 | 40.0% |
| multi-part | 50 | 40 | 80.0% |
| numeric | 36 | 33 | 91.7% |
| paraphrase | 37 | 24 | 64.9% |
| time-sensitive | 8 | 4 | 50.0% |
| typo | 23 | 22 | 95.7% |

## Mistakes

| Case | Claim | Expected | Got | Conf. |
|---|---|---|---|---|
| EV-005 | Al Gore once claimed that he invented the internet. | MIXED | FALSE | 95 |
| EV-019 | The WHO classifies both processed meat and red meat as Group 1 carcinogens, the same categ | MIXED | FALSE | 94 |
| EV-024 | Microbes once lived in the Cheyava Falls rock that NASA's Perseverance rover sampled on Ma | UNVERIFIABLE | TRUE | 92 |
| EV-028 | Pluto was demoted to a dwarf planet in 2006 because it is smaller than Earth's Moon. | MIXED | FALSE | 92 |
| EV-031 | 5G networks spred the coronavirus that causes COVID-19. | FALSE | MIXED | 60 |
| EV-032 | The Y2K bug was basically a hoax and never posed any real risk to computer systems. | LIKELY_FALSE | MIXED | 54 |
| EV-033 | Moore's Law says computing power doubles every single year. | MIXED | FALSE | 94 |
| EV-034 | Bill Gates said in 1981 that '640K ought to be enough for anybody.' | UNVERIFIABLE | FALSE | 87 |
| EV-039 | Hal Finney was secretly Satoshi Nakamoto, the inventor of Bitcoin. | UNVERIFIABLE | FALSE | 87 |
| EV-040 | The term 'computer bug' comes from a moth found stuck in a Harvard computer in 1947. | MIXED | TRUE | 89 |
| EV-048 | China is the world's largest economy. | MIXED | FALSE | 90 |
| EV-049 | US unemployment hit 14.7% in April 2020, higher than at any point during the Great Depress | MIXED | TRUE | 94 |
| EV-054 | Measured from base to peak, Mount Everest is the tallest mountain on Earth. | FALSE | TRUE | 90 |
| EV-055 | The Amazon River is longer than the Nile. | UNVERIFIABLE | TRUE | 88 |
| EV-063 | Christopher Columbus proved the Earth was round at a time when most educated Europeans bel | FALSE | LIKELY_TRUE | 65 |
| EV-066 | The lost Roanoke colonists simply moved in with the Croatoan people on Hatteras Island. | UNVERIFIABLE | MIXED | 61 |
| EV-068 | The Voynich manuscript is written in a real natural language. | UNVERIFIABLE | MIXED | 57 |
| EV-069 | The crew of the Mary Celeste abandoned ship in 1872 because they feared fumes from the alc | UNVERIFIABLE | FALSE | 83 |
| EV-077 | Russian interference is what changed the outcome of the 2016 US presidential election. | UNVERIFIABLE | MIXED | 60 |
| EV-089 | A universal flu vaccine that protects against every strain will be on the market within th | UNVERIFIABLE | MIXED | 57 |
| EV-091 | The WHO officially declared the COVID-19 pandemic over in May 2023. | FALSE | MIXED | 58 |
| EV-094 | The phosphine found in Venus's clouds is a sign of microbial life there. | UNVERIFIABLE | TRUE | 84 |
| EV-096 | A fusion experiment has already produced more energy than the whole facility consumed to r | FALSE | LIKELY_TRUE | 74 |
| EV-106 | Human-level artificial general intelligence will definitely arrive before 2030. | UNVERIFIABLE | MIXED | 48 |
| EV-109 | Tim Berners-Lee invented both the World Wide Web and the internet itself while at CERN in  | MIXED | TRUE | 90 |
| EV-112 | Quantum computers will be able to crack Bitcoin's encryption within the next ten years. | UNVERIFIABLE | MIXED | 46 |
| EV-120 | Apple was the first company in the world to be worth $1 trillion, and also the first to re | MIXED | TRUE | 92 |
| EV-122 | Economists all agree that raising the minimum wage always destroys jobs. | FALSE | MIXED | 52 |
| EV-124 | Switching the whole economy to a four-day work week would raise national productivity. | UNVERIFIABLE | TRUE | 84 |
| EV-128 | Lemmings commit mass suicide by jumping off cliffs, as filmed in Disney's 1958 documentary | MIXED | FALSE | 92 |
| EV-133 | D. B. Cooper survived his 1971 parachute jump and got away with the money. | UNVERIFIABLE | FALSE | 84 |
| EV-138 | Lee Harvey Oswald was part of a wider plot to kill President Kennedy. | UNVERIFIABLE | FALSE | 89 |
| EV-143 | Richard III ordered the murder of his nephews, the Princes in the Tower. | UNVERIFIABLE | MIXED | 52 |
| EV-144 | The Wright brothers made the first powered airplane flight in 1903 in their home town of D | MIXED | FALSE | 85 |
| EV-145 | The Soviet Union put the first human in space, but the US launched the first artificial sa | MIXED | TRUE | 91 |

## Charts

![metrics.png](metrics.png)
![confusion_matrix.png](confusion_matrix.png)
![by_category.png](by_category.png)
