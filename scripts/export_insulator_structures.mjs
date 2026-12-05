// Writes public/model/insulators/structures/s0.json ... s7.json: the Materials Project crystal structure of every parent compound the
// insulator designer can show (the unique parents of generate(...).candidates in src/lib/insulatorDesign.js), for the 3D view on its
// result card (src/components/InsulatorStructure.jsx, src/lib/insulatorStructure.js).
//
// Usage: node scripts/export_insulator_structures.mjs [--cache <dir>]
//   --cache <dir>  keep the API's raw replies there and reuse them on the next run (so a re-run gives the same files offline).
//
// Source: api.materialsproject.org, /materials/summary/, fetched with curl (the terms forbid scraping the website). The API key comes
// from the MP_API_KEY environment variable and is passed to curl on standard input, as domains/insulators/export_known.mjs does, so it
// never appears in a command line or a file; where a proxy adds the key itself, leave MP_API_KEY unset.
// The compounds' ids are old style (mp-441) and the API answers with the current ids (mp-aaaaaaqz), so a
// batch reply is matched to the ids asked for through newStyleId(); any id that does not match is asked for on its own, and a sample of
// single queries checks the rule first. Every structure is checked before it is kept, and the reason is recorded when it is not:
//   - the record's licence is BY-C (CC BY 4.0); anything else (the GNoME data is non-commercial) is left out;
//   - its reduced formula and number of sites equal the parent's in compounds.json;
//   - every site holds one element, fully occupied, and the cell's atoms are the parent's formula scaled to its number of sites;
//   - the cell has a positive volume.
// Kept per structure: the current id, the space-group symbol, the lattice (angstrom, 4 decimals), fractional coordinates wrapped into
// [0, 1) and rounded to 4 decimals, and the element of each site. The page swaps the element and scales the cell.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { generate, parse, readCompounds, reducedKey, systemOf } from '../src/lib/insulatorDesign.js'
import { CHUNKS, cellVolume, chunkOf, composition, countsAt, newStyleId } from '../src/lib/insulatorStructure.js'

const API = 'https://api.materialsproject.org/materials/summary/'
const FIELDS = 'material_id,formula_pretty,nsites,structure,builder_meta,symmetry'
const BATCH = 100
const SAMPLE = 6

const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null }
const cacheDir = arg('--cache')
if (cacheDir) mkdirSync(cacheDir, { recursive: true })
const root = new URL('../', import.meta.url)
const doc = JSON.parse(readFileSync(new URL('public/model/insulators/compounds.json', root), 'utf8'))
const parents = new Map()
for (const c of generate(readCompounds(doc)).candidates) parents.set(c.parent.id, c.parent)
const ids = [...parents.keys()].sort()

// One GET with curl; the reply is cached under `name` when --cache is given. Untrusted data: it is only parsed as JSON.
function get(ids, name) {
  const file = cacheDir && `${cacheDir}/${name}.json`
  if (file && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
  const url = `${API}?material_ids=${ids.join(',')}&_fields=${FIELDS}&_limit=1000`
  const key = process.env.MP_API_KEY
  const args = ['-sS', '--fail', '--retry', '3', '--max-time', '120', '-H', 'accept: application/json', ...(key ? ['-H', '@-'] : []), url]
  const text = execFileSync('curl', args, { input: key ? `X-API-KEY: ${key}\n` : '', encoding: 'utf8', maxBuffer: 1 << 28 })
  const reply = JSON.parse(text)
  if (!Array.isArray(reply.data)) throw new Error(`unexpected reply for ${name}`)
  if (file) writeFileSync(file, text)
  return reply
}

const stamps = []
const record = new Map() // old id -> the API's record
// The rule that matches a batch reply to the ids asked for, checked on single queries first.
for (const old of ids.slice(0, SAMPLE)) {
  const reply = get([old], `one-${old}`)
  stamps.push(reply.meta?.time_stamp)
  const got = reply.data.map((d) => d.material_id)
  if (got.length !== 1 || got[0] !== newStyleId(old)) throw new Error(`${old} came back as ${got.join(', ') || 'nothing'}, not ${newStyleId(old)}: the id rule does not hold`)
}
let unmatched = []
for (let i = 0; i < ids.length; i += BATCH) {
  const part = ids.slice(i, i + BATCH)
  const reply = get(part, `batch-${i / BATCH}`)
  stamps.push(reply.meta?.time_stamp)
  const byId = new Map(reply.data.map((d) => [d.material_id, d]))
  for (const old of part) {
    const d = byId.get(newStyleId(old))
    if (d) record.set(old, d)
    else unmatched.push(old)
  }
}
// Asked for one at a time, an old id can only mean its own record.
const singles = unmatched.length
for (const old of unmatched) {
  const reply = get([old], `one-${old}`)
  stamps.push(reply.meta?.time_stamp)
  if (reply.data.length === 1) record.set(old, reply.data[0])
}
unmatched = ids.filter((old) => !record.has(old))

const r4 = (v) => { const x = Math.round(v * 1e4) / 1e4; return Object.is(x, -0) ? 0 : x }
const wrap = (v) => { const x = r4(v - Math.floor(v)); return x >= 1 ? 0 : x }
const skipped = {}
const reasons = {}
const skip = (old, why) => { skipped[old] = why; reasons[why] = (reasons[why] ?? 0) + 1 }
const kept = {}
const db = new Set()
let sgDiffers = 0, systemDiffers = 0
const volRatio = []
for (const old of ids) {
  const p = parents.get(old)
  const d = record.get(old)
  if (!d) { skip(old, 'not found in Materials Project'); continue }
  if (d.builder_meta?.license !== 'BY-C') { skip(old, `licence ${d.builder_meta?.license ?? 'missing'}, not BY-C`); continue }
  let key = null
  try { key = reducedKey(parse(d.formula_pretty)) } catch { key = null }
  if (key !== p.key) { skip(old, 'formula differs from the parent\'s'); continue }
  if (d.nsites !== p.nsites) { skip(old, 'number of sites differs from the parent\'s'); continue }
  const st = d.structure
  const sites = st?.sites ?? []
  const one = sites.every((s) => s.species?.length === 1 && s.species[0].occu === 1 && Array.isArray(s.abc) && s.abc.length === 3 && s.abc.every(Number.isFinite))
  if (sites.length !== p.nsites || !one) { skip(old, 'sites partly occupied or unreadable'); continue }
  const E = sites.map((s) => s.species[0].element)
  const want = countsAt(p.counts, p.nsites)
  const have = composition(E)
  if (!want || Object.keys(want).length !== Object.keys(have).length || Object.entries(want).some(([el, n]) => have[el] !== n)) { skip(old, 'atoms in the cell differ from the parent\'s formula'); continue }
  const L = st.lattice?.matrix?.map((row) => row.map(r4))
  if (!L || L.length !== 3 || !L.every((row) => row.length === 3 && row.every(Number.isFinite)) || !(Math.abs(cellVolume(L)) > 1)) { skip(old, 'lattice unreadable'); continue }
  const sg = d.symmetry?.number
  if (sg !== p.sg) sgDiffers++
  if (systemOf(sg) !== p.system) systemDiffers++
  volRatio.push(Math.abs(cellVolume(L)) / p.volume)
  db.add(d.builder_meta?.database_version)
  kept[old] = { id: d.material_id, sg: d.symmetry?.symbol ?? '', L, X: sites.map((s) => s.abc.map(wrap)), E }
}

const read = stamps.filter(Boolean).map((t) => t.slice(0, 10)).sort()[0]
const dbVersion = [...db].filter(Boolean).sort().join(', ')
const about = 'Crystal structures for the 3D view of the insulator designer (src/components/InsulatorStructure.jsx), written by ' +
  'scripts/export_insulator_structures.mjs. Data from the Materials Project (Jain et al., APL Materials 1, 011002 (2013)), licensed ' +
  `CC BY 4.0 https://creativecommons.org/licenses/by/4.0/, read through api.materialsproject.org on ${read} (database version ` +
  `${dbVersion}); only records licensed BY-C were kept. These are DFT-relaxed (calculated) structures, not measurements. Changes made: ` +
  'a subset of fields (current id, space-group symbol, lattice, fractional coordinates, element per site), keyed by the old-style id ' +
  'the designer uses; lattice vectors rounded to 4 decimals (angstrom); fractional coordinates wrapped into [0, 1) and rounded to 4 ' +
  'decimals. Element substitution and uniform scaling to the guessed volume are applied in the browser (src/lib/insulatorStructure.js).'
const outDir = new URL('public/model/insulators/structures/', root)
mkdirSync(outDir, { recursive: true })
let bytes = 0
for (let k = 0; k < CHUNKS; k++) {
  const pick = (o) => Object.fromEntries(Object.entries(o).filter(([old]) => chunkOf(old) === k))
  const chunk = {
    about, read, fields: { id: 'current Materials Project id', sg: 'space-group symbol', L: 'lattice vectors as rows, angstrom', X: 'fractional coordinates', E: 'element per site' },
    structures: pick(kept), skipped: pick(skipped),
  }
  const text = JSON.stringify(chunk)
  bytes += text.length
  writeFileSync(new URL(`s${k}.json`, outDir), text)
}
const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] }
console.log(JSON.stringify({
  parents: ids.length, kept: Object.keys(kept).length, skipped: reasons, askedOneByOne: singles, notFound: unmatched.length,
  spaceGroupDiffers: sgDiffers, crystalSystemDiffers: systemDiffers,
  medianAbsVolumeDiffVsData: Number(med(volRatio.map((r) => Math.abs(Math.log(r)))).toFixed(4)), read, database: dbVersion, bytes,
}))
