import { useMemo } from 'react'
import { features, outOfRange, isNew, grid, groupOfPair, foxCurve, TIERS, NOT_NEW, DIRECTIONS, kelvin, celsius, both, molPct, requestWords } from '../lib/polymerDesign.js'
import PolymerChains from './PolymerChains.jsx'
import './alloyresult.css'
import './polymerresult.css'

// The result card of one designed copolymer, at the top of the generator's output, in four steps: what was asked, what the network
// predicts with its 90% range, why (the nearest measured copolymers and both monomers' measured homopolymer Tg values, by row of the
// source file), and what to test next. Below them: the two monomers as drawn by RDKit offline, and a chart of the whole pair across
// compositions with the measured points. Every number comes from monomers.json, nn_data.json, family.json or the network trained here.

// One monomer, from the compact RDKit drawing in monomers.json (bond strokes and atom labels), in the current text colour.
function Monomer({ m, share }) {
  const d = m.draw
  return (
    <figure className="poly-mol">
      <svg viewBox={`0 0 ${d.w} ${d.h}`} style={{ '--draw-w': `${d.w}px` }} role="img"
        aria-label={`Repeat unit of ${m.full ?? m.name}; asterisks mark where it links into the chain`}>
        <path d={d.d} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        {d.t.map(([x, y, t, size], i) => <text key={i} x={x} y={y} fontSize={size ?? 10} fill="currentColor">{t}</text>)}
      </svg>
      <figcaption><b>{m.name}</b> {share} mol%{m.full && <span className="label">{m.full}</span>}</figcaption>
    </figure>
  )
}

// Four round ticks covering lo..hi.
function ticks(lo, hi) {
  const raw = (hi - lo) / 4
  const p = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw)
  const t0 = Math.floor(lo / step) * step
  return Array.from({ length: 6 }, (_, i) => t0 + i * step).filter((t) => t <= hi + step * 0.01)
}

// The pair across compositions: the network (line, with the ±q band), the measured rows of this pair, the measured homopolymer Tg at
// both ends, the Fox equation from the training homopolymers (dashed), the target and the candidate.
function PairChart({ c, direction, ctx, net, q, target, names }) {
  const g = groupOfPair(ctx, c.a, c.b)
  const sweep = useMemo(() => grid().map((x) => {
    const row = features(ctx, c.a, c.b, x, g)
    const out = outOfRange(ctx, row).length > 0
    return { x, out, pred: out ? null : net.predict(row), isNew: isNew(ctx, c.a, c.b, x) }
  }), [ctx, c, g, net])
  // The Fox curve uses the homopolymer Tg values the network's Fox input uses: training rows, outside this pair's own group.
  const trainTg = (m) => {
    const v = (ctx.lookup.get(m) ?? []).filter(([gg]) => gg !== g).map(([, t]) => t)
    return v.length ? v.reduce((s, t) => s + t, 0) / v.length : null
  }
  const ta = trainTg(c.a), tb = trainTg(c.b)
  const fox = ta != null && tb != null ? Array.from({ length: 41 }, (_, i) => ({ x: i / 40, y: foxCurve(ctx, c.a, c.b, i / 40, ta, tb) })) : null
  const measured = c.pairRows.map((r) => ({ x: r.xa, y: r.tg, r }))
  const ends = [[1, c.homoMean[0]], [0, c.homoMean[1]]].filter(([, t]) => t != null)
  const ys = [...sweep.filter((s) => !s.out).flatMap((s) => [s.pred - q, s.pred + q]), ...measured.map((m) => m.y), ...ends.map(([, t]) => t),
    ...(fox ? fox.map((p) => p.y) : []), target]
  const lo = Math.min(...ys) - 5, hi = Math.max(...ys) + 5
  const yt = ticks(lo, hi)
  const y0 = Math.min(lo, yt[0]), y1 = Math.max(hi, yt.at(-1))
  const w = 560, h = 320, left = 56, right = 14, top = 12, bottom = 52
  const X = (x) => left + x * (w - left - right)
  const Y = (v) => top + (1 - (v - y0) / (y1 - y0)) * (h - top - bottom)
  // Contiguous in-range runs of the sweep, for the line and the band.
  const runs = []
  for (const s of sweep) {
    if (s.out) { runs.push([]); continue }
    if (!runs.length) runs.push([])
    runs.at(-1).push(s)
  }
  const lines = runs.filter((r) => r.length)
  return (
    <figure className="poly-chart">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Predicted and measured Tg of ${names[0]} with ${names[1]} across compositions`}>
        {yt.map((t) => (
          <g key={t}>
            <line x1={left} x2={w - right} y1={Y(t)} y2={Y(t)} className="grid" />
            <text x={left - 6} y={Y(t) + 4} textAnchor="end">{t}</text>
          </g>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((x) => <text key={x} x={X(x)} y={h - bottom + 20} textAnchor="middle">{Math.round(x * 100)}</text>)}
        <text x={(left + w - right) / 2} y={h - 6} textAnchor="middle">mol% {names[0]} (the rest {names[1]})</text>
        <text x={12} y={(top + h - bottom) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(top + h - bottom) / 2})`}>Tg (K)</text>
        {lines.map((r, i) => (
          <polygon key={`b${i}`} className="poly-band"
            points={[...r.map((s) => `${X(s.x).toFixed(1)},${Y(s.pred + q).toFixed(1)}`), ...[...r].reverse().map((s) => `${X(s.x).toFixed(1)},${Y(s.pred - q).toFixed(1)}`)].join(' ')} />
        ))}
        <line x1={left} x2={w - right} y1={Y(target)} y2={Y(target)} className="poly-target-line" />
        <text x={left + 4} y={Y(target) - 5} className="poly-target-text">target: {DIRECTIONS[direction]} {Math.round(target)} K</text>
        {fox && <polyline className="poly-fox" points={fox.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ')} />}
        {lines.map((r, i) => <polyline key={`l${i}`} className="poly-line" points={r.map((s) => `${X(s.x).toFixed(1)},${Y(s.pred).toFixed(1)}`).join(' ')} />)}
        {sweep.filter((s) => s.out).map((s) => <text key={`o${s.x}`} x={X(s.x)} y={h - bottom - 4} textAnchor="middle" className="poly-out">×</text>)}
        {ends.map(([x, t]) => <rect key={`e${x}`} x={X(x) - 5} y={Y(t) - 5} width="10" height="10" transform={`rotate(45 ${X(x)} ${Y(t)})`} className="poly-homo" />)}
        {measured.map((m) => (
          <circle key={`m${m.r.i}`} cx={X(m.x)} cy={Y(m.y)} r="4.5" className={m.r.split === 'train' ? 'poly-meas' : 'poly-meas held'}>
            <title>{`Measured ${kelvin(m.y)} at ${molPct(m.x)} mol% ${names[0]}, row ID ${m.r.ids.join(', ')} (${m.r.split === 'train' ? 'training' : 'held-out'} row)`}</title>
          </circle>
        ))}
        <circle cx={X(c.x)} cy={Y(c.pred)} r="8" className="poly-cand" />
        <circle cx={X(c.x)} cy={Y(c.pred)} r="3" className="poly-cand-dot" />
      </svg>
      <figcaption>
        Line and band: the network&apos;s prediction and its 90% range (±{Math.round(q)} K) at every ratio it may use
        {sweep.some((s) => s.out) ? '; × marks a ratio with an input outside the training range (no prediction)' : ''}. Ring: this candidate.
        {measured.length > 0 ? ' Dots: measured copolymers of this pair (filled: training rows; open: held-out rows).' : ' This pair was never measured, so there are no dots.'}
        {ends.length > 0 && ' Diamonds: measured homopolymer Tg at the ends.'}
        {fox ? ' Dashed: the Fox equation from the training homopolymer Tg values (the network\'s Fox input).' : ' No Fox curve: a training homopolymer Tg is missing for one of the monomers.'}
      </figcaption>
    </figure>
  )
}

export default function PolymerResult({ c, rank, settings, stats, q, qSource, ctx, net, live, copoErr, homoErr, resultRef }) {
  const ma = ctx.monomers[c.a], mb = ctx.monomers[c.b]
  const names = c.names
  const shares = [molPct(c.x), molPct(1 - c.x)]
  const target = settings.target
  const nb = c.nearest
  const reach = settings.direction === 'atLeast' ? `lower edge reaches ${kelvin(target)}` : settings.direction === 'atMost'
    ? `upper edge stays at or below ${kelvin(target)}` : `includes ${kelvin(target)}`
  const missingFox = c.fox == null && [c.a, c.b].filter((m) => !(ctx.lookup.get(m) ?? []).some(([gg]) => gg !== c.group)).map((m) => ctx.monomers[m].name)
  const measuredAt = c.pairRows.filter((r) => r.xa > 0 && r.xa < 1)
  const flags = [
    c.far && `Far from the copolymers it trained on: the nearest training copolymer is at distance ${c.nearTrain.toFixed(2)}, beyond the limit of ${ctx.far.limit.toFixed(2)}.`,
    c.outside && `Predicted outside the span of the two measured homopolymer Tg values (${c.homoMean.map((t) => kelvin(t)).join(' and ')}) by more than ${copoErr.network.toFixed(1)} K.`,
    c.unseen.length > 0 && `${c.unseen.map((m) => ctx.monomers[m].name).join(' and ')} ${c.unseen.length === 1 ? 'occurs' : 'occur'} only in held-out rows: the network never trained on ${c.unseen.length === 1 ? 'it' : 'them'}.`,
  ].filter(Boolean)
  const homoText = (k) => (c.homo[k].length ? c.homo[k].map((h) => kelvin(h.tg)).join(', ') : 'not measured')
  const err = live ? live.mae : copoErr?.network
  const nearestText = nb[0] ? `${ctx.monomers[nb[0].row.a].name} ${molPct(nb[0].row.xa)} + ${ctx.monomers[nb[0].row.b].name} ${molPct(1 - nb[0].row.xa)} measured ${kelvin(nb[0].row.tg)}` : 'none'
  const control = c.tier === 1 && measuredAt.length
    ? measuredAt.slice().sort((p, r) => Math.abs(p.xa - c.x) - Math.abs(r.xa - c.x))[0] : null

  return (
    <section className="runsummary alloy-result poly-result cv-palette" ref={resultRef} tabIndex={-1} aria-labelledby="poly-result-title">
      <h3 id="poly-result-title">{rank === 1 ? 'Top candidate' : `Candidate ${rank}`}: a copolymer nobody has measured</h3>
      <ol className="story">
        <li><b>You asked</b>{requestWords(settings)}</li>
        <li><b>The network predicts</b>{both(c.pred)}; 90% range {Math.round(c.lower)} to {Math.round(c.upper)} K</li>
        <li><b>Why</b>nearest: {nearestText}; homopolymers: {names[0]} {homoText(0)}, {names[1]} {homoText(1)}</li>
        <li><b>Test next</b>make {names[0]} {shares[0]} + {names[1]} {shares[1]} mol% and measure Tg by DSC{control ? `, beside the measured ${molPct(control.xa)} mol% as a control` : ''}</li>
      </ol>

      <p className="alloy-formula poly-formula" aria-label={`${names[0]} ${shares[0]} mole percent with ${names[1]} ${shares[1]} mole percent`}>
        <span style={{ borderBottomColor: 'var(--cv-el-1)' }}>{names[0]}<sub>{shares[0]}</sub></span>
        <span style={{ borderBottomColor: 'var(--cv-el-2)' }}>{names[1]}<sub>{shares[1]}</sub></span>
        <span className="label"> mol%, never made or measured</span>
      </p>
      <div className="compbar" aria-hidden="true">
        <span style={{ flexGrow: c.x, background: 'var(--cv-el-1)' }} />
        <span style={{ flexGrow: 1 - c.x, background: 'var(--cv-el-2)' }} />
      </div>

      <div className="poly-flags">
        <span className="flag plain">Tier {c.tier}: {TIERS[c.tier]}</span>
        {flags.map((f) => <span key={f} className="flag low">{f}</span>)}
      </div>

      <dl className="runstats">
        <div>
          <dt>Predicted Tg</dt>
          <dd>{Math.round(c.pred)} <small>K ({celsius(c.pred)})</small></dd>
          <span className="label">a prediction, not a measurement</span>
        </div>
        <div>
          <dt>90% range</dt>
          <dd>{Math.round(c.lower)}–{Math.round(c.upper)} <small>K</small></dd>
          <span className="flag ok">{reach}</span>
        </div>
        <div>
          <dt>Fox equation</dt>
          <dd>{c.fox == null ? '—' : <>{Math.round(c.fox)} <small>K</small></>}</dd>
          <span className="label">{c.fox == null ? `not available: no training homopolymer Tg for ${missingFox.join(' or ')}` : 'from the two training homopolymer Tg values (one of the inputs)'}</span>
        </div>
        <div>
          <dt>Nearest measured copolymer</dt>
          <dd>{nb[0] ? <>{Math.round(nb[0].row.tg)} <small>K measured</small></> : '—'}</dd>
          {nb[0] && <span className="label">{ctx.monomers[nb[0].row.a].name} {molPct(nb[0].row.xa)} + {ctx.monomers[nb[0].row.b].name} {molPct(1 - nb[0].row.xa)} mol%, row ID {nb[0].row.ids.join(', ')}</span>}
        </div>
      </dl>
      <p className="fine poly-interval">
        The ±{q.toFixed(1)} K range is {qSource}, and it is one width for every row.
        {copoErr && ` On held-out true copolymers it held for ${Math.round(copoErr.coverage * 100)} in 100, so it is too wide for pairs like the measured ones (their average miss was ${copoErr.network.toFixed(1)} K in the results file${live ? `, ${live.mae.toFixed(1)} K for the network on this page` : ''}).`}
        {homoErr && ` On homopolymers it held for only ${Math.round(homoErr.coverage * 100)} in 100.`}
        {c.tier > 1 ? ' Nothing has measured how well it holds for a pair nobody made.' : ''}
      </p>

      <div className="poly-pair">
        <div className="poly-mols">
          <Monomer m={ma} share={shares[0]} />
          <Monomer m={mb} share={shares[1]} />
          <p className="fine">Repeat units drawn with RDKit from the SMILES in the data; * marks where each links into the chain.</p>
        </div>
        <PairChart c={c} direction={settings.direction} ctx={ctx} net={net} q={q} target={target} names={names} />
      </div>
      <PolymerChains monomers={[ma, mb]} names={names} shares={shares} />

      <h4>Why: the measured evidence</h4>
      <p className="poly-evline">
        {c.tier === 1
          ? <>This pair was measured at {measuredAt.map((r) => `${molPct(r.xa)}`).join(', ')} mol% {names[0]} ({c.measuredSplit.includes('train') ? (c.measuredSplit.includes('test') ? 'training and held-out rows' : 'training rows: the network learned from them') : 'held-out rows only: the network never trained on this pair'}). The candidate is at least {Math.round(NOT_NEW * 100)} mol% from each.</>
          : <>This pair was never measured. {c.tier === 2 ? 'Both monomers were measured in copolymers with other monomers.' : 'At least one monomer was measured only as a homopolymer, so the network has never seen it in a copolymer.'}</>}
      </p>
      <div className="tablewrap">
        <table className="compact poly-evidence">
          <caption>Nearest measured copolymers, by distance on the network&apos;s standardised inputs (real rows of the data)</caption>
          <thead><tr><th>Copolymer (mol%)</th><th className="num">Measured Tg</th><th>Row ID in the source file</th><th className="num">Distance</th></tr></thead>
          <tbody>
            {nb.map((n) => (
              <tr key={n.row.i}>
                <td>{ctx.monomers[n.row.a].name} {molPct(n.row.xa)} + {ctx.monomers[n.row.b].name} {molPct(1 - n.row.xa)}</td>
                <td className="num">{kelvin(n.row.tg)}{n.row.ids.length > 1 && <span className="label">mean of {n.row.ids.length}</span>}</td>
                <td>{n.row.ids.join(', ')}<span className="label">{n.row.split === 'train' ? 'training row' : 'held-out row'}</span></td>
                <td className="num">{n.distance.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="poly-homolist">
        {[0, 1].map((k) => (
          <li key={k}>
            <b>{names[k]} homopolymer:</b>{' '}
            {c.homo[k].length ? c.homo[k].map((h) => `${kelvin(h.tg)} (row ID ${h.row.ids.join(', ')}, ${h.inFox ? 'a training row, used in the Fox input' : h.row.split === 'train' ? 'a row of this pair, left out of its Fox input' : 'a held-out row, not used'})`).join('; ')
              : 'no measured value in the data'}
          </li>
        ))}
      </ul>
      <p className="fine">Source: Bhati, Afzal, Chew, Browning and Halls, Zenodo (2026), doi:10.5281/zenodo.19242815, experimental_dataset.csv (CC BY 4.0), by row ID.
        The file does not name the paper or the measurement method behind each value. Distance: 0 is the same inputs; the median training
        copolymer is {ctx.far.median.toFixed(2)} from the nearest copolymer of another pair.</p>

      <h4>What to test next</h4>
      <p className="poly-next">
        {c.tier === 1
          ? <>Make {names[0]} {shares[0]} mol% with {names[1]} {shares[1]} mol% and measure Tg by DSC.{control && <> In the same run, remake the measured
            {' '}{molPct(control.xa)} mol% sample ({kelvin(control.tg)} in the data): if your value for it differs, the difference is your lab&apos;s
            molecular weight, heating rate or method, and it should be applied before comparing the new sample with the prediction.</>}</>
          : <>First check that {names[0]} and {names[1]} copolymerise at all (their reactivity ratios), because nothing here checks it. If they do,
            make {shares[0]}:{shares[1]} mol% and measure Tg by DSC, together with both homopolymers as controls
            {c.homoMean.some((t) => t != null) ? ` (${c.homoMean.map((t, k) => `${names[k]} ${t == null ? 'not in the data' : kelvin(t)}`).join(', ')} in the data)` : ''}.</>}
        {' '}{c.tier === 1
          ? `A prediction within ${err != null ? `about ${Math.round(err)} K` : 'the error'} of the measured value is as good as this network has done on held-out copolymers.`
          : `Nothing has measured this network's error on a pair nobody made: on held-out copolymers of measured pairs it missed by ${err != null ? `about ${Math.round(err)} K` : 'a few kelvin'}${homoErr ? `, on held-out homopolymers by about ${Math.round(homoErr.network)} K` : ''}.`}
      </p>
      <p className="note lab-detail">
        The {stats.keptPairs.toLocaleString()} pairs kept for this request are ranked as the rules say; this is number {rank}. Select another candidate in the table below to see its card.
      </p>
    </section>
  )
}
