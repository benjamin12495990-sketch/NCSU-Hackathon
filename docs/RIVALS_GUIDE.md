# How to use the Rival explanations page

You have a few measurements and an equation you believe explains them. This page fits that equation, brings in other equations
that explain the same measurements about as well, and tells you which one measurement to make next so that the result tells them
apart. This guide shows how to use it, first on a built-in example and then on your own numbers.

**How far to trust it.** The page has been tested on simulated measurements only; nothing has been tried in a laboratory. Section 7
says what that test showed and where the page is known to go wrong. Every "expects" value on the page is a prediction from a fitted
equation, not a measurement.

Every number and sentence quoted from the page in sections 3 and 4 was read off the page on 2026-12-12, and
`src/lib/rival/guide.test.mjs` fails if the page stops producing them.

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
- You have at least **four measurements**. Fewer can be fitted, but the page cannot look for rivals.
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

- **On the web site:** press the button with three bars at the top left ("Choose a simulation"), then the last entry in the list,
  **Rival explanations (any data)**. Its address ends in `#/rivals`.
- **On your own computer:** in the repository folder run `npm install` once, then `npm run dev`, and open
  <http://localhost:5173/#/rivals>.

The first visit shows a built-in example, so the page is never empty.

**Your numbers stay on your computer.** The fitting runs in your browser. Nothing you type is sent anywhere. The page keeps your
work in the browser's own storage, so it is still there when you come back on the same computer and browser. That storage is not a
backup: clearing the browser's site data removes it, and a private window keeps nothing. Use **Save project** for a file you can
keep (section 5.1).

## 3. A five-minute tour, with no data of your own

This tour uses the simulated example, because it can make the proposed measurement for you. The numbers in it are **simulated, not
measured**.

1. At the top, open the **Example** list and choose **Ionic conductivity against temperature (simulated, so you can run the
   measurements)**. If the page asks whether to replace what is there, agree.

2. Look at **1. Your measurements**. Six rows: temperatures from 340 to 400 K and a conductivity for each. The box "The scatter
   grows with the value (fit on a log scale)" is ticked, because conductivity spans several powers of ten.

3. Look at **2. The explanations**. Two are listed, each with a letter: **A** Arrhenius and **B** Vogel-Fulcher-Tammann (VFT).
   Under each is its equation and the numbers the fit found for it. On the right of each name is its share of the evidence:
   A 40%, B 60%.

4. Read **3. Where things stand**:

   > No clear difference between Vogel-Fulcher-Tammann (VFT) and Arrhenius (1.5 to 1). These measurements cannot tell them apart.

   Both curves pass through the six points. Nothing in the data so far says which is right.

5. Read **4. The measurement that would tell them apart**:

   > Measure at T = 260 K. This one measurement is expected to settle 75% of the open question, with a 52% chance of leaving one
   > explanation with at least 95%.

   The plot shows why. Inside the measured range the two curves lie on top of each other; towards 260 K they separate. The table
   under the plot says what each explanation expects there: A about 0.00033 S/cm, B about 0.00012 S/cm. Those are predictions.

   ![The plan for the simulated example: two fitted curves that separate at low temperature, and a marked line at 260 K](rivals_guide/tour-plan.png)

6. Try a point of your own. In **A point you had in mind**, type `410`. The page answers:

   > A measurement at T = 410 K is expected to settle 15% of the open question; the proposed point, 75%. At your point the
   > predictions of the listed explanations lie closer together, so the result is less likely to tell them apart.

   A measurement at 410 K is easy to make, because it is next to the ones already made, and it would tell you little, for the same
   reason. Clear the box again.

7. Go to **5. Record the result** and press **Simulate it**. The example draws a value from its hidden law, as if you had made the
   measurement. A seventh row appears in the table of section 1, marked "simulated". On a freshly loaded page the value is about
   0.0000185 S/cm; if you have pressed the button before, yours will differ a little.

8. Read section 3 again:

   > Very strong evidence for Vogel-Fulcher-Tammann (VFT) over Arrhenius (more than 1,000 to 1), if one of the listed explanations
   > is right.

   One measurement in the right place did what the six before it could not. Under "How the evidence moved", the table shows the
   shares before and after: 40% and 60%, then under 1% and over 99%.

   ![The record of the simulated example: the shares before and after the added measurement](rivals_guide/tour-history.png)

9. Section 4 now says there is nothing left to plan, and names the hardest test of the verdict: the point where the leader and the
   runner-up still differ most (here, T = 305 K). If you can afford one more measurement, that is the one to make.

That is the whole loop: **fit, compare, measure where the page says, record, repeat.** Note the last words of the verdict: "if one
of the listed explanations is right". The page cannot check that for you.

## 4. Use it on your own measurements

To practise, use the made-up numbers below (a signal fading with time; they are not from any experiment), or use your own.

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

1. Press **Start with my own data**. The page empties.
2. Copy your two columns from a spreadsheet, with or without a header line, and paste them into **Paste from a spreadsheet**. Press
   **Replace the table with this**. The page says what it read; for the practice numbers, "6 rows read; columns named time and
   signal."
3. Check the names in **What you set (name)** and **What you measure (name)**, and type their units next to them (for the practice
   numbers, `min` and `mV`). A name made of one word, such as `time`, can be used in your own equations later.
4. Answer **How uncertain is one measurement?** If you do not know, leave it at "Not known: estimate it from the scatter". If you
   know it, say so (section 5.2): the page then has one thing fewer to guess.
5. Tick **The scatter grows with the value** only if your values span powers of ten or you know the error is a percentage of the
   value. Every value must then be above zero.

### Step 2. List the explanations

Start with the equation you believe, then add rivals. There are three ways to add an explanation; the practice numbers use each
once.

1. **From the library.** Choose the kind of relationship, then the equation, then **Add this equation**. For the practice numbers:
   "Decay over time", then "Exponential (first order)". With one explanation listed, the page fits it and says there is nothing to
   compare it with.
2. **Your own equation.** Type a name and the equation, then **Add my equation**. For the practice numbers, name it
   `Second order, my version` and type `s0 / (1 + k * time)`. Under the box the page says "Will fit: s0, k." Section 5.4 has the
   rules for writing equations.
3. **Let the page argue against you.** Press **Find rivals for me**. The page fits every library equation that suits your numbers
   and lists up to five that your measurements cannot rule out, each with an **Add** button. For the practice numbers it lists two,
   and the first is a straight line: "No clear difference from Exponential (first order) (1.7 to 1)". Press **Add** next to it.

   ![The rivals the page found for the practice numbers, with an Add button next to each](rivals_guide/own-rivals.png)

Keep a plain shape such as the straight line on the list. If a straight line explains your measurements as well as your mechanism
does, your measurements are not yet evidence for the mechanism.

### Step 3. Read where things stand

For the practice numbers with the three explanations above, section 3 says:

> No clear difference: 3 explanations are within 3 to 1 of each other (Exponential (first order) leads Second order, my version
> by 1.3 to 1). These measurements cannot tell them apart.

The shares are 42%, 33% and 25%. Six points over ten minutes do not even exclude the straight line.

The sentence is worded by how lopsided the evidence is (section 5.5). Read the lines under it too: a warning appears there if the
leading explanation misses your points in a pattern, which is the sign that none of the listed explanations may be right.

### Step 4. Plan the measurement

1. Type the **lowest** and **highest** value you can actually set. This matters more than anything else on the page. Left empty,
   the page assumes a range only a quarter wider than what you measured, and it says so. For the practice numbers, with nothing
   entered, the page proposes 12.5 min and expects that measurement to settle only 20% of the question.
2. Enter `0` and `60`, and a **smallest step** of `5` if your equipment moves in steps. Now the page says:

   > Measure at time = 60 min. This one measurement is expected to settle >99% of the open question, with a >99% chance of leaving
   > one explanation with at least 95%.

   The table shows why: at 60 min the exponential expects about 16 mV, the second-order equation about 32 mV, and the straight
   line about −59 mV, and their ranges do not overlap. Whatever you measure there will favour one of them. (A signal of −59 mV may
   be impossible in your experiment. The page does not know that; you do, and it is one more reason to doubt the straight line.)

   ![The plan for the practice numbers: the three curves agree up to 10 min and are far apart at 60 min](rivals_guide/own-plan.png)

3. If you had another point in mind, type it in **A point you had in mind** to see how much it would settle by comparison.
4. Check that the proposed point makes sense. The proposal often lands at an end of the range you entered. Ask whether the
   equations are still meant to hold there and whether your equipment is reliable there. If not, narrow the range.
5. Optional: set **Measurements to plan** above 1 to plan a batch, or **Repeats at each point** above 1 if you will repeat each
   measurement. When the best second measurement is a repeat of the first, the page says so ("then again at 60 min").
   **Download lab sheet (CSV)** gives a sheet for the bench with the points, what each explanation expects, and an empty column for
   the result.

### Step 5. Record the result, and go round again

1. Make the measurement.
2. In **5. Record the result**, type what you measured next to the proposed point and press **Add this result**. If you measured
   somewhere else, use the "Another point" line.
3. The page refits everything, updates the shares and proposes the next measurement. The row you added is marked "added" in the
   table of section 1. To try it with the practice numbers, enter `16.4` at 60 min: the page then reports very strong evidence for
   the exponential. (16.4 is made up, like the rest of the practice numbers.)
4. If you planned a batch, enter the results one at a time. After each one the page plans afresh, so a later point of the batch
   may no longer be shown; enter its result on the "Another point" line.
5. **Stop** when one explanation holds at least 95%, or when the page warns that the leading explanation misses the data in a
   pattern, or that a result lay outside what every listed explanation expected. In the last two cases the list is probably
   missing the right explanation: press **Find rivals for me** again, or think about what else could be going on.
6. Press **Save project** before you leave.

## 5. Everything on the page, part by part

### 5.1 The top of the page

| Control | What it does |
| --- | --- |
| **Example** | Loads one of four examples. Three use real published measurements; one is simulated and says so. |
| **Start with my own data** | Empties the page. If there is work on the page it asks first. |
| **Save project** | Downloads `rival-explanations-project.json`: your measurements, explanations and settings. |
| **Open project** | Loads a file saved with Save project. Any other file is refused with a message and nothing changes. |
| **Presentation** (top bar of the site) | Hides the "Method, checks and sources" section and the technical columns of the tables. |

### 5.2 Section 1: your measurements

- **The table.** One row per measurement. Type into a cell to change it; **+ Add a row** adds one; **×** removes one. Empty rows
  are ignored. A row with one cell missing or unreadable is not used, and the heading counts it as "incomplete".
- **Numbers** may be written as `12.5`, `12,5`, `1.25e-3` or `-4`.
- **Paste from a spreadsheet.** Two columns, or three if the third is the error of each value. Columns may be separated by tabs
  (what a spreadsheet gives you), semicolons, commas or spaces. A first line of words is taken as the column names. Lines that
  start with `#` are ignored; lines without two numbers are skipped and counted. If your numbers use a decimal comma, paste
  straight from the spreadsheet or separate the columns with semicolons, so that the commas are not mistaken for separators.
  **Replace the table with this** starts afresh and clears the range you entered in section 4; **Add to the table** appends.
- **The scatter grows with the value (fit on a log scale).** Tick it for values that span powers of ten. Rows with a value of zero
  or below cannot be used then; the page leaves them out and says how many.
- **How uncertain is one measurement?**

  | Choice | When to use it | What you enter |
  | --- | --- | --- |
  | Not known: estimate it from the scatter | You have no error figure. | Nothing. The page uses the spread of repeated measurements if there are enough, and otherwise how far the points lie from the best-supported curve. |
  | Known, the same for every row | Your instrument has a stated error. | One standard deviation, in the unit of the value. On the log scale, a fraction: `0.05` means 5%. |
  | Known, a value for each row | Each measurement has its own error. | A third column, "±", with the standard deviation of each row. Rows without one are left out, and the page says how many. |

### 5.3 Section 2: the explanations

Each listed explanation shows:

- its **letter** (A, B, C…) and line style, which the plot and the tables use;
- its **share of the evidence**, once two or more explanations can be compared;
- **include**: untick to leave it out of the comparison without deleting it; **×** deletes it;
- its **equation** and the **fitted numbers**, each with "±" its standard error;
- small **labels**:

  | Label | Meaning |
  | --- | --- |
  | no pattern in its misses | The points fall on both sides of the curve as chance would have it. |
  | its misses may follow a pattern (p = …) | The points sit on one side of the curve in stretches. Chance does this less than 1 time in 20. |
  | its misses follow a pattern (p = …) | The same, and chance does it less than 1 time in 100. Do not trust this explanation. |
  | too few points to check the fit | With no known error, no repeats and fewer than eight points, the check cannot be made. |
  | not judged: it passes through every point… | The equation has as many fitted numbers as there are points. It cannot be compared. Add measurements. |
  | these measurements do not pin down all its parameters | Different values of its numbers fit equally well. Its "±" values are not reliable. |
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
of your columns it stands for, for example "where t is time". The temperature equations expect kelvin and give an activation
energy in kJ/mol. The blend and porosity equations expect a fraction between 0 and 1, not a percentage.

**Find rivals for me** needs at least four measurements. It fits every library equation with up to four fitted numbers that is not
listed yet and has a value everywhere in your range, and shows up to five that stay within 20 to 1 of your best listed explanation.
The blend and porosity equations are tried only when every input value lies between 0 and 1.
An equation whose curve is the same as one already listed, everywhere in your range, is not shown. For each rival it says where it
stands ("ahead of", "no clear difference from", "behind… which is not enough to rule it out") and where the two curves differ
most. The list is for the measurements as they are now: it disappears when you change them, and you can press the button again.

A rival may carry a name from another field, such as a crystallisation law for adsorption data. That is not a claim about your
mechanism. It says that a curve of that shape follows your points, so your measurements do not yet exclude it.

### 5.4 Writing your own equation

- Write the thing you set as `x`, or as the name of its column if that name is one word (`time`, `T`, `pressure`).
- **Every other name is a number for the page to fit.** `a * exp(-b * x) + c` has three: a, b and c.
- Names are case-sensitive: `K` and `k` are two different numbers.
- Use `+`, `-`, `*`, `/` and `^` for powers. Write every multiplication: `2 * x`, not `2x`.
- Functions: `exp`, `ln` or `log` (natural logarithm), `log10`, `log2`, `sqrt`, `abs`, `sin`, `cos`, `tan`, `asin`, `acos`,
  `atan`, `sinh`, `cosh`, `tanh`, `erf`, `erfc`, and `pow(a, b)`.
- `pi` is the only built-in constant. Type other constants as numbers, for example `8.314` for the gas constant.
- Write `exp(x)`, not `e^x`: the page would take `e` as a number to fit.
- Use a decimal point in equations: `1.5`, not `1,5`.
- You may start with the name of what you measure and an equals sign, as in `signal = s0 / (1 + k * time)`.
- At most 400 characters.

As you type, the line under the box either lists what will be fitted ("Will fit: s0, k.") or says what is wrong.

### 5.5 Section 3: where things stand

**The sentence.** Its wording depends on how many times more evidence the leading explanation has than the next one:

| The page says | The ratio is | Read it as |
| --- | --- | --- |
| No clear difference between A and B | under 3 to 1 | The measurements cannot tell them apart. |
| A is ahead of B, but not decisively | 3 to 20 to 1 | Leaning. One well-placed measurement could reverse it. |
| Strong evidence for A over B | 20 to 150 to 1 | A would be a reasonable working choice among those listed. |
| Very strong evidence for A over B | over 150 to 1 | Among those listed, the measurements decide. |

The steps at 3, 20 and 150 follow Kass and Raftery (1995). The page calls a comparison **decided** when one explanation holds at
least 95% of the evidence; that mark is the page's own choice and has no citation (`research/references/rival_models.md`).

**Warnings under the sentence.**

- "…leads, but it misses the data in a way chance rarely produces": the leading curve bends the wrong way somewhere. Perhaps none
  of the listed explanations is right.
- "Added measurement N… lay outside the 99% range of every listed explanation": a result no listed explanation expected. Check
  that measurement first. If it stands, the right explanation is probably not on the list.

**The table.** One line per explanation: its share of the evidence, how many numbers were fitted, and its **typical miss** (how far
the points lie from its curve, in the unit of the value, or as a percentage on the log scale, or in multiples of your stated error
if you gave one). Outside Presentation mode there are technical columns as well.

**The line about scatter** says how large the page takes the error of one measurement to be and where that figure came from.

### 5.6 Section 4: the measurement that would tell them apart

**The sentence** names the point to measure and gives two figures:

- **Settles N% of the open question.** How much of the present doubt about which explanation is right the measurement is expected
  to remove. 0% means the result would tell you nothing; 100% means it would settle the matter whatever it turns out to be.
- **An N% chance of leaving one explanation with at least 95%.** The chance that this one measurement finishes the job. It is a
  rough figure: in the simulation study it was lower than what happened wherever the two differed (section 7).

**The plot** has two views:

- **The fitted curves**: your points (open circles), points added on this page (filled), each explanation's curve with a shaded
  90% range, and numbered lines where to measure next. The picture keeps to about one and a half times the spread of your
  measurements above and below them, so a curve that runs far away is cut off at the frame. The table has its value.
- **Differences from the leader, magnified**: the same, with the leading curve drawn flat, so that small gaps between curves can
  be seen. The grey band shows where 90% of single measurements would fall if the leader were right. A rival's curve has to leave
  that band before one measurement can tell the two apart.

**The controls:**

| Control | What to enter |
| --- | --- |
| Lowest and Highest you can set | The real limits of your equipment and of the conditions in which the equations are meant to hold. |
| Smallest step (optional) | If your equipment moves in steps (every 5 K, every 0.1 bar). The proposals then fall on those steps. |
| Measurements to plan | 1 to 4. With more than one, each is chosen given the ones before it. |
| Repeats at each point | 1 to 5. Repeats shrink the error at a point; use them when single measurements are noisy. |
| A point you had in mind | Any value. The page says how much a measurement there would settle, next to its own proposal. |

**The table** has one line per proposed point: what it settles (running total), the chance it decides, and what each explanation
expects there with a 90% range. Where two ranges do not overlap, the result will favour one explanation whatever it is.

When nothing can be planned, the page says what is missing (section 6). When the comparison is already decided, it names instead
the **hardest test of that verdict**: the point where the leader and the runner-up differ most.

### 5.7 Section 5: record the result

- One line per proposed point: type the result, press **Add this result**.
- **Another point**: for a measurement made somewhere else.
- **Simulate it** appears only in the simulated example.
- **How the evidence moved** appears after the first added measurement: a chart and a table of every explanation's share after
  each one. The last column, **Expected beforehand by**, lists the explanations whose 99% range contained the result before it was
  added. "none of them" is the warning described in section 5.5.

### 5.8 The two boxes at the bottom

**How this can be wrong** lists the page's known weak points. Read it once. **Method, checks and sources** gives the statistics
used, the tests behind the page and the references; it is hidden in Presentation mode.

## 6. Messages, and what to do about them

| The page says | What to do |
| --- | --- |
| No rows with two numbers were found in the pasted text. | Paste two columns of numbers. Text in the cells, or units after the numbers, cannot be read. |
| N lines skipped (not two numbers) | Check those lines in your spreadsheet: a missing value, or text in a number cell. |
| N incomplete (in the heading of section 1) | A row has one cell empty or unreadable. Fill it in or remove the row. |
| Unexpected "x" (a "\*" may be missing) | Write every multiplication sign: `2 * x`. |
| The equation ends too early: expected ")" | A bracket is not closed. |
| Unknown function "…" | Use one of the functions listed in section 5.4. |
| The equation does not contain the measured input. Write it as x or … | Use `x` or the exact column name. Names are case-sensitive. |
| Nothing to fit: every name in this equation is the measured input or a number. | Give the equation at least one number to fit, such as `a * x`. |
| This law needs every input value above zero. (or: at zero or above) | The library equation has no value at some of your input values. Use another equation, or check the unit, for example a temperature typed in °C. |
| This law is written for a fraction: it needs every input value between 0 and 1. | A blend or porosity equation was given values outside 0 to 1. If yours are percentages, divide them by 100. |
| No explanation is listed yet. Add the equation you believe in step 2. | Add one in section 2. |
| N rows are left out: a value of zero or below cannot be used on the log scale. | Untick the log-scale box, or check those values. |
| N rows are left out: no error (±) above zero is entered for them. | Fill in the "±" column for those rows, or choose another answer to "How uncertain is one measurement?". |
| Needs at least N measurements (it has N parameters). | Add measurements, or use an equation with fewer fitted numbers. |
| No parameter values were found for which the equation has a value at every measurement. | The equation cannot be worked out at one of your points, for example the logarithm of a negative number. Check the equation and the input values. |
| Only one explanation is listed, so there is nothing to compare … with. | Add a rival in section 2, or press Find rivals for me. |
| A measurement can only be planned between at least two explanations that can be fitted and judged. | The same. |
| The size of the scatter is not known yet… | Add measurements, or enter how uncertain one measurement is in section 1. |
| Enter the lowest and highest value you can set, below. | Fill in the two range boxes in section 4. |
| Nothing left to plan: among the explanations listed, the measurements already decide. | You may stop. If you can afford one more measurement, make the "hardest test" the page names. |
| Needs at least four measurements. (under Find rivals for me) | Add measurements. |
| This file is not a project saved from this page. | Open a file made with Save project. |
| The analysis stopped: … | Something went wrong that the page did not foresee. Remove the last thing you added. If it happens again, please report the message and the numbers that caused it. |

## 7. What the page cannot tell you

These limits are stated on the page in the box "How this can be wrong". The ones that matter most in use:

1. **It only compares what is listed.** The shares always add up to 100%, even when every listed equation is wrong. In the one
   simulated case where the true law was left off the list, a wrong law reached 95% in 100% of 400 runs after a single proposed
   measurement. The page's check for a pattern in the misses warned in 0% of those runs after one and after two added
   measurements, and in 97% after four. Treat "decided" as "decided among these".
2. **The shares are an approximation**, built for many measurements and bell-shaped scatter. With a handful of points, read "9 to
   1" as "leaning", not as a probability to quote in a paper.
3. **The proposal is only as good as the range you entered.** It often sits at an end of the range, where the equations are being
   extrapolated the furthest. If the equations are not meant to hold there, the measurement tests the wrong thing.
4. **Fitting best is not being true.** The page ranks descriptions of your measurements. It does not rank mechanisms.

**What the test of the page showed.** All of this is on simulated measurements with a known true law and bell-shaped scatter; no
comparison on laboratory data has been made.

- With the true law on the list (5 scenarios, 400 runs each), pooled over the scenarios the proposed measurements were clearly
  better than evenly spaced ones after two added measurements: the true law was identified in 17.0 percentage points [15.5, 18.5]
  more of the runs. One scenario at a time, they were clearly better in 4 of 5.
- After four added measurements the difference was 1.1 percentage points [0.7, 1.6]. Four evenly spaced points, both ends
  included, nearly catch up. The gain is in how few measurements are needed, not in where one ends up.
- The scenarios were chosen by the tool's author and all start from measurements in a narrow range, which is where a planned
  measurement helps most.

The full tables, and the limits a reviewer would raise first, are in `research/rival_models/README.md`.

## 8. Good habits

- **List more than your favourite.** Add a plain shape and press Find rivals for me before you trust a verdict.
- **Enter the real range.** A range that is too narrow hides the measurement that would decide; one that is too wide proposes a
  measurement where the equations do not hold.
- **Repeat a measurement or two.** Repeats at the same input value tell the page the size of the error directly, which is better
  than its guess from the scatter.
- **After "decided", make the hardest test** the page names, if one more measurement is affordable.
- **Check a surprising result before believing it.** Then take it seriously: a result that no listed explanation expected is the
  most useful thing this page can show you.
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
| 90% range | Where the page expects 9 results in 10 to fall, if that explanation is right. |
| Settles N% | How much of the doubt about which explanation is right a measurement is expected to remove. |
| Decided | One explanation holds at least 95% of the evidence among those listed. |
| Log scale | Fitting the logarithm of the value, for values whose error is a percentage of the value. |
