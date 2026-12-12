// What the rival-explanations page keeps between visits, and the small conversions around it: text typed into cells to numbers,
// a pasted spreadsheet block to rows, the page's project to the engine's input, and a lab sheet to take to the bench.
// Nothing here touches the browser, so it is tested with node.

import { lawById, symbolOf } from './library.js'

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
export const STORE_KEY = 'fd:rivals:v1'
export const FORMAT = 'rival-explanations-project'

let counter = 0
export const newId = (prefix) => `${prefix}-${Date.now().toString(36)}${(counter++).toString(36)}`

// A number typed by a person: "1,5" (decimal comma), "1.5e-3", "−2" (typographic minus). Blank or anything else is NaN.
export function num(text) {
  if (typeof text === 'number') return text
  let s = String(text ?? '').trim().replace(/[−–]/g, '-').replace(/\s/g, '')
  if (s === '') return NaN
  if (/^[-+]?\d+,\d+(e[-+]?\d+)?$/i.test(s)) s = s.replace(',', '.')
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) ? Number(s) : NaN
}

// A number for display: four significant figures, no trailing zeros, powers of ten only when they are needed.
export function fmt(v, digits = 4) {
  if (v === null || v === undefined || Number.isNaN(v)) return '–'
  if (!Number.isFinite(v)) return v > 0 ? '∞' : '−∞'
  if (v === 0) return '0'
  const a = Math.abs(v)
  const s = a >= 1e6 || a < 1e-4 ? v.toExponential(digits - 1).replace(/\.?0+e/, 'e').replace('e+', 'e') : String(Number(v.toPrecision(digits)))
  return s.replace(/-/g, '−') // a true minus sign, in the number and in a power of ten
}
// Digits needed to show a value with its range so that the two ends of the range do not print as the same number.
export function rangeDigits(value, low, high) {
  const width = Math.abs(high - low), size = Math.max(Math.abs(value), Math.abs(low), Math.abs(high))
  if (!(width > 0) || !(size > 0)) return 4
  return Math.max(3, Math.min(8, Math.ceil(Math.log10(size / width)) + 2))
}
export const pct = (f) => (f >= 0.995 && f < 1 ? '>99%' : f > 0 && f < 0.005 ? '<1%' : `${Math.round(f * 100)}%`)

// "9.4 to 1", "more than 1,000 to 1"
export function odds(ratio) {
  if (!Number.isFinite(ratio) || ratio > 1000) return 'more than 1,000 to 1'
  return `${ratio >= 100 ? Math.round(ratio) : ratio >= 10 ? ratio.toFixed(0) : ratio.toFixed(1)} to 1`
}

export function blankProject() {
  return {
    format: FORMAT, version: 1, title: '', exampleId: null,
    xName: 'x', yName: 'y', xUnit: '', yUnit: '',
    rows: Array.from({ length: 6 }, () => ({ id: newId('r'), x: '', y: '', sd: '' })),
    models: [],
    settings: { logScale: false, noiseMode: 'estimate', noiseSd: '', lo: '', hi: '', step: '', count: 1, replicates: 1 },
  }
}

export function fromExample(ex) {
  const s = ex.settings
  return {
    ...blankProject(), title: ex.title, exampleId: ex.id, xName: ex.xName, yName: ex.yName, xUnit: ex.xUnit ?? '', yUnit: ex.yUnit ?? '',
    rows: ex.rows.map((r) => ({ id: newId('r'), x: String(r.x), y: String(r.y), sd: r.sd === undefined ? '' : String(r.sd) })),
    models: ex.models.map((m) => ({ ...m, on: true })),
    settings: { logScale: !!s.logScale, noiseMode: s.noise?.mode ?? 'estimate', noiseSd: s.noise?.sd ? String(s.noise.sd) : '',
      lo: String(s.range.lo), hi: String(s.range.hi), step: s.range.step ? String(s.range.step) : '', count: s.count ?? 1, replicates: s.replicates ?? 1 },
  }
}

// The range the planner searches when none is typed: the measured range widened by a quarter on each side, kept on the measured
// side of zero (a concentration or a temperature in kelvin does not go negative just because the range was widened). Values that
// are all above zero stay above zero: the range stops halfway between zero and the smallest one, because many laws (a power law,
// 1/x, a logarithm) have no value at zero, and a range that touched zero would keep them out of the search for rivals.
export function autoRange(xs) {
  const v = xs.filter(Number.isFinite)
  if (v.length < 2) return null
  const lo = Math.min(...v), hi = Math.max(...v)
  if (!(hi > lo)) return null
  const pad = 0.25 * (hi - lo)
  let a = lo - pad, b = hi + pad
  if (lo > 0 && a <= 0) a = lo / 2
  else if (lo === 0 && a < 0) a = 0
  if (hi < 0 && b >= 0) b = hi / 2
  else if (hi === 0 && b > 0) b = 0
  return { lo: Number(a.toPrecision(6)), hi: Number(b.toPrecision(6)) }
}

// The page's project as the engine wants it. Rows with an empty or unreadable cell are left out and counted.
export function toEngine(project) {
  const s = project.settings
  const rows = [], incomplete = []
  for (const r of project.rows) {
    const x = num(r.x), y = num(r.y), sd = num(r.sd)
    if (String(r.x ?? '').trim() === '' && String(r.y ?? '').trim() === '') continue // an empty line of the table
    if (Number.isFinite(x) && Number.isFinite(y)) rows.push({ x, y, sd: Number.isFinite(sd) ? sd : undefined, id: r.id })
    else incomplete.push(r.id)
  }
  const auto = autoRange(rows.map((r) => r.x))
  const lo = num(s.lo), hi = num(s.hi), step = num(s.step)
  const range = { lo: Number.isFinite(lo) ? lo : auto?.lo, hi: Number.isFinite(hi) ? hi : auto?.hi, step: step > 0 ? step : null }
  const noiseSd = num(s.noiseSd)
  const noise = s.noiseMode === 'given' && noiseSd > 0 ? { mode: 'given', sd: noiseSd } : s.noiseMode === 'column' ? { mode: 'column' } : { mode: 'estimate' }
  return {
    rows, incomplete, auto, xName: project.xName,
    models: project.models.filter((m) => m.on !== false).map((m) => ({ id: m.id, name: m.name, eq: m.eq, lawId: m.lawId })),
    settings: { logScale: !!s.logScale, noise, range: Number.isFinite(range.lo) && Number.isFinite(range.hi) ? range : null,
      count: Math.min(4, Math.max(1, Math.round(Number(s.count) || 1))), replicates: Math.min(20, Math.max(1, Math.round(Number(s.replicates) || 1))) },
  }
}

// The equation of an explanation as it is shown: a library law in its own symbols, a typed one as typed, without a leading
// "name =" (the page writes the name of what is measured in front of every equation itself).
export function equationOf(model) {
  const law = model.lawId ? lawById(model.lawId) : null
  return law ? { text: law.eq, symbol: symbolOf(law), law } : { text: String(model.eq ?? '').replace(/^[^=]*=\s*/, ''), symbol: null, law: null }
}

// The proposed points as a phrase: "260 K", "260 K, then 305 K", and "60 min, then again at 60 min" when the best second
// measurement is a repeat of the first.
export function pointsText(xs, unit = '') {
  const u = unit ? ` ${unit}` : ''
  return xs.map((x, i) => `${i === 0 ? '' : x === xs[i - 1] ? 'then again at ' : 'then '}${fmt(x)}${u}`).join(', ')
}

// A block pasted from a spreadsheet or a CSV file: columns split on tabs, semicolons, commas or runs of spaces (the first of
// those that the block uses), a header line kept if the first line is not numbers. Returns { header, rows: [[x, y, sd?]], skipped }.
export function parseTable(text) {
  const lines = String(text ?? '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  if (!lines.length) return { header: null, rows: [], skipped: 0 }
  const sep = lines.some((l) => l.includes('\t')) ? /\t/ : lines.some((l) => l.includes(';')) ? /;/
    : lines.some((l) => /,\s*[-+.\d]/.test(l) && !/^\s*[-+]?\d+,\d+\s+[-+]?\d/.test(l)) ? /,/ : /\s+/
  const cells = lines.map((l) => l.split(sep).map((c) => c.trim().replace(/^"|"$/g, '')))
  let header = null
  if (cells[0].slice(0, 2).some((c) => Number.isNaN(num(c)))) header = cells.shift()
  const rows = []
  let skipped = 0
  for (const c of cells) {
    const x = num(c[0]), y = num(c[1]), sd = num(c[2])
    if (Number.isFinite(x) && Number.isFinite(y)) rows.push(Number.isFinite(sd) ? [x, y, sd] : [x, y])
    else skipped++
  }
  return { header, rows, skipped }
}

const csvCell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))
export const toCsv = (lines) => lines.map((l) => l.map(csvCell).join(',')).join('\n') + '\n'

// A sheet for the bench: one line per proposed measurement, what each explanation expects there, and an empty column for the result.
export function labSheet(project, planning, letters) {
  const unit = (u) => (u ? ` (${u})` : '')
  const head = [`${project.xName}${unit(project.xUnit)}`, 'repeats', 'measured ' + project.yName + unit(project.yUnit)]
  const names = planning.picks[0]?.predictions.map((p) => p.id) ?? []
  for (const id of names) { const L = letters.get(id); head.push(`${L} expects`, `${L} low (90%)`, `${L} high (90%)`) }
  const lines = [head]
  for (const pk of planning.picks) {
    const line = [pk.x, planning.replicates, '']
    for (const p of pk.predictions) line.push(Number(p.value.toPrecision(5)), Number(p.low.toPrecision(5)), Number(p.high.toPrecision(5)))
    lines.push(line)
  }
  lines.push([])
  for (const m of project.models) if (letters.has(m.id)) lines.push([`${letters.get(m.id)} = ${m.name}: ${equationOf(m).text}`])
  lines.push(['The "expects" columns are predictions from fitted equations, not measurements.'])
  return toCsv(lines)
}

// A project file read back in. Anything that is not the expected shape is refused with a sentence, never half-loaded.
export function readProject(text) {
  let p
  try { p = JSON.parse(text) } catch { throw new Error('This file is not a project saved from this page (it is not JSON).') }
  if (!p || p.format !== FORMAT || !Array.isArray(p.rows) || !Array.isArray(p.models)) throw new Error('This file is not a project saved from this page.')
  const base = blankProject()
  const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' ? String(v) : '')
  return {
    ...base, title: str(p.title), exampleId: null, xName: str(p.xName, 40) || 'x', yName: str(p.yName, 40) || 'y', xUnit: str(p.xUnit, 40), yUnit: str(p.yUnit, 40),
    rows: p.rows.slice(0, 2000).map((r) => ({ id: newId('r'), x: str(r?.x, 40), y: str(r?.y, 40), sd: str(r?.sd, 40), added: !!r?.added, simulated: !!r?.simulated })),
    models: p.models.slice(0, 26).filter((m) => m && (typeof m.eq === 'string' || lawById(m.lawId)))
      .map((m) => ({ id: typeof m.id === 'string' && /^[\w:-]{1,60}$/.test(m.id) ? m.id : newId('m'), name: str(m.name, 80) || 'Explanation', eq: str(m.eq, 400),
        lawId: lawById(m.lawId) ? m.lawId : undefined, on: m.on !== false })),
    settings: { ...base.settings, ...Object.fromEntries(Object.entries(p.settings ?? {}).filter(([k]) => k in base.settings)
      .map(([k, v]) => [k, typeof base.settings[k] === 'boolean' ? !!v : typeof base.settings[k] === 'number' ? Number(v) || 1
        : k === 'noiseMode' ? (['estimate', 'given', 'column'].includes(v) ? v : 'estimate') : str(v, 40)])) },
  }
}
