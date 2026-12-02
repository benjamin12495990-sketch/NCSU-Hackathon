# Product and company roadmap

Written 2026-11-28. A plan for turning the research prototype into a tool a lab would pay for, and for forming a company around it.
It began as a review by a separate coding session, which worked from an older commit; this version was checked against the
repository as it is today, and the legal facts against the official pages linked below.

**This is not legal or tax advice.** The company steps list what to ask a lawyer and an accountant; they do not replace either.

Labels: **[Certain]** strong evidence, **[Likely]** evidence that is not proof, **[Speculative]** an educated guess.

## The one thing missing

**No evidence yet that the tool helps a lab choose better experiments.** [Certain] The repository shows how well models predict
held-out data. It does not show that the tool's top candidates meet a target more often, or in fewer trial batches, than the
shortlist a lab would have written anyway. That comparison is what a customer buys, so it is the first thing to produce.

## Where things stand

- **Concrete designer.** Generates recipes in the browser, predicts strength with two tree models, ranks by estimated CO2, shows the
  nearest measured mixes. Its cautious estimate sat below 87.7% of held-out results against a 90% aim (`public/model/metrics.json`).
- **Three family pages** (alloys, polymers, insulators) that train a small network in the visitor's browser; the alloy page also
  generates untested alloys.
- **Six more interactive pages** (corrosion, solid electrolytes, surfactants, crystals, a property finder, a nightly dashboard), fed by
  the nightly GPU pipeline through `gpu/export_site.py`. The corrosion and solid-electrolyte pages also propose candidates.
- **A nightly pipeline** that retrains what changed, adds seeds to the crystal ensembles when nothing did, and keeps a registry.
- **A first lab hand-off**: the concrete results can be saved as an experiment plan (JSON) and a lab sheet (CSV) with empty fields
  for measurements, and the app can run offline from a portable folder (`docs/LOCAL_APP.md`).
- **Known weak points.** On chemical elements held out of training, the crystal networks with learned element vectors lost to the
  tree baselines on all four properties; with atoms described by element properties the network was clearly better on formation
  energy only, and the trees stayed ahead on both moduli. The crystal and dielectric labels are DFT-calculated, not measured. A physics check found the live concrete trees
  predict higher strength after adding water in 12% of tested pairs (`docs/MODEL_UNDERSTANDING.md`).

## Steps, in order

### 1. Settle who owns it

Before any customer, any licence and any company. [Likely] This is the largest blocker that is not technical.

- The code was written by a team at a hackathon, with AI coding tools, in a repository on one member's account. Write down, and have
  every contributor sign, who owns the code and in what shares, and that each assigns their part to the company once it exists.
- Read the hackathon's rules and the university's policy on student work for anything about ownership. Not checked for this document.
- Choose a licence for the code, or state that all rights are reserved. Today the repository states neither (`docs/DATA_SOURCES.md`).
- Keep the credit for the methods text adapted from get-physics-done (Apache-2.0) in `docs/AGENTS.md`.

### 2. One pilot lab, one decision

Concrete first. It has a designer with a cautious estimate, measured strength data, and a lab test that is routine. The alloy,
corrosion and solid-electrolyte pages also propose candidates, but [Likely] checking one of those (a melt, an exposure test, a
synthesis) costs a lab more time and money than casting and crushing cylinders.

- Agree with one lab on one target (for example 28-day strength for one mix class), its available materials, a batch budget, and how
  it would normally choose trial mixes. Write the success measure down before anything is mixed.
- Compare the tool's shortlist with the lab's own, same number of batches each. Mix in random order; whoever tests the specimens
  should not know which list a mix came from.
- Measure: the share of mixes that meet strength and workability, the batches needed to find the first passing mix, and CO2 of the
  passing mixes using the lab's supplier figures.
- **Size it honestly.** With 10 mixes per list, 9 passing has a 95% interval of 60% to 98%. Telling 60% from 90% needs about 31
  mixes per list, and 70% from 90% about 62 (two-sided 5% test, 80% power). A 28-day cure makes each round five to six weeks. So a
  first pilot of 10 to 15 mixes per list is a demonstration and an estimate, not proof, and should be described that way.
- Do not claim more than was tested. One property, one material class and one lab's protocol support exactly that.

### 3. One path from training to the app

Today the models reach the app by four routes and none has a version (`docs/MODEL_RELEASE_CONTRACT.md`). Build the release folder
described there for the concrete designer first: model files with hashes, check rows, the evaluation, the licence list, and an app
that refuses a release it cannot verify. The experiment plan already has a `release_id` field waiting for it.

### 4. Uncertainty for the decision actually made

The 87.7% is an average over held-out mixes of every kind. The designer picks low-CO2 mixes, and nobody has measured how often the
cautious estimate holds for those. [Likely] it holds less often there, because the search favours mixes the model is optimistic about.

- Measure coverage and pass rate on candidates selected the way the app selects them, on held-out groups, without the sealed test.
- Report it by novelty band (step 5) with the number of cases and an interval.
- Until that exists, the app says the figure is an aggregate (it does, as of 2026-11-28) and makes no per-candidate promise.

### 5. Novelty, and declining to answer

Define "unlike the data" separately for each kind of input: distance to measured recipes and unseen material sources for concrete;
composition and process route for alloys; chemical system and element for crystals. Measure error and coverage in each band. Outside
the band where the evidence holds, the app should decline to rank, or show a clearly labelled exploratory list. The physics checks
proposed in `docs/MODEL_UNDERSTANDING.md` belong in the same gate.

### 6. From a shortlist to a lab workflow

Exists: the experiment plan and lab sheet, which keep the intended recipe apart from what was actually batched and how it was
cured; an evidence panel for each candidate (plain statements, the nearest tested mixes, the models and data behind the prediction);
and a note when the form no longer matches the list on the page. Next:

- a batch view to pick a small, varied set of candidates (by cautious estimate, novelty, and what the lab has in stock);
- the lab's own CO2 factors and material sources as inputs;
- reading results back in: check units, duplicates and test conditions, keep the raw file, and have a person approve before any
  measurement trains a model.

### 7. An app that runs on other computers

Exists: a portable folder that needs Python (`docs/LOCAL_APP.md`), checked on Linux only. Next, in order: check it on a clean Windows
and a clean Mac; a build that needs nothing installed; signed installers per operating system; a list of every dependency and its
licence. Ship model files only where the data's licence allows.

### 8. Interface

Keep `taste.md`. The first screen should be a short brief (target, age or condition, materials, hard limits) with everything else
behind one labelled control. Wherever a number appears, say whether it is a prediction, a calculation or a measurement. Test with
researchers: can they tell prediction from measurement, see when a candidate is outside the evidence, and repeat a plan?

### 9. Scientific grounding for AI-assisted work

The rules are in `docs/AGENTS.md` (the five questions, the wording table, the unverified tag) and the open ideas in
`research/get_physics_done.md`. No model will "know all of physics" (`docs/MODEL_UNDERSTANDING.md`); the workable aim is that every
claim has a source and every mistake can be found.

### 10. Form the company

After step 1, and after talking to a lawyer and an accountant. The state depends on where the owners live and work; North Carolina
is used here only as an example, with facts read on the official pages on 2026-11-28:

- Articles of Organization: $125. Annual report: $200, due April 15 each year after the year of formation ($203 online by card).
  [NC Secretary of State fees](https://www.sosnc.gov/fees/by_title/_Business_Registration_limited_liability_companies),
  [annual reports](https://www.sosnc.gov/manual/launching_a_business/maintaining_registration).
- An EIN is free from the IRS, online, and comes after the state filing.
  [IRS: get an EIN](https://www.irs.gov/businesses/small-businesses-self-employed/get-an-employer-identification-number).
- Companies formed in the United States no longer file beneficial-ownership reports with FinCEN (final rule of 2026-08-11). Check
  again at the time of filing. [FinCEN](https://www.fincen.gov/boi).
- Then: an operating agreement signed by every member, a business bank account, bookkeeping, and state and local tax registration.
- An LLC does not settle who owns the code, does not by itself lower taxes, and does not protect against every liability.

### 11. Data work, last

Only after steps 3 to 6 are agreed. Every new source passes the merge rules in `research/data_sources.md`: open the record, read the
licence, remove overlaps, harmonise definitions, re-score with grouped splits. For a product, two rules are added: nothing under a
non-commercial licence and nothing whose terms forbid redistribution goes into a model that is sold; and customer data is used only
under a written agreement that says who owns it and what may be learned from it.

## Milestones

| Milestone | Delivers | Done when |
| --- | --- | --- |
| Ownership | A signed agreement and a code licence | Every contributor has signed |
| Pilot brief | One lab, one property, limits, the comparison and the success measure | The lab agrees before any result exists |
| Release path | A verified release folder for the concrete designer | The app refuses a broken release and reproduces the check rows |
| Decision uncertainty | Pass rate on selected candidates, by novelty band | It is measured on held-out groups, or the app declines |
| Lab workflow | Plan out, results back in | A researcher repeats a plan and reads the evidence correctly |
| Local app | A build that needs nothing installed | It starts on a clean Windows and Mac |
| Company | State, agreement, EIN, bank account | A lawyer and an accountant have reviewed it |

## Decisions only the team can make

1. Who owns the code, and under what licence it is shared.
2. Which lab, and which single decision, for the pilot.
3. Which operating systems the app must support first.
4. Where and when to form the company.

## What would change this plan

- A pilot in which the tool's shortlist does no better than the lab's: stop product work and return to the models.
- A lab that will share its own mix records: step 11 moves up, because local data is the fastest way to earn that lab's trust.
- A finding that the cautious estimate holds as well for selected candidates as for the rest: step 4 shrinks to a check.
