# Claim-evaluation metrics

Run: 2026-11-06T01:25:57.014Z · model `openai/gpt-4o-mini` · embeddings `openai/text-embedding-3-small`

| | Count |
|---|---|
| Claims in dataset | 70 |
| Completed (got a verdict) | 70 |
| System/API failures (excluded below) | 0 |
| Correct (right class) | 37 |
| Incorrect | 33 |
| Returned UNVERIFIABLE | 0 |

**Accuracy (4 classes): 52.9%** · accepted-label rate (verdict in the claim's accepted list): 61.4%

| Class | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| TRUE-side | 50.0% | 100.0% | 66.7% | 19 |
| FALSE-side | 62.1% | 78.3% | 69.2% | 23 |
| MIXED | 0.0% | 0.0% | 0.0% | 16 |
| UNVERIFIABLE | 0.0% | 0.0% | 0.0% | 12 |
| **Macro avg** | 28.0% | 44.6% | 34.0% | |
| **Weighted avg** | 34.0% | 52.9% | 40.8% | |

Confusion matrix (rows = expected, columns = predicted):

| | TRUE-side | FALSE-side | MIXED | UNVERIFIABLE |
|---|---|---|---|---|
| **TRUE-side** | 19 | 0 | 0 | 0 |
| **FALSE-side** | 3 | 18 | 2 | 0 |
| **MIXED** | 7 | 9 | 0 | 0 |
| **UNVERIFIABLE** | 9 | 2 | 1 | 0 |

| Category | Completed | Correct | Accuracy | Failures |
|---|---|---|---|---|
| economics | 10 | 7 | 70.0% | 0 |
| general-knowledge | 10 | 5 | 50.0% | 0 |
| health | 10 | 5 | 50.0% | 0 |
| history | 10 | 3 | 30.0% | 0 |
| politics | 10 | 6 | 60.0% | 0 |
| science | 10 | 5 | 50.0% | 0 |
| technology | 10 | 6 | 60.0% | 0 |

| Feature | Claims | Correct | Accuracy |
|---|---|---|---|
| date-trap | 4 | 3 | 75.0% |
| multi-part | 22 | 11 | 50.0% |
| numeric | 15 | 14 | 93.3% |
| paraphrase | 18 | 10 | 55.6% |
| time-sensitive | 5 | 4 | 80.0% |
| typo | 11 | 10 | 90.9% |

## Before vs after embeddings

| | Keyword only | With embeddings |
|---|---|---|
| Completed | 70 | 70 |
| Accuracy | 55.7% | 52.9% |
| Macro F1 | 38.2% | 34.0% |
| Weighted F1 | 45.5% | 40.8% |

## Mistakes

| Case | Claim | Expected | Got | Conf. |
|---|---|---|---|---|
| EV-005 | Al Gore once claimed that he invented the internet. | MIXED | LIKELY_FALSE | 75 |
| EV-008 | Ronald Reagan was a registered Democrat before switching parties, and he served three term | MIXED | FALSE | 90 |
| EV-009 | British women won the right to vote on the same terms as men in 1918. | MIXED | LIKELY_FALSE | 75 |
| EV-010 | The Three-Fifths Compromise counted enslaved people as three-fifths of a person for repres | MIXED | FALSE | 85 |
| EV-014 | Antibiotics are efective against viral infections like the comon cold. | FALSE | TRUE | 90 |
| EV-016 | COVID-19 originated from a laboratory leak at the Wuhan Institute of Virology. | UNVERIFIABLE | MIXED | 51 |
| EV-017 | Fluoride at the level added to US tap water lowers children's IQ. | UNVERIFIABLE | LIKELY_TRUE | 63 |
| EV-018 | Taking vitamin C regularly stops you from catching colds, though it can make colds slightl | MIXED | LIKELY_TRUE | 64 |
| EV-019 | The WHO classifies both processed meat and red meat as Group 1 carcinogens, the same categ | MIXED | TRUE | 90 |
| EV-023 | Dark matter particles have been directly detected in laboratory experiments. | FALSE | MIXED | 48 |
| EV-024 | Microbes once lived in the Cheyava Falls rock that NASA's Perseverance rover sampled on Ma | UNVERIFIABLE | TRUE | 83 |
| EV-026 | There is a large undiscovered planet orbiting the Sun far beyond Neptune. | UNVERIFIABLE | TRUE | 82 |
| EV-027 | Glass is actually a very slow-flowing liquid, which is why old church windows are thicker  | FALSE | TRUE | 90 |
| EV-028 | Pluto was demoted to a dwarf planet in 2006 because it is smaller than Earth's Moon. | MIXED | LIKELY_FALSE | 75 |
| EV-033 | Moore's Law says computing power doubles every single year. | MIXED | FALSE | 95 |
| EV-034 | Bill Gates said in 1981 that '640K ought to be enough for anybody.' | UNVERIFIABLE | TRUE | 90 |
| EV-039 | Hal Finney was secretly Satoshi Nakamoto, the inventor of Bitcoin. | UNVERIFIABLE | FALSE | 87 |
| EV-040 | The term 'computer bug' comes from a moth found stuck in a Harvard computer in 1947. | MIXED | LIKELY_TRUE | 75 |
| EV-046 | The 2017 Trump tax cuts paid for themselves through faster economic growth. | FALSE | MIXED | 60 |
| EV-048 | China is the world's largest economy. | MIXED | LIKELY_FALSE | 62 |
| EV-049 | US unemployment hit 14.7% in April 2020, higher than at any point during the Great Depress | MIXED | TRUE | 90 |
| EV-054 | Measured from base to peak, Mount Everest is the tallest mountain on Earth. | FALSE | TRUE | 90 |
| EV-055 | The Amazon River is longer than the Nile. | UNVERIFIABLE | LIKELY_TRUE | 70 |
| EV-056 | Chameleons change colour mainly to camouflage themselves. | MIXED | LIKELY_TRUE | 75 |
| EV-059 | Thomas Edison invented the light bulb. | MIXED | LIKELY_TRUE | 75 |
| EV-060 | Dolphins sleep with one half of their brain at a time, and they are the only animals that  | MIXED | LIKELY_TRUE | 74 |
| EV-064 | Jack the Ripper was the Polish barber Aaron Kosminski. | UNVERIFIABLE | TRUE | 85 |
| EV-065 | Amelia Earhart crashed and died on Nikumaroro Island. | UNVERIFIABLE | TRUE | 85 |
| EV-066 | The lost Roanoke colonists simply moved in with the Croatoan people on Hatteras Island. | UNVERIFIABLE | TRUE | 83 |
| EV-067 | The Library of Alexandria was destroyed in one great fire set by Julius Caesar in 48 BC. | MIXED | FALSE | 83 |
| EV-068 | The Voynich manuscript is written in a real natural language. | UNVERIFIABLE | LIKELY_TRUE | 65 |
| EV-069 | The crew of the Mary Celeste abandoned ship in 1872 because they feared fumes from the alc | UNVERIFIABLE | LIKELY_FALSE | 75 |
| EV-070 | Daylight saving time was introduced to help farmers, and the US first adopted it in 1918. | MIXED | LIKELY_FALSE | 75 |

## Charts

![metrics.png](metrics.png)
![confusion_matrix.png](confusion_matrix.png)
![by_category.png](by_category.png)
![before_after_embeddings.png](before_after_embeddings.png)
![ranking_comparison.png](ranking_comparison.png)
