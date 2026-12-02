# PolyMetriX (non-PoLyInfo rows) and OpenPoly homopolymer glass transitions (added training rows, DEC-030)

Two trimmed copies, read 2026-12-02. `../../../select_homopolymers.py` chooses from them by its stated rule and writes
`../homopolymers_added.json` (382 rows with their model inputs); `--check` confirms that file is what the rule makes. The pipeline adds
the rows to TRAINING only (`gpu/data.py`, `load_polymers`).

## polymetrix_nongrea_tg.csv

- Source: Kunchapu and Jablonka, PolyMetriX curated glass-transition temperatures, Zenodo record 15210035,
  https://doi.org/10.5281/zenodo.15210035, file `LAMALAB_CURATED_Tg_structured_polymerclass.csv`. Licence CC BY 4.0 on the record
  (read 2026-12-02 through the Zenodo API).
- Kept here: the 197 rows whose `meta.source` is not `GREA` (Qiu 152, Xie 21, Schrodinger 15, Nguyen 7, Uchicago 2), with the columns
  `PSMILES`, `labels.Exp_Tg(K)`, `meta.source`, `meta.reliability`, `meta.num_of_points`, `meta.std`, `meta.tg_values`,
  `meta.polymer_class`, unchanged. The 7,170 GREA rows are NOT kept: they trace to PoLyInfo (NIMS), whose terms forbid redistribution
  without written permission, and the GREA README says its Tg data were withdrawn at NIMS's request (`research/data_sources.md`).
- Their original papers were not traced row by row: `meta.source` names the compilation each row came from.

## openpoly_tg.csv

- Source: OpenPoly benchmark, Wang et al. 2025, https://github.com/WangGroupFDU/Openpoly_benchmark at commit `ccaa669`, file
  `data/final_polymer_properties_fromliterature.csv`. MIT licence; its text is kept beside this file as `OPENPOLY_LICENSE.txt`, as the
  licence requires.
- Kept here: the 443 of 741 rows that have a `Tg (K)` value, with the columns `Name`, `PSMILES`, `Tg (K)`, unchanged. Each value is the
  source's mean over the literature reports it found (58,755 Tg reports in all, by its own count file), not one measurement. Several
  names can be one structure; the selection averages them.
- On the 81 structures we already have, OpenPoly's values differ from ours by a median of 7.2 K and by more than 20 K for 21 of them,
  so treat these rows as noisier than single cited measurements.

| File | SHA-256 |
| --- | --- |
| LAMALAB_CURATED_Tg_structured_polymerclass.csv (record file, not kept) | `b3b7e08a77a5739b55b8b70bba9ae78c5173c8658174f4732d30b6ea5b0a1079` |
| polymetrix_nongrea_tg.csv | `073b905d06ab6b076cf8b89097844d24188aba046c592099c614b3c09fc349d3` |
| final_polymer_properties_fromliterature.csv (repository file, not kept) | `8de5baf76f79610fe9173e63c65b824714aeb8445f9d670e1767956ea9db5eb3` |
| openpoly_tg.csv | `1b9457930cded6a5d9a7fd3239e20fbf1825b3b57c66334ab002258f7c6df41d` |
