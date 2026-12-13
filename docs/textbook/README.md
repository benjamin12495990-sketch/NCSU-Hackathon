# Materials, Models, Machines: the project textbook

There are two editions. Both stay in the repository; the second does not replace the first.

| Edition | File | Pages | As of |
| --- | --- | --- | --- |
| Second | `Materials_Models_Machines_2nd_edition.pdf` | 888 (6 x 8 in) | 12 December 2026, commit 134c78c |
| First | `Materials_Models_Machines.pdf` | 66 | 2 December 2026 (DEC-033, LES-023) |

## Second edition

Twenty chapters in six parts and three appendices: the project's story, cement and concrete science, embodied carbon and exposure
classes, the science of the eight other material families, the data and how the test sets are sealed, how a model is measured,
gradient-boosted trees, neural networks from first principles, training in practice, crystal graph networks, intervals, the settings
search, the nightly GPU pipeline, the web application, candidate generation and ranking, the 3D views, the lab pilot, the decisions and
lessons, where every model stands, and the open problems. Appendix A is a glossary (348 terms), Appendix B a map of every folder and
command, Appendix C the external references (138).

About 229,000 words, 3,531 equations, 251 code excerpts copied from the repository with file and line numbers, 45 figures and
diagrams, and 157 exercises with worked answers.

**For an e-reader.** The PDF has 6 x 8 inch pages, the shape of a 7 to 8 inch reader screen, so it reads without zooming. It has a
printed contents list with page numbers, 322 bookmarks (parts, chapters, sections) that open in the reader's side panel, and 680
internal links (contents entries and cross-references jump to their page). The widest table (section 19.2, 11 columns) is printed at
66% size; a diagram taller than a page is printed in slices cut between its boxes.

**How far to trust it.** The chapters were drafted by AI agents working from the repository and then checked by scripts (paths, private
names, sealed data, links, math), not read end to end by a person. About 95 standard-science constants carry the mark [unverified].
Most outside citations were written from memory and only a few were checked against a bibliographic database; Appendix C lists them
all. Numbers about the project name the repository file they came from. The concrete test set and the lab vault were not read.

**Corrections made with this edition.** Writing it turned up six documentation slips, fixed on 12 December 2026 and recorded as
LES-026 in `docs/DECISIONS.md`. The book's notes on them were brought up to date before printing.

**Erratum since printing (13 December 2026).** The family cards for alloys and polymers now show their confirmed licences (Apache License 2.0 and CC BY 4.0, with the Zenodo citation for polymers; LES-027). Two notes in the book say the cards are still behind and are now out of date: the caution box in section 4.2 that lists three records of the alloy licence, and the caution box in section 4.3 that says the polymer card still reads "not confirmed". The PDF and sources were not rebuilt for two sentences, which would add another 25 MB file to the repository history; the next rebuild should drop both notes.

**HTML version.** `edition2/textbook.html` is the same book as one web page, with search, a contents sidebar and a dark theme. It
loads MathJax, Mermaid and fonts from the web, so it needs an internet connection.

### Rebuilding the second edition

Sources are in `edition2/`: `chapters/` (one HTML fragment per chapter and Appendix B), `shell.html` (the page around them),
`assemble.py` (joins them into `textbook.html` and writes the contents, glossary, references and counts) and `check.py` (checks each
fragment). `pdf/` prints the book. It needs Node with Playwright and its Chromium, and Python with `pypdf`; it needs no network once
the packages are installed.

```
cd docs/textbook/edition2
python3 check.py                   # per-chapter checks; prints counts and any problems
python3 assemble.py                # writes textbook.html
cd pdf
npm install                        # MathJax 3.2.2, Mermaid 10.9.1, the three fonts, Playwright 1.63.0
npx playwright install chromium    # once, if Playwright has no browser yet
./build.sh ../../Materials_Models_Machines_2nd_edition.pdf
```

`build.sh` prints twice. The first pass prints placeholder page numbers in the contents and records where every part, chapter and
section landed; the second prints the real numbers; `outline.py` checks that no entry moved between the passes, then writes the
bookmarks and the title. Each pass also reports formulas that failed to typeset (should be 0), raw TeX left in the text (0), and
elements wider than the page. To keep private names out of the checks' source, list them, one regular expression per line, in
`edition2/private_patterns.txt`, which is ignored by git.

## First edition

`Materials_Models_Machines.pdf` (66 pages, 25 chapters and 4 appendices) explains everything this project does from first principles:
the machine (bits, the kernel, processes, exit codes, networks), code and its history (Python, tests, Git and GitHub, hashes), the GPU,
learning from data (trees, neural networks, crystal graphs, cross-validation, intervals, rules fixed in advance), the science
(crystals, DFT, concrete, alloys, polymers, electrolytes, dielectrics) and our own system (the repository, the nightly pipeline, data
merges, and what went wrong). Every chapter ends with questions; the answers are in Appendix D.

It describes the project as it stood on **2 December 2026** (decisions up to DEC-033, lessons up to LES-023). Its sources are in
`source/`.

### Rebuilding the first edition

The book is HTML printed to PDF by Chromium. It needs Node with Playwright (and its Chromium), Python with `pypdf` and `pdfplumber`,
and internet access for the Google Fonts it uses. From `docs/textbook/source/`:

```
python3 build.py                                   # assemble book.html (contents page numbers are placeholders)
node render.js book.html pass1.pdf                 # first print
python3 find_pages.py pass1.pdf pages.json         # find the page each part and chapter starts on
python3 build.py pages.json                        # assemble again with the real page numbers
node render.js book.html book.pdf                  # final print
python3 outline.py book.pdf pages.json ../Materials_Models_Machines.pdf   # clean two-level bookmarks
```

Check that `find_pages.py` reports every heading found, and that running it on `book.pdf` gives the same `pages.json` (the page numbers
are stable once the contents page has its real numbers).

## Checksums

| File | SHA-256 |
| --- | --- |
| Materials_Models_Machines.pdf | `8478ac29e5f40202c9a9d304f79729fd1e9eab2a5ff42796fd4182600e4a5b27` |
| Materials_Models_Machines_2nd_edition.pdf | `e341899870e9c7933e938e422735a288b1870847e5874ada0c94397ad0e8f1f3` |
| edition2/textbook.html | `2d260cd2d8bf2de15cff894c97cae3e5ee468dc83b7a2472029224b1e9b6243b` |
