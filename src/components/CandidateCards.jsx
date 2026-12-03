import { useState } from 'react'
import Formula from './Formula.jsx'
import { kg, pct } from '../lib/runSummaryText.js'
import './candidatecards.css'

const NAMES = ['Cement', 'Slag', 'Fly ash', 'Water', 'Superplasticiser', 'Coarse aggregate', 'Fine aggregate']

// The ranked candidates as cards, shown instead of the wide table on a phone (the table needs about 1,260 px). Each card carries what the
// decision needs on one screen: the expected and cautious strength against the target, the embodied CO2, what the nearest tested mixes
// measured, and a View recipe action. Evidence (the full panel) and 3D are one press away.
export default function CandidateCards({ result, data, evidenceFor, stageItem, onEvidence, onStage }) {
  const [open, setOpen] = useState(() => new Set())
  const toggle = (key) => setOpen((s) => { const n = new Set(s); n.has(key) ? n.delete(key) : n.add(key); return n })
  return (
    <ol className="cand-cards" aria-label="Generated mixes, ranked by CO2, lowest first">
      {result.top.map((c, i) => {
        const key = c.mix.join('|')
        const reached = (result.cautious ? c.low : c.strength) >= result.targetMPa
        const shown = open.has(key)
        const heard = c.neighbours.map((n) => `${n.strength.toFixed(0)} MPa at ${n.age} d`).join(', ')
        return (
          <li key={key} className={stageItem === c ? 'cand-card on' : 'cand-card'}>
            <div className="cand-head"><span className="cand-rank">#{i + 1}</span> <strong>{c.name}</strong></div>
            <dl className="cand-nums">
              <div>
                <dt>Expected</dt><dd>{c.strength.toFixed(1)} <small>MPa</small></dd>
                {!result.cautious && <span className={reached ? 'flag ok' : 'flag low'}>{reached ? 'reaches target' : 'below target'}</span>}
              </div>
              <div>
                <dt>Cautious</dt><dd>{c.low.toFixed(1)} <small>MPa</small></dd>
                {result.cautious && <span className={reached ? 'flag ok' : 'flag low'}>{reached ? 'reaches target' : 'below target'}</span>}
              </div>
              <div>
                <dt>CO<sub>2</sub>e</dt><dd>{kg(c.co2)} <small>kg/m³</small></dd>
                {c.vsBaseline != null && <span className="label">{pct(c.vsBaseline)} vs best tested</span>}
              </div>
            </dl>
            <p className="cand-evid">
              <span className={c.supported ? 'flag ok' : 'flag low'}>{c.supported ? 'Neighbours passed' : 'Not backed'}</span>{' '}
              The 3 nearest tested mixes measured {heard}. This mix is untested.
            </p>
            <div className="cand-actions">
              <button type="button" className="chip" aria-expanded={shown} aria-controls={`recipe-${i}`} onClick={() => toggle(key)}>
                {shown ? 'Hide recipe' : 'View recipe'}
              </button>
              <button type="button" className="chip" aria-pressed={evidenceFor === i} aria-label={`Show the full evidence for candidate ${i + 1}`} onClick={() => onEvidence(i)}>Evidence</button>
              <button type="button" className="chip" aria-pressed={stageItem === c} aria-label={`Show candidate ${i + 1} in 3D`} onClick={() => onStage(i)}>3D</button>
            </div>
            {shown && (
              <div id={`recipe-${i}`} className="cand-recipe">
                <dl>
                  {c.mix.map((v, k) => <div key={NAMES[k]}><dt>{NAMES[k]}</dt><dd>{v} <small>kg/m³</small></dd></div>)}
                  <div><dt>Water / binder</dt><dd>{c.waterBinder.toFixed(2)}</dd></div>
                </dl>
                <Formula mix={c.mix} oxides={data.oxides} />
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
