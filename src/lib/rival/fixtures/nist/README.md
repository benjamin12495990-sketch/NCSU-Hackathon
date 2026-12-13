# NIST StRD nonlinear-regression reference datasets (17 of the 27)

These files are test fixtures for the fitter in `src/lib/rival/fit.js` (`fit.test.mjs`). Each holds measured or generated data,
a model, two starting points, and NIST's certified parameter values, standard deviations and residual sum of squares.

- **Source:** NIST/ITL Statistical Reference Datasets (StRD), Nonlinear Regression,
  https://www.itl.nist.gov/div898/strd/nls/nls_main.shtml. Each file names its own original reference in its header.
- **This copy:** taken unchanged on 2026-12-12 from the `NIST_STRD/` folder of the lmfit 1.3.4 source distribution on PyPI
  (lmfit is BSD-3-Clause), because this session's network settings did not allow the NIST host. The files were not compared
  with NIST's own copies.
- **Licence:** recorded, not read. The files are a work of a US government agency (NIST) and carry no licence text of their own.
  NIST's page was not opened in this session.
- `Misra1a.dat` and `DanWood.dat` are also the page's two real example datasets (`src/lib/rival/examples.js`).
