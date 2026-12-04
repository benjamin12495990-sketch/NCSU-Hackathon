import { useEffect, useMemo, useRef, useState } from 'react'
import { SYSTEMS, TOXIC, backtest, estimate, generate, outside, readCompounds, relatives, trainingRange } from '../lib/insulatorDesign.js'
import { useMode } from '../lib/mode.js'
import './runsummary.css'
import './alloyresult.css'
import './insulatorgen.css'

// "Design new compounds" on the insulator page. It swaps one element of a known compound for another element of the same group, keeps
// the crystal's number of sites and crystal system, guesses the cell volume, and estimates the dielectric constant from the parent's
// calculated value and the change the network trained on this page predicts (src/lib/insulatorDesign.js). Before it shows a
// candidate it checks the whole chain against the Materials Project calculations of the candidates it proposes (never trained on),
// and says plainly how that went. Every number comes from compounds.json, nn_data.json, family.json or the network trained here.

const ROWS = 10
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const eps = (log) => 10 ** log
const fmt = (v) => (v >= 10 ? v.toFixed(1) : v.toFixed(2))
const factor = (logErr) => (10 ** logErr).toFixed(2)
const GOALS = {
  high: { label: 'High dielectric constant', use: 'capacitors, gate insulators', edge: 'Lower edge', min: 3, max: 60, step: 1, start: 10 },
  low: { label: 'Low dielectric constant', use: 'insulation between chip wiring', edge: 'Upper edge', min: 2, max: 10, step: 0.5, start: 4 },
}

// One switch-plus-slider row, the markup of the concrete form and the alloy generator.
function Row({ name, on, onToggle, min, max, step, value, onValue, text, offText }) {
  return (
    <div className={on ? 'req' : 'req off'}>
      <label className="switch"><input type="checkbox" checked={on} onChange={(e) => onToggle(e.target.checked)} /> {name}</label>
      {onValue ? <input type="range" aria-label={name} min={min} max={max} step={step} value={value} disabled={!on} onChange={(e) => onValue(Number(e.target.value))} /> : <span />}
      <span className="reqvalue">{on ? text : offText}</span>
    </div>
  )
}

function ModeFold({ present, label, children }) {
  return present ? <details className="modefold"><summary>{label}</summary>{children}</details> : children
}

// A formula with subscripts, in its reduced form; the swapped-in element marked.
function Formula({ counts, mark }) {
  const ints = Object.values(counts).map((v) => Math.round(v))
  const g = ints.reduce(function gcd(a, b) { return b ? gcd(b, a % b) : a })
  return Object.entries(counts).map(([el, n]) => (
    <span key={el} className={el === mark ? 'ig-el ig-swap' : 'ig-el'}>{el}{Math.round(n) / g !== 1 && <sub>{Math.round(n) / g}</sub>}</span>
  ))
}

// Why nothing was kept, from the run's own counts.
function nothingKept(r) {
  const s = r.settings, ex = r.excluded
  if (r.passedFilters === 0) {
    return `Every candidate was ruled out before the target: ${ex.outOfRange} leave the training range, ${ex.toxic} contain a toxic element` +
      `${s.safe ? ' (switch shown above)' : ''}, ${ex.gap} have a parent with a calculated band gap below ${s.gap} eV.`
  }
  const best = r.bestEdge
  return s.goal === 'high'
    ? `No candidate has a lower edge of ${s.target} or more; the best lower edge is ${fmt(best)} (estimate ÷ ${factor(r.q)}). Lower the target to ${Math.floor(best)} or less to see candidates.`
    : `No candidate has an upper edge of ${s.target} or less; the best upper edge is ${fmt(best)} (estimate × ${factor(r.q)}). Raise the target to ${Math.ceil(best * 2) / 2} or more to see candidates.`
}

function InsulatorResult({ k, rank, r, rows, trainN, liveMae, resultRef }) {
  const { c } = k
  const s = r.settings
  const lo = eps(k.est - r.q), hi = eps(k.est + r.q)
  const reached = s.target == null ? null : s.goal === 'high' ? lo >= s.target : hi <= s.target
  const rel = relatives(c, rows)
  const netChange = eps(k.net - k.netParent)
  const sys = SYSTEMS[c.system][0]
  const volPct = Math.round((c.scale - 1) * 100)
  return (
    <section className="runsummary alloy-result ig-result" ref={resultRef} tabIndex={-1} aria-labelledby="ig-result-title">
      <h3 id="ig-result-title">{rank === 1 ? 'Top candidate' : `Candidate ${rank}`}: a compound not in the training data</h3>
      <ol className="story">
        <li><b>You asked</b>{GOALS[s.goal].label.toLowerCase()}{s.target == null ? '' : `, ${GOALS[s.goal].edge.toLowerCase()} ${s.goal === 'high' ? 'at least' : 'at most'} ${s.target}`}{s.gap != null ? `, parent band gap at least ${s.gap} eV` : ''}</li>
        <li><b>It learned from</b>{trainN.toLocaleString()} DFT-calculated compounds, in this browser{liveMae != null ? `; it missed held-out ones by a factor of about ${factor(liveMae)}` : ''}</li>
        <li><b>It proposed</b>{r.stats.swapsTried.toLocaleString()} one-element swaps of {r.stats.parents.toLocaleString()} known compounds; {r.kept.toLocaleString()} passed every rule</li>
        <li><b>The evidence</b>the parent compound and its relatives below, then a check against {r.bt.n} Materials Project calculations</li>
      </ol>

      <p className="alloy-formula ig-formula" aria-label={`${c.formula}: ${c.from} in ${c.parent.formula} replaced by ${c.to}`}>
        <Formula counts={c.counts} mark={c.to} />
        <span className="label"> {c.to} in place of {c.from} in {c.parent.formula}; never calculated here, made or measured</span>
      </p>

      <dl className="runstats">
        <div>
          <dt>Estimated dielectric constant</dt>
          <dd>{fmt(eps(k.est))}</dd>
          <span className="label">an estimate, not a calculation</span>
        </div>
        <div>
          <dt>90% range</dt>
          <dd>{fmt(lo)}–{fmt(hi)}</dd>
          {reached == null ? <span className="label">×/÷ {factor(r.q)}; no target set</span>
            : <span className={reached ? 'flag ok' : 'flag low'}>{reached ? `${s.goal === 'high' ? 'lower' : 'upper'} edge reaches ${s.target}` : `misses ${s.target}`}</span>}
        </div>
        <div>
          <dt>Parent compound</dt>
          <dd>{fmt(eps(c.parent.y))} <small>calculated</small></dd>
          <span className="label">{c.parent.formula}, {c.parent.id}, band gap {c.parent.bandGap.toFixed(2)} eV (calculated)</span>
        </div>
        <div>
          <dt>Crystal kept</dt>
          <dd>{c.nsites} <small>sites, {sys}</small></dd>
          <span className="label">cell volume guessed {volPct >= 0 ? '+' : '−'}{Math.abs(volPct)}% from the parent&apos;s {c.parent.volume.toFixed(0)} Å³</span>
        </div>
      </dl>

      <div className="ig-why">
        <h4>How the estimate is made</h4>
        <p>
          The parent, {c.parent.formula}, has a calculated value of <b>{fmt(eps(c.parent.y))}</b>. The network trained on this page rates the
          candidate {fmt(eps(k.net))} and the parent {fmt(eps(k.netParent))}: a change of <b>×{netChange.toFixed(2)}</b>. The estimate is the parent&apos;s
          calculated value times that change: {fmt(eps(c.parent.y))} × {netChange.toFixed(2)} = <b>{fmt(eps(k.est))}</b>.
          {c.otherParents > 0 && ` ${c.otherParents} other known ${c.otherParents === 1 ? 'compound leads' : 'compounds lead'} to the same formula and crystal type; the one whose volume needs the smallest change is used.`}
        </p>
        {rel.length > 0 && (
          <>
            <p className="ig-rel-head">Compounds in the data with the same crystal type ({sys}, {c.nsites} sites, same pattern of atoms), calculated:</p>
            <ul className="ig-rel">
              {rel.map(({ r: x }) => (
                <li key={x.id}><b>{x.formula}</b> {fmt(eps(x.y))} <span className="label">{x.id}, band gap {x.bandGap.toFixed(2)} eV{x.test ? ', held out of training' : ''}</span></li>
              ))}
            </ul>
          </>
        )}
        <p className="ig-caveat">
          <b>Not checked:</b> whether {c.formula} is stable or would form this crystal at all (a swap can change the structure); its band
          gap (only the parent&apos;s is known, and a heavier element usually narrows it); its real cell volume (the guess was off by a median{' '}
          {Math.round(r.bt.medianVolErr * 100)}% on the compounds Materials Project calculated). It may already be a known compound in another
          database or structure. Every value here is a DFT calculation or an estimate of one, not a lab measurement.
        </p>
        <p className="ig-next">
          <b>To test it:</b> look {c.formula} up in Materials Project or ICSD first; if it is not there, relax {c.parent.formula}&apos;s structure
          ({c.parent.id}) with {c.to} on the {c.from} sites and run a DFPT dielectric calculation, which is how every value in the data was made.
        </p>
      </div>
    </section>
  )
}

export default function InsulatorGenerator({ fam, nnData, net, status, whenTrained, liveMae }) {
  const [doc, setDoc] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [goal, setGoal] = useState('high')
  const [target, setTarget] = useState({ on: true, value: GOALS.high.start })
  const [gap, setGap] = useState({ on: true, value: 3 })
  const [safe, setSafe] = useState(true)
  const [waiting, setWaiting] = useState(false)
  const [result, setResult] = useState(null)
  const [sel, setSel] = useState(null)
  const resultRef = useRef(null)
  const present = useMode() === 'present'

  useEffect(() => {
    const ctl = new AbortController()
    fetch(`${import.meta.env.BASE_URL}model/insulators/compounds.json`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`compounds.json: HTTP ${r.status}`))))
      .then(setDoc)
      .catch((e) => { if (e.name !== 'AbortError') setLoadError(e.message) })
    return () => ctl.abort()
  }, [])
  const data = useMemo(() => (doc ? readCompounds(doc) : null), [doc])
  const gen = useMemo(() => (data ? generate(data) : null), [data])
  const range = useMemo(() => trainingRange(nnData.train.X), [nnData])

  const ready = net != null && status === 'done'
  const settingsNow = () => ({ goal, target: target.on ? target.value : null, gap: gap.on ? gap.value : null, safe })

  const run = (settings, model) => {
    const predict = (x) => model.predict(x)
    const inRange = (c) => outside(c.x, range).length === 0
    const bt = backtest(gen.checks.filter(inRange), predict)
    // Never narrower than the page's own interval for real compounds.
    const q = Math.max(bt.q, fam.interval.q)
    const excluded = { outOfRange: 0, toxic: 0, gap: 0, target: 0 }
    const pass = []
    let passedFilters = 0, bestEdge = null
    for (const c of gen.candidates) {
      if (!inRange(c)) { excluded.outOfRange++; continue }
      if (settings.safe && Object.keys(c.counts).some((el) => TOXIC.includes(el))) { excluded.toxic++; continue }
      if (settings.gap != null && c.parent.bandGap < settings.gap) { excluded.gap++; continue }
      passedFilters++
      const est = estimate(c, predict)
      const edge = settings.goal === 'high' ? eps(est - q) : eps(est + q)
      bestEdge = bestEdge == null ? edge : settings.goal === 'high' ? Math.max(bestEdge, edge) : Math.min(bestEdge, edge)
      if (settings.target != null && (settings.goal === 'high' ? edge < settings.target : edge > settings.target)) { excluded.target++; continue }
      pass.push({ c, est, net: predict(c.x), netParent: predict(c.parent.x) })
    }
    pass.sort((a, b) => (settings.goal === 'high' ? b.est - a.est : a.est - b.est))
    setResult({ model, settings, bt, q, excluded, passedFilters, bestEdge, kept: pass.length, list: pass.slice(0, ROWS), stats: gen.stats, checksOut: gen.checks.length - bt.n })
    setSel(null)
  }

  const press = () => {
    const settings = settingsNow()
    if (ready) return run(settings, net)
    setWaiting(true)
    whenTrained((model) => { setWaiting(false); run(settings, model) })
  }

  const head = <><h2>Design new compounds</h2><span className="flag low">Estimates only: none of these has been calculated, made or measured</span></>
  if (loadError) return <section className="card fam-section">{head}<p className="error">The designer&apos;s file did not load: {loadError}</p></section>
  if (!gen) return <section className="card fam-section">{head}<p className="note">Loading the known compounds…</p></section>

  const shown = result && result.model === net ? result : null
  const list = shown?.list ?? []
  const selAt = Math.max(0, list.findIndex((k) => k.c.id === sel))
  const selK = list[selAt] ?? null
  const G = GOALS[goal]
  const busyText = status === 'training' ? 'Training the network first…' : status === 'measuring' ? 'Measuring its uncertainty first…' : 'Designing…'
  const select = (id) => {
    setSel(id)
    const el = resultRef.current
    if (!el) return
    const top = el.getBoundingClientRect().top
    if (top < 60 || top > window.innerHeight * 0.6) window.scrollTo({ top: top + window.scrollY - 68, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }
  const bt = shown?.bt

  return (
    <section className="card fam-section fam-gen ig" id="design-compounds">
      {head}
      <p className="note lab-detail">
        The designer takes each of the {gen.stats.parents.toLocaleString()} known ionic compounds (charges balanced with common oxidation states,
        no hydrogen) and swaps one element for another of the same periodic-table group that commonly takes the same charge (Zr⁴⁺ for Ti⁴⁺,
        S²⁻ for O²⁻, Sr²⁺ for Ba²⁺), keeping the element that was the anion the anion. It keeps the
        parent&apos;s crystal (number of sites and crystal system) and guesses the new cell volume from atomic radii. It drops anything already
        in the data, anything whose inputs leave the network&apos;s training range, and keeps one entry per formula and crystal type. Its
        estimate is the parent&apos;s calculated value times the change the network predicts from parent to candidate. Before ranking, it
        checks the whole chain against the candidates Materials Project has already calculated.
      </p>

      <div className="reqs fam-reqs">
        <div className="req">
          <label className="switch" htmlFor="ig-goal">Goal</label>
          <select id="ig-goal" value={goal} onChange={(e) => { setGoal(e.target.value); setTarget({ on: target.on, value: GOALS[e.target.value].start }) }}>
            {Object.entries(GOALS).map(([k, g]) => <option key={k} value={k}>{g.label}</option>)}
          </select>
          <span className="reqvalue">For {G.use}</span>
        </div>
        <Row name="Target" on={target.on} onToggle={(on) => setTarget({ ...target, on })} min={G.min} max={G.max} step={G.step} value={target.value}
          onValue={(value) => setTarget({ ...target, value })}
          text={`${G.edge} of the 90% range ${goal === 'high' ? 'at least' : 'at most'} ${target.value}`} offText={goal === 'high' ? 'Off: as high as possible' : 'Off: as low as possible'} />
        <Row name="Parent band gap" on={gap.on} onToggle={(on) => setGap({ ...gap, on })} min={0} max={6} step={0.5} value={gap.value}
          onValue={(value) => setGap({ ...gap, value })}
          text={`The parent's calculated band gap is at least ${gap.value} eV (the candidate's own gap is not predicted)`} offText="Off: any parent, including metals and narrow-gap compounds" />
        <Row name="Leave out toxic elements" on={safe} onToggle={setSafe} text={`No ${TOXIC.join(', ')}`} offText="Off: any element in the table" />
      </div>

      <div className="nnrow">
        <button type="button" className="chip nnbtn" onClick={press} disabled={waiting}>{waiting ? busyText : 'Design new compounds'}</button>
        <span className="note small">
          {ready ? 'Uses the network trained on this page.' : 'The network on this page is not trained yet: the button trains it first (a few seconds), then designs.'}
        </span>
      </div>

      {shown && list.length > 0 && (
        <InsulatorResult key={selK.c.id} k={selK} rank={selAt + 1} r={shown} rows={data.rows} trainN={nnData.train.y.length} liveMae={liveMae} resultRef={resultRef} />
      )}

      {shown && (
        <div className="ig-check" aria-labelledby="ig-check-title">
          <h3 id="ig-check-title">How far to trust it: {bt.n} candidates Materials Project has calculated</h3>
          <p>
            Materials Project has calculated {bt.n} of the compounds this designer proposes (read {data.mpRead}, never used for training
            {shown.checksOut ? `; ${shown.checksOut} more leave the training range and are not counted` : ''}). On those, the estimate missed by a
            median factor of <b>{factor(bt.medianErr)}</b>. Simply copying the parent&apos;s calculated value missed by <b>{factor(bt.medianParentErr)}</b>,
            and the network&apos;s own value for the candidate by {factor(bt.medianNetErr)}. The estimate was closer than the parent&apos;s value for{' '}
            {bt.closerThanParent} of {bt.n}. Where the calculated value moved by more than 26% from the parent, the estimate had the direction
            right {bt.direction.estimate} of {bt.direction.moved} times; the plain rule &quot;a heavier element raises it&quot; had it right{' '}
            {bt.direction.heavier} times.
          </p>
          <p className="ig-verdict">
            {bt.medianErr <= bt.medianParentErr * 0.9
              ? 'The network improves on the parent compound here.'
              : 'So the network adds little beyond the parent compound for these swaps: treat each estimate as roughly "about the parent\'s value", with the range below. What the designer adds is new, untested formulas that keep a known crystal, ranked with an honest range.'}
            {' '}The 90% range, ×/÷ {factor(shown.q)}, is set from these {bt.n} errors{shown.q > bt.q ? ' (raised to the page\'s own interval for real compounds)' : ''}; it may be too
            narrow for candidates that do not exist, since Materials Project mostly calculates compounds that do.
          </p>
          <ModeFold present={present} label={`The ${Math.min(8, bt.n)} checks with the highest estimates (table)`}>
            <div className="tablewrap">
              <table className="compact">
                <thead><tr><th>Compound</th><th>From</th><th className="num">Estimate</th><th className="num">Materials Project, calculated</th><th className="num">Parent, calculated</th></tr></thead>
                <tbody>
                  {[...bt.items].sort((a, b) => b.est - a.est).slice(0, 8).map((i) => (
                    <tr key={i.c.id}>
                      <td>{i.c.formula} <span className="label">{i.c.mp[0].id}</span></td>
                      <td>{i.c.parent.formula} <span className="label">{i.c.from}→{i.c.to}</span></td>
                      <td className="num">{fmt(eps(i.est))}</td><td className="num strong">{fmt(eps(i.truth))}</td><td className="num">{fmt(eps(i.c.parent.y))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ModeFold>
        </div>
      )}


      {shown && (
        <>
          <p className="note lab-detail">
            From {shown.stats.parents.toLocaleString()} parents ({shown.stats.excluded.unbalanced} compounds whose charges do not balance with common
            oxidation states, mostly metals, and {shown.stats.excluded.hydrogen} with hydrogen were skipped) the designer tried{' '}
            {shown.stats.swapsTried.toLocaleString()} swaps: {shown.stats.excluded.alreadyThere} put in an element already there,{' '}
            {shown.stats.excluded.chargeChanged} need a charge the new element does not commonly take, {shown.stats.excluded.roleChanged} would change which element is the
            anion, {shown.stats.excluded.notNew} give a formula already in the data, {shown.stats.excluded.duplicate} repeat a formula and crystal type
            reached from another parent. Of the {gen.candidates.length.toLocaleString()} new
            ones Materials Project has not calculated: {shown.excluded.outOfRange} leave the training range, {shown.excluded.toxic} contain a toxic element,{' '}
            {shown.excluded.gap} have a parent band gap below the setting, {shown.excluded.target} miss the target. <strong>Kept {shown.kept}</strong>
            {shown.kept > list.length ? `; the top ${list.length} are shown` : ''}, ranked by the estimate.
          </p>
          {list.length === 0 ? (
            <p className="note"><strong>Nothing to show.</strong> {nothingKept(shown)}</p>
          ) : (
            <ModeFold present={present} label={`All ${list.length} candidates shown (table)`}>
              <div className="tablewrap">
                <table className="compact">
                  <thead>
                    <tr><th className="num">Rank</th><th>Candidate</th><th>From (calculated)</th><th className="num">Estimate</th><th className="num">90% range</th><th className="num">Parent band gap (eV)</th></tr>
                  </thead>
                  <tbody>
                    {list.map((k, i) => (
                      <tr key={k.c.id} className={k === selK ? 'on' : undefined}>
                        <td className="num">{i + 1}</td>
                        <td>
                          <strong>{k.c.formula}</strong>{' '}
                          <button type="button" className="chip" aria-pressed={k === selK} aria-label={`Details of ${k.c.formula}`} onClick={() => select(k.c.id)}>Details</button>
                          <span className="label">{SYSTEMS[k.c.system][0]}, {k.c.nsites} sites; not in the data or Materials Project&apos;s dielectric calculations</span>
                        </td>
                        <td>{k.c.parent.formula} {fmt(eps(k.c.parent.y))} <span className="label">{k.c.from}→{k.c.to}, {k.c.parent.id}</span></td>
                        <td className="num strong">{fmt(eps(k.est))}</td>
                        <td className="num">{fmt(eps(k.est - shown.q))}–{fmt(eps(k.est + shown.q))}</td>
                        <td className="num">{k.c.parent.bandGap.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ModeFold>
          )}
          {shown.settings.goal === 'low' && (
            <p className="note small">
              The lowest values come mostly from molecular crystals (CO₂, SiF₄ and their relatives are gases at room temperature as pure
              compounds); the designer cannot tell a molecular crystal from a solid network like SiO₂.
            </p>
          )}
        </>
      )}
    </section>
  )
}
