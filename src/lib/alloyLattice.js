// The 3D picture of a generated alloy: which lattice to draw, how big its cell is, and which atom sits on each site. Pure functions
// (no React, no three.js), checked by alloyLattice.test.mjs. Nothing here comes from the network: the network predicts hardness only.
//
//   Lattice   the valence-electron-concentration (VEC) rule of Guo, Ng, Lu & Liu, J. Appl. Phys. 109, 103505 (2011), an empirical rule
//             for high-entropy alloys: VEC >= 8.0 face-centred cubic (FCC), VEC < 6.87 body-centred cubic (BCC), in between both.
//             vecRuleCheck() measures it against the structures the papers reported for the tested alloys (alloys.json rows[].micro).
//   Cell size estimated from the mean metallic radius r, hard spheres in contact: FCC a = 2√2 r, BCC a = 4r/√3. Not measured.
//   Sites     a block of whole cells (3×3×3 FCC = 108 sites, 4×4×4 BCC = 128), each element given its share of the sites by largest
//             remainder, placed at random with a fixed seed taken from the composition, so one candidate always looks the same.
//             That is a random solid solution; real alloys can order (B2, L1₂) or form other phases (Laves, sigma), which it does not show.

export const VEC_FCC = 8.0
export const VEC_BCC = 6.87
export const RULE_SOURCE = 'Guo, Ng, Lu & Liu, J. Appl. Phys. 109, 103505 (2011)'
export const BLOCK = { FCC: { n: 3, basis: [[0, 0, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [0.5, 0.5, 0]] }, BCC: { n: 4, basis: [[0, 0, 0], [0.5, 0.5, 0.5]] } }

// table: alloys.json `table`, { El: [metallic radius pm, electronegativity, valence electrons, melting point K] }
const weighted = (frac, table, k) => Object.entries(frac).reduce((s, [el, x]) => {
  const p = table[el]
  if (!p) throw new Error(`element ${el} is not in the property table`)
  return s + x * p[k]
}, 0)
export const vecOf = (frac, table) => weighted(frac, table, 2)
export const radiusOf = (frac, table) => weighted(frac, table, 0)

export function vecPhase(vec) {
  if (vec >= VEC_FCC) return 'FCC'
  if (vec < VEC_BCC) return 'BCC'
  return 'FCC+BCC'
}

// A paper's microstructure label, reduced to the three the rule speaks about; anything else (B2, Laves, "+Sec.", HCP, "Other", or not
// reported) is null, because the rule says nothing about those phases.
export function ruleLabel(micro) {
  const m = String(micro ?? '').trim()
  return m === 'FCC' || m === 'BCC' || m === 'FCC+BCC' ? m : null
}

// How often the rule names the reported structure, over distinct tested compositions reported as FCC, BCC or FCC+BCC.
// crossed: reported FCC but the rule says BCC, or the reverse (the gross error).
export function vecRuleCheck(rows, table) {
  const seen = new Map()
  for (const r of rows) {
    const lab = ruleLabel(r.micro)
    if (lab && !seen.has(`${r.g}|${lab}`)) seen.set(`${r.g}|${lab}`, { lab, frac: r.frac })
  }
  const by = { FCC: { n: 0, agree: 0 }, BCC: { n: 0, agree: 0 }, 'FCC+BCC': { n: 0, agree: 0 } }
  let crossed = 0
  for (const { lab, frac } of seen.values()) {
    const said = vecPhase(vecOf(frac, table))
    by[lab].n++
    if (said === lab) by[lab].agree++
    if ((lab === 'FCC' && said === 'BCC') || (lab === 'BCC' && said === 'FCC')) crossed++
  }
  const n = seen.size, agree = Object.values(by).reduce((s, b) => s + b.agree, 0)
  return { n, agree, share: n ? agree / n : null, crossed, by }
}

// The structures the papers reported for one tested composition (all its rows), most frequent first, with how many rows said each.
export function reportedFor(g, rows) {
  const count = new Map()
  for (const r of rows) if (r.g === g) { const m = String(r.micro ?? '').trim() || 'not reported'; count.set(m, (count.get(m) ?? 0) + 1) }
  return [...count].map(([micro, n]) => ({ micro, n })).sort((a, b) => b.n - a.n || (a.micro < b.micro ? -1 : 1))
}

export const latticeConstant = (phase, radiusPm) => (phase === 'BCC' ? (4 * radiusPm) / Math.sqrt(3) : 2 * Math.SQRT2 * radiusPm) / 100

// Whole numbers of sites per element, summing to `sites`, by largest remainder (ties: alphabetical). maxErrPct: the largest
// difference between an element's share of the sites and its fraction, in at.%.
export function siteCounts(frac, sites) {
  const els = Object.keys(frac).filter((el) => frac[el] > 0).sort()
  const total = els.reduce((s, el) => s + frac[el], 0)
  const exact = els.map((el) => (frac[el] / total) * sites)
  const counts = exact.map(Math.floor)
  let left = sites - counts.reduce((a, b) => a + b, 0)
  const order = els.map((el, i) => i).sort((i, j) => (exact[j] - counts[j]) - (exact[i] - counts[i]) || i - j)
  for (const i of order) { if (left <= 0) break; counts[i]++; left-- }
  const out = Object.fromEntries(els.map((el, i) => [el, counts[i]]))
  const maxErrPct = Math.max(...els.map((el, i) => Math.abs(counts[i] / sites - frac[el] / total))) * 100
  return { counts: out, maxErrPct }
}

// A small seeded random number generator (mulberry32) and a string hash (FNV-1a), so the arrangement depends only on the composition.
function hash(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// The block for CrystalViewer.jsx: { formula, L, X, E } plus what the caption needs. phase is 'FCC' or 'BCC' (a two-phase prediction is
// drawn one lattice at a time). Atoms are listed element by element in alphabetical order, so the viewer hands out colours in that order
// and the composition bar can match them; their sites are shuffled.
export function alloyBlock(frac, table, phase, key = '') {
  const b = BLOCK[phase]
  if (!b) throw new Error(`unknown lattice ${phase}`)
  const sitesFrac = []
  for (let i = 0; i < b.n; i++) for (let j = 0; j < b.n; j++) for (let k = 0; k < b.n; k++) {
    for (const p of b.basis) sitesFrac.push([(i + p[0]) / b.n, (j + p[1]) / b.n, (k + p[2]) / b.n])
  }
  const rand = rng(hash(`${key}|${phase}`))
  for (let i = sitesFrac.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [sitesFrac[i], sitesFrac[j]] = [sitesFrac[j], sitesFrac[i]] }
  const { counts, maxErrPct } = siteCounts(frac, sitesFrac.length)
  const E = []
  for (const [el, n] of Object.entries(counts)) for (let i = 0; i < n; i++) E.push(el)
  const rPm = radiusOf(frac, table)
  const a = latticeConstant(phase, rPm)
  const side = a * b.n
  return {
    formula: key, L: [[side, 0, 0], [0, side, 0], [0, 0, side]], X: sitesFrac, E,
    phase, cells: b.n, sites: sitesFrac.length, a, radiusPm: rPm, counts, maxErrPct,
  }
}
