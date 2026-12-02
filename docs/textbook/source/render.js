// node render.js book.html out.pdf : print the book with Chromium (fonts loaded first), with PDF bookmarks from the headings.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const [src, out] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('file://' + path.resolve(src), { waitUntil: 'networkidle', timeout: 120000 });
  await page.evaluate(() => document.fonts.ready);
  const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family + ' ' + f.weight));
  console.log('fonts loaded:', [...new Set(fonts)].join(', '));
  await page.pdf({ path: out, printBackground: true, preferCSSPageSize: true, outline: true, tagged: true });
  await browser.close();
})();
