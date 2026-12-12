# References: rival explanations (the general tool)

Sources for `src/lib/rival/` and `src/components/rival/`. The tool learns nothing from data shipped with the project: every number
below is a convention or a choice, and each is labelled as one or the other.

## How the sources were checked

- **Retrieved via:** OpenAlex `resolve_references`, one call, 2026-12-12, 25 citations.
- **Result:** 24 matched exactly (title, authors, year). The 25th, Herschel and Bulkley (1926), matched on title, authors and year
  with the journal listed under its later name (Colloid & Polymer Science); OpenAlex rated it "uncertain".
- **Second check:** not done. One index was asked once.
- **What the check covers:** that the cited paper exists. The equations in `src/lib/rival/library.js` are textbook forms and were
  **not** compared with the text of the papers.
- **Not looked up at all** (the usual attribution, written from memory): Arrhenius 1889; Fulcher 1925; Tammann and Hesse 1926;
  Freundlich 1907; Temkin and Pyzhev 1940; Lagergren 1898; Fox 1956; Jenckel and Heusch 1953; Balshin 1949; Abrams 1918; Bolomey
  1935; Féret 1892; Petch 1953; Ostwald 1925; Bingham 1922; Casson 1959. Their volume and page numbers in
  `src/lib/rival/references.js` are `[UNVERIFIED - from memory]`.
- The full list with DOIs is `REFERENCES` in `src/lib/rival/references.js` (`checked: true` or `false` on each).

## Numbers the tool uses that are not learned from data

### Wording thresholds for the evidence ratio: 3, 20 and 150 to 1

- **Used in:** `verdict()` in `src/lib/rival/evidence.js`
- **Source:** Kass and Raftery (1995), J. Am. Stat. Assoc. 90:773
- **Link:** https://doi.org/10.1080/01621459.1995.10476572
- **Retrieved via:** OpenAlex (the paper's existence). The thresholds themselves are `[UNVERIFIED - from memory]`: the paper's text
  was not opened.
- **Second check:** not confirmed
- **Caveats:** the paper's labels are for Bayes factors; here the ratio is exp(-difference in BIC / 2), the large-sample
  approximation of one. The page's words are "no clear difference", "ahead, but not decisively", "strong", "very strong".

### Shares of the evidence from BIC

- **Used in:** `judge()` in `src/lib/rival/evidence.js`
- **Source:** Schwarz (1978), Ann. Stat. 6:461; AICc (shown in the lab view only) from Hurvich and Tsai (1989), Biometrika 76:297
- **Link:** https://doi.org/10.1214/aos/1176344136 ; https://doi.org/10.1093/biomet/76.2.297
- **Retrieved via:** OpenAlex (existence)
- **Second check:** the formulas are checked numerically against an independent NumPy implementation
  (`scripts/rival_reference_values.py`, `src/lib/rival/rival.test.mjs`)
- **Caveats:** equal prior odds; a large-sample approximation used on small samples.

### Expected information of a measurement

- **Used in:** `infoGain()` and `plan()` in `src/lib/rival/design.js`
- **Source:** Lindley (1956), Ann. Math. Stat. 27:986; Box and Hill (1967), Technometrics 9:57
- **Link:** https://doi.org/10.1214/aoms/1177728069 ; https://doi.org/10.1080/00401706.1967.10490441
- **Retrieved via:** OpenAlex (existence)
- **Second check:** checked numerically against SciPy integration and a NumPy Monte Carlo run (same script and test file)
- **Caveats:** Box and Hill maximise an upper bound of this quantity; the page computes the quantity itself by integration. The
  uncertainty of each fitted curve uses a linear approximation.

### "Decided" at a share of 95% — no citation

- **Used in:** `DECIDED_SHARE` in `src/lib/rival/evidence.js`
- **Source:** none. This project's choice (about 19 to 1 between two explanations, next to the 20 to 1 threshold above).

### Other choices with no citation

- Rival search keeps laws within a BIC difference of 6 (20 to 1) of the best listed one, and drops a law whose curve stays within
  half the scatter of one already kept: `findRivals()` in `src/lib/rival/engine.js`.
- Explanations with a share under 0.0001 are left out of the planning: `MIN_SHARE` in `engine.js`.
- A fit is called suspect at p < 0.05 and poor at p < 0.01 on its misfit test (the customary levels): `evidence.js`.
- A result is "outside every range" beyond the 99% Student-t range of every explanation: `surprise()` in `engine.js`.
- The range assumed when none is entered is the measured range widened by a quarter on each side: `autoRange()` in `project.js`.
  It is kept within 0 to 1 while a library law written for a fraction is listed: `toEngine()` in `project.js`.
- With no step entered, the planner looks at round values (multiples of 1, 2, 2.5 or 5 times a power of ten, at most 241 points)
  and the two ends as typed: `candidateGrid()` in `design.js`.
- A proposed point is called "far outside what you measured" when it lies further from the measurements than their whole range
  is wide: `RivalPage.jsx`.
- When the leading explanation is "poor" (p < 0.01 on its fit check) the verdict says it does not fit and drops the words
  "evidence for": `verdict()` in `evidence.js`.
- On the log scale a scatter above 0.3 (in units of the natural logarithm) is printed as a factor, not a percentage:
  `scatterText()` in `project.js`.
- Two listed explanations are "the same curve" when their fitted values agree at every measurement and across the range to within
  a small tolerance: `sameCurve()` in `engine.js`.
- The starting values and the limits of the fitted numbers of each library law (a rate constant above zero, a fraction between 0
  and 1, and so on) are choices made so that the fitter starts somewhere sensible: `library.js`.
- The fitter stops after a fixed number of steps and starts from a fixed number of random guesses: `fit.js`.
- A fitted number whose units the fitter can work out from the equation is drawn within three powers of ten either side of a size
  made from the data in those units: `unitPowers()` and `draw()` in `fit.js` (DEC-049). The width of three was chosen after trying
  1.5, 2.5, 3, 3.5 and 5 on the same synthetic datasets used to measure the change (2.5 to 5 gave similar results; 1.5 made several
  fits worse), so the gain it is credited with is exploratory.

### Gas constant in the temperature laws — a defined constant, not looked up for this file

- **Used in:** the Arrhenius, Eyring and related laws in `src/lib/rival/library.js`, as 8.314462618 J/(mol K)
- **Source:** the SI value, exact since the 2019 redefinition (Boltzmann constant times Avogadro constant, 8.31446261815324...),
  cut to ten figures. Usual citation: CODATA 2018 recommended values `[UNVERIFIED - from memory]`; no search was run for it.

### Fit check when the scatter is unknown and no point is repeated: runs test

- **Used in:** `runsTest()` in `src/lib/rival/stats.js`
- **Source:** Wald and Wolfowitz (1940), Ann. Math. Stat. 11:147
- **Link:** https://doi.org/10.1214/aoms/1177731909
- **Retrieved via:** OpenAlex (existence)
- **Second check:** the exact probabilities are checked against enumeration of every arrangement (`rival.test.mjs`)
- **Caveats:** weak with few points: in the simulation study it flagged a wrong leader in 0% of runs with seven or eight points
  and in 97% with ten (`research/rival_models/README.md`; the same in both runs of the study).

### Fitting method

- **Used in:** `src/lib/rival/fit.js`
- **Source:** Marquardt (1963), J. Soc. Ind. Appl. Math. 11:431
- **Link:** https://doi.org/10.1137/0111030
- **Retrieved via:** OpenAlex (existence)
- **Second check:** results checked against the certified values of 17 NIST Statistical Reference Datasets and against
  `scipy.optimize.curve_fit` (`fit.test.mjs`, `rival.test.mjs`)
- **Caveats:** only 17 of NIST's 27 problems are bundled and tested. From NIST's starting points the fitter also screens its usual
  several hundred random starting points. With no starting values, as on the page, it reaches the certified answer in all 17 with
  each of three random seeds (`fit.test.mjs`) and with each of ten in one further run; before DEC-049, Eckerle4 was found with
  only 3 of 10 seeds. An earlier figure here,
  22 of all 27 problems, came from a run that was not kept and is withdrawn (LES-026).

## Example data on the page

- NIST Statistical Reference Datasets Misra1a to Misra1d and DanWood: values as in the NIST files, taken from the copy shipped
  with lmfit 1.3.4 (`src/lib/rival/fixtures/nist/README.md`). www.itl.nist.gov could not be reached from the session, so the NIST
  pages were not read.
- Methyl acrylate / methyl methacrylate glass transitions: ten rows of `domains/polymers/work/data/experimental_dataset.csv`
  (Bhati et al., Zenodo 2026, CC BY 4.0), which reports them as from Penzel, Rieger and Schneider (1997), Polymer 38:325,
  https://doi.org/10.1016/S0032-3861(96)00521-6 (existence checked in OpenAlex; the paper was not opened).
- Ionic conductivity: simulated, with the law stated on the page.

## Prior art (searched 2026-12-12, two web searches, not exhaustive)

Design of experiments for telling models apart is an established method (Box and Hill 1967, above). Software found: GPdoemd and
MIDDoE (Python libraries), DoeSim, and a 2013 interactive tool for biochemical networks. No browser tool that takes pasted
measurements, brings rival equations and proposes the deciding measurement was found. That is the result of two searches, not
proof that none exists.
