"""Assemble the textbook HTML for print. Usage: python3 build.py [pages.json]  (pages.json: {anchor id: page number} from a first render)"""
import html
import json
import re
import sys
from pathlib import Path

D = Path(__file__).resolve().parent
PARTS = ['10_part1.html', '20_part2.html', '30_part3.html', '40_part4.html', '50_part5.html', '60_part6.html']
pages = json.loads(Path(sys.argv[1]).read_text()) if len(sys.argv) > 1 else {}

body = '\n'.join((D / p).read_text() for p in PARTS)

# 1. Self-check questions: questions stay in the chapter, answers move to Appendix D (folded answers do not print).
answers = []   # (chapter id, chapter label, title, [(q, a)])
def chapter_sub(m):
    sec = m.group(0)
    cid = re.search(r'<section class="ch" id="([^"]+)"', sec).group(1)
    label = re.search(r'<span class="n">([^<]+)</span>', sec).group(1)
    title = re.sub(r'<[^>]+>', '', re.search(r'<span class="n">[^<]+</span>(.*?)</h2>', sec, re.S).group(1)).strip()
    qa = re.findall(r'<details class="check"><summary>(.*?)</summary>(.*?)</details>', sec, re.S)
    if not qa:
        return sec
    answers.append((cid, label, title, qa))
    first = sec.index('<details class="check">')
    last = sec.rindex('</details>') + len('</details>')
    items = ''.join(f'<li>{q}</li>' for q, _ in qa)
    block = f'<ol class="questions">{items}</ol><p style="font-size:9.5pt;color:var(--soft);margin-top:.5em">Answers: Appendix D, page {pages.get("appD", "000")}.</p>'
    return sec[:first] + block + sec[last:]
body = re.sub(r'<section class="ch" id="[^"]+">.*?</section>', chapter_sub, body, flags=re.S)

ans = ['<section class="ch answers" id="appD"><h2><span class="n">Appendix D</span>Answers to the questions</h2>',
       '<p class="goal">Try each question before reading its answer. The page number takes you back to the chapter.</p>']
for cid, label, title, qa in answers:
    ans.append(f'<h3>{label}. {title} <span style="font-size:10pt;color:var(--soft);font-weight:400">(page {pages.get(cid, "000")})</span></h3><ol>')
    for q, a in qa:
        a = re.sub(r'^\s*<p>|</p>\s*$', '', a.strip())
        ans.append(f'<li><span class="q">{q}</span> {a}</li>')
    ans.append('</ol>')
ans.append('</section>')
body += '\n' + '\n'.join(ans)

# 2. Contents, from the part and chapter headings.
toc = []
for m in re.finditer(r'<div class="part" id="([^"]+)"><h2>(.*?)</h2>|<section class="ch[^"]*" id="([^"]+)">\s*<h2><span class="n">([^<]+)</span>(.*?)</h2>', body, re.S):
    if m.group(1):
        pid, t = m.group(1), re.sub(r'<[^>]+>', '', m.group(2))
        toc.append(f'<li class="p"><a href="#{pid}"><span class="t">{t}</span><span class="dots"></span><span class="pg">{pages.get(pid, "000")}</span></a></li>')
    else:
        cid, label, t = m.group(3), m.group(4), re.sub(r'<[^>]+>', '', m.group(5)).strip()
        k = label.replace('Chapter ', '').replace('Appendix ', '')
        toc.append(f'<li class="c"><a href="#{cid}"><span class="t"><span class="k">{k}</span>{t}</span><span class="dots"></span><span class="pg">{pages.get(cid, "000")}</span></a></li>')

layers = [('Our system', 'The nightly pipeline, the website, and the data we bring in from others', 'Ch. 22 to 25', 10),
          ('The science', 'Atoms, crystals, DFT, concrete, alloys, polymers, electrolytes, dielectrics', 'Ch. 15 to 21', 14),
          ('Honest measurement', 'Test splits, groups, leakage, intervals, and rules fixed before looking', 'Ch. 12 to 14', 18),
          ('Learning from data', 'What a model is, baselines, decision trees, neural networks, crystal graphs', 'Ch. 9 to 11', 22),
          ('The GPU', 'Why a graphics card trains models: thousands of small calculators at once', 'Ch. 8', 26),
          ('History of the code', 'Git, GitHub, commits, and the fingerprints called hashes', 'Ch. 6 to 7', 30),
          ('Code', 'Python, packages, virtual environments, tests', 'Ch. 5', 34),
          ('Networks', 'HTTP, APIs, keys, proxies, and the cloud workspace', 'Ch. 4', 38),
          ('Operating system', 'The kernel, processes, shells, exit codes, sleep and wake', 'Ch. 2 to 3', 42),
          ('Silicon', 'Bits, the processor, memory, storage', 'Ch. 1', 46)]
cover = ('<div class="cover"><h1>Materials,<br>Models,<br>Machines</h1>'
         '<p class="sub">A textbook of everything the project does: from the electricity in the chip to the chemistry of concrete, '
         'and how our models learn every night. Each layer rests on the ones below it.</p><div class="stack">'
         + ''.join(f'<div class="layer" style="--t:{t}%"><b>{b}</b><span>{s}</span><i>{c}</i></div>' for b, s, c, t in layers)
         + '</div><div class="foot"><span>Written 2 December 2026, for the project team</span><span>25 chapters and 4 appendices</span></div></div>')

front = ('<div class="front"><h2>How to read this book</h2>'
         '<p>The chapters climb from the machine to the science to our own system, but each one stands on its own: if you know what a process is, skip to the GPU; if you want the chemistry, start at Part V. Words in <b>bold</b> are defined where they first appear and again in the glossary (Appendix B).</p>'
         '<p>The book describes the project as it stood on 2 December 2026. Where a statement is about this project and is not settled, it carries a label: '
         '<span class="tag">Certain</span> checked, <span class="tag">Likely</span> supported but not proven, <span class="tag">Speculative</span> a guess. General science and computing facts are standard textbook material and are not labelled.</p>'
         '<p>Every chapter ends with questions. Try them before turning to the answers in Appendix D: retrieving an idea from memory is what makes it stick. The boxes headed <i>In our project</i> tie the general idea to something that actually happened here; the decision numbers (DEC-…) and lesson numbers (LES-…) refer to <code>docs/DECISIONS.md</code> in the repository, where each is written up in full.</p>'
         '<h2 style="margin-top:22pt">Contents</h2><ol class="toc">' + ''.join(toc) + '</ol></div>')

# Bookmarks: a space after the chapter label, and the boxes' small headings are not headings.
body = re.sub(r'(<span class="n">[^<]+)</span>', r'\1 </span>', body)
body = body.replace('<h4>', '<p class="nh">').replace('</h4>', '</p>')
cover = cover.replace('<br>', '<br> ')
head = (D / 'print_head.html').read_text()
(D / 'book.html').write_text(head + cover + front + body + '\n</body></html>\n')
print('chapters with questions:', len(answers), 'questions:', sum(len(q) for *_, q in answers), 'toc entries:', len(toc))
