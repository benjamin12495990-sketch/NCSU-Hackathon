// The 3D picture of a designed insulator (src/components/InsulatorStructure.jsx): the parent compound's DFT-relaxed crystal structure
// from Materials Project, with the new element on every site of the element it replaces and the cell scaled uniformly to the guessed
// volume. Pure functions; checked by insulatorStructure.test.mjs. The structures are written by scripts/export_insulator_structures.mjs
// to public/model/insulators/structures/, split into CHUNKS files so a visitor downloads one small file, not all of them.
//
// Nothing here is predicted or relaxed: the positions are the parent's, the volume is the designer's guess (insulatorDesign.js,
// volumeScale), and whether the new compound keeps this structure is not known. The network never sees a structure; it sees the
// formula, number of sites, volume and crystal system only.

export const CHUNKS = 8

// Which chunk file holds a parent's structure: FNV-1a of its id. The exporter and the page both use this, so they always agree.
export function chunkOf(id) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619) }
  return (h >>> 0) % CHUNKS
}
export const chunkPath = (k) => `model/insulators/structures/s${k}.json`

// Materials Project's current id for an old-style one: the old number written in base 26 with eight letters, a = 0 (mp-441 ->
// mp-aaaaaaqz). Observed on the API, not documented; the exporter uses it only to match a batch reply to the ids asked for, and asks
// for any id it cannot match on its own (scripts/export_insulator_structures.mjs).
export function newStyleId(old) {
  const m = /^mp-(\d+)$/.exec(old)
  if (!m) return null
  let n = Number(m[1])
  let s = ''
  for (let i = 0; i < 8; i++) { s = String.fromCharCode(97 + (n % 26)) + s; n = Math.floor(n / 26) }
  return n === 0 ? `mp-${s}` : null
}

// Signed volume of a cell whose lattice vectors are the rows of L.
export function cellVolume(L) {
  const [a, b, c] = L
  return a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])
}

// Atom counts of a cell: { El: n }.
export function composition(E) {
  const out = {}
  for (const e of E) out[e] = (out[e] ?? 0) + 1
  return out
}

// A formula's counts scaled to `nsites` atoms ({ Ba: 1, Ti: 1, O: 3 } and 10 -> { Ba: 2, Ti: 2, O: 6 }), or null when they do not
// come out whole.
export function countsAt(counts, nsites) {
  const tot = Object.values(counts).reduce((s, n) => s + n, 0)
  const out = {}
  for (const [el, n] of Object.entries(counts)) {
    const v = (n * nsites) / tot
    if (Math.abs(v - Math.round(v)) > 1e-9) return null
    out[el] = Math.round(v)
  }
  return out
}

// The candidate's cell: the stored structure s ({ id, sg, L, X, E }: lattice rows in angstrom, fractional coordinates, elements) with
// c.to on every c.from site, and the lattice scaled uniformly so the volume is the designer's guess, c.volume. That guess is the
// parent's volume in the dielectric data times c.scale; Materials Project's current structure was relaxed again since then (a newer
// functional for many), so its own volume differs a little and the factor is taken from it, not from c.scale alone.
// Returns { L, X, E, swapped (indices of the changed sites), factor (length scale), volume, storedVolume }.
export function candidateCell(s, c) {
  const storedVolume = Math.abs(cellVolume(s.L))
  const factor = Math.cbrt(c.volume / storedVolume)
  const L = s.L.map((row) => row.map((v) => v * factor))
  const swapped = []
  const E = s.E.map((e, i) => {
    if (e !== c.from) return e
    swapped.push(i)
    return c.to
  })
  return { L, X: s.X, E, swapped, factor, volume: Math.abs(cellVolume(L)), storedVolume }
}

export const swapLabel = (c) => `${c.to} (in place of ${c.from})`

// The cell as CrystalViewer.jsx takes it ({ formula, L, X, E }). The swapped-in atoms carry swapLabel as their element, so the legend
// names them, and come first, so they get the viewer's first colour (--cv-el-1, the blue nearest the page's accent).
export function viewerCell(built, c) {
  const changed = new Set(built.swapped)
  const order = [...built.swapped, ...built.E.map((_, i) => i).filter((i) => !changed.has(i))]
  const label = swapLabel(c)
  return { formula: c.formula, L: built.L, X: order.map((i) => built.X[i]), E: order.map((i) => (changed.has(i) ? label : built.E[i])) }
}
