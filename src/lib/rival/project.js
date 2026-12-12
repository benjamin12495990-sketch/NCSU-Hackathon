// What the rival-explanations page keeps between visits, and the small conversions around it: text typed into cells to numbers,
// a pasted spreadsheet block to rows, the page's project to the engine's input, and a lab sheet to take to the bench.
// Nothing here touches the browser, so it is tested with node.

import { forFraction, lawById, symbolOf } from './library.js'
import { ratioText } from './evidence.js'
import { inputSymbol } from './engine.js'
import { gridDigits } from './design.js'

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
export const MAX_MODELS = 12 // explanations that can be listed at once
export const MAX_ROWS = 2000 // rows the table takes: a paste beyond it is cut, with a note, and a saved file keeps no more
export const STORE_KEY = 'fd:rivals:v1'
export const FORMAT = 'rival-explanations-project'

let counter = 0
export const newId = (prefix) => `${prefix}-${Date.now().toString(36)}${(counter++).toString(36)}`

// A number typed by a person: "1,5" (decimal comma), "1.5e-3", "−2" (typographic minus). Blank or anything else is NaN: also a
// number with a unit after it ("60 min") or with a space inside ("1 200"), which could be read two ways.
export function num(text) {
  if (typeof text === 'number') return text
  let s = String(text ?? '').trim().replace(/[−–]/g, '-')
  if (s === '') return NaN
  if (/^[-+]?\d+,\d+(e[-+]?\d+)?$/i.test(s)) s = s.replace(',', '.')
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) ? Number(s) : NaN
}

// A number for display: four significant figures, no trailing zeros, powers of ten only when they are needed.
export function fmt(v, digits = 4) {
  if (v === null || v === undefined || Number.isNaN(v)) return '–'
  digits = Math.max(1, Math.min(15, Math.round(digits) || 4)) // whatever a caller computes, never outside what toPrecision takes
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
// A share or a chance. These are estimates, so the ends are never printed as certain: ">99%" and "<1%", not "100%" and "0%".
export const pct = (f) => (f >= 0.995 && f <= 1 ? '>99%' : f >= 0 && f < 0.005 ? '<1%' : `${Math.round(f * 100)}%`)
// A plain percentage (a scatter of 4%), with no such caps.
export const percent = (f) => (f > 0 && f < 0.0005 ? '<0.1%' : `${Number((f * 100).toPrecision(f < 0.1 ? 2 : 3))}%`)
// The scatter of one measurement, or a typical miss. On the log scale sd is a standard deviation of ln(value): up to about 30% it
// reads as a percentage of the value; beyond that a percentage misleads ("103% of the value"), and it is given as a factor.
export const scatterText = (sd, log, unit = '') => (!log ? `${fmt(sd, 3)}${unit ? ` ${unit}` : ''}` : sd <= 0.3 ? `${percent(sd)} of the value` : sd > Math.log(100) ? 'more than a factor of 100 either way' : `a factor of ${fmt(Math.exp(sd), 2)} either way`)
// "a 9% chance", "an 87% chance", "an 8% chance"
export const aPct = (f) => { const t = pct(f); return `${/^(8|11%|18%)/.test(t) ? 'an' : 'a'} ${t}` }
// Text typed where a number is wanted that is not one (blank is not a mistake).
export const notNumber = (text) => String(text ?? '').trim() !== '' && !Number.isFinite(num(text))
// The symbol a typed equation uses for the measured input, fixed when the equation is added (null if it has none yet).
export function symbolFor(eq, xName, stored) {
  try { return inputSymbol(eq, xName, stored) } catch { return null }
}

// "9.4 to 1", "more than 1,000 to 1"
export const odds = (ratio) => `${ratioText(ratio)} to 1`

// The middle value of the errors (±) entered so far. When each row carries its own error, a result recorded in step 5 needs one
// too, or the fit would leave it out; this is what it gets when the person types none.
export function typicalError(rows) {
  const v = rows.map((r) => num(r.sd)).filter((q) => q > 0).sort((a, b) => a - b)
  if (!v.length) return null
  const h = v.length >> 1
  return Number((v.length % 2 ? v[h] : 0.5 * (v[h - 1] + v[h])).toPrecision(6))
}

// The table row for a result recorded in step 5. ownErrors: each row carries its own error; typed: what the person typed for it.
export function resultRow(x, y, { simulated = false, ownErrors = false, typed = '', rows = [] } = {}) {
  const t = num(typed)
  const sd = !ownErrors ? '' : t > 0 ? String(t) : String(typicalError(rows) ?? '')
  return { id: newId('r'), x: String(x), y: String(y), sd, added: true, simulated: !!simulated }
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
    models: ex.models.map((m) => ({ ...m, on: true, ...(m.lawId ? {} : { x: symbolFor(m.eq, ex.xName) }) })),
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
  let lo = Infinity, hi = -Infinity
  for (const q of v) { if (q < lo) lo = q; if (q > hi) hi = q } // a loop, not Math.min(...v): a spread of many values overflows the stack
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
  let auto = autoRange(rows.map((r) => r.x))
  // A listed library equation written for a fraction has no meaning outside 0 to 1, so an assumed range does not leave it.
  const fraction = project.models.some((m) => m.on !== false && m.lawId && lawById(m.lawId) && forFraction(lawById(m.lawId)))
  let clipped = false
  if (auto && fraction && auto.lo < 1 && auto.hi > 0 && (auto.lo < 0 || auto.hi > 1)) { auto = { lo: Math.max(0, auto.lo), hi: Math.min(1, auto.hi) }; clipped = true }
  const lo = num(s.lo), hi = num(s.hi), step = num(s.step)
  const range = { lo: Number.isFinite(lo) ? lo : auto?.lo, hi: Number.isFinite(hi) ? hi : auto?.hi, step: step > 0 ? step : null }
  // What is wrong with the range as typed, for the page to say: a cell that is not a number, the two ends the wrong way round,
  // a step that does not fit between them.
  const span = range.hi - range.lo
  const problems = { lo: notNumber(s.lo), hi: notNumber(s.hi), step: notNumber(s.step) || (String(s.step ?? '').trim() !== '' && !(step > 0)),
    order: Number.isFinite(range.lo) && Number.isFinite(range.hi) && !(range.hi > range.lo), stepTooBig: step > 0 && span > 0 && step > span,
    // a range typed by the person that reaches outside 0 to 1 while an equation for a fraction is listed
    fraction: fraction && ((Number.isFinite(lo) && (lo < 0 || lo > 1)) || (Number.isFinite(hi) && (hi < 0 || hi > 1))) }
  if (problems.stepTooBig) range.step = null
  const noiseSd = num(s.noiseSd)
  const noise = s.noiseMode === 'given' && noiseSd > 0 ? { mode: 'given', sd: noiseSd } : s.noiseMode === 'column' ? { mode: 'column' } : { mode: 'estimate' }
  return {
    rows, incomplete, auto, xName: project.xName, problems, autoClipped: clipped,
    // which ends of the range the page assumed because none was typed (or what was typed is not a number)
    assumed: { lo: !Number.isFinite(lo) && auto != null, hi: !Number.isFinite(hi) && auto != null },
    xDigits: Number.isFinite(range.lo) && range.hi > range.lo ? gridDigits(range.lo, range.hi, range.step) : 4,
    models: project.models.filter((m) => m.on !== false).map((m) => ({ id: m.id, name: m.name, eq: m.eq, lawId: m.lawId, x: m.x })),
    settings: { logScale: !!s.logScale, noise, range: Number.isFinite(range.lo) && Number.isFinite(range.hi) ? range : null,
      count: Math.min(4, Math.max(1, Math.round(Number(s.count) || 1))), replicates: Math.min(5, Math.max(1, Math.round(Number(s.replicates) || 1))) },
  }
}

// The equation of an explanation as it is shown: a library law in its own symbols, a typed one as typed, without a leading
// "name =" (the page writes the name of what is measured in front of every equation itself).
export function equationOf(model) {
  const law = model.lawId ? lawById(model.lawId) : null
  return law ? { text: law.eq, symbol: symbolOf(law), law } : { text: String(model.eq ?? '').replace(/^[^=]*=\s*/, ''), symbol: model.x ?? null, law: null }
}

// The proposed points as a phrase: "260 K", "260 K, then 305 K", and "60 min, then again at 60 min" when the best second
// measurement is a repeat of the first.
export function pointsText(xs, unit = '', digits = 4) {
  const u = unit ? ` ${unit}` : ''
  return xs.map((x, i) => `${i === 0 ? '' : xs.indexOf(x) < i ? 'then again at ' : 'then '}${fmt(x, digits)}${u}`).join(', ')
}

// Several values typed into one box, one per repeat of a measurement: "16.4 16.9; 17,1". Returns the numbers, or null when a
// piece is not a number (nothing is recorded then, so no value is dropped silently).
export function numbers(text) {
  const parts = String(text ?? '').trim().split(/[\s;]+/).map((t) => t.replace(/,$/, '')).filter(Boolean)
  const v = parts.map(num)
  return parts.length && v.every(Number.isFinite) ? v : null
}

// A block pasted from a spreadsheet or a CSV file: columns split on tabs, semicolons, commas or runs of spaces (the first of
// those that the block uses), a header line kept if the first line is not numbers. Returns { header, rows: [[x, y, sd?]], skipped }.
export function parseTable(text) {
  const lines = String(text ?? '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  if (!lines.length) return { header: null, rows: [], skipped: 0, columns: 0, commaThree: 0 }
  // Tabs or semicolons decide when the block has them. Otherwise it is commas or runs of spaces, and a comma can also be a
  // decimal comma ("1 2,31"): the one that gives more lines with two numbers is taken (commas, when both give the same).
  const split = (sep) => lines.map((l) => (sep === ',' ? commaCells(l) : l.split(sep)).map((c) => c.trim().replace(/^"|"$/g, '')))
  const good = (cells) => cells.filter((c) => Number.isFinite(num(c[0])) && Number.isFinite(num(c[1]))).length
  let cells
  if (lines.some((l) => l.includes('\t'))) cells = split(/\t/)
  else if (lines.some((l) => l.includes(';'))) cells = split(/;/)
  else { const byComma = split(','), bySpace = split(/\s+/); cells = good(bySpace) > good(byComma) ? bySpace : byComma }
  // A first line that is not numbers is a header only if it has a letter in it: "1,234.5" is a number this page cannot read
  // (a thousands separator), and that line is counted as skipped, not taken for the names of the columns.
  let header = null
  if (cells[0].slice(0, 2).some((c) => Number.isNaN(num(c))) && cells[0].slice(0, 2).some((c) => /\p{L}/u.test(c))) header = cells.shift()
  const rows = []
  let skipped = 0
  for (const c of cells) {
    const x = num(c[0]), y = num(c[1]), sd = num(c[2])
    if (Number.isFinite(x) && Number.isFinite(y)) rows.push(Number.isFinite(sd) ? [x, y, sd] : [x, y])
    else skipped++
  }
  // columns: the most cells found in one line, so the page can say that a fourth column and beyond were not used;
  // commaThree: cells like 1,200, read with a decimal comma (1.2), so the page can say how they were read
  return { header, rows, skipped, columns: cells.reduce((m, c) => Math.max(m, c.filter((v) => v !== '').length), 0),
    commaThree: cells.reduce((n, c) => n + c.slice(0, 3).filter((v) => /^[-+]?[1-9]\d{0,2},\d{3}$/.test(v)).length, 0) }
}

// The cells of a comma-separated line. A comma inside quotes stays in its cell: a CSV file written with decimal commas quotes
// its numbers ("1,5","2,5").
function commaCells(line) {
  const cells = ['']
  let quoted = false
  for (const ch of line) {
    if (ch === '"') quoted = !quoted
    if (ch === ',' && !quoted) cells.push('')
    else cells[cells.length - 1] += ch
  }
  return cells
}

// Text that a spreadsheet would run as a formula (it starts with = + - or @ and is not a number) gets an apostrophe in front.
const csvSafe = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) && !Number.isFinite(Number(v)) ? `'${v}` : String(v))
const csvCell = (v) => { const t = csvSafe(v); return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t }
// CRLF line ends, as spreadsheet programs on Windows expect; the page adds a byte-order mark when it downloads the file
export const toCsv = (lines) => lines.map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n'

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
export function readProject(text, exampleIds = []) {
  let p
  try { p = JSON.parse(text) } catch { throw new Error('This file is not a project saved from this page (it is not JSON).') }
  if (!p || p.format !== FORMAT || !Array.isArray(p.rows) || !Array.isArray(p.models)) throw new Error('This file is not a project saved from this page.')
  const base = blankProject()
  const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' ? String(v) : '')
  const xName = str(p.xName, 40) || 'x'
  // a cell longer than 40 characters is cut and marked "…", so it reads as not a number (outlined, row incomplete) and is never
  // taken for a different number
  const cell = (v) => { const t = str(v); return t.length > 40 ? `${t.slice(0, 39)}…` : t }
  const seen = new Set()
  const idOf = (m) => { const id = typeof m.id === 'string' && /^[\w:-]{1,60}$/.test(m.id) && !seen.has(m.id) ? m.id : newId('m'); seen.add(id); return id }
  const whole = (v, max) => Math.min(max, Math.max(1, Math.round(Number(v) || 1)))
  return {
    // The example a project was started from is kept (its source note, and for the simulated one its "simulated" label and
    // buttons, must survive a reload); an id this page does not know is dropped.
    ...base, title: str(p.title), exampleId: exampleIds.includes(p.exampleId) ? p.exampleId : null, xName, yName: str(p.yName, 40) || 'y', xUnit: str(p.xUnit, 40), yUnit: str(p.yUnit, 40),
    rows: p.rows.slice(0, MAX_ROWS).map((r) => ({ id: newId('r'), x: cell(r?.x), y: cell(r?.y), sd: cell(r?.sd), added: !!r?.added, simulated: !!r?.simulated })),
    models: p.models.slice(0, MAX_MODELS).filter((m) => m && (typeof m.eq === 'string' || lawById(m.lawId)))
      .map((m) => { const eq = str(m.eq, 400), lawId = lawById(m.lawId) ? m.lawId : undefined
        return { id: idOf(m), name: str(m.name, 80) || 'Explanation', eq, lawId, on: m.on !== false, ...(lawId ? {} : { x: symbolFor(eq, xName, str(m.x, 40)) }) } }),
    settings: { ...base.settings, ...Object.fromEntries(Object.entries(p.settings ?? {}).filter(([k]) => k in base.settings)
      .map(([k, v]) => [k, typeof base.settings[k] === 'boolean' ? v === true : k === 'count' ? whole(v, 4) : k === 'replicates' ? whole(v, 5)
        : k === 'noiseMode' ? (['estimate', 'given', 'column'].includes(v) ? v : 'estimate') : str(v, 40)])) },
  }
}
