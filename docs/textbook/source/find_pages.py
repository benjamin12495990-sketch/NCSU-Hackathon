"""Map each part/chapter anchor to the page its heading starts on (first line of the page), from a first render."""
import json, re, sys
import pdfplumber
book = open('book.html').read()
anchors = {}
for m in re.finditer(r'<div class="part" id="([^"]+)"><h2>(.*?)</h2>|<section class="ch[^"]*" id="([^"]+)">\s*<h2><span class="n">([^<]+)</span>', book, re.S):
    if m.group(1):
        anchors[re.sub(r'<[^>]+>', '', m.group(2)).strip()] = m.group(1)
    else:
        anchors[m.group(4).strip()] = m.group(3)
found = {}
with pdfplumber.open(sys.argv[1]) as pdf:
    n = len(pdf.pages)
    for i, p in enumerate(pdf.pages):
        lines = [l.strip() for l in (p.extract_text() or '').splitlines() if l.strip()]
        if not lines:
            continue
        first = lines[0]
        for key, aid in anchors.items():
            if aid not in found and (first == key or first.startswith(key + ' ') and key.startswith('Part')):
                found[aid] = i + 1
missing = [a for a in anchors.values() if a not in found]
print('pages:', n, 'found', len(found), 'of', len(anchors), 'missing', missing)
json.dump(found, open(sys.argv[2], 'w'), indent=1)
