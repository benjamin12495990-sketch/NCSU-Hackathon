# How to use the Rival explanations page

You have a few measurements and an equation you believe explains them. This page fits that equation, brings in other equations
that explain the same measurements about as well, and tells you which one measurement to make next so that the result tells them
apart. This guide shows how to use it, first on a built-in example and then on your own numbers.

**How far to trust it.** The page has been tested on simulated measurements only; nothing has been tried in a laboratory. Section 7
says what that test showed and where the page is known to go wrong. Every "expects" value on the page is a prediction from a fitted
equation, not a measurement.

Every number and sentence quoted from the page in sections 3 and 4 was read off the page on 2026-12-12.
`src/lib/rival/guide.test.mjs` works the numbers and the verdict sentences out again from the page's code and fails if they
change. The rest of the wording it compares with its own copy, so a sentence reworded on the page alone would not make it fail.

**Two kinds of numbering.** The page numbers its own five parts (1. Your measurements … 5. Record the result) and calls them
steps. This guide writes "step 3 of the page" for those, and "section 3" for a section of this guide.

## Contents

1. [When to use it, and when not](#1-when-to-use-it-and-when-not)
2. [Open the page](#2-open-the-page)
3. [A five-minute tour, with no data of your own](#3-a-five-minute-tour-with-no-data-of-your-own)
4. [Use it on your own measurements](#4-use-it-on-your-own-measurements)
5. [Everything on the page, part by part](#5-everything-on-the-page-part-by-part)
6. [Messages, and what to do about them](#6-messages-and-what-to-do-about-them)
7. [What the page cannot tell you](#7-what-the-page-cannot-tell-you)
8. [Good habits](#8-good-habits)
9. [Words the page uses](#9-words-the-page-uses)

## 1. When to use it, and when not

Use it when all of these hold:

- You measured **one quantity** against **one thing you set**: uptake against pressure, strength against grain size, conductivity
  against temperature, a signal against time.
- You have at least **four measurements**. Fewer can be fitted, but the page cannot look for rivals; with four it tries only the
  equations with one or two fitted numbers.
- You can write down at least one **equation** you think the measurements follow, or pick one from the library.
- You can make **more measurements**, and want to know which one is most worth making.

Do not use it for these:

- **More than one input.** The page handles a single input column. If you changed temperature and pressure together, it cannot
  separate them.
- **Proving a mechanism.** An equation that wins here describes these measurements better than the others on the list. Whether its
  mechanism is the real one is a separate question that a curve cannot answer.
- **Finding the right law from nothing.** The page compares the equations that are listed. If the right one is not on the list,
  the page still picks a winner, and it will be wrong (section 7).
- **Measurements whose error changes during the session**: an instrument that drifts, or samples that age while they wait. The
  page assumes each measurement scatters independently around the true curve.

## 2. Open the page

- **On the web site.** The repository's README gives the site's address as `https://ncsu-hackathon.vercel.app`. The page is on it
  only once the change that adds it has been merged and published; this guide was written before that and has not seen it there.
  On the site, press the button with three bars at the top left (it carries no text; a screen reader calls it "Choose a
  simulation"), then the last entry in the list (scroll down to it), **Rival explanations (any data)**. The page's address ends in `#/rivals`.
- **On your own computer.** You need Node.js (the page was built and tested with version 22). In a copy of the repository (`git clone https://github.com/benjamin12495990-sketch/NCSU-Hackathon`) run
  `npm install` once, then `npm run dev`, and open <http://localhost:5173/#/rivals>.

The first visit shows a built-in example.

**Your numbers stay on your computer.** The fitting runs in your browser. Nothing you type is sent anywhere. The page keeps your
work in the browser's own storage, so it is still there, with the example it started from, when you reload or come back on the same
computer and browser. That storage is not a backup: clearing the browser's site data removes it, and a private window keeps
nothing. Use **Save project** for a file you can keep (section 5.1).

**On a phone** the page works, but the plot and the wider tables do not fit the screen: drag them sideways. The page says so above
them.

## 3. A five-minute tour, with no data of your own

This tour uses the simulated example, because it can make the proposed measurement for you. The numbers in it are **simulated, not
measured**. Section 9 explains the words the page uses ("share of the evidence", "settle", "90% range").

1. At the top, open the **Example** list and choose **Ionic conductivity against temperature (simulated, so you can run the
   measurements)**. If the page asks whether to replace what is there, agree. (To start this tour again later, choose another
   example first and then this one: choosing the entry that is already selected does nothing.)

2. Look at **1. Your measurements**. Six rows: temperatures from 340 to 400 K and a conductivity for each. The box "The scatter
   grows with the value (fit on a log scale)" is ticked, because in this example the error of a measurement is a percentage of its
   value (4% of each one), not a fixed amount.

3. Look at **2. The explanations**. Two are listed, each with a letter: **A** Arrhenius and **B** Vogel-Fulcher-Tammann (VFT).
   Under each is its equation and the numbers the fit found for it. Next to each name (under it, on a phone) is its share of the evidence:
   A 40%, B 60%. Both carry the label "too few points to check the fit", which is normal for six points (section 5.3).

4. Read **3. Where things stand**:

   > No clear difference between Vogel-Fulcher-Tammann (VFT) and Arrhenius (1.5 to 1). These measurements cannot tell them apart.

   "1.5 to 1" means that B holds one and a half times the share of A (60% against 40%). Both curves pass through the six points
   (the plot in step 4 of the page shows them). Nothing in the data so far says which is right. The table under the sentence has
   technical columns as well (BIC, AICc, Misfit p, Starts agreeing); the note under the table and section 5.5 say what they are.
   You do not need them for this tour. The last line of step 3 of the page, "Scatter of one measurement: 2.5% of the value", is
   the page's own estimate, although the example was made with 4%: six points give only a rough estimate of the scatter.

5. Read **4. The measurement that would tell them apart**:

   > Measure at T = 260 K. This one measurement is expected to settle 75% of the open question, with a 52% chance of leaving one
   > explanation with at least 95%.

   In plain words: the result is expected to remove three quarters of the doubt about which of the two is right, and about one
   time in two it will leave one of them with at least 95% of the evidence, which the page calls decided (section 9).

   The plot shows why. Inside the measured range the two curves lie on top of each other; towards 260 K they separate. The table
   under the plot says what each explanation expects there: A about 0.00033 S/cm, B about 0.00012 S/cm. Those are predictions.
   Next to each is a 90% range. B's range is much the wider of the two: six points at the warm end leave its curve loosely pinned
   down at the cold end.

   Under the boxes "Lowest T you can set" and "Highest" (the range the plan may choose from, which this example fills in as 260
   and 420) the page adds a warning: "Proposed point 1 lies far outside what you measured (340 to 400 K)… The plan
   trusts every listed equation all the way there. If you do not, narrow the range." Take it seriously with your own data. Here the
   range is part of the made-up example, so carry on.

   ![The plan for the simulated example: two fitted curves that separate at low temperature, and a marked line at 260 K](rivals_guide/tour-plan.png)

6. Try a point of your own. In **A point you had in mind**, type `410`. The page answers:

   > A measurement at T = 410 K is expected to settle 15% of the open question; the proposed point, 75%. A result at your point is
   > expected to tell less than half as much as one at the proposed point.

   A measurement at 410 K is easy to make, because it is next to the ones already made, and it would tell you little, for the same
   reason. Clear the box again.

7. Go to **5. Record the result**. On the line "T = 260 K" press **Simulate it**. (The other button, **Simulate at this point**,
   belongs to the "Another point" line below it.) The example draws a value from its hidden law, as if you had made the
   measurement. A seventh row appears in the table of step 1 of the page, marked "simulated". On a freshly loaded page the value is
   about 0.0000185 S/cm; if you have pressed the button before, yours will differ a little. That is lower than either explanation
   expected, but inside B's 90% range and far outside A's.

8. Read **3. Where things stand** again:

   > Very strong evidence for Vogel-Fulcher-Tammann (VFT) over Arrhenius (more than 1,000 to 1), if one of the listed explanations
   > is right.

   One measurement in the right place did what the six before it could not. Under "How the evidence moved", in step 5 of the page,
   the table shows the shares before and after: 40% and 60%, then under 1% and over 99%. Its last column, "Expected beforehand by",
   names B: the result lay inside what B expected and outside what A expected.

   ![The record of the simulated example: the shares before and after the added measurement](rivals_guide/tour-history.png)

9. **4. The measurement that would tell them apart** now says there is nothing left to plan, and names the hardest test of the
   verdict: the point where the leader and the runner-up still differ most (here, T = 305 K). The plot marks it "check". If you
   can afford one more measurement, that is the one to make; its result goes on the "Another point" line. In this example you
   can simulate it: type `305` in the first box of that line and press **Simulate at this point**.

That is the whole loop: **fit, compare, measure where the page says, record, repeat.** Note the last words of the verdict: "if one
of the listed explanations is right". The page cannot check that for you.

## 4. Use it on your own measurements

To practise, use the made-up numbers below (a signal fading with time; they are not from any experiment), or use your own. Section 9 explains the words the page uses.

```
time	signal
0	100.9
2	93.1
4	89.6
6	82.4
8	79.9
10	73.2
```

### Step 1. Enter the measurements

1. Press **Start with my own data**. If the page asks whether to replace what is there, agree. The page empties.
2. Copy your two columns from a spreadsheet, with or without a header line, and paste them into **Paste from a spreadsheet**. Press
   **Replace the table with this** (not "Add to the table", which appends to what is there and keeps the old column names). The
   page says what it read; for the practice numbers, "6 rows read; the first as 0 and 100.9; columns named time and signal."
   Compare the first row it names with your spreadsheet.
3. Check the names in **What you set (name)** and **What you measure (name)**. Without a header line the columns are called `x`
   and `y`. Give each a name of one word, with no unit in it, and type the units in the boxes next to them (for the practice
   numbers, `min` and `mV`). A one-word name such as `time` can be used in your own equations; the practice equation of step 2
   below uses `time` and is refused until the first column is called that.
4. Answer **How uncertain is one measurement?** If you do not know, leave it at "Not known: estimate it from the scatter". If you
   know it, say so (section 5.2): the page then has one thing fewer to guess.
5. Tick **The scatter grows with the value** only if you know the error is a percentage of the value, or your values span powers
   of ten. Every measured value must then be above zero: a row with a value of zero or below is left out, and the page says so.

### Step 2. List the explanations

Start with the equation you believe, then add rivals. There are three ways to add an explanation; the practice numbers use each
once.

1. **From the library.** Choose the kind of relationship, then the equation, then **Add this equation**. For the practice numbers:
   "Decay over time", then "Exponential (first order)". With one explanation listed, the page fits it and says there is nothing to
   compare it with.
2. **Your own equation.** Type a name and the equation, then **Add my equation** (or press Enter in the equation box). For the
   practice numbers, name it `Second order, my version` and type `s0 / (1 + k * time)`. Under the box the page says "Reads time as
   the measured input and will fit 2 numbers: s0, k." Read that line each time: a misspelt name shows up there as one more number
   to fit. Section 5.4 has the rules for writing equations.
3. **Let the page argue against you** (the box headed "Play devil’s advocate"). Press **Find rivals for me**. The page fits the library equations that suit your numbers,
   says how many it fitted and why it left the others, and lists up to five that your measurements cannot rule out, each with an
   **Add** button. For the practice numbers it lists two, and the first is a straight line: "No clear difference from Exponential
   (first order) (1.7 to 1)". Press **Add** next to it. The list stays open, so you can add another; what it says about each rival
   is from the moment of the search.

   ![The rivals the page found for the practice numbers, with an Add button next to each](rivals_guide/own-rivals.png)

Keep a plain shape such as the straight line on the list. If a straight line explains your measurements as well as your mechanism
does, your measurements are not yet evidence for the mechanism.

### Step 3. Read where things stand

For the practice numbers with the three explanations above, step 3 of the page says:

> No clear difference: 3 explanations are within 3 to 1 of each other (Exponential (first order) leads Second order, my version
> by 1.3 to 1). These measurements cannot tell them apart.

The shares are 42%, 33% and 25%. Six points over ten minutes do not even exclude the straight line.

The sentence is worded by how lopsided the evidence is (section 5.5). If the leading explanation itself misses your points by
more than chance allows, the sentence says that it "does not fit these measurements", and a line under it gives the check behind
that. Then perhaps none of the listed explanations is right, however far ahead the leader is. With
the practice numbers each explanation carries the label "too few points to check the fit" instead: six points with no known
error are too few for that check, so the warning cannot appear yet. That is a limit of six points, not a fault in the equations.

### Step 4. Plan the measurement

1. Type the **lowest** and **highest** value you can actually set, as numbers alone, without the unit. This matters more than
   anything else on the page. Left empty, the page assumes the measured range widened at each end by a quarter of its width but not past zero, and
   it says so. For the practice numbers, with nothing entered, the page proposes 12.5 min and expects that measurement to settle
   only 20% of the question.
2. Enter `0` and `60`, and a **smallest step** of `5` if your equipment moves in steps. Check that the plot now runs to your
   highest value. Only the second-order curve (B) is still in the picture there: the exponential (A) and the straight line (C)
   leave the bottom of the frame, each with its letter where it leaves, and the table under the plot gives their values. The
   page says:

   > Measure at time = 60 min. This one measurement is expected to settle >99% of the open question, with a >99% chance of leaving
   > one explanation with at least 95%.

   The table shows why: at 60 min the exponential expects about 16 mV, the second-order equation about 32 mV, and the straight
   line about −59 mV, and their ranges do not overlap. Whatever you measure there will favour one of them. (A signal of −59 mV may
   be impossible in your experiment. The page does not know that; you do, and it is one more reason to doubt the straight line.)

   ![The plan for the practice numbers: the three curves agree up to 10 min and part beyond it; the straight line and the exponential leave the frame, each carrying its letter where it leaves](rivals_guide/own-plan.png)

3. If you had another point in mind, type it in **A point you had in mind** to see how much it would settle by comparison.
4. Check that the proposed point makes sense. The proposal often lands at an end of the range you entered. Ask whether the
   equations are still meant to hold there and whether your equipment is reliable there. If not, narrow the range. The page warns
   when a proposed point lies further outside your measurements than their whole range is wide, as it does here for 60 min; it
   cannot know whether the equations hold there.
5. Optional: set **Measurements to plan** above 1 to plan a batch, or **Repeats at each point** above 1 if you will repeat each
   measurement. When the best second measurement is a repeat of the first, the page says so ("then again at 60 min").
   **Download lab sheet (CSV)** gives a file, `next-measurements.csv`, for the bench: the points, what each explanation expects,
   and an empty column for the result.

### Step 5. Record the result, and go round again

1. Make the measurement.
2. In **5. Record the result**, type what you measured next to the proposed point, as a number alone, and press **Add this
   result**. If you measured the point several times, type every value in the same box, separated by spaces: each becomes a row
   of its own, which is also what tells the page how large your scatter is. If you measured somewhere else, use the "Another
   point" line.
3. The page refits everything, updates the shares and proposes the next measurement. The row you added is marked "added" in the
   table of step 1 of the page. To try it with the practice numbers, enter `16.4` at 60 min: the page then reports very strong
   evidence for the exponential. (16.4 is made up, like the rest of the practice numbers.) Step 4 of the page now says there is
   nothing left to plan and names the hardest test of that verdict, at 30 min; and under "How the evidence moved" a chart and a
   table show the shares before and after your result.
4. If you planned a batch, enter the results one at a time. After each one the page plans afresh, so a later point of the batch
   may no longer be shown; enter its result on the "Another point" line.
5. **Stop** in one of four cases:
   - One explanation holds at least 95%, and it fits (its label in step 2 of the page is not a warning). The label "too few points
     to check the fit" is not a warning, but it means the fit has not been checked yet; after 16.4 the practice numbers still carry
     it. Make one more measurement, such as the hardest test the page names, or enter the error of one measurement in step 1 of
     the page: with eight points, or with a known error, the page checks the fit.
   - The page says the leading explanation "does not fit these measurements". A lead of any size decides nothing then.
   - A result lay outside what every listed explanation expected.
   - The best measurement left would settle only a few percent. Then these explanations cannot be told apart in the range you
     can reach, and that is the finding. This is the usual end when a rival contains your equation as a special case (the same
     equation with one more number to fit): with n measurements the simpler one can lead by about the square root of n to 1 at
     most. With 16 measurements that is about 4 to 1; 95% (19 to 1) would need about 19 × 19 = 361 measurements.

   In the second and third case the list may be missing the right explanation: check the measurement first, then press
   **Find rivals for me** again, or think about what else could be going on. If a plain shape (a quadratic, say) wins only after
   a surprising result, that is a reason to measure that point again, not a finding.
6. Press **Save project** before you leave. It downloads `rival-explanations-project.json`; **Open project** reads it back.

## 5. Everything on the page, part by part

### 5.1 The top of the page

| Control | What it does |
| --- | --- |
| **Example** | Loads one of four examples. Three use real published measurements; one is simulated and says so. To load again the example that is already selected, choose another one first. |
| **Start with my own data** | Empties the page. If there is work on the page (changed rows, or explanations you added) it asks first. |
| **Save project** | Downloads `rival-explanations-project.json`: your measurements, explanations and settings. |
| **Open project** | Loads a file saved with Save project. Any other file is refused with a message and nothing changes. |
| **how-to guide** (a link) | Opens this guide in a new tab. |
| **Presentation** (top bar of the site) | Hides the "Method, checks and sources" section and the technical columns of the tables. |

A reload keeps everything, including which example the work started from: the simulated example stays labelled as simulated.

### 5.2 Step 1 of the page: your measurements

- **The table.** One row per measurement. Type into a cell to change it; **+ Add a row** adds one; **×** removes one. Empty rows
  are ignored. Small labels at the end of a row say what happened to it:

  | Label | Meaning |
  | --- | --- |
  | incomplete | A cell is empty or is not a number alone. The row is not used, and the heading counts it. |
  | left out | The row is complete but cannot be used; the note under the table says why (a value of zero or below on the log scale, or no "±" when each row has its own error). |
  | added | You entered it in step 5 of the page. |
  | simulated | The simulated example drew it. It is not a measurement. |

- **Numbers** may be written as `12.5`, `12,5`, `1.25e-3` or `-4`. A unit after the number (`60 min`) or a space inside it
  (`1 200`) is not read as a number: the cell gets a red outline. `1,200` is read as 1.2, a decimal comma, not as twelve hundred, and the page says so.
- **Paste from a spreadsheet.** Two columns, or three if the third is the error of each value: the input first, then the value.
  The page keeps at most 2000 rows.
  A fourth column and beyond are not used, and the page says so; remove a column of running numbers before you paste, or it is
  taken for the input. When every row has a third column, the page switches "How uncertain is one measurement?" to "Known, a
  value for each row" and says so. Columns may be separated by tabs
  (what a spreadsheet gives you), semicolons, commas or spaces, and decimal commas are understood (`1 2,31` is 1 and 2.31, and
  so is `"1","2,31"` from a CSV file), but not when unquoted commas also separate the columns: `0,5,100,9` is read as 0 and 5,
  with an error of 100. A first
  line of words is taken as the column names; with spaces between the columns, each name must be one word (`time (min) signal
  (mV)` gives the names `time` and `(min)`). Lines that start with `#` are ignored; lines without two numbers are skipped and
  counted. The note under the box says how the first row was read: check it against your spreadsheet. **Replace the table with
  this** replaces the rows, takes the column names from the header line if there is one (and then empties the unit boxes), and
  clears the range you entered in step 4 of the page. The explanations you listed and the log-scale tick stay: to empty
  everything, press **Start with my own data** first.
  **Add to the table** appends and leaves the names alone. The table holds at most 2000 rows: a longer paste is cut, and the
  note says so. If you paste several cells into one cell of the table, the page moves
  them to the paste box and says so.
- **The scatter grows with the value (fit on a log scale).** Tick it when the error is a percentage of the value, or the values
  span powers of ten. Rows with a value of zero or below cannot be used then; the page leaves them out and says how many.
- **How uncertain is one measurement?**

  | Choice | When to use it | What you enter |
  | --- | --- | --- |
  | Not known: estimate it from the scatter | You have no error figure. | Nothing. The page uses the spread of repeated measurements once there are at least four repeats (four points measured twice, or one point five times), and otherwise how far the points lie from the best-supported curve. The shares judge each explanation by its own misses either way. |
  | Known, the same for every row | Your instrument has a stated error. | One standard deviation, in the unit of the value. On the log scale, a fraction: `0.05` means 5%. Left empty, the page estimates the error as for "Not known". Enter it honestly: an error entered too small makes every explanation look as if it misses (the label "its misses are larger than your errors allow"). |
  | Known, a value for each row | Each measurement has its own error. | A third column, "±", with the standard deviation of each row, in the unit of the value. This holds on the log scale too: type `0.0004`, not `0.05`, for 5% of a value of 0.008 (the page warns when an error is as large as its value). Rows without one are left out, and the page says how many. For a measurement not made yet the plan uses the middle value of the errors you entered. |

### 5.3 Step 2 of the page: the explanations

Each listed explanation shows:

- its **letter** (A, B, C…) and line style, which the plot and the tables use;
- its **share of the evidence**, once two or more explanations can be compared;
- **include**: untick to leave it out of the comparison without deleting it; **×** deletes it;
- its **equation** and the **fitted numbers**, each with "±" its standard error (a number the measurements do not pin down has
  no "±");
- small **labels**:

  | Label | Meaning |
  | --- | --- |
  | no pattern in its misses | The fit check passed. Its wording depends on what the page could check. With no error entered and no repeats: the points fall on both sides of the curve as chance would have it. |
  | its misses are no larger than your errors allow | The same, when you entered the error: the points lie as close to the curve as those errors predict. With eight or more points the pattern is checked too, and the label ends "and show no pattern". |
  | its misses are no larger than the scatter of your repeats | The same, when the scatter is known from repeated measurements. |
  | its misses may follow a pattern (p …), or: may be larger than your errors allow, or: than the scatter of your repeats explains | The fit check is in doubt: a right explanation gives misses like these less than 1 time in 20. "Pattern" means the points sit on one side of the curve in stretches; "larger" means they lie further from it than the errors allow. |
  | its misses follow a pattern (p …), or: are larger than your errors allow, or: than the scatter of your repeats explains | The fit check failed: less than 1 time in 100. Do not trust this explanation, even if it leads. |
  | …, but a result no explanation expected is in the table (step 3) | Added to a passed check while such a result is among the rows. That result has inflated the page's estimate of the scatter, so a pass means little. |
  | too few points to check the fit | With no known error, fewer than eight points and fewer than two repeats (two points measured twice, or one point three times), the check cannot be made. Not a fault of the equation. |
  | not judged: it has as many fitted numbers as there are measurements… | Such an equation passes through every point whatever the truth is. It cannot be compared. Add measurements. |
  | passes through every point exactly | The fit has no misses at all, so these numbers do not show how large the scatter is. Enter the error of one measurement in step 1 of the page if you know it. |
  | the same curve as B for these measurements: the two are counted once, under B | Two listed explanations are one equation under two names (or typed twice with other letters). Counted twice, that curve's share would be split in two. |
  | these measurements do not pin down all its parameters | Different values of its numbers fit equally well. The plot draws no shaded range where its curve is not pinned down, and no measurement is proposed there. |
  | the fit did not settle: read its numbers as rough | The search for the best numbers stopped early. Its share and its curve may be off. |
  | a parameter sits at its limit | A fitted number stopped at the edge of what the equation allows, often zero. The equation may be more flexible than the data need. |
  | a short citation, or "textbook form" | Where the library equation comes from. "Textbook form" means no source is cited for it. |

Up to twelve explanations can be listed.

**The library** has 53 equations in ten kinds:

| Kind of relationship (as in the list on the page) | The input is | Equations |
| --- | --- | --- |
| Plain shapes (no theory) | anything | constant, proportional, straight line, quadratic, power law, exponential, logarithmic, reciprocal, saturating hyperbola, exponential approach to a plateau |
| Temperature dependence (rates, conductivity, viscosity) | temperature in kelvin | Arrhenius, Arrhenius with a 1/T prefactor, Eyring, Vogel-Fulcher-Tammann, power law in T |
| Uptake that saturates (adsorption isotherms) | concentration or pressure | Henry, Langmuir, Freundlich, Sips, Tóth, Redlich-Peterson, Temkin |
| Growth toward a plateau over time | time from the start | first order, second order, Avrami, power law, logarithmic |
| Decay over time | time from the start | exponential, exponential to a floor, second order, stretched exponential, power-law decay, two exponentials |
| Property of a two-component blend or copolymer | fraction of component 2, from 0 to 1 | linear rule of mixtures, Fox, Gordon-Taylor, Kwei, linear with one interaction term |
| Strength against porosity | pore fraction, from 0 to 1 | Ryshkewitch, Balshin, Hasselman, Schiller |
| Concrete strength against water/cement ratio | ratio by mass | Abrams, Bolomey, Féret |
| Strength against grain size | grain size | Hall-Petch, inverse grain size, free exponent |
| Flow curves (shear stress against shear rate) | shear rate | Newtonian, power law, Bingham, Herschel-Bulkley, Casson |

A library equation uses its own letter for the input (`t` for time, `T` for temperature, `w` for a fraction). The page shows which
of your columns it stands for, for example "where t is time". The temperature equations expect kelvin. Arrhenius (both forms)
gives an activation energy in kJ/mol, Eyring an activation enthalpy in kJ/mol, Vogel-Fulcher-Tammann B and T0 in kelvin, and the
power law in T an exponent. The blend and porosity equations expect a fraction between 0 and 1, not a percentage. The Vogel-Fulcher-Tammann
equation has no value at or below its own fitted temperature T0, so no measurement is proposed there.

Some equations are in the library under more than one name: a straight line is also the Bingham flow law, a power law is also the
Freundlich isotherm. Listing two of them does not give two explanations. The page counts them once and says so.

**Find rivals for me** needs at least four measurements. It looks at every equation of the library. The first line of its answer
says how many it fitted, and how many it left because they are already listed, need more measurements than you have (it tries an equation only with at least two more measurements than the equation has fitted numbers), or have no
value at one of your input values (or could not be fitted). It shows up to five that stay within 20 to 1 of your
best listed explanation. For each it gives the library group it comes from, the other names the same equation has in the library,
where it stands ("ahead of", "no clear difference from", "behind… which is not enough to rule it out"), and where the two curves
differ most. An equation whose curve stays within half the scatter of one measurement from one already listed, or from one shown above it,
everywhere in your range, is not shown. The list stays
while you add rivals from it; it closes when the measurements or the scatter setting change. After you change the list of
explanations it says that its comparisons are out of date: press the button again.

A rival may carry a name from another field, such as a crystallisation law for adsorption data. That is not a claim about your
mechanism. It says that a curve of that shape follows your points, so your measurements do not yet exclude it.
With a handful of measurements, one of the many library equations often fits a little better than the right one, by chance or
because it contains the right one with one more number to fit. "Ahead of" in this list means it fits these points better, not that
it is more likely to be right.

### 5.4 Writing your own equation

- Write the thing you set as `x`, or as the name of its column if that name is one word (`time`, `T`, `pressure`). Use one of
  the two, not both: when the column name appears, `x` is a number to fit. Do not name a column after a letter of your equations
  or after a function. Use one or the
  other: in `a * x + b * time`, with the column called `time`, the page fits `x` as a number.
- **Every other name is a number for the page to fit.** `a * exp(-b * x) + c` has three: a, b and c.
- Names are case-sensitive: `K` and `k` are two different numbers.
- Use `+`, `-`, `*`, `/` and `^` for powers. Write every multiplication: `2 * x`, not `2x`. A raised digit works as a power: `x²`
  is `x^2`.
- Functions: `exp`, `ln` or `log` (natural logarithm), `log10`, `log2`, `sqrt`, `abs`, `sin`, `cos`, `tan`, `asin`, `acos`,
  `atan` (arctan works too), `sinh`, `cosh`, `tanh`, `erf`, `erfc`, and `pow(a, b)`.
- `pi` is the only built-in constant. Type other constants as numbers, for example `8.314` for the gas constant.
- `e^x` and `e^(-k * x)` are read as `exp(…)`, and the line under the box says so. Anywhere else, `e` is a name like any other.
- Use a decimal point in equations: `1.5`, not `1,5`.
- You may start with the name of what you measure and an equals sign, as in `signal = s0 / (1 + k * time)`. A function on the left
  (`ln(k) = …`) is refused: write the equation for the measured value itself, and tick the log-scale box in step 1 of the page if
  the fit should be made on the logarithm.
- At most 400 characters.

As you type, the line under the box either says what it understood ("Reads time as the measured input and will fit 2 numbers: s0,
k.") or says what is wrong.

The name of the measured input is fixed when you add the equation. If you rename the column afterwards, the equation keeps its
meaning, and its card says which letter stands for the column ("where time is t").

### 5.5 Step 3 of the page: where things stand

**The sentence.** Its wording depends on how many times more evidence the leading explanation has than the next one:

| The page says | The ratio is | Read it as |
| --- | --- | --- |
| No clear difference between A and B | under 3 to 1 | The measurements cannot tell them apart. |
| A is ahead of B, but not decisively | 3 to 1 or more, under 20 to 1 | Leaning. One well-placed measurement could reverse it. |
| Strong evidence for A over B | 20 to 1 or more, under 150 to 1 | A would be a reasonable working choice among those listed. |
| Very strong evidence for A over B | 150 to 1 or more | Among those listed, the measurements decide. |
| A leads B by … among the explanations listed, but it does not fit these measurements… That is not evidence that A is right. | 3 to 1 or more, and A fails the fit check | Nothing is decided. The list is probably missing the right explanation, or a measurement is off, or the errors you entered are too small. |
| A, the best supported explanation, does not fit these measurements… Nor do the measurements tell it apart from B. | under 3 to 1, and A fails the fit check | The same, and the listed explanations are not even told apart. |

The steps at 3, 20 and 150 are those usually taken from Kass and Raftery (1995), who give them for Bayes factors; the paper's
text was not checked for this page. The page calls a comparison **decided** when one explanation holds at
least 95% of the evidence; that mark is the page's own choice and has no citation, as are the 20 to 1 bar of Find rivals for me, the levels of 1 in 20
and 1 in 100 of the fit check, and the 99% range (`research/references/rival_models.md` lists them). A ratio
from 1,000 on is printed as "more than 1,000 to 1". A ratio just under 3, 20, 150 or 1,000 is printed with one more digit
(19.9 to 1, not 20 to 1), so the printed ratio always agrees with the wording. A share is never printed as 100% or 0%: the page writes ">99%" and "<1%",
because these figures are estimates.

Between two explanations, 95% is 19 to 1, just inside the "ahead, but not decisively" band. So for ratios from 19 to 20 the
sentence still says "not decisively" although one explanation already holds 95%, the page's mark for decided. With three or more
explanations the ratio compares only the first two, so "Strong evidence" can appear while the leader holds less than 95%.

**Lines under the sentence.**

- "…leads, but it misses the data in a way chance rarely produces": the fit check of the leader is in doubt (1 time in 20).
  Perhaps none of the listed explanations is right.
- "The check behind that: …": the test that the leader failed (1 time in 100) and its p value. `chi-square` compares the misses
  with the errors you entered, `lack-of-fit F` with the scatter of your repeats, and `runs` looks for stretches of points on one
  side of the curve. A p value is never printed below "p < 0.001".
- "Added measurement N… lay outside the 99% range of every listed explanation": a result no listed explanation expected. Check
  that measurement first. If it stands, the right explanation may not be on the list. In the simulation study this warning
  fired no more often when the right explanation was missing than when it was listed (section 7).
- "…passes through every measurement…": the leading fit has no misses, so the page cannot tell how large the scatter is. Enter
  the error of one measurement in step 1 of the page.
- "D (…) gives the same curve as B (…)… so the two are counted once": see the label in section 5.3.

**The table.** One line per explanation that could be compared:

| Column | Meaning |
| --- | --- |
| Share of the evidence | How the evidence divides among the explanations listed. The shares add up to 100%. |
| Fitted numbers | How many numbers the equation left to be fitted. |
| Typical miss | The usual distance between a point and the curve: in the unit of the value; or as a percentage on the log scale (as a factor, such as ×2.8, when it is large); or in multiples of your stated error (σ) if you gave one, where about 1 is what a right explanation gives. |
| BIC | A score that adds up the misses and a charge for each fitted number. Lower is better. The shares come from it. |
| AICc | A second score of the same kind with a smaller charge. Lower is better. It can rank the explanations the other way; where it does, read the comparison as open. |
| Misfit p | The p value of the fit check behind the label in step 2 of the page: the chance of misses at least this bad if the explanation were right. Under 0.05 the page warns. A dash means the check could not be made. |
| Starts agreeing | How many fitting runs, each from a different starting guess, ended at this fit. A low count is common for equations with several fitted numbers. |

The last four columns are hidden in Presentation mode.

**The line about scatter** says how large the page takes the error of one measurement to be and where that figure came from. On
the log scale it is a percentage of the value, or, when it is large, a factor ("a factor of 2.8 either way"). If each row has its
own error, the line gives the middle value of those errors: that is the error the plan gives a measurement not made yet, so the
ranges in step 4 of the page are too narrow wherever your own errors are larger than that.

### 5.6 Step 4 of the page: the measurement that would tell them apart

**The sentence** names the point to measure and gives two figures:

- **Settles N% of the open question.** How much of the present doubt about which explanation is right the measurement is expected
  to remove. A figure near 0% means the result would tell you almost nothing; near 100%, that it would settle the matter whatever
  it turns out to be.
- **An N% chance of leaving one explanation with at least 95%.** The chance that this one measurement finishes the job. It is a
  rough figure: section 7 says how it compared with what happened in the simulation study.

**The plot** has two views:

- **The fitted curves**: your points (open circles), points added on this page (filled), each explanation's curve with a shaded
  90% range, and numbered lines where to measure next. The shaded range shows only how well the curve itself is known, so it is
  narrower than the 90% ranges in the table, which also allow for the scatter of one measurement. The picture keeps to about one and a half times the spread of your
  measurements above and below them, so a curve that runs far away leaves the frame; it carries its letter at the place where it
  leaves, and the table has its value. Where the measurements do not pin a curve down, it has no shading. A line marked "check" is
  the hardest test of a decided verdict; a line marked "yours" is the point you typed.
- **Differences from A, magnified** (A stands for the leader's letter): the same, with the leading curve drawn flat, so that small gaps between curves can
  be seen. The grey band along the flat line of the leader shows where 90% of single measurements would fall if the leader were
  right. A rival's curve has to leave that band before one measurement can tell the two apart.

The strip under the plot shows, for every point of the range, how much one measurement there is expected to settle.

**The controls:**

| Control | What to enter |
| --- | --- |
| Lowest and Highest you can set | The real limits of your equipment and of the conditions in which the equations are meant to hold. Numbers alone, without the unit; the lowest below the highest. |
| Smallest step (optional) | If your equipment moves in steps (every 5 K, every 0.1 bar). The proposals then fall on multiples of the step, counted from zero (5, 10, 15 … for a step of 5, whatever the lowest value). Left empty, the page considers round values across the range (every 1 µm between 2 and 200 µm, every 0.005 between 0 and 1) and the two ends as you typed them. |
| Measurements to plan | 1 to 4. With more than one, each is chosen given the ones before it. |
| Repeats at each point | 1 to 5. Repeats shrink the error at a point; use them when single measurements are noisy. |
| A point you had in mind | Any value in the range. The page says how much a measurement there would settle, next to its own proposal. It uses the nearest point its plan looked at, and says which. |

An entry the page cannot use is outlined in red, and a line under the controls says what the page did instead. If an end of the
range is left empty, the page assumes it and says which value it took: the measured range widened at each end by a quarter of its
width, stopped short of zero, and kept within 0 to 1 while a library equation for a fraction is listed.

**The table** has one line per proposed point: what it settles (running total), the chance it decides, and what each explanation
expects there with a 90% range. One result in ten is expected to fall outside the range of the right explanation. Where two ranges
do not overlap, the result will favour one explanation whatever it is. The figures for two or more points together are estimated
from random draws, so their last digit is not exact.

**Lines under the controls** say what the plan left out or cannot vouch for:

- An explanation "has no value at N of the M points the plan looked at", or "the measurements do not pin down the curve of" one
  of them there. No measurement is proposed at such points.
- "C (…) is left out of the plan and of the table below": its share is under 0.01%, too small to matter to the choice of the
  next measurement. Its curve is still drawn.
- "Proposed point N lies far outside what you measured": the point is further from your measurements than their whole range is
  wide. The plan trusts every listed equation all the way there; whether they hold there is for you to judge.
- "A listed equation is written for a fraction (0 to 1), but the range entered here reaches outside 0 to 1".
- Above the proposal: "The best supported explanation does not fit the measurements (step 3)…". The plan then only chooses
  between curves that may all be wrong. Look for another explanation before spending a measurement on it.

When nothing can be planned, the page says what is missing (section 6). When one explanation holds at least 95% but another
still holds 0.01% or more, the page goes on proposing a measurement and starts the sentence with "One explanation already holds
at least 95% of the evidence. To test that lead, measure at …". Once every other explanation is under 0.01%, it plans nothing
("Nothing left to plan") and names instead the **hardest test of that verdict**: the point where the leader and the runner-up
differ most. If the leader is far ahead but
fails the fit check, the page plans nothing and names no test: it says the question is not settled.

### 5.7 Step 5 of the page: record the result

- One line per proposed point: type the result, a number alone, and press **Add this result**. Several values separated by spaces
  are several repeats of that point; each becomes a row.
- **Another point**: for a measurement made somewhere else. A point where a listed library equation has no value (a time below
  zero, say) takes that equation out of the comparison from then on, and out of the table under "How the evidence moved".
- **Error (±) of a new result** appears when each row has its own error: a new result needs one too. Left empty, it gets the
  middle value of the errors already entered.
- **Simulate it** and **Simulate at this point** appear only in the simulated example. The hidden law of that example holds only
  above 180 K; below that the page simulates nothing and says so.
- **How the evidence moved** appears after the first added measurement: a chart and a table of every explanation's share after
  each one. A row is called "added measurement N", or "simulated value N" if the example drew it. After more than 20 (fewer in a
  table of more than 200 rows), only the last ones are followed; the first row then reads "the starting measurements and the
  first N added". The last column, **Expected
  beforehand by**, lists the explanations whose 99% range contained the result before it was added. That range is wider than the
  90% ranges of step 4 of the page, so a result can fall outside a 90% range there and still be listed here. "none of them" is the
  warning described in section 5.5.

### 5.8 The two boxes at the bottom

**How this can be wrong** lists the page's known weak points. Read it once. **Method, checks and sources** gives the statistics
used, the tests behind the page and the references; it is hidden in Presentation mode.

## 6. Messages, and what to do about them

| The page says | What to do |
| --- | --- |
| No rows with two numbers were found in the pasted text. | Paste two columns of numbers. Text in the cells, or units after the numbers, cannot be read. |
| N lines skipped (not two numbers) | Check those lines in your spreadsheet: a missing value, text in a number cell, or a number with a thousands separator (`1,234.5`). |
| In N rows a number has a comma followed by three digits, like 1,200. … (after a paste: a comma followed by three digits was read as a decimal comma) | The page read the comma as a decimal comma. If it separates thousands, type the number without it: `1200`. |
| What you pasted has several cells, so it was put in the box "Paste from a spreadsheet". | Press "Replace the table with this" or "Add to the table" there. |
| only the first N were taken, because the table holds at most 2000 rows | The paste had more rows than the page takes. Keep the rows that matter, or split the data into two projects. |
| Nothing was added: the table already holds 2000 rows, the most it takes. | Remove rows you no longer need, then paste again. |
| Not added: the table holds at most 2000 rows. Remove rows you no longer need, then add the result again. | As it says. |
| Only the first N of the M rows in this file were read: the table holds at most 2000 rows. | The file was not saved from this page, or was edited by hand. The rows after the first 2000 are not on the page. |
| N incomplete (in the heading of step 1 of the page) | A row has a cell that is empty or is not a number alone. Fill it in, take the unit out, or remove the row. |
| Not a number. Type the number alone, without a unit. | The box holds something like `16.4 mV`. Type `16.4`. |
| "…" is not a number, so the lowest (or highest) value is assumed (…). | A range box holds text or a unit. Type the number alone. Until then the page plans with the value it names. |
| The lowest value (…) is not below the highest (…), so nothing can be planned. | Swap or correct the two range boxes. |
| The smallest step (…) is larger than the range, so it is not used | Enter a smaller step, or leave the box empty. |
| Your point, …, is outside the range (…), so it is not compared. | Widen the range if you can really measure there. |
| Unexpected "x" (a "\*" may be missing) | Write every multiplication sign: `2 * x`. |
| One ")" too many, or a "(" is missing before it | Count the brackets. |
| A comma is not expected here. Write decimals with a point: 8.314, not 8,314 | In an equation, decimals take a point. (In the table of measurements a decimal comma is fine.) |
| The equation ends too early: expected ")" (or without the bracket) | A bracket is not closed, or the equation ends with a sign such as `+`. |
| Unexpected character "…", "…" is a function: write …(...), Only one "=" is allowed, Left of "=" there should be only the name of what you measure, The equation is empty | Each names what cannot be read. Use only the signs and functions of section 5.4. |
| Unknown function "…" | If the name is one of your own numbers, a `*` is missing before the bracket: write `a * (x + 1)`, not `a(x + 1)`. Otherwise use one of the functions listed in section 5.4, in lower case. |
| The equation does not contain the measured input. Write it as x or … | Use `x` or the exact column name. Names are case-sensitive. If the columns are still called x and y, name them first (step 1 of section 4). |
| The left side is ln(...), a function of what you measure. | Write the equation for the measured value itself; for a fit on the logarithm, tick the log-scale box in step 1 of the page. |
| Nothing to fit: every name in this equation is the measured input or a number. | Give the equation at least one number to fit, such as `a * x`. |
| Only one "=" is allowed | Write one equation, such as `signal = s0 / (1 + k * time)`, or only its right-hand side. |
| Left of "=" there should be only the name of what you measure | Keep only that name left of "=", or drop the left side. |
| "…" is a function: write …(...) | A function name (`exp`, `ln`…) is used as a number. Put its brackets after it, as in `exp(-k * x)`. |
| …() takes N argument(s) | `pow` takes two, as in `pow(x, 2)`; the other functions take one. |
| Unexpected character "…" | Remove that character; section 5.4 lists what an equation may contain. |
| This law needs every input value above zero. (or: at zero or above) | The library equation has no value at some of your input values. Use another equation, or check the unit, for example a temperature typed in °C. |
| This law is written for a fraction: it needs every input value between 0 and 1. | A blend or porosity equation was given values outside 0 to 1. If yours are percentages, divide them by 100. |
| No explanation is listed yet. Add the equation you believe in step 2. | Add one in step 2 of the page. |
| No explanation could be judged yet. Add measurements, or check the equations. | Each card in step 2 of the page says why: a message, or "not judged" when an equation has as many fitted numbers as there are measurements. Often the cure is more measurements. |
| Every listed explanation is switched off. | Tick "include" on at least one in step 2 of the page. |
| N rows are left out: a value of zero or below cannot be used on the log scale. | Untick the log-scale box, or check those values. |
| N rows are left out: no error (±) above zero is entered for them. | Fill in the "±" column for those rows, or choose another answer to "How uncertain is one measurement?". |
| Needs at least N measurements (it has N parameters). | Add measurements, or use an equation with fewer fitted numbers. Only usable rows count: if the heading of step 1 of the page shows rows left out, deal with those first (often a missing "±"). |
| No parameter values were found for which the equation has a value at every measurement. | The equation cannot be worked out at one of your points, for example the logarithm of a negative number. Check the equation and the input values. Values of about 1e155 or more give this message too: change the unit so that the numbers are smaller. |
| Only one explanation is listed (or: included), so there is nothing to compare … with. | Add a rival in step 2 of the page, or press Find rivals for me. If you unticked "include" on another, tick it again. |
| Only one explanation is included, so there is nothing to compare … with. | Tick "include" on another in step 2 of the page, or add a rival. |
| Every listed explanation is switched off. | Tick "include" on at least one in step 2 of the page. |
| No explanation could be judged yet. Add measurements, or check the equations. | The cards in step 2 of the page say why each one could not be fitted or judged. |
| Only one of the N explanations in the comparison could be judged… | The others failed or have as many fitted numbers as there are points. Their cards in step 2 of the page say which. |
| The N explanations listed are the same curve under different names, so there is nothing to compare. | Add a rival that is a different equation. |
| A measurement can only be planned between at least two explanations that can be fitted and judged. | Add a rival. With fewer than four measurements the page cannot search for one; add it from the library or type it. If two or more are listed already, their cards in step 2 of the page say why they cannot be used; often the cure is more measurements. |
| The size of the scatter is not known yet… | Add measurements, or enter how uncertain one measurement is in step 1 of the page. |
| Enter the lowest and highest value you can set, below. | Fill in the two range boxes in step 4 of the page. |
| No point is proposed: everywhere in this range the listed explanations predict practically the same value… | Widen the range or plan repeats. If two of the explanations are meant to differ, check their equations. |
| No point is proposed: at every point of this range at least one explanation has no value, or its curve is not pinned down… | Change the range to where the equations have values, or add measurements that pin the loose curve down. The line under the range names the explanation. |
| … has no value at N of the M points the plan looked at | Nothing to do: the page tells you that part of the range was not considered. |
| The measurements do not pin down the curve of … at N of the M points the plan looked at | The same. A measurement there may still be worth making, but the page cannot rank it. |
| One explanation already holds at least 95% of the evidence. To test that lead, measure at … | You may stop (section 4, step 5). If you can afford one more measurement, make this one. |
| Nothing left to plan: among the explanations listed, the measurements already decide. | You may stop. If you can afford one more measurement, make the "hardest test" the page names. |
| Nothing is planned: … is far ahead of the other explanations listed, but it does not fit the measurements itself (step 3), so the question is not settled. | Check the measurement that lies furthest from the curves, then look for another explanation (Find rivals for me). |
| The best supported explanation does not fit the measurements (step 3). The plan below only chooses between the curves listed… | The same. A planned measurement between wrong curves is rarely the one you need. |
| Proposed point N lies far outside what you measured (…) | Decide whether the listed equations are meant to hold that far out. If not, narrow the range. |
| … is left out of the plan and of the table below: its share of the evidence is under 0.01% | Nothing to do. Untick "include" on it if you want it off the plot too. |
| A listed equation is written for a fraction (0 to 1), but the range entered here reaches outside 0 to 1… | Enter a range between 0 and 1, or divide percentages by 100 in the table as well. |
| In N rows the error is as large as the value, or larger. | On the log scale the "±" column is still in the unit of the value. If you typed fractions (0.05 for 5%), replace them by the errors themselves. |
| N columns were found and only the first three were used (input, value, error) | Remove the extra columns and paste again, so that the first column is the input and the second the value. |
| Needs at least four measurements. (under Find rivals for me) | Add measurements. |
| None that is not already listed (or the same curve as one listed) stays within 20 to 1 of your best explanation. | No other equation of the library comes close to your best one. That says nothing about equations that are not in the library. |
| 12 explanations are listed, which is the most this page compares at once. | Remove one to add another. |
| Nothing was simulated at …: the hidden law of this example holds only above 180 K. | Choose a temperature above 180 K. Only the simulated example shows this. |
| This file is not a project saved from this page. (also: … page (it is not JSON).) | Open a file made with Save project. |
| The analysis stopped: … | Something went wrong that the page did not foresee. Remove the last thing you added. If it happens again, please report the message and the numbers that caused it. |
| This page ran into a fault while working on what is entered, and stopped. | A fault of the page, not of your data. Press **Save my work to a file**, then **Start again with an empty page**, then **Open project**. If the page stops again, the last thing you entered before it stopped is the likely cause; please report it. |

## 7. What the page cannot tell you

The ones that matter most in use (most of them are also in the box "How this can be wrong" at the bottom of the page):

1. **It only compares what is listed.** The shares always add up to 100%, even when every listed equation is wrong. In the one
   simulated case where the true law was left off the list, a wrong law reached 95% in 100% of 400 runs after a single proposed
   measurement; with evenly spaced points the same happened later (in 75% of runs after one added measurement, in 100% after
   two). The page's fit check warned in 0% of those runs after one and after two added measurements, and in 97% after
   four. Treat "decided" as "decided among these". The figures of step 4 of the page (how much a measurement settles, and
   the chance it decides) also assume that one of the listed explanations is right.
2. **The shares are an approximation**, built for many measurements and bell-shaped scatter. With a handful of points, read "9 to
   1" as "leaning", not as a probability to quote in a paper. They also start every listed explanation with the same odds, so
   three different equations for one idea give that idea three shares; and they charge each fitted number by a convention, so of
   two equations that fit equally well the one with fewer fitted numbers leads.
3. **The proposal is only as good as the range you entered.** It often sits at an end of the range, where the equations are being
   extrapolated the furthest. If the equations are not meant to hold there, the measurement tests the wrong thing.
4. **Fitting best is not being true.** The page ranks descriptions of your measurements. It does not rank mechanisms.
5. **The fit itself can miss.** The page finds the fitted numbers by searching from many starting guesses, and a search can stop
   at a poor answer. On the 17 reference problems of the US standards institute NIST that are bundled with the page's tests, it
   reaches the certified answer in all 17 with no starting values given, with each random seed tested (three in the tests; ten in
   one further run). That is 17 test problems, not your data: a fit that looks wrong in the plot probably is: the "Starts
   agreeing" column and the label "the fit did not settle" are the signs to look for.
6. **The page can be wrong about itself.** A review of its code found faults, which were corrected before this version of
   the guide was written, and nobody has yet used the page on a laboratory problem. Check a surprising statement against the
   plot before you act on it.
7. **The value you set is taken as exact, and the scatter as the same everywhere.** Only the measured value is assumed to
   scatter, by the same amount at every point (or the same percentage, on the log scale) unless you give an error for each row.
   If the value you set is itself uncertain (a temperature known to ±2 K), the page does not allow for it.

**What the test of the page showed.** All of this is on simulated measurements with a known true law and bell-shaped scatter; no
comparison on laboratory data has been made. Two numbers in brackets after a figure are its 95% interval: the range the figure
could plausibly take, given the number of simulated runs. "Pooled" means the five scenarios taken together.

- With the true law on the list (5 scenarios, 400 runs each), pooled over the scenarios the proposed measurements were clearly
  better than evenly spaced ones taken in a random order, after two added measurements: the true law held at least 95% of the
  evidence in 17.0 percentage points [15.4, 18.6] more of the runs (in brackets, the 95% interval from resampling the runs of
  each scenario). One scenario at a time, they were clearly better in 4 of 5.
- A baseline that measures the two ends of the range first, added after those results were seen (so post-hoc), leaves the proposed
  measurements 0.9 percentage points [0.3, 1.5] ahead after two added measurements, pooled: clearly better, but by under one
  point. One scenario at a time they were clearly better in 1 of 5 and clearly worse in 1 of 5. Most of the gain over the random
  order is therefore the value of measuring the two ends of the range, which you can do without the page. (In the random order,
  the evenly spaced points included both ends after two measurements in only 338 of 2,000 runs.)
- After four added measurements the proposed points were still clearly better pooled, by 1.1 percentage points [0.7, 1.6],
  and one scenario at a time in 2 of 5 (0.8 [0.4, 1.2] against the two ends first). Four evenly spaced points, both ends
  included, nearly catch up. The gain is in how few measurements are needed, not in where one ends up.
- A second test, written down and committed before any run (`research/rival_models/interior/PREREGISTRATION.md`), asked what the
  first could not: what happens where the two ends of the range are not the obvious choice. It used 8 set-ups in which both ends
  were already measured: the only ones, of 22 candidates, that passed a screen made for that (none whose first measurements were
  all at one end did). Against a rule that measures the point farthest from every measurement so far, the proposed measurements
  were **not clearly different** after three added measurements, pooled: 0.7 percentage points [0.0, 2.3]. One scenario at a time
  they were clearly better in 1 of 8 (the mixture of two components: 5.5 [3.3, 7.8]) and clearly worse in 0 of 8. In 5 of the 8 both
  rules had decided every run by the third added measurement (in 2 more, all but one run of 400), and 2 of the 8 were already
  decided in at least 399 of 400 runs before any measurement was added, so they say nothing about the two rules. The proposal therefore adds little to what a careful person would do here. Where it does help
  (the mixture, after two added measurements: 15.8 [12.5, 19.3]) the gain appears at the second added measurement, not the first.
- The chance of "leaving one explanation with at least 95%" that step 4 of the page states for the first proposed measurement
  was below what happened wherever the two differed: 87% stated against 92% happened, 32% against 48%, 67% against 100%, and 97%
  against 100% in the case with the true law left off the list, where the law that reached 95% was a wrong one. The true law was
  fixed in each scenario, while that figure averages over which law is true, so this is not a proper test of it.
- The scenarios were chosen by the tool's author and all start from measurements in a narrow range, which is where a planned
  measurement helps most. The comparisons are with evenly spaced points in a random order and with the two ends first; a person who
  knows the system might choose better than either. The second test above covers the case where both ends are already measured,
  with 8 set-ups chosen by the tool's author and one fixed level and shape of scatter each; it does not cover laboratory scatter.
- A second warning was added after the first results were seen (post-hoc): a result outside the 99% range of every listed
  explanation. In the case with the true law left off the list it fired in 1% of runs over four proposed measurements; with the
  true law listed it fired in up to 6%. In that case it did not help.
- The figures for the first study are from its fourth run, on the code the page ships; the second test was run once. Its first three strategies are identical, run by
  run, to the third run's, and the second run (after the faults found in review were corrected) gave the same figures. The first run gave 17.0 [15.5, 18.5] and 1.1 [0.7,
  1.6]. Only the first run was made before any result was seen.

The full tables, and the limits a reviewer would raise first, are in `research/rival_models/README.md`.

## 8. Good habits

- **List more than your favourite.** Add a plain shape and press Find rivals for me before you trust a verdict.
- **Enter the real range.** A range that is too narrow hides the measurement that would decide; one that is too wide proposes a
  measurement where the equations do not hold.
- **Type numbers alone.** The page does not read `60 min` as 60. It outlines the box and says what it did instead; read that line.
- **Repeat some measurements.** With no error entered, two repeats are enough for the fit check to compare the misses with
  their spread, and from four repeats on (four points measured twice, or one point five times) the page also takes the size of
  the error from them instead of guessing it from the scatter.
- **After "decided", make the measurement the page still names** (its proposal, or the hardest test), if one more is
  affordable.
- **Accept "cannot be told apart".** When the best measurement left would settle only a few percent, more of the same will not
  decide it. Widen the range, measure something else, or report both explanations.
- **Check a surprising result before believing it.** Measure that point again. If the result stands, no listed explanation
  expected it: look for another one (Find rivals for me).
- **Save the project** before each session at the bench, and take the lab sheet with you.
- **Report the list, not only the winner.** "Of these four equations, the measurements favour this one by this much" is what the
  page supports. "The mechanism is this" is not.

## 9. Words the page uses

| Word | Meaning here |
| --- | --- |
| Explanation | An equation that might describe your measurements, with numbers to be fitted. |
| Rival | Another explanation that fits the same measurements about as well. |
| Fitted numbers | The unknown constants of an equation, chosen so that its curve lies as close to your points as possible. |
| Share of the evidence | How the support of the measurements is divided among the listed explanations. The shares add up to 100% over the list, and say nothing about explanations that are not on it. |
| 9 to 1 | The leading explanation has nine times the share of the next one. |
| Scatter | How far repeated measurements of the same thing fall from each other: the error of one measurement. |
| Typical miss | How far the points lie from an explanation's curve. |
| Pattern in the misses | Points that sit on one side of the curve in stretches, instead of falling on both sides by chance. |
| Fit check | The page's test of one explanation against the measurements, whatever the others do: are its misses larger than the errors or the repeats allow, or do they follow a pattern? It needs a known error, two or more repeats, or at least eight points. |
| 90% range | In the tables: where the page expects 9 results in 10 to fall, if that explanation is right. The shaded range around a curve in the plot is narrower: it shows only how well the curve itself is known. |
| 99% range | The same for 99 results in 100. The page uses it to decide whether a result was "expected beforehand" by an explanation. |
| The open question | Which of the listed explanations is right. It is fully open when they have equal shares, and closed when one has all of the evidence. |
| Settles N% | How much of the doubt about which explanation is right a measurement is expected to remove. |
| ± (standard error) | How far a fitted number could plausibly be off, given the scatter of your points. |
| Pinned down | A fitted number, or a stretch of a curve, is pinned down when the measurements allow only a narrow range for it. Where they allow almost anything, it is not. |
| BIC, AICc | Two scores that weigh closeness to the points against the number of fitted numbers. Lower is better. The shares come from BIC. |
| Same curve | Two explanations that give the same value at every measurement and across the range. The page counts them once. |
| Decided | One explanation holds at least 95% of the evidence among those listed. |
| Log scale | Fitting the logarithm of the value, for values whose error is a percentage of the value. |
