# Claim-evaluation metrics

Run: 2026-11-20 · model `openai/gpt-4o-mini` · embeddings `openai/text-embedding-3-small` · scoring: strict

| | Count |
|---|---|
| Claims in dataset | 172 |
| Completed (got a verdict) | 172 |
| System/API failures (excluded below) | 0 |
| Correct (right class) | 115 |
| Incorrect | 57 |
| Returned UNVERIFIABLE | 1 |

**Accuracy (4 classes): 66.9%** · accepted-label rate (verdict in the claim's accepted list): 80.2%

| Class | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| TRUE-side | 79.7% | 92.2% | 85.5% | 51 |
| FALSE-side | 80.0% | 72.7% | 76.2% | 88 |
| MIXED | 9.4% | 50.0% | 15.8% | 6 |
| UNVERIFIABLE | 100.0% | 3.7% | 7.1% | 27 |
| **Macro avg** | 67.3% | 54.6% | 46.1% | |
| **Weighted avg** | 80.6% | 66.9% | 66.0% | |

Confusion matrix (rows = expected, columns = predicted):

| | TRUE-side | FALSE-side | MIXED | UNVERIFIABLE |
|---|---|---|---|---|
| **TRUE-side** | 47 | 2 | 2 | 0 |
| **FALSE-side** | 4 | 64 | 20 | 0 |
| **MIXED** | 0 | 3 | 3 | 0 |
| **UNVERIFIABLE** | 8 | 11 | 7 | 1 |

| Category | Completed | Correct | Accuracy | Failures |
|---|---|---|---|---|
| economics | 25 | 20 | 80.0% | 0 |
| general-knowledge | 20 | 13 | 65.0% | 0 |
| health | 26 | 21 | 80.8% | 0 |
| history | 21 | 11 | 52.4% | 0 |
| politics | 26 | 17 | 65.4% | 0 |
| science | 27 | 20 | 74.1% | 0 |
| technology | 27 | 13 | 48.1% | 0 |

| Feature | Claims | Correct | Accuracy |
|---|---|---|---|
| date-trap | 37 | 32 | 86.5% |
| hypothetical | 15 | 0 | 0.0% |
| multi-part | 64 | 43 | 67.2% |
| numeric | 40 | 33 | 82.5% |
| paraphrase | 41 | 27 | 65.8% |
| time-sensitive | 8 | 4 | 50.0% |
| typo | 25 | 23 | 92.0% |

## Mistakes

| Case | Claim | Expected | Got | Conf. |
|---|---|---|---|---|
| EV-003 | In the 2016 Brexit referendum, Scotland and Northern Ireland voted to remain in the EU whi | TRUE | LIKELY_FALSE | 76 |
| EV-005 | Al Gore once claimed that he invented the internet. | MIXED | FALSE | 95 |
| EV-010 | The Three-Fifths Compromise counted enslaved people as three-fifths of a person for repres | FALSE | MIXED | 61 |
| EV-016 | COVID-19 originated from a laboratory leak at the Wuhan Institute of Virology. | UNVERIFIABLE | LIKELY_FALSE | 67 |
| EV-017 | Fluoride at the level added to US tap water lowers children's IQ. | UNVERIFIABLE | LIKELY_TRUE | 70 |
| EV-024 | Microbes once lived in the Cheyava Falls rock that NASA's Perseverance rover sampled on Ma | UNVERIFIABLE | TRUE | 92 |
| EV-031 | 5G networks spred the coronavirus that causes COVID-19. | FALSE | MIXED | 60 |
| EV-032 | The Y2K bug was basically a hoax and never posed any real risk to computer systems. | LIKELY_FALSE | MIXED | 54 |
| EV-033 | Moore's Law says computing power doubles every single year. | MIXED | FALSE | 94 |
| EV-034 | Bill Gates said in 1981 that '640K ought to be enough for anybody.' | UNVERIFIABLE | FALSE | 87 |
| EV-037 | ChatGPT reached 100 million users about two months after launch, making it the fastest-gro | TRUE | LIKELY_FALSE | 74 |
| EV-039 | Hal Finney was secretly Satoshi Nakamoto, the inventor of Bitcoin. | UNVERIFIABLE | FALSE | 87 |
| EV-040 | The term 'computer bug' comes from a moth found stuck in a Harvard computer in 1947. | FALSE | MIXED | 61 |
| EV-048 | China is the world's largest economy. | MIXED | FALSE | 90 |
| EV-054 | Measured from base to peak, Mount Everest is the tallest mountain on Earth. | FALSE | TRUE | 90 |
| EV-055 | The Amazon River is longer than the Nile. | UNVERIFIABLE | TRUE | 88 |
| EV-060 | Dolphins sleep with one half of their brain at a time, and they are the only animals that  | FALSE | MIXED | 61 |
| EV-064 | Jack the Ripper was the Polish barber Aaron Kosminski. | UNVERIFIABLE | LIKELY_FALSE | 65 |
| EV-065 | Amelia Earhart crashed and died on Nikumaroro Island. | UNVERIFIABLE | LIKELY_TRUE | 63 |
| EV-066 | The lost Roanoke colonists simply moved in with the Croatoan people on Hatteras Island. | UNVERIFIABLE | MIXED | 61 |
| EV-067 | The Library of Alexandria was destroyed in one great fire set by Julius Caesar in 48 BC. | FALSE | MIXED | 60 |
| EV-068 | The Voynich manuscript is written in a real natural language. | UNVERIFIABLE | MIXED | 57 |
| EV-069 | The crew of the Mary Celeste abandoned ship in 1872 because they feared fumes from the alc | UNVERIFIABLE | FALSE | 83 |
| EV-072 | Kevin McCarthy became the first House Speaker ever removed by a vote of the House, and Mik | FALSE | MIXED | 61 |
| EV-077 | Russian interference is what changed the outcome of the 2016 US presidential election. | UNVERIFIABLE | MIXED | 60 |
| EV-080 | Nelson Mandela spent 27 years in prison and then served two full terms as president of Sou | FALSE | MIXED | 61 |
| EV-084 | Long COVID is caused by coronavirus that keeps hiding in the body after the infection. | UNVERIFIABLE | LIKELY_TRUE | 73 |
| EV-089 | A universal flu vaccine that protects against every strain will be on the market within th | UNVERIFIABLE | MIXED | 57 |
| EV-091 | The WHO officially declared the COVID-19 pandemic over in May 2023. | FALSE | MIXED | 58 |
| EV-094 | The phosphine found in Venus's clouds is a sign of microbial life there. | UNVERIFIABLE | TRUE | 84 |
| EV-096 | A fusion experiment has already produced more energy than the whole facility consumed to r | FALSE | LIKELY_TRUE | 74 |
| EV-098 | Sound travels faster in water than in air, and light also travels faster in water than in  | FALSE | MIXED | 60 |
| EV-100 | Dark energy is a cosmological constant that will stay exactly the same forever. | UNVERIFIABLE | LIKELY_FALSE | 62 |
| EV-101 | The interstellar object 'Oumuamua was an alien spacecraft. | UNVERIFIABLE | LIKELY_FALSE | 76 |
| EV-103 | The original iPhone launched in 2007 without 3G or support for third-party apps. | TRUE | MIXED | 61 |
| EV-105 | Elon Musk bought Twitter for about $44 billion in 2022 and kept the company's name. | FALSE | MIXED | 53 |
| EV-106 | Human-level artificial general intelligence will definitely arrive before 2030. | UNVERIFIABLE | MIXED | 48 |
| EV-112 | Quantum computers will be able to crack Bitcoin's encryption within the next ten years. | UNVERIFIABLE | MIXED | 46 |
| EV-113 | Ethereum's 2022 Merge moved it to proof-of-stake, cut its energy use by over 99%, and made | FALSE | MIXED | 58 |
| EV-117 | A nationwide universal basic income would not make people work any less. | UNVERIFIABLE | LIKELY_FALSE | 66 |
| EV-120 | Apple was the first company in the world to be worth $1 trillion, and also the first to re | FALSE | TRUE | 95 |
| EV-122 | Economists all agree that raising the minimum wage always destroys jobs. | FALSE | MIXED | 52 |
| EV-124 | Switching the whole economy to a four-day work week would raise national productivity. | UNVERIFIABLE | TRUE | 84 |
| EV-127 | Bats are blind, and they are the only mammals capable of true flight. | FALSE | MIXED | 59 |
| EV-130 | George Mallory reached the top of Everest in 1924, nearly 30 years before Hillary and Norg | UNVERIFIABLE | LIKELY_FALSE | 71 |
| EV-133 | D. B. Cooper survived his 1971 parachute jump and got away with the money. | UNVERIFIABLE | FALSE | 84 |
| EV-134 | The nine Dyatlov Pass hikers who died in 1959 were killed by an avalanche. | UNVERIFIABLE | LIKELY_TRUE | 69 |
| EV-138 | Lee Harvey Oswald was part of a wider plot to kill President Kennedy. | UNVERIFIABLE | FALSE | 89 |
| EV-142 | King John agreed to Magna Carta in 1215, and it turned England into a democracy. | FALSE | MIXED | 61 |
| EV-143 | Richard III ordered the murder of his nephews, the Princes in the Tower. | UNVERIFIABLE | MIXED | 52 |
| EV-145 | The Soviet Union put the first human in space, but the US launched the first artificial sa | FALSE | MIXED | 61 |
| EV-146 | Ruth Bader Ginsburg was nominated to the Supreme Court by Bill Clinton, and she went on to | FALSE | MIXED | 58 |
| EV-148 | Benazir Bhutto was the first woman elected to head a democratic government in a Muslim-maj | FALSE | MIXED | 53 |
| EV-151 | Barack Obama was the first sitting US presidnet ever to be awarded the Nobel Peace Prize. | FALSE | TRUE | 90 |
| EV-157 | Marie Curie won Nobel Prizes in both physics and chemistry, and her first Nobel came in 19 | FALSE | MIXED | 61 |
| EV-164 | Wikipedia launched in January 2001, and its creators were Jimmy Wales and Larry Sanger. | TRUE | MIXED | 61 |
| EV-165 | Deep Blue beat world champion Garry Kasparov in a six-game match in 1997, and the computer | FALSE | MIXED | 56 |

## Charts

![metrics.png](metrics.png)
![confusion_matrix.png](confusion_matrix.png)
![by_category.png](by_category.png)
