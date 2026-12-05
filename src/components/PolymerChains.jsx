import { useEffect, useState } from 'react'
import MoleculeViewer from './MoleculeViewer.jsx'
import { loadSegments, segmentFor } from '../lib/moleculeModel.js'
import './polymerchains.css'

// The two monomers of a designed copolymer in 3D, on its result card: a short chain segment of each (three repeat units, head to tail,
// ends capped with hydrogen), one at a time, picked with the two buttons. The segments are computed offline by RDKit
// (domains/polymers/export_conformers.py) and fetched only when this card first shows. Nothing here is a prediction, and the network
// never sees this geometry; the caption says what the picture is and is not. Presentation mode (src/lib/mode.js) hides the
// .lab-detail paragraph and keeps the picture with its short caption.

const SWATCH = ['var(--cv-el-1)', 'var(--cv-el-2)'] // the colours the card's formula and composition bar give the two monomers

export default function PolymerChains({ monomers, names, shares }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [pick, setPick] = useState(0)
  useEffect(() => {
    let live = true
    loadSegments(import.meta.env.BASE_URL).then((d) => live && setData(d)).catch((e) => live && setError(e.message))
    return () => { live = false }
  }, [])

  const m = monomers[pick]
  const name = names[pick]
  const got = data ? segmentFor(data, m.smiles) : null
  const seg = got?.mol ?? null
  const units = data?.method.units ?? 3
  const missing = !data ? (error ? `The 3D segments did not load (${error}); the rest of this card is unaffected.` : 'Loading the 3D segments…')
    : got.failed ? `No 3D segment for ${name}: RDKit could not build one (${got.failed}).`
      : `No 3D segment for ${name}: the segment file was made from another monomer list.`

  return (
    <div className="pc">
      <h4>The two repeat units in 3D</h4>
      <div className="pc-pick" role="group" aria-label="Monomer to show in 3D">
        {names.map((n, k) => (
          <button key={k} type="button" className="chip" aria-pressed={pick === k} onClick={() => setPick(k)}>
            <span className="pc-swatch" style={{ background: SWATCH[k] }} aria-hidden="true" />{n} ({shares[k]} mol%)
          </button>
        ))}
      </div>
      <MoleculeViewer mol={seg} missing={missing}
        what={`${units} repeat units of ${monomers[pick].full ?? name}, joined head to tail, ends capped with hydrogen`}>
        {seg && (
          <>
            <p className="fine pc-line">
              {units} repeat units of {name}, head to tail, ends capped with hydrogen: one low-energy conformer of this piece alone in
              vacuum, from a force field ({seg.ff}). Real chains are far longer, coil and pack together; the network does not use this geometry.
            </p>
            <p className="fine lab-detail">
              Built by RDKit from the repeat unit&apos;s SMILES in the data{m.full ? ` (${m.full})` : ''}: {data.method.embed}, each optimised
              with {seg.ff}{seg.ff === 'UFF' ? ' (MMFF94 has no parameters for one of its atoms)' : ''}; shown is the one lowest in energy, of
              the {seg.n} that converged. It shows the repeat unit&apos;s chemistry, not the material: in the polymer each chain is far
              longer, coils, and moves among its neighbours, and Tg is a property of many chains together. The data give no tacticity or
              double-bond geometry, so those are as the embedding placed them. Positions are in ångström; sphere and stick sizes are chosen
              to show the bonds (spheres at 0.4 of each element&apos;s covalent radius); double bonds are two sticks, triple bonds three,
              and an aromatic bond has a thinner stick inside its ring; colours follow the usual CPK convention. Drag to rotate; with the
              picture focused, the arrow keys turn it.
            </p>
          </>
        )}
      </MoleculeViewer>
    </div>
  )
}
