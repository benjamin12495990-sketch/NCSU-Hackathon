import { useEffect, useMemo, useRef, useState } from 'react'
import { designContext, generateAsync, pairsFor, bracketCheck, TIERS, STEP, NOT_NEW, FAR_PCT, DIRECTIONS, kelvin, both, molPct, requestWords } from '../lib/polymerDesign.js'
import PolymerResult from './PolymerResult.jsx'
import { useMode } from '../lib/mode.js'

// "Design new copolymers" on the polymer page. It proposes pairs of measured monomers and ratios that are not in the data
// (src/lib/polymerDesign.js), predicts their Tg with the network trained on this page, and shows the nearest measured copolymers
// and the measured homopolymer Tg values as the evidence. Every number comes from monomers.json, nn_data.json, family.json, the
// network trained here, or the generator's own counts; none is typed here.

const ROWS = 10 // table rows shown
const SLICE_MS = 40 // give the browser a turn after this long
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// In presentation mode a long block is folded under a summary line (same content, one press away); in lab mode it is shown as it is.
function ModeFold({ present, label, children }) {
  return present ? <details className="modefold"><summary>{label}</summary>{children}</details> : children
}

// What the scope runs over, in words, with the counts of this data.
function scopeWords(scope, counts) {
  if (scope === 'measured') return `New ratios of the ${counts.measured} measured pairs`
  if (scope === 'copolymer') return `Also new pairs of the ${counts.copoMonomers} monomers measured in copolymers (${counts.tier2} more pairs)`
  return `Also every other pair of the ${counts.monomers} measured monomers (${counts.tier3.toLocaleString()} more pairs, most outside the training range)`
}

// Why nothing was kept, in plain words, from the generator's own counts.
function nothingKept(stats, q) {
  const r = stats.rules
  const lo = stats.predRange?.[0], hi = stats.predRange?.[1]
  if (stats.scored === 0) return 'Every ratio drawn was either not new or had an input outside the training range, so the network made no usable prediction.'
  const range = `New, in-range ratios were predicted between ${kelvin(lo)} and ${kelvin(hi)}.`
  if (r.direction === 'atLeast') {
    return `${range} With the 90% range of ±${Math.round(q)} K, the highest lower edge any of them reaches is ${kelvin(hi - q)}, short of ` +
      `${kelvin(r.target)}. Lower the target to ${Math.floor((hi - q) / 5) * 5} K or less${r.scope !== 'all' ? ', or widen the pairs it may use' : ''}.`
  }
  if (r.direction === 'atMost') {
    return `${range} With the 90% range of ±${Math.round(q)} K, the lowest upper edge any of them reaches is ${kelvin(lo + q)}, above ` +
      `${kelvin(r.target)}. Raise the target to ${Math.ceil((lo + q) / 5) * 5} K or more${r.scope !== 'all' ? ', or widen the pairs it may use' : ''}.`
  }
  return `${range} None has ${kelvin(r.target)} inside its 90% range (±${Math.round(q)} K). Choose a target between ${kelvin(lo - q)} and ${kelvin(hi + q)}.`
}

export default function PolymerGenerator({ fam, nnData, net, band, status, whenTrained, folds }) {
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [target, setTarget] = useState(330)
  const [direction, setDirection] = useState('near')
  const [scope, setScope] = useState('copolymer')
  const [waiting, setWaiting] = useState(false)
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState(null) // { net, res, settings, q, qSource }
  const [sel, setSel] = useState(null) // key of the candidate on the result card; null shows the top one
  const alive = useRef(true)
  const resultRef = useRef(null)
  const present = useMode() === 'present'

  useEffect(() => {
    alive.current = true
    const ctl = new AbortController()
    fetch(`${import.meta.env.BASE_URL}model/polymers/monomers.json`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`monomers.json: HTTP ${r.status}`))))
      .then(setData)
      .catch((e) => { if (e.name !== 'AbortError') setLoadError(e.message) })
    return () => { alive.current = false; ctl.abort() }
  }, [])

  const ctx = useMemo(() => (data ? designContext(data, nnData) : null), [data, nnData])
  // Counts of this data for the scope menu and the caveats.
  const counts = useMemo(() => {
    if (!ctx) return null
    const all = pairsFor(ctx, 'all')
    const tier = (t) => all.filter((p) => p.tier === t).length
    return { monomers: ctx.monomers.length, copoMonomers: ctx.copolymerMonomers.size, copoRows: ctx.copo.length,
      measured: tier(1), tier2: tier(2), tier3: tier(3), copoNames: [...ctx.copolymerMonomers].sort((p, r) => p - r).map((m) => ctx.monomers[m].name) }
  }, [ctx])
  const copoErr = fam.subsets?.find((t) => t.name === 'True copolymers') ?? null
  const homoErr = fam.subsets?.find((t) => t.name === 'Homopolymers') ?? null
  const bracket = useMemo(() => (ctx && copoErr ? bracketCheck(ctx, copoErr.network) : null), [ctx, copoErr])

  // The network on this page against the held-out rows that are true copolymers, and against the Fox equation alone on those that
  // have a Fox estimate (one split; reported, never used to choose anything).
  const live = useMemo(() => {
    if (!net || status !== 'done') return null
    const T = nnData.test, f = nnData.features
    const mix = f.indexOf('mix_4x(1-x)'), foxOn = f.indexOf('fox_available'), fox = f.indexOf('fox_tg_from_train')
    const copo = T.X.map((x, i) => i).filter((i) => T.X[i][mix] > 0)
    const withFox = copo.filter((i) => T.X[i][foxOn] === 1)
    const err = (idx, p) => idx.reduce((s, i) => s + Math.abs(p(i) - T.y[i]), 0) / idx.length
    const pred = T.X.map((x) => net.predict(x))
    return { n: copo.length, mae: err(copo, (i) => pred[i]), nFox: withFox.length, maeNetFox: err(withFox, (i) => pred[i]), maeFox: err(withFox, (i) => T.X[i][fox]),
      inside: (qq) => copo.filter((i) => Math.abs(pred[i] - T.y[i]) <= qq).length }
  }, [net, status, nnData])

  const ready = net != null && status === 'done'
  const intervalFor = (b) => (b
    ? { q: b.q, qSource: `estimated live in this browser (${folds} extra networks on parts of the training rows)` }
    : { q: fam.interval.q, qSource: 'from the results file (measured in Node with the Fox inputs recomputed for every fold)' })
  const { q, qSource } = intervalFor(band)

  const run = async (settings, model, b) => {
    const iv = intervalFor(b)
    setRunning(true)
    const res = await generateAsync(ctx, settings, (row) => model.predict(row), iv.q, { sliceMs: SLICE_MS })
    if (!alive.current) return
    setResult({ net: model, res, settings, ...iv })
    setSel(null)
    setRunning(false)
  }

  // Pressed before the network was trained: the page's own train flow runs first, then the generator with the settings at the press.
  const press = () => {
    const settings = { target, direction, scope, limit: ROWS, outsideTol: copoErr?.network ?? null }
    if (ready) return run(settings, net, band)
    setWaiting(true)
    whenTrained((model, b) => { setWaiting(false); run(settings, model, b) })
  }

  const title = <h2>Design new copolymers</h2>
  if (loadError) return <section className="card fam-section">{title}<p className="error">The monomer file did not load: {loadError}</p></section>
  if (!ctx || !counts) return <section className="card fam-section">{title}<p className="note">Loading the measured monomers…</p></section>

  const shown = result && result.net === net ? result : null
  const stats = shown?.res.stats
  const list = shown?.res.candidates ?? []
  const selAt = Math.max(0, list.findIndex((c) => c.key === sel))
  const selC = list[selAt] ?? null
  const busyText = status === 'training' ? 'Training the network first…' : status === 'measuring' ? 'Measuring its uncertainty first…'
    : scope === 'all' ? `Scoring ${(counts.measured + counts.tier2 + counts.tier3).toLocaleString()} pairs…` : 'Designing…'
  const ex = stats?.excluded
  const select = (key) => {
    setSel(key)
    const el = resultRef.current
    if (!el) return
    const top = el.getBoundingClientRect().top
    if (top < 60 || top > window.innerHeight * 0.6) window.scrollTo({ top: top + window.scrollY - 68, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }
  const flagWords = (c) => [
    c.far && 'far from the copolymers it trained on',
    c.outside && 'predicted outside both homopolymer Tg values',
    c.unseen.length > 0 && `${c.unseen.map((m) => ctx.monomers[m].name).join(' and ')} in no training row`,
  ].filter(Boolean)

  const rules = (
    <ol className="poly-rules">
      <li><b>Monomers.</b> Both monomers occur in the data ({counts.monomers} measured repeat units). A monomer paired with itself is a
        homopolymer and is never proposed.</li>
      <li><b>Ratios.</b> {Math.round(STEP * 100)} to {100 - Math.round(STEP * 100)} mol% of the first monomer, in steps of {Math.round(STEP * 100)} mol%.
        Composition is taken as mole percent, as the model assumes (the source file does not say).</li>
      <li><b>New.</b> A pair that was never measured is new at every ratio. For a measured pair, a ratio counts as new only if it is at
        least {Math.round(NOT_NEW * 100)} mol% away from every measured ratio of that pair (training or held-out rows).</li>
      <li><b>Inside the training range.</b> Each of the {nnData.features.length} inputs must lie between the smallest and largest value in
        the {nnData.train.y.length} training rows, and the prediction inside the training Tg range ({kelvin(ctx.tgRange[0])} to {kelvin(ctx.tgRange[1])}).
        Anything else is dropped and counted, not shown.</li>
      <li><b>Target.</b> At least: the lower edge (prediction − {Math.round(q)} K) must reach the target. At most: the upper edge
        (prediction + {Math.round(q)} K) must stay at or below it. Near: the target must lie inside the 90% range.</li>
      <li><b>Ranking.</b> Each pair is shown once, at its best ratio. Candidates without a flag come first. Among them, tier 3 pairs come
        after tiers 1 and 2: the 90% range has the same width for all, but a tier 3 pair has a monomer the network never saw in any
        copolymer. Then the highest lower edge (at least), the lowest upper edge (at most) or the prediction closest to the target
        (near), in whole kelvin; then the tier; then closeness to the copolymers the network trained on.</li>
      <li><b>Flags.</b> &ldquo;Unseen&rdquo;: a monomer occurs only in held-out rows, so the network never trained on it. &ldquo;Far&rdquo;: the nearest training copolymer is farther away (on the network&apos;s standardised inputs) than for
        {' '}{Math.round(FAR_PCT * 100)}% of training copolymers to the nearest copolymer of another pair (limit {ctx.far.limit.toFixed(2)}, from training rows only).
        {copoErr && <> &ldquo;Outside&rdquo;: both homopolymer Tg values are measured and the prediction lies more than {copoErr.network.toFixed(1)} K (the
          held-out copolymer error) above the higher or below the lower. Random copolymers usually fall between their homopolymers
          {bracket ? `, but ${bracket.outside} of the ${bracket.n} measured copolymer rows whose two homopolymer values are in the data do not` : ''}.</>}</li>
      <li><b>Tiers</b> say how much measured data stand behind a pair: 1, {TIERS[1]}; 2, {TIERS[2]}; 3, {TIERS[3]}.</li>
    </ol>
  )

  return (
    <section className="card fam-section fam-gen poly-gen" id="design-copolymers">
      {title}
      <span className="flag low">Predictions only: nothing here has been made or measured</span>
      <p className="note lab-detail">
        The generator pairs monomers that already occur in the data, tries ratios that nobody measured, builds the same {nnData.features.length} inputs
        the network was trained on (descriptors of both monomers, the composition and a Fox-equation estimate from training homopolymers),
        drops anything outside the training range, and asks the network you trained here for the glass-transition temperature. Each
        candidate comes with the nearest measured copolymers and the measured homopolymer Tg of both monomers: those were made and
        measured; the candidates were not. The rules it follows are listed at the end of this section.
      </p>

      <div className="reqs fam-reqs">
        <div className="req">
          <label className="switch" htmlFor="poly-direction">Target Tg</label>
          <div className="poly-target">
            <select id="poly-direction" aria-label="Direction" value={direction} onChange={(e) => setDirection(e.target.value)}>
              {Object.entries(DIRECTIONS).map(([k, w]) => <option key={k} value={k}>{w}</option>)}
            </select>
            <input type="range" aria-label="Target Tg in kelvin" min={200} max={450} step={5} value={target} onChange={(e) => setTarget(Number(e.target.value))} />
          </div>
          <span className="reqvalue"><strong>{DIRECTIONS[direction]} {both(target)}</strong></span>
        </div>
        <div className="req">
          <label className="switch" htmlFor="poly-scope">Pairs it may use</label>
          <select id="poly-scope" value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="measured">Measured pairs only</option>
            <option value="copolymer">Copolymer monomers</option>
            <option value="all">Every monomer (weakest)</option>
          </select>
          <span className="reqvalue">{scopeWords(scope, counts)}</span>
        </div>
      </div>

      <div className="nnrow">
        <button type="button" className="chip nnbtn" onClick={press} disabled={running || waiting}>
          {running || waiting ? busyText : 'Design copolymers'}
        </button>
        <span className="note small">
          {ready ? `Uses the network trained on this page and the 90% half-width ±${q.toFixed(1)} K ${qSource}.`
            : 'The network on this page is not trained yet: the button trains it first (a few seconds), then designs.'}
        </span>
      </div>

      <div className="caveat poly-caveat">
        <h3>What this cannot tell you</h3>
        <ul>
          <li>Nothing here checks that the two monomers actually copolymerise, or which sequence they would form (random, block or
            alternating). The data give only the ratio.</li>
          <li>Tg also depends on molecular weight, tacticity and how it was measured (DSC heating rate, DMA frequency). The model sees none of these.</li>
          <li>All {counts.copoRows} measured copolymer rows pair just {counts.copoMonomers} vinyl monomers ({counts.copoNames.join(', ')}). The network has never
            seen a copolymer of any other monomer, so tier 3 pairs rest on homopolymer data alone.</li>
        </ul>
      </div>

      {shown && list.length > 0 && (
        <PolymerResult key={`${selC.key}@${selC.x}`} c={selC} rank={selAt + 1} settings={shown.settings} stats={stats} q={shown.q} qSource={shown.qSource}
          ctx={ctx} net={shown.net} live={live} copoErr={copoErr} homoErr={homoErr} resultRef={resultRef} />
      )}

      {shown && live?.nFox > 0 && (
        <p className="note poly-foxcheck">
          <strong>How far to trust it, against the plain Fox equation:</strong> on the {live.nFox} held-out copolymers whose two homopolymer
          Tg values are known, the network trained here missed the measured Tg by {live.maeNetFox.toFixed(1)} K on average, and the Fox equation
          alone (from the two homopolymer values, one of the network&apos;s inputs) by {live.maeFox.toFixed(1)} K.{' '}
          {live.maeNetFox <= live.maeFox * 0.9
            ? 'Here the network improves on the Fox equation.'
            : 'On this one split the network is not shown to beat the Fox equation for copolymers, so read its value as Fox with a small correction, and the measured rows of the pair as the real evidence.'}
        </p>
      )}

      {shown && (
        <>
          <p className="note lab-detail">
            Request: {requestWords(shown.settings)}; {scopeWords(shown.settings.scope, counts).toLowerCase()}. The generator tried {stats.tried.toLocaleString()} ratios
            in {stats.pairs.toLocaleString()} pairs (tier 1: {stats.byTier[1]}, tier 2: {stats.byTier[2]}, tier 3: {stats.byTier[3].toLocaleString()}). Excluded: {ex.notNew.toLocaleString()} not new
            (within {Math.round(NOT_NEW * 100)} mol% of a measured ratio), {ex.outOfRange.toLocaleString()} with an input outside the training range
            {stats.reasons.length > 0 && <> (most often: {stats.reasons.slice(0, 3).map((r) => `${r.words}, ${r.n.toLocaleString()} ratios`).join('; ')})</>},{' '}
            {ex.predictionOutside} predicted outside the training Tg range, {ex.miss.toLocaleString()} that miss the target.{' '}
            <strong>Kept {stats.keptRatios.toLocaleString()} ratios in {stats.keptPairs.toLocaleString()} pairs</strong> (tier 1: {stats.keptByTier[1]}, tier 2: {stats.keptByTier[2]},
            tier 3: {stats.keptByTier[3].toLocaleString()}); {stats.flaggedPairs.toLocaleString()} of those pairs {stats.flaggedPairs === 1 ? 'is' : 'are'} flagged at their best ratio
            {stats.returned < stats.keptPairs ? `; the top ${stats.returned} are shown` : ''}. Interval: ±{shown.q.toFixed(1)} K, {shown.qSource}.
            {stats.timing && ` Took ${Math.round(stats.timing.ms)} ms${stats.timing.yields ? `, giving the browser ${stats.timing.yields} turns so the page did not freeze` : ''}.`}
          </p>
          {list.length === 0 ? (
            <p className="note"><strong>Nothing to show.</strong> {nothingKept(stats, shown.q)}</p>
          ) : (
            <ModeFold present={present} label={`All ${list.length} candidates, with their nearest measured copolymers (table)`}>
              <div className="tablewrap">
                <table className="compact">
                  <thead>
                    <tr>
                      <th className="num">Rank</th>
                      <th>Copolymer (mol%)</th>
                      <th className="num">Predicted Tg (K)</th>
                      <th className="num">90% range (K)</th>
                      <th>Tier</th>
                      <th>Nearest measured copolymer (Tg measured)</th>
                      <th>Measured homopolymer Tg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((c, i) => {
                      const nb = c.nearest[0]
                      const fl = flagWords(c)
                      return (
                        <tr key={c.key} className={c === selC ? 'on' : undefined}>
                          <td className="num">{i + 1}</td>
                          <td className="wraps">
                            <strong>{c.names[0]} {molPct(c.x)} + {c.names[1]} {molPct(1 - c.x)}</strong>
                            <span className="label">Never made or measured: predicted only.</span>
                            {fl.length > 0 && <span className="label poly-flagtext">Flagged: {fl.join('; ')}.</span>}
                            <div className="nnrow">
                              <button type="button" className="chip" aria-pressed={c === selC} aria-label={`Details of candidate ${i + 1}`} onClick={() => select(c.key)}>Details</button>
                            </div>
                          </td>
                          <td className="num">{Math.round(c.pred)}</td>
                          <td className="num">{Math.round(c.lower)} to {Math.round(c.upper)}</td>
                          <td className="tiercell">{c.tier}<span className="label"> {TIERS[c.tier]}</span></td>
                          <td className="wraps">
                            {nb ? <>{ctx.monomers[nb.row.a].name} {molPct(nb.row.xa)} + {ctx.monomers[nb.row.b].name} {molPct(1 - nb.row.xa)}: {kelvin(nb.row.tg)}
                              <span className="label">row ID {nb.row.ids.join(', ')} ({nb.row.split === 'train' ? 'training' : 'held-out'}), distance {nb.distance.toFixed(2)}</span></> : '—'}
                          </td>
                          <td className="wraps">
                            {c.homoMean.map((t, k) => `${c.names[k]} ${t == null ? 'not measured' : kelvin(t)}`).join('; ')}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </ModeFold>
          )}
          {live && (
            <p className="note lab-detail">
              How far to trust it: on the {live.n} held-out rows that are true copolymers, the network you trained missed by {live.mae.toFixed(1)} K on average, and
              the ±{shown.q.toFixed(0)} K range held for {live.inside(shown.q)} of them (it is far too wide there). The comparison with the Fox equation
              is above the table: one split, not repeated.
              {homoErr && ` On held-out homopolymers the error is much larger (${homoErr.network.toFixed(0)} K in the results file), and nothing has measured the error on pairs nobody made.`}
            </p>
          )}
        </>
      )}

      <ModeFold present={present} label="The rules the generator follows (8)">
        <div className="lab-rules">
          <h3>The rules the generator follows</h3>
          {rules}
        </div>
      </ModeFold>
    </section>
  )
}
