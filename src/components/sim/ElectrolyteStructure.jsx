import { useEffect, useMemo, useState } from 'react'
import CrystalViewer from './CrystalViewer.jsx'
import { changedLabel, loadStructures, nearestWithStructure, nudgedCell, structureFor } from '../../lib/electrolyteCell.js'

// The 3D view in the electrolyte designer's detail panel: the measured crystal structure of the starting composition (OBELiX's CIF),
// with a new composition's nudge applied to whole sites. The caption says where the structure comes from, how OBELiX matched it to the
// measured composition, the disorder it holds, and what the nudge did to it. Nothing in it is a prediction.

const share = (x) => `${Math.round(x * 100)}%`
const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)

// f and pool: the starting composition's fractions and the measured compositions, for the stand-in when the starting one has no structure.
export default function ElectrolyteStructure({ ids, how = null, candidateKey = '', formula, f, pool }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    loadStructures(import.meta.env.BASE_URL).then((d) => live && setData(d)).catch((e) => live && setError(e.message))
    return () => { live = false }
  }, [])
  const own = useMemo(() => (data ? structureFor(ids, data) : null), [data, ids])
  const standIn = useMemo(() => (data && !own && f ? nearestWithStructure(f, pool, data) : null), [data, own, f, pool])
  const found = own ?? standIn
  // A stand-in is a different composition, so the nudge is not drawn on it.
  const shownHow = own ? how : null
  const view = useMemo(() => (found ? nudgedCell(found.s, shownHow, candidateKey) : null), [found, shownHow, candidateKey])

  if (error) return <p className="note">The crystal structures did not load ({error}); the rest of this panel is unaffected.</p>
  if (!data) return <p className="note">Loading the measured crystal structure…</p>
  if (!found) {
    return (
      <p className="note">
        No crystal structure for {how ? 'its starting composition' : 'this composition'}: OBELiX supplies a structure file for{' '}
        {Object.keys(data.structures).length} of its records, and the rows added from McHaffie et al. 2025 have none.
      </p>
    )
  }
  const { s, id } = found
  const label = shownHow && changedLabel(shownHow.from, shownHow.to)
  const moved = shownHow?.kind === 'move'
  return (
    <div className="ed-structure">
      <h3>{standIn ? 'The nearest measured composition with a known crystal' : how ? 'The starting crystal, with this change' : 'The measured crystal'}</h3>
      {standIn && (
        <p className="ed-how">
          <span className="flag low">a different composition</span> {how ? 'The starting composition' : 'This composition'} has no structure file (it comes
          from a source without one), so this is {standIn.name}, the nearest measured composition that has one: {Math.round(standIn.differ * 100)}% of
          the atoms differ.{how ? ' The change is not drawn on it.' : ''}
        </p>
      )}
      <p className="ed-how">
        <span className={s.match === 'Match' ? 'flag ok' : 'flag low'}>{s.match === 'Match' ? 'structure matches the composition' : 'structure of a close composition'}</span>{' '}
        OBELiX record {id}, space group {s.sg}, structure file {s.f}{s.match === 'Close Match' ? ': OBELiX marks it a close match, so it is the structure of a related composition' : ''}.
      </p>
      {shownHow && (
        <p className="ed-how">
          {how.kind === 'swap'
            ? (view.changed > 0
              ? <>All {view.changed} {how.from} atoms in the cell are drawn as {how.to} (marked “{label}” in the legend).</>
              : <>The structure file holds {view.fromInFile.toFixed(2)} {how.from} atoms per cell, which rounds to none in this drawing, so the swap
                cannot be shown in one cell.</>)
            : (view.changed > 0
              ? <>{share(how.share)} of the atoms is {view.wanted.toFixed(1)} of the {view.atomsInCell.toFixed(0)} atoms in this cell; {view.changed} of its{' '}
                {view.fromSites} {how.from} atoms {view.changed === 1 ? 'is' : 'are'} drawn as {how.to} (marked “{label}”), chosen at random: the
                model does not say which sites would change.</>
              : <>{share(how.share)} of the atoms is {view.wanted.toFixed(1)} of the {view.atomsInCell.toFixed(0)} atoms in this cell, less than
                half an atom, so the drawing is unchanged; a larger cell would show it.</>)}
          {' '}The cell and positions are the starting crystal&apos;s, not relaxed for the change, and nothing checks that {formula} would form
          this phase.
        </p>
      )}
      <CrystalViewer cell={view.cell} name={s.f} what={shownHow ? `the crystal of ${s.f} with ${label}` : `the crystal of ${s.f}`}
        source={`Positions and cell from OBELiX's structure file for record ${id} (CC BY 4.0), with every symmetry operation applied.`} />
      {view.groups.length > 0 && (
        <p className="fine">
          Disorder in the measured structure: {list(view.groups.map((g) => {
            const who = g.parts.length === 1 ? `${g.sites} ${g.parts[0].el} ${g.sites === 1 ? 'position' : 'positions'} ${share(g.parts[0].occ)} filled`
              : `${g.sites} ${g.sites === 1 ? 'position' : 'positions'} shared by ${list(g.parts.map((p) => `${p.el} ${share(p.occ)}`))}`
            const drawn = list(g.parts.map((p) => `${g.drawn[p.el]} ${p.el}`))
            return `${who}, drawn as ${drawn}${g.empty ? ` and ${g.empty} empty` : ''}`
          }))}. Which positions get an atom is random, so the drawn cell keeps the structure file&apos;s composition; the real material has
          these elements spread over all those positions.
          {moved && ' A moved share is counted against the atoms drawn.'}
        </p>
      )}
    </div>
  )
}
