# Getting more training data: where every source stands, and who has to act

Written 2026-12-02. The full evidence for each source (sizes, overlaps, how each licence was read) is in `research/data_sources.md`;
this file says what happens next for each one and whether it needs **me** (work I can do from the project's environment), **you**
(a decision, a letter, a library login) or **a lab**. Labels: **[Certain]** read at the source; **[Likely]** reported by a reviewer or
a source page; **[Speculative]** a guess.

## What changed this week

- **Merged:** 152 measured solid-electrolyte rows from McHaffie et al. 2025 (CC0), DEC-025. [Certain]
- **Licences read today** through the Mendeley Data API: 13 records, all **CC BY 4.0**. Eight of them had been on hold only because
  nobody could read their licence: the Tan, Kashem (UHPC), Qiu, Ponnu Durai, Pavement and UHPC mix-design concrete sets, the
  Cu-Ni-Si alloy set and the first-year atmospheric corrosion database. [Certain]
- **Read 2026-12-01:** Leeds/Victrex PAEK polymers CC BY 4.0 (146 polymers, downloaded); Starrydata repository CC BY 4.0; P2SURF
  repository MIT; IIT Bhubaneswar recycled-aggregate concrete CC BY 4.0 (one PDF). [Certain]

## The hidden assumption

That more rows means better models. The audit of 2026-11-28 found that fixing what we already train on moves the measured error more:
29 placeholder rows carry a fifth of the electrolyte error, alloy near-copies flatter the score by 5 to 7%, placeholder moduli cost 7
to 13%. New data is worth most where it adds **independent** measurements (new labs, new papers) in the regions the models get wrong,
and least where it re-hosts what we have. Every source below is checked for overlap before it trains anything.

## 1. I can do these now (open licence, reachable, no decision needed beyond "go")

| Family | Source | What it adds | Size | Licence | The work |
| --- | --- | --- | --- | --- | --- |
| Polymers | Leeds/Victrex PAEK (Brierley-Croft et al. 2025) | high-Tg aromatic polymers, the family the model handles worst | 146 | CC BY 4.0 [Certain] | **done 2026-12-02: 129 rows merged (DEC-029)** |
| Polymers | PolyMetriX, non-PoLyInfo rows | homopolymers from other papers | 197 | CC BY 4.0 [Certain] | **done 2026-12-02: 182 rows merged (DEC-030)** |
| Polymers | OpenPoly | homopolymers | 443 values, 289 structures | MIT [Certain] | **done 2026-12-02: 200 rows merged (DEC-030); values are means and noisier than ours (21 of 81 shared differ by over 20 K)** |
| Alloys | dax-ti (Salvador et al. 2022) | dilute Ti alloys | 152 with HV | CC BY 4.0 [Certain] | **done 2026-12-02: 151 rows merged (DEC-031); without them the model was off by 127 HV on Ti alloys, with them 29 HV** |
| Alloys | Laser powder bed fusion alloys (Dovgyy et al.) | a processing route MPEA lacks | 398 with HV | CC BY 4.0 [Likely] | needs a route label the model can read. Not merged 2026-12-02: commercial alloys are named, not given as compositions |
| Alloys | Cu-Ni-Si alloys (Gorsse et al. 2023) | a new alloy class | about 150 alloys | CC BY 4.0 [Certain] | check that hardness is a column; a separate group |
| Insulators | Current Materials Project dielectric data | same source and method as our 1,056 | about 7,113 | CC BY 4.0 [Likely] | the largest clean addition we have. The host was approved 2026-12-02, but the API answers 401 "No API key": the listed connection does not add a key. **Needs your free Materials Project key, saved as a network secret** (host `api.materialsproject.org`, header `X-API-KEY`) |
| Insulators | JARVIS DFPT dielectric (on disk already) | a second DFT source | 4,706 | CC BY 4.0 [Certain] | as a labelled second target only: 27.6% of shared crystals differ by more than 25% |
| Crystals | MatTen elasticity tensors | moduli recomputed as Voigt | 10,276 | CC BY 4.0 [Likely] | recompute to match JARVIS's Voigt definition first |
| Corrosion | MPEA corrosion database; AM-MPEA corrosion; DATACOR V2; inhibitor set from 5,597 papers; first-year atmospheric corrosion | new targets (icorr, inhibitor efficiency, field rates) | 619 alloys; others not counted | CC BY 4.0 [Certain] | these measure other things than our CORR-DATA rate: new tasks, not more rows |
| Surfactants | PSDI NIST CMC collection (1971 tables) | about 436 possibly new surfactants with temperatures | 719 compounds | CC BY 4.0 [Likely] | heavy curation: every SMILES and many values need checking |
| Water solubility | BigSolDB 2.2 | temperature as an input | 6,814 water rows (v2.0) | CC BY 4.0 [Likely] | a new input, so a new version of the task |
| Electrolytes | the remaining McHaffie rows | rows extrapolated from hot measurements | 135 | CC0 [Certain] | not recommended: a different quantity (DEC-025) |

## 2. These need your decision first

- **Concrete, all candidate sets** (SCMs 1,006 rows; Tan 2,578 mixes; Pavement 1,430; Qiu; Ponnu Durai; IIT 188; UHPC sets). Your
  rule keeps candidate concrete strength values unseen, because the old sealed test is spent and one of these should become the new
  one. Decide which set is **sealed** (scored once, never trained on) and which may **train**. My recommendation: seal Tan's set (the
  largest, several labs, late ages likely [Speculative]) with a sealing script written before anyone looks, and train on the SCMs set
  after removing its 122 rows that copy our UCI data. IIT (recycled aggregate, cubes, metakaolin) needs new inputs the model does not
  have, so it is a separate family or nothing.
- **New tasks rather than additions**: Starrydata measured dielectric curves (temperature and frequency, over 20,000 samples, CC BY
  4.0), BigSolDB's temperature axis, the corrosion targets above, P2SURF's binary surfactant mixtures. Each is a new page and a new
  model. Worth it where the product needs that question answered; say which.
- **Materials Project access**: the host was approved 2026-12-02; what is missing is a key. Save a free key from a Materials Project
  account in the environment's Network secrets (host `api.materialsproject.org`, header `X-API-KEY`, no prefix), never in chat.

## 3. These need a letter from you (the data exists, the terms are unknown or restrictive)

Letters cost nothing and the possible gain is the largest in this file [Speculative: nobody may answer]. Drafts are at the end.

| Source | What it holds | Why a letter | To |
| --- | --- | --- | --- |
| PoLyInfo (NIMS) | 7,170 Tg rows behind PolyMetriX's GREA subset | its terms forbid redistribution without written permission [Certain] | NIMS MatNavi / PoLyInfo team |
| Liverpool Ionics LiIon | 820 conductivity entries, 465 at room temperature, several temperatures | "freely available for academic use"; commercial use needs the authors | the Liverpool group |
| DigBat (Tohoku University) | 3,816 electrolytes, 27,645 conductivity entries (inorganic, solid-polymer and gel) | no terms found; the site gives no bulk export | the DigBat team |
| BASF / RWTH (Brozos et al.) | surfactant CMC training sets, 1,377 points with temperature; 515 mixture points | "property of BASF" | the paper's corresponding authors |
| CORDATA inhibitor database | 4,934 inhibitor efficiencies | full set to contributors or on request | the CORDATA maintainers |
| ULTERA (Krajewski et al.) | 12,540+ alloy property points | no licence and no files released | the ULTERA authors |

## 4. These need a library login or a licence the university may hold

- **Paywalled supplements** (the amorphous-electrolyte compilation of 132 studies, Table S1 of a 2026 roadmap; the 370-alloy as-cast HV
  set of Yang et al. 2022): NC State's library usually has access. If you download a supplement, put it in a folder outside the
  repository and tell me where; I check its terms before anything trains on it.
- **ICSD crystal structures** (behind the electrolyte compositions): proprietary. Many universities license ICSD; ask the library.
  Structures would let the electrolyte model use more than the formula.

## 5. What only a lab can give, and is worth more than all of the above

Measurements of the app's own candidates. The pilot in `docs/PRODUCT_AND_COMPANY_ROADMAP.md` (step 2) produces rows that are
independent of every published set, in exactly the region the models are asked about, with the batch and curing records the lab sheet
now asks for. Ten mixes give a direction, about 30 per arm a comparison. No public dataset can stand in for that.

## 6. Not usable (decided)

GNoME and AFLOW (non-commercial terms); HADEX (proprietary); SoLiD26 (energies and forces, unreleased); text-mined conductivities
(a quarter cannot tell ionic from electronic); simulated or untraced Tg compilations; Hugging Face re-uploads of the UCI concrete data;
CO2-cured concrete (another curing process).

## Suggested order

1. Polymers: Leeds/Victrex PAEK. Done 2026-12-02 (DEC-029).
2. Insulators: Materials Project dielectric data (host approved; needs your free API key as a network secret).
   Polymers: PolyMetriX non-PoLyInfo rows and OpenPoly. Done 2026-12-02 (DEC-030).
3. Concrete: your sealing decision, then the SCMs set.
4. Send the six letters (an hour, then waiting).
5. Alloys: dax-ti merged 2026-12-02 (DEC-031). Next: Cu-Ni-Si (a hardness column must be confirmed) and the LPBF high-entropy rows (need a printed-route input).

What would change this order: an answer to a letter (LiIon or DigBat could add more electrolyte rows than everything here); or a pilot
lab, which moves its data to the top.

## Letter drafts

Plain text, to send from your own address. Replace the bracketed parts; nothing here names a person.

**Common opening.** "I am a student at North Carolina State University working with a small team on [one line: models that suggest
low-carbon materials to test]. We would like to train such models on [dataset]. Could you tell us the terms under which we may use it,
both for academic work and if the work later becomes a commercial tool? We would cite [the paper] and keep the data itself out of any
public repository unless you allow otherwise."

- **PoLyInfo (NIMS):** add "Specifically the glass-transition temperatures that also appear in the GREA and PolyMetriX compilations;
  we read your terms as forbidding redistribution, and we would like to ask for written permission to use them for model training."
- **LiIon (Liverpool):** add "Your page says the data is freely available for academic use. Could you tell us what commercial use
  would require? We are interested in the room-temperature conductivities and the temperature series."
- **DigBat (Tohoku):** add "We could not find terms of use or a bulk download on the site. Is there a way to obtain the inorganic
  lithium conductors with their temperatures and sources, and under which terms?"
- **BASF / RWTH (Brozos et al.):** add "Your papers describe CMC training data owned by BASF. Is any part of it available to a
  university team, under any terms?"
- **CORDATA:** add "Your site says the full set is available to contributors or on request. We would like to request it."
- **ULTERA:** add "We could not find released files or a licence. Is a release planned, and could we use the data in the meantime?"
