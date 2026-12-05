import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { COVALENT, ballRadius, bondLength, bonds, distance, formula, frameDistance, moleculeModel, position, segmentFor, validMolecule } from './moleculeModel.js'

const read = (p) => JSON.parse(readFileSync(new URL(`../../public/model/polymers/${p}`, import.meta.url), 'utf8'))
const monomers = read('monomers.json')
const data = read('conformers.json')
const segments = Object.entries(data.segments)
const ROUNDING = 0.01 // the file's coordinates are rounded to 0.01 angstrom, so a computed length may move by about this much

// A triple-bonded carbon (nitrile, alkyne) makes shorter single bonds (benzonitrile's ring-CN bond is about 1.44 angstrom), so the
// 1.45-1.60 rule below is for single C-C bonds between carbons without a triple bond; the others get the covalent-radius check only.
const tripleCarbons = (m) => new Set(bonds(m).filter(([, , o]) => o === 3).flatMap(([i, j]) => [i, j]).filter((i) => m.e[i] === 'C'))

// The smallest ring through each aromatic bond, from the aromatic bonds alone (breadth-first search from one end to the other).
function aromaticRings(m) {
  const adj = new Map()
  for (const [i, j, o] of bonds(m)) if (o === 1.5) {
    if (!adj.has(i)) adj.set(i, [])
    if (!adj.has(j)) adj.set(j, [])
    adj.get(i).push(j); adj.get(j).push(i)
  }
  const found = new Map()
  for (const [p, list] of adj) for (const q of list) {
    if (p > q) continue
    const prev = new Map([[q, -1]])
    let todo = [q]
    while (todo.length && !prev.has(p)) {
      const next = []
      for (const a of todo) for (const c of adj.get(a)) {
        if ((a === q && c === p) || prev.has(c)) continue
        prev.set(c, a)
        next.push(c)
      }
      todo = next
    }
    if (!prev.has(p)) continue
    const ring = []
    for (let a = p; a !== -1; a = prev.get(a)) ring.push(a)
    found.set([...ring].sort((x, y) => x - y).join(','), ring)
  }
  return [...found.values()]
}

// Largest distance of the points from their mean plane; the plane's normal by Newell's method around the ring.
function outOfPlane(pts) {
  const c = [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length)
  const nrm = [0, 0, 0]
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]
    nrm[0] += (p[1] - q[1]) * (p[2] + q[2]); nrm[1] += (p[2] - q[2]) * (p[0] + q[0]); nrm[2] += (p[0] - q[0]) * (p[1] + q[1])
  })
  const l = Math.hypot(...nrm)
  return Math.max(...pts.map((p) => Math.abs(((p[0] - c[0]) * nrm[0] + (p[1] - c[1]) * nrm[1] + (p[2] - c[2]) * nrm[2]) / l)))
}

test('every monomer the designer can use has a segment or a recorded failure, and nothing else is in the file', () => {
  // The designer pairs any two monomers of monomers.json (scope "every monomer"), so every one of them needs an entry.
  const smiles = monomers.monomers.map((m) => m.smiles)
  for (const s of smiles) {
    const got = segmentFor(data, s)
    assert.ok(got.mol || got.failed, `no entry for ${s}`)
    assert.ok(!(data.segments[s] && data.failed[s]), `${s} is both drawn and failed`)
  }
  const known = new Set(smiles)
  for (const s of [...Object.keys(data.segments), ...Object.keys(data.failed)]) assert.ok(known.has(s), `${s} is not in monomers.json`)
  assert.equal(data.counts.segments + data.counts.failed, smiles.length)
  assert.equal(data.counts.segments, segments.length)
  assert.deepEqual(segmentFor(data, 'not a monomer'), { missing: true })
})

test('every bond names two different atoms that exist, with a known order', () => {
  for (const [s, m] of segments) {
    assert.ok(validMolecule(m), s)
    const seen = new Set()
    for (const [i, j] of bonds(m)) {
      const key = i < j ? `${i}-${j}` : `${j}-${i}`
      assert.ok(!seen.has(key), `${s}: bond ${key} listed twice`)
      seen.add(key)
    }
  }
  assert.equal(validMolecule({ e: ['C', 'C'], xyz: [0, 0, 0, 1.5, 0, 0], b: [0, 2, 1] }), false)
  assert.equal(validMolecule({ e: ['C', 'C'], xyz: [0, 0, 0, 1.5, 0, 0], b: [0, 0, 1] }), false)
  assert.equal(validMolecule({ e: ['C', 'C'], xyz: [0, 0, 0, 1.5, 0], b: [0, 1, 1] }), false)
  assert.equal(validMolecule({ e: ['C', 'C'], xyz: [0, 0, 0, 1.5, 0, 0], b: [0, 1, 4] }), false)
})

test('coordinates are centred on the centroid (to the rounding) and the longest axis is x', () => {
  for (const [s, m] of segments) {
    const n = m.e.length
    for (let k = 0; k < 3; k++) {
      let sum = 0
      for (let i = 0; i < n; i++) sum += m.xyz[3 * i + k]
      assert.ok(Math.abs(sum / n) <= ROUNDING, `${s}: mean of axis ${k} is ${sum / n}`)
    }
    const spread = [0, 1, 2].map((k) => m.e.reduce((acc, _, i) => acc + m.xyz[3 * i + k] ** 2, 0))
    assert.ok(spread[0] >= spread[1] - 1e-6 && spread[1] >= spread[2] - 1e-6, `${s}: axes not in order of spread`)
  }
})

test('the segment is the monomer three times, head to tail, ends capped with hydrogen', () => {
  // Heavy atoms: three times the repeat unit's (its SMILES less the two *). Repeat units are stored one after another.
  const heavy = (smi) => (smi.replace(/\[([A-Z][a-z]?)[^\]]*\]/g, '$1').match(/Cl|Br|Si|[BCNOFPSI]|[cnosp]/g) ?? []).length
  for (const [s, m] of segments) {
    assert.equal(m.e.filter((el) => el !== 'H').length, data.method.units * heavy(s), s)
    assert.equal(m.u.length, data.method.units)
    assert.equal(m.u.reduce((a, b) => a + b, 0), m.e.length, s)
  }
})

test('bond lengths: within 25% of the covalent radii; single C-C between 1.45 and 1.60 A', () => {
  let cc = 0, lo = Infinity, hi = -Infinity
  for (const [s, m] of segments) {
    const sp = tripleCarbons(m)
    for (const [i, j, o] of bonds(m)) {
      const d = bondLength(m, i, j)
      const ref = COVALENT[m.e[i]] + COVALENT[m.e[j]]
      assert.ok(Math.abs(d - ref) <= 0.25 * ref, `${s}: ${m.e[i]}${i}-${m.e[j]}${j} is ${d.toFixed(3)} A`)
      if (o === 1 && m.e[i] === 'C' && m.e[j] === 'C' && !sp.has(i) && !sp.has(j)) {
        cc++
        lo = Math.min(lo, d); hi = Math.max(hi, d)
        assert.ok(d >= 1.45 - ROUNDING && d <= 1.6 + ROUNDING, `${s}: single C-C ${i}-${j} is ${d.toFixed(3)} A`)
      }
    }
  }
  assert.ok(cc > 1000, `only ${cc} single C-C bonds checked`)
  assert.ok(lo > 1.43 && hi < 1.62, `range ${lo}-${hi}`)
})

test('no two atoms overlap: unbonded atoms are at least 0.9 A apart and no two spheres intersect', () => {
  for (const [s, m] of segments) {
    const n = m.e.length
    const bonded = new Set(bonds(m).map(([i, j]) => (i < j ? i * n + j : j * n + i)))
    for (let i = 0; i < n; i++) {
      const p = position(m, i)
      for (let j = i + 1; j < n; j++) {
        const d = distance(p, position(m, j))
        assert.ok(d > ballRadius(m.e[i]) + ballRadius(m.e[j]), `${s}: spheres of atoms ${i} and ${j} intersect`)
        if (!bonded.has(i * n + j)) assert.ok(d >= 0.9, `${s}: unbonded atoms ${i} and ${j} are ${d.toFixed(2)} A apart`)
      }
    }
  }
})

test('aromatic rings are flat (every atom within 0.1 A of the ring plane)', () => {
  let count = 0
  for (const [s, m] of segments) {
    for (const ring of aromaticRings(m)) {
      count++
      assert.ok(ring.length === 5 || ring.length === 6, `${s}: aromatic ring of ${ring.length}`)
      const dev = outOfPlane(ring.map((i) => position(m, i)))
      assert.ok(dev <= 0.1, `${s}: ring ${ring} is ${dev.toFixed(3)} A out of plane`)
    }
  }
  assert.ok(count > 100, `only ${count} aromatic rings found`)
})

test('the model the viewer draws: sticks per bond order, legend order, framing', () => {
  // A hand-made molecule: H-C#N with a C=O on the side is not real chemistry, but it exercises every bond order.
  const m = { e: ['C', 'O', 'N', 'H', 'C', 'C', 'C', 'C', 'C', 'C'], b: [], xyz: [] }
  // Benzene ring (atoms 4-9), 1.39 A, in the xy plane.
  const ring = Array.from({ length: 6 }, (_, k) => [1.39 * Math.cos((k * Math.PI) / 3), 1.39 * Math.sin((k * Math.PI) / 3), 0])
  m.xyz = [3, 0, 0, 3.6, 1, 0, 4.2, -1, 0, 2.5, -0.9, 0, ...ring.flat()]
  m.b = [0, 1, 2, 0, 2, 3, 0, 3, 1, 0, 4, 1, ...[4, 5, 6, 7, 8, 9].flatMap((a, k) => [a, 4 + ((k + 1) % 6), 1.5])]
  const model = moleculeModel(m)
  assert.equal(model.sticks.length, 2 + 3 + 1 + 1 + 6 * 2)
  assert.deepEqual(model.elements.map((e) => e.el), ['C', 'H', 'N', 'O'])
  assert.equal(model.elements[0].n, 7)
  assert.equal(model.elements[0].colour, '--mv-el-C')
  assert.equal(formula(m), 'C7HNO')
  // The inner stick of each aromatic bond lies inside the ring: closer to its centre than the bond's own middle.
  const inner = model.sticks.filter((st) => st.radius < 0.04 && Math.hypot(st.from[0], st.from[1]) < 1.39)
  assert.equal(inner.length, 6)
  // Framing: at frameDistance, every sphere of a real segment is inside the view at any turn about the vertical axis (checked at
  // turns the function does not sample), and a little closer the view cuts something off.
  const seg = moleculeModel(data.segments[monomers.monomers.find((x) => x.name === 'S').smiles])
  const fov = 32, aspect = 2.4, tilt = 0.29
  const tv = Math.tan((fov * Math.PI) / 360), th = tv * aspect
  const fits = (d) => {
    for (let k = 0; k < 97; k++) {
      const a = 0.37 + (2 * Math.PI * k) / 97, c = Math.cos(a), sn = Math.sin(a)
      for (const e of seg.elements) for (const [x, y, z] of e.positions) {
        const xr = x * c + z * sn, zr = -x * sn + z * c // turned about y
        const ahead = d - (y * Math.sin(tilt) + zr * Math.cos(tilt)) // distance in front of the camera
        const up = y * Math.cos(tilt) - zr * Math.sin(tilt)
        if (Math.abs(xr) + e.radius > th * ahead + 1e-9 || Math.abs(up) + e.radius > tv * ahead + 1e-9) return false
      }
    }
    return true
  }
  const d = frameDistance(seg, fov, aspect, tilt)
  assert.ok(fits(d * 1.01), 'cut off at the framing distance')
  assert.ok(!fits(d * 0.9), 'framing far looser than needed')
  assert.equal(moleculeModel({ e: [], xyz: [], b: [] }), null)
})

test('the file records how each segment was made, and the attribution of monomers.json', () => {
  assert.ok(data.source.startsWith(monomers.source))
  assert.equal(data.method.units, 3)
  assert.match(data.method.embed, /ETKDGv3.*seed/)
  for (const [s, m] of segments) {
    assert.ok(m.ff === 'MMFF94' || m.ff === 'UFF', s)
    assert.ok(m.n >= 1, s)
  }
})
