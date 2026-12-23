# Does the proposed measurement help? A simulation study

The rival-explanations page (`src/components/rival/`, `src/lib/rival/`) proposes where to measure next. This folder holds the one
check of whether that proposal is worth following. Every number here comes from **simulated measurements with the true law
known**. Nothing here is a laboratory result, and no comparison on laboratory data has been made.

## What was fixed before any run was looked at

By the author's account, fixed before the first full run. The repository cannot show that order: the script, the first run's
results and this file were first committed together. The header of `scripts/rival_simulation.mjs` lists the design; its
"post-hoc" line, and its "ends" strategy, were added after results had been seen, and its usage line shows `--runs 200` where the study used 400.

- Six scenarios: a true law, the rival laws listed, six (in one case five) starting measurements in a narrow part of the range,
  bell-shaped scatter. In five scenarios the true law is on the list; in the sixth it is not.
- Three ways of choosing the next measurement, four measurements each, one at a time: the page's proposal ("proposed"); four
  points evenly spaced over the range with both ends included, in a random order ("evenly spaced"); points drawn uniformly at
  random ("random").
- Added afterwards, post-hoc (DEC-050): a fourth way, "ends first": the two ends of the range, then the two evenly spaced points
  between them, in that order. It is not part of the design that was fixed before the first run; it was added after three runs had
  been seen, at the request of the person who asked for this study to be checked. See "Fourth run" below.
- Pairing: within a run the strategies share the starting measurements and the random error of the k-th added measurement.
- Outcome: "correctly decided" means the true law holds at least 95% of the evidence (the page's own mark).
- Primary comparison: proposed minus evenly spaced, share of runs correctly decided after two added measurements, pooled over the
  five scenarios with the true law listed; 95% interval by resampling runs within each scenario 2,000 times.
- 400 runs per scenario. One rehearsal of 3 runs was made first to see that the script ran; its numbers were not used.

Not fixed in advance, and so labelled where it appears: the "result outside every 99% range" check (`surprise()` in
`src/lib/rival/engine.js`) was written **after** the first results showed that the page decides for a wrong law when the true one
is not listed. It was measured by running the same script again into `posthoc_surprise/`. That rerun reproduced every number of the
first run exactly (same seeds), so the two summaries differ only by the added field.

## Results

The tables in this section are from the **first run**. After it, a code review found faults in the page's code, they were
corrected, and the study was run a second time with the script unchanged. A third run followed a change to the fitter's starting
points (DEC-049), and a fourth added a baseline (DEC-050). The page and the how-to guide quote the fourth run, because that is the
code they ship; the second and third are in "Run again after the review" below, and they give the same figures; the fourth is in
"Fourth run" below. The two runs agree to within 0.2 percentage
points on every pooled figure.

Share of runs correctly decided:

| Scenario (simulated, 400 runs each) | Added | Proposed | Evenly spaced | Random |
| --- | --- | --- | --- | --- |
| First-order growth (true) against second-order | 0 | 0.5% | 0.5% | 0.5% |
|  | 1 | 92% | 55% | 56% |
|  | 2 | 99% | 87% | 77% |
|  | 4 | 100% | 99% | 95% |
| Gordon-Taylor (true) against Fox and the linear rule | 0 | 13% | 13% | 13% |
|  | 1 | 48% | 26% | 16% |
|  | 2 | 93% | 44% | 21% |
|  | 4 | 99.5% | 95% | 38% |
| Hall-Petch (true) against inverse grain size | 0 | 52% | 52% | 52% |
|  | 1 | 100% | 78% | 68% |
|  | 2 | 100% | 87% | 75% |
|  | 4 | 100% | 100% | 86% |
| Langmuir (true) against Freundlich | 0 | 78% | 78% | 78% |
|  | 1 | 100% | 99% | 98% |
|  | 2 | 100% | 100% | 99.5% |
|  | 4 | 100% | 100% | 100% |
| VFT (true) against Arrhenius, log scale | 0 | 27% | 27% | 27% |
|  | 1 | 99.5% | 64% | 53% |
|  | 2 | 100% | 89% | 73% |
|  | 4 | 100% | 100% | 93% |

| Comparison (percentage points of runs correctly decided, pooled over the five scenarios) | Difference [95% interval] | One scenario at a time: clearly better in |
| --- | --- | --- |
| designed minus even after 1 | 23.4 [21.6, 25.4] | 5 of 5 (firstorder 36.8 [32.0, 41.5]; gordontaylor 21.8 [16.3, 27.3]; hallpetch 21.8 [18.0, 25.8]; langmuir 1.5 [0.5, 2.8]; vft 35.5 [31.0, 40.3]) |
| designed minus even after 2 (primary) | 17.0 [15.5, 18.5] | 4 of 5 (firstorder 12.5 [9.3, 16.0]; gordontaylor 49.0 [44.0, 54.3]; hallpetch 12.8 [9.8, 16.0]; langmuir 0.0 [0.0, 0.0]; vft 10.8 [7.8, 13.8]) |
| designed minus even after 4 | 1.1 [0.7, 1.6] | 2 of 5 (firstorder 1.5 [0.5, 2.8]; gordontaylor 4.3 [2.5, 6.3]; hallpetch 0.0 [0.0, 0.0]; langmuir 0.0 [0.0, 0.0]; vft 0.0 [0.0, 0.0]) |
| designed minus random after 1 | 29.7 [27.7, 31.8] | 5 of 5 (firstorder 35.8 [31.0, 40.5]; gordontaylor 31.8 [26.3, 37.3]; hallpetch 32.5 [28.0, 36.8]; langmuir 2.3 [1.0, 3.8]; vft 46.3 [41.3, 51.5]) |
| designed minus random after 2 | 29.3 [27.6, 31.1] | 4 of 5 (firstorder 22.0 [18.3, 26.5]; gordontaylor 72.3 [68.0, 76.5]; hallpetch 24.8 [20.8, 29.3]; langmuir 0.5 [0.0, 1.3]; vft 27.3 [23.0, 31.8]) |
| designed minus random after 4 | 17.7 [16.4, 18.9] | 4 of 5 (firstorder 5.5 [3.3, 7.8]; gordontaylor 61.8 [56.8, 66.3]; hallpetch 14.0 [10.8, 17.5]; langmuir 0.0 [0.0, 0.0]; vft 7.0 [4.5, 9.5]) |

| True law not listed (True law not listed: Sips data, Langmuir against Freundlich) | After 1 added | After 2 | After 4 |
| --- | --- | --- | --- |
| A wrong law holds at least 95% (proposed points) | 100% | 100% | 100% |
| The pattern-in-misses check flags the leader (proposed points) | 0% | 0% | 97% |
| Post-hoc: a result outside every 99% range, so far (proposed points) | 1% | 1% | 1% |

| Post-hoc check, true law listed: share of runs in which it fired at least once in four added measurements | Proposed | Evenly spaced | Random |
| --- | --- | --- | --- |
| First-order growth (true) against second-order | 6% | 4% | 4% |
| Gordon-Taylor (true) against Fox and the linear rule | 7% | 6% | 4% |
| Hall-Petch (true) against inverse grain size | 4% | 4% | 4% |
| Langmuir (true) against Freundlich | 6% | 5% | 4% |
| VFT (true) against Arrhenius, log scale | 4% | 4% | 3% |

| Stated chance that the first proposed measurement decides, against what happened | Runs not yet decided at the start | Stated (mean) | Happened |
| --- | --- | --- | --- |
| First-order growth (true) against second-order | 398 | 87% | 92% |
| Gordon-Taylor (true) against Fox and the linear rule | 350 | 32% | 48% |
| Hall-Petch (true) against inverse grain size | 185 | 100% | 100% |
| Langmuir (true) against Freundlich | 89 | 100% | 100% |
| True law not listed: Sips data, Langmuir against Freundlich | 385 | 97% | 100% |
| VFT (true) against Arrhenius, log scale | 294 | 67% | 100% |

## What this does and does not show

- **Clearly better than a random order; barely better than the two ends first.** Pooled over the five scenarios, the proposed
  measurements are clearly better than evenly spaced ones taken in a random order (limit 3) after one and after two added
  measurements; one scenario at a time, in five of five after one and in four of five after two (in the fifth, Langmuir against
  Freundlich, both had reached 100%). But against a baseline that measures both ends of the range first (post-hoc, DEC-050, "Fourth
  run" below), the pooled lead after two added measurements is 0.9 points [0.3, 1.5]: clearly better pooled, by under one point;
  one scenario at a time clearly better in 1 of 5 and clearly worse in 1 of 5. Most of the headline gain is therefore the value of
  measuring both ends, which needs no tool. After four added measurements the pooled difference from evenly spaced points is about
  one percentage point: four evenly spaced points with both ends included nearly catch up. The gain is in how few measurements
  are needed, not in where one ends up.
- **Against random points**, pooled, the proposed ones are clearly better at one, two and four added measurements; one scenario
  at a time, in five, four and four of five.
- **When the true law is not listed, the page decides for a wrong one**, as it must: the shares add up to 100% over the list.
  The pattern-in-misses check did not flag this after one or two added measurements and did after four. The post-hoc check did
  not help in this scenario: it fired about as rarely as it does when the true law is listed. Following the proposal brought the
  wrong verdict sooner: after one added measurement in 100% of runs, against 74.5% with evenly spaced and 85% with random points.
  The fit check fired only once ten measurements were in, under every strategy: in none of the runs with nine or fewer, and with
  ten in 97% (proposed), 97% (evenly spaced) and 85.5% (random). Both runs of the study give these numbers.
- **The stated "chance it decides"** was below what happened in every scenario where the two differ. The true law was fixed in each
  scenario, while that number averages over which law is true, so this is not a proper test of it.

Limits a reviewer would raise first:

1. The scenarios were chosen by the author of the tool. All start from a narrow range, which is where a designed point helps most.
   Data already spread over the whole range would show a smaller gain. Where one listed law contains another (Arrhenius in VFT;
   the linear rule and Fox in Gordon-Taylor), the larger law is the true one. Had the simpler one been true, it could not have
   reached the 95% mark: with n measurements BIC lets it lead by at most the square root of n to 1 (71% with 6, 76% with 10).
2. The scatter is bell-shaped, independent and of the stated kind. Real instruments drift and produce outliers.
3. The headline baseline takes four evenly spaced points, both ends included, in a random order. After two added measurements it
   had both ends of the range in only 338 of the 2,000 runs with the true law listed. A baseline that measures both ends first was
   therefore added afterwards (post-hoc, DEC-050; "Fourth run" below). Against it the pooled lead after two added measurements is
   0.9 points [0.3, 1.5]. A person who knows the system might choose better still, and the scenarios (limit 5) favour measuring
   the ends.
4. One "true law not listed" scenario is one case, not a rate.
5. All five scenarios start from measurements in a narrow part of the range and give the page a range to plan over, where the two
   ends are the obvious next choice. How the proposal compares where the ends are not the obvious choice has not been tested.
5. Nothing here has been tried in a laboratory.
6. The lists of rivals were fixed by hand, two or three laws each. The page's own search ("Find rivals for me"), which fits every
   equation of the library, was not part of the study. With six to ten measurements it often offers a law that fits better than
   the true one, and once its offers are added the true law reaches 95% far less often. That was seen in exploratory runs made
   after these results (not kept in the repository); it is not measured here.

## Run again after the review (2026-12-12)

A review of the code behind the page (reviewers reading the fitter, the statistics, the equation library and the page) found
faults, and they were corrected. The corrections that can move a number in this study: the fitter (damping for each fitted number
separately, limits on fitted numbers, numbers that enter an equation linearly solved exactly); the calculation of how much a
measurement is expected to settle; which candidate points are considered (round values across the range in place of 241 evenly
spaced ones, and none where a listed equation has no value or its curve is not determined by the measurements); and two listed
equations that are the same curve being counted once.

What did not change between the two runs: `scripts/rival_simulation.mjs` (not edited), so the scenarios, the seeds, the three ways
of choosing a point, the outcome, the primary comparison and the pass rule are those fixed before the first run.

What a reader should know: the second run was made after the first run's results had been seen. The corrections came from reading
the code, not from these numbers, and nothing was tuned on them; but the order is as stated, and only the first run was made
blind. The post-hoc check stays post-hoc in both.

| Comparison (percentage points, pooled over the five scenarios) | First run | Second run (after the review) |
| --- | --- | --- |
| designed minus even after 1 | 23.4 [21.6, 25.4]; clearly better in 5 of 5 | 23.5 [21.7, 25.4]; clearly better in 5 of 5 |
| designed minus even after 2 (primary) | 17.0 [15.5, 18.5]; clearly better in 4 of 5 | 17.0 [15.4, 18.6]; clearly better in 4 of 5 |
| designed minus even after 4 | 1.1 [0.7, 1.6]; clearly better in 2 of 5 | 1.1 [0.7, 1.6]; clearly better in 2 of 5 |
| designed minus random after 1 | 29.7 [27.7, 31.8]; clearly better in 5 of 5 | 29.8 [27.8, 31.8]; clearly better in 5 of 5 |
| designed minus random after 2 | 29.3 [27.6, 31.1]; clearly better in 4 of 5 | 29.3 [27.6, 31.1]; clearly better in 4 of 5 |
| designed minus random after 4 | 17.7 [16.4, 18.9]; clearly better in 4 of 5 | 17.7 [16.4, 18.9]; clearly better in 4 of 5 |

The verdicts are the same in both runs: clearly better than evenly spaced points in a random order, pooled, after one and after
two added measurements (one scenario at a time in 5 of 5 and 4 of 5), about one percentage point after four, and a wrong law
reaching 95% in every run when the true law is not listed. All of it is simulated.

**Third run, after the units change (DEC-049).** The fitter's random starting points were changed to follow the units of the data
(review finding numerics-2), and the study was run once more into `after_units/`, script unchanged. Every pooled comparison above,
every interval, every share of runs correctly decided, wrong or flagged (as printed, in whole percent) and every per-scenario
interval is the same as in the second run. What moved: the mean share of the true law, in the fourth decimal at most; where the
designed first point fell, in a few of the 400 runs of three scenarios; and the share of Hall-Petch runs whose leader was flagged
after four designed points, 2.75% to 2.5%. This run, too, was made after the earlier results were seen.

Second run in full:

| Scenario (simulated, 400 runs each) | Added | Proposed | Evenly spaced | Random |
| --- | --- | --- | --- | --- |
| First-order growth (true) against second-order | 0 | 0.5% | 0.5% | 0.5% |
|  | 1 | 92% | 55% | 56% |
|  | 2 | 99% | 87% | 77% |
|  | 4 | 100% | 99% | 95% |
| Gordon-Taylor (true) against Fox and the linear rule | 0 | 12% | 12% | 12% |
|  | 1 | 48% | 26% | 16% |
|  | 2 | 93% | 44% | 21% |
|  | 4 | 99.5% | 95% | 38% |
| Hall-Petch (true) against inverse grain size | 0 | 52% | 52% | 52% |
|  | 1 | 100% | 78% | 68% |
|  | 2 | 100% | 87% | 75% |
|  | 4 | 100% | 100% | 86% |
| Langmuir (true) against Freundlich | 0 | 78% | 78% | 78% |
|  | 1 | 100% | 99% | 98% |
|  | 2 | 100% | 100% | 99.5% |
|  | 4 | 100% | 100% | 100% |
| VFT (true) against Arrhenius, log scale | 0 | 27% | 27% | 27% |
|  | 1 | 99.5% | 64% | 53% |
|  | 2 | 100% | 89% | 73% |
|  | 4 | 100% | 100% | 93% |

| Comparison (percentage points of runs correctly decided, pooled over the five scenarios) | Difference [95% interval] | One scenario at a time: clearly better in |
| --- | --- | --- |
| designed minus even after 1 | 23.5 [21.7, 25.4] | 5 of 5 (firstorder 36.8 [32.0, 41.5]; gordontaylor 22.0 [16.5, 27.5]; hallpetch 21.8 [18.0, 25.8]; langmuir 1.5 [0.5, 2.8]; vft 35.5 [31.0, 40.3]) |
| designed minus even after 2 (primary) | 17.0 [15.4, 18.6] | 4 of 5 (firstorder 12.5 [9.3, 16.0]; gordontaylor 49.0 [44.0, 54.3]; hallpetch 12.8 [9.8, 16.0]; langmuir 0.0 [0.0, 0.0]; vft 10.8 [7.8, 13.8]) |
| designed minus even after 4 | 1.1 [0.7, 1.6] | 2 of 5 (firstorder 1.5 [0.5, 2.8]; gordontaylor 4.3 [2.5, 6.3]; hallpetch 0.0 [0.0, 0.0]; langmuir 0.0 [0.0, 0.0]; vft 0.0 [0.0, 0.0]) |
| designed minus random after 1 | 29.8 [27.8, 31.8] | 5 of 5 (firstorder 35.8 [31.0, 40.5]; gordontaylor 32.0 [26.5, 37.5]; hallpetch 32.5 [28.0, 36.8]; langmuir 2.3 [1.0, 3.8]; vft 46.3 [41.3, 51.5]) |
| designed minus random after 2 | 29.3 [27.6, 31.1] | 4 of 5 (firstorder 22.0 [18.3, 26.5]; gordontaylor 72.3 [67.8, 76.5]; hallpetch 24.8 [20.8, 29.3]; langmuir 0.5 [0.0, 1.3]; vft 27.3 [23.0, 31.8]) |
| designed minus random after 4 | 17.7 [16.4, 18.9] | 4 of 5 (firstorder 5.5 [3.3, 7.8]; gordontaylor 61.8 [56.8, 66.3]; hallpetch 14.0 [10.8, 17.5]; langmuir 0.0 [0.0, 0.0]; vft 7.0 [4.5, 9.5]) |

| True law not listed (True law not listed: Sips data, Langmuir against Freundlich) | After 1 added | After 2 | After 4 |
| --- | --- | --- | --- |
| A wrong law holds at least 95% (proposed points) | 100% | 100% | 100% |
| The same, evenly spaced points | 74.5% | 100% | 100% |
| The same, random points | 85% | 98.5% | 100% |
| The fit check flags the leader (proposed points) | 0% | 0% | 97% |
| The same, evenly spaced points | 0% | 0% | 97% |
| The same, random points | 0% | 0% | 85.5% |
| Post-hoc: a result outside every 99% range, so far (proposed points) | 1% | 1% | 1% |

| Post-hoc check, true law listed: share of runs in which it fired at least once in four added measurements | Proposed | Evenly spaced | Random |
| --- | --- | --- | --- |
| First-order growth (true) against second-order | 6% | 4% | 4% |
| Gordon-Taylor (true) against Fox and the linear rule | 6% | 6% | 4% |
| Hall-Petch (true) against inverse grain size | 4% | 4% | 4% |
| Langmuir (true) against Freundlich | 6% | 4% | 3% |
| VFT (true) against Arrhenius, log scale | 4% | 4% | 3% |

| Stated chance that the first proposed measurement decides, against what happened | Runs not yet decided at the start | Stated (mean) | Happened |
| --- | --- | --- | --- |
| First-order growth (true) against second-order | 398 | 87% | 92% |
| Gordon-Taylor (true) against Fox and the linear rule | 351 | 32% | 48% |
| Hall-Petch (true) against inverse grain size | 185 | 100% | 100% |
| Langmuir (true) against Freundlich | 89 | 100% | 100% |
| True law not listed: Sips data, Langmuir against Freundlich | 385 | 97% | 100% |
| VFT (true) against Arrhenius, log scale | 294 | 67% | 100% |

**Fourth run, with an ends-first baseline (DEC-050).** A fourth strategy was added to `scripts/rival_simulation.mjs`: the two
ends of the range, then the two evenly spaced points between them, in that order ("ends first"). It uses no random numbers, so the
other three strategies are unchanged: in `after_endsfirst/` their per-run records are identical to the third run's in all 2,400
runs (checked), and so is every interval that does not involve the new arm. A second check: in the 190 runs where the evenly
spaced arm happened to measure the low end and then the high end, the new arm's records are identical through the second
measurement. The strategy was added after the earlier runs had been seen, so everything below is post-hoc; the pass rule and the
primary comparison (proposed minus evenly spaced after two) are unchanged.

| Share of runs correctly decided after two added measurements | Proposed | Evenly spaced (random order) | Ends first |
| --- | --- | --- | --- |
| First-order approach | 99.2% | 86.8% | 93.0% |
| Gordon-Taylor | 93.2% | 44.2% | 95.0% |
| Hall-Petch | 100% | 87.2% | 100% |
| Langmuir | 100% | 100% | 100% |
| VFT | 100% | 89.2% | 100% |

| Proposed minus ends first (percentage points, pooled over the five scenarios, post-hoc) | Difference |
| --- | --- |
| after 2 added measurements | 0.9 [0.3, 1.5]; one scenario at a time clearly better in 1 of 5 (first-order approach, 6.3 [3.8, 9.0]), clearly worse in 1 of 5 (Gordon-Taylor, -1.8 [-3.5, -0.3]), no clear difference in 3 of 5 (both at 100%) |
| after 4 added measurements | 0.8 [0.4, 1.2]; clearly better in 2 of 5 (first-order approach 1.0 [0.3, 2.0], Gordon-Taylor 3.0 [1.3, 4.8]) |
| after 1 added measurement | 24.4 [23.2, 25.5]; not a fair test: by then the ends-first arm has measured only the low end |

Read plainly: pooled, the proposal is clearly better than measuring both ends first, but by under one percentage point after two
and after four added measurements, and clearly worse in one scenario. Most of its 17-point lead over the evenly spaced points in a
random order is the value of measuring both ends of the range first. The five scenarios are the author's own and all start from a
narrow cluster, so this does not show that the planner is no better than the ends where the ends are not the obvious choice.

## Second test: where the two ends are not the obvious choice (fixed in advance)

The first study (above) could not say what happens where measuring the two ends is *not* the obvious move, and it ended with a
baseline that nearly matched the page (DEC-050, post-hoc). On 2026-12-23 the person asked for the fair test (DEC-051). Its design is in
`interior/PREREGISTRATION.md`, committed before the screen and before any strategy was run (`git log` shows the order: the
pre-registration, then `screen.json`, then the results); the script is `scripts/rival_interior.mjs`. Everything is simulated.

**What was fixed.** 22 candidates typed by hand: 11 pairs of laws (nine families), each with the first six measurements all at the low
end (`L`) or three at each end (`B`). A noise-free screen (no strategy run) kept a candidate only if the fitted rival and the truth
get at least 3 scatter units apart somewhere, and neither end of the range is within 80% of the best point. **8 of 22 passed, all `B`.
None of the 11 `L` candidates passed:** with the first measurements all at one end, the far end was always the best place or within 80% of it
(or the laws could not be told apart), which is why the first study's ends-first baseline was so hard to beat. The comparator is the
*largest-gap rule*: the point farthest from every measurement so far, ties to the lower x. Primary comparison: proposed minus largest-gap
rule, share of runs correctly decided after three added measurements, equal weight to each law pair, 95% interval from resampling the
pairs and then the runs (2,000 resamples). 400 runs per scenario.

**Result.** After three added measurements, pooled over the 8 scenarios: **0.7 [0.0, 2.3] percentage points: no clear
difference.** The lower end is zero because in about a third of the resamples (7/8 to the 8th power) the mixture, the only scenario clearly ahead, is not drawn, and
nothing left differs from zero by more than a fraction of a point. One scenario at a time, clearly better in 1 of 8 (the mixture), clearly worse in 0 of 8. The gain does not
reach the 3 points set in advance as worth following. After one added measurement 1.2 [0.0, 3.1] (clearly better in 2 of 8);
after two 2.0 [0.0, 6.0] (1 of 8); after four 0.9 [0.0, 2.8] (1 of 8); none of these pooled intervals is above zero.
After one or more added measurements, neither the proposed measurements nor the largest-gap rule left a wrong law at 95% in any run (`wrong` is 0 in the summary for both, at 1, 2, 3 and 4). Before any measurement was added, which is the same for every rule, a wrong law had reached 95% in Arrhenius 1.75% and first-order growth 1.25% of the runs.

| Scenario (both ends already measured; simulated, 400 runs each) | Best point, share of range | Proposed first point, median | Largest-gap rule's first point | Decided before any added | After 2: proposed / gap | After 3: proposed / gap | Proposed minus gap after 3 [95% interval] |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Gordon-Taylor (true) against Fox and the linear rule | 61% | 54% | 50% | 18.0% | 93.8% / 78.0% | 98.3% / 92.8% | 5.5 [3.3, 7.8] |
| Langmuir (true) against Freundlich | 16% | 18% | 40% | 89.8% | 100.0% / 100.0% | 100.0% / 100.0% | 0.0 [0.0, 0.0] |
| Sips (true) against Langmuir and Freundlich | 13% | 33% | 40% | 42.8% | 100.0% / 100.0% | 100.0% / 100.0% | 0.0 [0.0, 0.0] |
| VFT (true) against Arrhenius | 34% | 34% | 50% | 100.0% | 100.0% / 100.0% | 100.0% / 100.0% | 0.0 [0.0, 0.0] |
| Arrhenius (true) against a power law in T | 46% | 46% | 50% | 48.3% | 100.0% / 100.0% | 99.8% / 99.8% | 0.0 [0.0, 0.0] |
| First-order growth (true) against second-order | 25% | 29% | 47% | 2.5% | 99.8% / 99.5% | 100.0% / 99.8% | 0.3 [0.0, 0.8] |
| Exponential decay (true) against second-order decay | 9% | 9% | 47% | 99.8% | 100.0% / 100.0% | 100.0% / 100.0% | 0.0 [0.0, 0.0] |
| Power-law flow (true) against Bingham | 27% | 34% | 40% | 89.8% | 100.0% / 100.0% | 100.0% / 100.0% | 0.0 [0.0, 0.0] |

Where the proposal's first point falls matters less than it looks: its median is within 0.07 of the best point's position in 7 of the 8 scenarios
(Sips is the exception, 0.20 away), while the largest-gap rule's first point is the middle or near it. Yet in 5 of the 8 both rules decide every run by
the third added measurement (in 2 more all but one run of 400), so a better first point has little to win. Where it does win:
the mixture after two added measurements (15.8 [12.5, 19.3] points) and, after one added measurement, first-order growth (7.5 [5.0, 10.0]).
Split as fixed in advance: where the largest-gap rule's first point is already within 80% of the best (4 scenarios) the pooled difference after three is 1.4 [0.0, 4.3];
where it misses (4 scenarios) 0.1 [0.0, 0.3]; neither interval is above zero.

**Not to be quoted.** The differences against `ends`, `even` and `random` in this folder (for example 5.8 [0.1, 16.9] against `ends` after three) are
by construction: in a `B` layout `ends` measures the ends again. The largest-gap rule is the comparison that counts.

**What it does not show.**
- A ceiling: 2 of the 8 (VFT, decay) were already decided in at least 399 of 400 runs before any measurement was added, and 5 reach 100% for both rules by the third measurement. The screen checked that the laws could be told apart, not that the first measurements had not already told them apart. The pooled figure is diluted by these; I did not drop them afterwards (LES-032).
- One scenario carries the result. The mixture's lead after two measurements may owe something to the rule's tie-break (two equal gaps go to the lower x, which is farther from the best point, at 61% of the range, than the upper one); I did not rerun with the other choice. [Speculative] that it would shrink the lead; it cannot make the proposal look better.
- The screen picks scenarios by the same kind of separation the planner looks for, so it leans toward scenarios where the planner has something to find. 8 hand-picked set-ups, one noise level and shape each, bell-shaped scatter, a budget of four. The interval covers run-to-run chance and the choice among these law pairs, not the choice of the candidate list.
- No laboratory data. A person who knows more about a system than "the range" would do better than the largest-gap rule.

## Files

- `simulation_summary.json`: the summary of the first run.
- `posthoc_surprise/simulation_summary.json`: the same with the post-hoc field.
- `after_review/simulation_summary.json`: the summary of the second run, and `after_review/sim_<scenario>.json.gz`: every run of
  it.
- `after_units/simulation_summary.json`: the summary of the third run, and `after_units/sim_<scenario>.json.gz`: every run of it.
- `after_endsfirst/simulation_summary.json`: the summary of the fourth run (what the page and `docs/RIVALS_GUIDE.md` quote), and
  `after_endsfirst/sim_<scenario>.json.gz`: every run of it.
- `interior/`: the second test (fixed in advance). `PREREGISTRATION.md`, `screen.json` (the noise-free screen of all 22 candidates),
  `simulation_summary.json` (what the page and the guide quote for it), `sim_<scenario>.json.gz` for the 8 that passed.
- `posthoc_surprise/sim_<scenario>.json.gz`: every run of the rerun (which contains everything the first run did). The
  uncompressed per-run files are not in git.

Reproduce (about three minutes on four cores):

```bash
for s in langmuir vft firstorder hallpetch gordontaylor unlisted; do node scripts/rival_simulation.mjs --scenario $s --runs 400 --out /tmp/rival_check; done
```

```bash
node scripts/rival_simulation.mjs --combine --out /tmp/rival_check
```

The second test (`interior/`; about six minutes on four cores): `node scripts/rival_interior.mjs --screen`, then
`node scripts/rival_interior.mjs --scenario <id> --runs 400` for each of the eight ids in `screen.json` that passed, then `--combine` (all with `--out <folder>` to keep the committed files).

The seeds are fixed, so the same Node version and the same code give the same numbers (checked once: the rerun into
`posthoc_surprise/`). With the code as it is now, the commands reproduce `after_endsfirst/`, not the earlier runs. A different Node version
may round differently in the last digit of a fit and change a count by a run or two; that has not been tried.
