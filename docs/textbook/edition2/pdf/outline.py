"""Page numbers and bookmarks for the e-reader PDF (see build_pdf.cjs).

  python outline.py pages  pass1.pdf pass1.json pages.json   where each contents entry landed (1-based page numbers)
  python outline.py finish pass2.pdf pass2.json book.pdf [pages.json]
      checks that pass 2 paginated like pass 1, replaces Chromium's heading outline with
      Parts > Chapters > Sections, opens the bookmarks panel, and sets the title.

Needs pypdf. Chromium writes a named destination for every element a link points at; the printed contents links
every part, chapter and section, so each has one.
"""
import json
import sys

from pypdf import PdfReader, PdfWriter
from pypdf.generic import Fit, NameObject

TITLE = 'Materials, models, machines (second edition)'
SUBJECT = ('A textbook of the materials-design project: concrete science, eight more material families, data, '
           'tree models, neural networks, uncertainty, the nightly GPU pipeline, the web app and the lab pilot.')


def destinations(reader):
    out = {}
    for name, dest in reader.named_destinations.items():
        key = name[1:] if name.startswith('/') else name
        out[key] = (reader.get_destination_page_number(dest), dest.get('/Top'))
    return out


def pages(pdf, layout, out):
    reader = PdfReader(pdf)
    plan = json.load(open(layout, encoding='utf-8'))['plan']
    dest = destinations(reader)
    result, missing = {}, []
    for item in plan:
        if item['id'] is None:
            continue
        if item['id'] in dest:
            result[item['id']] = dest[item['id']][0] + 1
        else:
            missing.append(item['id'])
    if missing:
        sys.exit(f'no destination for {len(missing)} ids, e.g. {missing[:5]}')
    json.dump(result, open(out, 'w', encoding='utf-8'), indent=0)
    print(f'{len(result)} entries, {len(reader.pages)} pages -> {out}')


def finish(pdf, layout, out, pages_json=None):
    reader = PdfReader(pdf)
    plan = json.load(open(layout, encoding='utf-8'))['plan']
    dest = destinations(reader)
    if pages_json:
        want = json.load(open(pages_json, encoding='utf-8'))
        moved = [(k, v, dest[k][0] + 1) for k, v in want.items() if k in dest and dest[k][0] + 1 != v]
        if moved:
            sys.exit(f'{len(moved)} entries moved between passes, e.g. {moved[:5]}')
        print('pagination matches pass 1 for', len(want), 'entries')
    writer = PdfWriter(clone_from=reader)
    if '/Outlines' in writer.root_object:
        del writer.root_object['/Outlines']
    parents = {}
    for item in plan:
        level = item['level']
        if item['id'] is None:
            page, fit = 0, Fit.fit()
        else:
            page, top = dest[item['id']]
            fit = Fit.xyz(top=top) if top is not None else Fit.fit()
        parent = parents.get(level - 1) if level > 0 else None
        parents[level] = writer.add_outline_item(item['title'], page, parent=parent, fit=fit, is_open=(level == 0))
    writer.root_object[NameObject('/PageMode')] = NameObject('/UseOutlines')
    writer.add_metadata({'/Title': TITLE, '/Subject': SUBJECT, '/Creator': 'Chromium print via build_pdf.cjs; bookmarks by outline.py (pypdf)'})
    writer.compress_identical_objects(remove_duplicates=True, remove_unreferenced=True)
    with open(out, 'wb') as f:
        writer.write(f)
    print(f'{len(plan)} bookmarks, {len(reader.pages)} pages -> {out}')


if __name__ == '__main__':
    mode = sys.argv[1]
    if mode == 'pages':
        pages(*sys.argv[2:5])
    elif mode == 'finish':
        finish(*sys.argv[2:6])
    else:
        sys.exit(__doc__)
