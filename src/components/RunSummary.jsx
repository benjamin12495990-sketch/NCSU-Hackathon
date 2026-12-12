// The compact result of a concrete design run, shown directly under the form: the target, the top candidate's expected and cautious
// strength, and its embodied CO2 against the best tested mixes. Everything else (the 3D stage, the ranked table, the evidence) comes
// below it. The summary takes focus when a run finishes, and a polite live region says in words that it did.
import './runsummary.css'
import { kg, pct } from '../lib/runSummaryText.js'
import { FREEZE_AIR } from '../lib/otherSplits.js'

export default function RunSummary({ result, summaryRef, announce, label, changes = [], children }) {
  if (!result) return null
  const best = result.top?.[0]
  const bar = result.cautious ? 'cautious estimate' : 'expected strength'
  const reached = best && (result.cautious ? best.low : best.strength) >= result.targetMPa
  const raised = result.targetMPa > result.asked
  return (
    <section className="runsummary" id="run-summary" ref={summaryRef} tabIndex={-1} aria-labelledby="run-summary-title">
      <p className="sr" role="status" aria-live="polite">{announce}</p>
      <h2 id="run-summary-title">Result for {result.targetMPa} MPa at {result.ageDays} days</h2>
      {changes.length > 0 && (
        <p className="warn" role="status">
          Out of date: you changed {changes.join(', ')} since this was made. {label}. Press Design mixes to make a new list.
        </p>
      )}
      {result.req?.freeze?.on && <p className="warn">{FREEZE_AIR}</p>}
      {best ? (
        <>
          <dl className="runstats">
            <div>
              <dt>Target</dt>
              <dd>{result.targetMPa} <small>MPa at {result.ageDays} days</small></dd>
              <span className="label">{raised ? `raised from ${result.asked} by your environment; ` : ''}the {bar} must reach it</span>
            </div>
            <div>
              <dt>Top candidate, expected</dt>
              <dd>{best.strength.toFixed(1)} <small>MPa</small></dd>
              <span className="label">a prediction, not a test</span>
            </div>
            <div>
              <dt>Cautious estimate</dt>
              <dd>{best.low.toFixed(1)} <small>MPa</small></dd>
              <span className={reached ? 'flag ok' : 'flag low'}>{reached ? 'reaches the target' : 'below the target'}</span>
            </div>
            <div>
              <dt>Embodied CO<sub>2</sub></dt>
              <dd>{kg(best.co2)} <small>kg CO<sub>2</sub>e per m³</small></dd>
              <span className="label">
                {result.baseline ? `${pct(best.vsBaseline)} against the best tested mix (${kg(result.baseline.co2)})` : 'no tested mix reaches the target to compare with'}
                {result.cementOnly ? `; ${pct(best.co2 / result.cementOnly.co2 - 1)} against the best cement-only one` : ''}
              </span>
            </div>
          </dl>
          <p className="note small">
            <button type="button" className="linklike" onClick={() => document.getElementById('candidates')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              {result.top.length} new {result.top.length === 1 ? 'candidate' : 'candidates'}
            </button> below, lowest CO<sub>2</sub> first. {result.stats.meetTarget.toLocaleString()} of the mixes
            made reach the target on the {bar}; none has been tested.
          </p>
        </>
      ) : (
        <p className="note">
          No new mix has a {bar} of {result.targetMPa} MPa at {result.ageDays} days
          {result.stats.hiddenUnsupported > 0 && ` and enough nearby lab results to back it (${result.stats.hiddenUnsupported} were hidden for that reason)`}.
          Lower the target, allow more curing time, or change the options above.
          {raised && ' Your environment set this strength, so relaxing a requirement will help more than lowering the target.'}
          {result.baseline && ` The best tested mix that reaches it emits ${kg(result.baseline.co2)} kg CO₂e per m³.`}
        </p>
      )}
      {children}
    </section>
  )
}
