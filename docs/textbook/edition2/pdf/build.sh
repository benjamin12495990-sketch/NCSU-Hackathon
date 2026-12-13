#!/usr/bin/env bash
# Build the e-reader PDF from ../textbook.html. Run from this folder after `npm install` (or set BOOK_NODE_MODULES).
# Writes work files to out/ and the finished book to the path given as $1 (default out/book.pdf).
set -euo pipefail
cd "$(dirname "$0")"
OUTPDF="${1:-out/book.pdf}"
mkdir -p out
node build_pdf.cjs --in ../textbook.html --out out/pass1.pdf --layout out/pass1.json
python3 outline.py pages out/pass1.pdf out/pass1.json out/pages.json
node build_pdf.cjs --in ../textbook.html --out out/pass2.pdf --layout out/pass2.json --pages out/pages.json
python3 outline.py finish out/pass2.pdf out/pass2.json "$OUTPDF" out/pages.json
