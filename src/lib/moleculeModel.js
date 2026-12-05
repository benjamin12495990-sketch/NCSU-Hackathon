// Geometry of one molecule for MoleculeViewer.jsx: atoms as balls, bonds as sticks. No React and no three.js here, so it can be checked
// alone (moleculeModel.test.mjs). The molecules are the chain segments of public/model/polymers/conformers.json, written by
// domains/polymers/export_conformers.py: { e: element symbols, xyz: x, y, z of each atom flattened (angstrom, centred, x the longest
// axis), b: bonds flattened as atom, atom, order (1, 2, 3, or 1.5 for aromatic), u: atoms per repeat unit }.

// Covalent radii (angstrom): Cordero et al., Dalton Trans. (2008) 2832, doi:10.1039/b801115j (C sp3 value). They set the sphere sizes
// (a ball-and-stick picture shrinks atoms so the bonds show) and the bond check in the tests. Any other element gets OTHER_RADIUS.
export const COVALENT = { H: 0.31, C: 0.76, N: 0.71, O: 0.66, F: 0.57, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02, Br: 1.2, I: 1.39 }
const OTHER_RADIUS = 1
// Sphere radius: this share of the covalent radius, so a sphere never reaches into a bonded neighbour's, and never under MIN_BALL, so
// hydrogens stay visible next to the sticks.
export const BALL = 0.4
export const MIN_BALL = 0.17
// Sticks (angstrom): a single bond's radius, and how far apart the parallel sticks of a double or triple bond sit. An aromatic bond is
// a full stick with a thinner one inside the ring, shortened, the way ring delocalisation is usually drawn.
export const STICK = 0.075
const GAP = 0.11
const INNER = 0.62 // share of an aromatic bond's length its inner stick covers

// The elements MoleculeViewer.css has a colour for (--mv-el-C and so on), in the order the legend lists them: carbon and hydrogen
// first, as chemists write formulas, then the rest by atomic number. Anything else takes --mv-el-other.
export const COLOURED = ['C', 'H', 'N', 'O', 'F', 'Si', 'P', 'S', 'Cl', 'Br', 'I']
export const colourVar = (el) => `--mv-el-${COLOURED.includes(el) ? el : 'other'}`
export const ballRadius = (el) => Math.max(MIN_BALL, BALL * (COVALENT[el] ?? OTHER_RADIUS))

const isNum = (v) => typeof v === 'number' && Number.isFinite(v)

// True when the arrays agree: three coordinates per atom, whole bonds that name two different atoms that exist, known bond orders.
export function validMolecule(m) {
  if (!m || !Array.isArray(m.e) || !Array.isArray(m.xyz) || !Array.isArray(m.b)) return false
  const n = m.e.length
  if (n === 0 || m.xyz.length !== 3 * n || !m.xyz.every(isNum) || m.b.length % 3 !== 0) return false
  for (let k = 0; k < m.b.length; k += 3) {
    const [i, j, o] = [m.b[k], m.b[k + 1], m.b[k + 2]]
    if (!Number.isInteger(i) || !Number.isInteger(j) || i < 0 || j < 0 || i >= n || j >= n || i === j) return false
    if (![1, 1.5, 2, 3].includes(o)) return false
  }
  return true
}

export const position = (m, i) => [m.xyz[3 * i], m.xyz[3 * i + 1], m.xyz[3 * i + 2]]
export const distance = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
export const bondLength = (m, i, j) => distance(position(m, i), position(m, j))

// Bonds as [i, j, order] triples.
export function bonds(m) {
  const out = []
  for (let k = 0; k < m.b.length; k += 3) out.push([m.b[k], m.b[k + 1], m.b[k + 2]])
  return out
}

// Hill-style formula of the whole segment (C first, then H, then the rest alphabetically), e.g. C15H32O6.
export function formula(m) {
  const n = new Map()
  for (const el of m.e) n.set(el, (n.get(el) ?? 0) + 1)
  const order = [...n.keys()].sort((p, q) => (p === 'C' ? -1 : q === 'C' ? 1 : p === 'H' ? -1 : q === 'H' ? 1 : p < q ? -1 : 1))
  return order.map((el) => `${el}${n.get(el) > 1 ? n.get(el) : ''}`).join('')
}

const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]]
const add = (p, q, s = 1) => [p[0] + s * q[0], p[1] + s * q[1], p[2] + s * q[2]]
const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]
const unit = (p) => { const l = Math.hypot(...p) || 1; return [p[0] / l, p[1] / l, p[2] / l] }
const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]

// A direction at right angles to the bond i-j, in the plane of a third atom bonded to i or j (so the two sticks of a C=O lie in the
// plane of its carbon's other bonds, as they are drawn on paper). `prefer` picks the third atom: for an aromatic bond, a ring
// neighbour, so the inner stick falls inside the ring.
function sideways(pos, nbrs, i, j, prefer) {
  const v = unit(sub(pos[j], pos[i]))
  const pick = (a, b) => nbrs[a].filter(([k, o]) => k !== b && prefer(o)).map(([k]) => k)
  for (const [from, k] of [...pick(i, j).map((k) => [i, k]), ...pick(j, i).map((k) => [j, k])]) {
    const w = sub(pos[k], pos[from])
    const perp = add(w, v, -dot(w, v))
    if (Math.hypot(...perp) > 1e-3) return unit(perp)
  }
  if (prefer !== anyOrder) return sideways(pos, nbrs, i, j, anyOrder)
  // A straight run (O=C=O, C#N with nothing else bonded): any right angle will do.
  return unit(cross(v, Math.abs(v[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]))
}
const anyOrder = () => true
const aromatic = (o) => o === 1.5

// What the viewer draws:
//   elements  [{ el, colour (a CSS variable), radius, n, positions: [[x, y, z], ...] }], in COLOURED order
//   sticks    [{ from: [x, y, z], to: [x, y, z], radius }]: one per single bond, two per double, three per triple, two per aromatic
//   atoms, bonds, units (atoms per repeat unit, when known), formula
export function moleculeModel(m) {
  if (!validMolecule(m)) return null
  const n = m.e.length
  const pos = Array.from({ length: n }, (_, i) => position(m, i))
  const nbrs = Array.from({ length: n }, () => [])
  const list = bonds(m)
  for (const [i, j, o] of list) { nbrs[i].push([j, o]); nbrs[j].push([i, o]) }

  const byEl = new Map()
  pos.forEach((p, i) => {
    const el = String(m.e[i])
    if (!byEl.has(el)) byEl.set(el, { el, colour: colourVar(el), radius: ballRadius(el), n: 0, positions: [] })
    const e = byEl.get(el)
    e.n++
    e.positions.push(p)
  })
  const rank = (el) => (COLOURED.includes(el) ? COLOURED.indexOf(el) : COLOURED.length)
  const elements = [...byEl.values()].sort((p, q) => rank(p.el) - rank(q.el) || (p.el < q.el ? -1 : 1))

  const sticks = []
  for (const [i, j, o] of list) {
    const a = pos[i], b = pos[j]
    if (o === 1) {
      sticks.push({ from: a, to: b, radius: STICK })
    } else if (o === 2) {
      const s = sideways(pos, nbrs, i, j, anyOrder)
      for (const k of [-0.5, 0.5]) sticks.push({ from: add(a, s, k * GAP * 1.6), to: add(b, s, k * GAP * 1.6), radius: STICK * 0.62 })
    } else if (o === 3) {
      const s = sideways(pos, nbrs, i, j, anyOrder)
      for (const k of [-1, 0, 1]) sticks.push({ from: add(a, s, k * GAP * 1.25), to: add(b, s, k * GAP * 1.25), radius: STICK * 0.5 })
    } else {
      sticks.push({ from: a, to: b, radius: STICK })
      const s = sideways(pos, nbrs, i, j, aromatic)
      const v = sub(b, a)
      const trim = (1 - INNER) / 2
      sticks.push({ from: add(add(a, v, trim), s, GAP * 1.3), to: add(add(b, v, -trim), s, GAP * 1.3), radius: STICK * 0.45 })
    }
  }

  return { elements, sticks, atoms: n, bonds: list.length, units: Array.isArray(m.u) ? m.u : null, formula: formula(m) }
}

// Camera distance at which every sphere stays on the canvas however far the molecule has turned about the vertical (y) axis, seen
// from a camera raised by `tilt` (radians) above the horizontal and looking at the origin, with a vertical field of view of fovDeg
// and width / height `aspect`. Exact for a pinhole camera at each of TURNS angles of turn (the sphere's radius is added to its
// distance from the centre line of the view, a slight over-estimate), so the picture fills the canvas without being cut off.
const TURNS = 36
export function frameDistance(model, fovDeg, aspect, tilt = 0) {
  const tv = Math.tan((fovDeg * Math.PI) / 360)
  const th = tv * aspect
  const ct = Math.cos(tilt), st = Math.sin(tilt)
  let d = 0
  for (const e of model.elements) for (const [x, y, z] of e.positions) {
    const r = Math.hypot(x, z), a0 = Math.atan2(x, z)
    for (let k = 0; k < TURNS; k++) {
      const phi = a0 + (2 * Math.PI * k) / TURNS
      const across = r * Math.sin(phi), toward = r * Math.cos(phi) // sideways on the screen, and towards the camera's side
      const depthGain = y * st + toward * ct // how much nearer the camera this atom is than the centre of the view
      const up = y * ct - toward * st
      d = Math.max(d, (Math.abs(across) + e.radius) / th + depthGain, (Math.abs(up) + e.radius) / tv + depthGain)
    }
  }
  return d
}

// The segment of a monomer in conformers.json: { mol } when there is one, { failed: reason } when the export recorded a failure,
// { missing: true } when the file has neither (it was made from another monomers.json).
export function segmentFor(data, smiles) {
  const mol = data?.segments?.[smiles]
  if (mol) return validMolecule(mol) ? { mol } : { failed: 'the stored segment is not a valid molecule' }
  const why = data?.failed?.[smiles]
  return why ? { failed: why } : { missing: true }
}

let cache = null
// conformers.json, fetched once per page load and only when a 3D view first needs it (it is about 1 MB).
export function loadSegments(base = '/') {
  if (!cache) {
    cache = fetch(`${base}model/polymers/conformers.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`conformers.json: HTTP ${r.status}`))))
      .catch((e) => { cache = null; throw e })
  }
  return cache
}
