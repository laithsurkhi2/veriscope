# Claim-evaluation metrics

Run: 2026-11-06T01:25:54.172Z · model `openai/gpt-4o-mini` · embeddings `off`

| | Count |
|---|---|
| Claims in dataset | 70 |
| Completed (got a verdict) | 70 |
| System/API failures (excluded below) | 0 |
| Correct (right class) | 39 |
| Incorrect | 31 |
| Returned UNVERIFIABLE | 0 |

**Accuracy (4 classes): 55.7%** · accepted-label rate (verdict in the claim's accepted list): 64.3%

| Class | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| TRUE-side | 51.3% | 100.0% | 67.9% | 19 |
| FALSE-side | 70.4% | 82.6% | 76.0% | 23 |
| MIXED | 16.7% | 6.2% | 9.1% | 16 |
| UNVERIFIABLE | 0.0% | 0.0% | 0.0% | 12 |
| **Macro avg** | 34.6% | 47.2% | 38.2% | |
| **Weighted avg** | 40.9% | 55.7% | 45.5% | |

Confusion matrix (rows = expected, columns = predicted):

| | TRUE-side | FALSE-side | MIXED | UNVERIFIABLE |
|---|---|---|---|---|
| **TRUE-side** | 19 | 0 | 0 | 0 |
| **FALSE-side** | 3 | 19 | 1 | 0 |
| **MIXED** | 8 | 7 | 1 | 0 |
| **UNVERIFIABLE** | 7 | 1 | 4 | 0 |

| Category | Completed | Correct | Accuracy | Failures |
|---|---|---|---|---|
| economics | 10 | 8 | 80.0% | 0 |
| general-knowledge | 10 | 5 | 50.0% | 0 |
| health | 10 | 5 | 50.0% | 0 |
| history | 10 | 3 | 30.0% | 0 |
| politics | 10 | 6 | 60.0% | 0 |
| science | 10 | 6 | 60.0% | 0 |
| technology | 10 | 6 | 60.0% | 0 |

| Feature | Claims | Correct | Accuracy |
|---|---|---|---|
| date-trap | 4 | 3 | 75.0% |
| multi-part | 22 | 11 | 50.0% |
| numeric | 15 | 14 | 93.3% |
| paraphrase | 18 | 10 | 55.6% |
| time-sensitive | 5 | 5 | 100.0% |
| typo | 11 | 10 | 90.9% |

## Mistakes

| Case | Claim | Expected | Got | Conf. |
|---|---|---|---|---|
| EV-005 | Al Gore once claimed that he invented the internet. | MIXED | LIKELY_FALSE | 75 |
| EV-008 | Ronald Reagan was a registered Democrat before switching parties, and he served three term | MIXED | LIKELY_FALSE | 75 |
| EV-009 | British women won the right to vote on the same terms as men in 1918. | MIXED | LIKELY_FALSE | 75 |
| EV-010 | The Three-Fifths Compromise counted enslaved people as three-fifths of a person for repres | MIXED | FALSE | 85 |
| EV-014 | Antibiotics are efective against viral infections like the comon cold. | FALSE | TRUE | 90 |
| EV-016 | COVID-19 originated from a laboratory leak at the Wuhan Institute of Virology. | UNVERIFIABLE | MIXED | 44 |
| EV-017 | Fluoride at the level added to US tap water lowers children's IQ. | UNVERIFIABLE | MIXED | 51 |
| EV-018 | Taking vitamin C regularly stops you from catching colds, though it can make colds slightl | MIXED | LIKELY_TRUE | 64 |
| EV-019 | The WHO classifies both processed meat and red meat as Group 1 carcinogens, the same categ | MIXED | TRUE | 90 |
| EV-024 | Microbes once lived in the Cheyava Falls rock that NASA's Perseverance rover sampled on Ma | UNVERIFIABLE | TRUE | 91 |
| EV-026 | There is a large undiscovered planet orbiting the Sun far beyond Neptune. | UNVERIFIABLE | LIKELY_TRUE | 77 |
| EV-027 | Glass is actually a very slow-flowing liquid, which is why old church windows are thicker  | FALSE | TRUE | 90 |
| EV-028 | Pluto was demoted to a dwarf planet in 2006 because it is smaller than Earth's Moon. | MIXED | LIKELY_TRUE | 75 |
| EV-033 | Moore's Law says computing power doubles every single year. | MIXED | FALSE | 90 |
| EV-034 | Bill Gates said in 1981 that '640K ought to be enough for anybody.' | UNVERIFIABLE | TRUE | 90 |
| EV-039 | Hal Finney was secretly Satoshi Nakamoto, the inventor of Bitcoin. | UNVERIFIABLE | LIKELY_FALSE | 71 |
| EV-040 | The term 'computer bug' comes from a moth found stuck in a Harvard computer in 1947. | MIXED | TRUE | 90 |
| EV-046 | The 2017 Trump tax cuts paid for themselves through faster economic growth. | FALSE | MIXED | 54 |
| EV-049 | US unemployment hit 14.7% in April 2020, higher than at any point during the Great Depress | MIXED | TRUE | 90 |
| EV-054 | Measured from base to peak, Mount Everest is the tallest mountain on Earth. | FALSE | TRUE | 90 |
| EV-055 | The Amazon River is longer than the Nile. | UNVERIFIABLE | LIKELY_TRUE | 63 |
| EV-056 | Chameleons change colour mainly to camouflage themselves. | MIXED | LIKELY_TRUE | 75 |
| EV-059 | Thomas Edison invented the light bulb. | MIXED | FALSE | 85 |
| EV-060 | Dolphins sleep with one half of their brain at a time, and they are the only animals that  | MIXED | LIKELY_TRUE | 62 |
| EV-064 | Jack the Ripper was the Polish barber Aaron Kosminski. | UNVERIFIABLE | TRUE | 83 |
| EV-065 | Amelia Earhart crashed and died on Nikumaroro Island. | UNVERIFIABLE | TRUE | 84 |
| EV-066 | The lost Roanoke colonists simply moved in with the Croatoan people on Hatteras Island. | UNVERIFIABLE | MIXED | 55 |
| EV-067 | The Library of Alexandria was destroyed in one great fire set by Julius Caesar in 48 BC. | MIXED | LIKELY_TRUE | 70 |
| EV-068 | The Voynich manuscript is written in a real natural language. | UNVERIFIABLE | LIKELY_TRUE | 76 |
| EV-069 | The crew of the Mary Celeste abandoned ship in 1872 because they feared fumes from the alc | UNVERIFIABLE | MIXED | 55 |
| EV-070 | Daylight saving time was introduced to help farmers, and the US first adopted it in 1918. | MIXED | LIKELY_FALSE | 75 |

## Charts

![metrics.png](metrics.png)
![confusion_matrix.png](confusion_matrix.png)
![by_category.png](by_category.png)
