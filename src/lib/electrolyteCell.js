// The 3D picture of a solid electrolyte: the measured crystal structure of its starting composition (OBELiX's CIF, exported by
// domains/electrolytes/export_structures.py to public/model/electrolytes/structures.json), with the designer's nudge applied to whole
// sites. Pure functions apart from loadStructures(); checked by electrolyteCell.test.mjs. Nothing here is predicted: the designer's
// model predicts conductivity only and never sees a structure.
//
// Disorder. Many of these crystals have positions that are only partly filled (Li 0.63) or shared by two elements (Ge 0.5, P 0.5). A
// picture needs one atom or none per position, so each group of positions with the same elements and occupancies is filled in
// proportion: of 32 Li positions 63% filled, 20 get an atom; of 4 positions shared Ge/P half and half, 2 get Ge and 2 get P. Which
// positions get which is random, with a seed taken from the structure, so one crystal always looks the same. The drawn cell then has
// the composition of the structure file (to within one atom per group), which drawing every position full would not.
//
// A nudge in the designer is a change of element fractions (a swap of one element for another, or a share of all atoms moved from one
// element to another). Drawn on the cell above, that becomes: every atom of the old element relabelled (swap), or the nearest whole
// number of them, chosen at random with a seed taken from the candidate (move). The cell and positions are kept, which is the usual first
// guess for a substitution and is not checked here (a real substitution relaxes the cell, and may not form this phase at all).

let cache = null
export function loadStructures(base = '/') {
  if (!cache) {
    cache = fetch(`${base}model/electrolytes/structures.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`structures.json: HTTP ${r.status}`))))
      .catch((e) => { cache = null; throw e })
  }
  return cache
}

// The first record of a composition that has a structure: { id, s } or null.
export function structureFor(ids, data) {
  for (const id of ids ?? []) if (data?.structures?.[id]) return { id, s: data.structures[id] }
  return null
}

// When a composition has no structure: the nearest measured composition that has one. pool: [{ f: { El: atom fraction }, ids, name }].
// Returns { id, s, name, differ } (differ: share of atoms that differ, half the L1 distance of the fractions) or null.
export function nearestWithStructure(f, pool, data) {
  let best = null
  for (const u of pool ?? []) {
    const hit = structureFor(u.ids, data)
    if (!hit) continue
    const els = new Set([...Object.keys(f), ...Object.keys(u.f)])
    let d = 0
    for (const el of els) d += Math.abs((f[el] ?? 0) - (u.f[el] ?? 0))
    if (!best || d < best.d) best = { ...hit, name: u.name, d }
  }
  return best && { id: best.id, s: best.s, name: best.name, differ: best.d / 2 }
}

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
function shuffle(xs, rand) {
  for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]] }
  return xs
}

// Whole numbers summing to `total`, in proportion to `exact`, by largest remainder (ties: earlier first).
function apportion(exact, total) {
  const counts = exact.map(Math.floor)
  let left = total - counts.reduce((a, b) => a + b, 0)
  const order = exact.map((_, i) => i).sort((i, j) => (exact[j] - counts[j]) - (exact[i] - counts[i]) || i - j)
  for (const i of order) { if (left <= 0) break; counts[i]++; left-- }
  return counts
}

// One atom or none per position: { X, E, groups } where groups describes each disordered group for the caption:
// { parts: [{ el, occ }], sites, drawn: { el: n }, empty }.
export function orderedCell(s) {
  const P = s.P ?? []
  const keep = s.E.map(() => true)
  const E = [...s.E]
  const bySig = new Map()
  P.forEach((sig, i) => { if (sig) { if (!bySig.has(sig)) bySig.set(sig, []); bySig.get(sig).push(i) } })
  const rand = rng(hash(`${s.f}|${s.sg}|${s.X.length}`))
  const groups = []
  for (const [sig, idx] of [...bySig].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const parts = sig.split('|').map((t) => { const [el, o] = t.split(':'); return { el, occ: Number(o) } })
    const exact = parts.map((p) => p.occ * idx.length)
    const total = Math.min(idx.length, Math.round(exact.reduce((a, b) => a + b, 0)))
    const counts = apportion(exact, total)
    const order = shuffle([...idx], rand)
    let at = 0
    const drawn = {}
    parts.forEach((p, k) => { for (let n = 0; n < counts[k]; n++) E[order[at++]] = p.el; drawn[p.el] = counts[k] })
    for (; at < order.length; at++) keep[order[at]] = false
    groups.push({ parts, sites: idx.length, drawn, empty: idx.length - total })
  }
  return { X: s.X.filter((_, i) => keep[i]), E: E.filter((_, i) => keep[i]), groups }
}

export const changedLabel = (from, to) => `${to} (replaces ${from})`

// The cell for CrystalViewer.jsx, with the nudge applied. how: null (the measured composition itself), { kind: 'swap', from, to } or
// { kind: 'move', from, to, share } (share of all atoms). key: the candidate's composition key, which seeds the choice of atoms.
// Returns { cell, groups, changed, wanted, fromSites, atomsInCell } where wanted is the exact (fractional) number of atoms the nudge asks
// for, and atomsInCell the atoms drawn.
export function nudgedCell(s, how, key = '') {
  const o = orderedCell(s)
  const E = [...o.E]
  const fromSites = E.map((e, i) => (how && e === how.from ? i : -1)).filter((i) => i >= 0)
  const atomsInCell = E.length
  let pick = []
  let wanted = 0
  if (how?.kind === 'swap') {
    pick = fromSites
    wanted = fromSites.length
  } else if (how?.kind === 'move') {
    wanted = how.share * atomsInCell
    const k = Math.min(fromSites.length, Math.round(wanted))
    pick = shuffle([...fromSites], rng(hash(`${key}|${how.from}|${how.to}`))).slice(0, k).sort((a, b) => a - b)
  }
  const label = how ? changedLabel(how.from, how.to) : null
  for (const i of pick) E[i] = label
  // How many atoms of the old element the structure file holds per cell, counting occupancies (can round to none in the drawing).
  let fromInFile = 0
  if (how) s.E.forEach((e, i) => { const sig = s.P?.[i]; if (sig) { for (const t of sig.split('|')) { const [el, v] = t.split(':'); if (el === how.from) fromInFile += Number(v) } } else if (e === how.from) fromInFile++ })
  return { cell: { formula: s.f, L: s.L, X: o.X, E }, groups: o.groups, changed: pick.length, wanted, fromSites: fromSites.length, atomsInCell, fromInFile }
}
