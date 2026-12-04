import { useMemo, useState } from 'react'
import CrystalViewer from './sim/CrystalViewer.jsx'
import { BLOCK, RULE_SOURCE, VEC_BCC, VEC_FCC, alloyBlock, reportedFor, ruleLabel, siteCounts, vecOf, vecPhase, vecRuleCheck } from '../lib/alloyLattice.js'
import { NEIGHBOURS } from '../lib/alloyGen.js'
import './alloyresult.css'

// The result card of one generated alloy, at the top of the generator's output: what was asked, what the network learned from, what
// the generator proposed, the composition, the prediction and its range, the measured evidence, and a 3D block of the alloy's atoms.
// The 3D block is not a network output (the network predicts hardness only): its lattice comes from the VEC rule, checked live against
// the structures the papers reported for the tested alloys; its sizes are estimated; the caption says each of these.

const atPct = (x) => {
  const v = (x * 100).toFixed(1)
  return v.endsWith('.0') ? v.slice(0, -2) : v
}

// The 3D block and its caption. A component of its own so the block is built once per composition and lattice.
function AlloyBlock({ frac, composition, table, phase }) {
  const block = useMemo(() => alloyBlock(frac, table, phase, composition), [frac, table, phase, composition])
  return (
    <div className="alloy-block">
      <CrystalViewer cell={block} name={composition} what={`a block of ${block.sites} atoms of ${composition}, ${phase} lattice`}
        unit="this block" showLattice={false}
        source={`Positions are lattice sites of the ${phase} lattice, to scale for the estimated cell edge; which atom sits on which site is random.`} />
      <p className="fine">
        {block.sites} atoms ({block.cells}×{block.cells}×{block.cells} cells), each element given its share of the sites (within{' '}
        {block.maxErrPct.toFixed(1)} at.% of the composition) and placed at random: a random solid solution. Real alloys can order
        (B2, L1₂) or form other phases (Laves, sigma) that this picture does not show. Cell edge {block.a.toFixed(2)} Å, estimated from the
        mean metallic radius ({block.radiusPm.toFixed(1)} pm, hard spheres in contact), not measured.
      </p>
    </div>
  )
}

export default function AlloyResult({ c, rank, settings, stats, q, data, trainN, testErr, liveMae, resultRef }) {
  const vec = vecOf(c.frac, data.table)
  const rule = vecPhase(vec)
  const nb0 = c.neighbours[0]
  const reported = useMemo(() => reportedFor(c.neighbours[0].g, data.rows), [c, data])
  const parts = new Set(reported.flatMap((r) => r.micro.split('+').map((x) => x.trim())))
  // When the rule predicts both lattices, the one drawn first follows the nearest tested alloy's reported structure (BCC if it was
  // reported with BCC and without FCC), else FCC. The card is keyed by composition, so this starting value applies per candidate.
  const measuredFirst = parts.has('BCC') && !parts.has('FCC') ? 'BCC' : parts.has('FCC') && !parts.has('BCC') ? 'FCC' : null
  const [pick, setPick] = useState(measuredFirst ?? 'FCC')
  const phase = rule === 'FCC+BCC' ? pick : rule
  const check = useMemo(() => vecRuleCheck(data.rows, data.table), [data])
  // Phases in the nearest alloy's report that neither the rule nor the picture covers.
  const NAMES = { 'Sec.': 'unnamed secondary phases', L12: 'L1₂ (ordered FCC)', B2: 'B2 (ordered BCC)' }
  const uncovered = [...parts].filter((x) => !['FCC', 'BCC', 'Other', 'not reported', ''].includes(x)).map((x) => NAMES[x] ?? x)
  const els = Object.keys(c.frac).filter((el) => c.frac[el] > 0).sort()
  // The viewer hands out colours in the block's element order (alphabetical, elements with at least one atom); the bar matches it.
  const sites = BLOCK[phase].n ** 3 * BLOCK[phase].basis.length
  const counts = siteCounts(c.frac, sites).counts
  const shown = els.filter((el) => counts[el] > 0)
  const slot = (el) => shown.indexOf(el)
  const target = settings.targetHV
  const reached = target == null ? null : c.cautious >= target
  const ruleWhy = rule === 'FCC' ? `VEC ${vec.toFixed(2)} is at least ${VEC_FCC}` : rule === 'BCC' ? `VEC ${vec.toFixed(2)} is below ${VEC_BCC}`
    : `VEC ${vec.toFixed(2)} is between ${VEC_BCC} and ${VEC_FCC}, where the rule expects both lattices`
  const repText = reported.map((r) => `${r.micro}${reported.length > 1 || r.n > 1 ? ` (${r.n} ${r.n === 1 ? 'report' : 'reports'})` : ''}`).join(', ')
  const agreesWithNearest = reported.some((r) => ruleLabel(r.micro) === rule)
  const err = liveMae != null ? Math.round(liveMae) : Math.round(testErr)

  return (
    <section className="runsummary alloy-result cv-palette" ref={resultRef} tabIndex={-1} aria-labelledby="alloy-result-title">
      <h3 id="alloy-result-title">{rank === 1 ? 'Top candidate' : `Candidate ${rank}`}: an untested alloy</h3>
      <ol className="story">
        <li><b>You asked</b>{target == null ? 'as hard as possible' : `a lower edge of at least ${target} HV`}, made by {settings.proc}</li>
        <li><b>It learned from</b>{trainN.toLocaleString()} measured alloys, in this browser; it missed held-out alloys by about {err} HV</li>
        <li><b>It proposed</b>{stats.draws.toLocaleString()} new compositions in {stats.sets.used} tested element sets; {stats.kept.toLocaleString()} passed every rule</li>
        <li><b>The evidence</b>the nearest alloys someone made and measured, below</li>
      </ol>

      <p className="alloy-formula" aria-label={`Composition in atomic percent: ${els.map((el) => `${el} ${atPct(c.frac[el])}`).join(', ')}`}>
        {els.map((el) => <span key={el} style={slot(el) >= 0 ? { borderBottomColor: `var(--cv-el-${(slot(el) % 8) + 1})` } : undefined}>{el}<sub>{atPct(c.frac[el])}</sub></span>)}
        <span className="label"> at.%, never made or measured</span>
      </p>
      <div className="compbar" aria-hidden="true">
        {els.map((el) => (
          <span key={el} style={{ flexGrow: c.frac[el], background: slot(el) >= 0 ? `var(--cv-el-${(slot(el) % 8) + 1})` : 'var(--muted)' }} />
        ))}
      </div>

      <dl className="runstats">
        <div>
          <dt>Predicted hardness</dt>
          <dd>{Math.round(c.predicted)} <small>HV</small></dd>
          <span className="label">a prediction, not a test</span>
        </div>
        <div>
          <dt>Lower edge of the 90% range</dt>
          <dd>{Math.round(c.cautious)} <small>HV</small></dd>
          {reached == null ? <span className="label">±{Math.round(q)} HV; no target set</span>
            : <span className={reached ? 'flag ok' : 'flag low'}>{reached ? `reaches ${target} HV` : `below ${target} HV`}</span>}
        </div>
        <div>
          <dt>Nearest tested alloy</dt>
          <dd>{Math.round(c.nearest.hv)} <small>HV measured</small></dd>
          <span className="label">{c.nearest.formula}, {c.nearest.proc}{c.nearest.n > 1 ? `, mean of ${c.nearest.n}` : ''}; {Math.round(c.distance * 50)}% of the atoms would have to change</span>
        </div>
        <div>
          <dt>Measured neighbours</dt>
          <dd>{c.neighboursReached == null ? '—' : `${c.neighboursReached} of ${NEIGHBOURS}`}</dd>
          <span className="label">{target == null ? 'no target to compare with' : `of the ${NEIGHBOURS} nearest tested compositions reached ${target} HV`}</span>
        </div>
      </dl>

      <div className="alloy-structure">
        <div className="alloy-structure-text">
          <h4>What it would look like</h4>
          <p><b>Lattice drawn: {phase === 'FCC' ? 'face-centred cubic (FCC)' : 'body-centred cubic (BCC)'}.</b>{' '}
            From the VEC rule, an empirical rule ({RULE_SOURCE}), not from our network: {ruleWhy}.
            {rule === 'FCC+BCC' && (measuredFirst ? ` Shown first: the ${measuredFirst} part, because the nearest tested alloy was reported with ${measuredFirst}.` : ' Neither part is preferred; FCC is shown first.')}</p>
          {rule === 'FCC+BCC' && (
            <div className="nnrow" role="group" aria-label="Lattice to draw">
              {['FCC', 'BCC'].map((p) => (
                <button key={p} type="button" className="chip" aria-pressed={pick === p} onClick={() => setPick(p)}>Draw the {p} part</button>
              ))}
            </div>
          )}
          <p>The paper on the nearest tested alloy ({nb0.formula}) reported: <b>{repText}</b>
            {reported.some((r) => ruleLabel(r.micro)) ? (agreesWithNearest ? ', which matches the rule here.' : ', which differs from the rule here.') : '.'}
            {uncovered.length > 0 && ` That includes ${uncovered.join(' and ')}, which neither the rule nor this picture covers.`}</p>
          <p className="lab-detail">
            Checked against the tested alloys: of the {check.n} distinct compositions whose papers reported FCC, BCC or FCC+BCC, the rule names
            the reported structure for {check.agree} ({Math.round(check.share * 100)}%){check.crossed === 0
              ? '; it never called a reported FCC alloy BCC, or the reverse. Its misses are single-phase alloys it calls two-phase, and the reverse.'
              : `; ${check.crossed} times it called a reported FCC alloy BCC, or the reverse.`}
          </p>
        </div>
        <AlloyBlock frac={c.frac} composition={c.composition} table={data.table} phase={phase} />
      </div>
    </section>
  )
}
