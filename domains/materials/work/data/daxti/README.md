# dax-ti: titanium-alloy mechanical properties (added training rows, DEC-031)

- Source: Salvador, Zornio, Miyazaki, Sato, Silva, Lopes, Caram and Toledo, "A compilation of experimental data on the mechanical
  properties and microstructural features of Ti-alloys", Zenodo record 6089749, version static-0.1.0,
  https://doi.org/10.5281/zenodo.6089749. Licence CC BY 4.0 on the record (read 2026-12-02 through the Zenodo API).
- `dax-ti-static.csv` and `table1-static.md` (the column dictionary): the record's own files, unchanged. The record's `utils.py` is
  not kept.
- 283 rows from 47 papers with hardness; 152 have a Vickers hardness. Compositions are atomic fractions (`formula`). Processing
  `condition`: ST-WQ, ST-AC, ST-FC (solution treated, then water-quenched, air-cooled or furnace-cooled), PM (powder metallurgy),
  As-cast.
- `../../../select_daxti.py` keeps 151 rows (one paper also in MPEA is dropped) and writes `../daxti_added.json` with their model
  inputs; `--check` confirms the file is what the rule makes. The pipeline adds these rows to TRAINING only (`gpu/data.py`,
  `load_alloys`). The mapping of conditions onto the family's processing inputs (ST-* to ANNEAL) is a recorded judgement, not a
  fact of the data.

| File | SHA-256 |
| --- | --- |
| dax-ti-static.csv | `297da7f6843c8acf8e3956d722d606d32b65cc52113ba33b217afd37a65b8f21` |
| table1-static.md | `7068c697d699c9472866bbcfab789608298955493c9a25e4f264fbc118bf634a` |
