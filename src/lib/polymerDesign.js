// Design new copolymers for the polymer page: the model inputs of any pair of measured monomers at any ratio, and a generator that
// proposes pairs and ratios that are not in the data and ranks them with the network trained on the page.
//
// Data: public/model/polymers/monomers.json (domains/polymers/export_monomers.py) and nn_data.json. The inputs are rebuilt exactly as
// domains/polymers/prepare.py builds them (scripts/polymer_check.mjs rebuilds all 666 rows of nn_data.json to prove it):
//   the two repeat units are put in SMILES order (a < b) and x is the mole fraction of a (a homopolymer is a paired with itself, x 1);
//   17 descriptors: x-weighted mean, then absolute difference; x and 4x(1-x); the Fox block (Fox-equation Tg from the homopolymer
//   Tg of each unit, a flag that both are known, the known weight fraction and the known-weighted mean Tg); the x-weighted mean of
//   log1p of 16 Morgan count bits. Weight fractions assume x is a mole fraction. Every input is rounded to 6 significant digits.
//   The homopolymer Tg of a unit is the mean of the TRAINING rows of that pure unit, never from the row's own group; when a unit has
//   none, the Fox inputs fall back as prepare.py's fox_block does (to the training mean Tg when neither unit has one).
//
// Generator rules (the page states each one):
//   - both units occur in the data; a pair of one unit with itself is a homopolymer and is never proposed;
//   - ratios tried: x = 0.05, 0.10, ..., 0.95 of unit a (STEP);
//   - novelty: an unmeasured pair is new at every ratio; a ratio of a measured pair is new only if it is at least NOT_NEW (0.05 in
//     mole fraction) from every measured ratio of that pair, train or test;
//   - every input must lie inside the range (min to max) of the 514 training rows, and the prediction inside the range of the
//     training Tg values; otherwise the ratio is dropped and counted (by input) as outside the training range;
//   - a new ratio of a measured pair keeps that pair's group, so its Fox inputs leave out that group's own homopolymer rows, as the
//     measured rows of the pair had; a new pair has no group, so every training homopolymer counts;
//   - target: a Tg and a direction. At least: lower edge (prediction - q) at least the target. At most: upper edge (prediction + q)
//     at most the target. Near: the target inside prediction +- q. q is the 90% half-width (live band or family.json);
//   - three flags, all shown: "unseen" when a monomer occurs only in held-out rows (the network never trained on it); "far" when the nearest TRAINING copolymer row is farther (standardised inputs) than FAR_PCT (95%) of
//     training copolymer rows are from the nearest training copolymer of another pair (computed from training rows only); "outside"
//     when both homopolymer Tg values are measured and the prediction lies outside their span by more than outsideTol (the page
//     passes the held-out copolymer error from family.json): random copolymers usually fall between their homopolymers;
//   - ranking: ratios that pass are grouped by pair; each pair is shown once, at its best ratio. Unflagged before flagged; then
//     tiers 1 and 2 before tier 3 (the 90% range has one width for all, but a tier 3 pair has a monomer the network never saw in any
//     copolymer); then the edge in whole kelvin (as shown): highest lower edge (at least), lowest upper edge (at most), prediction
//     closest to the target (near); then tier, then the distance to the nearest training copolymer, then the ratio. Pairs are ranked
//     the same way;
//   - tiers say how much the measured data back a pair: 1 a new ratio of a measured pair; 2 a new pair of two units that both occur
//     in measured copolymers; 3 a new pair with a unit measured only as a homopolymer. The scope setting chooses which tiers run.
// Deterministic: no random numbers; the same data, network and settings give the same list.

export const STEP = 0.05
export const NOT_NEW = 0.05
export const NEAREST = 3
export const FAR_PCT = 0.95
export const SCOPES = ['measured', 'copolymer', 'all']
export const TIERS = {
  1: 'a new ratio of a measured pair',
  2: 'a new pair; both monomers were measured in other copolymers',
  3: 'a new pair with a monomer measured only as a homopolymer',
}
const EPS = 1e-9

// The 17 descriptors in words, for the reasons a candidate falls outside the training range.
export const DESC_WORDS = {
  MolWt: 'repeat-unit molar mass', LogP: 'logP (oil-water partition)', TPSA: 'polar surface area', RotBonds: 'rotatable bonds',
  Rings: 'rings', AromRings: 'aromatic rings', FracCSP3: 'share of sp3 carbons', HBD: 'hydrogen-bond donors', HBA: 'hydrogen-bond acceptors',
  HeavyAtoms: 'heavy atoms', BackboneLen: 'backbone length (atoms between the two links)', SideHeavy: 'side-group heavy atoms',
  RotPerHeavy: 'rotatable bonds per heavy atom', AromAtomFrac: 'share of aromatic atoms', BackboneRingFrac: 'share of backbone atoms in rings',
  Halogens: 'halogen atoms', Si: 'silicon atoms',
}

// An input's name in plain words.
export function featureWords(name) {
  if (name.startsWith('mean_morgan')) return `structure fingerprint bit ${name.slice(11)} (mean)`
  if (name.startsWith('mean_')) return `mean ${DESC_WORDS[name.slice(5)] ?? name.slice(5)}`
  if (name.startsWith('absdiff_')) return `difference in ${DESC_WORDS[name.slice(8)] ?? name.slice(8)} between the two monomers`
  return {
    x_a: 'composition', 'mix_4x(1-x)': 'how mixed the composition is', fox_tg_from_train: 'Fox-equation Tg from the homopolymer Tg values',
    fox_available: 'both homopolymer Tg values known', homoTg_known_wfrac: 'weight share with a known homopolymer Tg',
    homoTg_known_wmean: 'mean homopolymer Tg of the known part',
  }[name] ?? name
}

// prepare.py writes float(f'{v:.6g}'): the nearest number with 6 significant digits. Number(v.toPrecision(6)) does the same but is
// slow (a string per input); the fast path below gives the identical double (an exact integer divided by an exact power of ten is
// the double nearest that decimal, as parsing the string gives) and falls back to toPrecision near a tie or outside its range.
const POW10 = Array.from({ length: 23 }, (_, k) => 10 ** k) // exact doubles
export function round6(v) {
  if (v === 0 || !Number.isFinite(v)) return v
  const av = Math.abs(v)
  const k = 5 - Math.floor(Math.log10(av)) // digits after the point
  if (k >= 0 && k <= 22) {
    const t = av * POW10[k]
    const n = Math.round(t)
    if (n >= 1e5 && n < 1e6 && Math.abs(t - Math.floor(t) - 0.5) > 1e-6) return (v < 0 ? -n : n) / POW10[k]
  }
  return Number(v.toPrecision(6))
}
const pairKey = (a, b) => `${a}|${b}`
const mean = (v) => v.reduce((s, t) => s + t, 0) / v.length

// Everything the builder and the generator need, computed once per monomers.json and nn_data.json.
const ctxCache = new WeakMap()
export function designContext(data, nnData) {
  const hit = ctxCache.get(data)
  if (hit && hit.nnData === nnData) return hit.ctx
  const nd = data.descriptors.length
  if (JSON.stringify(data.features) !== JSON.stringify(nnData.features)) throw new Error('monomers.json and nn_data.json list different inputs')
  const monomers = data.monomers.map((m, i) => ({ ...m, i, logFp: m.fp.map((c) => Math.log1p(c)) }))
  const rows = data.rows.map(([a, b, xa, tg, g, split, ids], i) => ({
    i, a, b, xa, tg, g, split: split === 0 ? 'train' : 'test', ids, pure: xa === 1 ? a : xa === 0 ? b : null,
  }))
  const lookup = new Map() // monomer -> [[group, Tg]] from training rows of the pure monomer
  for (const r of rows) if (r.split === 'train' && r.pure != null) {
    if (!lookup.has(r.pure)) lookup.set(r.pure, [])
    lookup.get(r.pure).push([r.g, r.tg])
  }
  const groupOf = new Map(), pairRows = new Map()
  for (const r of rows) {
    const k = pairKey(r.a, r.b)
    groupOf.set(k, r.g)
    if (!pairRows.has(k)) pairRows.set(k, [])
    pairRows.get(k).push(r)
  }
  const copolymerMonomers = new Set(rows.filter((r) => r.a !== r.b && r.xa > 0 && r.xa < 1).flatMap((r) => [r.a, r.b]))
  const trainedMonomers = new Set(rows.filter((r) => r.split === 'train').flatMap((r) => [r.a, r.b]))
  const X = nnData.train.X, d = X[0].length, n = X.length
  const lo = new Array(d).fill(Infinity), hi = new Array(d).fill(-Infinity), mu = new Array(d).fill(0), sd = new Array(d).fill(0)
  for (const x of X) for (let k = 0; k < d; k++) { lo[k] = Math.min(lo[k], x[k]); hi[k] = Math.max(hi[k], x[k]); mu[k] += x[k] / n }
  for (const x of X) for (let k = 0; k < d; k++) sd[k] += (x[k] - mu[k]) ** 2 / n
  for (let k = 0; k < d; k++) sd[k] = Math.sqrt(sd[k]) || 1
  const ys = nnData.train.y
  const ctx = {
    data, nnData, nd, monomers, rows, lookup, groupOf, pairRows, copolymerMonomers, trainedMonomers, fill: data.fill,
    features: data.features, range: { lo, hi }, scale: { mu, sd }, tgRange: [Math.min(...ys), Math.max(...ys)],
    col: Object.fromEntries(data.features.map((f, k) => [f, k])), absStart: nd, absEnd: 2 * nd,
  }
  ctx.rowX = rows.map((r) => features(ctx, r.a, r.b, r.xa, r.g))
  // The measured copolymer rows (0 < x < 1), standardised, for distances; and the "far" limit from training rows only.
  ctx.copo = rows.filter((r) => r.a !== r.b && r.xa > 0 && r.xa < 1)
  ctx.copoZ = ctx.copo.map((r) => Float64Array.from(ctx.rowX[r.i], (v, k) => (v - mu[k]) / sd[k]))
  const tr = ctx.copo.map((r, k) => k).filter((k) => ctx.copo[k].split === 'train')
  const loo = tr.map((k) => Math.min(...tr.filter((j) => ctx.copo[j].g !== ctx.copo[k].g).map((j) => zDist(ctx.copoZ[k], ctx.copoZ[j])))).sort((p, r) => p - r)
  ctx.far = { limit: loo[Math.min(loo.length - 1, Math.ceil(FAR_PCT * loo.length) - 1)], rows: loo.length, median: loo[loo.length >> 1], max: loo.at(-1) }
  // Measured homopolymer Tg of each monomer: the mean over every row of the pure monomer, train or test (for the "outside" flag).
  const homo = new Map()
  for (const r of rows) if (r.pure != null) { if (!homo.has(r.pure)) homo.set(r.pure, []); homo.get(r.pure).push(r.tg) }
  ctx.homoMean = new Map([...homo].map(([m, v]) => [m, mean(v)]))
  ctxCache.set(data, { nnData, ctx })
  return ctx
}

function zDist(p, r) {
  let s = 0
  for (let k = 0; k < p.length; k++) s += (p[k] - r[k]) ** 2
  return Math.sqrt(s)
}

// How the measured copolymers sit against their own homopolymers: of the copolymer rows whose two homopolymer Tg values are both
// in the data, how many lie outside that span by more than tol (K). For the page, so the "outside" flag can be read against the data.
export function bracketCheck(ctx, tol) {
  let n = 0, outside = 0
  for (const r of ctx.copo) {
    const ta = ctx.homoMean.get(r.a), tb = ctx.homoMean.get(r.b)
    if (ta == null || tb == null) continue
    n++
    if (r.tg > Math.max(ta, tb) + tol || r.tg < Math.min(ta, tb) - tol) outside++
  }
  return { n, outside }
}

// Distances (standardised inputs) from a row of inputs to the measured copolymer rows: the nearest training one (for the "far"
// flag) and the k nearest of all, train and test (the evidence; k 0 skips them).
export function support(ctx, x, k = NEAREST) {
  const { mu, sd } = ctx.scale
  const d = x.length
  const z = new Float64Array(d)
  for (let c = 0; c < d; c++) z[c] = (x[c] - mu[c]) / sd[c]
  let nearTrain = Infinity
  const top = [] // the k nearest so far, nearest first
  for (let j = 0; j < ctx.copo.length; j++) {
    const y = ctx.copoZ[j]
    let s = 0
    for (let c = 0; c < d; c++) { const t = z[c] - y[c]; s += t * t }
    const dist = Math.sqrt(s), r = ctx.copo[j]
    if (r.split === 'train' && dist < nearTrain) nearTrain = dist
    if (k > 0 && (top.length < k || dist < top[top.length - 1].distance)) {
      let at = top.length
      while (at > 0 && top[at - 1].distance > dist) at--
      top.splice(at, 0, { row: r, distance: dist })
      if (top.length > k) top.pop()
    }
  }
  return { nearTrain, nearest: top }
}

// prepare.py's fox_block: [Fox Tg, both known (0/1), known weight fraction, known-weighted mean Tg]. g: the row's group, whose own
// homopolymer rows are left out (-1 for a pair that has no group).
function foxBlock(ctx, a, b, wa, g) {
  const parts = a === b ? [[a, wa]] : [[a, wa], [b, 1 - wa]]
  let knownW = 0, sLin = 0, sInv = 0, ok = true
  for (const [m, w] of parts) {
    const vals = (ctx.lookup.get(m) ?? []).filter(([gg]) => gg !== g).map(([, t]) => t)
    if (vals.length) {
      const t = mean(vals)
      knownW += w; sLin += w * t; sInv += w / t
    } else if (w > EPS) ok = false
  }
  const lin = knownW > EPS ? sLin / knownW : ctx.fill
  const fox = ok && sInv > 0 ? 1 / sInv : lin
  return [fox, ok && knownW > EPS ? 1 : 0, knownW, lin]
}

// Put a pair in prepare.py's order: a < b by SMILES, x the mole fraction of a; a unit paired with itself is a homopolymer (x 1).
export function ordered(ctx, i, j, x) {
  if (i === j) return { a: i, b: i, x: 1 }
  return ctx.monomers[i].smiles < ctx.monomers[j].smiles ? { a: i, b: j, x } : { a: j, b: i, x: 1 - x }
}

// The group of a measured pair (homopolymer or copolymer system), or -1 for a pair that is not in the data.
export const groupOfPair = (ctx, a, b) => ctx.groupOf.get(pairKey(a, b)) ?? -1

// The model inputs of monomers a and b (indices into monomers.json, a < b by SMILES, or a === b) at mole fraction xa of a, in
// nn_data.json's order. g: the group whose homopolymer rows the Fox inputs leave out (default: the pair's own group, if measured).
export function features(ctx, a, b, xa, g = groupOfPair(ctx, a, b)) {
  if (a === b) xa = 1
  const ma = ctx.monomers[a], mb = ctx.monomers[b]
  const da = ma.desc, db = mb.desc, nd = ctx.nd
  const row = new Array(2 * nd + 6 + ma.logFp.length)
  for (let k = 0; k < nd; k++) {
    row[k] = xa * da[k] + (1 - xa) * db[k]
    row[nd + k] = Math.abs(da[k] - db[k])
  }
  row[2 * nd] = xa
  row[2 * nd + 1] = 4 * xa * (1 - xa)
  const wa = (xa * da[0]) / (xa * da[0] + (1 - xa) * db[0]) // weight fraction of a, assuming x is a mole fraction
  const fox = foxBlock(ctx, a, b, wa, g)
  for (let k = 0; k < 4; k++) row[2 * nd + 2 + k] = fox[k]
  const fa = ma.logFp, fb = mb.logFp, off = 2 * nd + 6
  for (let k = 0; k < fa.length; k++) row[off + k] = xa * fa[k] + (1 - xa) * fb[k]
  return row.map(round6)
}

// The inputs of a row that lie outside the training range, as indices.
export function outOfRange(ctx, x) {
  const out = []
  for (let k = 0; k < x.length; k++) if (x[k] < ctx.range.lo[k] - EPS || x[k] > ctx.range.hi[k] + EPS) out.push(k)
  return out
}

// How much the measured data back a pair: see TIERS.
export function tierOf(ctx, a, b) {
  if (ctx.pairRows.has(pairKey(a, b))) return 1
  return ctx.copolymerMonomers.has(a) && ctx.copolymerMonomers.has(b) ? 2 : 3
}

// The pairs a scope runs over, in a fixed order (by monomer index): measured copolymer systems, then (scope copolymer or all) the
// unmeasured pairs of monomers that occur in copolymers, then (scope all) every other pair of measured monomers.
export function pairsFor(ctx, scope) {
  if (!SCOPES.includes(scope)) throw new Error(`scope must be one of ${SCOPES.join(', ')}`)
  const maxTier = SCOPES.indexOf(scope) + 1
  const out = []
  const n = ctx.monomers.length
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    const t = tierOf(ctx, a, b)
    if (t <= maxTier) out.push({ a, b, tier: t })
  }
  return out
}

// The grid of ratios: 0.05 to 0.95 of monomer a.
export const grid = () => Array.from({ length: Math.round(1 / STEP) - 1 }, (_, k) => round6((k + 1) * STEP))

// Measured ratios (mole fraction of a) of a pair, train and test.
export const measuredRatios = (ctx, a, b) => (ctx.pairRows.get(pairKey(a, b)) ?? []).map((r) => r.xa)

// True when x is at least NOT_NEW from every measured ratio of the pair (always true for an unmeasured pair).
export const isNew = (ctx, a, b, x, measured = measuredRatios(ctx, a, b)) => measured.every((m) => Math.abs(m - x) >= NOT_NEW - EPS)

// Edges and pass/score for one prediction under a target. Higher score is better; the score is in whole kelvin, as the page shows
// it, so differences too small to show do not decide the order.
export function judge(pred, q, target, direction) {
  const lower = pred - q, upper = pred + q
  if (direction === 'atLeast') return { lower, upper, passes: lower >= target, score: Math.round(lower) }
  if (direction === 'atMost') return { lower, upper, passes: upper <= target, score: -Math.round(upper) }
  if (direction === 'near') return { lower, upper, passes: lower <= target && target <= upper, score: -Math.round(Math.abs(pred - target)) }
  throw new Error('direction must be atLeast, atMost or near')
}

// One ratio of one pair: inputs, range check, prediction and target check. status: notNew | outOfRange | predictionOutside | miss | pass.
// measured, g: the pair's measured ratios and group, when the caller already has them.
export function evaluate(ctx, a, b, x, predict, q, target, direction, measured = measuredRatios(ctx, a, b), g = groupOfPair(ctx, a, b)) {
  if (!isNew(ctx, a, b, x, measured)) return { x, status: 'notNew' }
  const row = features(ctx, a, b, x, g)
  const out = outOfRange(ctx, row)
  if (out.length) return { x, row, status: 'outOfRange', out }
  const pred = predict(row)
  if (pred < ctx.tgRange[0] || pred > ctx.tgRange[1]) return { x, row, pred, status: 'predictionOutside' }
  const j = judge(pred, q, target, direction)
  return { x, row, pred, ...j, status: j.passes ? 'pass' : 'miss' }
}

// Every ratio of one pair, for the result card's chart (the same rules as the generator).
export function pairSweep(ctx, a, b, predict, q, target, direction) {
  return grid().map((x) => evaluate(ctx, a, b, x, predict, q, target, direction))
}

// Every measured homopolymer Tg of a monomer: rows of the pure monomer in any group, train or test. inFox: the row's Tg is one the
// Fox inputs of a candidate in group g use (a training row outside g).
export function homopolymerTg(ctx, m, g = -1) {
  return ctx.rows.filter((r) => r.pure === m).map((r) => ({ row: r, tg: r.tg, inFox: r.split === 'train' && r.g !== g }))
}

// The "unseen", "far" and "outside" flags of one evaluated ratio (see the rules at the top).
export function flags(ctx, a, b, pred, nearTrain, outsideTol) {
  const ta = ctx.homoMean.get(a), tb = ctx.homoMean.get(b)
  const unseenMonomer = !ctx.trainedMonomers.has(a) || !ctx.trainedMonomers.has(b)
  const far = nearTrain > ctx.far.limit
  const outside = ta != null && tb != null && outsideTol != null &&
    (pred > Math.max(ta, tb) + outsideTol || pred < Math.min(ta, tb) - outsideTol)
  return { unseenMonomer, far, outside, flagged: unseenMonomer || far || outside }
}

// Order of two candidates: unflagged first, tiers 1-2 before tier 3, then score (higher first), tier, distance to the nearest
// training copolymer, then the pair and the ratio, so the order never depends on the order of evaluation.
const order = (p, r) => p.flagged - r.flagged || (p.tier === 3) - (r.tier === 3) || r.score - p.score || p.tier - r.tier ||
  p.nearTrain - r.nearTrain || p.a - r.a || p.b - r.b || p.x - r.x

// The whole run. settings: { target (K), direction ('atLeast' | 'atMost' | 'near'), scope, limit, outsideTol (K) }.
// predict(row) -> Tg in K. q: the 90% half-width in K. Returns { candidates (one per pair, ranked, at most limit), stats }.
export function generate(ctx, settings, predict, q) {
  const run = generateSteps(ctx, settings, predict, q)
  let step = run.next()
  while (!step.done) step = run.next()
  return step.value
}

// The same result as generate(); gives the browser a turn (setTimeout 0) whenever more than sliceMs has passed.
export async function generateAsync(ctx, settings, predict, q, { sliceMs = 40 } = {}) {
  const t0 = performance.now()
  let last = t0, yields = 0
  const run = generateSteps(ctx, settings, predict, q)
  let step = run.next()
  while (!step.done) {
    if (performance.now() - last > sliceMs) {
      await new Promise((r) => setTimeout(r, 0))
      yields++
      last = performance.now()
    }
    step = run.next()
  }
  step.value.stats.timing = { ms: performance.now() - t0, yields }
  return step.value
}

function* generateSteps(ctx, settings, predict, q) {
  const { target, direction = 'near', scope = 'copolymer', limit = 10, outsideTol = null } = settings
  if (!Number.isFinite(target)) throw new Error('target must be a number (K)')
  judge(0, 0, 0, direction) // throws on an unknown direction
  const xs = grid()
  const pairs = pairsFor(ctx, scope)
  const byTier = { 1: 0, 2: 0, 3: 0 }
  const excluded = { notNew: 0, outOfRange: 0, predictionOutside: 0, miss: 0 }
  const outBy = new Array(ctx.features.length).fill(0) // ratios with this input outside the training range
  const best = new Map() // pair -> best passing ratio
  let tried = 0, keptRatios = 0, scored = 0, keptFar = 0, keptOutside = 0, keptUnseen = 0
  let maxPred = -Infinity, minPred = Infinity
  let done = 0
  for (const p of pairs) {
    if (++done % 50 === 0) yield
    byTier[p.tier]++
    const { a, b } = p
    // The absolute differences do not depend on the ratio: a pair whose differences lie outside the training range is out at every ratio.
    // (Rounding never moves a value across a bound that has 6 significant digits, so only values outside are rounded to confirm.)
    const absOut = []
    const da = ctx.monomers[a].desc, db = ctx.monomers[b].desc
    for (let k = 0; k < ctx.nd; k++) {
      const c = ctx.absStart + k
      let v = Math.abs(da[k] - db[k])
      if (v < ctx.range.lo[c] || v > ctx.range.hi[c]) v = round6(v)
      if (v < ctx.range.lo[c] - EPS || v > ctx.range.hi[c] + EPS) absOut.push(c)
    }
    const measured = measuredRatios(ctx, a, b), g = groupOfPair(ctx, a, b)
    for (const x of xs) {
      tried++
      if (absOut.length) {
        if (!isNew(ctx, a, b, x, measured)) { excluded.notNew++; continue }
        excluded.outOfRange++
        for (const c of absOut) outBy[c]++
        continue
      }
      const e = evaluate(ctx, a, b, x, predict, q, target, direction, measured, g)
      if (e.status === 'notNew') { excluded.notNew++; continue }
      if (e.status === 'outOfRange') { excluded.outOfRange++; for (const c of e.out) outBy[c]++; continue }
      if (e.status === 'predictionOutside') { excluded.predictionOutside++; continue }
      scored++
      maxPred = Math.max(maxPred, e.pred); minPred = Math.min(minPred, e.pred)
      if (e.status === 'miss') { excluded.miss++; continue }
      keptRatios++
      const { nearTrain } = support(ctx, e.row, 0)
      const f = flags(ctx, a, b, e.pred, nearTrain, outsideTol)
      if (f.far) keptFar++
      if (f.outside) keptOutside++
      if (f.unseenMonomer) keptUnseen++
      const c = { ...e, a, b, tier: p.tier, nearTrain, ...f }
      const k = pairKey(a, b), cur = best.get(k)
      if (!cur || order(c, cur) < 0) best.set(k, c)
    }
  }
  const ranked = [...best.values()].sort(order)
  const candidates = ranked.slice(0, limit).map((c) => describeCandidate(ctx, c))
  const reasons = outBy.map((n, k) => ({ feature: ctx.features[k], words: featureWords(ctx.features[k]), n, lo: ctx.range.lo[k], hi: ctx.range.hi[k] }))
    .filter((r) => r.n > 0).sort((p, r) => r.n - p.n || (p.feature < r.feature ? -1 : 1))
  const count = (f) => ({ 1: ranked.filter((c) => c.tier === 1 && f(c)).length, 2: ranked.filter((c) => c.tier === 2 && f(c)).length, 3: ranked.filter((c) => c.tier === 3 && f(c)).length })
  return {
    candidates,
    stats: {
      pairs: pairs.length, byTier, ratios: xs.length, tried, scored, excluded, keptRatios, keptPairs: ranked.length,
      keptByTier: count(() => true), flaggedByTier: count((c) => c.flagged), keptFar, keptOutside, keptUnseen,
      flaggedPairs: ranked.filter((c) => c.flagged).length,
      returned: candidates.length, reasons,
      predRange: scored ? [minPred, maxPred] : null, // the lowest and highest prediction among in-range new ratios
      rules: { step: STEP, notNew: NOT_NEW, q, target, direction, scope, limit, outsideTol, tgRange: ctx.tgRange, far: ctx.far },
    },
  }
}

// The evidence a candidate carries: names, the pair's measured rows, the nearest measured copolymers, both
// monomers' measured homopolymer Tg values and the Fox estimate used as an input.
export function describeCandidate(ctx, c) {
  const g = groupOfPair(ctx, c.a, c.b)
  const ma = ctx.monomers[c.a], mb = ctx.monomers[c.b]
  const col = ctx.col
  const pairRows = (ctx.pairRows.get(pairKey(c.a, c.b)) ?? []).slice().sort((p, r) => p.xa - r.xa)
  return {
    ...c,
    key: pairKey(c.a, c.b),
    group: g,
    names: [ma.name, mb.name],
    pairRows,
    nearest: support(ctx, c.row).nearest,
    homo: [homopolymerTg(ctx, c.a, g), homopolymerTg(ctx, c.b, g)],
    homoMean: [ctx.homoMean.get(c.a) ?? null, ctx.homoMean.get(c.b) ?? null],
    fox: c.row[col.fox_available] === 1 ? c.row[col.fox_tg_from_train] : null,
    unseen: [c.a, c.b].filter((m) => !ctx.trainedMonomers.has(m)), // monomers in no training row
    measuredSplit: [...new Set(pairRows.map((r) => r.split))],
  }
}

// The Fox equation for a pair at mole fraction x of a, from two homopolymer Tg values (K) and the molar masses of the repeat units:
// 1/Tg = wa/Tga + wb/Tgb with weight fractions from the mole fraction. For the chart only (the network's input is foxBlock above).
export function foxCurve(ctx, a, b, x, tga, tgb) {
  const ma = ctx.monomers[a].desc[0], mb = ctx.monomers[b].desc[0]
  const wa = (x * ma) / (x * ma + (1 - x) * mb)
  return 1 / (wa / tga + (1 - wa) / tgb)
}

// Display helpers shared by the generator and its result card.
export const DIRECTIONS = { atLeast: 'at least', atMost: 'at most', near: 'near' }
export const kelvin = (v) => `${Math.round(v)} K`
export const celsius = (v) => `${Math.round(v - 273.15)} °C`
export const both = (v) => `${kelvin(v)} (${celsius(v)})`
export const molPct = (x) => `${Math.round(x * 100)}`
export const requestWords = (s) => `Tg ${DIRECTIONS[s.direction]} ${both(s.target)}`
