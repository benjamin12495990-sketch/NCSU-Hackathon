# Leeds/Victrex poly(aryl ether ketone) glass transitions (added training rows, DEC-029)

- Source: Brierley-Croft, Olmsted, Hine, Mandle, Chaplin, Grasmeder and Mattsson, "Polymer Informatics Method for Fast and Accurate
  Prediction of the Glass Transition Temperature from Chemical Structure", *Macromolecules* (2025), https://doi.org/10.1021/acs.macromol.5c00178.
- Data: https://doi.org/10.5518/1596 (University of Leeds research data record 1431). Licence CC BY 4.0 on the record and on each file
  (read 2026-12-01); copyright 2025 University of Leeds. The data was collected from the literature and from Victrex R&D.
- `brierley_croft_2025_Data_sheet.csv`: the `Data` sheet of the record's `Supporting_data_file.xlsx`, written out unchanged (146 polymers:
  77 homopolymers, 69 copolymers; Tg in kelvin, the average of up to two references; repeat units as SMILES with two polymerisation
  points). The full workbook (3.3 MB, descriptor sheets and figure data) is not kept here; its SHA-256 is below.
- `Data_references.pdf` and `README_Croft_2025.txt`: the record's own files, unchanged.
- `../paek_added.json` is what `../../../select_paek.py` keeps (129 rows) with their model inputs; `--check` confirms the file is what
  the rule makes. The pipeline adds these rows to TRAINING only (`gpu/data.py`, `load_polymers`).

| File | SHA-256 |
| --- | --- |
| Supporting_data_file.xlsx (record file, not kept) | `e7da2dc6231970a8297586d706e47bbdcdf926fa20252ab2d4876c08abce049c` |
| brierley_croft_2025_Data_sheet.csv | `8318cc6e898861e62f0529b25a7c86b4015b055eac52fce67adadb76dc2ae217` |
| Data_references.pdf | `db4c0918dfe77c53506eb542b2c237c49dff57a7cb0678e6389e2c619365da07` |
| README_Croft_2025.txt | `329f2e6203bdc9cf6f44107c9e50f51f6cfa9f17ef04e5662a4dc0116c3f58af` |
