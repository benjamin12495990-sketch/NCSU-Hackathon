// Rival explanations: the visitor gives measurements and the equation they believe; the page fits it, brings in other equations
// that explain the same measurements about as well, and marks the next measurement most likely to tell them apart. All of it
// runs in the browser (src/lib/rival/); nothing is trained and nothing is sent anywhere.
import { Component, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { analyse, findRivals, inputSymbol, surprise } from '../../lib/rival/engine.js'
import { DECIDED_SHARE, pText } from '../../lib/rival/evidence.js'
import { compile, isName } from '../../lib/rival/expr.js'
import { FAMILIES, LAWS, lawById, lawsOf, symbolOf } from '../../lib/rival/library.js'
import { EXAMPLES, exampleById, simulate } from '../../lib/rival/examples.js'
import { CHECKED, FITTER_NOTE, REFERENCES } from '../../lib/rival/references.js'
import { studyText } from '../../lib/rival/study.js'
import studySummary from '../../../research/rival_models/after_endsfirst/simulation_summary.json'
import fairSummary from '../../../research/rival_models/interior/simulation_summary.json'
import { LETTERS, MAX_MODELS, MAX_ROWS, STORE_KEY, aPct, blankProject, equationOf, fmt, fromExample, labSheet, newId, notNumber, num, numbers, odds, parseTable, pct, percent, pointsText, rangeDigits, readProject, resultRow, scatterText, toEngine, typicalError } from '../../lib/rival/project.js'
import RivalPlot, { HistoryChart } from './RivalPlot.jsx'
import { DASHES } from './dashes.js'
import './rival.css'

const EXAMPLE_IDS = EXAMPLES.map((e) => e.id)
const BARE = 'Type the number alone, without a unit.'
const stored = () => {
  try { const t = localStorage.getItem(STORE_KEY); if (t) return readProject(t, EXAMPLE_IDS) } catch { /* nothing saved, or not readable: start from the example */ }
  return fromExample(exampleById('misra'))
}
// What a person has put on the page: the filled rows and the listed explanations. Two projects with the same content are the same work.
const contentOf = (p) => JSON.stringify([p.rows.filter((r) => r.x !== '' || r.y !== '').map((r) => [r.x, r.y]), p.models.map((m) => (m.lawId ? [m.lawId] : [null, m.eq]))])
function download(name, text, type) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
const withUnit = (name, unit) => (unit ? `${name} (${unit})` : name)
const GUIDE = 'https://github.com/benjamin12495990-sketch/NCSU-Hackathon/blob/main/docs/RIVALS_GUIDE.md'
const stepCache = new Map() // the analysis of a given set of rows and explanations, so the history is not refitted on every keystroke
// Added results the history follows one by one: each is a full refit of every row, so a long history, or a short one over a
// large table, would stall every edit. At most 20, and fewer when the table is long (about 4000 rows refitted in all).
const historyLength = (rows) => Math.max(1, Math.min(20, Math.floor(4000 / Math.max(1, rows))))

// What the fit check found, worded by the test that was made: the size of the misses against the errors entered or against the
// scatter of repeats, or their pattern along the input. [passes, doubtful (p under 0.05), fails (p under 0.01)]
const FIT_WORDS = {
  'chi-square': ['its misses are no larger than your errors allow', 'its misses may be larger than your errors allow', 'its misses are larger than your errors allow'],
  'lack-of-fit F': ['its misses are no larger than the scatter of your repeats', 'its misses may be larger than the scatter of your repeats explains', 'its misses are larger than the scatter of your repeats explains'],
  runs: ['no pattern in its misses', 'its misses may follow a pattern', 'its misses follow a pattern'],
}
function fitLabel(row) {
  if (row.adequacy === 'untested') return ['plain', 'too few points to check the fit']
  const w = FIT_WORDS[row.misfitTest] ?? FIT_WORDS.runs
  if (row.adequacy === 'ok') return ['ok', row.misfitDoubled ? 'its misses are no larger than your errors allow, and show no pattern' : w[0]]
  return ['low', w[row.adequacy === 'poor' ? 2 : 1]]
}

function Swatch({ index, lead }) {
  return (
    <svg className={lead ? 'rv-swatch lead' : 'rv-swatch'} viewBox="0 0 34 10" aria-hidden="true">
      <line x1="1" x2="33" y1="5" y2="5" strokeDasharray={DASHES[index % DASHES.length]} />
    </svg>
  )
}

function ShareBar({ share }) {
  return (
    <span className="rv-share" title="Share of the evidence among the explanations listed">
      <span className="rv-sharebar"><span style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }} /></span>
      <span className="num">{pct(share)}</span>
    </span>
  )
}

function RivalPageInner({ onBack }) {
  const [project, setProject] = useState(stored)
  const [paste, setPaste] = useState('')
  const [pasteNote, setPasteNote] = useState(null)
  const [family, setFamily] = useState('generic')
  const [lawId, setLawId] = useState('line')
  const [custom, setCustom] = useState({ name: '', eq: '' })
  const [found, setFound] = useState(null)
  const [results, setResults] = useState({})
  const [free, setFree] = useState({ x: '', y: '' })
  const [resultSd, setResultSd] = useState('')
  const [compare, setCompare] = useState('')
  const [fileError, setFileError] = useState(null)
  const [simCount, setSimCount] = useState(0)
  const [simNote, setSimNote] = useState(null)
  const [view, setView] = useState('curves')

  useEffect(() => { try { localStorage.setItem(STORE_KEY, JSON.stringify(project)) } catch { /* private mode: nothing is kept */ } }, [project])

  const eng = useMemo(() => toEngine(project), [project])
  const shown = useDeferredValue(eng)
  const analysis = useMemo(() => { try { return analyse(shown) } catch (e) { return { failed: e.message } } }, [shown])
  // A search for rivals stays on screen while the measurements and the scatter setting are the ones it was made with; adding one
  // of the rivals it found does not close the list.
  const signature = useMemo(() => JSON.stringify([shown.rows.map((r) => [r.x, r.y, r.sd]), shown.settings.logScale, shown.settings.noise]), [shown])
  const listSig = useMemo(() => JSON.stringify(shown.models.map((m) => (m.lawId ? [m.lawId] : [null, m.eq, m.x]))), [shown])

  const example = exampleById(project.exampleId)
  const letters = useMemo(() => new Map(project.models.map((m, i) => [m.id, LETTERS[i % 26]])), [project.models])
  const order = useMemo(() => new Map(project.models.map((m, i) => [m.id, i])), [project.models])
  const rowFlags = useMemo(() => new Map(project.rows.map((r) => [r.id, !!r.added])), [project.rows])
  const simFlags = useMemo(() => new Map(project.rows.map((r) => [r.id, !!r.simulated])), [project.rows])
  const xName = project.xName || 'x', yName = project.yName || 'y'
  const xU = project.xUnit ? ` ${project.xUnit}` : '', yU = project.yUnit ? ` ${project.yUnit}` : ''
  const xd = shown.xDigits ?? 4
  const xText = (v) => fmt(v, xd) // an x of the plan, with the digits that tell neighbouring points apart
  const xLabel = withUnit(project.xName || 'x', project.xUnit), yLabel = withUnit(project.yName || 'y', project.yUnit)

  // How the shares moved with each measurement added on this page: the same analysis on the rows up to that point.
  const steps = useMemo(() => {
    const all = shown.rows.filter((r) => rowFlags.get(r.id))
    if (!all.length || analysis.failed) return []
    // only the last few added results are followed; any before them count with the starting measurements
    const added = all.slice(-historyLength(shown.rows.length)), before = all.length - added.length, followed = new Set(added.map((r) => r.id))
    const base = shown.rows.filter((r) => !followed.has(r.id))
    const at = (rows) => {
      const key = JSON.stringify([rows.map((r) => [r.x, r.y, r.sd]), shown.models, shown.settings.logScale, shown.settings.noise])
      if (!stepCache.has(key)) {
        if (stepCache.size > 300) stepCache.clear()
        stepCache.set(key, analyse({ ...shown, rows, settings: { ...shown.settings, range: null } }))
      }
      return stepCache.get(key)
    }
    return Array.from({ length: added.length + 1 }, (_, k) => {
      const last = k ? added[k - 1] : null
      return { n: before + k, shares: Object.fromEntries(at([...base, ...added.slice(0, k)]).entries.map((e) => [e.id, e.share])), x: last?.x ?? null, y: last?.y ?? null,
        simulated: last ? !!simFlags.get(last.id) : false,
        surprise: last ? surprise(at([...base, ...added.slice(0, k - 1)]), last.x, last.y) : null }
    })
  }, [shown, rowFlags, simFlags, analysis.failed])
  const stepName = (k) => (steps[k]?.simulated ? `simulated value ${steps[k].n}` : `added measurement ${steps[k]?.n ?? k}`)

  const patch = (p) => setProject((old) => ({ ...old, ...p }))
  const setting = (k, v) => setProject((old) => ({ ...old, settings: { ...old.settings, [k]: v } }))
  const editRow = (id, k, v) => setProject((old) => ({ ...old, rows: old.rows.map((r) => (r.id === id ? { ...r, [k]: v } : r)) }))
  const replaceAll = (next) => {
    // Ask before throwing away work: rows or explanations that are not the untouched example (or the empty start).
    const untouched = contentOf(project) === contentOf(example ? fromExample(example) : blankProject())
    if (!untouched && !window.confirm('Replace the measurements and explanations on this page? Save the project first if you want to keep them.')) return false
    setProject(next); setFound(null); setResults({}); setResultSd(''); setPaste(''); setPasteNote(null); setCompare(''); setFileError(null); setSimNote(null); setFree({ x: '', y: '' })
    return true
  }
  const full = project.models.length >= MAX_MODELS
  const addModel = (m) => setProject((old) => (old.models.length >= MAX_MODELS ? old : { ...old, models: [...old.models, { id: newId('m'), on: true, ...m }] }))
  const addLaw = (id) => { const law = lawById(id); if (law && !project.models.some((m) => m.lawId === id)) addModel({ name: law.name, lawId: id, eq: law.eq }) }
  // One row per value: a point measured three times is three rows, which is also what tells the page how large the scatter is.
  const record = (x, values, simulated) => {
    const xv = num(x), ys = [].concat(values)
    if (!Number.isFinite(xv) || !ys.length || !ys.every(Number.isFinite)) return
    if (project.rows.filter((r) => r.x !== '' || r.y !== '').length + ys.length > MAX_ROWS) { setSimNote(`Not added: the table holds at most ${MAX_ROWS} rows. Remove rows you no longer need, then add the result again.`); return }
    setProject((old) => {
      let rows = old.rows.filter((r) => r.x !== '' || r.y !== '')
      for (const y of ys) rows = [...rows, resultRow(xv, y, { simulated, ownErrors: old.settings.noiseMode === 'column', typed: resultSd, rows })]
      return { ...old, rows }
    })
    setPasteNote(null); setSimNote(null)
  }
  // A value drawn from the hidden law of a simulated example, once per planned repeat.
  const simulateAt = (x, times = 1) => {
    const values = Array.from({ length: times }, (_, k) => Number(simulate(example, x, 5000 + project.rows.length * 7 + simCount + k).toPrecision(4)))
    setSimCount(simCount + times)
    if (!values.every(Number.isFinite)) { setSimNote(`Nothing was simulated at ${xName} = ${fmt(x, 8)}${xU}: the hidden law of this example holds only ${example.truth.domain ?? 'in part of the range'}.`); return false }
    setSimNote(null); record(x, values, true)
    return true
  }
  const takePaste = (append) => {
    const t = parseTable(paste)
    if (!t.rows.length) { setPasteNote('No rows with two numbers were found in the pasted text.'); return }
    const room = MAX_ROWS - (append ? project.rows.filter((r) => r.x !== '' || r.y !== '').length : 0)
    if (room < 1) { setPasteNote(`Nothing was added: the table already holds ${MAX_ROWS} rows, the most it takes.`); return }
    const rows = t.rows.slice(0, room).map(([x, y, sd]) => ({ id: newId('r'), x: String(x), y: String(y), sd: sd === undefined ? '' : String(sd) }))
    const named = t.header && !append ? { xName: t.header[0]?.slice(0, 40) || 'x', yName: t.header[1]?.slice(0, 40) || 'y', xUnit: '', yUnit: '' } : {}
    setProject((old) => ({ ...old, ...named, exampleId: append ? old.exampleId : null, title: append ? old.title : '',
      rows: append ? [...old.rows.filter((r) => r.x !== '' || r.y !== ''), ...rows] : rows,
      settings: append ? old.settings : { ...old.settings, noiseMode: t.rows.every((r) => r.length === 3) ? 'column' : old.settings.noiseMode === 'column' ? 'estimate' : old.settings.noiseMode, lo: '', hi: '', step: '' } }))
    const first = t.rows[0]
    setPasteNote(`${t.rows.length} ${t.rows.length === 1 ? 'row' : 'rows'} read; the first as ${fmt(first[0], 8)} and ${fmt(first[1], 8)}${first.length === 3 ? ` ± ${fmt(first[2], 8)}` : ''}`
      + `${t.skipped ? `; ${t.skipped} ${t.skipped === 1 ? 'line' : 'lines'} skipped (not two numbers)` : ''}`
      + `${rows.length < t.rows.length ? `; only the first ${rows.length} were taken, because the table holds at most ${MAX_ROWS} rows` : ''}`
      + `${t.commaThree ? `; a comma followed by three digits was read as a decimal comma (1,200 as 1.2)` : ''}`
      + `${t.columns > 3 ? `; ${t.columns} columns were found and only the first three were used (input, value, error)` : ''}`
      + `${!append && t.rows.every((r) => r.length === 3) ? '; the third column was read as the error (±) of each row' : ''}`
      + `${!t.header ? '' : append ? '; the header line was not used, the columns keep their names' : `; columns named ${t.header.slice(0, 2).join(' and ')}`}.`)
    setPaste('')
  }
  // Several cells pasted into one cell of the table would land there as one unreadable text: hand them to the paste box.
  const cellPaste = (e) => {
    const t = e.clipboardData?.getData('text') ?? ''
    if (!/[\t\n]/.test(t.trim())) return
    e.preventDefault(); setPaste(t)
    setPasteNote('What you pasted has several cells, so it was put in the box “Paste from a spreadsheet”. Choose “Replace the table with this” or “Add to the table” there.')
  }
  const openFile = async (file) => {
    if (!file) return
    try {
      const text = await file.text(), p = readProject(text, EXAMPLE_IDS), n = JSON.parse(text).rows.length
      setFileError(null)
      if (replaceAll(p) && n > p.rows.length) setPasteNote(`Only the first ${p.rows.length} of the ${n} rows in this file were read: the table holds at most ${MAX_ROWS} rows.`)
    } catch (e) { setFileError({ message: e.message, project }) }
  }

  const customCheck = useMemo(() => {
    if (!custom.eq.trim()) return null
    try {
      const symbol = inputSymbol(custom.eq, project.xName)
      const m = compile(custom.eq, [symbol])
      return m.params.length ? { params: m.params, symbol, euler: !!m.euler } : { error: 'Nothing to fit: every name in this equation is the measured input or a number.' }
    } catch (e) { return { error: e.message } }
  }, [custom.eq, project.xName])
  const addCustom = () => {
    if (!customCheck || customCheck.error || full) return
    addModel({ name: custom.name.trim() || `My equation ${project.models.length + 1}`, eq: custom.eq.trim(), x: customCheck.symbol })
    setCustom({ name: '', eq: '' })
  }

  const s = project.settings
  const ok = !analysis.failed
  const entries = ok ? analysis.entries : []
  const entryOf = (id) => entries.find((e) => e.id === id)
  const verdict = ok ? analysis.judgement.verdict : null
  const ranked = ok ? analysis.judgement.ranked : []
  const leaderId = ranked.length > 1 ? ranked[0].id : null
  const leadShare = ranked[0]?.share ?? 0
  const planning = ok ? analysis.planning : null
  const picks = planning?.picks ?? []
  const noise = ok ? analysis.judgement.noise : null
  const settled = ranked.length > 1 && leadShare >= DECIDED_SHARE
  const stale = shown !== eng
  const usedRows = ok ? analysis.prep.used.length : 0
  const leftOut = ok ? analysis.prep.dropped : []
  const leftOutIds = new Set(leftOut.map((r) => r.id)), incompleteIds = new Set(eng.incomplete)
  const leftOutLog = leftOut.filter((r) => analysis.prep.log && !(r.y > 0)).length, leftOutSd = leftOut.length - leftOutLog
  const typicalSd = s.noiseMode === 'column' ? typicalError(project.rows) : null
  const reps = planning?.replicates ?? 1
  const range = shown.settings.range, prob = eng.problems
  const compareX = num(compare)
  const compareOut = Number.isFinite(compareX) && range && range.hi > range.lo && (compareX < range.lo || compareX > range.hi)
  // the point the plan looked at that is nearest to the one typed
  const compareAt = Number.isFinite(compareX) && !compareOut && planning?.curve?.length
    ? planning.curve.filter(Boolean).reduce((a, c) => (!a || Math.abs(c.x - compareX) < Math.abs(a.x - compareX) ? c : a), null) : null
  const compareMoved = compareAt && Math.abs(compareAt.x - compareX) > 1e-9 * Math.max(1, Math.abs(compareX))
  const rivalsFresh = found && found.signature === signature ? found : null
  const judged = project.models.filter((m) => entryOf(m.id)?.row?.judged)
  const twins = entries.filter((e) => e.twinOf)
  const unexpected = steps.map((st, k) => (st.surprise?.none ? k : -1)).filter((k) => k > 0)
  const assumedEnds = eng.auto ? [eng.assumed.lo && 'lo', eng.assumed.hi && 'hi'].filter(Boolean) : []
  // proposed points further outside the measured range than that range is wide: the plan trusts every equation all the way there
  const usedX = ok ? analysis.prep.used.map((r) => r.x) : []
  const minX = Math.min(...usedX), maxX = Math.max(...usedX)
  const farPicks = usedX.length > 1 && maxX > minX ? picks.map((pk, i) => (pk.x < minX - (maxX - minX) || pk.x > maxX + (maxX - minX) ? i + 1 : 0)).filter(Boolean) : []
  const dropped = planning?.dropped ?? []
  // on the log scale an error as large as its value says the row is nearly worthless, or that fractions were typed for errors
  const hugeErrors = s.noiseMode === 'column' && s.logScale ? project.rows.filter((r) => num(r.sd) > 0 && num(r.y) > 0 && num(r.sd) >= num(r.y)).length : 0
  const ownErrors = shown.settings.noise?.mode === 'column'
  // rows with a number like 1,200: read with a decimal comma (1.2), a thousand times too small if the comma separates thousands
  const commaRows = project.rows.filter((r) => [r.x, r.y, r.sd].some((v) => /^\s*[-+]?[1-9]\d{0,2},\d{3}\s*$/.test(String(v ?? '')))).length

  return (
    <div className="rv">
      <section className="card fam-head">
        <p className="note rv-kicker"><button type="button" className="chip" onClick={onBack}>← Concrete designer</button> A general tool: not tied to one family of materials</p>
        <h1>Rival explanations</h1>
        <p className="lede">
          You have a few measurements and an equation you believe explains them. This page fits it, brings in other equations that explain the same
          measurements about as well, and marks the one next measurement most likely to tell them apart. Enter the result and the odds update.
        </p>
        <div className="rv-bar">
          <label className="rv-inline">Example
            <select value={project.exampleId ?? ''} onChange={(e) => { const ex = exampleById(e.target.value); if (ex) replaceAll(fromExample(ex)) }} aria-label="Load an example">
              <option value="" disabled>Choose an example…</option>
              {EXAMPLES.map((ex) => <option key={ex.id} value={ex.id}>{ex.title}</option>)}
            </select>
          </label>
          <button type="button" className="quiet" onClick={() => replaceAll(blankProject())}>Start with my own data</button>
          <button type="button" className="quiet" onClick={() => download('rival-explanations-project.json', JSON.stringify(project, null, 1), 'application/json')}>Save project</button>
          <label className="quiet rv-file">Open project<input type="file" accept=".json,application/json" onChange={(e) => { openFile(e.target.files[0]); e.target.value = '' }} /></label>
        </div>
        <p className="note">New here? The <a href={GUIDE} target="_blank" rel="noreferrer">how-to guide</a> (opens in a new tab) walks through an example, then through using your own measurements.</p>
        <p className="note">What you enter stays in this browser and is not sent anywhere. It is still here when you come back, on this computer and browser; on a shared computer, press “Start with my own data” when you are done.</p>
        {/* a refused file is old news once the work on the page changes */}
        {fileError?.project === project && <p className="error" role="alert">{fileError.message}</p>}
        {example && (
          <p className="note rv-example">
            <strong>{example.kind === 'simulated' ? 'Simulated example.' : 'Example with real measurements.'}</strong> {example.blurb} {example.source} {example.rangeNote}
          </p>
        )}
      </section>

      <section className="card fam-section">
        <div className="sectionhead"><h2>1. Your measurements</h2><span className="note rv-count">{usedRows} usable {usedRows === 1 ? 'row' : 'rows'}{eng.incomplete.length ? `, ${eng.incomplete.length} incomplete` : ''}{leftOut.length ? `, ${leftOut.length} left out` : ''}</span></div>
        <div className="rv-two">
          <div>
            <div className="tablewrap rv-tablewrap">
              <table className="compact rv-table">
                <thead><tr><th>{xLabel}</th><th>{yLabel}</th>{s.noiseMode === 'column' && <th>± of {project.yName || 'y'}</th>}<th><span className="rv-sr">Remove</span></th></tr></thead>
                <tbody>
                  {project.rows.map((r, i) => (
                    <tr key={r.id} className={r.added ? 'rv-added' : undefined}>
                      <td><input className="rv-cell" value={r.x} aria-label={`${xName}, row ${i + 1}`} aria-invalid={notNumber(r.x)} onPaste={cellPaste} onChange={(e) => editRow(r.id, 'x', e.target.value)} /></td>
                      <td><input className="rv-cell" value={r.y} aria-label={`${yName}, row ${i + 1}`} aria-invalid={notNumber(r.y)} onPaste={cellPaste} onChange={(e) => editRow(r.id, 'y', e.target.value)} /></td>
                      {s.noiseMode === 'column' && <td><input className="rv-cell" inputMode="decimal" value={r.sd} aria-label={`error of ${yName}, row ${i + 1}`} aria-invalid={notNumber(r.sd)} onChange={(e) => editRow(r.id, 'sd', e.target.value)} /></td>}
                      <td className="rv-rowend">
                        {r.added && <span className="flag hot" title="Added in step 5 of this page">{r.simulated ? 'simulated' : 'added'}</span>}
                        {incompleteIds.has(r.id) && <span className="flag low" title="A cell of this row is empty or is not a number alone (a unit, or a space inside the number), so the row is not used">incomplete</span>}
                        {!stale && leftOutIds.has(r.id) && <span className="flag low" title="This row is not used in the fits; the note under the table says why">left out</span>}
                        <button type="button" className="rv-x" aria-label={`Remove row ${i + 1}`} onClick={() => patch({ rows: project.rows.filter((q) => q.id !== r.id) })}>×</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="rv-actions"><button type="button" className="chip" disabled={project.rows.length >= MAX_ROWS} onClick={() => patch({ rows: [...project.rows, { id: newId('r'), x: '', y: '', sd: '' }] })}>+ Add a row</button></p>
            {commaRows > 0 && <p className="note" role="status">In {commaRows} {commaRows === 1 ? 'row' : 'rows'} a number has a comma followed by three digits, like 1,200. The comma is read as a decimal comma: 1,200 is 1.2. If it separates thousands, type the number without it: 1200.</p>}
            {leftOutLog > 0 && <p className="note" role="status">{leftOutLog} {leftOutLog === 1 ? 'row is' : 'rows are'} left out: a value of zero or below cannot be used on the log scale.</p>}
            {leftOutSd > 0 && <p className="note" role="status">{leftOutSd} {leftOutSd === 1 ? 'row is' : 'rows are'} left out: no error (±) above zero is entered for {leftOutSd === 1 ? 'it' : 'them'}.</p>}
            {s.noiseMode === 'column' && s.logScale && <p className="note">Each ± is in {project.yUnit || `the unit of ${yName}`}, like the value beside it: not a fraction and not a percentage. The page divides it by its value to use it on the log scale.</p>}
            {hugeErrors > 0 && <p className="warn" role="status">In {hugeErrors} {hugeErrors === 1 ? 'row' : 'rows'} the error is as large as the value, or larger. Such a row tells a log-scale fit almost nothing. Check that the ± column holds errors in {project.yUnit || `the unit of ${yName}`}, not fractions.</p>}
          </div>
          <div className="rv-side">
            <div className="fields two">
              <div><label htmlFor="rv-xname">What you set (name)</label><input id="rv-xname" value={project.xName} onChange={(e) => patch({ xName: e.target.value.slice(0, 40) })} /></div>
              <div><label htmlFor="rv-xunit">Its unit</label><input id="rv-xunit" value={project.xUnit} onChange={(e) => patch({ xUnit: e.target.value.slice(0, 40) })} /></div>
            </div>
            <div className="fields two">
              <div><label htmlFor="rv-yname">What you measure (name)</label><input id="rv-yname" value={project.yName} onChange={(e) => patch({ yName: e.target.value.slice(0, 40) })} /></div>
              <div><label htmlFor="rv-yunit">Its unit</label><input id="rv-yunit" value={project.yUnit} onChange={(e) => patch({ yUnit: e.target.value.slice(0, 40) })} /></div>
            </div>
            <label htmlFor="rv-paste">Paste from a spreadsheet</label>
            <textarea id="rv-paste" className="rv-paste" rows="3" value={paste} placeholder={'Two columns, or three with the error of each value. A first line with the two names is used for the columns:\n1.0\t2.31\n2.0\t3.96'} onChange={(e) => setPaste(e.target.value)} />
            <p className="rv-actions">
              <button type="button" className="chip" disabled={!paste.trim()} onClick={() => takePaste(false)}>Replace the table with this</button>
              <button type="button" className="chip" disabled={!paste.trim()} onClick={() => takePaste(true)}>Add to the table</button>
            </p>
            {pasteNote && <p className="note" role="status">{pasteNote}</p>}
            <label className="rv-check"><input type="checkbox" checked={s.logScale} onChange={(e) => setting('logScale', e.target.checked)} /> The scatter grows with the value (fit on a log scale). Use for values that span orders of magnitude.</label>
            <label htmlFor="rv-noise">How uncertain is one measurement?</label>
            <div className="fields two">
              <select id="rv-noise" value={s.noiseMode} onChange={(e) => setting('noiseMode', e.target.value)}>
                <option value="estimate">Not known: estimate it from the scatter</option>
                <option value="given">Known, the same for every row</option>
                <option value="column">Known, a value for each row</option>
              </select>
              {s.noiseMode === 'given' && <input value={s.noiseSd} inputMode="decimal" aria-invalid={notNumber(s.noiseSd) || (s.noiseSd.trim() !== '' && !(num(s.noiseSd) > 0))} aria-label={s.logScale ? 'Standard deviation as a fraction of the value' : 'Standard deviation of one measurement'} placeholder={s.logScale ? 'as a fraction, e.g. 0.05' : `standard deviation, in ${project.yUnit || 'the unit of ' + (project.yName || 'y')}`} onChange={(e) => setting('noiseSd', e.target.value)} />}
            </div>
            {s.noiseMode === 'given' && s.noiseSd.trim() !== '' && !(num(s.noiseSd) > 0) && <p className="warn" role="alert">“{s.noiseSd}” is not a number above zero, so the scatter is estimated from the measurements instead. {BARE}</p>}
          </div>
        </div>
      </section>

      <section className="card fam-section">
        <div className="sectionhead"><h2>2. The explanations</h2><span className="note rv-count">{project.models.length} listed</span></div>
        {!project.models.length && <p className="note">Add the equation you believe, from the library or typed in. Then let the page look for rivals.</p>}
        <ul className="rv-models">
          {project.models.map((m, i) => {
            const e = entryOf(m.id), eq = equationOf(m), row = e?.row
            let adq = row?.judged ? fitLabel(row) : null
            // a passed check is no reassurance while a result that no explanation expected sits in the table
            if (adq && adq[0] === 'ok' && unexpected.length > 0) adq = ['plain', `${adq[1]}, but a result no explanation expected is in the table (step 3)`]
            return (
              <li key={m.id} className={m.on === false ? 'rv-model off' : 'rv-model'}>
                <div className="rv-modelhead">
                  <span className={m.id === leaderId ? 'rv-letter lead' : 'rv-letter'}>{letters.get(m.id)}</span>
                  <Swatch index={i} lead={m.id === leaderId} />
                  <strong className="rv-name">{m.name}</strong>
                  {m.on !== false && row?.judged && ranked.length > 1 && <ShareBar share={e.share} />}
                  <span className="rv-modelbtns">
                    <label className="rv-check small"><input type="checkbox" aria-label={`Include ${m.name} in the comparison`} checked={m.on !== false} onChange={(ev) => patch({ models: project.models.map((q) => (q.id === m.id ? { ...q, on: ev.target.checked } : q)) })} /> include</label>
                    <button type="button" className="rv-x" aria-label={`Remove ${m.name}`} onClick={() => patch({ models: project.models.filter((q) => q.id !== m.id) })}>×</button>
                  </span>
                </div>
                <p className="rv-eq"><code>{yName} = {eq.text}</code>{eq.symbol && eq.symbol !== xName ? <span className="note"> where {eq.symbol} is {xName}</span> : null}</p>
                {m.on === false ? <p className="note">Left out of the comparison.</p> : !e ? <p className="note">Working…</p> : e.error ? <p className="warn" role="alert">{e.error}</p> : (
                  <>
                    <p className="rv-params">
                      {e.base.params.map((p, j) => (
                        <span key={p} title={eq.law?.params.find((q) => q.name === p)?.about}>{p} = <b>{fmt(e.fit.theta[j])}</b>{Number.isFinite(e.se?.[j]) ? <span className="rv-se"> ± {fmt(e.se[j], 2)}</span> : null}</span>
                      ))}
                    </p>
                    <p className="rv-flags">
                      {e.twinOf && <span className="flag low">the same curve as {letters.get(e.twinOf)} for these measurements: the two are counted once, under {letters.get(e.twinOf)}</span>}
                      {!e.twinOf && !row?.judged && <span className="flag low">not judged: it has as many fitted numbers as there are measurements, so it passes through every point whatever the truth is</span>}
                      {e.fit.converged === false && <span className="flag low" title="The search for the best fitted numbers stopped before it had settled">the fit did not settle: read its numbers as rough</span>}
                      {row?.exact && <span className="flag low">passes through every point exactly</span>}
                      {adq && <span className={`flag ${adq[0]}`} title={row.pMisfit != null ? `${row.misfitTest} test, ${pText(row.pMisfit)}` : undefined}>{adq[1]}{row.pMisfit != null && row.adequacy !== 'ok' ? ` (${pText(row.pMisfit)})` : ''}</span>}
                      {e.fit.identifiable === false && <span className="flag low">these measurements do not pin down all its parameters</span>}
                      {e.fit.atBound?.some(Boolean) && <span className="flag plain">a parameter sits at its limit</span>}
                      {eq.law && <span className="flag plain" title={REFERENCES[eq.law.ref]?.cite}>{REFERENCES[eq.law.ref]?.short ?? 'textbook form'}</span>}
                    </p>
                  </>
                )}
              </li>
            )
          })}
        </ul>

        <div className="rv-add">
          <div>
            <h3>From the library</h3>
            <label htmlFor="rv-family" className="rv-sr">Kind of relationship</label>
            <select id="rv-family" value={family} onChange={(e) => { setFamily(e.target.value); setLawId(lawsOf(e.target.value)[0].id) }}>
              {FAMILIES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
            <label htmlFor="rv-law" className="rv-sr">Equation</label>
            <select id="rv-law" value={lawId} onChange={(e) => setLawId(e.target.value)}>
              {lawsOf(family).map((l) => <option key={l.id} value={l.id}>{l.name}: {l.eq}</option>)}
            </select>
            <p className="note">{FAMILIES.find((f) => f.id === family).hint}</p>
            <button type="button" className="quiet" disabled={full || project.models.some((m) => m.lawId === lawId)} onClick={() => addLaw(lawId)}>{project.models.some((m) => m.lawId === lawId) ? 'Already listed' : 'Add this equation'}</button>
          </div>
          <div>
            <h3>Your own equation</h3>
            <label htmlFor="rv-cname" className="rv-sr">Name</label>
            <input id="rv-cname" value={custom.name} placeholder="Name, e.g. My mechanism" onChange={(e) => setCustom({ ...custom, name: e.target.value.slice(0, 80) })} />
            <label htmlFor="rv-ceq" className="rv-sr">Equation</label>
            <input id="rv-ceq" className="rv-mono" value={custom.eq} placeholder={`a * exp(-b * ${isName(project.xName) ? project.xName : 'x'}) + c`} aria-invalid={!!customCheck?.error} onChange={(e) => setCustom({ ...custom, eq: e.target.value.slice(0, 400) })} onKeyDown={(e) => { if (e.key === 'Enter') addCustom() }} />
            <p className="note" role="status">
              {customCheck?.error ? <span className="rv-bad">{customCheck.error}</span>
                : customCheck ? <>Reads {customCheck.symbol} as {customCheck.symbol === xName ? 'the measured input' : `the measured input (${xName})`} and will fit {customCheck.params.length === 1 ? 'one number' : `${customCheck.params.length} numbers`}: {customCheck.params.join(', ')}. If one of these is a misspelt name, correct it first.{customCheck.euler ? ' The e in e^(…) is read as Euler’s number, 2.718….' : ''}</>
                : <>Write the measured input as x{isName(project.xName) && project.xName !== 'x' ? ` or ${project.xName}` : ''}; every other name is a number to fit. Use + − * / ^ and exp, ln, log10, sqrt, sin, cos, tanh, erf, a decimal point (2.5, not 2,5), and the right-hand side is enough: the page writes “{yName} =” in front.</>}
            </p>
            <button type="button" className="quiet" disabled={full || !customCheck || !!customCheck.error} onClick={addCustom}>Add my equation</button>
          </div>
          <div>
            <h3>Play devil’s advocate</h3>
            <p className="note">Fits the equations of the library ({LAWS.length}) to your measurements, as far as they have a value there, and shows those the data cannot rule out against your best one.</p>
            <button type="submit" disabled={!ok || usedRows < 4 || stale} onClick={() => setFound({ ...findRivals(eng, analysis), signature, listSig })}>Find rivals for me</button>
            {usedRows < 4 && <p className="note">Needs at least four measurements.</p>}
          </div>
        </div>
        {full && <p className="note" role="status">{MAX_MODELS} explanations are listed, which is the most this page compares at once. Remove one (the × on its card) to add another.</p>}
        {rivalsFresh && (
          <div className="rv-found" role="status">
            <p className="note">
              {rivalsFresh.tried} of the {rivalsFresh.counts.library} equations were fitted.
              {(() => { const c = rivalsFresh.counts; const parts = [c.listed && `${c.listed} ${c.listed === 1 ? 'is' : 'are'} already listed`, c.tooFew && `${c.tooFew} ${c.tooFew === 1 ? 'needs' : 'need'} more measurements than you have`, c.noValue && `${c.noValue} ${c.noValue === 1 ? 'has' : 'have'} no value at some of your ${xName} values, or could not be fitted`].filter(Boolean); return parts.length ? ` Of the others, ${parts.join('; ')}.` : '' })()}
              {rivalsFresh.listSig !== listSig ? ' The list of explanations has changed since this search; search again to refresh the comparisons below.' : ''}
            </p>
            {rivalsFresh.rivals.length === 0
              ? <p className="note">None that is not already listed (or the same curve as one listed) stays within 20 to 1 of your best explanation.</p>
              : (
                <>
                  <p className="note">{rivalsFresh.rivals.length === 1 ? 'This one is' : `These ${rivalsFresh.rivals.length} are`} not ruled out by your measurements:</p>
                  <ul className="findings">
                    {rivalsFresh.rivals.map((r) => (
                      <li key={r.lawId} className="rv-rival">
                        <span><strong>{r.name}</strong> <code>{yName} = {lawById(r.lawId).eq}</code>{symbolOf(lawById(r.lawId)) !== xName ? <span className="note"> where {symbolOf(lawById(r.lawId))} is {xName}</span> : null}<br />
                          <span className="note">
                            From the library’s group “{r.family}”.{r.also?.length ? ` The same equation is also listed there as ${r.also.join(', ')}.` : ''}{' '}
                            {r.ratioVsBest == null ? 'Nothing listed yet to compare it with.'
                              : r.ratioVsBest >= 3 ? `Ahead of ${r.vs} by ${odds(r.ratioVsBest)}.`
                              : r.ratioVsBest > 1 / 3 ? `No clear difference from ${r.vs} (${odds(Math.max(r.ratioVsBest, 1 / r.ratioVsBest))}).`
                              : `Behind ${r.vs} by ${odds(1 / r.ratioVsBest)}, which is not enough to rule it out.`}
                            {r.separation?.x != null ? ` The two differ most at ${xName} = ${fmt(r.separation.x)}${xU}, by ${fmt(r.separation.z, 2)} times the scatter of one measurement.` : ''}
                          </span>
                        </span>
                        <button type="button" className="chip" disabled={full || project.models.some((m) => m.lawId === r.lawId)} onClick={() => addLaw(r.lawId)}>{project.models.some((m) => m.lawId === r.lawId) ? 'Added' : 'Add'}</button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
          </div>
        )}
      </section>

      {analysis.failed && <p className="error" role="alert">The analysis stopped: {analysis.failed}</p>}

      {ok && (
        <section className={stale ? 'card fam-section rv-stale' : 'card fam-section'} aria-busy={stale}>
          <div className="sectionhead"><h2>3. Where things stand</h2></div>
          <p className="rv-verdict">{!project.models.length ? 'No explanation is listed yet. Add the equation you believe in step 2.' : !eng.models.length ? 'Every listed explanation is switched off. Tick “include” on at least one in step 2.'
            : verdict.level === 'single' && eng.models.length === 1 && project.models.length > 1 ? `Only one explanation is included, so there is nothing to compare ${ranked[0]?.name ?? 'it'} with. Tick “include” on another in step 2, or add a rival.`
            : verdict.sentence}</p>
          {((verdict.caveats ?? []).length > 0 || unexpected.length > 0 || twins.length > 0) && (
            <ul className="findings">
              {unexpected.map((k) => <li key={k} className="bad">{stepName(k).replace(/^./, (c) => c.toUpperCase())} ({xName} = {fmt(steps[k].x, 8)}{xU}) lay outside the 99% range of every listed explanation. The right explanation may not be on the list: check that measurement, and try “Find rivals for me”.{noise?.source === 'scatter' ? ' The estimate of the scatter now includes that result, so it has grown and the fit checks in step 2 are blunter than before.' : ''}</li>)}
              {(verdict.caveats ?? []).map((c) => <li key={c} className="bad">{c}</li>)}
              {twins.map((e) => <li key={e.id}>{letters.get(e.id)} ({e.name}) gives the same curve as {letters.get(e.twinOf)} ({entryOf(e.twinOf)?.name}) at every measurement and across the range, so the two are counted once and {letters.get(e.id)} has no row below. If they are meant as different explanations, they need different equations.</li>)}
            </ul>
          )}
          {judged.length > 0 && <p className="note rv-scrollcue">On a narrow screen, drag the tables and the plot sideways to see all of them.</p>}
          {judged.length > 0 && (
            <div className="tablewrap">
              <table className="compact">
                <thead>
                  <tr><th></th><th>Explanation</th><th title="How the evidence divides among the explanations listed; the shares add up to 100%">Share of the evidence</th>
                    <th className="num" title="How many numbers the equation leaves to be fitted">Fitted numbers</th>
                    <th className="num" title="The usual distance between a measurement and the fitted curve">Typical miss</th>
                    <th className="lab-detail num" title="Schwarz criterion: misfit plus a charge for each fitted number. Lower is better; the shares come from it">BIC</th>
                    <th className="lab-detail num" title="Akaike criterion, corrected for few points: a second score of the same kind, with a smaller charge. Lower is better">AICc</th>
                    <th className="lab-detail num" title="Chance of misses patterned at least this much if the explanation were right. Small means it misses in a systematic way">Misfit p</th>
                    <th className="lab-detail num" title="How many of the fitting runs, each from a different starting guess, ended at this same fit">Starts agreeing</th></tr>
                </thead>
                <tbody>
                  {ranked.map((r) => {
                    const e = entryOf(r.id)
                    return (
                      <tr key={r.id}>
                        <td><span className={r.id === leaderId ? 'rv-letter lead' : 'rv-letter'}>{letters.get(r.id)}</span></td>
                        <td className="wraps">{r.name}</td>
                        <td>{ranked.length > 1 ? <ShareBar share={r.share} /> : <span className="note">nothing to compare it with</span>}</td>
                        <td className="num">{r.p}</td>
                        <td className="num">{analysis.prep.known ? `${fmt(Math.sqrt(r.S / Math.max(1, r.n)), 3)} σ` : r.residualSd != null ? (analysis.prep.log ? (r.residualSd <= 0.3 ? percent(r.residualSd) : `×${fmt(Math.exp(r.residualSd), 2)}`) : fmt(r.residualSd, 3)) : '–'}</td>
                        <td className="lab-detail num">{fmt(r.bic, 5)}</td><td className="lab-detail num">{fmt(r.aicc, 5)}</td>
                        <td className="lab-detail num">{r.pMisfit != null ? (r.pMisfit < 0.001 ? '<0.001' : fmt(r.pMisfit, 2)) : '–'}</td>
                        <td className="lab-detail num">{e?.fit?.starts ? `${e.fit.starts.agreed} of ${e.fit.starts.tried}` : '–'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {judged.length > 0 && (
            <p className="note lab-detail">
              BIC and AICc are two scores that weigh how closely an equation follows the points against how many numbers it had to fit; lower is better. The shares come from BIC. AICc charges less for each fitted number and can rank the explanations differently: where it does, read the comparison as open.
              {' '}Typical miss: the usual distance between a measurement and the curve{analysis.prep.known ? ', in units of the error you entered (σ); about 1 is what a right explanation gives' : analysis.prep.log ? ', as a percentage of the value (as a factor, such as ×2.8, when it is large)' : `, in ${project.yUnit || `the unit of ${yName}`}`}.
              {' '}Misfit p: the p value of the fit check behind the label in step 2; small (under 0.05) means the curve misses the measurements in a way chance rarely produces. Starts agreeing: how many fitting runs from different starting guesses ended at this fit; a low count is common for equations with several fitted numbers and is not by itself a fault.
            </p>
          )}
          {noise?.sd > 0 && (
            <p className="note">
              Scatter of one measurement: {scatterText(noise.sd, analysis.prep.log, project.yUnit)}
              {noise.source === 'given' ? (ownErrors ? ': the middle value of the errors you entered, which is what the plan gives a measurement not made yet (where your own errors are larger, the ranges in step 4 are too narrow).' : ', as you entered it.') : noise.source === 'repeats' ? `, estimated from repeated measurements at the same ${xName}.` : `, estimated from how far the points lie from the best-supported curve (${noise.from}). If no listed explanation is right, this is too large.`}
              {' '}The shares add up to 100% over the explanations listed; they say nothing about explanations that are not listed.
            </p>
          )}
        </section>
      )}

      {ok && (
        <section className={stale ? 'card fam-section rv-stale' : 'card fam-section'} aria-busy={stale}>
          <div className="sectionhead"><h2>4. The measurement that would tell them apart</h2>
            {picks.length > 0 && <div className="sectionhead-actions"><button type="button" className="quiet" onClick={() => download('next-measurements.csv', '﻿' + labSheet(project, planning, letters), 'text/csv;charset=utf-8')}>Download lab sheet (CSV)</button></div>}
          </div>
          {verdict.unfit && picks.length > 0 && <p className="warn" role="status">The best supported explanation does not fit the measurements (step 3). The plan below only chooses between the curves listed, and all of them may be wrong: look for another explanation, or check the measurements, before spending a measurement on it.</p>}
          {picks.length > 0 ? (
            <p className="rv-verdict">
              {settled ? 'One explanation already holds at least 95% of the evidence. To test that lead, measure' : 'Measure'} at {xName} = {pointsText(picks.map((p) => p.x), project.xUnit, xd)}{reps > 1 ? `, ${reps} times each` : ''}.
              <span className="rv-sub"> {picks.length === 1 ? (reps > 1 ? `These ${reps} repeats together are` : 'This one measurement is') : `Together these ${picks.length} ${reps > 1 ? 'points' : 'measurements'} are`} expected to settle {pct(picks[picks.length - 1].frac)} of the open question{picks.length === 1 && !settled ? `, with ${aPct(picks[0].pDecide)} chance of leaving one explanation with at least 95%` : ''}.</span>
            </p>
          ) : planning.reason === 'decided' && verdict.unfit ? (
            <p className="rv-verdict">Nothing is planned: {ranked[0]?.name} is far ahead of the other explanations listed, but it does not fit the measurements itself (step 3), so the question is not settled.
              <span className="rv-sub"> Look for another explanation (“Find rivals for me” in step 2), or check the measurement that lies furthest from the curves.</span>
            </p>
          ) : planning.reason === 'decided' ? (
            <p className="rv-verdict">Nothing left to plan: among the explanations listed, the measurements already decide.
              {planning.check && <span className="rv-sub"> The hardest test of that verdict is at {xName} = {xText(planning.check.x)}{xU}, where {planning.check.leader} expects {fmt(planning.check.predictions[0].value)}{yU} and {planning.check.against} expects {fmt(planning.check.predictions[1].value)}{yU}. It is marked “check” in the plot. To make it, enter the result under “Another point” in step 5.{usedX.some((v) => Math.abs(v - planning.check.x) <= 1e-9 * Math.max(1, Math.abs(v))) ? ` You already have a measurement at that ${xName}; another one there repeats that test.` : ''}</span>}
            </p>
          ) : (
            <p className="note">
              {planning.reason === 'need-two' ? `A measurement can only be planned between at least two explanations that can be fitted and judged. ${usedRows < 4 ? 'Add a rival in step 2 (the search for rivals needs at least four measurements).' : 'Add a rival in step 2, or press “Find rivals for me”.'}`
                : planning.reason === 'need-noise' ? 'The size of the scatter is not known yet: add measurements, or enter how uncertain one measurement is in step 1.'
                : planning.reason === 'same-curve' ? 'No point is proposed: everywhere in this range the listed explanations predict practically the same value, so no single measurement there would tell them apart (the best one would settle less than a thousandth of the open question). Widen the range, plan repeats, or check whether two of them are the same equation under different names.'
                : planning.reason === 'no-usable-point' ? 'No point is proposed: at every point of this range at least one explanation has no value, or its curve is not pinned down by the measurements there. The note under the range says which.'
                : prob.order ? 'Nothing can be planned: the lowest value you can set is not below the highest. Correct the range below.'
                : 'Enter the lowest and highest value you can set, below.'}
            </p>
          )}
          {usedRows > 0 && leaderId && (
            <p className="rv-views">
              <button type="button" className="chip" aria-pressed={view === 'curves'} onClick={() => setView('curves')}>The fitted curves</button>
              <button type="button" className="chip" aria-pressed={view === 'diff'} onClick={() => setView('diff')}>Differences from {letters.get(leaderId)}, magnified</button>
            </p>
          )}
          {usedRows > 0 && <div className="rv-plotwrap"><RivalPlot analysis={analysis} eng={shown} letters={letters} order={order} rowFlags={rowFlags} xLabel={xLabel} yLabel={yLabel} compareX={Number.isFinite(compareX) ? compareX : null} leaderId={leaderId} mode={leaderId ? view : 'curves'} xDigits={xd} /></div>}
          <p className="note rv-legend">
            {project.models.filter((m) => !entryOf(m.id)?.error && m.on !== false).map((m) => <span key={m.id}><Swatch index={order.get(m.id)} lead={m.id === leaderId} /> {letters.get(m.id)} {m.name}</span>)}
            <span>Shaded around a curve: 90% range of that fitted curve (no shading where the measurements do not pin the curve down). Open circles: your measurements; filled: added on this page.{picks.length ? ' Numbered lines: where to measure next.' : ''}{!picks.length && planning?.check ? ' Line marked “check”: the hardest test of the verdict.' : ''}{Number.isFinite(compareX) && !compareOut ? ' Line marked “yours”: the point you typed.' : ''} A curve that leaves the frame carries its letter where it leaves.{view === 'diff' && leaderId ? ' Grey band along the flat line of the leader: where 90% of single measurements would fall if the leader were right.' : ''}</span>
          </p>
          <div className="rv-controls">
            <div><label htmlFor="rv-lo">Lowest {xName} you can set</label><input id="rv-lo" value={s.lo} aria-invalid={prob.lo || prob.order} placeholder={eng.auto ? `${fmt(eng.auto.lo, 6)} (assumed)` : 'a number'} onChange={(e) => setting('lo', e.target.value)} /></div>
            <div><label htmlFor="rv-hi">Highest</label><input id="rv-hi" value={s.hi} aria-invalid={prob.hi || prob.order} placeholder={eng.auto ? `${fmt(eng.auto.hi, 6)} (assumed)` : 'a number'} onChange={(e) => setting('hi', e.target.value)} /></div>
            <div><label htmlFor="rv-step">Smallest step (optional)</label><input id="rv-step" inputMode="decimal" value={s.step} aria-invalid={prob.step || prob.stepTooBig} placeholder="any value" onChange={(e) => setting('step', e.target.value)} /></div>
            <div><label htmlFor="rv-count">Measurements to plan</label><select id="rv-count" value={s.count} onChange={(e) => setting('count', Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select></div>
            <div><label htmlFor="rv-reps">Repeats at each point</label><select id="rv-reps" value={s.replicates} onChange={(e) => setting('replicates', Number(e.target.value))}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select></div>
            <div><label htmlFor="rv-compare">A point you had in mind</label><input id="rv-compare" value={compare} aria-invalid={notNumber(compare)} placeholder="compare with the proposal" onChange={(e) => setCompare(e.target.value)} /></div>
          </div>
          {prob.lo && <p className="warn" role="alert">“{s.lo}” is not a number, so the lowest value is {eng.auto ? `assumed (${fmt(eng.auto.lo, 6)})` : 'missing'}. {BARE}</p>}
          {prob.hi && <p className="warn" role="alert">“{s.hi}” is not a number, so the highest value is {eng.auto ? `assumed (${fmt(eng.auto.hi, 6)})` : 'missing'}. {BARE}</p>}
          {prob.order && <p className="warn" role="alert">The lowest value ({fmt(eng.settings.range.lo, 6)}{eng.assumed.lo ? ', assumed' : ''}) is not below the highest ({fmt(eng.settings.range.hi, 6)}{eng.assumed.hi ? ', assumed' : ''}), so nothing can be planned.</p>}
          {prob.step && <p className="warn" role="alert">“{s.step}” is not a step above zero, so it is not used: any value in the range can be proposed. {BARE}</p>}
          {prob.stepTooBig && <p className="warn" role="alert">The smallest step ({s.step}) is larger than the range, so it is not used: any value in the range can be proposed.</p>}
          {prob.fraction && <p className="warn" role="status">A listed equation is written for a fraction (0 to 1), but the range entered here reaches outside 0 to 1, where that equation has no meaning.</p>}
          {farPicks.length > 0 && <p className="warn" role="status">Proposed {farPicks.length === 1 ? `point ${farPicks[0]} lies` : `points ${farPicks.join(', ')} lie`} far outside what you measured ({xText(minX)} to {xText(maxX)}{xU}): further away than the whole measured range is wide. The plan trusts every listed equation all the way there. If you do not, narrow the range.</p>}
          {dropped.length > 0 && <p className="note">{dropped.map((d) => `${letters.get(d.id)} (${d.name})`).join(', ')} {dropped.length === 1 ? 'is' : 'are'} left out of the plan and of the table below: {dropped.length === 1 ? 'its share' : 'their shares'} of the evidence {dropped.length === 1 ? 'is' : 'are'} under 0.01%, too small to matter to the choice of the next measurement.</p>}
          {assumedEnds.length > 0 && !prob.order && (
            <p className="note">
              {assumedEnds.length === 2 ? `No range entered, so the page assumes one (${fmt(eng.auto.lo, 6)} to ${fmt(eng.auto.hi, 6)}${xU})` : `Only the ${assumedEnds[0] === 'lo' ? 'highest' : 'lowest'} value is entered, so the page assumes the ${assumedEnds[0] === 'lo' ? `lowest (${fmt(eng.auto.lo, 6)}${xU})` : `highest (${fmt(eng.auto.hi, 6)}${xU})`}`}:
              {' '}the measured range, widened at each end by a quarter of its width and stopped short of zero{eng.autoClipped ? ', and kept within 0 to 1 because a listed equation is written for a fraction' : ''}. Set both to what your equipment can reach: the proposal often sits at an end of the range.
            </p>
          )}
          {(planning?.leftOut?.by ?? []).map((g) => (
            <p key={`${g.id}|${g.why}`} className="note" role="status">
              {g.why === 'no-value'
                ? `${g.name} has no value at ${g.count} of the ${planning.leftOut.of} points the plan looked at (${xName} from ${xText(g.lo)} to ${xText(g.hi)}${xU}), so no measurement is proposed there.`
                : `The measurements do not pin down the curve of ${g.name} at ${g.count} of the ${planning.leftOut.of} points the plan looked at (${xName} from ${xText(g.lo)} to ${xText(g.hi)}${xU}): any result there would agree with it, so no measurement is proposed there.`}
            </p>
          ))}
          {compare.trim() !== '' && (
            <p className="note" role="status">
              {notNumber(compare) ? `“${compare}” is not a number, so no point is compared. ${BARE}`
                : compareOut ? `Your point, ${fmt(compareX, 8)}${xU}, is outside the range (${xText(range.lo)} to ${xText(range.hi)}${xU}), so it is not compared. Widen the range if you can measure there.`
                : !picks.length ? (planning?.reason === 'decided' ? 'Nothing is being planned now, because the measurements already decide among the explanations listed. So there is no proposal to compare your point with.' : 'There is no proposal yet to compare your point with.')
                : !compareAt || !Number.isFinite(compareAt.frac) ? `At ${xName} = ${compareAt ? xText(compareAt.x) : fmt(compareX, 8)}${xU} one of the explanations has no value or is not pinned down, so that point is not compared.`
                : (
                  <>
                    A measurement at {xName} = {xText(compareAt.x)}{xU}{compareMoved ? ` (the point the plan looked at nearest to the ${fmt(compareX, 8)} you typed)` : ''} is expected to settle <strong>{pct(compareAt.frac)}</strong> of the open question; the proposed point, <strong>{pct(picks[0].frac)}</strong>.
                    {compareAt.frac < 0.5 * picks[0].frac ? ' A result at your point is expected to tell less than half as much as one at the proposed point.' : compareAt.frac >= 0.9 * picks[0].frac ? ' Your point is expected to tell about as much as the proposed one.' : ''}
                  </>
                )}
            </p>
          )}
          {picks.length > 0 && (
            <div className="tablewrap">
              <table className="compact">
                <thead>
                  <tr><th className="num">#</th><th className="num">{xLabel}</th><th className="num" title="How much of the open question the measurements down to this line are expected to settle together">Settles (cumulative)</th><th className="num" title="Chance that the measurements down to this line leave one explanation with at least 95% of the evidence">Chance it decides</th>
                    {picks[0].predictions.map((p) => <th key={p.id} className="num">{letters.get(p.id)} expects <span className="rv-thsub">(90% range)</span></th>)}</tr>
                </thead>
                <tbody>
                  {picks.map((p, i) => (
                    <tr key={i}>
                      <td className="num">{i + 1}</td><td className="num"><strong>{xText(p.x)}</strong></td><td className="num">{pct(p.frac)}</td><td className="num">{pct(p.pDecide)}</td>
                      {p.predictions.map((q) => { const d = rangeDigits(q.value, q.low, q.high); return <td key={q.id} className="num">{fmt(q.value, Math.max(4, d))} <span className="rv-thsub">({fmt(q.low, d)} to {fmt(q.high, d)})</span></td> })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {picks.length > 0 && <p className="note">“Expects” values are predictions from the fitted equations, not measurements. Each range covers the uncertainty of the fitted curve and the scatter of {reps > 1 ? `the mean of ${reps} measurements` : 'one measurement'}; one result in ten is expected to fall outside the range of the right explanation. Where the ranges of two explanations do not overlap, the result will favour one of them whatever it is.{picks.length > 1 ? ' The figures for two or more points together are estimated from random draws, so their last digit is not exact.' : ''}</p>}
        </section>
      )}

      {ok && (
        <section className="card fam-section">
          <div className="sectionhead"><h2>5. Record the result</h2></div>
          <p className="note">Make the measurement, enter what you got ({BARE.toLowerCase().replace(/\.$/, '')}), and the page refits everything{picks.length || planning?.reason !== 'decided' ? ' and proposes the next one' : ''}. Stop when one explanation holds at least 95%, or when the fit check says none of them describes the data, or when the best measurement left would settle only a few percent: then the explanations cannot be told apart in the range you can reach, and that is the finding.{reps > 1 ? ` With ${reps} repeats planned at a point, enter all ${reps} values in its box, separated by spaces: each becomes a row of its own.` : ''}</p>
          <div className="rv-record">
            {s.noiseMode === 'column' && (
              <div className="rv-recordrow">
                <span className="rv-recordx">Error (±) of a new result</span>
                <input inputMode="decimal" value={resultSd} aria-label={`Error of a new result, in the unit of ${project.yName || 'y'}`} placeholder={typicalSd != null ? `${fmt(typicalSd, 3)} if left empty` : 'needed'} onChange={(e) => setResultSd(e.target.value)} />
                <span className="note">Each row has its own error here, so a new result needs one too{typicalSd != null ? ': left empty, it gets the middle value of the errors already entered' : ''}. It can be changed in the table afterwards.</span>
              </div>
            )}
            {picks.map((p, i) => {
              const key = `${i}|${p.x}`, text = results[key] ?? '', values = numbers(text)
              return (
                <div key={`${p.x}-${i}`} className="rv-recordrow">
                  <span className="rv-recordx">{picks.length > 1 ? `${i + 1}. ` : ''}{xName} = <strong>{xText(p.x)}</strong>{xU}</span>
                  <input value={text} aria-invalid={text.trim() !== '' && !values} aria-label={`Measured ${yName} at ${xName} = ${xText(p.x)}${picks.length > 1 ? `, proposed point ${i + 1}` : ''}`} placeholder={reps > 1 ? `the ${reps} values, separated by spaces` : `measured ${yLabel}`} onChange={(e) => setResults({ ...results, [key]: e.target.value })} />
                  <button type="button" className="quiet" disabled={!values} onClick={() => { record(p.x, values, false); setResults({ ...results, [key]: '' }) }}>{values?.length > 1 ? `Add these ${values.length} results` : 'Add this result'}</button>
                  {example?.truth && <button type="button" className="quiet" onClick={() => simulateAt(p.x, reps)}>Simulate it</button>}
                  {text.trim() !== '' && !values && <span className="rv-bad" role="alert">Not a number. {BARE}</span>}
                </div>
              )
            })}
            <div className="rv-recordrow">
              <span className="rv-recordx">Another point</span>
              <input value={free.x} aria-invalid={notNumber(free.x)} aria-label={`${xName} of another measurement`} placeholder={xLabel} onChange={(e) => setFree({ ...free, x: e.target.value })} />
              <input value={free.y} aria-invalid={notNumber(free.y)} aria-label={`Measured ${yName} at that point`} placeholder={`measured ${yLabel}`} onChange={(e) => setFree({ ...free, y: e.target.value })} />
              <button type="button" className="quiet" disabled={!Number.isFinite(num(free.x)) || !Number.isFinite(num(free.y))} onClick={() => { record(num(free.x), num(free.y), false); setFree({ x: '', y: '' }) }}>Add this point</button>
              {example?.truth && <button type="button" className="quiet" disabled={!Number.isFinite(num(free.x))} onClick={() => { if (simulateAt(num(free.x))) setFree({ x: '', y: '' }) }}>Simulate at this point</button>}
              {(notNumber(free.x) || notNumber(free.y)) && <span className="rv-bad" role="alert">Not a number. {BARE}</span>}
            </div>
          </div>
          {simNote && <p className="warn" role="alert">{simNote}</p>}
          {example?.truth && <p className="note">“Simulate it” draws a value at the proposed point from this example’s hidden law ({example.truth.text}); “Simulate at this point” does the same at the point you typed. A simulated value is not a measurement, and its row is marked “simulated”.</p>}
          {steps.length > 1 && (
            <>
              <h3>How the evidence moved</h3>
              <HistoryChart steps={steps} models={judged} letters={letters} order={order} leaderId={leaderId} />
              <div className="tablewrap">
                <table className="compact">
                  <thead><tr><th>After</th><th className="num">{xLabel}</th><th className="num">{yLabel}</th>{judged.map((m) => <th key={m.id} className="num">{letters.get(m.id)}</th>)}<th>Expected beforehand by</th></tr></thead>
                  <tbody>
                    {steps.map((st, i) => (
                      <tr key={i}><td>{i > 0 ? stepName(i) : st.n ? `the starting measurements and the first ${st.n} added` : 'the starting measurements'}</td><td className="num">{st.x == null ? '' : fmt(st.x, 8)}</td><td className="num">{st.y == null ? '' : fmt(st.y)}</td>
                        {judged.map((m) => <td key={m.id} className="num">{pct(st.shares[m.id] ?? 0)}</td>)}
                        <td>{!st.surprise ? '' : st.surprise.none ? <span className="flag low">none of them</span> : st.surprise.by.filter((b) => Math.abs(b.z) <= st.surprise.limit).map((b) => letters.get(b.id)).join(', ')}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="note">{steps[0].n ? `Only the last ${steps.length - 1} added results are followed one by one. ` : ''}Each letter’s column is its share of the evidence after that row. “Expected beforehand by” names the explanations whose 99% range for that result, from the fit made before it was added, contained it. That range is wider than the 90% ranges shown in step 4, so a result can fall outside a 90% range there and still be listed here.</p>
            </>
          )}
        </section>
      )}

      <section className="card fam-section caveat warn-box">
        <h2>How this can be wrong</h2>
        <ul>
          <li><strong>It only compares what is listed.</strong> The shares always add up to 100%, even when every listed equation is wrong. There are two guards, and both are weak: the check for a pattern in the misses, which rarely fires with fewer than about ten points, and a warning when an added measurement lies outside the 99% range of every listed explanation.</li>
          <li><strong>“Find rivals for me” can offer an equation that fits better than the right one.</strong> It tries every equation of the library, and with a handful of measurements one of them often fits these points a little better, by chance or because it contains the right equation with one more number to fit. “Ahead of … by N to 1” in its list means that it fits these points better, not that it is more likely to be right.</li>
          <li><strong>The shares are an approximation.</strong> They come from the Schwarz criterion (BIC), which assumes many measurements, equal odds beforehand and bell-shaped scatter. With a handful of points, read “9 to 1” as “leaning”, not as a probability to quote.</li>
          <li><strong>A flexible equation can be favoured for the wrong reason, and a rigid one too.</strong> BIC charges for each fitted number; that charge is a convention, not a law. The proposed measurement does not depend on it much; the shares do.</li>
          <li><strong>A rival that contains the right equation keeps it below 95%.</strong> When a listed rival is the right equation with one more number to fit, the right one can lead by at most the square root of the number of measurements to 1: 71% with 6 measurements, 76% with 10. Reaching 95% needs at least 361. Stop instead when the best measurement left would settle only a few percent.</li>
          <li><strong>The scatter is assumed to be the same everywhere</strong> (or the same percentage, on the log scale), independent from point to point, with no drift between sessions. A drifting instrument looks like evidence for the more flexible equation.</li>
          <li><strong>Far outside the measured range the fitted curves are extrapolations.</strong> The ranges shown use a straight-line approximation of each equation around its fitted numbers and can be too narrow there. The proposal often lands at the edge of the range you entered: check that your equipment and the equations are valid there.</li>
          <li><strong>The fitting can miss.</strong> For equations with many fitted numbers it may stop at a poor fit. {FITTER_NOTE}</li>
          <li><strong>Fitting best is not being true.</strong> An equation that wins here describes these measurements better than the others listed. Whether its mechanism is the real one is a separate question that a curve cannot answer.</li>
          <li><strong>The library equations are textbook forms.</strong> Of the {CHECKED.total} papers cited for them, a matching record was found in OpenAlex for {CHECKED.found}; the rest are the usual attributions, not looked up. The equations as written here were not compared with the papers’ text.</li>
        </ul>
      </section>

      <section className="card fam-section lab-detail">
        <h2>Method, checks and sources</h2>
        <p className="note"><strong>Fit.</strong> Weighted least squares by the Levenberg-Marquardt method ({REFERENCES.marquardt1963.short}) with exact derivatives, from several hundred screened starting points. {FITTER_NOTE}</p>
        <p className="note"><strong>Shares.</strong> exp(−BIC/2), normalised over the listed explanations ({REFERENCES.schwarz1978.short}); wording thresholds 3, 20 and 150 to 1 after {REFERENCES.kass1995.short}. The 95% “decided” mark is this page’s own choice and has no citation. Two listed explanations that give the same curve at every measurement and across the range are counted once.</p>
        <p className="note"><strong>Fit check.</strong> With a known scatter, a chi-square test; with repeated points, a lack-of-fit F test; otherwise an exact runs test on the signs of the misses ({REFERENCES.wald1940.short}).</p>
        <p className="note"><strong>Proposed measurement.</strong> The point with the largest expected information about which explanation is right: the mutual information between the explanation and the outcome ({REFERENCES.lindley1956.short}), the criterion {REFERENCES.box1967.short} introduced for choosing between mechanistic models. Several points are chosen one after another, each given the ones before; the figures for two or more points together come from random draws. A point where an explanation has no value, or where the measurements leave its curve undetermined, is not proposed.</p>
        <p className="note"><strong>Does the proposal help?</strong> {studyText(studySummary, studySummary, fairSummary)}</p>
        <p className="note"><strong>Sources.</strong> {Object.values(REFERENCES).filter((r) => r && r.cite).map((r) => r.cite).join(' · ')}</p>
      </section>
    </div>
  )
}

// A fault while drawing the page must not leave a blank site that comes back blank on every visit (the work is stored in the
// browser and would be loaded again). This catches it and offers the two ways out: save the stored work, or start empty.
class Safety extends Component {
  constructor(props) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(error) { return { error } }
  render() {
    if (!this.state.error) return this.props.children
    let saved = null
    try { saved = localStorage.getItem(STORE_KEY) } catch { /* storage is not available */ }
    const reset = () => { try { localStorage.removeItem(STORE_KEY) } catch { /* nothing to remove */ } this.setState({ error: null }) }
    return (
      <div className="rv">
        <section className="card fam-section" role="alert">
          <h1>Rival explanations</h1>
          <p className="warn">This page ran into a fault while working on what is entered, and stopped. That is a fault of the page, not of your data. Your work is still stored in this browser.</p>
          <p className="note">What it reported: {String(this.state.error?.message ?? this.state.error)}</p>
          <p className="rv-actions">
            {saved && <button type="button" onClick={() => download('rival-explanations-project.json', saved, 'application/json')}>Save my work to a file</button>}
            {' '}<button type="button" className="quiet" onClick={reset}>Start again with an empty page</button>
          </p>
          <p className="note">Saving first keeps the measurements and explanations. After starting again, “Open project” brings them back; if the page stops again, the last thing entered before it stopped is the likely cause.</p>
        </section>
      </div>
    )
  }
}

export default function RivalPage(props) {
  return <Safety><RivalPageInner {...props} /></Safety>
}
