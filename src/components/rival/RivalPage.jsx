// Rival explanations: the visitor gives measurements and the equation they believe; the page fits it, brings in other equations
// that explain the same measurements about as well, and marks the next measurement most likely to tell them apart. All of it
// runs in the browser (src/lib/rival/); nothing is trained and nothing is sent anywhere.
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { analyse, findRivals, inputSymbol, surprise } from '../../lib/rival/engine.js'
import { DECIDED_SHARE } from '../../lib/rival/evidence.js'
import { compile } from '../../lib/rival/expr.js'
import { FAMILIES, LAWS, lawById, lawsOf } from '../../lib/rival/library.js'
import { EXAMPLES, exampleById, simulate } from '../../lib/rival/examples.js'
import { CHECKED, FITTER_NOTE, REFERENCES } from '../../lib/rival/references.js'
import { studyText } from '../../lib/rival/study.js'
import studySummary from '../../../research/rival_models/simulation_summary.json'
import studyPosthoc from '../../../research/rival_models/posthoc_surprise/simulation_summary.json'
import { LETTERS, STORE_KEY, blankProject, equationOf, fmt, fromExample, labSheet, newId, num, odds, parseTable, pct, pointsText, rangeDigits, readProject, toEngine } from '../../lib/rival/project.js'
import RivalPlot, { HistoryChart } from './RivalPlot.jsx'
import { DASHES } from './dashes.js'
import './rival.css'

const stored = () => {
  try { const t = localStorage.getItem(STORE_KEY); if (t) return readProject(t) } catch { /* nothing saved, or not readable: start from the example */ }
  return fromExample(exampleById('misra'))
}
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

const ADEQUACY = {
  ok: ['ok', 'no pattern in its misses'],
  suspect: ['low', 'its misses may follow a pattern'],
  poor: ['low', 'its misses follow a pattern'],
  untested: ['plain', 'too few points to check the fit'],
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

export default function RivalPage({ onBack }) {
  const [project, setProject] = useState(stored)
  const [paste, setPaste] = useState('')
  const [pasteNote, setPasteNote] = useState(null)
  const [family, setFamily] = useState('generic')
  const [lawId, setLawId] = useState('line')
  const [custom, setCustom] = useState({ name: '', eq: '' })
  const [found, setFound] = useState(null)
  const [results, setResults] = useState({})
  const [free, setFree] = useState({ x: '', y: '' })
  const [compare, setCompare] = useState('')
  const [fileError, setFileError] = useState(null)
  const [simCount, setSimCount] = useState(0)
  const [view, setView] = useState('curves')

  useEffect(() => { try { localStorage.setItem(STORE_KEY, JSON.stringify(project)) } catch { /* private mode: nothing is kept */ } }, [project])

  const eng = useMemo(() => toEngine(project), [project])
  const shown = useDeferredValue(eng)
  const analysis = useMemo(() => { try { return analyse(shown) } catch (e) { return { failed: e.message } } }, [shown])
  const signature = useMemo(() => JSON.stringify([shown.rows.map((r) => [r.x, r.y, r.sd]), shown.models, shown.settings]), [shown])

  const example = exampleById(project.exampleId)
  const letters = useMemo(() => new Map(project.models.map((m, i) => [m.id, LETTERS[i % 26]])), [project.models])
  const order = useMemo(() => new Map(project.models.map((m, i) => [m.id, i])), [project.models])
  const rowFlags = useMemo(() => new Map(project.rows.map((r) => [r.id, !!r.added])), [project.rows])
  const xLabel = withUnit(project.xName || 'x', project.xUnit), yLabel = withUnit(project.yName || 'y', project.yUnit)

  // How the shares moved with each measurement added on this page: the same analysis on the rows up to that point.
  const steps = useMemo(() => {
    const added = shown.rows.filter((r) => rowFlags.get(r.id))
    if (!added.length || analysis.failed) return []
    const base = shown.rows.filter((r) => !rowFlags.get(r.id))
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
      return { shares: Object.fromEntries(at([...base, ...added.slice(0, k)]).entries.map((e) => [e.id, e.share])), x: last?.x ?? null, y: last?.y ?? null,
        surprise: last ? surprise(at([...base, ...added.slice(0, k - 1)]), last.x, last.y) : null }
    })
  }, [shown, rowFlags, analysis.failed])

  const patch = (p) => setProject((old) => ({ ...old, ...p }))
  const setting = (k, v) => setProject((old) => ({ ...old, settings: { ...old.settings, [k]: v } }))
  const editRow = (id, k, v) => setProject((old) => ({ ...old, rows: old.rows.map((r) => (r.id === id ? { ...r, [k]: v } : r)) }))
  const replaceAll = (next) => {
    const touched = project.rows.some((r) => r.x !== '' || r.y !== '') && !(example && JSON.stringify(fromExample(example).rows.map((r) => [r.x, r.y])) === JSON.stringify(project.rows.map((r) => [r.x, r.y])))
    if (touched && !window.confirm('Replace the measurements and explanations on this page? Save the project first if you want to keep them.')) return
    setProject(next); setFound(null); setResults({}); setPaste(''); setPasteNote(null); setCompare(''); setFileError(null)
  }
  const addModel = (m) => setProject((old) => (old.models.length >= 12 ? old : { ...old, models: [...old.models, { id: newId('m'), on: true, ...m }] }))
  const addLaw = (id) => { const law = lawById(id); if (law && !project.models.some((m) => m.lawId === id)) addModel({ name: law.name, lawId: id, eq: law.eq }) }
  const record = (x, y, simulated) => {
    if (!Number.isFinite(num(x)) || !Number.isFinite(num(y))) return
    setProject((old) => ({ ...old, rows: [...old.rows.filter((r) => r.x !== '' || r.y !== ''), { id: newId('r'), x: String(x), y: String(y), sd: '', added: true, simulated: !!simulated }] }))
    setFound(null)
  }
  const takePaste = (append) => {
    const t = parseTable(paste)
    if (!t.rows.length) { setPasteNote('No rows with two numbers were found in the pasted text.'); return }
    const rows = t.rows.map(([x, y, sd]) => ({ id: newId('r'), x: String(x), y: String(y), sd: sd === undefined ? '' : String(sd) }))
    const named = t.header && !append ? { xName: t.header[0]?.slice(0, 40) || 'x', yName: t.header[1]?.slice(0, 40) || 'y', xUnit: '', yUnit: '' } : {}
    setProject((old) => ({ ...old, ...named, exampleId: append ? old.exampleId : null, title: append ? old.title : '',
      rows: append ? [...old.rows.filter((r) => r.x !== '' || r.y !== ''), ...rows] : rows,
      settings: append ? old.settings : { ...old.settings, noiseMode: t.rows.every((r) => r.length === 3) ? 'column' : old.settings.noiseMode === 'column' ? 'estimate' : old.settings.noiseMode, lo: '', hi: '', step: '' } }))
    setPasteNote(`${rows.length} rows read${t.skipped ? `, ${t.skipped} lines skipped (not two numbers)` : ''}${t.header ? `; columns named ${t.header.slice(0, 2).join(' and ')}` : ''}.`)
    setPaste(''); setFound(null)
  }
  const openFile = async (file) => {
    if (!file) return
    try { const p = readProject(await file.text()); setFileError(null); replaceAll(p) } catch (e) { setFileError(e.message) }
  }

  const customCheck = useMemo(() => {
    if (!custom.eq.trim()) return null
    try {
      const m = compile(custom.eq, [inputSymbol(custom.eq, project.xName)])
      return m.params.length ? { params: m.params } : { error: 'Nothing to fit: every name in this equation is the measured input or a number.' }
    } catch (e) { return { error: e.message } }
  }, [custom.eq, project.xName])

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
  const leftOutLog = leftOut.filter((r) => analysis.prep.log && !(r.y > 0)).length, leftOutSd = leftOut.length - leftOutLog
  const compareX = num(compare)
  const compareAt = Number.isFinite(compareX) && planning?.curve?.length
    ? planning.curve.filter((c) => c && Number.isFinite(c.frac)).reduce((a, c) => (!a || Math.abs(c.x - compareX) < Math.abs(a.x - compareX) ? c : a), null) : null
  const rivalsFresh = found && found.signature === signature ? found : null
  const judged = project.models.filter((m) => entryOf(m.id)?.row?.judged)
  const unexpected = steps.map((st, k) => (st.surprise?.none ? k : -1)).filter((k) => k > 0)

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
        <p className="note">New here? The <a href={GUIDE}>how-to guide</a> walks through an example, then through using your own measurements.</p>
        {fileError && <p className="error" role="alert">{fileError}</p>}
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
                      <td><input className="rv-cell" inputMode="decimal" value={r.x} aria-label={`${project.xName || 'x'}, row ${i + 1}`} aria-invalid={r.x !== '' && Number.isNaN(num(r.x))} onChange={(e) => editRow(r.id, 'x', e.target.value)} /></td>
                      <td><input className="rv-cell" inputMode="decimal" value={r.y} aria-label={`${project.yName || 'y'}, row ${i + 1}`} aria-invalid={r.y !== '' && Number.isNaN(num(r.y))} onChange={(e) => editRow(r.id, 'y', e.target.value)} /></td>
                      {s.noiseMode === 'column' && <td><input className="rv-cell" inputMode="decimal" value={r.sd} aria-label={`error of ${project.yName || 'y'}, row ${i + 1}`} onChange={(e) => editRow(r.id, 'sd', e.target.value)} /></td>}
                      <td className="rv-rowend">
                        {r.added && <span className="flag hot" title="Added in step 5 of this page">{r.simulated ? 'simulated' : 'added'}</span>}
                        <button type="button" className="rv-x" aria-label={`Remove row ${i + 1}`} onClick={() => patch({ rows: project.rows.filter((q) => q.id !== r.id) })}>×</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="rv-actions"><button type="button" className="chip" onClick={() => patch({ rows: [...project.rows, { id: newId('r'), x: '', y: '', sd: '' }] })}>+ Add a row</button></p>
            {leftOutLog > 0 && <p className="note" role="status">{leftOutLog} {leftOutLog === 1 ? 'row is' : 'rows are'} left out: a value of zero or below cannot be used on the log scale.</p>}
            {leftOutSd > 0 && <p className="note" role="status">{leftOutSd} {leftOutSd === 1 ? 'row is' : 'rows are'} left out: no error (±) above zero is entered for {leftOutSd === 1 ? 'it' : 'them'}.</p>}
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
            <textarea id="rv-paste" className="rv-paste" rows="3" value={paste} placeholder={'Two columns, or three with the error of each value:\n1.0\t2.31\n2.0\t3.96'} onChange={(e) => setPaste(e.target.value)} />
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
              {s.noiseMode === 'given' && <input value={s.noiseSd} inputMode="decimal" aria-label={s.logScale ? 'Standard deviation as a fraction of the value' : 'Standard deviation of one measurement'} placeholder={s.logScale ? 'as a fraction, e.g. 0.05' : `standard deviation, in ${project.yUnit || 'the unit of ' + (project.yName || 'y')}`} onChange={(e) => setting('noiseSd', e.target.value)} />}
            </div>
          </div>
        </div>
      </section>

      <section className="card fam-section">
        <div className="sectionhead"><h2>2. The explanations</h2><span className="note rv-count">{project.models.length} listed</span></div>
        {!project.models.length && <p className="note">Add the equation you believe, from the library or typed in. Then let the page look for rivals.</p>}
        <ul className="rv-models">
          {project.models.map((m, i) => {
            const e = entryOf(m.id), eq = equationOf(m), row = e?.row
            const adq = row?.judged ? ADEQUACY[row.adequacy] : null
            return (
              <li key={m.id} className={m.on === false ? 'rv-model off' : 'rv-model'}>
                <div className="rv-modelhead">
                  <span className={m.id === leaderId ? 'rv-letter lead' : 'rv-letter'}>{letters.get(m.id)}</span>
                  <Swatch index={i} lead={m.id === leaderId} />
                  <strong className="rv-name">{m.name}</strong>
                  {m.on !== false && row?.judged && ranked.length > 1 && <ShareBar share={e.share} />}
                  <span className="rv-modelbtns">
                    <label className="rv-check small"><input type="checkbox" checked={m.on !== false} onChange={(ev) => patch({ models: project.models.map((q) => (q.id === m.id ? { ...q, on: ev.target.checked } : q)) })} /> include</label>
                    <button type="button" className="rv-x" aria-label={`Remove ${m.name}`} onClick={() => patch({ models: project.models.filter((q) => q.id !== m.id) })}>×</button>
                  </span>
                </div>
                <p className="rv-eq"><code>{project.yName || 'y'} = {eq.text}</code>{eq.symbol && eq.symbol !== project.xName ? <span className="note"> where {eq.symbol} is {project.xName || 'x'}</span> : null}</p>
                {m.on === false ? <p className="note">Left out of the comparison.</p> : !e ? <p className="note">Working…</p> : e.error ? <p className="warn" role="alert">{e.error}</p> : (
                  <>
                    <p className="rv-params">
                      {e.base.params.map((p, j) => (
                        <span key={p} title={eq.law?.params.find((q) => q.name === p)?.about}>{p} = <b>{fmt(e.fit.theta[j])}</b>{Number.isFinite(e.se?.[j]) ? <span className="rv-se"> ± {fmt(e.se[j], 2)}</span> : null}</span>
                      ))}
                    </p>
                    <p className="rv-flags">
                      {!row?.judged && <span className="flag low">not judged: it passes through every point, so its scatter cannot be estimated</span>}
                      {adq && <span className={`flag ${adq[0]}`} title={row.pMisfit != null ? `${row.misfitTest} test, p = ${fmt(row.pMisfit, 2)}` : undefined}>{adq[1]}{row.pMisfit != null && row.adequacy !== 'ok' ? ` (p = ${fmt(row.pMisfit, 2)})` : ''}</span>}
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
            <button type="button" className="quiet" disabled={project.models.some((m) => m.lawId === lawId)} onClick={() => addLaw(lawId)}>Add this equation</button>
          </div>
          <div>
            <h3>Your own equation</h3>
            <label htmlFor="rv-cname" className="rv-sr">Name</label>
            <input id="rv-cname" value={custom.name} placeholder="Name, e.g. My mechanism" onChange={(e) => setCustom({ ...custom, name: e.target.value.slice(0, 80) })} />
            <label htmlFor="rv-ceq" className="rv-sr">Equation</label>
            <input id="rv-ceq" className="rv-mono" value={custom.eq} placeholder={`a * exp(-b * ${/^[A-Za-z_]\w*$/.test(project.xName) ? project.xName : 'x'}) + c`} aria-invalid={!!customCheck?.error} onChange={(e) => setCustom({ ...custom, eq: e.target.value.slice(0, 400) })} />
            <p className="note" role="status">
              {customCheck?.error ? <span className="rv-bad">{customCheck.error}</span>
                : customCheck ? <>Will fit: {customCheck.params.join(', ')}.</>
                : <>Write the measured input as x{/^[A-Za-z_]\w*$/.test(project.xName) && project.xName !== 'x' ? ` or ${project.xName}` : ''}; every other name is a number to fit. Use + − * / ^ and exp, ln, log10, sqrt, sin, cos, tanh, erf.</>}
            </p>
            <button type="button" className="quiet" disabled={!customCheck || !!customCheck.error} onClick={() => { addModel({ name: custom.name.trim() || `My equation ${project.models.length + 1}`, eq: custom.eq.trim() }); setCustom({ name: '', eq: '' }) }}>Add my equation</button>
          </div>
          <div>
            <h3>Play devil’s advocate</h3>
            <p className="note">Fits every equation in the library ({LAWS.length}, those with up to four fitted numbers) to your measurements and shows those the data cannot rule out against your best one.</p>
            <button type="submit" disabled={!ok || usedRows < 4 || stale} onClick={() => setFound({ ...findRivals(eng, analysis), signature })}>Find rivals for me</button>
            {usedRows < 4 && <p className="note">Needs at least four measurements.</p>}
          </div>
        </div>
        {rivalsFresh && (
          <div className="rv-found" role="status">
            {rivalsFresh.rivals.length === 0
              ? <p className="note">{rivalsFresh.tried} library equations were fitted. None that is not already listed (or the same curve as one listed) stays within 20 to 1 of your best explanation.</p>
              : (
                <>
                  <p className="note">{rivalsFresh.tried} library equations were fitted. These {rivalsFresh.rivals.length === 1 ? 'one is' : `${rivalsFresh.rivals.length} are`} not ruled out by your measurements:</p>
                  <ul className="findings">
                    {rivalsFresh.rivals.map((r) => (
                      <li key={r.lawId} className="rv-rival">
                        <span><strong>{r.name}</strong> <code>{lawById(r.lawId).eq}</code><br />
                          <span className="note">
                            {r.ratioVsBest == null ? 'Nothing listed yet to compare it with.'
                              : r.ratioVsBest >= 3 ? `Ahead of ${r.vs} by ${odds(r.ratioVsBest)}.`
                              : r.ratioVsBest > 1 / 3 ? `No clear difference from ${r.vs} (${odds(Math.max(r.ratioVsBest, 1 / r.ratioVsBest))}).`
                              : `Behind ${r.vs} by ${odds(1 / r.ratioVsBest)}, which is not enough to rule it out.`}
                            {r.separation?.x != null ? ` The two differ most at ${project.xName || 'x'} = ${fmt(r.separation.x)}, by ${fmt(r.separation.z, 2)} times the scatter of one measurement.` : ''}
                          </span>
                        </span>
                        <button type="button" className="chip" disabled={project.models.some((m) => m.lawId === r.lawId)} onClick={() => addLaw(r.lawId)}>Add</button>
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
          <p className="rv-verdict">{!project.models.length ? 'No explanation is listed yet. Add the equation you believe in step 2.' : !eng.models.length ? 'Every listed explanation is switched off. Tick “include” on at least one in step 2.' : verdict.sentence}</p>
          {((verdict.caveats ?? []).length > 0 || unexpected.length > 0) && (
            <ul className="findings">
              {unexpected.map((k) => <li key={k} className="bad">Added measurement {k} ({project.xName || 'x'} = {fmt(steps[k].x)}) lay outside the 99% range of every listed explanation. The right explanation may not be on the list: check that measurement, and try “Find rivals for me”.</li>)}
              {(verdict.caveats ?? []).map((c) => <li key={c} className="bad">{c}</li>)}
            </ul>
          )}
          {judged.length > 0 && (
            <div className="tablewrap">
              <table className="compact">
                <thead>
                  <tr><th></th><th>Explanation</th><th>Share of the evidence</th><th className="num">Fitted numbers</th><th className="num">Typical miss</th>
                    <th className="lab-detail num">BIC</th><th className="lab-detail num">AICc</th><th className="lab-detail num">Misfit p</th><th className="lab-detail num">Starts agreeing</th></tr>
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
                        <td className="num">{analysis.prep.known ? `${fmt(Math.sqrt(r.S / Math.max(1, r.n)), 3)} σ` : r.residualSd != null ? (analysis.prep.log ? pct(r.residualSd) : fmt(r.residualSd, 3)) : '–'}</td>
                        <td className="lab-detail num">{fmt(r.bic, 5)}</td><td className="lab-detail num">{fmt(r.aicc, 5)}</td>
                        <td className="lab-detail num">{r.pMisfit != null ? fmt(r.pMisfit, 2) : '–'}</td>
                        <td className="lab-detail num">{e?.fit?.starts ? `${e.fit.starts.agreed} of ${e.fit.starts.tried}` : '–'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {noise?.sd > 0 && (
            <p className="note">
              Scatter of one measurement: {analysis.prep.log ? pct(noise.sd) + ' of the value' : `${fmt(noise.sd, 3)}${project.yUnit ? ' ' + project.yUnit : ''}`}
              {noise.source === 'given' ? ', as you entered it.' : noise.source === 'repeats' ? `, estimated from repeated measurements at the same ${project.xName || 'x'}.` : `, estimated from how far the points lie from the best-supported curve (${noise.from}). If no listed explanation is right, this is too large.`}
              {' '}The shares add up to 100% over the explanations listed; they say nothing about explanations that are not listed.
            </p>
          )}
        </section>
      )}

      {ok && (
        <section className={stale ? 'card fam-section rv-stale' : 'card fam-section'} aria-busy={stale}>
          <div className="sectionhead"><h2>4. The measurement that would tell them apart</h2>
            {picks.length > 0 && <div className="sectionhead-actions"><button type="button" className="quiet" onClick={() => download('next-measurements.csv', labSheet(project, planning, letters), 'text/csv')}>Download lab sheet (CSV)</button></div>}
          </div>
          {picks.length > 0 ? (
            <p className="rv-verdict">
              {settled ? 'The listed explanations are already told apart. To test that verdict hardest, measure' : 'Measure'} at {project.xName || 'x'} = {pointsText(picks.map((p) => p.x), project.xUnit)}{planning.replicates > 1 ? `, ${planning.replicates} times each` : ''}.
              <span className="rv-sub"> {picks.length === 1 ? 'This one measurement is' : `Together these ${picks.length} are`} expected to settle {pct(picks[picks.length - 1].frac)} of the open question{picks.length === 1 && !settled ? `, with a ${pct(picks[0].pDecide)} chance of leaving one explanation with at least 95%` : ''}.</span>
            </p>
          ) : planning.reason === 'decided' ? (
            <p className="rv-verdict">Nothing left to plan: among the explanations listed, the measurements already decide.
              {planning.check && <span className="rv-sub"> The hardest test of that verdict is at {project.xName || 'x'} = {fmt(planning.check.x)}{project.xUnit ? ` ${project.xUnit}` : ''}, where {planning.check.leader} expects {fmt(planning.check.predictions[0].value)} and {planning.check.against} expects {fmt(planning.check.predictions[1].value)}.</span>}
            </p>
          ) : (
            <p className="note">
              {planning.reason === 'need-two' ? 'A measurement can only be planned between at least two explanations that can be fitted and judged. Add a rival in step 2, or press “Find rivals for me”.'
                : planning.reason === 'need-noise' ? 'The size of the scatter is not known yet: add measurements, or enter how uncertain one measurement is in step 1.'
                : 'Enter the lowest and highest value you can set, below.'}
            </p>
          )}
          {usedRows > 0 && leaderId && (
            <p className="rv-views">
              <button type="button" className="chip" aria-pressed={view === 'curves'} onClick={() => setView('curves')}>The fitted curves</button>
              <button type="button" className="chip" aria-pressed={view === 'diff'} onClick={() => setView('diff')}>Differences from {letters.get(leaderId)}, magnified</button>
            </p>
          )}
          {usedRows > 0 && <RivalPlot analysis={analysis} eng={shown} letters={letters} order={order} rowFlags={rowFlags} xLabel={xLabel} yLabel={yLabel} compareX={Number.isFinite(compareX) ? compareX : null} leaderId={leaderId} mode={leaderId ? view : 'curves'} />}
          <p className="note rv-legend">
            {project.models.filter((m) => !entryOf(m.id)?.error && m.on !== false).map((m) => <span key={m.id}><Swatch index={order.get(m.id)} lead={m.id === leaderId} /> {letters.get(m.id)} {m.name}</span>)}
            <span>Shaded around a curve: 90% range of that fitted curve. Open circles: your measurements; filled: added on this page. Numbered lines: where to measure next.{view === 'diff' && leaderId ? ' Grey band: where 90% of single measurements would fall if the leader were right.' : ''}</span>
          </p>
          <div className="rv-controls">
            <div><label htmlFor="rv-lo">Lowest {project.xName || 'x'} you can set</label><input id="rv-lo" inputMode="decimal" value={s.lo} placeholder={eng.auto ? `${fmt(eng.auto.lo)} (assumed)` : ''} onChange={(e) => setting('lo', e.target.value)} /></div>
            <div><label htmlFor="rv-hi">Highest</label><input id="rv-hi" inputMode="decimal" value={s.hi} placeholder={eng.auto ? `${fmt(eng.auto.hi)} (assumed)` : ''} onChange={(e) => setting('hi', e.target.value)} /></div>
            <div><label htmlFor="rv-step">Smallest step (optional)</label><input id="rv-step" inputMode="decimal" value={s.step} placeholder="any value" onChange={(e) => setting('step', e.target.value)} /></div>
            <div><label htmlFor="rv-count">Measurements to plan</label><select id="rv-count" value={s.count} onChange={(e) => setting('count', Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select></div>
            <div><label htmlFor="rv-reps">Repeats at each point</label><select id="rv-reps" value={s.replicates} onChange={(e) => setting('replicates', Number(e.target.value))}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select></div>
            <div><label htmlFor="rv-compare">A point you had in mind</label><input id="rv-compare" inputMode="decimal" value={compare} placeholder="compare with the proposal" onChange={(e) => setCompare(e.target.value)} /></div>
          </div>
          {(s.lo === '' || s.hi === '') && eng.auto && <p className="note">No range entered, so the page assumes the measured range widened by a quarter on each side. Set it to what your equipment can reach: the proposal often sits at an end of the range.</p>}
          {compareAt && picks.length > 0 && (
            <p className="note" role="status">
              A measurement at {project.xName || 'x'} = {fmt(compareAt.x)}{project.xUnit ? ` ${project.xUnit}` : ''} is expected to settle <strong>{pct(compareAt.frac)}</strong> of the open question; the proposed point, <strong>{pct(picks[0].frac)}</strong>.
              {compareAt.frac < 0.05 && picks[0].frac >= 0.1 ? ' At your point the listed explanations predict nearly the same value, so the result would agree with all of them.'
                : compareAt.frac < 0.5 * picks[0].frac ? ' At your point the predictions of the listed explanations lie closer together, so the result is less likely to tell them apart.' : ''}
            </p>
          )}
          {picks.length > 0 && (
            <div className="tablewrap">
              <table className="compact">
                <thead>
                  <tr><th className="num">#</th><th className="num">{xLabel}</th><th className="num">Settles (cumulative)</th><th className="num">Chance it decides</th>
                    {picks[0].predictions.map((p) => <th key={p.id} className="num">{letters.get(p.id)} expects <span className="rv-thsub">(90% range)</span></th>)}</tr>
                </thead>
                <tbody>
                  {picks.map((p, i) => (
                    <tr key={i}>
                      <td className="num">{i + 1}</td><td className="num"><strong>{fmt(p.x)}</strong></td><td className="num">{pct(p.frac)}</td><td className="num">{pct(p.pDecide)}</td>
                      {p.predictions.map((q) => { const d = rangeDigits(q.value, q.low, q.high); return <td key={q.id} className="num">{fmt(q.value, Math.max(4, d))} <span className="rv-thsub">({fmt(q.low, d)} to {fmt(q.high, d)})</span></td> })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {picks.length > 0 && <p className="note">“Expects” values are predictions from the fitted equations, not measurements. Each range covers the uncertainty of the fitted curve and the scatter of {planning.replicates > 1 ? `the mean of ${planning.replicates} measurements` : 'one measurement'}. Where the ranges of two explanations do not overlap, the result will favour one of them whatever it is.</p>}
        </section>
      )}

      {ok && (
        <section className="card fam-section">
          <div className="sectionhead"><h2>5. Record the result</h2></div>
          <p className="note">Make the measurement, enter what you got, and the page refits everything and proposes the next one. Stop when one explanation holds at least 95%, or when the fit check says none of them describes the data.</p>
          <div className="rv-record">
            {picks.map((p, i) => (
              <div key={`${p.x}-${i}`} className="rv-recordrow">
                <span className="rv-recordx">{project.xName || 'x'} = <strong>{fmt(p.x)}</strong></span>
                <input inputMode="decimal" value={results[`${i}|${p.x}`] ?? ''} aria-label={`Measured ${project.yName || 'y'} at ${project.xName || 'x'} = ${fmt(p.x)}${picks.length > 1 ? `, proposed point ${i + 1}` : ''}`} placeholder={`measured ${yLabel}`} onChange={(e) => setResults({ ...results, [`${i}|${p.x}`]: e.target.value })} />
                <button type="button" className="quiet" disabled={!Number.isFinite(num(results[`${i}|${p.x}`]))} onClick={() => { record(p.x, num(results[`${i}|${p.x}`]), false); setResults({ ...results, [`${i}|${p.x}`]: '' }) }}>Add this result</button>
                {example?.truth && <button type="button" className="quiet" onClick={() => { record(p.x, Number(simulate(example, p.x, 5000 + project.rows.length * 7 + simCount).toPrecision(4)), true); setSimCount(simCount + 1) }}>Simulate it</button>}
              </div>
            ))}
            <div className="rv-recordrow">
              <span className="rv-recordx">Another point</span>
              <input inputMode="decimal" value={free.x} aria-label={`${project.xName || 'x'} of another measurement`} placeholder={xLabel} onChange={(e) => setFree({ ...free, x: e.target.value })} />
              <input inputMode="decimal" value={free.y} aria-label={`Measured ${project.yName || 'y'} at that point`} placeholder={`measured ${yLabel}`} onChange={(e) => setFree({ ...free, y: e.target.value })} />
              <button type="button" className="quiet" disabled={!Number.isFinite(num(free.x)) || !Number.isFinite(num(free.y))} onClick={() => { record(num(free.x), num(free.y), false); setFree({ x: '', y: '' }) }}>Add</button>
              {example?.truth && <button type="button" className="quiet" disabled={!Number.isFinite(num(free.x))} onClick={() => { record(num(free.x), Number(simulate(example, num(free.x), 5000 + project.rows.length * 7 + simCount).toPrecision(4)), true); setSimCount(simCount + 1); setFree({ x: '', y: '' }) }}>Simulate it</button>}
            </div>
          </div>
          {example?.truth && <p className="note">“Simulate it” draws a value from this example’s hidden law ({example.truth.text}). A simulated value is not a measurement.</p>}
          {steps.length > 1 && (
            <>
              <h3>How the evidence moved</h3>
              <HistoryChart steps={steps} models={judged} letters={letters} order={order} leaderId={leaderId} />
              <div className="tablewrap">
                <table className="compact">
                  <thead><tr><th>After</th><th className="num">{xLabel}</th><th className="num">{yLabel}</th>{judged.map((m) => <th key={m.id} className="num">{letters.get(m.id)}</th>)}<th>Expected beforehand by</th></tr></thead>
                  <tbody>
                    {steps.map((st, i) => (
                      <tr key={i}><td>{i === 0 ? 'the starting measurements' : `added measurement ${i}`}</td><td className="num">{st.x == null ? '' : fmt(st.x)}</td><td className="num">{st.y == null ? '' : fmt(st.y)}</td>
                        {judged.map((m) => <td key={m.id} className="num">{pct(st.shares[m.id] ?? 0)}</td>)}
                        <td>{!st.surprise ? '' : st.surprise.none ? <span className="flag low">none of them</span> : st.surprise.by.filter((b) => Math.abs(b.z) <= st.surprise.limit).map((b) => letters.get(b.id)).join(', ')}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      <section className="card fam-section caveat warn-box">
        <h2>How this can be wrong</h2>
        <ul>
          <li><strong>It only compares what is listed.</strong> The shares always add up to 100%, even when every listed equation is wrong. The only guard is the check for a pattern in the misses, and with fewer than about ten points that check rarely fires.</li>
          <li><strong>The shares are an approximation.</strong> They come from the Schwarz criterion (BIC), which assumes many measurements, equal odds beforehand and bell-shaped scatter. With a handful of points, read “9 to 1” as “leaning”, not as a probability to quote.</li>
          <li><strong>A flexible equation can be favoured for the wrong reason, and a rigid one too.</strong> BIC charges for each fitted number; that charge is a convention, not a law. The proposed measurement does not depend on it much; the shares do.</li>
          <li><strong>The scatter is assumed to be the same everywhere</strong> (or the same percentage, on the log scale), independent from point to point, with no drift between sessions. A drifting instrument looks like evidence for the more flexible equation.</li>
          <li><strong>Far outside the measured range the fitted curves are extrapolations.</strong> The ranges shown use a straight-line approximation of each equation around its fitted numbers and can be too narrow there. The proposal often lands at the edge of the range you entered: check that your equipment and the equations are valid there.</li>
          <li><strong>The fitting can miss.</strong> For equations with many fitted numbers it may stop at a poor fit. {FITTER_NOTE}</li>
          <li><strong>Fitting best is not being true.</strong> An equation that wins here describes these measurements better than the others listed. Whether its mechanism is the real one is a separate question that a curve cannot answer.</li>
          <li><strong>The library equations are textbook forms.</strong> For {CHECKED.found} of the {CHECKED.total} sources cited for them a matching record was found in OpenAlex; the rest are the usual attributions, not looked up. The equations as written here were not compared with the papers’ text.</li>
        </ul>
      </section>

      <section className="card fam-section lab-detail">
        <h2>Method, checks and sources</h2>
        <p className="note"><strong>Fit.</strong> Weighted least squares by the Levenberg-Marquardt method ({REFERENCES.marquardt1963.short}) with exact derivatives, from several hundred screened starting points. {FITTER_NOTE}</p>
        <p className="note"><strong>Shares.</strong> exp(−BIC/2), normalised over the listed explanations ({REFERENCES.schwarz1978.short}); wording thresholds 3, 20 and 150 to 1 after {REFERENCES.kass1995.short}. The 95% “decided” mark is this page’s own choice and has no citation.</p>
        <p className="note"><strong>Fit check.</strong> With a known scatter, a chi-square test; with repeated points, a lack-of-fit F test; otherwise an exact runs test on the signs of the misses ({REFERENCES.wald1940.short}).</p>
        <p className="note"><strong>Proposed measurement.</strong> The point with the largest expected information about which explanation is right: the mutual information between the explanation and the outcome ({REFERENCES.lindley1956.short}), the criterion {REFERENCES.box1967.short} introduced for choosing between mechanistic models. Several points are chosen one after another, each given the ones before.</p>
        <p className="note"><strong>Does the proposal help?</strong> {studyText(studySummary, studyPosthoc)}</p>
        <p className="note"><strong>Sources.</strong> {Object.values(REFERENCES).filter((r) => r && r.cite).map((r) => r.cite).join(' · ')}</p>
      </section>
    </div>
  )
}
