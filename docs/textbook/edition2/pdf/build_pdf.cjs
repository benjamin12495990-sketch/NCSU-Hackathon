// Print textbook.html as a PDF sized for an e-reader (6 x 8 in), with a printed contents list.
//
//   node build_pdf.cjs --in ../textbook.html --out pass1.pdf --layout pass1.json
//   python outline.py pages pass1.pdf pass1.json pages.json        (where each section landed)
//   node build_pdf.cjs --in ../textbook.html --out pass2.pdf --layout pass2.json --pages pages.json
//   python outline.py finish pass2.pdf pass2.json book.pdf         (bookmarks and metadata)
//
// The first pass prints placeholder page numbers of the same width, so the second pass paginates identically;
// outline.py checks that. MathJax, Mermaid and the fonts come from node_modules (npm install in this folder),
// so the build needs no network. Set BOOK_NODE_MODULES to use another node_modules folder.
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const HERE = __dirname;
const NM = process.env.BOOK_NODE_MODULES || path.join(HERE, 'node_modules');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const IN = path.resolve(arg('in', path.join(HERE, '..', 'textbook.html')));
const OUT = path.resolve(arg('out', 'pass1.pdf'));
const LAYOUT = path.resolve(arg('layout', OUT.replace(/\.pdf$/, '.json')));
const PAGES = arg('pages', null);

// Page geometry. The viewport is the printable box, so what the page measures is what gets printed.
const PAGE = { width: '6in', height: '8in', margin: { top: '0.5in', bottom: '0.62in', left: '0.5in', right: '0.5in' } };
const BOX = { width: Math.round((6 - 1.0) * 96), height: Math.round((8 - 1.12) * 96) };

function fontCss() {
  const sets = [
    ['spectral', ['400', '400-italic', '500', '500-italic', '600', '600-italic']],
    ['inter', ['400', '500', '600']],
    ['jetbrains-mono', ['400', '500']],
  ];
  // Fonts go in as data: URLs. A file:// page cannot load file:// fonts (Chromium treats them as cross-origin).
  // Only the subsets the book uses are embedded: latin, latin-ext and greek.
  let css = '';
  for (const [pkg, files] of sets) {
    const dir = path.join(NM, '@fontsource', pkg);
    for (const f of files) {
      const blocks = fs.readFileSync(path.join(dir, f + '.css'), 'utf8').split(/(?=\/\* )/);
      for (const b of blocks) {
        const m = b.match(/^\/\* ([a-z-]+?)-(latin|latin-ext|greek)-\d+-(normal|italic) \*\//);
        if (!m) continue;
        css += b.replace(/src: url\(\.\/files\/([^)]+\.woff2)\) format\('woff2'\)[^;]*;/, (all, file) =>
          "src: url(data:font/woff2;base64," + fs.readFileSync(path.join(dir, 'files', file)).toString('base64') + ") format('woff2');");
      }
    }
  }
  if (!/data:font\/woff2/.test(css)) throw new Error('no fonts embedded from ' + NM);
  return css;
}

(async () => {
  const t0 = Date.now();
  const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: BOX, colorScheme: 'light', deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/net::|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.route('https://cdn.jsdelivr.net/npm/**', async r => {
    const u = new URL(r.request().url());
    const rel = u.pathname.replace(/^\/npm\//, '').replace(/@[0-9][0-9.]*/, '');
    await r.fulfill({ path: path.join(NM, rel) });
  });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.emulateMedia({ media: 'print', colorScheme: 'light' });
  await page.goto('file://' + IN, { waitUntil: 'load' });
  await page.addStyleTag({ content: fontCss() });
  await page.addStyleTag({ content: fs.readFileSync(path.join(HERE, 'print.css'), 'utf8') });
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
  log('loaded');

  // 1. Typeset every formula now, not lazily.
  await page.waitForFunction(() => window.MathJax && MathJax.typesetPromise && MathJax.startup && MathJax.startup.promise, null, { timeout: 60000 });
  await page.evaluate(async () => {
    await MathJax.startup.promise;
    document.querySelectorAll('[data-tex]').forEach(b => b.removeAttribute('data-tex'));
    await MathJax.typesetPromise(Array.from(document.querySelectorAll('section.chapter')));
  });
  await page.waitForTimeout(2000);
  log('math typeset');

  // 2. Diagrams: wait for every Mermaid block to become an SVG.
  await page.waitForFunction(() => Array.from(document.querySelectorAll('pre.mermaid')).every(p => p.querySelector('svg')), null, { timeout: 120000 });
  log('diagrams rendered');

  // 3. Printed contents, with placeholder or real page numbers.
  const pages = PAGES ? JSON.parse(fs.readFileSync(PAGES, 'utf8')) : null;
  await page.evaluate((pages) => {
    const num = id => (pages && pages[id] != null) ? String(pages[id]) : '000';
    const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const partIds = Array.from(document.querySelectorAll('.partband')).map(p => p.id);
    let html = '<h2><a href="#printtoc">Contents</a></h2>';
    document.querySelectorAll('#toc > ol > li.tpart').forEach((tp, i) => {
      const label = tp.querySelector(':scope > span').textContent.trim();
      html += '<a class="pp" href="#' + partIds[i] + '">' + esc(label) + '</a>';
      tp.querySelectorAll(':scope > ol > li.tch').forEach(ch => {
        const a = ch.querySelector(':scope > a');
        if (!a) return;
        const id = a.getAttribute('href').slice(1);
        const b = a.querySelector('b');
        const title = a.textContent.replace(b ? b.textContent : '', '').trim();
        html += '<a class="c" href="#' + id + '"><span class="t"><b>' + esc(b ? b.textContent : '') + '</b>' + esc(title) + '</span><span class="d"></span><span class="pg">' + num(id) + '</span></a>';
        ch.querySelectorAll('.tsub a').forEach(s => {
          const sid = s.getAttribute('href').slice(1);
          html += '<a class="s" href="#' + sid + '"><span class="t">' + esc(s.textContent.trim()) + '</span><span class="d"></span><span class="pg">' + num(sid) + '</span></a>';
        });
      });
    });
    const sec = document.createElement('section');
    sec.className = 'printtoc nomath';
    sec.id = 'printtoc';
    sec.innerHTML = html;
    document.querySelector('.cover').after(sec);
  }, pages);

  // 4. Exercise answers open; everything wider than the column shrinks to fit (CSS zoom), so nothing is cut off.
  const fit = await page.evaluate((box) => {
    document.querySelectorAll('details').forEach(d => { d.open = true; });
    const col = document.querySelector('.col');
    const W = col.clientWidth;
    const out = { width: W, tables: 0, minTable: 1, display: 0, inline: 0, mermaid: 0 };
    // In tables, code may break only after / _ . - (a zero-width space there), never inside a short word.
    document.querySelectorAll('.tw code').forEach(c => {
      const tw = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
      for (let n = tw.nextNode(); n; n = tw.nextNode()) n.nodeValue = n.nodeValue.replace(/([\/_.\-])(?=[^\s])/g, '$1\u200b');
    });
    document.querySelectorAll('.tw').forEach(tw => {
      const t = tw.querySelector('table'); if (!t) return;
      const w = tw.clientWidth - 2, sw = t.scrollWidth;
      if (sw > tw.clientWidth + 1) { const z = w / sw; t.style.zoom = z.toFixed(4); out.tables++; out.minTable = Math.min(out.minTable, z); if (z < 0.8) (out.small = out.small || []).push({ z: +z.toFixed(2), sec: (tw.closest('[id]') || {}).id, near: ((tw.previousElementSibling || {}).id || ''), cols: t.rows[0] ? t.rows[0].cells.length : 0, head: (t.rows[0] ? t.rows[0].textContent : '').replace(/\s+/g, ' ').slice(0, 90) }); }
    });
    document.querySelectorAll('mjx-container[display="true"]').forEach(m => {
      const svg = m.querySelector('svg'); if (!svg) return;
      const par = m.parentElement, pcs = getComputedStyle(par);
      const avail = par.clientWidth - parseFloat(pcs.paddingLeft) - parseFloat(pcs.paddingRight) - 4, sw = svg.getBoundingClientRect().width;
      if (sw > avail) { m.style.zoom = (avail / sw).toFixed(4); out.display++; }
    });
    document.querySelectorAll('mjx-container:not([display="true"])').forEach(m => {
      m.classList.remove('wide');
      const svg = m.querySelector('svg'); if (!svg) return;
      const host = m.closest('li, td, th, p, dd, figcaption, div, aside') || col, hcs = getComputedStyle(host);
      const avail = Math.min(host.clientWidth - parseFloat(hcs.paddingLeft) - parseFloat(hcs.paddingRight), W) - 6, w = svg.getBoundingClientRect().width;
      if (w > avail) { m.style.zoom = (avail / w).toFixed(4); out.inline++; }
    });
    let rules = '', k = 0;
    document.querySelectorAll('pre.mermaid').forEach(pre => {
      const svg = pre.querySelector('svg'); if (!svg) return;
      const vb = svg.viewBox && svg.viewBox.baseVal;
      const natW = parseFloat(svg.getAttribute('data-natural') || '') || (vb && vb.width) || svg.getBoundingClientRect().width;
      const ratio = vb && vb.width ? vb.height / vb.width : svg.getBoundingClientRect().height / svg.getBoundingClientRect().width;
      const cs = getComputedStyle(pre);
      const avail = pre.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const maxH = box.height * 0.8;
      const wFit = Math.min(natW, avail);
      if (!(vb && vb.width) || wFit * ratio <= maxH * 1.3) {
        // Fits on one page, shrinking a little for height if needed.
        const w = Math.min(wFit, maxH / ratio);
        svg.setAttribute('data-pw', String(++k));
        rules += 'pre.mermaid svg[data-pw="' + k + '"]{width:' + w.toFixed(1) + 'px!important;max-width:none!important;height:auto!important}';
        out.mermaid++;
        return;
      }
      // Too tall for a page at a readable size: print it in slices, each cut in a gap between boxes.
      svg.style.setProperty('width', wFit + 'px', 'important');
      svg.style.setProperty('max-width', 'none', 'important');
      svg.style.setProperty('height', 'auto', 'important');
      const r0 = svg.getBoundingClientRect();
      const s = r0.width / vb.width;                       // px per viewBox unit
      const boxes = Array.from(svg.querySelectorAll('g.node, g.cluster, g.edgeLabel')).map(g => {
        const r = g.getBoundingClientRect();
        return { top: vb.y + (r.top - r0.top) / s, bottom: vb.y + (r.bottom - r0.top) / s };
      }).filter(b => b.bottom > b.top);
      const free = c => boxes.every(b => !(b.top < c && c < b.bottom));
      const sliceUnits = maxH / s, end = vb.y + vb.height, cuts = [vb.y];
      let y = vb.y;
      while (end - y > sliceUnits) {
        const target = y + sliceUnits;
        const cands = boxes.map(b => b.bottom + 3).filter(c => c > y + sliceUnits * 0.4 && c <= target && free(c));
        const c = cands.length ? Math.max(...cands) : target;
        cuts.push(c); y = c;
      }
      cuts.push(end);
      const holder = document.createElement('div');
      for (let i = 0; i + 1 < cuts.length; i++) {
        const a = cuts[i], b = cuts[i + 1];
        const part = svg.cloneNode(true);
        part.removeAttribute('style');
        part.setAttribute('viewBox', vb.x + ' ' + a + ' ' + vb.width + ' ' + (b - a));
        part.setAttribute('class', (svg.getAttribute('class') || '') + ' slice');
        part.setAttribute('data-pw', String(++k));
        rules += 'pre.mermaid svg[data-pw="' + k + '"]{width:' + wFit.toFixed(1) + 'px!important;height:' + ((b - a) * s).toFixed(1) + 'px!important;max-width:none!important}';
        holder.appendChild(part);
      }
      pre.classList.add('sliced');
      svg.replaceWith(...holder.childNodes);
      out.mermaid++;
      (out.sliced = out.sliced || []).push({ sec: (pre.closest('[id]') || {}).id, slices: cuts.length - 1, width: Math.round(wFit) });
    });
    const st = document.createElement('style'); st.textContent = rules; document.head.appendChild(st);
    return out;
  }, BOX);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  const fontsUsed = await page.evaluate(() => Array.from(document.fonts).filter(f => f.status === 'loaded').map(f => f.family + ' ' + f.weight + ' ' + f.style));
  log('fitted', JSON.stringify(fit));
  log('fonts loaded', fontsUsed.length, JSON.stringify(Array.from(new Set(fontsUsed))));

  // 5. Checks, and the bookmark plan for outline.py.
  const report = await page.evaluate(() => {
    const col = document.querySelector('.col');
    const right = col.getBoundingClientRect().right + 1;
    const over = [];
    document.querySelectorAll('section.chapter *, section.printtoc *, section.cover *').forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width && r.right > right) {
        let clipped = false;
        for (let a = el.parentElement; a && a !== col; a = a.parentElement) {
          const o = getComputedStyle(a).overflowX; if (o !== 'visible') { clipped = true; break; }
        }
        if (!clipped) { const m = el.closest('mjx-container'); over.push({ tag: el.tagName, id: (el.closest('[id]') || {}).id, by: Math.round(r.right - right), mj: m ? { d: m.getAttribute('display'), z: m.style.zoom, cls: m.className, p: m.parentElement.tagName + '.' + m.parentElement.className, pw: Math.round(m.parentElement.getBoundingClientRect().width), mw: Math.round(m.getBoundingClientRect().width), tex: (m.querySelector('mjx-assistive-mml') ? '' : '') } : null }); }
      }
    });
    const merr = document.querySelectorAll('mjx-merror, [data-mjx-error]').length;
    let raw = 0;
    document.querySelectorAll('section.chapter *').forEach(el => {
      if (el.closest('.nomath, pre, code, script')) return;
      for (const n of el.childNodes) if (n.nodeType === 3 && /\\\(|\\\[/.test(n.nodeValue)) raw++;
    });
    const plan = [{ level: 0, title: 'Cover', id: null }, { level: 0, title: 'Contents', id: 'printtoc' }];
    const partIds = Array.from(document.querySelectorAll('.partband')).map(p => p.id);
    document.querySelectorAll('#toc > ol > li.tpart').forEach((tp, i) => {
      plan.push({ level: 0, title: tp.querySelector(':scope > span').textContent.trim(), id: partIds[i] });
      tp.querySelectorAll(':scope > ol > li.tch').forEach(ch => {
        const a = ch.querySelector(':scope > a'); if (!a) return;
        const b = a.querySelector('b');
        const title = (b ? b.textContent.trim() + '  ' : '') + a.textContent.replace(b ? b.textContent : '', '').trim();
        plan.push({ level: 1, title, id: a.getAttribute('href').slice(1) });
        ch.querySelectorAll('.tsub a').forEach(s => plan.push({ level: 2, title: s.textContent.trim(), id: s.getAttribute('href').slice(1) }));
      });
    });
    return { overflow: over.slice(0, 40), overflowCount: over.length, merror: merr, rawTex: raw,
      mjx: document.querySelectorAll('mjx-container').length, mermaidSvg: document.querySelectorAll('pre.mermaid svg').length, plan };
  });
  log('checks', JSON.stringify({ overflowCount: report.overflowCount, merror: report.merror, rawTex: report.rawTex, mjx: report.mjx, mermaid: report.mermaidSvg }));
  if (report.overflowCount) console.log(JSON.stringify(report.overflow.slice(0, 15)));

  await page.pdf({
    path: OUT, width: PAGE.width, height: PAGE.height, margin: PAGE.margin, printBackground: true,
    displayHeaderFooter: true, outline: true, tagged: true,
    headerTemplate: '<span></span>',
    footerTemplate: '<div style="width:100%;text-align:center;font-family:Inter,Arial,sans-serif;font-size:7.5px;color:#8a837c"><span class="pageNumber"></span></div>',
  });
  log('printed', OUT, (fs.statSync(OUT).size / 1e6).toFixed(1) + ' MB');
  fs.writeFileSync(LAYOUT, JSON.stringify({ fit, errors: errors.slice(0, 30), ...report }, null, 1));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
