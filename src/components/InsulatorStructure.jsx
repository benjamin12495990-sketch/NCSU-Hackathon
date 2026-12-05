import { useEffect, useMemo, useState } from 'react'
import CrystalViewer from './sim/CrystalViewer.jsx'
import { candidateCell, chunkOf, chunkPath, viewerCell } from '../lib/insulatorStructure.js'
import './insulatorstructure.css'

// The 3D view on the insulator designer's result card: the parent compound's DFT-relaxed structure from Materials Project with the new
// element on every site of the one it replaces, the cell scaled uniformly to the designer's guessed volume (src/lib/insulatorStructure.js).
// It is a picture of the guess the card describes, not a prediction: nothing is relaxed and nothing checks that the compound would keep
// this structure, and the caption says so in both modes. The structures come in small chunk files fetched only when a card shows one.

// Chunk files already read in this visit, so stepping through the candidates does not fetch the same file again.
const loaded = new Map()

const pct = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 100))}%`

// c: the candidate (insulatorDesign.js generate); volErr: the measured median error of the volume guess, as |ln(guess / calculated)|.
export default function InsulatorStructure({ c, volErr }) {
  const k = chunkOf(c.parent.id)
  const [got, setGot] = useState(() => ({ k, data: loaded.get(k) ?? null, error: '' }))
  useEffect(() => {
    if (loaded.has(k)) return undefined
    const ctl = new AbortController()
    fetch(`${import.meta.env.BASE_URL}${chunkPath(k)}`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => { loaded.set(k, data); setGot({ k, data, error: '' }) })
      .catch((e) => { if (e.name !== 'AbortError') setGot({ k, data: null, error: e.message }) })
    return () => ctl.abort()
  }, [k])
  const data = loaded.get(k) ?? (got.k === k ? got.data : null)
  const error = got.k === k ? got.error : ''
  const s = data?.structures?.[c.parent.id] ?? null
  const built = useMemo(() => (s ? candidateCell(s, c) : null), [s, c])
  const cell = useMemo(() => (built ? viewerCell(built, c) : null), [built, c])

  const p = c.parent
  const head = <h4>The crystal: {c.to} on the {c.from} sites of {p.formula}</h4>
  if (error) {
    return <div className="ig-structure">{head}<p className="note">The crystal structure did not load ({error}); the rest of this card is unaffected.</p></div>
  }
  if (!data) return <div className="ig-structure">{head}<p className="note">Loading {p.formula}&apos;s crystal structure…</p></div>
  if (!s) {
    const why = data.skipped?.[p.id]
    return (
      <div className="ig-structure">{head}
        <p className="note">No crystal to draw: Materials Project&apos;s structure for {p.id} was not exported ({why ?? 'not in the file'}), so no
          picture is shown rather than one that might not match {p.formula}.</p>
      </div>
    )
  }
  const n = built.swapped.length
  const volKnown = Number.isFinite(volErr)
  return (
    <div className="ig-structure cv-palette">
      {head}
      <p className="ig-structure-cap">
        <span className="dot" style={{ background: 'var(--cv-el-1)' }} aria-hidden="true" /> <b>{c.to}</b> on {n === 1 ? 'the one' : n === 2 ? 'both' : `all ${n}`} {c.from} {n === 1 ? 'site' : 'sites'} of{' '}
        {p.formula}&apos;s calculated structure ({p.id}), not relaxed for {c.to}. Volume guessed{volKnown ? ` (median error ${Math.round(volErr * 100)}%)` : ''};
        whether {c.formula} keeps this structure, or is stable at all, is not checked.
      </p>
      <CrystalViewer cell={cell} name={c.formula}
        what={`a guessed unit cell of ${c.formula}: the calculated structure of ${p.formula} with ${c.to} in place of ${c.from}, scaled to the guessed volume`}
        source={<>Positions and cell shape: Materials Project {s.id} ({p.formula}, formerly {p.id}; Jain et al. 2013), used under{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Changed here: {c.to} written in
          for {c.from}, the cell scaled, coordinates rounded.</>} />
      <p className="fine lab-detail ig-structure-more">
        Materials Project&apos;s current structure of {p.formula} ({s.id}{s.sg ? `, space group ${s.sg}` : ''}, read {data.read}) has a cell volume of{' '}
        {built.storedVolume.toFixed(1)} Å³; the dielectric data, from an earlier calculation, gives {p.volume.toFixed(1)} Å³. The cell is
        stretched by the same factor along every edge, ×{built.factor.toFixed(3)}, to the designer&apos;s guess of {c.volume.toFixed(1)} Å³ ({pct(c.scale - 1)} on
        the data&apos;s volume, from covalent radii{volKnown ? `; off by a median ${Math.round(volErr * 100)}% on the compounds Materials Project calculated` : ''}).
        The angles and the atoms&apos; fractional positions are the parent&apos;s. A real {c.formula} would relax: its atoms would shift, its cell
        would change shape, and it might take another structure. The network does not use this picture; it sees the formula, number of
        sites, volume and crystal system only.
      </p>
    </div>
  )
}
