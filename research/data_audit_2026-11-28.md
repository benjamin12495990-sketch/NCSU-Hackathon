# Data audit, 2026-11-28: duplicates, leakage and label artefacts in every trained family

Five read-only audit agents each took one or two families and looked for exact and near-duplicate rows, for duplicates on both sides
of a cross-validation fold or a test split, for labels that are not the quantity they claim to be, and for README claims the files
contradict. Each refitted quick scikit-learn tree models (CPU) to estimate how much a problem moves a measured score. Nothing in the
repository was changed by them; the concrete agent read rows only through the guarded loader and printed no REWARD or MONITOR strength.

**How far to trust the numbers.** Every number below was computed by an agent's script, which ran once, in a scratch folder that is
not kept. They are leads with evidence, not results: before a fix is adopted, it is re-measured in the repository, with its own
decision row. The electrolyte selection in DEC-025 is the one place where two independent computations were compared (the agent's
strict list and the committed rule chose the same 152 rows, plus one hydrate the rule excludes).

Labels: **[Certain]** computed and unambiguous, **[Likely]** computed but the size depends on choices (tolerances, stand-in models),
**[Speculative]** an interpretation.

## Ranked by how much each could change a measured accuracy

| # | Family | Finding | Size | Label |
| --- | --- | --- | --- | --- |
| 1 | Crystals, TBmBJ band gap | The 54 measured-gap benchmark crystals are excluded by JARVIS id only. 22 of them have a structural twin (same formula, space group, volume per atom within 2%) still in the task, 18 on the training side; 52 of the 54 formulas remain. | A stand-in model's error against TBmBJ on the benchmark crystals: 1.41 eV as built, 1.78 eV when records sharing a benchmark formula are also dropped (about 21% flattered). | existence [Certain], size [Likely] |
| 2 | Solid electrolytes | OBELiX writes 37 poor conductors (29 training) as exactly 1e-15 S/cm. The OBELiX paper reports these as "below 1e-10" with no value: censored, not measured. | They carry 20% of the tree model's absolute error (MAE 5.1 on those rows). Not scoring them: 1.52 to 1.29. Training on -10 instead of -15: the other rows go from 1.29 to 1.21. | [Certain] |
| 3 | Solid electrolytes | Groups use the exact composition string, so a formula written doubled or in another element order is a different composition. 6 pairs of identical formulas sit in different folds; 37 rows have a same-element neighbour within 0.01 in another fold. | Mean over 10 shuffled group splits: 1.72 as grouped, 1.81 with identical formulas merged, 2.06 merged within 0.01 (part of the last is a harder question, not leakage). | [Likely] |
| 4 | Crystals, moduli | Values at or below 0 are dropped, but 131 Kv and 361 Gv records below 1 GPa are kept; 26 Heusler records carry exactly Kv 0.19 and Gv 0.32 GPa, a placeholder. After log10 they are extreme outliers. | Stand-in test MAE on held-out systems: Kv 0.111 to 0.098, Gv 0.184 to 0.162 log10 GPa when they are removed from training and scoring. | counts [Certain], artefact [Likely] |
| 5 | Alloys | Near-identical compositions (every atomic fraction within 0.01) under different formula strings sit in different folds and across the test split; 6 test rows have a training twin. | CV rises 4 to 5 HV (5 to 7%) when they are grouped, about the size of the network-versus-trees gap reported for alloys. | [Likely] |
| 6 | Alloys | 21 training or test rows are hardness measured hot (one reference: 16 rows at 200 to 800 C), and the model has no temperature input. One reference's Cantor-alloy series reads 2.5 to 3 times the others (another scale or nanoindentation?). | Dropping the hot-hardness reference moves test MAE by at most 1.7 HV. | rows [Certain], cause [Speculative] |
| 7 | Corrosion | 48 pairs of rows are the same record copied between references (one handbook repeats 12 of 13 rows from another source), and 43 of the pairs sit in different folds. | Mean over 5 shuffled splits: trees 0.791 grouped by reference, 0.812 when references sharing a copied row are merged, 0.846 when near-copies are merged too. | [Likely] |
| 8 | Concrete | Half of REWARD (157 of 321 rows) and of MONITOR (83 of 160) are mixes already in TRAIN at younger ages; cross-validation never tests that case. About 20% of REWARD and MONITOR rows are re-entries of another row (same age, recipe within 5 kg, same strength), so about 60 results count twice. | A seen mix scored with and without its younger results in training moves tree error by about 0.2 MPa. The double counting has not been measured. | counts [Certain], size [Likely] |
| 9 | Concrete | TRAIN row 34 has the same recipe and age as row 28 and a strength 33 MPa lower, below the same mix at 3 days: probably mis-entered. | CV MAE 3.07 to 3.01 MPa without it. | [Likely] |
| 10 | Water solubility | Salts and their parent acids or bases, hydrates and differently drawn structures are separate groups; 126 test rows have such a partner in training. AqSolDB's own merge left 278 stereo or charge variants, some with labels 2 log units apart. | 0.003 to 0.006 log units (under 1%). | [Certain] |
| 11 | Surfactants | The same surfactant ion with another counter-ion sits in different paper folds (19 groups for pCMC). | 0.003 log units for pCMC, 0.009 mN/m for surface tension. | [Certain] |
| 12 | Polymers | No duplicates at any level, including after canonicalising repeat units. Near-pure copolymers beside their homopolymer move CV by at most 0.9 K. | Negligible. | [Certain] |
| 13 | Insulators | No duplicate crosses a fold or the split (all twins share a formula group). | None. | [Certain] |

**A problem in how every family is scored, not in the data.** Several fixed fold assignments score better than the average over
shuffled assignments of the same groups: electrolytes 1.52 against 1.72 +/- 0.07, concrete 3.07 against 3.31 +/- 0.15 MPa; surface
tension the other way, 4.74 against 4.56 mN/m. The spread from the fold assignment alone is as large as several of the effects above.
[Likely] Reporting the mean over several shuffled partitions would make every comparison steadier.

**Where nothing was found.** No exact duplicate rows in OBELiX, SURFPRO, AqSolDB (after its own merge), the polymer set or the concrete
sets; no crystal twin can cross a split, because every split assigns by formula or element set; no concrete mix splits across folds;
no surfactant label is derived from a solubility value.

## Provenance mismatches found

- Alloys: `domains/README.md` says Apache-2.0 (the GitHub repository's LICENSE, read 2026-11-28 per `docs/DATA_SOURCES.md`), while
  `research/data_sources.md` says the figshare record is CC BY 4.0 (second-hand). Both may be true of different copies; the MPEA CSV's
  hash is recorded nowhere in the repository.
- Crystals: `research/data_sources.md` gives 32,433 records each for Kv and Gv; training uses 31,897 and 29,766 after filtering.
- Corrosion: the README counts 240 reference numbers including the blank one; the file has 239.
- Surfactants: the `prepare_surfpro.py` docstring says 50 surface-tension rows use the Ref_CMC fallback; there are 43. 228 of 972
  surface-tension rows have no temperature and are filled with the median, which the README does not say.
- Solid electrolytes: the README's "no composition is split across folds" holds for composition strings, not for formulas (finding 3).
- Concrete: `lab/README.md` gives 48.6% of SELECT rows as mixes also in TRAIN, counting identical recipes; under the 5 kg rule it is
  49.9%.

## Proposed fixes, in order

One change per night, each with a decision row written before its effect is measured, so every effect can be seen on its own.

1. **Crystals, TBmBJ benchmark exclusion by reduced formula** (316 more rows out) or by chemical system (455), before any score
   against measured gaps is reported. The task retrains from scratch (it holds 3 seeds). **Done 2026-12-01 by chemical system (DEC-026).**
2. **Crystals, a modulus floor**: drop Kv and Gv below 1 GPa and the placeholder Heuslers, then re-measure. Both moduli retrain from
   scratch and lose their grown seeds (5 each), so this should go with the planned change of the task key to training fields only.
3. **Electrolytes, censored rows**: keep a censored flag on the 37 rows and score them as censored; the training value (-15, -10, or
   left out) is a choice to test, not assume. Then the reduced-formula grouping, which re-bases the comparison in the nightly report. **Censored rows done 2026-12-02 (DEC-033): trained at -10, the bound; scored on the measured rows. The reduced-formula grouping
   is still to do.**
4. **Alloys**: group by clusters of formulas within 0.01 to 0.02 and drop hardness measured above 30 C. Check the suspect reference
   against its paper before removing it.
5. **Corrosion**: group by connected components of references that share a copied row. **Done 2026-12-03 (DEC-035): 207 references became 191 groups; tree error +0.009 to +0.022 log10 units.**
6. **Concrete**: report REWARD and MONITOR error separately for seen and unseen mixes, weight re-entered rows by 1/multiplicity when
   scoring, and flag TRAIN row 34. Under the sealed-data protocol, each of these needs the person's go-ahead.
7. **Everywhere**: the mean over several shuffled fold partitions beside the fixed one.

Water solubility, surfactants, polymers and insulators need no change for leakage.
