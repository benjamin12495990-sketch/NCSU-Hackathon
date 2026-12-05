// The insulator page's "Design new compounds" generator. It takes the compounds the network learned from (public/model/insulators/
// compounds.json, written by domains/insulators/export_design.py), swaps one element of a compound for another element of the same
// periodic-table group (Ti for Zr, O for S, Ba for Sr), keeps the crystal's number of sites and crystal system, guesses the new cell
// volume from atomic radii, and rebuilds the network's 42 inputs exactly as domains/insulators/prepare.py does (checked on every row by
// scripts/insulator_check.mjs and insulatorDesign.test.mjs). Pure functions; the network that scores the candidates is passed in.
//
// What it cannot know: whether the new compound is stable, whether it forms this crystal structure at all (a real swap can change the
// structure), its band gap, or its true volume. The volume rule was tested on the Materials Project records a candidate matches
// (volumeCheck below); the whole chain, guessed volume and network together, is tested by backtest().

// Element table copied from domains/insulators/prepare.py (EL): Z, period, group, Pauling electronegativity, atomic weight (u),
// covalent radius (pm, Cordero et al. 2008). Valence electrons are derived from the group as there.
export const EL = {
  H: [1, 1, 1, 2.20, 1.008, 31], Li: [3, 2, 1, 0.98, 6.94, 128], Be: [4, 2, 2, 1.57, 9.0122, 96],
  B: [5, 2, 13, 2.04, 10.81, 84], C: [6, 2, 14, 2.55, 12.011, 76], N: [7, 2, 15, 3.04, 14.007, 71],
  O: [8, 2, 16, 3.44, 15.999, 66], F: [9, 2, 17, 3.98, 18.998, 57], Na: [11, 3, 1, 0.93, 22.990, 166],
  Mg: [12, 3, 2, 1.31, 24.305, 141], Al: [13, 3, 13, 1.61, 26.982, 121], Si: [14, 3, 14, 1.90, 28.085, 111],
  P: [15, 3, 15, 2.19, 30.974, 107], S: [16, 3, 16, 2.58, 32.06, 105], Cl: [17, 3, 17, 3.16, 35.45, 102],
  K: [19, 4, 1, 0.82, 39.098, 203], Ca: [20, 4, 2, 1.00, 40.078, 176], Sc: [21, 4, 3, 1.36, 44.956, 170],
  Ti: [22, 4, 4, 1.54, 47.867, 160], V: [23, 4, 5, 1.63, 50.942, 153], Cr: [24, 4, 6, 1.66, 51.996, 139],
  Mn: [25, 4, 7, 1.55, 54.938, 139], Fe: [26, 4, 8, 1.83, 55.845, 132], Co: [27, 4, 9, 1.88, 58.933, 126],
  Ni: [28, 4, 10, 1.91, 58.693, 124], Cu: [29, 4, 11, 1.90, 63.546, 132], Zn: [30, 4, 12, 1.65, 65.38, 122],
  Ga: [31, 4, 13, 1.81, 69.723, 122], Ge: [32, 4, 14, 2.01, 72.630, 120], As: [33, 4, 15, 2.18, 74.922, 119],
  Se: [34, 4, 16, 2.55, 78.971, 120], Br: [35, 4, 17, 2.96, 79.904, 120], Rb: [37, 5, 1, 0.82, 85.468, 220],
  Sr: [38, 5, 2, 0.95, 87.62, 195], Y: [39, 5, 3, 1.22, 88.906, 190], Zr: [40, 5, 4, 1.33, 91.224, 175],
  Nb: [41, 5, 5, 1.60, 92.906, 164], Mo: [42, 5, 6, 2.16, 95.95, 154], Ru: [44, 5, 8, 2.20, 101.07, 146],
  Rh: [45, 5, 9, 2.28, 102.906, 142], Pd: [46, 5, 10, 2.20, 106.42, 139], Ag: [47, 5, 11, 1.93, 107.868, 145],
  Cd: [48, 5, 12, 1.69, 112.414, 144], In: [49, 5, 13, 1.78, 114.818, 142], Sn: [50, 5, 14, 1.96, 118.710, 139],
  Sb: [51, 5, 15, 2.05, 121.760, 139], Te: [52, 5, 16, 2.10, 127.60, 138], I: [53, 5, 17, 2.66, 126.904, 139],
  Cs: [55, 6, 1, 0.79, 132.905, 244], Ba: [56, 6, 2, 0.89, 137.327, 215], La: [57, 6, 3, 1.10, 138.905, 207],
  Hf: [72, 6, 4, 1.30, 178.49, 175], Ta: [73, 6, 5, 1.50, 180.948, 170], W: [74, 6, 6, 2.36, 183.84, 162],
  Re: [75, 6, 7, 1.90, 186.207, 151], Os: [76, 6, 8, 2.20, 190.23, 144], Ir: [77, 6, 9, 2.20, 192.217, 141],
  Pt: [78, 6, 10, 2.28, 195.084, 136], Au: [79, 6, 11, 2.54, 196.967, 136], Hg: [80, 6, 12, 2.00, 200.592, 132],
  Tl: [81, 6, 13, 1.62, 204.38, 145], Pb: [82, 6, 14, 2.33, 207.2, 146], Bi: [83, 6, 15, 2.02, 208.980, 148],
}
const ANIONS = ['O', 'S', 'Se', 'Te', 'F', 'Cl', 'Br', 'I', 'N']
export const SYSTEMS = [['triclinic', 1, 2], ['monoclinic', 3, 15], ['orthorhombic', 16, 74], ['tetragonal', 75, 142],
  ['trigonal', 143, 167], ['hexagonal', 168, 194], ['cubic', 195, 230]]
// Common oxidation states, typed from standard inorganic chemistry tables (the usual states in ionic compounds, not every known one).
// A swap must keep the charges balanced: the new element has to take the state the old one had (see generate).
export const OX = {
  H: [1, -1], Li: [1], Be: [2], B: [3], C: [4, -4], N: [-3, 3, 5], O: [-2], F: [-1], Na: [1], Mg: [2], Al: [3], Si: [4, -4],
  P: [5, 3, -3], S: [-2, 2, 4, 6], Cl: [-1, 1, 3, 5, 7], K: [1], Ca: [2], Sc: [3], Ti: [4, 3], V: [5, 4, 3], Cr: [3, 6], Mn: [2, 3, 4, 7],
  Fe: [2, 3], Co: [2, 3], Ni: [2], Cu: [1, 2], Zn: [2], Ga: [3], Ge: [4, 2, -4], As: [-3, 3, 5], Se: [-2, 2, 4, 6], Br: [-1, 1, 3, 5],
  Rb: [1], Sr: [2], Y: [3], Zr: [4], Nb: [5], Mo: [4, 6], Ru: [3, 4], Rh: [3], Pd: [2, 4], Ag: [1], Cd: [2], In: [3], Sn: [4, 2, -4],
  Sb: [-3, 3, 5], Te: [-2, 2, 4, 6], I: [-1, 1, 3, 5, 7], Cs: [1], Ba: [2], La: [3], Hf: [4], Ta: [5], W: [4, 6], Re: [4, 7], Os: [4, 8],
  Ir: [3, 4], Pt: [2, 4], Au: [1, 3], Hg: [1, 2], Tl: [1, 3], Pb: [2, 4], Bi: [3],
}
// Every way to give each element one common oxidation state so that the charges sum to zero and every negative ion is more
// electronegative than every positive one: [{ El: state }]. (Charge neutrality and this electronegativity test are the two screens of
// SMACT, Davies et al., Chem 1, 617 (2016); Si3N4 balances as Si4+ N3-, and as Si4- N3+, which the second screen rules out.)
const paulingOk = (pick) => {
  const en = (sgn) => Object.keys(pick).filter((e) => Math.sign(pick[e]) === sgn).map((e) => EL[e][3])
  const pos = en(1), neg = en(-1)
  return !pos.length || !neg.length || Math.max(...pos) < Math.min(...neg)
}
export function balancedStates(counts) {
  const els = Object.keys(counts)
  const out = []
  const walk = (i, sum, pick) => {
    if (i === els.length) { if (Math.abs(sum) < 1e-9 && paulingOk(pick)) out.push({ ...pick }); return }
    for (const ox of OX[els[i]] ?? []) { pick[els[i]] = ox; walk(i + 1, sum + ox * counts[els[i]], pick) }
  }
  walk(0, 0, {})
  return out
}

// Toxic elements a lab may want to leave out of a design (the switch on the page).
export const TOXIC = ['Be', 'As', 'Cd', 'Hg', 'Tl', 'Pb']

const nval = (g) => (g <= 12 ? g : g - 10)
const props = (el) => { const [z, per, grp, en, mass, rad] = EL[el]; return [z, per, grp, en, mass, rad, nval(grp)] }
export const systemOf = (sg) => SYSTEMS.findIndex(([, lo, hi]) => lo <= sg && sg <= hi)

// Formula -> { El: count }, nested parentheses allowed; the same algorithm and element order as prepare.py's parse().
export function parse(formula) {
  const tokens = formula.match(/[A-Z][a-z]?|\(|\)|\d+\.?\d*/g) ?? []
  if (tokens.join('') !== formula) throw new Error(`cannot read the formula ${formula}`)
  const stack = [{}]
  for (let i = 0; i < tokens.length;) {
    const t = tokens[i]
    if (t === '(') { stack.push({}); i++; continue }
    let mult = 1, step = 1
    if (i + 1 < tokens.length && /^\d+\.?\d*$/.test(tokens[i + 1])) { mult = Number(tokens[i + 1]); step = 2 }
    const top = stack.at(-1)
    if (t === ')') {
      const grp = stack.pop()
      const parent = stack.at(-1)
      for (const [k, v] of Object.entries(grp)) parent[k] = (parent[k] ?? 0) + v * mult
    } else top[t] = (top[t] ?? 0) + mult
    i += step
  }
  if (stack.length !== 1) throw new Error(`unbalanced formula ${formula}`)
  return stack[0]
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a)
// Reduced formula key, elements sorted (prepare.py's reduced_key): BaTiO3 -> Ba1O3Ti1.
export function reducedKey(counts) {
  const ints = Object.values(counts).map((v) => Math.round(v))
  const g = ints.reduce(gcd)
  return Object.keys(counts).sort().map((el) => `${el}${Math.round(counts[el]) / g}`).join('')
}
// A readable reduced formula in the order given: Ba1Ti1O3 -> BaTiO3.
export function formulaOf(counts) {
  const g = Object.values(counts).map((v) => Math.round(v)).reduce(gcd)
  return Object.entries(counts).map(([el, n]) => `${el}${Math.round(n) / g === 1 ? '' : Math.round(n) / g}`).join('')
}

// The network's 42 inputs, in nn_data.json's order: mean, range and standard deviation of 7 element properties, number of elements,
// fractions of 9 anions, volume per atom, number of sites, density, covalent packing fraction, crystal system one-hot.
export function featurise(counts, nsites, volume, system) {
  const els = Object.keys(counts)
  const tot = els.reduce((s, e) => s + counts[e], 0)
  const frac = els.map((e) => counts[e] / tot)
  const P = els.map(props)
  const x = []
  const mean = [], spread = [], std = []
  for (let j = 0; j < 7; j++) {
    let m = 0
    for (let i = 0; i < els.length; i++) m += frac[i] * P[i][j]
    let v = 0, lo = Infinity, hi = -Infinity
    for (let i = 0; i < els.length; i++) { v += frac[i] * (P[i][j] - m) ** 2; lo = Math.min(lo, P[i][j]); hi = Math.max(hi, P[i][j]) }
    mean.push(m); spread.push(hi - lo); std.push(Math.sqrt(v))
  }
  for (let j = 0; j < 7; j++) x.push(mean[j], spread[j], std[j])
  x.push(els.length)
  for (const a of ANIONS) x.push((counts[a] ?? 0) / tot)
  const vpa = volume / nsites
  const density = mean[4] * 1.66054 / vpa
  let sphere = 0
  for (let i = 0; i < els.length; i++) sphere += frac[i] * 4 / 3 * Math.PI * (EL[els[i]][5] / 100) ** 3
  x.push(vpa, nsites, density, sphere / vpa)
  SYSTEMS.forEach((_, k) => x.push(k === system ? 1 : 0))
  return x
}

// The rows of compounds.json as objects.
export function readCompounds(doc) {
  const rows = doc.rows.map(([formula, id, nsites, volume, sg, bandGap, y, test]) => {
    const counts = parse(formula)
    const system = systemOf(sg)
    return { formula, id, nsites, volume, sg, system, bandGap, y, test: test === 1, counts, key: reducedKey(counts), x: featurise(counts, nsites, volume, system) }
  })
  const mp = new Map()
  for (const [formula, id, nsites, sg, volume, eps] of doc.mp) {
    const k = `${reducedKey(parse(formula))}|${nsites}|${systemOf(sg)}`
    if (!mp.has(k)) mp.set(k, [])
    mp.get(k).push({ formula, id, nsites, sg, volume, y: Math.log10(eps) })
  }
  return { rows, mp, mpRead: doc.mpRead }
}

// mp_known.json (domains/insulators/export_known.mjs): what the Materials Project database lists for each candidate formula, in any
// structure, and per candidate the lowest-energy listed structure with the same number of sites and crystal system.
export function readKnown(doc) {
  const known = new Map(Object.entries(doc.known).map(([k, [n, made, stable, hull, id, gap]]) => [k, { n, made, stable: stable === 1, hull, id, gap }]))
  const sameCell = new Map(Object.entries(doc.sameCell).map(([k, [id, hull, made, gap]]) => [k, { id, hull, made: made === 1, gap }]))
  return { known, sameCell, read: doc.mpRead }
}

// One candidate's standing there: 'made' (a listed structure is matched to an experimental ICSD entry), 'listed' (calculated only) or
// 'unlisted' (no structure of that formula at all), with the formula's summary and the same-cell structure when there is one.
export function mpStatus(c, kn) {
  const f = kn.known.get(c.key) ?? null
  return { status: !f ? 'unlisted' : f.made > 0 ? 'made' : 'listed', f, same: kn.sameCell.get(c.id) ?? null }
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN }
// Rank ceil((n+1)*level) of n absolute errors, the rule the page's own interval uses (capped at the largest).
export const conformalQ = (errors, level = 0.9) => {
  const s = [...errors].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.ceil(level * (s.length + 1)) - 1)]
}

// Cell-volume guess for a swap: the cube of the ratio of summed covalent radii (new / parent), per formula unit. On the Materials
// Project records that candidates match, this cubed-linear rule beat scaling by summed radius cubes and beat keeping the volume
// (see volumeCheck and the test).
export const volumeScale = (parent, next) => {
  const sum = (c) => Object.entries(c).reduce((s, [e, n]) => s + n * EL[e][5], 0)
  return (sum(next) / sum(parent)) ** 3
}

// Same-group substitutes of an element (hydrogen never: group 1 holds H and the alkali metals, which play different roles).
const byGroup = new Map()
for (const [el, v] of Object.entries(EL)) if (el !== 'H') { if (!byGroup.has(v[2])) byGroup.set(v[2], []); byGroup.get(v[2]).push(el) }
export const substitutes = (el) => (el === 'H' ? [] : (byGroup.get(EL[el][2]) ?? []).filter((e) => e !== el))

// Every candidate one same-group swap away from a known compound. Rules, in order (each excluded count is reported):
//  - the parent has no hydrogen, and its charges balance with common oxidation states (OX), which leaves out metals and intermetallics;
//  - the new element commonly takes the oxidation state the old one has in the parent (Sr2+ for Ba2+; not B3+ for Tl+, not C for Sn2+,
//    not Bi for N3-), so the new compound balances too;
//  - the new element is not already in the compound, and it sits strictly on the same side of every other element's electronegativity
//    as the element it replaces, so the element that was the anion is still the anion (P for N in a nitride only if P stays the most
//    electronegative element; C for Sn in SnSe is out, because C and Se tie);
//  - allowed(el) is true for every element of the new compound (the page's toxic-element switch);
//  - the reduced formula is not one of the known compounds (not new);
//  - one entry per reduced formula, number of sites and crystal system: when several parents lead to it, the parent whose volume needs
//    the smallest change is kept, and the others are counted.
// Each candidate carries its features, and the Materials Project records with the same reduced formula, sites and system (mp), if any.
export function generate(data, { allowed = () => true } = {}) {
  const known = new Set(data.rows.map((r) => r.key))
  const stats = { parents: 0, swapsTried: 0, excluded: { hydrogen: 0, unbalanced: 0, alreadyThere: 0, chargeChanged: 0, roleChanged: 0, notAllowed: 0, notNew: 0, duplicate: 0 } }
  const byKey = new Map()
  for (const p of data.rows) {
    if (p.counts.H) { stats.excluded.hydrogen++; continue }
    const states = balancedStates(p.counts)
    if (!states.length) { stats.excluded.unbalanced++; continue }
    stats.parents++
    for (const el of Object.keys(p.counts)) {
      const others = Object.keys(p.counts).filter((e) => e !== el)
      for (const sub of substitutes(el)) {
        stats.swapsTried++
        if (p.counts[sub]) { stats.excluded.alreadyThere++; continue }
        if (!states.some((a) => OX[sub].includes(a[el]))) { stats.excluded.chargeChanged++; continue }
        const counts = Object.fromEntries(Object.entries(p.counts).map(([e, n]) => [e === el ? sub : e, n]))
        // Strictly the same side of every other element's electronegativity as the element it replaces (a tie is not the same side).
        if (others.some((e) => Math.sign(EL[sub][3] - EL[e][3]) !== Math.sign(EL[el][3] - EL[e][3]))) { stats.excluded.roleChanged++; continue }
        if (!Object.keys(counts).every(allowed)) { stats.excluded.notAllowed++; continue }
        const key = reducedKey(counts)
        if (known.has(key)) { stats.excluded.notNew++; continue }
        const scale = volumeScale(p.counts, counts)
        const id = `${key}|${p.nsites}|${p.system}`
        const prev = byKey.get(id)
        if (prev) {
          stats.excluded.duplicate++
          prev.otherParents++
          if (Math.abs(Math.log(scale)) >= Math.abs(Math.log(prev.scale))) continue
        }
        const volume = p.volume * scale
        byKey.set(id, {
          id, key, counts, formula: formulaOf(counts), parent: p, from: el, to: sub, scale, volume, nsites: p.nsites, system: p.system,
          x: featurise(counts, p.nsites, volume, p.system), otherParents: prev ? prev.otherParents : 0, mp: data.mp.get(id) ?? null,
        })
      }
    }
  }
  const all = [...byKey.values()]
  return { candidates: all.filter((c) => !c.mp), checks: all.filter((c) => c.mp), stats: { ...stats, distinct: all.length } }
}

// Per-feature min and max of the training rows, and how many of a candidate's inputs fall outside them (with a little slack for
// rounding). The one-hot crystal-system inputs are always 0 or 1 and never count.
export function trainingRange(X) {
  const lo = X[0].map(() => Infinity), hi = X[0].map(() => -Infinity)
  for (const row of X) row.forEach((v, j) => { lo[j] = Math.min(lo[j], v); hi[j] = Math.max(hi[j], v) })
  return { lo, hi }
}
export const outside = (x, range, features) => x.flatMap((v, j) => {
  const pad = 1e-6 * Math.max(1, Math.abs(range.hi[j]))
  return v < range.lo[j] - pad || v > range.hi[j] + pad ? [features ? features[j] : j] : []
})

// The designer's estimate for a candidate, log10: the parent's calculated value plus the change the network predicts between the parent
// and the candidate. Against the Materials Project records (backtest) this beat the network's own value for the candidate, which
// inherits the network's known under-prediction of large values; it is about as good as copying the parent's value.
export const estimate = (c, predict) => c.parent.y + predict(c.x) - predict(c.parent.x)

// The designer against Materials Project: for every candidate that Materials Project has calculated (never trained on), the error of the
// estimate, of the network's own value, and of simply copying the parent's value; whether each gets the direction of the change right
// where the calculated value moved by more than a factor of 10^0.1 = 1.26, beside the rule "a heavier element raises the value"; and the
// error of the volume guess. predict(x) -> log10. q: the 90% half-width, by the rule the page's own interval uses.
export function backtest(checks, predict) {
  const items = checks.map((c) => {
    const truth = median(c.mp.map((m) => m.y))
    const est = estimate(c, predict)
    const net = predict(c.x)
    return {
      c, truth, est, net, err: Math.abs(est - truth), netErr: Math.abs(net - truth), parentErr: Math.abs(c.parent.y - truth),
      volErr: Math.abs(Math.log(c.volume / median(c.mp.map((m) => m.volume)))),
    }
  })
  const moved = items.filter((i) => Math.abs(i.truth - i.c.parent.y) > 0.1)
  const up = (i) => Math.sign(i.truth - i.c.parent.y)
  const sign = (d) => (Math.abs(d) > 1e-9 ? Math.sign(d) : 0) // a change below rounding is no change
  return {
    n: items.length,
    items,
    medianErr: median(items.map((i) => i.err)),
    medianNetErr: median(items.map((i) => i.netErr)),
    medianParentErr: median(items.map((i) => i.parentErr)),
    closerThanParent: items.filter((i) => i.err < i.parentErr - 1e-9).length,
    q: items.length ? conformalQ(items.map((i) => i.err)) : null,
    qParent: items.length ? conformalQ(items.map((i) => i.parentErr)) : null,
    direction: {
      moved: moved.length,
      estimate: moved.filter((i) => sign(i.est - i.c.parent.y) === up(i)).length,
      heavier: moved.filter((i) => Math.sign(EL[i.c.to][0] - EL[i.c.from][0]) === up(i)).length,
    },
    medianVolErr: median(items.map((i) => i.volErr)),
  }
}

// Compounds in the data with the same structure type as the parent: the same pattern of element counts (ABO3 = 1:1:3), number of
// sites and crystal system. The closest relatives of a candidate share most elements with it.
const pattern = (counts) => Object.values(counts).map((n) => Math.round(n)).sort((a, b) => a - b).join(':')
export function relatives(c, rows, limit = 5) {
  const pat = pattern(c.counts)
  return rows
    .filter((r) => r.nsites === c.nsites && r.system === c.system && pattern(r.counts) === pat)
    .map((r) => ({ r, shared: Object.keys(r.counts).filter((e) => c.counts[e]).length }))
    .sort((a, b) => b.shared - a.shared || b.r.y - a.r.y)
    .slice(0, limit)
}
