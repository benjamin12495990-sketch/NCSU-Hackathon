// The picture for the rival-explanations page: the measurements, each explanation's fitted curve with its uncertainty band over
// the whole range that can be measured, and underneath, on the same horizontal axis, how much one measurement at each point is
// expected to tell. Colours come from the theme variables only; the curves differ by dash pattern and carry their letter.
import { useMemo } from 'react'
import { curveOf } from '../../lib/rival/engine.js'
import { candidateGrid } from '../../lib/rival/design.js'
import { fmt } from '../../lib/rival/project.js'
import { DASHES } from './dashes.js'

const W = 760, H = 436
const M = { left: 66, right: 34, top: 28 }
const Z90 = 1.6449
const MAIN_H = 290, STRIP_TOP = M.top + MAIN_H + 14, STRIP_H = 58, AXIS_Y = STRIP_TOP + STRIP_H

function niceTicks(lo, hi, want = 6) {
  const span = hi - lo
  if (!(span > 0)) return [lo]
  const raw = span / want
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => span / s <= want + 1) ?? 10 * mag
  const out = []
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9 * step; v += step) out.push(Number(v.toPrecision(12)))
  return out
}
function logTicks(lo, hi) {
  const a = Math.floor(Math.log10(lo) + 1e-9), b = Math.ceil(Math.log10(hi) - 1e-9)
  const out = []
  const few = b - a <= 2
  for (let e = a; e <= b; e++) for (const m of few ? [1, 2, 5] : [1]) { const v = m * 10 ** e; if (v >= lo * 0.999 && v <= hi * 1.001) out.push(v) }
  return out.length >= 2 ? out : [lo, hi]
}

// mode 'curves': the measurements and the fitted curves. mode 'diff': everything relative to the leading explanation (minus it,
// or divided by it on the log scale), which magnifies the place where the explanations part; the grey band is the scatter of
// one measurement.
export default function RivalPlot({ analysis, eng, letters, order, rowFlags, xLabel, yLabel, compareX, leaderId, mode = 'curves' }) {
  const log = analysis.prep.log
  const data = analysis.prep.used
  const picks = analysis.planning?.picks ?? []
  const check = analysis.planning?.check ?? null
  const geom = useMemo(() => {
    const xsData = data.map((r) => r.x)
    if (!xsData.length) return null
    const range = eng.settings.range
    let x0 = Math.min(...xsData, range?.lo ?? Infinity), x1 = Math.max(...xsData, range?.hi ?? -Infinity)
    if (!(x1 > x0)) { x0 -= 1; x1 += 1 }
    const grid = candidateGrid(x0, x1, null, 161)
    let curves = analysis.entries.filter((e) => !e.error && e.fit?.ok).map((e) => ({ id: e.id, name: e.name, pts: curveOf(e, grid, log) }))
    let points = data
    const leader = mode === 'diff' ? analysis.entries.find((e) => e.id === leaderId && !e.error && e.fit?.ok) : null
    const diff = !!leader
    if (diff) {
      const ref = curves.find((c) => c.id === leaderId).pts
      const rel = (p, r) => (!p || !r || !Number.isFinite(r.y) || (log && !(r.y > 0)) ? null
        : log ? { x: p.x, y: p.y / r.y, lo: p.lo / r.y, hi: p.hi / r.y } : { x: p.x, y: p.y - r.y, lo: p.lo - r.y, hi: p.hi - r.y })
      curves = curves.map((c) => ({ ...c, pts: c.pts.map((q, i) => rel(q, ref[i])) }))
      const at = curveOf(leader, data.map((r) => r.x), log)
      points = data.map((r, i) => (at[i] && Number.isFinite(at[i].y) ? { ...r, y: log ? r.y / at[i].y : r.y - at[i].y } : null)).filter(Boolean)
    }
    // Vertical window: the measurements, plus as much of the curves as fits within one and a half data-spans beyond them
    // (in the difference view: everything, since the differences are the point).
    const t = (v) => (log ? Math.log10(v) : v)
    const ys = points.map((r) => t(r.y)).filter(Number.isFinite)
    const dLo = Math.min(...ys), dHi = Math.max(...ys)
    const span = dHi - dLo || Math.abs(dHi) || 1
    let lo = dLo, hi = dHi
    for (const c of curves) for (const p of c.pts) {
      if (!p || !(log ? p.y > 0 : true)) continue
      const v = t(p.y)
      if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
    }
    if (!diff) { lo = Math.max(lo, dLo - 1.5 * span); hi = Math.min(hi, dHi + 1.5 * span) }
    const pad = 0.05 * (hi - lo || 1)
    lo -= pad; hi += pad
    const px = (x) => M.left + ((x - x0) / (x1 - x0)) * (W - M.left - M.right)
    const py = (y) => { const v = t(y); return M.top + (1 - (v - lo) / (hi - lo)) * MAIN_H }
    const clampY = (y) => Math.max(M.top - 40, Math.min(M.top + MAIN_H + 40, y))
    const sd = analysis.judgement.noise?.sd
    const noise = diff && sd > 0 ? (log ? [Math.exp(-Z90 * sd), Math.exp(Z90 * sd)] : [-Z90 * sd, Z90 * sd]) : null
    return { x0, x1, lo, hi, px, py, clampY, curves, points, diff, noise, xt: niceTicks(x0, x1, 7), yt: log ? logTicks(10 ** lo, 10 ** hi) : niceTicks(lo, hi, 5) }
  }, [analysis, eng, data, log, mode, leaderId])

  if (!geom) return null
  const { px, py, clampY, curves, points } = geom
  const usable = (p) => p && Number.isFinite(p.y) && (!log || p.y > 0)
  const line = (pts) => {
    let d = '', pen = false
    for (const p of pts) {
      if (!usable(p)) { pen = false; continue }
      d += `${pen ? 'L' : 'M'}${px(p.x).toFixed(1)},${clampY(py(p.y)).toFixed(1)}`
      pen = true
    }
    return d
  }
  const band = (pts) => {
    const ok = pts.filter((p) => usable(p) && Number.isFinite(p.lo) && Number.isFinite(p.hi) && (!log || p.lo > 0))
    if (ok.length < 2) return ''
    return 'M' + ok.map((p) => `${px(p.x).toFixed(1)},${clampY(py(p.hi)).toFixed(1)}`).join('L')
      + 'L' + ok.slice().reverse().map((p) => `${px(p.x).toFixed(1)},${clampY(py(p.lo)).toFixed(1)}`).join('L') + 'Z'
  }
  // letters at the right-hand end of each curve, moved apart so they do not sit on each other
  const tags = curves.map((c) => { const last = [...c.pts].reverse().find(usable); return last ? { id: c.id, y: Math.max(M.top + 8, Math.min(M.top + MAIN_H - 8, py(last.y))) } : null })
    .filter(Boolean).sort((a, b) => a.y - b.y)
  for (let i = 1; i < tags.length; i++) if (tags[i].y - tags[i - 1].y < 15) tags[i].y = tags[i - 1].y + 15
  const info = (analysis.planning?.curve ?? []).filter((c) => c && Number.isFinite(c.frac))
  const sy = (f) => STRIP_TOP + (1 - Math.max(0, Math.min(1, f))) * STRIP_H
  const strip = info.length > 1 ? `M${px(info[0].x).toFixed(1)},${sy(0)}` + info.map((c) => `L${px(c.x).toFixed(1)},${sy(c.frac).toFixed(1)}`).join('') + `L${px(info[info.length - 1].x).toFixed(1)},${sy(0)}Z` : ''
  const stripLine = info.length > 1 ? 'M' + info.map((c) => `${px(c.x).toFixed(1)},${sy(c.frac).toFixed(1)}`).join('L') : ''
  const right = W - M.right
  const summary = `${data.length} measurements with ${curves.length} fitted curves`
    + (picks.length ? `; proposed next measurement at ${xLabel} = ${picks.map((p) => fmt(p.x)).join(', ')}` : '')

  return (
    <svg className="rv-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
      <clipPath id="rv-clip"><rect x={M.left} y={M.top} width={right - M.left} height={MAIN_H} /></clipPath>
      {geom.yt.map((v) => (
        <g key={`y${v}`}>
          <line className="rv-grid" x1={M.left} x2={right} y1={py(v)} y2={py(v)} />
          <text className="rv-tick" x={M.left - 8} y={py(v) + 4} textAnchor="end">{fmt(v, 3)}</text>
        </g>
      ))}
      {geom.xt.map((v) => (
        <g key={`x${v}`}>
          <line className="rv-grid" x1={px(v)} x2={px(v)} y1={M.top} y2={M.top + MAIN_H} />
          <text className="rv-tick" x={px(v)} y={AXIS_Y + 16} textAnchor="middle">{fmt(v, 4)}</text>
        </g>
      ))}
      <rect className="rv-frame" x={M.left} y={M.top} width={right - M.left} height={MAIN_H} />
      <g clipPath="url(#rv-clip)">
        {curves.map((c) => <path key={`b${c.id}`} className={c.id === leaderId ? 'rv-band lead' : 'rv-band'} d={band(c.pts)} />)}
        {curves.map((c) => (
          <path key={`c${c.id}`} className={c.id === leaderId ? 'rv-curve lead' : 'rv-curve'} d={line(c.pts)} strokeDasharray={DASHES[order.get(c.id) % DASHES.length]} />
        ))}
        {geom.noise && <rect className="rv-noise" x={M.left} width={W - M.right - M.left} y={clampY(py(geom.noise[1]))} height={Math.max(1, clampY(py(geom.noise[0])) - clampY(py(geom.noise[1])))} />}
        {points.map((r, i) => (
          <g key={i}>
            {r.sd > 0 && !log && <line className="rv-err" x1={px(r.x)} x2={px(r.x)} y1={py(r.y - r.sd)} y2={py(r.y + r.sd)} />}
            <circle className={rowFlags.get(r.id) ? 'rv-pt new' : 'rv-pt'} cx={px(r.x)} cy={py(r.y)} r="4">
              <title>{`${xLabel} = ${fmt(r.x)}, ${geom.diff ? (log ? 'ratio to the leader' : 'difference from the leader') : yLabel} = ${fmt(r.y)}${rowFlags.get(r.id) ? ' (added on this page)' : ''}`}</title>
            </circle>
          </g>
        ))}
      </g>
      {tags.map((t) => (
        <text key={`t${t.id}`} className={t.id === leaderId ? 'rv-tag lead' : 'rv-tag'} x={right + 6} y={t.y + 4}>{letters.get(t.id)}</text>
      ))}
      <text className="rv-axis" x={14} y={M.top + MAIN_H / 2} transform={`rotate(-90 14 ${M.top + MAIN_H / 2})`} textAnchor="middle">{geom.diff ? `${yLabel} ${log ? 'divided by' : 'minus'} ${letters.get(leaderId)}` : `${yLabel}${log ? ' (log scale)' : ''}`}</text>

      <rect className="rv-frame" x={M.left} y={STRIP_TOP} width={right - M.left} height={STRIP_H} />
      {strip && <path className="rv-info" d={strip} />}
      {stripLine && <path className="rv-info-line" d={stripLine} />}
      <text className="rv-tick" x={M.left - 8} y={STRIP_TOP + 9} textAnchor="end">100%</text>
      <text className="rv-tick" x={M.left - 8} y={STRIP_TOP + STRIP_H} textAnchor="end">0</text>
      <text className="rv-striplabel" x={M.left + 6} y={STRIP_TOP + 13}>{info.length > 1 ? 'Share of the open question one measurement here is expected to settle' : 'Nothing to plan yet'}</text>

      {compareX !== null && compareX >= geom.x0 && compareX <= geom.x1 && (
        <g>
          <line className="rv-yours" x1={px(compareX)} x2={px(compareX)} y1={M.top} y2={AXIS_Y} />
          <text className="rv-yourslabel" x={px(compareX)} y={M.top - 6} textAnchor="middle">yours</text>
        </g>
      )}
      {picks.map((p, i) => (
        <g key={`p${i}`}>
          <line className="rv-pick" x1={px(p.x)} x2={px(p.x)} y1={M.top} y2={AXIS_Y} />
          <rect className="rv-pickbox" x={px(p.x) - 9} y={M.top - 19} width="18" height="17" rx="2" />
          <text className="rv-picknum" x={px(p.x)} y={M.top - 6} textAnchor="middle">{i + 1}</text>
        </g>
      ))}
      {!picks.length && check && (
        <g>
          <line className="rv-pick" x1={px(check.x)} x2={px(check.x)} y1={M.top} y2={AXIS_Y} />
          <text className="rv-yourslabel" x={px(check.x)} y={M.top - 5} textAnchor="middle">check</text>
        </g>
      )}
      <text className="rv-axis" x={(M.left + right) / 2} y={H - 4} textAnchor="middle">{xLabel}</text>
    </svg>
  )
}

// How the shares moved as measurements were added on this page.
export function HistoryChart({ steps, models, letters, order, leaderId }) {
  const w = 760, h = 170, m = { left: 66, right: 34, top: 14, bottom: 34 }
  const n = steps.length
  const px = (i) => m.left + (n > 1 ? i / (n - 1) : 0.5) * (w - m.left - m.right)
  const py = (s) => m.top + (1 - s) * (h - m.top - m.bottom)
  const tags = models.map((mod) => ({ id: mod.id, y: py(steps[n - 1].shares[mod.id] ?? 0) })).sort((a, b) => a.y - b.y)
  for (let i = 1; i < tags.length; i++) if (tags[i].y - tags[i - 1].y < 13) tags[i].y = tags[i - 1].y + 13
  return (
    <svg className="rv-plot" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Share of the evidence for each explanation after each added measurement">
      {[0, 0.5, 0.95, 1].map((v) => (
        <g key={v}>
          <line className={v === 0.95 ? 'rv-mark' : 'rv-grid'} x1={m.left} x2={w - m.right} y1={py(v)} y2={py(v)} />
          {v < 1 && <text className="rv-tick" x={m.left - 8} y={py(v) + 4} textAnchor="end">{v === 0.95 ? '95%' : `${v * 100}%`}</text>}
        </g>
      ))}
      {steps.map((s, i) => <text key={i} className="rv-tick" x={px(i)} y={h - m.bottom + 16} textAnchor="middle">{i === 0 ? 'start' : `+${i}`}</text>)}
      {models.map((mod) => (
        <g key={mod.id}>
          <path className={mod.id === leaderId ? 'rv-curve lead' : 'rv-curve'} strokeDasharray={DASHES[order.get(mod.id) % DASHES.length]}
            d={'M' + steps.map((s, i) => `${px(i).toFixed(1)},${py(s.shares[mod.id] ?? 0).toFixed(1)}`).join('L')} />
          {steps.map((s, i) => <circle key={i} className="rv-dot" cx={px(i)} cy={py(s.shares[mod.id] ?? 0)} r="2.5" />)}
        </g>
      ))}
      {tags.map((t) => <text key={t.id} className={t.id === leaderId ? 'rv-tag lead' : 'rv-tag'} x={w - m.right + 6} y={t.y + 4}>{letters.get(t.id)}</text>)}
      <text className="rv-axis" x={(m.left + w - m.right) / 2} y={h - 2} textAnchor="middle">measurements added on this page</text>
    </svg>
  )
}
