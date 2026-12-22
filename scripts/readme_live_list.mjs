// The README's list of what the menu offers, written from src/lib/domains.js so the two cannot drift apart.
//   node scripts/readme_live_list.mjs           check: exits 1 if README.md's list differs from domains.js
//   node scripts/readme_live_list.mjs --write   rewrite the list in README.md (between the two marker comments)
// npm test runs the check (src/lib/readmeLiveList.test.mjs).
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DOMAINS } from '../src/lib/domains.js'

export const START = '<!-- live-list:start (written by scripts/readme_live_list.mjs from src/lib/domains.js; do not edit by hand) -->'
export const END = '<!-- live-list:end -->'
export const README = join(dirname(fileURLToPath(import.meta.url)), '..', 'README.md')

function how(d) {
  if (d.id === 'concrete') return 'its own page; the designer runs gradient-boosted trees in your browser'
  if (d.tool) return 'no trained model; fitting and planning run in your browser on the measurements you enter (`src/lib/rival/`)'
  if (d.pipeline) return 'models trained in the GPU pipeline, read from `public/pipeline/`'
  if (d.trainedOffline) return 'a model trained and checked offline (`domains/' + d.id + '/`)'
  return 'trains a small network in your browser (`FamilyPage.jsx`, files in `public/model/' + d.id + '/`)'
}

export function liveList(domains = DOMAINS) {
  const fams = domains.filter((d) => !d.overview && !d.tool)
  const live = fams.filter((d) => d.live)
  const tools = domains.filter((d) => d.tool)
  const lines = [
    `The menu has ${fams.length} simulations (families of materials), ${live.length} of them live, plus ${domains.filter((d) => d.overview).length} overview page.`
      + (tools.length ? ` It also has ${tools.length} general tool${tools.length > 1 ? 's' : ''} that ${tools.length > 1 ? 'are' : 'is'} not tied to a family: ${tools.map((d) => d.label).join(', ')}.` : ''),
    '',
    ...domains.map((d) => `- **${d.label}**${d.overview ? ' (overview)' : d.live ? '' : ' (planned, not live)'}: ${d.purposeText}. `
      + (d.overview ? '' : d.live ? `Live: ${how(d)}.` : 'Choosing it shows what it would predict, vary and rank by.')).map((l) => l.trimEnd()),
  ]
  return lines.join('\n')
}

export function readmeBlock(text) {
  const a = text.indexOf(START)
  const b = text.indexOf(END)
  if (a < 0 || b < a) throw new Error('README.md has no live-list markers')
  return { before: text.slice(0, a + START.length), body: text.slice(a + START.length, b), after: text.slice(b) }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const text = readFileSync(README, 'utf8')
  const { before, body, after } = readmeBlock(text)
  const want = '\n' + liveList() + '\n'
  if (process.argv.includes('--write')) {
    writeFileSync(README, before + want + after)
    console.log('README.md: live list rewritten from src/lib/domains.js')
  } else if (body !== want) {
    console.error('README.md: the live list differs from src/lib/domains.js; run: node scripts/readme_live_list.mjs --write')
    process.exit(1)
  } else {
    console.log('README.md: the live list matches src/lib/domains.js')
  }
}
