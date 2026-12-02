# Current Materials Project dielectric records (read 2026-12-02; acquired, NOT trained on: DEC-032)

- Source: the Materials Project dielectric collection, read with a personal API key through `api.materialsproject.org`
  (`/materials/dielectric/`, API version 0.88.3, all 7,332 records, 2026-12-02 08:04 UTC). Values are DFPT-CALCULATED, the method of
  Petousis et al. 2017 that made `dielectric_table.csv`; on the 1,035 of our 1,056 rows that match a record by reduced formula, space
  group and number of sites, the median difference in log10 e_total is 0.0001 and the cell volumes are identical.
- Licence: Materials Project data, CC BY 4.0 [Likely]. The records carry no licence tag (`builder_meta.license` is empty on all 7,332),
  and none is in the GNoME batch, the only data the Materials Project documentation gives other, non-commercial terms
  (docs.materialsproject.org, "Access-controlled Data", read 2026-12-02). The terms page itself (materialsproject.org/about/terms) refuses
  automated readers; confirm it in a browser before any commercial use. Cite: A. Jain et al., APL Materials 1, 011002 (2013),
  https://doi.org/10.1063/1.4812323, and Petousis et al., Scientific Data 4, 160134 (2017), https://doi.org/10.1038/sdata.2016.134.
- `mp_dielectric_2026-12-02.csv`: one row per record with `material_id` (the new identifier format, e.g. `mp-aaaaaaqz`), `formula`
  (the cell's integer composition), `nsites`, `space_group`, `volume`, `e_total`, `e_ionic`, `e_electronic`, `n`, `last_updated`,
  written from the API's JSON without rounding.
- `mp_added.json` is what `../../select_mp.py` keeps (5,697 records in 5,145 reduced formulas), with their model inputs. The loader
  adds them only when asked (`gpu/data.py`, `load_insulators(extra=True)`); the nightly does not, because the merge failed its test.

| File | SHA-256 |
| --- | --- |
| API pages combined (not kept) | `0aaae5a19a1ca04ff6b2f5db58a713982d796c122aa2e1de05ec9194800b7ef4` |
| mp_dielectric_2026-12-02.csv | `5fa31b53debe00b2fb5084fea5a784078bed154bea816dd788be583225692316` |
