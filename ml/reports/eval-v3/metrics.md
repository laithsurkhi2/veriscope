# Claim-evaluation metrics

Run: 2026-11-20 · model `openai/gpt-4o-mini` · embeddings `openai/text-embedding-3-small` · scoring: lenient (LIKELY_* counts as right for MIXED/UNVERIFIABLE claims)

| | Count |
|---|---|
| Claims in dataset | 172 |
| Completed (got a verdict) | 172 |
| System/API failures (excluded below) | 0 |
| Correct (right class) | 144 |
| Incorrect | 28 |
| Returned UNVERIFIABLE | 11 |

**Accuracy (4 classes): 83.7%** · accepted-label rate (verdict in the claim's accepted list): 80.2%

| Class | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| TRUE-side | 85.5% | 92.2% | 88.7% | 51 |
| FALSE-side | 89.2% | 94.3% | 91.7% | 88 |
| MIXED | 23.1% | 50.0% | 31.6% | 6 |
| UNVERIFIABLE | 100.0% | 40.7% | 57.9% | 27 |
| **Macro avg** | 74.4% | 69.3% | 67.5% | |
| **Weighted avg** | 87.5% | 83.7% | 83.4% | |

Confusion matrix (rows = expected, columns = predicted):

| | TRUE-side | FALSE-side | MIXED | UNVERIFIABLE |
|---|---|---|---|---|
| **TRUE-side** | 47 | 2 | 2 | 0 |
| **FALSE-side** | 4 | 83 | 1 | 0 |
| **MIXED** | 0 | 3 | 3 | 0 |
| **UNVERIFIABLE** | 4 | 5 | 7 | 11 |

| Category | Completed | Correct | Accuracy | Failures |
|---|---|---|---|---|
| economics | 25 | 22 | 88.0% | 0 |
| general-knowledge | 20 | 17 | 85.0% | 0 |
| health | 26 | 25 | 96.2% | 0 |
| history | 21 | 16 | 76.2% | 0 |
| politics | 26 | 22 | 84.6% | 0 |
| science | 27 | 24 | 88.9% | 0 |
| technology | 27 | 18 | 66.7% | 0 |

| Feature | Claims | Correct | Accuracy |
|---|---|---|---|
| date-trap | 37 | 35 | 94.6% |
| hypothetical | 15 | 6 | 40.0% |
| multi-part | 64 | 59 | 92.2% |
| numeric | 40 | 37 | 92.5% |
| paraphrase | 41 | 32 | 78.0% |
| time-sensitive | 8 | 4 | 50.0% |
| typo | 25 | 23 | 92.0% |

## Mistakes

| Case | Claim | Expected | Got | Conf. |
|---|---|---|---|---|
| EV-003 | In the 2016 Brexit referendum, Scotland and Northern Ireland voted to remain in the EU whi | TRUE | LIKELY_FALSE | 76 |
| EV-005 | Al Gore once claimed that he invented the internet. | MIXED | FALSE | 95 |
| EV-024 | Microbes once lived in the Cheyava Falls rock that NASA's Perseverance rover sampled on Ma | UNVERIFIABLE | TRUE | 92 |
| EV-031 | 5G networks spred the coronavirus that causes COVID-19. | FALSE | MIXED | 60 |
| EV-033 | Moore's Law says computing power doubles every single year. | MIXED | FALSE | 94 |
| EV-034 | Bill Gates said in 1981 that '640K ought to be enough for anybody.' | UNVERIFIABLE | FALSE | 87 |
| EV-037 | ChatGPT reached 100 million users about two months after launch, making it the fastest-gro | TRUE | LIKELY_FALSE | 74 |
| EV-039 | Hal Finney was secretly Satoshi Nakamoto, the inventor of Bitcoin. | UNVERIFIABLE | FALSE | 87 |
| EV-048 | China is the world's largest economy. | MIXED | FALSE | 90 |
| EV-054 | Measured from base to peak, Mount Everest is the tallest mountain on Earth. | FALSE | TRUE | 90 |
| EV-055 | The Amazon River is longer than the Nile. | UNVERIFIABLE | TRUE | 88 |
| EV-066 | The lost Roanoke colonists simply moved in with the Croatoan people on Hatteras Island. | UNVERIFIABLE | MIXED | 61 |
| EV-068 | The Voynich manuscript is written in a real natural language. | UNVERIFIABLE | MIXED | 57 |
| EV-069 | The crew of the Mary Celeste abandoned ship in 1872 because they feared fumes from the alc | UNVERIFIABLE | FALSE | 83 |
| EV-077 | Russian interference is what changed the outcome of the 2016 US presidential election. | UNVERIFIABLE | MIXED | 60 |
| EV-089 | A universal flu vaccine that protects against every strain will be on the market within th | UNVERIFIABLE | MIXED | 57 |
| EV-094 | The phosphine found in Venus's clouds is a sign of microbial life there. | UNVERIFIABLE | TRUE | 84 |
| EV-096 | A fusion experiment has already produced more energy than the whole facility consumed to r | FALSE | LIKELY_TRUE | 74 |
| EV-103 | The original iPhone launched in 2007 without 3G or support for third-party apps. | TRUE | MIXED | 61 |
| EV-106 | Human-level artificial general intelligence will definitely arrive before 2030. | UNVERIFIABLE | MIXED | 48 |
| EV-112 | Quantum computers will be able to crack Bitcoin's encryption within the next ten years. | UNVERIFIABLE | MIXED | 46 |
| EV-120 | Apple was the first company in the world to be worth $1 trillion, and also the first to re | FALSE | TRUE | 95 |
| EV-124 | Switching the whole economy to a four-day work week would raise national productivity. | UNVERIFIABLE | TRUE | 84 |
| EV-133 | D. B. Cooper survived his 1971 parachute jump and got away with the money. | UNVERIFIABLE | FALSE | 84 |
| EV-138 | Lee Harvey Oswald was part of a wider plot to kill President Kennedy. | UNVERIFIABLE | FALSE | 89 |
| EV-143 | Richard III ordered the murder of his nephews, the Princes in the Tower. | UNVERIFIABLE | MIXED | 52 |
| EV-151 | Barack Obama was the first sitting US presidnet ever to be awarded the Nobel Peace Prize. | FALSE | TRUE | 90 |
| EV-164 | Wikipedia launched in January 2001, and its creators were Jimmy Wales and Larry Sanger. | TRUE | MIXED | 61 |

## Charts

![metrics.png](metrics.png)
![confusion_matrix.png](confusion_matrix.png)
![by_category.png](by_category.png)
