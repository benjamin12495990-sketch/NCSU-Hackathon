"""Assemble the textbook: shell.html + every chNN.html / appB.html fragment -> textbook.html.

Builds the table of contents from the fragments' headings, compiles Appendix A (glossary) from each chapter's hidden
<dl class="gloss-src">, Appendix C (external references) from each chapter's sources list, counts words, equations, code
excerpts, figures and exercises, and checks the fragments for things that must never ship (local paths, sealed file
contents markers, scripts, styles).
"""
import html
import os
import re
import sys
from pathlib import Path

BOOK = Path(os.environ.get('BOOK_DIR', Path(__file__).resolve().parent))
CHAPTERS = BOOK / 'chapters'
OUT = BOOK / 'textbook.html'

PARTS = [
    ('Part I', 'The project', [1, 2, 3]),
    ('Part II', 'The other materials', [4]),
    ('Part III', 'Data and evidence', [5, 6]),
    ('Part IV', 'Models', [7, 8, 9, 10, 11, 12]),
    ('Part V', 'Software', [13, 14, 15, 16]),
    ('Part VI', 'Practice', [17, 18, 19, 20]),
]
TITLES = {
    1: 'Introduction and the story of the project', 2: 'Cement and concrete science',
    3: 'Embodied carbon, exposure classes and physical inputs', 4: 'The science of the other eight families',
    5: 'Data: sources, licences, splits and sealing', 6: 'Measuring a model', 7: 'Gradient-boosted trees',
    8: 'Neural networks from first principles', 9: 'Training networks in practice', 10: 'Crystal graph neural networks',
    11: 'Uncertainty and intervals', 12: 'Searching for settings', 13: 'The nightly GPU pipeline', 14: 'The web application',
    15: 'Generating and ranking candidates', 16: '3D graphics and visualisation', 17: 'The lab pilot',
    18: 'Decisions and lessons', 19: 'Where every model stands', 20: 'Limits, open problems and roadmap',
}

FORBIDDEN = [
    (re.compile(r'[A-Za-z]:\\\\?Users', re.I), 'Windows user path'),
    (re.compile(r'/home/[a-z]'), 'home path'),
    (re.compile(r'/workspace/'), 'workspace path'),
    (re.compile(r'/tmp/claude'), 'scratch path'),
    (re.compile(r'[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}', re.I), 'e-mail address'),
    (re.compile(r'<script', re.I), 'script tag'),
    (re.compile(r'<style', re.I), 'style tag'),
]
# Names that must never ship (user names, private projects) are kept out of the repository: one regular expression per
# line in private_patterns.txt next to this file, which .gitignore excludes.
_private = Path(__file__).resolve().parent / 'private_patterns.txt'
if _private.exists():
    for _line in _private.read_text(encoding='utf-8').splitlines():
        if _line.strip() and not _line.startswith('#'):
            FORBIDDEN.append((re.compile(_line.strip(), re.I), 'private name'))


def strip_tags(s):
    s = re.sub(r'</?(?:sub|sup|b|i|em|strong|code|span|a|small)\b[^>]*>', '', s)
    return html.unescape(re.sub(r'<[^>]+>', ' ', s))


def load_fragments():
    frags = {}
    for p in sorted(CHAPTERS.glob('ch[0-9][0-9].html')):
        frags[int(p.stem[2:])] = p.read_text(encoding='utf-8')
    app_b = CHAPTERS / 'appB.html'
    return frags, (app_b.read_text(encoding='utf-8') if app_b.exists() else None)


def check(name, text):
    problems = []
    for rx, what in FORBIDDEN:
        for m in rx.finditer(text):
            line = text.count('\n', 0, m.start()) + 1
            problems.append(f'{name}:{line}: {what}: {text[max(0, m.start() - 30):m.end() + 30]!r}')
    if text.count('<section') != text.count('</section>'):
        problems.append(f'{name}: unbalanced <section>')
    if text.count('\\(') != text.count('\\)'):
        problems.append(f'{name}: unbalanced inline math {text.count(chr(92) + "(")} vs {text.count(chr(92) + ")")}')
    if text.count('\\[') != text.count('\\]'):
        problems.append(f'{name}: unbalanced display math')
    return problems


def headings(frag):
    """[(level, id, text)] for h2 (chapter) and h3 with ids."""
    out = []
    m = re.search(r'<h2[^>]*>(.*?)</h2>', frag, re.S)
    if m:
        out.append((2, None, strip_tags(m.group(1)).strip()))
    for m in re.finditer(r'<h3[^>]*\bid="([^"]+)"[^>]*>(.*?)</h3>', frag, re.S):
        out.append((3, m.group(1), tex_plain(re.sub(r'\s+', ' ', strip_tags(m.group(2))).strip())))
    return out


GREEK = {'alpha': 'α', 'beta': 'β', 'gamma': 'γ', 'delta': 'δ', 'epsilon': 'ε', 'lambda': 'λ', 'mu': 'μ', 'sigma': 'σ', 'tau': 'τ', 'theta': 'θ'}


def tex_plain(s):
    """Contents titles are not typeset, so a short formula in a heading is written out as plain text."""
    def one(m):
        t = re.sub(r'\\([a-zA-Z]+)', lambda g: GREEK.get(g.group(1), g.group(1)), m.group(1))
        return t.replace(' - ', ' − ').replace('{', '').replace('}', '').strip()
    return re.sub(r'\\\((.*?)\\\)', one, s)


def glossary(frags):
    terms = {}
    for n, f in frags.items():
        for dl in re.findall(r'<dl class="gloss-src"[^>]*>(.*?)</dl>', f, re.S):
            for dt, dd in re.findall(r'<dt>(.*?)</dt>\s*<dd>(.*?)</dd>', dl, re.S):
                key = strip_tags(dt).strip()
                slug = re.sub(r'[^a-z0-9]+', '-', key.lower()).strip('-')
                if key and slug not in {re.sub(r'[^a-z0-9]+', '-', k.lower()).strip('-') for k in terms}:
                    terms[key] = (dd.strip(), n)
    rows = ''.join(f'<dt id="g-{re.sub(r"[^a-z0-9]+", "-", k.lower()).strip("-")}">{html.escape(k)}</dt>'
                   f'<dd>{v[0]} <a class="gref" href="#ch-{v[1]:02d}">Ch. {v[1]}</a></dd>'
                   for k, v in sorted(terms.items(), key=lambda kv: kv[0].lower()))
    return len(terms), rows


def references(frags):
    refs = {}
    for n, f in frags.items():
        for block in re.findall(r'<div class="sources">(.*?)</div>', f, re.S):
            for li in re.findall(r'<li>(.*?)</li>', block, re.S):
                if 'href="http' not in li:
                    continue
                key = re.sub(r'\s+', ' ', strip_tags(li)).strip().lower()[:140]
                refs.setdefault(key, [li.strip(), set()])[1].add(n)
    items = sorted(refs.values(), key=lambda v: strip_tags(v[0]).strip().lower())
    return len(items), ''.join(f'<li>{li} <span class="gref">({", ".join(f"Ch. {c}" for c in sorted(chs))})</span></li>'
                               for li, chs in items)


def main():
    frags, app_b = load_fragments()
    problems = []
    for n, f in frags.items():
        problems += check(f'ch{n:02d}', f)
    if app_b:
        problems += check('appB', app_b)
    if problems:
        print('PROBLEMS:')
        print('\n'.join(problems[:80]))
        if '--force' not in sys.argv:
            sys.exit(1)

    toc, body = [], []
    for part, pname, chs in PARTS:
        have = [c for c in chs if c in frags]
        toc.append(f'<li class="tpart"><span>{part} · {pname}</span><ol>')
        body.append(f'<div class="partband" id="{part.lower().replace(" ", "-")}"><p class="pnum">{part}</p><p class="pname">{pname}</p></div>')
        for c in chs:
            if c in frags:
                hs = headings(frags[c])
                title = hs[0][2] if hs and hs[0][0] == 2 else TITLES[c]
                subs = ''.join(f'<li><a href="#{i}">{html.escape(t)}</a></li>' for lv, i, t in hs if lv == 3)
                toc.append(f'<li class="tch"><a href="#ch-{c:02d}"><b>{c}</b> {html.escape(title)}</a><ol class="tsub">{subs}</ol></li>')
                body.append(frags[c])
            else:
                toc.append(f'<li class="tch missing"><span><b>{c}</b> {html.escape(TITLES[c])} (not written)</span></li>')
        toc.append('</ol></li>')
    n_gloss, gloss = glossary(frags)
    n_refs, refs = references(frags)
    toc.append('<li class="tpart"><span>Appendices</span><ol>')
    toc.append('<li class="tch"><a href="#app-a"><b>A</b> Glossary</a></li>')
    if app_b:
        hs = headings(app_b)
        subs = ''.join(f'<li><a href="#{i}">{html.escape(t)}</a></li>' for lv, i, t in hs if lv == 3)
        toc.append(f'<li class="tch"><a href="#app-b"><b>B</b> File map and commands</a><ol class="tsub">{subs}</ol></li>')
    toc.append('<li class="tch"><a href="#app-c"><b>C</b> External references</a></li></ol></li>')
    body.append('<div class="partband" id="appendices"><p class="pnum">Appendices</p><p class="pname">Reference</p></div>')
    body.append(f'<section class="chapter" id="app-a"><header class="chhead"><p class="chnum">Appendix A</p><h2>Glossary</h2>'
                f'<p class="chlede">{n_gloss} terms, gathered from the chapters that introduce them.</p></header>'
                f'<dl class="glossary">{gloss}</dl></section>')
    if app_b:
        body.append(app_b)
    body.append(f'<section class="chapter" id="app-c"><header class="chhead"><p class="chnum">Appendix C</p><h2>External references</h2>'
                f'<p class="chlede">{n_refs} papers, datasets, standards and documents cited in the chapters, with the chapters that cite them. '
                f'Repository files are listed in each chapter\'s own sources.</p></header><ol class="refs">{refs}</ol></section>')

    allbody = '\n'.join(body)
    plain = strip_tags(re.sub(r'<dl class="gloss-src".*?</dl>', '', allbody, flags=re.S))
    stats = {
        'words': len(plain.split()),
        'chapters': len(frags),
        'equations': allbody.count('\\(') + allbody.count('\\['),
        'code': allbody.count('<pre><code'),
        'figures': allbody.count('<figure') + allbody.count('class="mermaid"'),
        'exercises': len(re.findall(r'<li>[^<]*?(?:<[^>]+>[^<]*?)*?<details>', allbody)),
        'gloss': n_gloss,
        'refs': n_refs,
    }
    stats['exercises'] = sum(len(re.findall(r'<details>', ex)) for ex in re.findall(r'<div class="exercises">(.*?)</div>\s*<div class="sources">', allbody, re.S))
    shell = (BOOK / 'shell.html').read_text(encoding='utf-8')
    out = (shell.replace('{{TOC}}', '\n'.join(toc)).replace('{{BODY}}', allbody)
           .replace('{{WORDS}}', f'{stats["words"]:,}').replace('{{CHAPTERS}}', str(stats['chapters']))
           .replace('{{EQUATIONS}}', f'{stats["equations"]:,}').replace('{{CODE}}', f'{stats["code"]:,}')
           .replace('{{FIGURES}}', str(stats['figures'])).replace('{{EXERCISES}}', str(stats['exercises']))
           .replace('{{HOURS}}', f'{stats["words"] / 230 / 60:.0f}').replace('{{PAGES}}', f'{stats["words"] / 450:,.0f}'))
    OUT.write_text(out, encoding='utf-8')
    print(stats, f'{OUT.stat().st_size / 1e6:.2f} MB')


if __name__ == '__main__':
    main()
