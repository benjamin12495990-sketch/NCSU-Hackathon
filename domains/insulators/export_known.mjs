// Which of the insulator designer's candidates Materials Project already lists, in any structure.
//
//   node domains/insulators/export_known.mjs public/model/insulators/compounds.json public/model/insulators/mp_known.json
//
// The designer calls a candidate "new" when neither our data nor Materials Project's dielectric calculations have it. Many such
// formulas are still in Materials Project's main database (some made in a lab and matched to an ICSD entry, some on the convex hull);
// that is worth knowing before anyone spends time on one. This script builds the candidates with the page's own code
// (src/lib/insulatorDesign.js), asks the Materials Project API for every distinct reduced formula, and writes a small summary per
// formula plus, per candidate, the lowest-energy listed structure with the same number of sites and crystal system.
//
// Only the API is used (the Materials Project terms forbid scraping the website), through curl. The API key comes from the
// MP_API_KEY environment variable and is passed to curl on standard input, so it never appears in a command line or a file; where a
// proxy adds the key itself, leave MP_API_KEY unset. Records licensed for non-commercial use only (builder_meta.license other than
// "BY-C", e.g. GNoME structures) are left out and counted. Any failed request stops the script, so a formula missing from the output
// always means "not listed", never "not asked".

import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { generate, parse, readCompounds, reducedKey, systemOf } from '../../src/lib/insulatorDesign.js'

const [src, out] = process.argv.slice(2)
if (!src || !out) throw new Error('usage: node export_known.mjs <compounds.json> <out.json>')

const API = 'https://api.materialsproject.org/materials/summary/'
const FIELDS = 'material_id,formula_pretty,energy_above_hull,is_stable,theoretical,band_gap,nsites,symmetry,builder_meta'
const BATCH = 40 // formulas per request; keeps the URL short
const LIMIT = 1000 // the API's max_limit

function get(params) {
  const url = `${API}?${new URLSearchParams({ ...params, deprecated: 'false', _fields: FIELDS, _limit: String(LIMIT) })}`
  const key = process.env.MP_API_KEY
  const args = ['-sS', '--fail', '--max-time', '180', '--retry', '3', '-H', 'accept: application/json', ...(key ? ['-H', '@-'] : []), url]
  const body = execFileSync('curl', args, { input: key ? `X-API-KEY: ${key}\n` : '', maxBuffer: 1 << 28 })
  return JSON.parse(body.toString('utf8'))
}

const g = generate(readCompounds(JSON.parse(readFileSync(src, 'utf8'))))
const formulas = [...new Set(g.candidates.map((c) => c.formula))].sort()
const keys = new Set(g.candidates.map((c) => c.key))

const records = []
let nonCommercial = 0
for (let i = 0; i < formulas.length; i += BATCH) {
  const formula = formulas.slice(i, i + BATCH).join(',')
  for (let skip = 0; ; skip += LIMIT) {
    const d = get({ formula, _skip: String(skip) })
    for (const r of d.data) {
      if (r.builder_meta?.license !== 'BY-C') { nonCommercial++; continue }
      records.push(r)
    }
    if (skip + LIMIT >= d.meta.total_doc) break
  }
  process.stderr.write(`\r${Math.min(i + BATCH, formulas.length)}/${formulas.length} formulas, ${records.length} records`)
}
process.stderr.write('\n')

// Per reduced formula: how many structures are listed, how many match an experimental ICSD entry, whether one is on the hull, and the
// lowest-energy one (id, energy above the hull in meV/atom, PBE band gap in eV).
const byKey = new Map()
let foreign = 0
for (const r of records) {
  const key = reducedKey(parse(r.formula_pretty))
  if (!keys.has(key)) { foreign++; continue } // the formula query also matches nothing else; counted to be sure
  if (!byKey.has(key)) byKey.set(key, [])
  byKey.get(key).push(r)
}
const meV = (r) => Math.round(r.energy_above_hull * 10000) / 10 // eV/atom to meV/atom, one decimal
const lowest = (rs) => rs.reduce((a, b) => (b.energy_above_hull < a.energy_above_hull || (b.energy_above_hull === a.energy_above_hull && b.material_id < a.material_id) ? b : a))
const known = {}
for (const [key, rs] of [...byKey].sort(([a], [b]) => (a < b ? -1 : 1))) {
  const best = lowest(rs)
  known[key] = [rs.length, rs.filter((r) => r.theoretical === false).length, rs.some((r) => r.is_stable) ? 1 : 0, meV(best), best.material_id,
    Math.round(best.band_gap * 100) / 100]
}
// Per candidate: the lowest-energy listed structure with the candidate's number of sites and crystal system, if any. Same counts are
// not proof of the same structure, and the page says so.
const sameCell = {}
for (const c of [...g.candidates].sort((a, b) => (a.id < b.id ? -1 : 1))) {
  const rs = (byKey.get(c.key) ?? []).filter((r) => r.nsites === c.nsites && systemOf(r.symmetry?.number) === c.system)
  if (rs.length) { const b = lowest(rs); sameCell[c.id] = [b.material_id, meV(b), b.theoretical === false ? 1 : 0, Math.round(b.band_gap * 100) / 100] }
}

const read = new Date().toISOString().slice(0, 10)
const doc = {
  about: 'Which insulator-designer candidates the Materials Project database lists, in any structure. Data from the Materials Project ' +
    '(A. Jain et al., APL Materials 1, 011002 (2013); https://materialsproject.org), licensed CC BY 4.0 ' +
    '(https://creativecommons.org/licenses/by/4.0/), read through its API (materials/summary, deprecated records excluded) on ' + read + '. ' +
    'Changes: only the candidates\' formulas were queried; records licensed for non-commercial use only were left out; per formula the ' +
    'records are reduced to a count, the number matched to an experimental ICSD entry (theoretical = false), whether any is on the convex ' +
    'hull, and the lowest-energy record (energy above hull converted to meV/atom and rounded to 0.1, PBE band gap rounded to 0.01 eV); ' +
    'per candidate, the lowest-energy record with the same number of sites and crystal system. Made by domains/insulators/export_known.mjs.',
  license: 'CC BY 4.0, https://creativecommons.org/licenses/by/4.0/',
  mpRead: read,
  formulasAsked: formulas.length,
  nonCommercialLeftOut: nonCommercial,
  knownFields: ['structures listed', 'matched to an ICSD experiment', 'on the hull (1/0)', 'lowest energy above hull, meV/atom', 'material_id', 'its PBE band gap, eV'],
  known,
  sameCellFields: ['material_id', 'energy above hull, meV/atom', 'matched to an ICSD experiment (1/0)', 'PBE band gap, eV'],
  sameCell,
}
writeFileSync(out, JSON.stringify(doc) + '\n')
const made = Object.values(known).filter((k) => k[1] > 0).length
console.log(`${formulas.length} formulas asked; ${Object.keys(known).length} listed (${made} matched to an ICSD experiment, ` +
  `${Object.values(known).filter((k) => k[2]).length} with a structure on the hull); ${Object.keys(sameCell).length} of ${g.candidates.length} ` +
  `candidates have a listed structure with the same sites and crystal system; ${nonCommercial} non-commercial records left out; ${foreign} other records`)
