# gpu/: local GPU training kit (RTX 50-series laptop GPU)

> First measured on an NVIDIA GeForce RTX 5070 Laptop GPU (8 GB, driver 592.19), not the RTX 5080 named in the
> earlier project snapshot. Results and hardware are in `reference_gpu/`. Everything here works on any
> CUDA GPU that your PyTorch build supports.

This folder is a PyTorch training path for the project. It does not replace anything: the JavaScript
trainers, splits and results stay the reference. It was built and tested **on CPU only** (no GPU on the
build machine). CUDA is a device switch (`--device cuda`). The first CUDA run on the laptop is also the
first time this code meets a GPU, so run the checks below in order.

| File | What it does |
| --- | --- |
| `check_env.py` | Python, PyTorch, CUDA and cuDNN versions, the GPU name, compute capability and memory, the driver from `nvidia-smi`, whether the build has the GPU's `sm_` code, and a timed matmul. Writes one JSON and refuses to overwrite it. |
| `profile_batched_mlp.py` | Throughput of banks of K independent MLPs trained together. Uses synthetic data shaped like the chemistry family (8,000 x 17, 17-96-48-1). Reports model-rows/second, wall time and peak memory, and refuses to overwrite `--output`. It measures speed only and is not a model result. |
| `bank.py` | `MlpBank`: K networks trained in one set of batched matmuls (`torch.baddbmm`). Each member has its own weights, Adam state, lr, decay, loss, seed and row order. |
| `data.py` | Family loaders that read only repo files, through a guard (below). Each returns X, y, groups, a fixed split and/or grouped CV folds, the SHA-256 of the arrays and the SHA-256 of each source file. |
| `train_tabular.py` | Mirror of `src/lib/nnFamily.js` (hidden, epochs, batch, lr with linear decay to 10%, L2 decay, squared or Huber loss, inputClip, clampOutput, logTarget, standardisation on training rows only). Trains seed replicas and/or a grid of configurations at the same time. |
| `structure/` | The first structure-aware workload: JARVIS-DFT download (`fetch_jarvis.py`), periodic neighbour graphs (`graph.py`), a CGCNN in plain PyTorch (`model.py`), and the bulk-modulus trainer (`train_structure.py`). |
| `grids/` | Example configuration grids for `train_tabular.py --grid`. |
| `laptop_suite.py` | Runs the whole first-day sequence below and gathers the JSONs to share, with a comparison against `reference_cpu/`. |
| `run_pipeline.py`, `run_overnight.ps1` | **The unattended pipeline (section 5).** One command trains every model family, runs strong CPU baselines beside it, survives crashes and reboots, and writes `REPORT.md` + `share.zip`. Start here if you do not want to run the steps by hand. |
| `structure/features.py`, `structure/element_table.json` | Hand-built features for the strongest tree baseline: element-property statistics plus neighbour-geometry statistics (checked against rocksalt NaCl in `tests/test_features.py`). The element table was generated once from the `mendeleev` library (`make_element_table.py`) and is committed. |
| `pipeline/evolve.py` | Generations of crystal networks (sections 6, 7). |
| `pipeline/nightly.py`, `recipes.json`, `schedule_nightly.ps1` | The nightly run (section 8): retrains what changed, keeps a registry of current models. `recipes.json` is the committed list of what to train and which model is recommended. |
| `structure/element_split.json` | The fixed leave-out-elements split (made by `make_element_split.py`). |
| `pipeline/` | Its parts: `orchestrator.py` (job runner, resume, thermal guard), `plan.py` (what runs), `analyze.py` (cross-fitted comparisons), `report.py`. `baselines_tabular.py` (next to this file) is the tuned tree/linear baseline for each table-based family. |
| `tests/smoke.py` | CPU end-to-end test of every piece on tiny settings: `python -m gpu.tests.smoke`. `tests/test_guard.py` tests the sealed-data guard on its own. |
| `reference_cpu/` | Compact CPU results from the build machine, to compare the laptop against. |

Local outputs go to `gpu/runs/` and downloads to `gpu/data_cache/`. Both are gitignored. Each run writes
to a new folder and never overwrites an earlier one.

## Rules this kit keeps

- **Sealed data.** `data.py` refuses `lab/vault/`. It also refuses the full concrete files that hold the
  opened far-future rows: `public/model/nn_data.json`, `known.json`, `test_points.json`, `parity.json`
  and `train/data/concrete.csv`. Symlinks and `..` paths are refused too. Concrete is read only from
  `lab/data/train.json`, `reward.json` and `monitor.json`. The smoke test checks all of this. Because those
  rows already informed project decisions, every concrete score is exploratory (`lab/README.md`).
- **Grouped evaluation.** Each family is scored by grouped K-fold CV on its training rows. Alloys and
  insulators use the agents' own fold files; the other families use the same group ids. The electrolyte
  loader reads only the OBELiX training partition (`train_idx.csv`). Its groups are connected components of
  rows that share a Composition string or a DOI token. This is the rule of `domains/electrolytes/work/baseline.py`,
  and it gives the same 124 groups and 5 folds. The fixed test splits (`--mode fixed`) were already scored once by
  the family agents, so new numbers on them are exploratory.
- **No exact parity with JavaScript.** The PyTorch trainer uses different random streams and float32 by
  default (`--dtype float64` is available), and it sums in a different order. Compare metrics, not
  predictions. Within PyTorch, an interrupted run that resumes gives the same predictions bit for bit as an
  uninterrupted run on the same device (the smoke test checks this). CPU and CUDA will differ slightly.
- **Computed labels stay labelled.** Insulator and JARVIS targets are DFT-calculated, not measured.

## 1. Set up the laptop

PyTorch is not in `requirements.txt`. Install it from the official selector,
<https://pytorch.org/get-started/locally/>: choose Stable, your OS, Pip, Python, and the newest CUDA
build, then run the command it prints.

> **From the project snapshot (verify on the selector):** RTX 50-series GPUs (5070, 5080 and so on) are
> Blackwell, compute capability 12.0. It needs a PyTorch build that includes `sm_120`. Use CUDA 13.0+ wheels and, on Windows, NVIDIA
> driver 580.88 or later. The snapshot says PyTorch 2.15 ships CUDA 13.2 wheels by default and 13.4
> alongside them. `check_env.py` prints `sm in build: True/False` for the actual GPU.

Use Python 3.10 to 3.13. The kit was tested here on Python 3.13 with `torch 2.15.0+cu132` from PyPI,
running on CPU. The CPU-only index (`--index-url https://download.pytorch.org/whl/cpu`) was blocked by this
machine's network proxy. On Windows, peak CPU memory is not reported (`null`), because Python has no
`resource` module there. CUDA memory is always reported.

### Windows (PowerShell), from the repository root

```powershell
nvidia-smi                                   # driver version; the GPU should be listed
py -3.12 -m venv .venv-gpu
# if activation is blocked: Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv-gpu\Scripts\Activate.ps1
python -m pip install --upgrade pip
# paste the selector's command here; it looks like (cu130 is an example; use what the selector shows):
#   pip3 install torch --index-url https://download.pytorch.org/whl/cu130
pip install -r gpu\requirements.txt
python -c "import torch; print(torch.__version__, torch.version.cuda, torch.cuda.is_available(), torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'no CUDA device')"
```

### Linux, from the repository root

```bash
nvidia-smi
python3 -m venv .venv-gpu
source .venv-gpu/bin/activate
python -m pip install --upgrade pip
# paste the selector's command; on Linux the default PyPI wheel (pip install torch) is already a CUDA build
pip install -r gpu/requirements.txt
python -c "import torch; print(torch.__version__, torch.version.cuda, torch.cuda.is_available())"
```

Write down the exact install command, the driver version and the torch version. `check_env` records them.

## 2. Check, profile, then train

**One command for the first day:** `python -m gpu.laptop_suite --device cuda --label laptop` runs every step
below in order: smoke test, environment checks, profiles, all six tabular families, a 32-seed bank, the
JARVIS download and the 3,000-record structure run, on CUDA and, for comparison, on CPU. Each step's log
goes to `gpu/runs/<UTC time>_suite_laptop/`. The compact JSONs and a `summary.json` that compares them with
`reference_cpu/` go to its `share/` subfolder. Add `--full-structure` for the full JARVIS run. The steps one
by one:

Commands use `/`. PowerShell accepts that in these arguments. `--threads N` caps PyTorch's CPU threads. Every `--output` and run folder must be new;
use a new name for each run. Keep the laptop plugged in. During CUDA runs, watch temperature and power
in a second terminal with `nvidia-smi -l 2`.

```bash
python -m gpu.tests.smoke                                        # CPU, about 15 s; must end "10/10 passed"
python -m gpu.check_env --device cuda --output gpu/runs/env/laptop_cuda.json
python -m gpu.check_env --device cpu  --output gpu/runs/env/laptop_cpu.json

python -m gpu.profile_batched_mlp --device cpu  --counts 1,5,32,128 --epochs 10 --output gpu/runs/profile/laptop_cpu.json
python -m gpu.profile_batched_mlp --device cuda --counts 1,5,32,128 --epochs 10 --output gpu/runs/profile/laptop_cuda.json
python -m gpu.profile_batched_mlp --device cuda --counts 1,5,32,128,512 --epochs 10 --output gpu/runs/profile/laptop_cuda_warm.json
```

Repeat each profile once the laptop is warm. Compare **model-rows/second** at each K, not the wall time of
one network: one small tabular network underuses a GPU, and a bank of 32 to 512 networks shows whether
training candidates together is worth it. Here on 2 CPU threads, a bank of 128 gave 9.1x the throughput
of one network (`reference_cpu/profile_cpu.json`).

### Tabular families

```bash
# the family agent's settings, 5 seeds, grouped CV; prints the JavaScript reference numbers beside the new ones
python -m gpu.train_tabular --family alloys       --mode cv --device cuda --compare-reference
python -m gpu.train_tabular --family electrolytes --mode cv --device cuda --compare-reference
python -m gpu.train_tabular --family chemistry    --mode cv --device cuda --compare-reference   # runs prepare.py once into gpu/data_cache/
python -m gpu.train_tabular --family insulators   --mode cv --device cuda --compare-reference
python -m gpu.train_tabular --family polymers     --mode cv --device cuda --compare-reference
python -m gpu.train_tabular --family concrete     --mode fixed --device cuda --compare-reference # TRAIN -> REWARD, MONITOR

# the same alloy run on CPU, to compare like with like
python -m gpu.train_tabular --family alloys --mode cv --device cpu --tag laptop_cpu

# a bank: 32 seed replicas, or a grid of configurations x seeds, trained together
python -m gpu.train_tabular --family alloys --members 32 --device cuda --tag seeds32
python -m gpu.train_tabular --family alloys --members 5 --device cuda --tag grid --grid gpu/grids/alloys_example.json
```

A grid is a JSON list of setting overrides; each entry is trained with every seed. Put it in a `.json` file,
as in `gpu/grids/alloys_example.json`. On Linux an inline `--grid '[{"decay":0.001},{"hidden":[64,32]}]'`
also works. Windows PowerShell 5.1 strips the inner double quotes from arguments passed to native programs,
so use a file there. Override any setting with `--set key=value`, for example `--set epochs=50`,
`--set hidden=[64,32]` or `--set loss=huber`. Members with the same layer sizes, epochs, batch and transforms
share one bank. Different layer sizes make separate banks, which still run in the same process.

**Checkpoints and resume.** Checkpoints are written every 25 epochs (`--checkpoint-every`) to
`<run>/ckpt/`. Each holds the weights, the Adam state, the epoch, every RNG state, the configuration and the
data hash. To continue a stopped run, repeat the exact command and add `--resume gpu/runs/<family>/<run>`.
The run is refused if the configuration or the data hash differs, and a finished run is never reopened.

### Structure model (JARVIS-DFT bulk modulus)

```bash
python -m gpu.structure.fetch_jarvis                  # prints the URL and Content-Length (46.2 MiB) and stops
python -m gpu.structure.fetch_jarvis --download       # gpu/data_cache/jarvis/ + provenance JSON (URL, size, SHA-256, date)
python -m gpu.structure.train_structure --device cpu  --limit 3000 --epochs 15 --neighbor-ties first --tag laptop_cpu_3000   # same as reference_cpu (original neighbour rule, section 9)
python -m gpu.structure.train_structure --device cuda --limit 3000 --epochs 15 --tag cuda_3000
python -m gpu.structure.train_structure --device cuda --epochs 100 --tag cuda_full                      # all 31,897 records
python -m gpu.structure.train_structure --device cuda --epochs 100 --batch 128 --amp --tag cuda_full_bf16 # optional
```

The expected SHA-256 of `jdft_3d-9-24-2025.json.zip` is
`f9e0a3309f0000d5de1ec9e49c93963109ea45e63f451103f8f6595d2eabf7f5` (48,447,610 bytes, downloaded
2026-11-21). If figshare has replaced the file, the hash will differ. Record the new hash, and do not
compare its numbers directly with `reference_cpu/`.

- Target: `log10(bulk_modulus_kv / GPa)`, the computed (OptB88vdW) Voigt bulk modulus. Of 93,902
  records, 61,469 have no value (`na`) and 536 are not positive. Both are dropped, leaving 31,897.
- Split: each **reduced formula** goes to train, val or test (80/10/10) by SHA-256, so no formula is on both
  sides. The split does not depend on file order or `--limit`. `split.json` in the run folder holds the list
  and its hash. This split is the kit's own, not the JARVIS leaderboard split.
- Baselines on the same split: the training mean, and ridge regression on element fractions (alpha chosen
  on val). The val set picks the best epoch. The test set is scored once at the end.
- Graphs (8 A cutoff, 12 neighbours; from 2026-11-26 every neighbour tied with the 12th is kept too, see section 9) are built once per subset and cached in `gpu/data_cache/jarvis/graphs/`.
  All 31,897 took 20.6 s here. Loading the 254 MB JSON takes about 6 s and 1.2 GB of RAM.
- Checkpoints are written after every epoch (`<run>/ckpt/last.pt`). Resume with `--resume <run>` on the
  same command. On CPU a resumed run matches an uninterrupted one exactly. On CUDA, `index_add_` uses atomic
  adds, so the two runs agree only to within rounding.

## 3. Record and share results

For every run, keep:

1. **The JSON outputs.** `check_env` and profiler JSONs, and `result.json` plus `run_config.json` from each
   `gpu/runs/<family>/<run>/` (and `split.json` for structure runs). They include the argv, the device,
   the dtype, the data SHA-256, the source-file hashes, timings and peak memory.
2. **The commit:** `git rev-parse HEAD` (also recorded in every JSON, with a dirty flag).
3. **The hardware:** laptop model, OS build, CPU, RAM, GPU, driver (`nvidia-smi`), power mode (plugged in,
   performance profile), and the exact PyTorch install command.

Copy the compact JSONs, not checkpoints or `predictions.npz`, into a new folder such as
`gpu/reference_gpu/`. Commit it on a branch together with a short note of the hardware and commands.
Do not commit `gpu/runs/` or `gpu/data_cache/`. Compare the laptop's numbers with `gpu/reference_cpu/`:

- Accuracy on the same command should agree within seed noise. CPU and CUDA are not bit-identical. The structure numbers in
  `reference_cpu/` were made with the original neighbour rule, so compare them with runs made with `--neighbor-ties first`
  (`gpu.laptop_suite` does this). Without the flag the run uses the fixed rule and different graphs (on CPU: test MAE 0.144 instead of 0.135).
- Speed: compare `train_seconds` and model-rows/s (tabular) or structures/s (structure).

## CPU reference numbers (build machine)

These are the files in `gpu/reference_cpu/`. They ran on 2 threads of a shared 4-CPU Linux container,
with Python 3.13 and torch 2.15.0+cu132 running on CPU, in float32.

| Run (command after `python -m gpu.`) | Result | Time |
| --- | --- | --- |
| `check_env --device cpu` | float32 matmul 2048: 0.40 TFLOP/s; float64 1024: 0.24 TFLOP/s | |
| `profile_batched_mlp --device cpu --counts 1,5,32,128 --epochs 3 --threads 2` (synthetic) | K=1: 72,910; K=5: 187,965; K=32: 408,336; K=128: 660,008 model-rows/s (9.1x K=1) | 0.33 / 0.64 / 1.88 / 4.65 s |
| `train_tabular --family alloys --mode cv` (agent's 3 grouped folds, 5 seeds) | ensemble MAE 77.71 HV, RMSE 107.6, R2 0.742; members 79.2 +- 2.9; train mean 173.8. JavaScript reference: ensemble 75.34 / 105.1 / 0.753 | 5.0 s |
| same with `--members 32` (one bank of 32 seeds) | ensemble MAE 76.78 HV, R2 0.747 | 10.2 s (6.4x the networks in 2.0x the time) |
| `train_tabular --family electrolytes --mode cv` (5 grouped folds, 5 seeds) | ensemble MAE 1.934 log10(S/cm), RMSE 2.815, R2 0.316; train mean 2.554. That is the same value, fold for fold, as the mean baseline in `domains/electrolytes/work/reproductions/obelix_group_cv.json` (on main), so the groups and folds match. Its ExtraTrees reaches 1.520, so this MLP is weaker than the trees | 19.4 s |
| `train_tabular --family insulators --mode cv` (agent's 3 folds, 5 seeds) | ensemble MAE 0.1168 log10, R2 0.604; train mean 0.207. JavaScript: single network 0.1176, ensemble 0.1175 | 7.2 s |
| `train_tabular --family polymers --mode cv` (GroupKFold 3, 5 seeds) | ensemble MAE 15.18 K, R2 0.926; train mean 65.7. JavaScript single network 15.1 (its folds recompute the Fox features, which these do not) | 11.4 s |
| `train_tabular --family chemistry --mode cv` (prepare.py folds, 5 seeds) | ensemble MAE 0.765 LogS, R2 0.778; members 0.793; train mean 1.884. JavaScript single seed 0.8025 | 13.7 s |
| `train_tabular --family concrete --mode fixed` (TRAIN -> REWARD; MONITOR) | REWARD ensemble MAE 13.33 MPa, MONITOR 12.35 MPa; train mean 14.99 / 15.80. Exploratory; the lab README's plain nn.js network scored 12.47 on SELECT, with other inputs | 1.8 s |
| `structure.train_structure --limit 3000 --epochs 15` (JARVIS bulk modulus, split 2,375 / 286 / 339; original neighbour rule, now `--neighbor-ties first`) | test MAE in log10(GPa): mean 0.320, ridge on element fractions 0.175 (R2 0.590), CGCNN 0.135 (R2 0.686; best val epoch 7) | 74.1 s training, 481 structures/s; graphs 2.0 s; peak RSS 1.9 GB (includes the 254 MB JSON) |

| `structure.train_structure --epochs 2` (all 31,897 records, split 25,432 / 3,174 / 3,291; original neighbour rule) | test MAE in log10(GPa): mean 0.324, ridge 0.171 (R2 0.520), CGCNN after 2 epochs 0.126 (R2 0.678) | 55 s per epoch, 459 structures/s; graphs 20.6 s; JSON load 6.5 s; peak RSS 1.9 GB |

A test MAE of 0.135 in log10 means a typical error of a factor of 10^0.135, about 1.36, against the DFT
value. On 3,000 records the CGCNN beats both baselines. On the full set, 2 epochs already beat both. The
full 100-epoch run (about 1.5 hours on this CPU) is the laptop's job.

## Not done here

- There was no GPU, so no CUDA run, no `sm_120` check and no GPU memory figures. The laptop run is the first.
- The PyTorch trainer has not been checked for parity against the JavaScript trainer beyond comparing
  metrics. Alloy CV MAE is 77.7 here and 75.3 in JavaScript.
- The structure model is a plain CGCNN with fixed hyperparameters (64 features, 3 convolutions, AdamW
  2e-3, 60 epochs by default). It has not been tuned, and it has no uncertainty estimate.


## 4. Is the crystal network better than trees?

The ridge baseline in `train_structure.py` is weak, so beating it proves little. `baseline_trees.py` trains tree models on
the same records, target and split (element fractions; and fractions plus volume per atom and atoms per cell), choosing
settings on validation rows only. `compare_structure.py` then does a paired bootstrap over whole formulas.

```
python -m gpu.structure.baseline_trees --threads 4 --output gpu/runs/structure/trees_laptop.json
python -m gpu.structure.predict_run --run gpu/runs/structure/<a finished run without predictions.npz> --device cuda
python -m gpu.structure.train_structure --device cuda --epochs 100 --seed 12 --tag seed12      # new runs save predictions.npz
python -m gpu.structure.train_structure --device cuda --epochs 100 --seed 13 --tag seed13
python -m gpu.structure.compare_structure --runs gpu/runs/structure/<run1> gpu/runs/structure/<run2> gpu/runs/structure/<run3> --trees gpu/runs/structure/trees_laptop_predictions.npz --output gpu/runs/structure/compare_laptop.json
```
(Each command is one line. On Windows use backslashes in paths.) A negative difference favours the network; the interval is
the 95% bootstrap range. "Not distinguishable" means the intervals include zero. Do not claim the network is better than
trees unless the interval lies below zero against the cell-feature tree baseline too.

### Crystal network on dielectric constants (one-off, 2026-12-05)

The insulator page's network sees 42 averaged numbers per compound and ties with trees (0.121 log10). A large dielectric constant comes
from soft lattice vibrations, which depend on the structure. So this asks whether the crystal network (`train_structure.py`, unchanged),
trained on the Materials Project dielectric records with their own structures, does clearly better.

```
python -m gpu.structure.fetch_mp_dielectric                                       # 7,332 structures, each from its own dielectric calculation; MP_API_KEY optional
python -m gpu.structure.train_dielectric --epochs 150 --threads 4 --device cpu    # about 1 hour on 4 CPU cores; --device cuda on the laptop
node scripts/dielectric_page_net.mjs gpu/runs/structure/<the run folder>          # the page's own network on the same records (several folders: seeds)
```

The split is by reduced formula (`gpu/structure/dielectric_holdout.json`, written by `scripts/dielectric_holdout.mjs`):
- test: every record whose formula is one of the page's 213 held-out compounds;
- backtest: every formula the insulator designer can propose, never trained on;
- the rest: 90/10 train/validation.

Values above 1000 (12 records, unstable lattices) are left out.

**Rule, written before the full run's result.** (A 1-epoch pipeline check had been scored.)
- Compare the crystal network with the page's single network (what the page uses) on the test records, using Materials Project's current values.
- Use a paired bootstrap over reduced formulas (2,000 resamples, seed 42).
- The crystal network is better only if the 95% interval of (crystal network minus page network) lies entirely below zero. It is worse if the interval lies entirely above zero. Otherwise the two are not distinguishable.
- Trees trained here on the page's 42 inputs with the same records show whether any gain comes from the structure or just from more data.
- Seeds (added later the same morning, still before any full run had finished): seeds 11, 12 and 13 are trained one after another.
  The verdict uses the average of their predictions (`cgcnn_mean`). Each seed is reported too.
  If seed 13 does not finish, the verdict uses the seeds that did, and says so.
  Command: `node scripts/dielectric_page_net.mjs <seed 11 run> <seed 12 run> <seed 13 run>`.
- The high tail (true value above 30, 18 records) is reported but not decided on.
- Whatever the outcome, the browser model does not change in the same commit. Using the network would be its own reviewed decision.

**Result (2026-12-05, CPU, 4 threads, 43 to 50 minutes of training per seed): not distinguishable (DEC-036).** The full numbers are in
`gpu/structure/dielectric_result_2026-12-05.json`.

The table covers 258 test records in 193 formulas; errors are log10 of the dielectric constant, and lower is better. The high tail is
the median of predicted over true for the 18 records above 30.

| Model | Error | R² | High tail |
| --- | --- | --- | --- |
| Page network (843 compounds, 42 inputs; what the page uses) | 0.1190 | 0.640 | 0.49 |
| Page ensemble (5 networks) | 0.1191 | 0.647 | 0.51 |
| Trees on the page's 42 inputs, trained on 5,517 of the same records (227 have an element outside the page's table) | 0.1218 | 0.658 | 0.66 |
| Crystal network, seed 11 / 12 / 13 | 0.1238 / 0.1125 / 0.1257 | 0.59 / 0.66 / 0.64 | 0.78 / 0.70 / 0.64 |
| **Average of the three seeds (the verdict)** | **0.1018** | **0.708** | **0.76** |

- **Verdict:** the average minus the page network is −0.0172, with a 95% interval of −0.0360 to +0.0033. The interval crosses zero, so
  under the rule the result is not distinguishable, though only just. Against the trees it is −0.0200 (−0.0376 to +0.0016). No single
  seed comes close to the rule's bar.
- **Seed noise:** the three seeds differ by up to 0.013 on the same records. Averaging them gains about 0.02, while averaging five page
  networks gains nothing. The crystal network is high-variance, not under-informed.
- **Overfitting:** training error ends near 0.03 (standardised) against about 0.135 log10 on validation, and seed 13's best epoch was 45
  of 150.
- **Designer back-test** (718 records in 612 formulas the designer can propose, never trained on): 0.152 / 0.148 / 0.150 per seed. The
  page network was not scored there.
- **Seed 13 was resumed:** it was stopped at epoch 76 when its queue hit a time limit and resumed from its checkpoint (`--resume`), which
  on CPU continues exactly.
- **Caveats:**
  - Labels: the test values are Materials Project's current ones. The page learned from the 2017 values, which match them to a median
    of 0.0001 (DEC-032), so this does not favour either model.
  - Deployment: the crystal network was given each test compound's own relaxed structure. A designed candidate has only its parent's
    structure with an element swapped, so this result does not yet say how well it would score candidates.

### Follow-up: the designer's own estimates (rule fixed 2026-12-05, before any of its training)

**Question:** does the crystal network make the insulator designer's estimates better than the page's network does, on candidates built
the way the designer builds them?

**Run it on the laptop**, PowerShell, from the repository root, when the nightly is not due for about 3 hours:

```powershell
git pull
.\.venv-gpu\Scripts\Activate.ps1
# Only if gpu\data_cache\mp_dielectric\ has no structures yet (the script stops and says so). The key is typed hidden, kept in this window only:
$env:MP_API_KEY = [System.Net.NetworkCredential]::new('', (Read-Host 'Materials Project API key' -AsSecureString)).Password
python -m gpu.structure.followup_dielectric --device cuda --quick   # a few minutes: proves the chain on this machine; decides nothing
python -m gpu.structure.followup_dielectric --device cuda           # the test: 8 trainings of 150 epochs, probably 1 to 2 hours (a guess)
git add gpu/structure/dielectric_followup_result.json
git commit -m "Add the dielectric follow-up result"
git push
```

If it stops (sleep, reboot, Ctrl+C), run the same command again: finished trainings are skipped and a stopped one continues from its
last epoch.

While it runs it holds the pipeline lock, so a nightly that starts meanwhile skips that night instead of sharing the GPU or pulling new
code under it. It needs Node (for the page's own network) and nothing new in `.venv-gpu`.

**Test set, fixed by commit before any training:** the 227 usable checks in `gpu/structure/dielectric_checks.json`
(`scripts/dielectric_checks.mjs`).
- These are the designer's own back-test: designed compounds that Materials Project has calculated with the same formula, number of
  sites and crystal system.
- They cover 222 formulas; 32 have a true value above 30.
- 36 other checks are left out because the page has no stored structure for their parent.
- Every check's formula was kept out of all training in DEC-036 and stays out.

**Models:**
- The crystal network, with `train_structure.py` unchanged and the same split as DEC-036.
- Weight decay is chosen from 0, 0.01, 0.05 and 0.2 by seed 11's validation error (lowest wins; ties go to the smaller). Then seeds 12
  to 15 are trained with it.
- Each run keeps its best epoch by validation, which acts as early stopping.
- Dropout is not used: it would need a change to the model code the nightly shares.

**Candidates as the designer builds them:**
- A candidate is its parent's stored structure (`public/model/insulators/structures/`, the one the page draws), with the swapped element
  on its sites and the cell scaled to the designer's volume guess.
- The parent is scored on the same stored structure at its own volume.

**Primary comparison (the only one that decides):**
- The designer's estimate is the parent's value plus the predicted change from parent to candidate (`estimate()` in
  `src/lib/insulatorDesign.js`).
- Made with the average of the five crystal networks, it is compared with the same estimate made with the page's network (the single
  seed-11 network the page trains).
- The measure is mean absolute error in log10 against Materials Project's values, with a paired bootstrap over reduced formulas
  (2,000 resamples, seed 42).
- The crystal network is better only if the 95% interval of (crystal minus page) lies entirely below zero. It is worse if the interval
  lies entirely above zero. Otherwise the two are not distinguishable.

**Reported, not decided on:**
- copying the parent's value;
- the direct predictions of both networks;
- the page's five-network ensemble;
- each seed;
- the high tail (32 checks);
- whether the direction of change is right;
- what the built structure costs: the crystal network on each check's own Materials Project structures against the built one.

**What has been seen before this rule:**
- The page shows its estimate's median error on all 263 checks.
- DEC-036's single-seed crystal networks scored 0.148 to 0.152 on the 718 back-test records (direct values, real structures).
- A 2-epoch pipeline check of this script (`--quick`, 2026-12-05) was scored. It showed the page's estimate at 0.160, copying the parent
  at 0.156 and the page's direct value at 0.174 on these checks. Its crystal-network numbers come from 2-epoch models and say nothing.
- No other number on these checks was looked at.

**What happens after:**
- If the crystal network is better, the next step is a reviewed change that computes its estimates for every candidate offline into a
  file the page reads.
- If not, it stays out of the designer.
- Either way the result becomes DEC-037.

**Result (2026-12-05, laptop GPU, about 30 minutes for all 8 trainings): not distinguishable; the crystal network stays out of the
designer (DEC-037).** The full numbers are in `gpu/structure/dielectric_followup_result.json`.

Validation chose weight decay 0. Seeds 11 to 13 reproduced the CPU runs of DEC-036 exactly (the same validation errors and best epochs).

The table covers the 227 checks in 222 formulas; errors are mean absolute error in log10 against Materials Project's values, and lower
is better.

| Estimate | All 227 | High tail (32), median predicted / true |
| --- | --- | --- |
| Copy the parent's value | 0.156 | 0.40 |
| Page network, designer's estimate (what the page shows) | 0.160 | 0.46 |
| Crystal network (5 seeds), designer's estimate | 0.165 | 0.54 |
| Page network, direct value | 0.174 | 0.36 |
| Crystal network, direct value on the built structure | 0.175 | 0.53 |
| Crystal network, direct value on the check's own structures (derived: 0.175 − 0.028) | 0.147 | not computed |

- **Primary:** crystal estimate minus page estimate is +0.0054, with a 95% interval of −0.0126 to +0.0238. Not distinguishable, and the
  point estimate slightly favours the page. Neither estimate beats copying the parent's value.
- **The built structure costs accuracy.** On the check's own structures the crystal network's direct value errs less by 0.028, with an
  interval of +0.014 to +0.043. This is the only interval that excludes zero; it is reported, not decided on. The structure the
  designer can build (parent geometry, element swapped, cell scaled) loses most of what the structure was supposed to add.
- **High tail (32 checks):** the crystal estimate is 0.448 against the page's 0.466, interval −0.089 to +0.041. It points the same way
  as in DEC-036 but is not distinguishable.
- **Direction of change**, where the value moved more than 0.1: right in 63 of 89 checks for the crystal network and 60 of 89 for the
  page.
- **Seeds:** single seeds score 0.169 to 0.195 and the average 0.165. The crystal network stays high-variance.


## 5. Unattended pipeline (start it, leave, read the report)

Everything above can be run by hand. This section runs all of it, in order, and tells you at the end what happened.

**Before you leave the laptop** (Windows):
1. Plugged in, on a hard surface with free air under it. A long GPU run heats a laptop; the pipeline watches the GPU temperature
   (stops a job at 92 C, waits for 75 C, retries; waits between jobs if the card is at 82 C or more) but cannot cool the room.
2. Lid open, or set *Settings > System > Power > Lid, power and sleep > When I close the lid > Plugged in: Do nothing*. The pipeline
   asks Windows not to sleep while it runs, but a **closed lid sleeps the laptop whatever a program asks**. Optional command for the
   same setting (not tested by the author): `powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0` then `powercfg /setactive SCHEME_CURRENT`.
3. Pause Windows Update for the night (Settings > Windows Update > Pause), or it may restart the machine. If that happens anyway, nothing is lost beyond the running job's last checkpoint: run the resume command below.
4. At least 10 GB of free disk (the preflight stops with a message below 3 GB).

```
git pull
.\gpu\run_overnight.ps1 -Rehearsal        # 3-10 minutes on the GPU: proves the whole chain works; its numbers mean nothing
.\gpu\run_overnight.ps1                   # the real run, default time budget 10 hours
python -m gpu.run_pipeline --profile standard --dry-run     # just list the jobs and guessed times
```
(Same thing without the launcher: `python -m gpu.run_pipeline --profile standard --device cuda --tag overnight`.)

**What the standard profile runs** (GPU jobs one at a time; CPU baselines beside them, 2 threads each):
- Crystal-graph networks on JARVIS-DFT for bulk modulus and shear modulus (3 seeds each), formation energy per atom and band gap (2 seeds each; capped at 40,000 crystals if the computer reports under 24 GB of RAM), each with tree baselines on the same split.
- For each table-based family (alloys, polymers, solid electrolytes, insulators/dielectric, concrete, chemistry): a 288-setting network sweep, 5 seeds each, plus tuned tree and linear baselines on the same folds.
- Order puts the cheapest, most informative GPU work first, so a run cut short by the time budget still leaves a useful report.

**While it runs**: `gpu\runs\pipeline\<folder>\STATUS.txt` is refreshed every 30 s (jobs done, current job, GPU temperature, ETA guess). To stop politely, create an empty file named `STOP` in that folder: the running job finishes, nothing new starts. `STOP_NOW` (or Ctrl+C) interrupts the running jobs, which can be resumed from their last checkpoint.

**If it is interrupted** (reboot, power cut, closed lid, Ctrl+C, a crash): `.\gpu\run_overnight.ps1 -Resume`. Finished jobs are skipped, interrupted ones continue from their checkpoint, failed jobs are not retried unless you add `--retry-failed`. A job that fails is retried once before the pipeline moves on, so one bad job cannot stop the rest.

**What you get** in `gpu\runs\pipeline\<folder>\`: `REPORT.md` (plain-language results and what they do not show), `summary.json`, `telemetry.csv` (GPU temperature/power/utilisation every 10 seconds), `logs\` (one per job), and **`share.zip`** (the report, summary, log, plan and every result file; send this one file back). Rebuild the report at any time from what finished: `python -m gpu.pipeline.report --pipeline gpu\runs\pipeline\<folder>`.

**How the comparisons are made** (so the report is not fooled by its own sweep): for each cross-validation fold, the network setting (and each baseline) is picked using only the *other* folds' errors, then scored on the fold it did not see ("cross-fitted"). The difference between network and tuned trees is a paired bootstrap over whole groups (mixes, alloy systems, papers; 2,000 resamples). Concrete has no grouped folds, so it is selected on REWARD and scored on MONITOR and labelled exploratory.

**What it cannot tell you**: every label is a historical measurement or a DFT calculation, so a win here is not a new material; the crystal split is by exact formula (not by chemical system); time estimates in the plan are the minutes measured on one RTX 5070 Laptop GPU (the first full run: 26 jobs in 2.8 h; the report records the real ones for your machine); the pipeline has been exercised end to end on CPU (rehearsal profile, with injected failures and interrupts) but not yet on the RTX GPU or on Windows.
The pipeline reads data only through `gpu/data.py`, which refuses the sealed concrete folder; it never writes to `lab/`, `src/` or `public/`, and it checks at the end that `lab/vault/` is byte-for-byte unchanged in size and modification time.


## 6. Second cycle: held-out chemical systems, stronger trees, generations

What the first overnight run could not say: the crystal split was by exact formula, the trees saw only composition plus two cell numbers, and the
headline compared an *average* of networks with one tree model. This cycle adds the missing tests and then spends the spare GPU time searching.

```
git pull
.\gpu\run_overnight.ps1 -Rehearsal            # (if you have not already) a few minutes; creates a throw-away rehearsal folder
.\gpu\run_overnight.ps1 -Cycle2 -Rehearsal    # ~10 minutes: the whole second cycle in miniature on the GPU
.\gpu\run_overnight.ps1 -Cycle2               # the real thing: ADDS jobs to your newest real run folder, default budget 12 h
```
It prints a forecast first (from how long the same jobs took in your earlier run) and then the folder it is extending. Nothing already in that folder is changed
(the old plan is saved next to it as `plan.before_extend_<time>.json`, an earlier `REPORT.md` is renamed, not overwritten). A rehearsal can never extend a real folder or the reverse:
their job names are the same, so the program refuses.

**What it adds**
1. **Held-out chemical systems.** Crystal networks (bulk, shear, formation energy, band gap; 3, 3, 2, 2 seeds) trained and scored with whole element combinations (Fe-O, Li-Fe-P-O, ...) kept out of training.
   The matching tree baselines run on the same split.
2. **Stronger trees.** A third feature set (`rich`: element-property statistics + neighbour-geometry statistics), on both splits. The opponent in every verdict is the tree feature set with the lowest *validation* error, chosen without the test rows.
3. **Generations.** Per property: generation 0 = the default settings plus 5 random ones; then 3 more generations of 4 children (copies of the best two so far with two settings nudged). Each individual is a normal run
   (40 epochs, held-out-systems split); **the reward is validation MAE on held-out systems**, never test. The winner is retrained for 100 epochs on **fresh seeds** and scored on the test systems against the default settings trained the
   same way earlier, and against the strongest trees. If the defaults are still the best, nothing is retrained and the report says so.
4. **Two GPU jobs at once** if the computer reports at least 28 GB of memory (one card was only ~20% busy with one job); otherwise one. Override with `--gpu-slots`.

Knobs: `--generations 4 --population 6 --children 4 --search-epochs 40 --final-epochs 100 --budget-hours 12 --gpu-slots 2`. The search is deterministic (same results, same children), so `-Resume` after any interruption continues the same population.
If the time budget would be exceeded the program skips the remaining generations and goes straight to the finalists, so the cycle always ends with the fair test.

**Every individual is kept.** Each is a run folder under `jobs\evo_<property>_g<generation>_c<n>\` (config, split, predictions, weights); `lineage.json` lists every individual with its parent, settings and validation error.

**How to read the result.** The search curve ("best validation MAE by generation") is optimistic by construction: it is the best of ~18 candidates on the same rows. Only the finalist line counts: evolved vs default, on fresh seeds and
unseen test systems, paired bootstrap over whole chemical systems. My expectation before running it [likely, not proven]: a few percent on validation, little or nothing on the finalist test; if the finalists beat the defaults clearly, that is a real finding.
Even this split keeps every element and most sub-systems in training, so it is not a "new element" test.


## 7. Third cycle: held-out elements, fine-tuning, a wider formation-energy search

```
git pull
.\gpu\run_overnight.ps1 -Cycle3 -Rehearsal    # a few minutes (extends the newest rehearsal folder)
.\gpu\run_overnight.ps1 -Cycle3               # the real thing: ADDS to your newest real run folder; default budget 12 h
```
0. **Every simulation gets a network.** Cycle 3 also adds the network sweep + tree/linear baselines for the table families the folder had never trained:
   `cleaning_pcmc` and `cleaning_tension` (SURFPRO surfactants: critical micelle concentration and surface tension; 1,395 and 972 rows, paper-held-out folds) and
   `corrosion` (NIST CORR-DATA point-value corrosion rates; 5,761 rows, reference-held-out folds; exploratory, not safety advice). With the six families from the first run
   and the four crystal properties, one folder and one report then cover all 13 simulations. The surfactant features (RDKit descriptors + fingerprint counts) were exported once
   to `domains/cleaning/work/cleaned/surfpro_features.npz` by `domains/cleaning/work/export_features.py`, so the training machine needs no extra package.
1. **Held-out elements** (`--split element`, `structure/element_split.json`): every crystal containing Pu, Pa, Hf, I, He, Ce or Cr is test (10% of crystals),
   every crystal containing Tb, Tm, Yb, Pr, Ag or Mo (and none of those) is validation; neither set appears in training. Two network variants:
   the default (one learned vector per element: an unseen element keeps its random start, so it is expected to fail) and `--atom-input both`
   (element properties, as in the original CGCNN paper, so an unseen element is described by what it is). Trees on all three feature sets on the same split.
2. **Fine-tuning** (`--init-from <run>`): bulk and shear modulus networks start from the formation-energy network (94k labels) trained on the same split,
   output layer reset, lr 1e-3. The trainer refuses a source that trained on, or chose its epoch with, any of the new run's validation or test crystals.
   Compared with the same network from scratch on formula, held-out-systems and held-out-elements splits.
3. **Wider formation-energy search** (round r2): starts from the cycle-2 winner, allows up to 8 convolutions, 256 atom features, 384 hidden, lr 8e-3;
   finalists trained on fresh seeds for the same 100 epochs as the cycle-2 winner they are compared with (so longer training cannot pass for better settings).
4. **Prediction intervals** for every task in every report (also old folders: rebuild the report), see the "Prediction intervals" section.

## 8. Nightly

Run these when no other pipeline is running (a nightly started beside a cycle refuses to start, without pulling new code):
```
.\gpu\run_overnight.ps1 -Nightly -Rehearsal   # a few minutes: proves it works
.\gpu\schedule_nightly.ps1                    # then: a Windows scheduled task runs -Nightly every day at 01:17 (-Time to change, -Remove to stop)
```
Each night (own folder `gpu\runs\pipeline\<time>_nightly`): `git pull --ff-only`, then for each of the 14 tasks (9 table families, 5 crystal properties: the four of the standard profile plus the TBmBJ band gap, DEC-022) a key from (data hash, `recipes.json` entry, code version);
a task is retrained only if its key changed since its last nightly (`gpu\runs\pipeline\registry.json`), `--force` retrains all. Since DEC-028 the key holds only the recipe fields that change
training (a crystal property's split, seeds, epochs and genes; a table family's recommended model), so changing a crystal recommendation
re-registers it from its existing runs without training, and the report's validation table is what such a change is decided on. Table families: the standard sweep + baselines
(the report shows the recommended trees or blend). Crystal properties: the recipe's settings and seeds on the held-out-systems split + tree baselines. The report starts with a table
of the current model, test error and 90% interval for every task. The first night trains everything: about 6-7 GPU hours on the RTX 5070 Laptop, one GPU job at a time, judged from the job times in
the 2026-11-26 report (the three newest table families took 53-96 minutes each, formation energy's evolved settings 36 minutes per seed).
The nightly stops starting jobs after 8 hours; a task that did not finish is not recorded as done and is retrained the next night (or
continue it with `.\gpu\run_overnight.ps1 -Resume -Nightly`). **A night with nothing new still improves the crystal ensembles** (DEC-023): each crystal
property whose key did not change gets 2 new network seeds, added to the seeds it already has (carried from the registry's folder, with its
tree baseline), until it holds 10; that is about 2.7 GPU hours on an unchanged night. Table families with an unchanged key are not retrained
(their sweep is deterministic, so a retrain would repeat the same numbers: the 2026-11-27 night reproduced the 2026-11-26 table results exactly).
**They grow instead (DEC-044).** One night adds 5 new network seeds of the same sweep (every setting of the grid, the same grouped folds),
seeds 516, 617, 718, 819 and 920, which continue the trainer's own sequence 11 + 101 i, in a job `tabgrow_<family>_s516`; the family's
sweep and baselines are carried in beside it, and it then holds 10 seeds. The analysis, report, intervals and site export pool the seeds
(`gpu/pipeline/analyze.py` `tab_sweep`, which refuses to pool runs that differ in data, settings or prediction sets, or that repeat a
seed), and the registry takes the family only when every seed is there. Five at a time, not two: the trainer trains every seed of a
setting together in one batched bank on the GPU, so two seeds would likely cost nearly as much GPU time as five, and five cost one standard
sweep (measured). A night spends about 180 estimated GPU minutes at most on table growth (`TAB_GROW_MINUTES` in `gpu/pipeline/nightly.py`):
the families whose recommended model uses the network go first (polymers, insulators, chemistry), then the cheapest. With the measured
sweep times the first unchanged night grows eight families (about 171 GPU minutes) and the next one surface pCMC (about 96). What changes:
the network-average and blend numbers and intervals in the report, the registry and `public/pipeline/`, and so the recommended model of the
three blend families. The trees, the six trees-recommended families' recommended numbers and the site's in-browser predictors (gradient-boosted
trees built by `gpu/export_site.py`) do not change. A data or recommendation change retrains the family with 5 seeds; it grows again on a later
night. In a CPU check, seeds trained by a later run are bit-identical to the same seeds trained in one run (`gpu/pipeline/tests/test_nightly_tab_grow.py`);
on the GPU the batch shapes are the same as the sweep's, and a seed is in any case a draw from the same training procedure.
**Table growth is turned off (DEC-046)**, before its first night: `TAB_GROW_SEEDS = 0` in `gpu/pipeline/nightly.py`. The expected gain was
about 0.3% on the three blend families, inside the noise, for about 4.5 GPU hours over two nights, and an outside review (2026-12-10) put
nightly work on unchanged data in the waste column. An unchanged table family is skipped again, as before DEC-044. The code stays, and its
tests run with growth switched on; setting the constant back to 5 restores it, as a new decision.
The TBmBJ task leaves out the 53 crystals of the JARVIS-Leaderboard measured band-gap benchmark that have a TBmBJ value
(`gpu/structure/bandgap_benchmark_holdout.json`), so its models can later be scored against measured gaps on crystals they never saw.
Since DEC-026 every crystal of those crystals' chemical systems is left out too (455 more), so no polymorph or near-copy stays in training.
**Results commit themselves (DEC-027).** At the end of every nightly the pipeline runs the site export and commits
`public/pipeline/` and `docs/results/<folder>_REPORT.md`, and nothing else. In the morning, `git push origin main` publishes them.
Register the task with `.\gpu\schedule_nightly.ps1 -PushResults` to have it push as well. It never commits a file that contains this
computer's home folder or user name. By hand, for a night that ran before this existed: `python -m gpu.pipeline.publish --pipeline <folder>`.
**A night with nothing to say commits nothing (DEC-045).** The export leaves a site file as it is when only its `generated` time
would change, and a night that planned nothing (no retrain, no growth) and changed no site file makes no commit; its report stays in
its folder. A night that planned a retrain commits its report even when the retrain failed, so a failure is seen on GitHub.

**Sleep, and the scheduled start.** The task can wake a sleeping laptop; keep the laptop plugged in with the lid open and set
Settings > System > Power > "When plugged in, put my device to sleep after: Never". On 2026-11-27 and 2026-11-28 the 01:17 scheduled run
started (one line in `gpu\runs\pipeline\nightly_console.log`), made no run folder and ended with Task Scheduler result 3221225786
(0xC000013A: the process was terminated as if by Ctrl+C or a closed console). The Windows logs held no sleep, wake, power-source change
or sign-out event in that window, so the first explanation (the laptop going back to sleep) is not supported, and **the cause is not
known**. Started by hand at 02:24 on 2026-11-28 (`Start-ScheduledTask -TaskName 'NCSU-Hackathon nightly training'`), the same task ran
normally. Since then: every start-up step prints with the time; a watchdog stops a start-up that takes more than 15 minutes and writes
where it is stuck to `gpu\runs\pipeline\startup_hang.txt`; and the task runs with a hidden window (re-register it with
`.\gpu\schedule_nightly.ps1` once no run is going), so there is no console window to close. Do not close a PowerShell window that the task
opens: that can end the run with exactly this result code. On 2026-12-01 the task reported a different result, 2147943467 (0x8007042B, "the process terminated
unexpectedly"), and state Ready while the pipeline was still training: the PowerShell that writes the console log had ended, and the
pipeline's next progress line would have stopped the run. The pipeline now carries on when its console is lost and writes the rest of
its console text to `gpu\runs\pipeline\console_after_host_exit.log` (LES-021). A late start (for example 13:14 instead of 01:17)
means the laptop was off, asleep or on battery at 01:17 and the task ran when it could. Since LES-022 the task is registered at normal priority: Task Scheduler's
default runs it below normal, and a late start while the laptop is in use then took three times as long. Register it again with
`.\gpu\schedule_nightly.ps1` (while no run is going) for that to apply. Do not `git pull` while a run is going: its jobs start new Python processes
that would load the newer code.
A pipeline refuses to start while another is running (`RUNNING.lock`), so the nightly task never collides with a long cycle. `-Resume` always continues the main run (`LAST_PIPELINE.txt`); the nightly and the rehearsals keep their own pointers (`-Resume -Nightly`, `-Resume -Rehearsal`), so a nightly can never hide an unfinished cycle.
**Recipes change only by a reviewed commit**: a cycle that finds a better model is evidence for editing `gpu/recipes.json`, never an automatic promotion,
and no decision is ever made on test rows.

### One-off A/B tests: should the nightly train on new rows?

When a merge test on trees alone is not enough (DEC-032: the Materials Project dielectric records), the nightly's own models decide, by a
rule fixed in `gpu/pipeline/ab.py` before the run. Run it on a day the nightly is not running (the run lock makes the 01:17 task wait
otherwise), plugged in:

```powershell
.\gpu\run_overnight.ps1 -Rehearsal --ab insulators_mp   # about 10 minutes: proves the chain; its numbers decide nothing
.\gpu\run_overnight.ps1 --ab insulators_mp              # the test: about 1 GPU hour by the plan's guess (the 45 minutes for the new family is a guess)
```

It trains the standard network sweep and the tree baselines for `insulators` and `insulators_mp` (the same rows plus the 5,697 records),
writes REPORT.md as usual, and then `AB_RESULT.md` in the run folder: the recommended blend, the network average and the trees on the 843
original rows in both runs, and the outcome under the rule (adopt unless the blend is clearly worse). Its folder has its own pointer
(`LAST_ONEOFF.txt`) and never counts as the main run. Recompute the result at any time with `python -m gpu.pipeline.ab --pipeline <folder>`.
Adopting is then a reviewed commit (the default of `load_insulators`), never automatic.

### Evolution on the weakest family (one-off, rule fixed 2026-12-10, before the full run)

The weakest family is `cleaning_tension` (air-water surface tension at the CMC, SURFPRO). In the 2026-12-09 nightly
(`public/pipeline/index.json`) its models add least over predicting the training mean: trees 4.84, network 5.22, blend 4.94, mean
5.55 mN/m (13% better than the mean; every other task is 26% or more). It is also the only task where trees are clearly better than
the network (+0.38 mN/m, 95% interval +0.15 to +0.60). Its network settings were never tuned ("no agent choice yet").

`gpu/evolve_tabular.py` runs generations of networks on it. Each individual is one setting of eight traits: layers, learning rate,
weight decay, loss, epochs, batch, input clip and the feature set (all 670 inputs; without the 481 fingerprint counts; also without
the fragment counts). The best two so far survive as parents, and each child changes two of their traits. The script's docstring has
the full rule. In short:

- **TEST:** 25% of the measurement-reference groups, chosen by hash (236 rows in 50 groups). TEST chooses nothing until the search is
  frozen in `search_done.json`.
- **Fitness:** grouped 5-fold CV on the other 736 rows, 2 seeds per fold.
- **Search:** generation 0 is the current settings plus 11 random individuals, followed by 4 generations of 8 children.
- **Control:** a random search of the same size (44 individuals; DEC-007).
- **Finalists:** the evolution winner, the random-search winner and the current settings are retrained on 5 fresh seeds and scored once
  on TEST. They are compared with the strongest tree model, which is also chosen by the search CV.
- **Primary line:** evolved network against trees. It counts as better only if the whole 95% interval of the TEST MAE difference is
  below 0 (2,000 resamples of whole groups).
- **Secondary lines:** evolved against the current settings; evolved against the random-search winner; the blend against trees.
- **Recipes:** nothing changes `gpu/recipes.json` automatically.

```bash
python -m gpu.evolve_tabular --family cleaning_tension --quick   # smoke test, under a minute, its own folder
python -m gpu.evolve_tabular --family cleaning_tension           # the run: CPU, 4 worker processes; rerun the same command to resume
```

Guesses written before the run (no data behind them):
- evolved clearly better than trees: about 10%;
- evolved clearly better than the current settings: about 30%;
- evolved clearly better than the random-search winner: about 10%;
- blend clearly better than trees: about 15%.

The smoke run's intervals (2 seeds, 3 epochs, numbers that decide nothing) were about ±0.3 to ±0.4 mN/m wide. A difference smaller than
that will read "not distinguishable".

**Found while building it (not fixed here):** `gpu.train_tabular.Prep` with `log1pAuto` takes log1p of a column whose training values are
all ≥ 0. A validation or test value below −1 in that column becomes NaN, and so does that row's prediction. On `cleaning_tension`, 14
descriptor columns have values below −1. Both smoke individuals with `log1pAuto` gave 6 NaN predictions, so the trait is fixed to
`False` in this search. The chemistry family uses `log1pAuto`; whether its rows ever hit this has not been checked.

*Update after the run:* chemistry has now been checked. Over its 7,982 rows, 3 folds and 15 log1p columns per fold, no validation
row falls below −1, so its nightly scores are unaffected. A new molecule could still hit the bug at prediction time (LES-024).

*Fixed the same day (LES-025):* `Prep` now uses a signed log, sign(x)·log1p(|x|), on the chosen columns. On x ≥ 0 this is exactly
log1p(x), and a column is chosen only if all its training values are ≥ 0. So no training value and no stored result changes. In
chemistry, no row in those columns is negative at all, in any fold or in the all-rows fit, so the nightly's chemistry scores are
bit-identical. `CODE_VERSION['tabular']` is not bumped, so nothing retrains. A value below −1 now gives a finite, ordered input instead of
NaN: on the surface-tension search folds with `log1pAuto`, 6 non-finite inputs (6 rows) before the fix, 0 after.
`python -m gpu.tests.test_prep_log1p` checks both properties. The evolution script still fixes the trait to `False`, because it records
what ran.

#### Result (run 2026-12-10, 06:22 to 07:35 UTC, CPU; DEC-038)

All 88 individuals finished (76 unique; the two arms share generation 0), and none failed. The numbers are in
`gpu/evolve_tabular_result_2026-12-10.json`. The run folder is git-ignored.

| Model | Search CV MAE (736 rows) | TEST MAE (236 rows, 50 groups) |
|---|---|---|
| Evolved network (256x128, lr 0.008, decay 0.001, huber, 100 epochs, batch 16, clip 3, no fingerprints) | 4.516 | 4.697 |
| Random-search winner (128x64, lr 0.004, decay 0.001, squared, 100 epochs, batch 32, clip 3, all inputs) | **4.389** | 5.430 |
| Current settings | 4.702 | 5.922 |
| Trees (histgb, lr 0.05, 15 leaves) | 4.402 | 4.800 |
| Blend (0.5 evolved + 0.5 trees) | n/a | **4.624** |
| Ridge (alpha 100) | 5.587 | 5.770 |
| Training mean | 5.720 | 5.369 |

The rule's lines (TEST MAE difference, 95% interval from 2,000 group resamples):

| Line | Difference | 95% interval | Verdict | Guess before the run |
|---|---|---|---|---|
| **Primary:** evolved − trees | −0.103 | −0.705 to +0.497 | not distinguishable | 10% for "clearly better" |
| evolved − current settings | −1.224 | −2.010 to −0.383 | evolved clearly better | 30% |
| evolved − random-search winner | −0.733 | −1.305 to −0.141 | evolved clearly better | 10% |
| blend − trees | −0.176 | −0.498 to +0.143 | not distinguishable | 15% |
| current settings − trees | +1.122 | +0.371 to +1.764 | trees clearly better | (not guessed) |

How to read it:
- **The primary line fails.** The evolved network does not replace the trees. The smoke run's interval guess (±0.3 to ±0.4) was too
  narrow: the real interval is about ±0.6 mN/m, because the TEST has only 50 groups.
- **Evolution did not out-search random search.** On its own fitness, the random arm found the better individual (4.389 against 4.516).
  Evolution improved on generation 0's best (4.528) by only 0.012. The "evolved clearly better than random" line is real for these
  two finalists, but it does not show that evolution searches better.
- **The search score did not predict TEST.** The individual with the best search score (the random winner) was 0.73 worse than
  the evolved one on TEST, a winner's-curse pattern (compare LES-006). On this family, the search CV cannot rank settings separated by
  about 0.1 mN/m. One fold is the hardest for all 76 individuals (validation MAE 6.0 to 10.8, against 3.2 to 5.8 for the
  other folds). Its values are higher and wider (mean 41.0, sd 8.7 mN/m, against 34.0 to 37.8 and sd 5.6 to 6.5), and 92% of its rows
  carry a halogen (47 to 82% elsewhere).
- **The fingerprint story is not supported.** Both TEST-strong networks drop the fingerprints, and both TEST-weak ones use all inputs.
  But in the search CV, the three feature sets have similar medians (all inputs 4.73, no fingerprints 4.75, core descriptors 4.66).
  Three finalists cannot separate a feature effect from luck.
- **Post hoc (added after the result; decides nothing):** no model is clearly better than the training mean on these 50 groups.
  - evolved − mean: −0.671, 95% interval −1.748 to +0.224
  - blend − mean: −0.745, −1.655 to +0.006
  - trees − mean: −0.569, −1.367 to +0.077
  - current settings − mean: +0.553, −0.720 to +1.655

  The TEST group with the most error (16 rows) carries 11% of the evolved network's error.

#### Where the hard fold's error comes from (post hoc, 2026-12-10; DEC-039)

Run with `python -m gpu.evolve_tabular_hard_fold <new json>`; the numbers are in `gpu/evolve_tabular_hard_fold_2026-12-10.json`. It
uses only the 736 SEARCH rows and their saved out-of-fold predictions, so the evolution TEST is not used again.

- **One paper.** Group 119 is one source: Pałkowski et al. 2013, *Chem. Biol. Drug Des.* 83, 278 (10.1111/cbdd.12236), 70 newly
  synthesised 3,3'-(α,ω-dioxaalkyl)bis(1-alkylimidazolium) chlorides, all measured at 25 °C. It is the family's largest group. It
  carries 61% of the hard fold's error and 17% of all search error, with 10% of the rows.
- **A series nobody else covers.** Its alkyl tails run from methyl to C16. The short-tail members barely lower the surface tension:
  26 of the family's 34 values above 50 mN/m come from this paper, against 1% of the other gemini rows.
- **The halogen is the counter-ion.** The hard fold's "halogen" is mostly the chloride or bromide counter-ion of cationic and gemini
  surfactants (91% of rows), not fluorinated tails (1%).
- **The values look real.** The abstract says the compounds were synthesised and measured. Within the series, the surface tension
  falls steadily with chain length (r = −0.89 against carbon count), as expected for a homologous series.
  - [Speculative] For methyl to propyl tails, "at the CMC" may mark an aggregation break rather than true micelles. Only the paper's
    methods section, which is closed access, can say.
- **The models miss the trend, not just the ends.** With the paper held out, the evolved network predicts 38.9 to 53.0 for values of
  26.4 to 61.9 (r = 0.18):
  - +12 too high on the long-tail members below 40 mN/m;
  - −9 too low on the short-tail members above 50.

  Trees do worse here (MAE 9.5 against 8.0) because they cannot predict outside the training range.
- **Sources differ more than molecules.** 58% of the label variance (all 972 rows) lies between reference groups. Within other
  references, the carbon-count trend is inconsistent (median r = +0.10 over 59 groups of 5 or more). Grouped CV here mostly asks the
  model to predict a new paper's chemotype.
- **Without the paper** (sensitivity only; the paper stays in the data, DEC-039), the search out-of-fold MAE is:

  | Model | With the paper | Without |
  |---|---|---|
  | Evolved | 4.52 | 4.15 |
  | Random winner | 4.39 | 3.81 |
  | Current settings | 4.70 | 4.09 |
  | Trees | 4.40 | 3.87 |
  | Mean | 5.72 | 5.10 |

  On the paper itself the evolved network does best (8.05 against 9.89, 10.49 and 9.5). That is where its edge over the random winner
  comes from; elsewhere it is worse.
  - [Speculative] This may be why it led on the TEST: smoother extrapolation to an unseen chemotype.

What this means for the product: a prediction for a new homologous series, or for a weakly surface-active compound (above about
50 mN/m), rests on at most one source and should be marked outside the training data. More series measured by more labs would do more
for this family than more settings search.

### Outside-training rule for the surfactant families (v1, fixed 2026-12-10 before evaluating it)

`gpu/outside_training.py` marks a SURFPRO compound (surface tension or pCMC) as **outside the training data** when fewer than **2**
independent sources have measured that property for a **similar** compound.
- A source is a measurement-reference group, the same unit the cross-validation holds out together.
- Similar means a count-Morgan Tanimoto similarity of at least **0.5**, on the model's own fingerprint (radius 2, 512 bits, counter-ions
  included).
- For a lab, the flag reads: "fewer than two labs have measured anything like this".
- Its `flag` command fills the pilot's `outside_training` column from a CSV of sample codes and SMILES. It writes only outside the
  repository or into a git-ignored folder, and needs RDKit (not in the GPU environment).

**Check, fixed before running it.**
- **Errors:** the nightly's own out-of-fold errors (`public/pipeline/tab_<family>.json`, GroupKFold(5) on reference groups).
- **No self-support:** each row is flagged against the other four folds only, so its own source never counts as support.
- **Primary model:** the recommended one, trees for both families.

The rule is **adopted for a family only if both of these hold**:
1. MAE(flagged) − MAE(unflagged) has its whole 95% interval above 0 (2,000 resamples of whole groups);
2. between 5% and 50% of the rows are flagged.

Reported but deciding nothing:
- the network and the blend;
- how often the nightly's fixed 90% interval holds the measured value, flagged against unflagged;
- a grid of similarity 0.4 to 0.7 by 1 to 3 sources.

**How independent each test is:** surface tension is **not** an independent test, because the rule was written after its hard fold was
examined. pCMC is the cleaner check: the same compounds, but a different property whose errors by source were not looked at.

Guesses before the run:
- surface tension adopted: about 65%;
- pCMC adopted: about 50%;
- about 25% of rows flagged in each.

The likeliest way for it to fail is criterion 2. Many papers study their own gemini designs, so more than half the rows could lack a
similar compound from a second source.

```bash
python -m gpu.outside_training evaluate --family cleaning_tension --out gpu/outside_training_cleaning_tension_2026-12-10.json
python -m gpu.outside_training evaluate --family cleaning_pcmc --out gpu/outside_training_cleaning_pcmc_2026-12-10.json
python -m gpu.tests.test_outside_training
```

#### Result (2026-12-10; DEC-040): adopted for both families

The rule was committed in a5edd64 before either check ran; both result files record that commit with a clean working tree. The numbers are in `gpu/outside_training_cleaning_tension_2026-12-10.json` and
`gpu/outside_training_cleaning_pcmc_2026-12-10.json`.

| Family | Flagged | Trees MAE flagged | Unflagged | Difference (95% interval) | Nightly 90% interval holds: flagged / unflagged | Verdict |
|---|---|---|---|---|---|---|
| Surface tension (mN/m) | 15.6% (152 rows, 42 groups) | 8.24 | 4.22 | **+4.02 (+0.36 to +7.98)** | 70% / 94% | adopted |
| pCMC | 14.3% (200 rows, 33 groups) | 0.690 | 0.499 | **+0.190 (+0.062 to +0.344)** | 82% / 91% | adopted |

- **Same for every model.** The network and the blend show the same pattern (surface tension +4.01 for both; pCMC +0.22 and +0.20;
  every interval above 0).
- **pCMC is the stronger evidence.** Its errors were not examined before the rule was written. Both guesses (65% and 50%) came out
  "adopted", and the share flagged was a little below the guessed 25%.
- **Not just the paper behind the rule (post hoc; decides nothing).** Leave out the 70 rows of Pałkowski et al. (group 119) and surface
  tension still separates: flagged 5.52 against unflagged 4.10, +1.42 (+0.17 to +3.21). pCMC without that paper's group:
  +0.170 (+0.042 to +0.353).
- **The grid (decides nothing).**
  - Stricter similarity flags more rows but separates less: at 0.7 with 2 sources, 66% of surface-tension rows are flagged and the
    difference is +1.89.
  - Looser similarity flags fewer rows, with a bigger gap: at 0.4 with 2 sources, 6% flagged and +7.37.
  - The fixed 0.5 with 2 sources sits between these.
- **What it means for intervals.** The nightly's single 90% half-width covers flagged predictions badly, 70% for surface tension. The
  90th percentile of a flagged surface-tension error is 20.0 mN/m, against 8.8 unflagged and the nightly's ±10.2. A flagged prediction
  needs a wider interval than the page gives. A split (flagged/unflagged) interval would need its own pre-registered check before the
  pilot uses it.

### Split 90% interval for the surfactant families (v1, fixed 2026-12-10 before evaluating it)

`gpu/split_interval.py` gives each SURFPRO prediction one of two half-widths:
- one fitted on the flagged rows of the DEC-040 rule;
- one fitted on the unflagged rows.

Each is the nightly's split-conformal quantile (`gpu.pipeline.analyze._q`) of the absolute out-of-fold residuals. A stratum with fewer
than 30 calibration rows falls back to the single width.

**Check, fixed before running it.**
- **Method:** the nightly's own cross-conformal over its five reference-group folds, with two strata. Each fold's widths come only from
  the other folds' residuals.
- **Plumbing check (result-blind):** the unsplit version reproduces the nightly's published intervals exactly. Surface tension:
  10.23 mN/m, 90.0%. pCMC: 1.242, 89.9%.
- **Primary model:** trees.

**Adopted for a family only if all three hold:**
1. flagged coverage ≥ 0.85;
2. unflagged coverage ≥ 0.85;
3. neither stratum is clearly below 90%: the upper end of each stratum's 95% coverage interval (2,000 resamples of whole groups) is
   ≥ 0.90.

"Better than the single interval on flagged rows" is reported, not tested, because a wider interval can only hold more of them.

Reported but deciding nothing:
- the network and the blend;
- the widths fitted on all rows, which a pilot batch would use;
- the chance that a 10-sample batch of flagged compounds fails the pilot's coverage gate.

Guesses before the run: surface tension adopted about 55%, pCMC about 65%. The likeliest failure is criterion 1 for surface tension.
Flagged errors are concentrated in a few sources (one paper holds 34 of the 152 flagged rows). When the fold holding that paper is
tested, the other folds' flagged rows may not hold errors that large, so the flagged width can come out too narrow.

```bash
python -m gpu.split_interval --family cleaning_tension --out gpu/split_interval_cleaning_tension_2026-12-10.json
python -m gpu.split_interval --family cleaning_pcmc --out gpu/split_interval_cleaning_pcmc_2026-12-10.json
python -m gpu.tests.test_split_interval
```

#### Result (2026-12-10; DEC-041): adopted for pCMC, not for surface tension

The rule was committed in 986138a before either check ran; both result files record that commit with a clean tree. Trees,
cross-conformal:

| Family | Flagged rows: split interval (95%) | Unflagged: split (95%) | Flagged rows: single interval | Widths on all rows (flagged / unflagged / single) | Verdict |
|---|---|---|---|---|---|
| Surface tension | **84.9%** (64.1 to 100.0) | 90.0% (86.9 to 92.8) | 68.4% | ±20.2 / ±8.77 / ±10.2 mN/m | **not adopted** (criterion 1: 84.9% < 85%) |
| pCMC | 89.5% (79.8 to 95.6) | 89.8% (84.2 to 94.1) | 81.5% | ±1.41 / ±1.18 / ±1.24 | adopted |

- **The rule decides on a near miss**, as in DEC-036. The network and the blend would pass on surface tension (91.4%, 86.2%), but the
  primary model is the trees. Picking another model now would be choosing the outcome.
- **The predicted failure is what happened (post hoc, decides nothing):**
  - The fold holding Pałkowski et al. (34 of its 47 flagged rows) got a flagged width of ±14.1 from the other folds, and covered 51%.
  - The other four folds got ±21.6 to ±24.6, inflated by that paper's errors, and covered 100%.
  - Overall: 35% of that paper's flagged rows inside, 99% of the other flagged rows.

  So no single width serves flagged surface-tension compounds: their error depends on which unmeasured series they belong to.
- **Pilot gate, 10 flagged samples (reported only).** The chance of failing the coverage gate on calibration alone:
  - surface tension: 39% with the single interval, 5% with the split interval, if 84.9% coverage held;
  - pCMC: 10% and 2%.
- **Where the widths go.** `python -m gpu.outside_training flag` now also writes each sample's 90% half-width for the trees prediction
  (`gpu.split_interval.pilot_widths`):
  - pCMC: the split widths;
  - surface tension: the single ±10.2 for every sample, with flagged samples marked NOT VALIDATED.

  The pilot then scores those NOT VALIDATED samples against the simple rule but leaves them out of its coverage test
  (`interval_validated` = `no`; DEC-042, pilot/README.md).

### Evolved settings on the nightly's folds, surface tension (one-off, rule fixed 2026-12-10 before the run)

DEC-038 left the evolved network settings as a candidate for this family's nightly recipe, "which would need its own pre-registered
check on the nightly's grouped CV". This is that check. `gpu/trial_evolved_tension.py` trains the settings the way the nightly trains
(`gpu.train_tabular`, cv mode, the family's GroupKFold(5) over reference groups, 5 seeds 11 + 101 i). It then compares them with the
nightly's own out-of-fold predictions in `public/pipeline/tab_cleaning_tension.json` (trained 2026-11-27 on the same data).

**What is compared.**
- **Evolved:** 256x128, lr 0.008, decay 0.001, huber, 100 epochs, batch 16, input clip 3, the 481 fingerprint counts left out (189
  inputs). The settings are read from `gpu/evolve_tabular_result_2026-12-10.json`. The trainer gained a `features` option for this;
  its default (`all`) gives bit-identical predictions to the trainer before it (checked on a 3-epoch run).
- **Nightly network:** its sweep of 288 settings, each fold's setting chosen on the other folds only (cross-fitted).
- **Trees and the nightly blend**, also as exported.

**Rule, fixed before the run.**
- **Primary:** MAE(evolved) minus MAE(nightly network), on the 236 rows of the 50 TEST groups of DEC-038. These rows played no part
  in choosing the settings. Paired bootstrap over groups with the nightly's own function (2,000 resamples, seed 909).
- **Adopt only if** the whole 95% interval is below 0 **and** the same difference on all 972 rows is at most 0.
- **If adopted:** a separate reviewed commit makes the nightly train these settings as this family's network, in place of its sweep.
- **If not:** nothing changes. The settings stay a candidate until there is data the search has not seen (new sources, a pilot batch).
- **Not decided here:** the recommended model (trees). The TEST groups already compared the evolved network with the trees once
  (DEC-038), and the other 726 rows chose the settings, so no line against the trees here is a clean test.
- **Reported, deciding nothing:** evolved vs trees, and the blend with the evolved network vs trees and vs the nightly blend, on TEST
  rows and on all rows; per-fold MAE; each seed alone; the 90% cross-conformal half-width and coverage. The all-row lines are
  optimistic for the evolved settings, because 726 of the 972 rows are the rows the search ranked settings on.

**Guesses, written before the run.**
- The primary passes: about 40% [Speculative]. On TEST groups the evolved network beats the nightly network by about 0.5 mN/m, with an
  interval about as wide as that [Speculative].
- On all rows the evolved network looks clearly better than the nightly network [Likely]; that line is optimistic.
- Evolved vs trees on TEST groups: no clear difference [Likely, about 75%].

**Run:** in the cloud container on CPU (a 256x128 network on 972 rows needs no GPU), never during the laptop's nightly.
```bash
python -m gpu.trial_evolved_tension run
python -m gpu.trial_evolved_tension score --run gpu/runs/trials/cleaning_tension/<folder> --out gpu/trial_evolved_tension_2026-12-10.json
```

**Result (DEC-043): no change.** Run on CPU in 160 s from commit b7b1b3c (clean tree), after the rule above was pushed. Full record:
`gpu/trial_evolved_tension_2026-12-10.json`.

| Line | Rows | MAE, mN/m | Difference (95% interval) | Verdict |
| --- | --- | --- | --- | --- |
| **Primary:** evolved vs nightly network | 50 TEST groups, 236 rows | 5.477 vs 5.901 | -0.424 (-1.023 to +0.277) | not clear: **no change** |
| Guard: evolved vs nightly network | all 972 rows | 4.838 vs 5.220 | -0.382 (-0.959 to +0.104) | not clear |
| Evolved vs trees | TEST groups | 5.477 vs 5.178 | +0.299 (-0.304 to +1.018) | not clear |
| Evolved vs trees | all rows | 4.838 vs 4.844 | -0.006 (-0.660 to +0.527) | not clear |
| Blend with evolved vs trees | TEST groups | 5.105 vs 5.178 | -0.074 (-0.434 to +0.340) | not clear |
| Blend with evolved vs nightly blend | TEST groups | 5.105 vs 5.440 | -0.335 (-0.740 to +0.065) | not clear |
| Blend with evolved vs nightly blend | all rows | 4.666 vs 4.936 | -0.269 (-0.608 to +0.006) | not clear |

- **The guesses:** a pass was put at about 40%, and a TEST difference of about -0.5 (it was -0.42). The guess that the all-row line
  would look clearly better was wrong: even with 726 of its rows used to choose the settings, its interval crosses 0.
- **The evolved network's 90% interval:** ±9.85 mN/m with 90.2% coverage (cross-conformal), against ±11.3 and 89.3% for the nightly
  network. Reported only.
- **Seed noise is large:** single evolved networks score 5.39 to 6.09 on the TEST groups; the 5-seed average 5.48.
- **Post hoc, deciding nothing.** On the 50 TEST groups the training mean of each fold scores 5.394. The nightly network (5.901) and
  the evolved network (5.477) are no better than it; trees (5.178) and the blend with the evolved network (5.105) are only slightly
  better. DEC-038 saw the same on these groups. Evolved minus trees on the TEST groups was -0.10 in DEC-038 and is +0.30 here: the
  only change is which rows trained the models. So the order of these models moves with the fold split, and more settings search is
  unlikely to help this family. The lever is data: more independent sources, especially for the series that dominate the hard fold
  (DEC-039).

## 9. The neighbour rule (fixed 2026-11-26) and how to measure what the fix changed

Each atom's neighbour list is cut at 12. Until this fix, when several neighbours sat at the same distance as the 12th (equal to within rounding), the
ones kept were whichever came first in the file, so **the same crystal written two ways (atoms in another order, cell shifted, rotated or doubled) could
get two predictions**. How many crystals this touches depends on what is counted (3,000 crystals each for bulk modulus and formation energy):
- About three in four (76% and 72%) have another neighbour within 0.001 angstrom of the 12th, so the fix gives them a slightly different graph.
- About four in ten (49% and 40%) have neighbours equally far to within rounding, the only case where the original rule depended on the order.
- The order matters for the prediction mostly when the tied neighbours are different elements: under 1 in 10 crystals (8.5% and 7.4%). In a review
  check with random rewrites, the original-rule prediction moved (by more than 0.0001) for about 3-4% of crystals.

- **The fix** (`gpu/structure/graph.py`, `--neighbor-ties all`): keep every neighbour within 0.001 angstrom of the 12th. A whole shell of equally distant
  neighbours is kept together, so the graph depends on the geometry only. Graphs get 6-9% more edges (13.1 per atom instead of 12.0 for bulk modulus).
- **New runs use the fixed rule** (networks and the structure-feature trees). Runs made before the fix are untouched; resuming one, or fine-tuning from
  one (`--init-from`), keeps the rule it was made with, and asking for the other rule is refused. `--neighbor-ties first` reproduces an old run.
  The two rules never share a graph or feature cache.
- **Continuing a folder made before the fix keeps its rule.** `-Resume`, `-TieFix` and a new cycle all start a folder's unfinished jobs again
  (never started, skipped, retried from scratch, new generations of an unfinished search). The runner first adds `--neighbor-ties first` to
  every crystal job of the folder that states no rule and records the search round's rule, so those jobs train like their finished siblings
  (a copy of the old plan.json is kept; finished runs are unchanged). Every crystal job planned from now on states its rule.
- **Nothing measured earlier is deleted or rewritten.** Reports say which rule the networks and trees of each crystal section used (a line
  under each network-versus-trees section, a column in the fine-tuning table, a line per search round, the split label in the intervals
  table) and flag comparisons that mix the two.
- `python -m gpu.tests.test_invariance` proves the property on four test crystals (worst change of a prediction: 0.00001 under the fixed rule, 0.35 under
  the original one, untrained networks). `python -m gpu.structure.invariance --run <run folder> --output inv.json` measures it for any finished run.

What the fix does to **accuracy** has to be measured, because three in four crystals now give the network a slightly different graph. On held-out
chemical systems it was measured on 2026-11-26 (exploratory, because that test split was scored in cycle 2; read in `docs/results/README.md`). The
formula-split, held-out-element, fine-tuning and search numbers are still original-rule numbers. The commands:
```
git pull
.\gpu\run_overnight.ps1 -TieFix -Rehearsal   # a few minutes (extends the newest rehearsal folder; its second cycle must have run BEFORE the fix)
.\gpu\run_overnight.ps1 -TieFix              # the real thing: ADDS to your newest real run folder
```
It trains the held-out-systems networks again (same seeds, epochs, settings and crystals; 10 network runs) and the trees on the same split, all under
the fixed rule. Any unfinished jobs of the folder run in the same session, under the rule they were planned with. It adds two sections to the report:
the fixed-rule numbers, and "Neighbour-rule fix", which compares fixed against original seed by seed on the same test crystals and shows how much one
network of each kind changes its predictions when a crystal is only rewritten. The comparison uses only runs whose recorded rule matches their side, so a
folder whose held-out-systems runs were made after the fix (a rehearsal made after the pull, say) has nothing to compare and the run says so instead
of starting. On the laptop (2026-11-26, two GPU jobs at a time) the 10 networks took 124 GPU-job minutes, about an hour
of wall-clock time; the guess beforehand was 2-3 hours. The results are read in `docs/results/README.md`. What it re-measures for `gpu/recipes.json`: the default-settings networks, the trees and their comparison on held-out systems, which covers the
bulk-modulus, shear-modulus and band-gap entries. It does not retrain the formation-energy entry's evolved settings (seeds 21/22), so the evidence that
they beat the defaults stays an original-rule measurement until a new search or finalist run. The nightly retrains every crystal task once under the
fixed rule by itself.

The fix is not a smooth cutoff: a neighbour just outside the 0.001 angstrom tolerance is still dropped whole.
