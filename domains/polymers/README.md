# Carbon-based polymers

**Since 2026-12-02 the nightly pipeline also trains on 129 PAEK rows from Brierley-Croft et al. 2025 (CC BY 4.0), added to the
training side only (DEC-029, `select_paek.py`, `work/data/paek/README.md`). The site's browser network does not use them.**

> **Status: one property is live: glass-transition temperature Tg, measured values (source file
> experimental_dataset.csv). Source confirmed 2026-11-27: the file is byte-identical (same MD5) to
> experimental_dataset.csv in Zenodo record 10.5281/zenodo.19242815 (Bhati, Afzal, Chew, Browning and Halls,
> Schrodinger, 2026), licensed CC BY 4.0; see `../../research/references/polymers.md`.** `prepare.py` and `nn_generic.js` here
> are the agent's files, copied byte-identical; the numbers are in `public/model/polymers/family.json`.
> Sources were not checked again through MCPs. The rest of this page is the original plan.

Propose new polymer formulations that hit a target property, ranked by cost and recyclability.

## 1. The expensive outcome
Synthesising and characterising a new polymer takes days to weeks (polymerisation, purification,
then DSC / tensile / TGA testing). Predictable targets:
- **Glass transition temperature (Tg)** — the classic polymer-informatics regression task.
- **Tensile strength / modulus**, **thermal stability** (decomposition onset).

## 2. Dataset (confirm current access via the research MCPs)
Candidate public sources — verify licence and fields before use:
- **PoLyInfo** (NIMS) — measured polymer properties.
- **Polymer Genome** / Ramprasad-group datasets — Tg and other properties with structure.
- Property datasets collected in polymer-informatics review papers (find via OpenAlex).
Featurise from monomer structure (fingerprints / descriptors) plus processing where available.

## 3. Candidate space
Perturb known polymers: swap monomers, vary comonomer ratios and chain length, stay inside the
descriptor ranges the dataset actually covers.

## 4. Models
Reuse `train/train.py` (trees) or `pipeline/train_nn.py` (neural net): an expected-value model plus
a calibrated cautious bound. **Split by polymer family**, not by row, to avoid leakage.

## 5. Cost objective
Synthesis cost, embodied CO2 of the monomers, and **recyclability** (prefer thermoplastics /
depolymerisable backbones). Every non-learned factor cited in
`../../research/references/polymers.md`.

## 6. Neighbour check
Flag a candidate only when its nearest measured polymers agree with the prediction.

---
**Ground rules:** predictions labelled as predictions; every non-learned number cited; chemistry &
materials only, never biology. See `../../docs/AGENTS.md`.
