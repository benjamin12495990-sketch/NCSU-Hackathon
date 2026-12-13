"""Check chapter fragments against SPEC.md before assembly. Usage: python3 check.py [chNN.html ...] (default: all)."""
import html
import re
import sys
from pathlib import Path

BOOK = Path(__file__).resolve().parent
CHAPTERS = BOOK / 'chapters'
sys.path.insert(0, str(BOOK))
from assemble import FORBIDDEN, strip_tags  # noqa: E402

HARD_COLOUR = re.compile(r'(?:fill|stroke)="(?:#(?:0{3}|0{6}|f{3}|f{6}|[0-9a-f]{3}|[0-9a-f]{6})|black|white|red|blue|gray|grey)"', re.I)


def check(path):
    t = path.read_text(encoding='utf-8')
    name = path.name
    out = []
    num = name[2:4] if name.startswith('ch') else None
    body = re.sub(r'<dl class="gloss-src".*?</dl>', '', t, flags=re.S)
    words = len(strip_tags(body).split())
    for rx, what in FORBIDDEN:
        for m in rx.finditer(t):
            out.append(f'FORBIDDEN {what}: {t[max(0, m.start() - 40):m.end() + 40]!r}')
    if num and f'id="ch-{num}"' not in t:
        out.append('missing section id')
    for tag in ('section', 'div', 'aside', 'figure', 'table', 'details', 'pre', 'ol', 'ul', 'dl', 'svg'):
        a, b = len(re.findall(rf'<{tag}[\s>]', t)), t.count(f'</{tag}>')
        if a != b:
            out.append(f'unbalanced <{tag}>: {a} open, {b} close')
    if t.count('\\(') != t.count('\\)'):
        out.append(f'inline math unbalanced {t.count(chr(92) + "(")}/{t.count(chr(92) + ")")}')
    if t.count('\\[') != t.count('\\]'):
        out.append(f'display math unbalanced {t.count(chr(92) + "[")}/{t.count(chr(92) + "]")}')
    # bare < or > inside math
    for m in re.finditer(r'\\\((.*?)\\\)|\\\[(.*?)\\\]', t, re.S):
        s = m.group(1) or m.group(2) or ''
        if re.search(r'<(?!/?(?:span|em|strong|b|i|sub|sup)\b)', s) or '>' in s.replace('&gt;', ''):
            if '<' in s or '>' in s:
                out.append(f'raw < or > in math: {s[:80]!r}')
                break
    if 'class="exercises"' not in t:
        out.append('no exercises')
    if 'class="sources"' not in t:
        out.append('no sources')
    if 'class="gloss-src"' not in t:
        out.append('no glossary')
    for m in HARD_COLOUR.finditer(t):
        out.append(f'hard-coded SVG colour {m.group(0)}')
        break
    ids = re.findall(r'\sid="([^"]+)"', t)
    dup = {i for i in ids if ids.count(i) > 1}
    if dup:
        out.append(f'duplicate ids {sorted(dup)[:6]}')
    hrefs = set(re.findall(r'href="#([^"]+)"', t))
    stats = dict(words=words, h3=len(re.findall(r'<h3', t)), eq=t.count('\\(') + t.count('\\['), code=t.count('<pre><code'),
                 fig=t.count('<figure') + t.count('class="mermaid"'), ex=t.count('<details>'),
                 gloss=len(re.findall(r'<dt>', t.split('class="gloss-src"')[-1])) if 'gloss-src' in t else 0,
                 unv=t.count('class="unv"'))
    return name, stats, out, hrefs, set(ids)


def main():
    files = [CHAPTERS / a for a in sys.argv[1:]] or sorted(CHAPTERS.glob('ch[0-9][0-9].html')) + sorted(CHAPTERS.glob('app*.html'))
    all_ids, all_hrefs = set(), {}
    for f in files:
        name, stats, out, hrefs, ids = check(f)
        all_ids |= ids
        all_hrefs[name] = hrefs
        print(name, stats)
        for o in out[:15]:
            print('   ', o)
    for name, hrefs in all_hrefs.items():
        broken = sorted(h for h in hrefs if h not in all_ids and not re.fullmatch(r'ch-\d\d(-\d+|-ex|-src)?|app-[abc]', h))
        if broken:
            print(name, 'links to ids not in the checked files:', broken[:10])


if __name__ == '__main__':
    main()
