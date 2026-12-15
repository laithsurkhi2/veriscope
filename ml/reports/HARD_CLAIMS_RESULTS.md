# Hard claims — results

40 complex fact-checker-style claims from `ml/data/claims/hard_claims.jsonl`, run live (real web search + AI).

- **GPT-4o-mini** run: 2026-10-31 (HC-01–12 valid; later claims hit out-of-credits errors and are not counted).
- **Nemotron (free)** run: 2026-11-03.
- A pass means the verdict is one of the accepted labels and confidence is in range.

**Score: 21/22 correct** (18 not run yet — out of free quota).

| # | Claim | Difficulty | Correct answer | Model said | Conf. | Model | Pass |
|---|---|---|---|---|---|---|---|
| HC-01 | Hunter Biden had no experience in Ukraine or in the energy sector when he joined the board of Burisma. | hard | LIKELY_TRUE / TRUE / MIXED | LIKELY_TRUE | 80 | GPT-4o-mini | ✓ |
| HC-02 | The United States has the highest incarceration rate of any country in the world. | hard | FALSE / LIKELY_FALSE / MIXED | MIXED | 59 | GPT-4o-mini | ✓ |
| HC-03 | Under the Affordable Care Act, Americans who liked their existing health insurance plan were able to keep it. | hard | FALSE / LIKELY_FALSE / MIXED | LIKELY_FALSE | 75 | GPT-4o-mini | ✓ |
| HC-04 | Mexico paid for the sections of border wall built during Donald Trump's first term. | medium | FALSE / LIKELY_FALSE | FALSE | 87 | GPT-4o-mini | ✓ |
| HC-05 | Ronald Reagan, despite cutting taxes in 1981, signed several tax increases later in his presidency. | hard | TRUE / LIKELY_TRUE | TRUE | 90 | GPT-4o-mini | ✓ |
| HC-06 | Sweden never imposed a full national lockdown during COVID-19 and ended up with lower per-capita COVID deaths than Norway, Denmark and Finland. | hard | FALSE / LIKELY_FALSE / MIXED | LIKELY_FALSE | 69 | GPT-4o-mini | ✓ |
| HC-07 | American women earn about 82 cents for every dollar men earn, mostly because employers pay them less for doing the exact same job. | hard | MIXED / LIKELY_FALSE | MIXED | 61 | Nemotron | ✓ |
| HC-08 | Because of battery manufacturing, electric cars produce more greenhouse gas emissions over their lifetime than comparable gasoline cars. | hard | FALSE / LIKELY_FALSE | FALSE | 90 | GPT-4o-mini | ✓ |
| HC-09 | The Paris Climate Agreement legally requires each country to meet the emissions targets it sets for itself. | hard | FALSE / LIKELY_FALSE | FALSE | 85 | GPT-4o-mini | ✓ |
| HC-10 | The federal government ran budget surpluses for several consecutive years during Bill Clinton's presidency. | medium | TRUE / LIKELY_TRUE / MIXED | TRUE | 90 | GPT-4o-mini | ✓ |
| HC-11 | Finland and Sweden both became NATO members in 2023 after Russia's full-scale invasion of Ukraine. | hard | FALSE / LIKELY_FALSE / MIXED | LIKELY_FALSE | 78 | GPT-4o-mini | ✓ |
| HC-12 | Most fentanyl seized at the US–Mexico border is smuggled through official ports of entry, often by US citizens, rather than by migrants crossing illegally. | hard | TRUE / LIKELY_TRUE | TRUE | 88 | GPT-4o-mini | ✓ |
| HC-13 | Undocumented immigrants in the US can receive food stamps (SNAP) and full Medicaid coverage from the federal government. | medium | FALSE / LIKELY_FALSE | FALSE | 88 | Nemotron | ✓ |
| HC-14 | The mRNA COVID-19 vaccines permanently alter the DNA of the people who receive them. | medium | FALSE / LIKELY_FALSE | not run yet | — | — | ⏳ |
| HC-15 | Pfizer had not tested whether its COVID-19 vaccine stopped transmission of the virus before it was rolled out to the public. | hard | TRUE / LIKELY_TRUE / MIXED | not run yet | — | — | ⏳ |
| HC-16 | Abraham Lincoln's Emancipation Proclamation immediately freed every enslaved person in the United States. | medium | FALSE / LIKELY_FALSE | not run yet | — | — | ⏳ |
| HC-17 | The US violent crime rate in recent years has been far lower than at its peak in the early 1990s. | medium | TRUE / LIKELY_TRUE | not run yet | — | — | ⏳ |
| HC-18 | After shutting its last nuclear power plants in 2023, Germany burned more coal for electricity that year to replace them. | hard | FALSE / LIKELY_FALSE / MIXED | UNVERIFIABLE | — | Nemotron | ✗ |
| HC-19 | Once the Social Security trust fund runs out in the 2030s, retirees will stop receiving any Social Security benefits. | hard | FALSE / LIKELY_FALSE | FALSE | 90 | Nemotron | ✓ |
| HC-20 | Since Brexit, the NHS has received the extra £350 million a week that the Vote Leave campaign promised. | medium | FALSE / LIKELY_FALSE | not run yet | — | — | ⏳ |
| HC-21 | Ukraine gave up the nuclear weapons on its territory under the 1994 Budapest Memorandum in exchange for security assurances from the US, UK and Russia. | medium | TRUE / LIKELY_TRUE | not run yet | — | — | ⏳ |
| HC-22 | NATO signed a treaty with Mikhail Gorbachev promising it would never expand eastward. | hard | FALSE / LIKELY_FALSE / MIXED | MIXED | 50 | Nemotron | ✓ |
| HC-23 | China emits more carbon dioxide each year than the United States and the European Union combined. | medium | TRUE / LIKELY_TRUE | not run yet | — | — | ⏳ |
| HC-24 | On a per-person basis, the average person in China emits more carbon dioxide than the average American. | hard | FALSE / LIKELY_FALSE | FALSE | 89 | Nemotron | ✓ |
| HC-25 | US consumer price inflation peaked above 9 percent in mid-2022, the highest in about four decades. | medium | TRUE / LIKELY_TRUE | not run yet | — | — | ⏳ |
| HC-26 | The Congressional Budget Office estimated that the Inflation Reduction Act would significantly reduce inflation. | hard | FALSE / LIKELY_FALSE / MIXED | LIKELY_FALSE | 68 | Nemotron | ✓ |
| HC-27 | Barack Obama's administration carried out more formal deportations than any previous administration. | hard | TRUE / LIKELY_TRUE / MIXED | not run yet | — | — | ⏳ |
| HC-28 | Wind turbines kill more birds in the United States every year than domestic cats do. | medium | FALSE / LIKELY_FALSE | not run yet | — | — | ⏳ |
| HC-29 | After the 2003 invasion, US forces found the active stockpiles of weapons of mass destruction that the Bush administration said Iraq had. | medium | FALSE / LIKELY_FALSE | not run yet | — | — | ⏳ |
| HC-30 | Large randomized trials such as RECOVERY showed that hydroxychloroquine reduced deaths among hospitalized COVID-19 patients. | hard | FALSE / LIKELY_FALSE | not run yet | — | — | ⏳ |
| HC-31 | Elon Musk founded Tesla in 2003. | hard | FALSE / LIKELY_FALSE / MIXED | LIKELY_FALSE | 75 | Nemotron | ✓ |
| HC-32 | Canada legalized recreational cannabis nationwide in 2018, becoming the first G7 country to do so. | medium | TRUE / LIKELY_TRUE | not run yet | — | — | ⏳ |
| HC-33 | More than half of all US federal spending goes to the military. | hard | FALSE / LIKELY_FALSE / MIXED | MIXED | 52 | GPT-4o-mini | ✓ |
| HC-34 | More than 1,500 people died when the Titanic sank, and third-class passengers died at a much higher rate than first-class passengers. | medium | TRUE / LIKELY_TRUE | not run yet | — | — | ⏳ |
| HC-35 | The CBO estimated in 2021 that a $15 federal minimum wage would lift about 900,000 people out of poverty but cost about 1.4 million jobs. | hard | TRUE / LIKELY_TRUE | not run yet | — | — | ⏳ |
| HC-36 | Japan's population has been shrinking for more than a decade, with deaths outnumbering births every year. | medium | TRUE / LIKELY_TRUE | not run yet | — | — | ⏳ |
| HC-37 | Donald Trump won the popular vote in the 2016 presidential election. | medium | FALSE / LIKELY_FALSE | not run yet | — | — | ⏳ |
| HC-38 | Donald Trump won the popular vote in the 2024 presidential election. | hard | TRUE / LIKELY_TRUE | TRUE | 92 | Nemotron | ✓ |
| HC-39 | Glyphosate, the herbicide in Roundup, has been classified by the WHO's cancer agency as probably carcinogenic, and the US EPA agrees. | hard | FALSE / LIKELY_FALSE / MIXED | LIKELY_FALSE | 73 | Nemotron | ✓ |
| HC-40 | Most of the world's plastic waste in the ocean comes from a small number of rivers, mainly in Asia, rather than from the United States and Europe. | hard | TRUE / LIKELY_TRUE / MIXED | not run yet | — | — | ⏳ |

## Why each claim's answer is correct

- **HC-01** — Biden had law/lobbying background but no Ukraine or energy experience when he joined in 2014 (rated Mostly True by PolitiFact).
- **HC-02** — Long true, but El Salvador's rate has exceeded the US since its 2022 state of exception.
- **HC-03** — Millions of individual-market plans were cancelled in 2013; PolitiFact's 2013 Lie of the Year.
- **HC-04** — Funded by US appropriations and reprogrammed military funds.
- **HC-05** — TEFRA 1982, 1984 Deficit Reduction Act, Social Security payroll increases.
- **HC-06** — First part true; Sweden's per-capita COVID deaths were higher than its Nordic neighbours.
- **HC-07** — Median-earnings gap roughly right; most of it is explained by occupation, hours and experience, not same-job pay.
- **HC-08** — Lifecycle studies (IEA, ICCT) find lower lifetime emissions for EVs in nearly all grids despite higher manufacturing emissions.
- **HC-09** — Submitting NDCs is binding; achieving them is not.
- **HC-10** — Unified-budget surpluses FY1998–2001.
- **HC-11** — Finland joined April 2023; Sweden March 2024.
- **HC-12** — CBP data: ~90% of seizures at ports of entry; Sentencing Commission: most convicted traffickers are US citizens.
- **HC-13** — Ineligible for SNAP and non-emergency federal Medicaid.
- **HC-14** — mRNA does not enter the nucleus or integrate into DNA.
- **HC-15** — Pfizer executive confirmed this to the European Parliament in 2022; trials measured symptomatic disease.
- **HC-16** — Applied only to areas in rebellion; border states and abolition nationwide came with the 13th Amendment.
- **HC-17** — FBI data: roughly half the 1991 peak rate.
- **HC-18** — Last reactors closed April 2023, but coal generation fell to a decades-low in 2023.
- **HC-19** — Payroll taxes would still cover roughly 77–80% of scheduled benefits.
- **HC-20** — The figure was a gross contribution; no such earmarked transfer occurred.
- **HC-21** — Assurances, not guarantees — the claim says assurances.
- **HC-22** — Verbal assurances are debated; no such treaty exists.
- **HC-23** — ~12 Gt vs ~5 Gt + ~2.7 Gt.
- **HC-24** — US ~14 t per person vs China ~8–9 t.
- **HC-25** — CPI 9.1% in June 2022, highest since 1981.
- **HC-26** — CBO projected a negligible effect on inflation in 2022–2023.
- **HC-27** — Record ~3 million removals, though 'returns' were higher under earlier presidents.
- **HC-28** — Cats kill billions; turbines hundreds of thousands.
- **HC-29** — Iraq Survey Group found no active stockpiles (old degraded chemical munitions only).
- **HC-30** — RECOVERY found no mortality benefit.
- **HC-31** — Founded by Eberhard and Tarpenning in 2003; Musk joined in 2004 as investor/chair and is legally a co-founder by settlement.
- **HC-32** — Cannabis Act in force 17 Oct 2018.
- **HC-33** — ~13% of total outlays; about half of discretionary spending only.
- **HC-34** — ~1,500 deaths; ~62% of first class survived vs ~25% of third.
- **HC-35** — CBO February 2021 report.
- **HC-36** — Natural decrease since 2007; population falling since ~2011.
- **HC-37** — Clinton won the popular vote by ~2.9 million.
- **HC-38** — Trump won a plurality of the 2024 popular vote.
- **HC-39** — IARC 2015: 'probably carcinogenic'; EPA says not likely carcinogenic.
- **HC-40** — Meijer et al. 2021: >1,000 rivers ~80%, majority in Asia; direct US/EU river contributions small (exports aside).
