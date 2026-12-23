# Pre-registration: the fair test (the planner against a sensible person, where the ends are not the obvious choice)

Written 2026-12-23, and committed **before the screen below was run and before any strategy was run on any candidate**. The commit
order in git is the evidence of that; nothing here was edited afterwards except by a dated note at the bottom.
Everything is simulated measurements with the true law known. Nothing here is a laboratory result.

## Why this test

The study in `research/rival_models/README.md` found the page's proposed measurement clearly better than a random order by
17 points, but only 0.9 points [0.3, 1.5] better than a baseline that measured the two ends of the range first (DEC-050, post-hoc).
All five scenarios started from a narrow cluster and had a range, so the two ends were the obvious places to measure. This test asks the
question the earlier one could not: **where measuring the two ends is not the obvious move, does the proposal still beat a sensible
person?** The person who asked for this study said "Run fair test" on 2026-12-23.

## What is fixed here

**Candidates (typed in `scripts/rival_interior.mjs`, list `PAIRS`).** Eleven pairs of laws, taken by hand from `src/lib/rival/library.js`
across nine families, each with two layouts of the first six measurements: `L` (all six at the low end of the range) and `B` (three
at each end). That is 22 candidates. The laws and values were typed before the screen was run and were not changed after it.
Left out on purpose: Kwei (four parameters cannot be fitted to six measurements with enough degrees of freedom left to estimate the
scatter), and any scenario whose true law is not listed (the earlier study covers that; this test does not).

**The screen (no strategy is run, no random number is drawn).** For each candidate: take the true curve at the six first x values
without noise, fit each rival to it with the page's own fitter (`fitOne`), and measure how far rival and truth get apart over the
page's candidate grid, in units of the scatter (`z`). The *closest rival* is the one whose largest `z` is smallest. A candidate **passes**
if (a) its largest `z` is at least 3 (otherwise no one measurement could tell the two apart) and (b) `z` at each end of the range is at most 0.8
times the largest (so neither end is nearly the best place). Every candidate that passes is run, no cap; the others are reported in
`screen.json` and not run. The screen also records how good the largest-gap rule's first point is: `gapRatio` = its `z` over the largest `z`.

**Strategies (four added measurements, one at a time).** `designed`: the page's proposal. `gap`: **the comparator**, the point farthest
from every measurement so far (ties to the lower x), on the page's own candidate grid; it needs no random numbers and no knowledge of
the laws. It is what a careful person who knows only the range would do: it measures the far end from a low cluster, and the middle
once both ends are measured. It was invented *after* the ends-first result was seen, so its form is informed by that result, and
nothing else about it was tuned: it was not tried on any candidate before the commit of this file. For comparison with the earlier study the arms `ends`, `even` and `random` are kept
exactly as defined in `scripts/rival_simulation.mjs`. In a `B` layout `ends` measures the ends again, which is a poor choice there, so `gap` is the one that counts.

**Outcome.** "Correctly decided": the true law holds at least 95% of the evidence. Checked after 0, 1, 2, 3 and 4 added measurements.
**Runs.** 400 per scenario. The strategies share the starting measurements and the error of the k-th added measurement (the same pairing as before). Seeds are fixed in the script and do not overlap the earlier study's.

**Primary comparison.** `designed` minus `gap`, share of runs correctly decided **after 3 added measurements**, pooled over the scenarios that
passed, with equal weight to each law pair and, inside a pair, to each of its passing layouts. 95% interval by resampling the *law pairs*
(the two layouts of a pair share their laws, so they are not independent) and then the runs within every scenario, 2,000 resamples. Why 3: after 2 the `gap`
rule has only measured the ends, which just restates the earlier result; after 3 it has had one chance to go inside.

**Wording (the report's own three labels).** Whole interval above zero: "clearly better". Whole interval below zero: "clearly worse".
Interval includes zero: "No clear difference". Reported with the number of scenarios in which the difference alone is clearly
better and clearly worse (K of N). A gain counts as **worth following the page for** only if the lower end of the interval is at least
3 percentage points (an arbitrary size, fixed here; the earlier study called 0.9 points "clearly better", which is true and hardly matters).
If the interval is above zero but its lower end is under 3 points, the sentence says exactly that.

**Also reported, fixed in advance.** After 1, 2 and 4 added measurements; against `ends`, `even` and `random`; the interval resampling runs only (pairs held fixed);
and the primary comparison split in two: scenarios where the `gap` rule's first point is already within 80% of the best (`gapRatio` at least 0.8) and the rest.
Where the planner's first point falls (share of the range), against the `gap` rule's.

## What each result would mean

| Result of the primary comparison | What the page and the README will say |
| --- | --- |
| Clearly better, lower end at least 3 points | The proposal beats a careful person here; say how big and in how many scenarios |
| Clearly better, lower end under 3 points | Better, but by less than the size set as worth following |
| No clear difference | The proposal is no better than filling the largest gap; the case for the page rests on its stated evidence and on keeping the person from guessing, not on faster decisions |
| Clearly worse | The proposal is worse than a simple rule here; the page's wording and the guide change |

The README, the guide and the page's study note are updated to whichever row applies. They are not left saying the earlier headline.

## Limits known before the run

1. The screen picks scenarios by how far the fitted laws get apart, which is also what the planner looks for. It therefore leans toward scenarios where the planner has something to find. It is a fair test of *whether it finds it better than a simple rule*, not of how often such scenarios occur.
2. The 22 candidates are a hand-picked set of law pairs, not a sample of all science. The interval covers run-to-run chance and the choice among those pairs, not the choice of the candidate list.
3. In `B` layouts both ends are already measured, so the earlier ends-first baseline would be a poor choice there. `gap` stands in for it. A person who picks a smarter rule than `gap` would do better; a person who picks a worse one, worse.
4. Fixed noise levels and law values, one noise model (bell-shaped), a budget of four measurements. Real scatter differs.
5. No laboratory data. The `pilot/` folder is where that test would start.

## Run order

1. This file, the script and its static test are committed. 2. `--screen` is run and `screen.json` committed. 3. One rehearsal of 3 runs on one scenario times the job; its numbers are not looked at. 4. The passing scenarios are run, 400 runs each. 5. `--combine`. 6. Documents change.

## Reproduce

```
node scripts/rival_interior.mjs --screen
node scripts/rival_interior.mjs --scenario <id> --runs 400      # for each passing id
node scripts/rival_interior.mjs --combine
```
