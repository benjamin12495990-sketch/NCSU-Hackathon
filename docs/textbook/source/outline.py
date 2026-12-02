"""Replace Chromium's bookmarks with a clean two-level outline: parts, then their chapters, each at its verified page."""
import json, re, sys
from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject
src, pages_json, out = sys.argv[1:4]
pages = json.loads(open(pages_json).read())
book = open('book.html').read()
w = PdfWriter(clone_from=PdfReader(src))
if '/Outlines' in w._root_object:
    del w._root_object['/Outlines']
w.add_outline_item('Contents', 1)
parent = None
for m in re.finditer(r'<div class="part" id="([^"]+)"><h2>(.*?)</h2>|<section class="ch[^"]*" id="([^"]+)">\s*<h2><span class="n">([^<]+)</span>(.*?)</h2>', book, re.S):
    if m.group(1):
        parent = w.add_outline_item(re.sub(r'<[^>]+>', '', m.group(2)).strip(), pages[m.group(1)] - 1)
    else:
        title = f"{m.group(4).strip()}. {re.sub(r'<[^>]+>', '', m.group(5)).strip()}"
        w.add_outline_item(title, pages[m.group(3)] - 1, parent=parent)
w.page_mode = '/UseOutlines'
w.add_metadata({'/Title': 'Materials, Models, Machines', '/Subject': 'A textbook of the project, from the kernel to the chemistry', '/Author': 'Claude'})
w.write(out)
r = PdfReader(out)
print('pages', len(r.pages), 'top-level bookmarks', sum(1 for x in r.outline if not isinstance(x, list)))
links = sum(1 for p in r.pages for a in (p.get('/Annots') or []) if a.get_object().get('/Subtype') == '/Link')
print('internal links kept:', links)
for x in r.outline[:4]:
    print(x if isinstance(x, list) and False else (x.title if not isinstance(x, list) else '  ' + x[0].title))
