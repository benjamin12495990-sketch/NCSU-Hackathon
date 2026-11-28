# Model release contract

How a model gets from a training run to something a customer's app may use. **This is a design, not a description of what exists.**
Nothing in the repository writes or reads a release folder yet. The section "What exists today" says what there is to build on.

## Why it is needed

Models reach the app today by four routes, and none carries a version a researcher could quote:

| In the app | Where it comes from | What identifies it |
| --- | --- | --- |
| Concrete designer (expected and cautious strength) | `train/train.py`, files in `public/model/` | a training date in `metrics.json`; since 2026-11-28 the experiment plan also records the SHA-256 of both model files |
| Family pages (alloys, polymers, insulators) | no model file ships: the page trains its network in the visitor's browser (`src/lib/nnFamily.js`) from a data file written by each family's own scripts and `npm run family-files` | the data file itself |
| Pipeline pages, results (crystals, the results tables, the nightly dashboard) | the nightly GPU pipeline, then `gpu/export_site.py` on the training laptop | the run folder name and date in `public/pipeline/index.json` |
| Pipeline pages, "what if" models (corrosion, solid electrolytes) | two small tree models trained inside `gpu/export_site.py` itself, from data in the repository and not from a nightly run | only the time the export was made |

A lab that acts on a prediction needs to say later which model made it, what it was tested on, and where it may be trusted. A release
is the unit that answers those three questions.

## What exists today

- **A registry of current models** (`gpu/runs/pipeline/registry.json`, on the training laptop): per task, the data and recipe key, the
  run folder, the recommended model, its error and its 90% interval.
- **Recipes changed only by a reviewed commit** (`gpu/recipes.json`, DEC-018), and a rule that a recommendation is never chosen on test
  rows.
- **An exporter with self-checks** (`gpu/export_site.py`): the two small tree models it writes for the browser (corrosion, solid
  electrolytes) carry 12 check rows each, and `npm run pipeline-check` confirms the browser's arithmetic reproduces scikit-learn
  within 1.6e-7. The surfactant file it also writes is a table, not a model.
- **Labels the wording rules require** (`docs/AGENTS.md`): exploratory for a test split scored before; DFT-calculated, never measured.

What is missing: one folder per release that holds the model, the proof, and the terms together, and an app that refuses anything else.

## The release folder

One self-contained folder per release, never changed after it is written:

```
release-<family>-<version>/
  manifest.json
  model/         the files needed to predict, each with its SHA-256
  calibration/   what the intervals were calibrated on (summaries, not customer data)
  evaluation/    the report, the per-group results, and the results on selected candidates
  licenses/      every dataset behind the model, its licence and its credit line
```

No training rows go in unless their licence allows redistribution. Private data stays in the project; the manifest records its hash.

## manifest.json

The app reads this file first and refuses the release if the format version is unknown, a file's SHA-256 does not match, or the
inputs and units differ from what it is about to send. The values below are placeholders, not results.

```json
{
  "format_version": 1,
  "release_id": "concrete-strength-0.1.0",
  "created_utc": "<ISO-8601 time>",
  "task": {"family": "concrete", "target": "compressive_strength", "target_unit": "MPa",
           "label_kind": "measured | DFT-calculated", "conditions": {"age_days": "an input"}},
  "inference": {
    "runtime": "browser-trees-json | python",
    "entrypoint": "<for browser-trees-json: the function that reads this tree layout, see below; for python: module and function>",
    "files": [{"path": "model/expected.json", "sha256": "<64 hex characters>"},
              {"path": "model/preprocessing.json", "sha256": "<64 hex characters>"}],
    "check_rows": "model/checks.json"
  },
  "features": [{"name": "cement", "unit": "kg/m3", "type": "number", "trained_range": [0, 0]}],
  "training": {
    "source_commit": "<git commit>", "recipe_id": "<entry and version in gpu/recipes.json>", "seeds": [11],
    "data": [{"name": "<dataset>", "sha256": "<hash>", "licence": "<SPDX id>"}],
    "split": "<what a group is, and how groups were held out>"
  },
  "validation": {
    "report": "evaluation/report.md",
    "primary_metric": {"name": "MAE", "value": null, "unit": "MPa"},
    "test_status": "untouched | scored before (exploratory)",
    "supported_region": "<the inputs it was tested on, and the novelty limit>"
  },
  "uncertainty": {
    "method": "<method, and what it was calibrated on>",
    "nominal_level": 0.9,
    "observed_coverage": null,
    "selected_candidate_pass_rate": null,
    "selected_candidate_count": null,
    "abstention_rule": "<when the app must decline to rank a candidate>"
  },
  "redistribution": {"code_licence": "<SPDX id or 'not stated'>", "model_licence": "<SPDX id or 'restricted'>",
                     "rights_review": "<who checked, when>", "may_leave_the_team": false}
}
```

Three of those fields carry most of the weight:

- **`entrypoint`.** The app has two tree layouts and they are not interchangeable: the concrete models are read by `predict` in
  `src/lib/predict.js` (leaf values times a learning rate, inputs compared as 32-bit floats), the pipeline's models by `predictTrees`
  in `src/lib/pipeline.js`. Run through the wrong one, a model returns a number that looks like an answer and is not. A release for
  the concrete designer names `predict`; the check rows are what catch a mismatch.

- **`selected_candidate_pass_rate`.** Coverage measured over all held-out rows says little about the candidates an optimiser picks,
  because it picks the unusual ones. If this field is null, the app must not describe the interval as a candidate's chance of passing.
  The concrete designer's caveat already says so in words; a release makes it a rule.
- **`check_rows`.** A few inputs with the outputs the trainer got. The app predicts them at load time and refuses the release if they
  differ. `gpu/export_site.py` already writes such rows for its tree models.

## What the app must do with a release

- Return every prediction with the release id, the unit, the interval, whether the input is inside the supported region, and any
  reason for declining. Never a bare number.
- Write the release id into every candidate list and every experiment plan (`src/lib/experimentPlan.js` has the field, `release_id`,
  and fills it with null today).
- Never swap a release silently. Changing it is something the user does, and the app shows what changed.

## Gates before a release is made

1. The target, unit, group definition and inputs are written down.
2. The model and every baseline were scored on the same rows, with a stated tuning budget.
3. Calibration and novelty results come from held-out groups. A test split that was scored before is labelled exploratory.
4. The pass rate is measured on candidates chosen the way the app chooses them, or the release says it was not and the app makes no
   pass claim.
5. Every file has a recorded hash, and every dataset a licence and a credit line.
6. On a clean computer, the release loads and reproduces its check rows without the repository.
7. A person signs off the report, the supported region, the licence list and the wording the customer will see.

## First implementation

A final step after model selection in the nightly pipeline: fit once on the permitted data, write a new release folder, never
overwrite one. Do not build a release from cross-validation fold models; each was trained on a different subset and exists to score
the method, not to serve predictions. The concrete designer is the place to start, because it is the product candidate
(`docs/PRODUCT_AND_COMPANY_ROADMAP.md`) and its models are small trees the browser already runs.
