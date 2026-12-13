# Data inside the app, and how to credit it

The built app carries values from the public datasets below (measured results, calculated values and the models trained on them).
Anyone who passes the app on, or shows its numbers, must credit these sources as their licences ask. This file travels inside the
portable folder (`scripts/package_local.py`).

"Checked" says how the project knows the licence: **read** means someone on the project opened the source's own licence page or file
on that date; **recorded** means the licence was written down when the family was trained and has not been read again since.

| In the app | Dataset and how to cite it | Licence | Checked |
| --- | --- | --- | --- |
| Concrete: tested mixes, both strength models | I-Cheng Yeh, *Concrete Compressive Strength*, UCI Machine Learning Repository (1998), https://doi.org/10.24432/C5PK67 | CC BY 4.0 | read 2026-11-28 (UCI page) |
| Alloys: hardness rows and models | Borg et al., "Expanded dataset of mechanical properties and observed phases of multi-principal element alloys", *Scientific Data* 7, 430 (2020); https://github.com/CitrineInformatics/MPEA_dataset | Apache License 2.0 | read 2026-11-28 (the repository's LICENSE file) |
| Alloys: extra training rows, titanium alloys (not in the browser model) | Salvador, Zornio, Miyazaki, Sato, Silva, Lopes, Caram and Toledo, dax-ti, Zenodo (2022), https://doi.org/10.5281/zenodo.6089749 | CC BY 4.0 | read 2026-12-02 (Zenodo API) |
| Polymers: glass-transition rows and models | Bhati, Afzal, Chew, Browning and Halls (Schrödinger), Zenodo (2026), https://doi.org/10.5281/zenodo.19242815, file `experimental_dataset.csv` | CC BY 4.0 | read 2026-11-27 (Zenodo record, through Perplexity; the project's copy has the record's MD5) |
| Polymers: 3D chain segments on the copolymer designer's card (`public/model/polymers/conformers.json`: three repeat units of each monomer, computed, not measured) | built from the repeat-unit SMILES of the Bhati et al. file above with RDKit 2026.09.2 (ETKDGv3 embedding, MMFF94 or UFF force field), https://www.rdkit.org | CC BY 4.0, as the SMILES it is built from; RDKit is BSD-3-Clause | read 2026-12-05 (the installed RDKit's licence file); written by `domains/polymers/export_conformers.py`; not trained on, and the network does not use it |
| Polymers: extra training rows (not in the browser model) | Brierley-Croft, Olmsted, Hine, Mandle, Chaplin, Grasmeder and Mattsson, *Macromolecules* (2025), https://doi.org/10.1021/acs.macromol.5c00178; data https://doi.org/10.5518/1596 (University of Leeds) | CC BY 4.0 | read 2026-12-01 (the record and its files) |
| Polymers: extra homopolymer training rows (not in the browser model) | Kunchapu and Jablonka, PolyMetriX curated Tg, Zenodo (2025), https://doi.org/10.5281/zenodo.15210035, its rows not from GREA only | CC BY 4.0 | read 2026-12-02 (Zenodo API) |
| Polymers: extra homopolymer training rows (not in the browser model) | Wang et al., OpenPoly benchmark (2025), https://github.com/WangGroupFDU/Openpoly_benchmark (commit ccaa669) | MIT | read 2026-12-02 (the repository's LICENSE file, kept as `domains/polymers/work/data/homopolymers/OPENPOLY_LICENSE.txt`) |
| Insulators: dielectric constants (DFT-calculated) | Petousis et al., https://doi.org/10.18126/racd-go9m (Foundry-ML `dielectric_constant_v1-1`) | CC BY 4.0 | recorded (`domains/README.md`) |
| Insulators: acquired, NOT trained on (DEC-032) | Materials Project dielectric collection via api.materialsproject.org, read 2026-12-02; cite Jain et al. 2013, https://doi.org/10.1063/1.4812323, and Petousis et al. 2017 | CC BY 4.0, https://creativecommons.org/licenses/by/4.0/ (the Materials Project Terms of Use; data derived from GNoME is CC BY-NC 4.0 and is not used). The terms also ask anyone re-packaging and publicly redistributing Materials Project data to contact them for guidance on acknowledgements first: see the open item below | read 2026-12-05 (the Terms of Use text, copied from the website by a team member, since the page refuses automated readers) |
| Insulators: the designer's check (`public/model/insulators/compounds.json`, 3,452 of the 7,332 records: 2-3 elements from the page's table, no H, formula not among the 1,056) | the same Materials Project read, 2026-12-02 | CC BY 4.0, as above | the page credits the source, links the licence and lists the changes; so does the file's `about`; written by `domains/insulators/export_design.py`; not trained on |
| Insulators: is a candidate already known? (`public/model/insulators/mp_known.json`: for the 2,486 candidate formulas, the 1,011 Materials Project lists, reduced to counts, ICSD matches, the lowest energy above the hull and its band gap) | Materials Project summary API (`materials/summary`, deprecated records excluded), read 2026-12-05; cite Jain et al. 2013 | CC BY 4.0, as above; records not licensed BY-C are left out (none were returned) | the page credits the source, links the licence and lists the changes; written by `domains/insulators/export_known.mjs`; not trained on |
| Insulators: crystal structures in the designer's 3D view (`public/model/insulators/structures/s0.json` to `s7.json`: 696 of the 726 parents a candidate can come from; 23 ids are no longer in Materials Project and 7 have a different number of sites now, so they are left out) | Materials Project summary API (`materials/summary`, field `structure`), database version 2026.09.28, read 2026-12-05; cite Jain et al. 2013 | CC BY 4.0, as above; only records licensed BY-C are kept (all returned were) | the card credits the source with each structure's id; the files' `about` gives the licence link and the changes (fields kept, rounding; the page swaps the element and scales the cell); written by `scripts/export_insulator_structures.mjs`; not trained on |
| Insulators: one-off crystal-network experiment (`gpu/structure/train_dielectric.py`; not in the browser model, not shipped) | the same Materials Project dielectric read, 2026-12-02, with each record's structure from its own dielectric calculation (`materials/dielectric` field `origins`, then `materials/tasks` field `output.structure`), read 2026-12-05 through the API by `gpu/structure/fetch_mp_dielectric.py`; cite Jain et al. 2013 and Petousis et al. 2017 | CC BY 4.0, as above; a record tagged with any licence other than BY-C would be left out (none were: the dielectric records carry no tag) | trained on (a change from DEC-032, which kept these records out of the browser model; that decision still holds); structures and models stay in `gpu/data_cache/` and `gpu/runs/`, which git ignores, so nothing is redistributed |
| Water solubility: held-out rows | AqSolDB: Sorkun, Khetan and Er, *Scientific Data* 6, 143 (2019) | CC0 | recorded (`domains/chemistry/work/data/README.md`) |
| Surfactants: finder table and held-out rows | SURFPRO, Zenodo record 15861809 | CC BY 4.0 | recorded (`domains/cleaning/work/data/README.md`) |
| Solid electrolytes: designer records and held-out rows | OBELiX: Therrien et al., https://doi.org/10.1039/D5DD00441A; https://github.com/NRC-Mila/OBELiX | CC BY 4.0 | recorded (`domains/electrolytes/work/data/LICENSE.txt`); the repository page read 2026-11-27 through Perplexity |
| Solid electrolytes: crystal structures in the designer's 3D view (`public/model/electrolytes/structures.json`, 316 of the 321 CIFs) | OBELiX CIFs, same source | CC BY 4.0 | the page credits OBELiX and the record id under every structure; written by `domains/electrolytes/export_structures.py` |
| Solid electrolytes: extra designer records and training rows | McHaffie, Laskowski, Iton, Bienz and See, *Experimental Li-Ion Conductivity and Crystal Structure Database and Predictions*, Caltech Data (2025), https://doi.org/10.22002/23mvv-6gk43 | CC0 1.0 | read 2026-11-28 (the record, through the repository's API) |
| Corrosion: designer records and held-out rows | NIST CORR-DATA (NIST Standard Reference Data) | NIST Open Data terms | recorded (`domains/corrosives/work/data/README.md`) |
| Rival explanations: two example datasets on the page (Misra1a to Misra1d, DanWood) and 17 test files (`src/lib/rival/fixtures/nist/`, read by tests only) | NIST Statistical Reference Datasets, nonlinear regression, https://www.itl.nist.gov/div898/strd/nls/nls_main.shtml; copied from the source distribution of lmfit 1.3.4 (PyPI), which ships them unchanged | NIST: not read (www.itl.nist.gov is blocked from the session). lmfit: BSD 3-Clause | recorded 2026-12-12 (`src/lib/rival/fixtures/nist/README.md`); the NIST terms still need a person to read them |
| Rival explanations: copolymer example (10 rows, methyl acrylate / methyl methacrylate) | the Bhati et al. polymers file above, rows MA/MMA of `experimental_dataset.csv`; that file reports them as from Penzel, Rieger and Schneider, *Polymer* 38:325 (1997) | CC BY 4.0 | the page credits both under the example; the 1997 paper was not opened |
| Crystals: held-out crystals, unit cells (DFT-calculated) | JARVIS-DFT `dft_3d` (2025-09-24), Choudhary et al., figshare https://doi.org/10.6084/m9.figshare.6815699 | CC BY 4.0 | recorded (the download's provenance file) |

Also in the app, and not datasets:

- **CO2 factors and densities** for concrete ingredients: single literature values, each cited in `research/references/concrete.md`
  and shown in the app.
- **Oxide analyses** of cement, slag and fly ash, used for the estimated paste formula under each mix name; each value carries an
  evidence label in the app (`public/model/oxides.json`).
- **Research-stage "frontier" materials**: eight entries, each with one headline number read from the abstract of the linked paper;
  the readiness rating is the project's judgment, not a sourced value (`public/model/frontier.json`).
- **Exposure limits** (ACI 318 classes) as reported by secondary sources, and the **materials shortlist**, a reference table compiled
  by AI research agents. The app labels both; most shortlist values are typical figures that were not individually checked.

File paths in this document are in the project's repository. The portable folder carries this file but not the files it points to.

## Open item: Materials Project redistribution

The Materials Project Terms of Use license its data under CC BY 4.0, and add: contact them for guidance about appropriate
acknowledgements before re-packaging and publicly re-distributing Materials Project data. This repository is public and ships files
derived from it (`domains/insulators/work/data/` holds the raw dielectric read; `compounds.json` and `mp_known.json` hold reduced
versions; `structures/` holds the designer's parent crystal structures). Credit, the licence link and the list of changes are in place; the contact has not been made yet. Until it is, keep the
attribution as it is and do not add more Materials Project data than the pages need. The terms also forbid sharing an API key among
users or in public: the key is never written into this repository (`export_known.mjs` reads it from `MP_API_KEY` and passes it to curl
on standard input).

## What this does not cover

- **The app's own code has no licence stated.** Until the project's owners choose one, nobody outside the team has permission to copy
  or sell it. That is a decision for the people who wrote it, together (`docs/PRODUCT_AND_COMPANY_ROADMAP.md`, step 1).
- **A model trained on a dataset inherits that dataset's terms.** All sources above allow commercial use with credit. Sources that do
  not (non-commercial licences, or terms that forbid redistribution, such as PoLyInfo's) are listed in `research/data_sources.md` and
  must stay out of anything that is sold or handed on.
- **Recorded is not read.** Before a release that leaves the team, each "recorded" row above should be read again at its source.
