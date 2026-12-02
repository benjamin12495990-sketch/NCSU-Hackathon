# Materials, Models, Machines: the project textbook

`Materials_Models_Machines.pdf` (66 pages, 25 chapters and 4 appendices) explains everything this project does from first principles:
the machine (bits, the kernel, processes, exit codes, networks), code and its history (Python, tests, Git and GitHub, hashes), the GPU,
learning from data (trees, neural networks, crystal graphs, cross-validation, intervals, rules fixed in advance), the science
(crystals, DFT, concrete, alloys, polymers, electrolytes, dielectrics) and our own system (the repository, the nightly pipeline, data
merges, and what went wrong). Every chapter ends with questions; the answers are in Appendix D.

It describes the project as it stood on **2 December 2026** (decisions up to DEC-033, lessons up to LES-023). When the system changes,
edit the chapter in `source/` and rebuild, so the book and the code do not drift apart.

## Rebuilding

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

| File | SHA-256 |
| --- | --- |
| Materials_Models_Machines.pdf | `8478ac29e5f40202c9a9d304f79729fd1e9eab2a5ff42796fd4182600e4a5b27` |
