import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { loadModel } from './lib/loadModel.js'
import { design } from './lib/design.js'
import { concreteLimits } from './lib/exposure.js'
import { downloadExperimentPlan } from './lib/experimentPlan.js'
import Requirements from './components/Requirements.jsx'
import { DEFAULT_MIX, DEFAULT_REF, presetState } from './lib/requirements.js'
import Shortlist from './components/Shortlist.jsx'
import Planned from './components/Planned.jsx'
import NeuralNet from './components/NeuralNet.jsx'
import Formula from './components/Formula.jsx'
import Evidence from './components/Evidence.jsx'
import CandidateCards from './components/CandidateCards.jsx'
import RunSummary from './components/RunSummary.jsx'
import { runAnnouncement } from './lib/runSummaryText.js'
import { AGES, changedInputs, checkTarget, formToParams, inputsOf, paramsToForm, runLabel } from './lib/concreteForm.js'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import DomainMenu from './components/DomainMenu.jsx'
import ThemeToggle from './components/ThemeToggle.jsx'
import ModeToggle from './components/ModeToggle.jsx'
import { useMode } from './lib/mode.js'
import { DOMAINS } from './lib/domains.js'
import { initialDomain, parseRoute, writeRoute } from './lib/route.js'
import { rememberControls } from './lib/controlMemory.js'
import { useSessionState } from './lib/useSessionState.js'
import { CANNOT_TAKE, DATASET_ROWS, DATASET_ROWS_USED, FREEZE_AIR, OTHER_SPLITS, TAKES, fmt2, oneSplitQualifier } from './lib/otherSplits.js'

// Three.js is big, so the 3D stage is downloaded only when a result is shown.
const MixStage = lazy(() => import('./components/MixStage.jsx'))
// The trained families share one page, downloaded (with its data) only when it is opened.
const FamilyPage = lazy(() => import('./components/FamilyPage.jsx'))
// The families trained in the GPU pipeline share another page (src/components/sim/), and the overview lists every nightly task.
const SimPage = lazy(() => import('./components/sim/SimPage.jsx'))
const SimDashboard = lazy(() => import('./components/sim/SimDashboard.jsx'))
const RivalPage = lazy(() => import('./components/rival/RivalPage.jsx'))
const PAGES = { materials: FamilyPage, insulators: FamilyPage, polymers: FamilyPage, corrosives: SimPage, cleaning: SimPage, electrolytes: SimPage,
                crystals: SimPage, chemistry: SimPage, nightly: SimDashboard, rivals: RivalPage }

const PRESETS = [
  { label: 'Light duty', mpa: 15 },
  { label: 'General use', mpa: 25 },
  { label: 'Structural', mpa: 35 },
]
const REPO = 'https://github.com/benjamin12495990-sketch/NCSU-Hackathon'
const kg = (v) => Math.round(v).toLocaleString()
const pct = (v) => {
  const n = Math.round(v * 100)
  return n === 0 ? '0%' : `${n > 0 ? '+' : '−'}${Math.abs(n)}%`
}

// Scatter of the held-out test set: lab-measured strength against the model's
// prediction. Dots on the dashed line are perfect predictions.
function TestChart({ points }) {
  const size = 300, pad = 38, max = 90
  const s = (v) => pad + (v / max) * (size - pad - 8)
  const y = (v) => size - s(v)
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="chart" role="img"
      aria-label="Predicted against measured strength for the held-out test mixes">
      {[0, 30, 60, 90].map((t) => (
        <g key={t}>
          <line x1={s(t)} y1={y(0)} x2={s(t)} y2={y(max)} className="grid" />
          <line x1={s(0)} y1={y(t)} x2={s(max)} y2={y(t)} className="grid" />
          <text x={s(t)} y={size - pad + 14} textAnchor="middle">{t}</text>
          <text x={pad - 6} y={y(t) + 4} textAnchor="end">{t}</text>
        </g>
      ))}
      <line x1={s(0)} y1={y(0)} x2={s(max)} y2={y(max)} className="diag" />
      {points.map(([m, p], i) => <circle key={i} cx={s(m)} cy={y(p)} r="2.4" />)}
      <text x={(size + pad) / 2} y={size - 4} textAnchor="middle">Measured (MPa)</text>
      <text x={12} y={size / 2 - 10} textAnchor="middle" transform={`rotate(-90 12 ${size / 2 - 10})`}>Predicted (MPa)</text>
    </svg>
  )
}

// The single page: loads the model once, then designs mixes in the browser
// each time the user submits a target.
export default function App() {
  // The concrete form starts from the address bar ("#/concrete?t=35&d=7..."), so a refreshed or shared link brings the inputs back; a link
  // that says a design had been made ("r=1") makes it again once the model has loaded (the design is deterministic).
  const [start] = useState(() => {
    const r = parseRoute()
    return paramsToForm(r.id === 'concrete' || r.id === null ? r.params : new URLSearchParams(), DEFAULT_MIX)
  })
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [loadTry, setLoadTry] = useState(0) // Try again bumps it, which loads the model files again
  const [loadBusy, setLoadBusy] = useState(false)
  const [target, setTarget] = useState(start.target)
  const [age, setAge] = useState(start.age)
  const [allowSlag, setAllowSlag] = useState(start.allowSlag)
  const [allowFlyAsh, setAllowFlyAsh] = useState(start.allowFlyAsh)
  const [cautious, setCautious] = useState(start.cautious)
  const [onlySupported, setOnlySupported] = useState(start.onlySupported)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [serverLoading, setServerLoading] = useState(false)
  const [view, setView] = useState('row0') // which mix the 3D stage shows
  const [evidenceFor, setEvidenceFor] = useState(0) // which generated mix the evidence panel describes
  const [req, setReq] = useState(start.req) // constraints on the generated mix: applied when Design mixes is pressed
  const [filters, setFilters] = useSessionState('concrete-filters', DEFAULT_REF) // filters on the table of existing materials: they act at once
  const [field, setField] = useSessionState('concrete-field', { id: 'general' })
  const pickField = (id) => {
    const next = presetState(id)
    setField({ id })
    setReq(next.mix)
    setFilters(next.ref)
  }
  const [domainId, setDomainId] = useState(initialDomain) // which tool is shown: it is in the address bar ("#/solubility")
  const [targetTouched, setTargetTouched] = useState(false) // the strength field has been left or submitted, so a problem with it is shown
  const [runCount, setRunCount] = useState(0) // counts finished runs: each one moves the viewer to the summary under the form
  const [announce, setAnnounce] = useState('') // what a screen reader is told when a run finishes
  const summaryRef = useRef(null)

  useEffect(() => {
    let live = true
    loadModel().then(
      (d) => { if (live) { setData(d); setLoadError(''); setLoadBusy(false) } },
      (e) => { if (live) { setLoadError(e.message); setLoadBusy(false) } },
    )
    return () => { live = false }
  }, [loadTry])

  // ---- Routing: one address per tool ----
  const navigate = (id) => {
    if (id === domainId) return
    writeRoute(id, null)            // a new history entry, so the browser's Back button returns to the tool we came from
    setDomainId(id)
  }
  const formRef = useRef(null)
  const autoRan = useRef(false)
  useEffect(() => {
    // Back and Forward (and a pasted link in this tab) change the address without reloading: show the tool it names.
    const onAddress = () => {
      const r = parseRoute()
      setDomainId(r.id ?? initialDomain())
      const f = formRef.current
      if (r.id === 'concrete' && f && r.params.toString() && r.params.toString() !== formToParams(f).toString()) {
        const next = paramsToForm(r.params, DEFAULT_MIX)   // a different concrete link was opened: take its inputs, and its design if it had one
        setTarget(next.target); setAge(next.age); setAllowSlag(next.allowSlag); setAllowFlyAsh(next.allowFlyAsh)
        setCautious(next.cautious); setOnlySupported(next.onlySupported); setReq(next.req)
        if (next.ran) autoRan.current = false
        setPendingRun(next.ran)
      }
    }
    window.addEventListener('popstate', onAddress)
    window.addEventListener('hashchange', onAddress)
    return () => { window.removeEventListener('popstate', onAddress); window.removeEventListener('hashchange', onAddress) }
  }, [])
  const [pendingRun, setPendingRun] = useState(start.ran)
  useEffect(() => {
    document.title = `${DOMAINS.find((d) => d.id === domainId)?.label ?? 'Formulation Designer'} · Formulation Designer`
  }, [domainId])
  // The other tools keep what their controls held across a refresh (the concrete page keeps its inputs in the address instead).
  const mainRef = useRef(null)
  const mode = useMode()
  useEffect(() => {
    const current = DOMAINS.find((d) => d.id === domainId)
    if (domainId === 'concrete' || current.ownState || !mainRef.current) return undefined // ownState: the page saves its own inputs
    return rememberControls(current.slug, mainRef.current)
  }, [domainId])

  // A finished run moves the viewer to its summary: scrolled into view, focused (so keyboard users continue from it), and announced.
  useEffect(() => {
    if (!runCount || !summaryRef.current) return
    setAnnounce(runAnnouncement(result))
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    summaryRef.current.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
    summaryRef.current.focus({ preventScroll: true })
  }, [runCount]) // eslint-disable-line react-hooks/exhaustive-deps

  // An unusable strength is explained beside its field, which takes focus; the old results are cleared, not left beside a new brief.
  const refuse = () => {
    setTargetTouched(true)
    setResult(null)
    setError('')
    requestAnimationFrame(() => document.getElementById('target')?.focus())
  }
  const inputs = (mpa) => inputsOf({ asked: mpa, age, cautious, onlySupported, allowSlag, allowFlyAsh, req })

  const run = (targetText = target) => {
    setTarget(targetText)
    setView('row0')
    const checked = checkTarget(targetText)
    if (checked.problem) return refuse()
    const mpa = checked.mpa
    try {
      // The environment can cap the water/binder ratio and raise the strength the concrete needs.
      const limits = concreteLimits(req, data.exposure)
      const needed = Math.max(mpa, limits.minStrengthMPa)
      setResult({
        ...design({ targetMPa: needed, ageDays: age, allowSlag, allowFlyAsh, cautious, onlySupported, maxWaterBinder: limits.maxWaterBinder }, data),
        cautious, onlySupported, allowSlag, allowFlyAsh, asked: mpa, limits, req, inputs: inputs(mpa), source: 'client', createdAt: new Date().toISOString(),
      })
      setEvidenceFor(0)
      setError('')
      setRunCount((n) => n + 1)
    } catch (e) {
      setResult(null)
      setError(`Something went wrong while designing mixes: ${e.message}`)
    }
  }

  // Pings the Vercel API route instead of designing locally: the same
  // generate-and-rank pipeline runs server-side, with a fresh random seed
  // each call, so repeated pings surface new candidates rather than the
  // page's fixed demo batch.
  const runServer = async (targetText = target) => {
    setTarget(targetText)
    setView('row0')
    const checked = checkTarget(targetText)
    if (checked.problem) return refuse()
    const mpa = checked.mpa
    setServerLoading(true)
    try {
      const res = await fetch('/api/design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetMPa: mpa, ageDays: age, allowSlag, allowFlyAsh, cautious, onlySupported, req }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`)
      setResult({ ...json, allowSlag, allowFlyAsh, inputs: inputs(mpa), source: 'server', createdAt: new Date().toISOString() })
      setEvidenceFor(0)
      setError('')
      setRunCount((n) => n + 1)
    } catch (e) {
      setResult(null)
      setError(`Something went wrong pinging the server for mixes: ${e.message}`)
    } finally {
      setServerLoading(false)
    }
  }

  formRef.current = { target, age, allowSlag, allowFlyAsh, cautious, onlySupported, req, ran: !!result || (pendingRun && !autoRan.current) }
  useEffect(() => {
    if (!data || !pendingRun || autoRan.current) return
    autoRan.current = true
    setPendingRun(false)
    run(target)
  }, [data, pendingRun]) // eslint-disable-line react-hooks/exhaustive-deps
  // The address follows the form, replacing the current history entry so Back is not filled with every keystroke.
  useEffect(() => {
    if (domainId !== 'concrete') return
    writeRoute('concrete', formToParams(formRef.current), { replace: true })
  }, [domainId, target, age, allowSlag, allowFlyAsh, cautious, onlySupported, req, result])

  const m = data?.metrics
  const best = result?.top[0]
  // Both files of one list carry the time the list was made, so a lab sheet can be matched to its plan.
  const savePlan = (kind) => downloadExperimentPlan(result, { ingredients: data.spec.ingredients, metrics: data.metrics, fingerprints: data.fingerprints, createdAt: result.createdAt }, kind)
  const bar = result?.cautious ? 'cautious strength estimate' : 'expected strength'
  const reachCount = result ? result.top.filter((c) => (result.cautious ? c.low : c.strength) >= result.targetMPa).length : 0
  const unbacked = result ? result.top.filter((c) => !c.supported).length : 0
  // A list keeps the settings it was made with. Whatever the form has changed since is named, for every input and for a strength that is no
  // longer a number too, and the list and its downloads are labelled with the run they belong to.
  const changes = changedInputs(result?.inputs, { target, age, cautious, onlySupported, allowSlag, allowFlyAsh, req })
  const stale = !!result && changes.length > 0
  const tag = result ? runLabel(result) : ''
  const problem = checkTarget(target).problem
  // Shown beside the field once it has been left or submitted, and at once for something that is not a number (but not while it is empty).
  const targetProblem = problem && (targetTouched || (problem.kind === 'format' && String(target).trim() !== '')) ? problem : null
  const showEvidence = (i) => {
    setEvidenceFor(i)
    requestAnimationFrame(() => document.getElementById('evidence')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  // The three headline mixes. Each can be put on the 3D stage, and so can any table row.
  const picks = result
    ? [
        {
          id: 'row0', label: 'Best new candidate (not in the dataset)', item: best, title: 'New candidate #1',
          sub: best ? `expected ${best.strength.toFixed(1)} MPa, cautious estimate ${best.low.toFixed(1)} MPa` : 'none found with these settings',
        },
        {
          id: 'tested', label: 'Best mix a lab already tested', item: result.baseline, title: 'Best lab-tested mix',
          sub: result.baseline ? `measured ${result.baseline.strength.toFixed(1)} MPa at ${result.baseline.age} days` : 'none in the dataset reaches this target within your limits',
        },
        {
          id: 'cement', label: 'Best tested mix using cement only', item: result.cementOnly, title: 'Best cement-only tested mix',
          sub: result.cementOnly ? `measured ${result.cementOnly.strength.toFixed(1)} MPa at ${result.cementOnly.age} days` : 'none in the dataset reaches this target within your limits',
        },
      ]
    : []
  const rowIndex = view.startsWith('row') ? Number(view.slice(3)) : -1
  const stage =
    (rowIndex > 0 && result?.top[rowIndex] && { label: 'New candidate (not in the dataset)', title: `New candidate #${rowIndex + 1}`, item: result.top[rowIndex] }) ||
    picks.find((p) => p.id === view && p.item) ||
    picks.find((p) => p.item) ||
    null
  const cementShare = stage ? (stage.item.mix[0] * data.factors.cement.kgCO2e_per_kg) / stage.item.co2 : 0
  const show = (id) => {
    setView(id)
    document.querySelector('.result')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }
  const domain = DOMAINS.find((d) => d.id === domainId)
  const FamilyView = domain?.live ? PAGES[domainId] : null // a trained family's page, else Planned
  return (
    <>
    <DomainMenu domains={DOMAINS} activeId={domainId} onSelect={navigate}>
      <ModeToggle />
      <ThemeToggle />
    </DomainMenu>
    <main ref={mainRef}>
      {mode === 'present' && (
        <p className="present-banner" role="status">
          <strong>Presentation view.</strong> The same predictions, ranges and warnings as the lab view; method notes, model-test tables and
          data details are folded away. Switch Presentation off to see them.
        </p>
      )}
      {domainId !== 'concrete' ? (
        FamilyView ? (
          <ErrorBoundary resetKey={domainId}>
            <Suspense fallback={<section className="card"><p className="note">Loading…</p></section>}>
              <FamilyView key={domainId} family={domainId} domain={domain} domains={DOMAINS} onOpen={navigate} onBack={() => navigate('concrete')} />
            </Suspense>
          </ErrorBoundary>
        ) : <Planned key={domainId} domain={domain} onBack={() => navigate('concrete')} />
      ) : (
      <>
      <section className="intro">
        <h1>Low-carbon concrete mixes</h1>
        <p className="lede">
          Say how strong the concrete must be. The app proposes new mixes predicted to reach that
          compressive strength and ranks them by embodied CO<sub>2</sub>. For civil and materials engineering
          researchers choosing which trial mixes to cast, when every lab test means waiting 28 days
          for the concrete to cure. Other materials are in the menu.
        </p>
        {/* The four things an outside expert checks first, on the first screen (audit 2026-12-12): what it predicts, from what data,
            how far off it is on mixes it never saw, and what it cannot take. */}
        <dl className="facts" aria-label="What this tool is">
          <div>
            <dt>Predicts</dt>
            <dd>Compressive strength at {AGES[0]} to {AGES.at(-1)} days, from the amounts in a mix</dd>
          </div>
          <div>
            <dt>Learned from</dt>
            <dd>
              {DATASET_ROWS.toLocaleString('en-US')} public lab results ({m?.dataset ?? 'UCI Concrete Compressive Strength (Yeh, 1998)'});{' '}
              {DATASET_ROWS_USED.toLocaleString('en-US')} after dropping exact repeats. One dataset: expect larger misses on your own materials.
            </dd>
          </div>
          <div>
            <dt>Off by, on mixes it never saw</dt>
            <dd>
              {m ? `${m.test_mae_MPa.toFixed(1)} MPa on average on this page's split of ${m.test_mixes} mixes; ` : ''}
              {fmt2(OTHER_SPLITS.min)} to {fmt2(OTHER_SPLITS.max)} MPa on {OTHER_SPLITS.n} other splits.{' '}
              <button type="button" className="linklike"
                onClick={() => document.getElementById('how-wrong')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                How this can be wrong
              </button>
            </dd>
          </div>
          <div>
            <dt>Takes only</dt>
            <dd>{TAKES[0].toUpperCase() + TAKES.slice(1)}. Not {CANNOT_TAKE}; nothing about curing conditions.</dd>
          </div>
        </dl>
      </section>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (data) run()
        }}
      >
        <div className="fields">
          <div>
            <label htmlFor="target">Strength needed (MPa)</label>
            <input id="target" value={target} onChange={(e) => setTarget(e.target.value)} onBlur={() => setTargetTouched(true)}
              inputMode="decimal" autoComplete="off" placeholder="e.g. 35"
              aria-invalid={targetProblem ? 'true' : undefined} aria-describedby={targetProblem ? 'target-problem' : undefined} />
            {targetProblem && <p className="fieldproblem" id="target-problem" aria-live="polite">{targetProblem.message}</p>}
          </div>
          <div>
            <label htmlFor="age">Reached by (days of curing)</label>
            <select id="age" value={age} onChange={(e) => setAge(Number(e.target.value))}>
              {AGES.map((a) => <option key={a} value={a}>{a} days</option>)}
            </select>
          </div>
          <div className="actions">
            <button type="submit" disabled={!data}>{data ? 'Design mixes' : 'Loading model…'}</button>
            <button type="button" className="quiet" disabled={!data || serverLoading} onClick={() => runServer()}>
              {serverLoading ? 'Pinging server…' : 'Ping server for a new batch'}
            </button>
            <button type="button" className="quiet" disabled={!data}
              onClick={() => {
                document.getElementById('train')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                window.dispatchEvent(new Event('train-network'))
              }}>
              Train the neural network
            </button>
          </div>
        </div>
        {result && (
          <p className={stale ? 'runtag stale' : 'runtag'} id="run-tag">
            {tag}.{stale ? ` Out of date: you changed ${changes.join(', ')}. Press Design mixes to make a new list.` : ''}
          </p>
        )}
        <div className="examples">
          <span>Try:</span>
          {PRESETS.map((p) => (
            <button type="button" key={p.mpa} className="chip" disabled={!data} onClick={() => run(String(p.mpa))}>
              {p.label} · {p.mpa} MPa
            </button>
          ))}
        </div>
        <Requirements req={req} setReq={setReq} field={field.id} onPreset={pickField} />
        <div className="options">
          <label><input type="checkbox" checked={allowSlag} onChange={(e) => setAllowSlag(e.target.checked)} /> Blast furnace slag available</label>
          <label><input type="checkbox" checked={allowFlyAsh} onChange={(e) => setAllowFlyAsh(e.target.checked)} /> Fly ash available</label>
          <label><input type="checkbox" checked={cautious} onChange={(e) => setCautious(e.target.checked)} /> Cautious: the lower strength estimate must reach the target</label>
          <label><input type="checkbox" checked={onlySupported} onChange={(e) => setOnlySupported(e.target.checked)} /> Only mixes backed by nearby lab results</label>
        </div>
        <p className="note small">
          Change an option, then press Design mixes again. The three presets are illustrative
          strength levels, not values from a building code.
        </p>
      </form>

      {loadError && (
        <p className="error" role="alert">
          The model files did not load: {loadError}{' '}
          <button type="button" className="chip" aria-disabled={loadBusy} onClick={loadBusy ? undefined : () => { setLoadBusy(true); setLoadTry((n) => n + 1) }}>{loadBusy ? 'Trying again…' : 'Try again'}</button>
        </p>
      )}
      {error && <p className="error" role="alert">{error}</p>}

      <RunSummary result={result} summaryRef={summaryRef} announce={announce} label={tag} changes={changes} />

      {result && (
        <div className="flow">
          <section className={stage ? 'result' : 'result solo'}>
            {stage && (
              <div className="stagewrap">
                <div className="stagehead">
                  <span className="label">{stage.label}</span>
                  <h2>{stage.title}: {kg(stage.item.co2)} kg CO<sub>2</sub>e per m³</h2>
                  <span className="mixname">{stage.item.name}</span>
                  <Formula mix={stage.item.mix} oxides={data.oxides} />
                  <span className="flag hot">Cement pulses: it is {Math.round(cementShare * 100)}% of this mix's CO<sub>2</sub></span>
                </div>
                <ErrorBoundary what="The 3D view" resetKey={stage.item.mix.join('|')}>
                  <Suspense fallback={<div className="stage"><div className="canvas" /></div>}>
                    <MixStage
                      key={stage.item.mix.join('|')}
                      mix={stage.item.mix}
                      factors={data.factors}
                      ingredients={data.spec.ingredients}
                      highlight="cement"
                    />
                  </Suspense>
                </ErrorBoundary>
              </div>
            )}
            <div className="readout">
            <h2>{result.targetMPa} MPa at {result.ageDays} days</h2>
            <p className="note small">
              Made {new Date(result.createdAt).toLocaleString()} {result.source === 'server' ? 'on the server' : 'in this browser'}
              {result.seed != null && ` (random seed ${result.seed})`}: {result.asked} MPa asked, {result.cautious ? 'cautious estimate' : 'expected strength'} must
              reach the target, {result.onlySupported ? 'only mixes backed by nearby lab results' : 'unbacked mixes allowed'}, slag{' '}
              {result.allowSlag ? 'allowed' : 'not allowed'}, fly ash {result.allowFlyAsh ? 'allowed' : 'not allowed'}.
            </p>
            {(result.targetMPa > result.asked || result.limits.maxWaterBinder != null) && (
              <p className="note">
                Your environment changes the concrete brief:
                {result.targetMPa > result.asked && ` strength raised from ${result.asked} to ${result.targetMPa} MPa`}
                {result.targetMPa > result.asked && result.limits.maxWaterBinder != null && ' and'}
                {result.limits.maxWaterBinder != null && ` water / binder capped at ${result.limits.maxWaterBinder}`}. Details below.
              </p>
            )}
            {result.req?.freeze?.on && <p className="warn">{FREEZE_AIR}</p>}
            <div className="picks">
              {picks.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  className="pick"
                  disabled={!p.item}
                  aria-pressed={!!stage && stage.item === p.item}
                  onClick={() => show(p.id)}
                >
                  <span className="label">{p.label}</span>
                  {p.item && <span className="mixname">{p.item.name}</span>}
                  <span className="big">{p.item ? kg(p.item.co2) : '–'} <small>kg CO<sub>2</sub>e per m³</small></span>
                  <span className="label">{p.sub}</span>
                </button>
              ))}
            </div>
            {best ? (
              <p className="note">
                {result.baseline && `Against the best tested mix, the top candidate changes embodied CO₂ by ${pct(best.vsBaseline)}. `}
                {result.cementOnly && `Against the best tested cement-only mix, it changes it by ${pct(best.co2 / result.cementOnly.co2 - 1)}. `}
                The tested mixes have measured strengths. The candidate has only a prediction. It is not in this dataset, but it may exist elsewhere in the literature.
              </p>
            ) : (
              <p className="note">
                No new mix has a {bar} of {result.targetMPa} MPa at {result.ageDays} days
                {result.stats.hiddenUnsupported > 0 && ` and enough nearby lab results to back it (${result.stats.hiddenUnsupported} were hidden for that reason)`}.
                Lower the target, allow more curing time, or change the options above.
                {result.targetMPa > result.asked && ' Your environment set this strength, so relaxing a requirement will help more than lowering the target.'}
              </p>
            )}
            {!result.cautious && best && (
              <p className="warn">
                Caution is off. These mixes only reach the target on the model's expected strength, and their
                cautious estimates fall short. Read them as experiments worth running, not as mixes to use.
              </p>
            )}
            </div>
          </section>

          {best && (
            <section id="candidates" className="cand-section">
              <div className="sectionhead">
                <h2>Generated mixes, ranked</h2>
                <div className="sectionhead-actions">
                  <span className={stale ? 'runtag stale' : 'runtag'}>{tag}{stale ? ' (the form has changed since)' : ''}</span>
                  <button type="button" className="quiet" onClick={() => savePlan('csv')}>Lab sheet (CSV)</button>
                  <button type="button" className="quiet" onClick={() => savePlan('json')}>Experiment plan (JSON)</button>
                </div>
              </div>
              <ul className="findings" aria-label="What was found">
                <li className={reachCount > 0 ? '' : 'bad'}>
                  {reachCount} of the {result.top.length} candidates shown {reachCount === 1 ? 'has a' : 'have a'} {bar} that reaches {result.targetMPa} MPa at {result.ageDays} days.
                </li>
                {unbacked > 0 && <li className="bad">{unbacked} of them {unbacked === 1 ? 'is' : 'are'} not backed by nearby lab results: read {unbacked === 1 ? 'it' : 'them'} as experiments worth running.</li>}
              </ul>
              <div className="cand-notes">
              <p className="note small">
                Both files hold this list as proposed experiments: each recipe, what the model predicts for it, the strengths
                measured for the nearest tested mixes, and empty fields for what your lab finds. The CSV separates columns
                with commas and writes decimals with a point. Both are made in this browser and saved to your computer;
                nothing is uploaded.
              </p>
              <p className="note">
                {result.stats.generated.toLocaleString()} mixes were generated {result.source === 'server' ? 'on the server, just now' : 'in your browser'} by
                varying the {data.known.entries.length} tested mixes in the dataset. {result.stats.removedKnown.toLocaleString()} already
                exist (within 5 kg of a tested mix on every ingredient) and were removed.
                {result.stats.overWaterLimit > 0 && ` ${result.stats.overWaterLimit.toLocaleString()} broke the water / binder limit from your environment.`}{' '}
                {result.stats.meetTarget.toLocaleString()} of the rest have a {bar} of at least {result.targetMPa} MPa.
                {result.stats.hiddenUnsupported > 0 && ` ${result.stats.hiddenUnsupported} lower-CO₂ mixes are hidden because nearby lab results do not back them.`}{' '}
                Lowest CO<sub>2</sub> first. Amounts are kg per m³ of concrete. Press 3D on a row to see that mix, or Evidence to see what backs it.
              </p>
              </div>
              <CandidateCards result={result} data={data} evidenceFor={evidenceFor} stageItem={stage?.item}
                onEvidence={showEvidence} onStage={(i) => show(`row${i}`)} />
              <div className="tablewrap cand-table">
                <table className="ranked">
                  <thead>
                    <tr>
                      <th rowSpan={2}>#</th>
                      <th rowSpan={2}>Formula name and paste formula</th>
                      <th colSpan={7} className="group">Recipe, kg per m³</th>
                      <th rowSpan={2} className="num">Water / binder</th>
                      <th rowSpan={2} className="num">Expected strength (MPa)</th>
                      <th rowSpan={2} className="num">Cautious estimate (MPa)</th>
                      <th rowSpan={2} className="num">CO<sub>2</sub>e (kg per m³)</th>
                      <th rowSpan={2} className="num">vs best tested</th>
                      <th rowSpan={2} className="num">Differs by (kg)</th>
                      <th rowSpan={2}>Neighbour check, with the 3 nearest lab results</th>
                      <th rowSpan={2} className="actions"><span className="sr">Evidence and 3D view</span></th>
                    </tr>
                    <tr>
                      <th className="num">Cement</th><th className="num">Slag</th><th className="num">Fly ash</th>
                      <th className="num">Water</th><th className="num">Super&shy;plast.</th>
                      <th className="num">Coarse agg.</th><th className="num">Fine agg.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.top.map((c, i) => (
                      <tr key={c.mix.join('|')} className={stage?.item === c ? 'on' : ''}>
                        <td>{i + 1}</td>
                        <td><strong>{c.name}</strong><Formula mix={c.mix} oxides={data.oxides} /></td>
                        {c.mix.map((v, k) => <td key={k} className="num">{v}</td>)}
                        <td className="num">{c.waterBinder.toFixed(2)}</td>
                        <td className="num">{c.strength.toFixed(1)}</td>
                        <td className="num">{c.low.toFixed(1)}</td>
                        <td className="num strong">{kg(c.co2)}</td>
                        <td className="num">{c.vsBaseline == null ? '–' : pct(c.vsBaseline)}</td>
                        <td className="num">≥ {Math.round(c.gap)}</td>
                        <td>
                          <span className={c.supported ? 'flag ok' : 'flag low'}>
                            {c.supported ? 'Neighbours passed' : 'Not backed'}
                          </span>
                          <span className="label">{c.neighbours.map((n) => n.strength.toFixed(0)).join(', ')} MPa measured</span>
                        </td>
                        <td className="actions">
                          <span className="rowactions">
                            <button type="button" className="chip" aria-pressed={evidenceFor === i}
                              aria-label={`Show the evidence for candidate ${i + 1}`} onClick={() => showEvidence(i)}>
                              Evidence
                            </button>
                            <button type="button" className="chip" aria-pressed={stage?.item === c}
                              aria-label={`Show candidate ${i + 1} in 3D`} onClick={() => show(`row${i}`)}>
                              3D
                            </button>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <dl className="readme">
                <div>
                  <dt>Formula name</dt>
                  <dd>
                    Made by the app from the recipe: C, S and F are the shares of cement, slag and fly ash in
                    the binder by mass (percent), and W is water ÷ binder × 100. A label for this page, not a
                    standard designation.
                  </dd>
                </div>
                <div>
                  <dt>Chemical formula</dt>
                  <dd>
                    Concrete is a mixture, not one compound, so this is the bulk composition of its paste
                    (cement, slag, fly ash and water) per silicon atom, estimated from published oxide
                    analyses. Aggregates and admixture are left out (sources at the bottom).
                  </dd>
                </div>
                <div>
                  <dt>Differs by</dt>
                  <dd>
                    The gap to the closest tested mix on the ingredient where they differ most. A generated mix
                    must differ by more than 5 kg to count as new. New means not in this dataset: it may exist
                    elsewhere in the literature.
                  </dd>
                </div>
                <div>
                  <dt>Neighbours passed</dt>
                  <dd>
                    At least two of the three nearest tested mixes are close to the candidate and reached{' '}
                    {result.targetMPa} MPa in the lab by {result.ageDays} days. The candidate itself is untested.
                  </dd>
                </div>
              </dl>
              {result.top[evidenceFor] && <Evidence c={result.top[evidenceFor]} rank={evidenceFor + 1} result={result} data={data} />}
            </section>
          )}
          <Shortlist data={data} result={result} mixReq={result.req} filters={filters} setFilters={setFilters} />
        </div>
      )}

      {/* Training the network is a way to look inside the model, not a step of the design: it follows the results. */}
      <NeuralNet data={data} result={result} />

      <section className="caveat" id="how-wrong" tabIndex={-1}>
        <h2>How this can be wrong</h2>
        {m ? (
          <div className="split">
            <ul>
              <li>
                On {m.test_rows} lab results from {m.test_mixes} mixes held out of training, the expected strength is
                off by <strong>{m.test_mae_MPa.toFixed(1)} MPa on average</strong> (R² {m.test_r2.toFixed(2)}).{' '}
                {oneSplitQualifier()} A random split that lets the same mix appear in training and testing would have reported{' '}
                {m.random_split_mae_MPa.toFixed(1)} MPa, so we do not use it.
              </li>
              <li>
                <strong>One dataset.</strong> Every result comes from one public collection of {DATASET_ROWS.toLocaleString('en-US')} lab
                results. Published work reports large accuracy drops when a model trained on it is tested on mixes from other labs, so
                expect a larger miss on your own materials until you have checked it against some of your own results. It cannot take{' '}
                {CANNOT_TAKE}.
              </li>
              <li>
                The cautious estimate is built to be beaten by 9 lab results in 10. On the held-out mixes it was
                beaten by <strong>{(m.lower_estimate_coverage * 100).toFixed(0)} in 100</strong>, so it is less
                cautious than intended. That figure is an average over past mixes of every kind. It is not the
                chance that one candidate on this page passes: the search picks low-CO<sub>2</sub> mixes, and nobody
                has measured how often the estimate holds for those.
              </li>
              <li>
                Candidates are <strong>untested predictions, not proven mixes</strong>. Searching for the lowest
                CO<sub>2</sub> pulls toward mixes where the model is too optimistic, so the best-looking
                candidates are the most likely to disappoint. Cast and test before relying on any of them.
              </li>
              <li>
                The model predicts compressive strength only. It knows nothing about workability, setting
                time, durability, shrinkage or cost, and it cannot tell one source of slag, fly ash or
                aggregate from another.
              </li>
              <li>
                Its data records only the seven amounts and the age of each test. Curing temperature and
                humidity, cement type, aggregate grading, mixing and specimen size are missing, yet all of them
                change strength, so two batches of the same recipe can test differently. A recipe is not the
                whole experiment; the lab sheet has columns for what was actually batched and how it was cured.
              </li>
              <li>
                CO<sub>2</sub> totals use one fixed factor per ingredient and typical densities (table below).
                Real values vary by plant, region and transport distance.
              </li>
              <li>
                Environment limits come from ACI 318 as reported by secondary sources, and the materials
                shortlist is a reference table compiled by AI research agents. Most of its values are typical
                figures, not individually checked; the dots show which ones were seen in a paper.
              </li>
            </ul>
            <figure>
              <TestChart points={data.testPoints} />
              <figcaption>Each dot is a held-out lab result. On the dashed line means a perfect prediction.</figcaption>
            </figure>
          </div>
        ) : (
          <p className="note">Loading test metrics…</p>
        )}
      </section>

      {data && (
        <section className="lab-detail">
          <h2>Where the CO<sub>2</sub> numbers come from</h2>
          <p className="note">{data.factorFile.note}</p>
          <div className="tablewrap">
            <table className="wrap">
              <thead>
                <tr>
                  <th>Ingredient</th><th className="num">kg CO<sub>2</sub>e per kg</th><th>Source</th>
                  <th className="num">Density (kg/m³)</th><th>Source</th>
                </tr>
              </thead>
              <tbody>
                {data.spec.ingredients.map((name) => {
                  const f = data.factors[name]
                  return (
                    <tr key={name}>
                      <td>{f.label}</td>
                      <td className="num">{f.kgCO2e_per_kg}</td>
                      <td>{f.co2_source}{f.co2_source_url && <> <a href={f.co2_source_url}>Link</a></>}</td>
                      <td className="num">{f.density_kg_m3}</td>
                      <td>{f.density_source}{f.density_source_url && <> <a href={f.density_source_url}>Link</a></>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {data && (
        <section className="lab-detail">
          <h2>Where the chemical formula comes from</h2>
          <p className="note">{data.oxides.note}</p>
          <div className="tablewrap">
            <table className="wrap">
              <thead>
                <tr>
                  <th>Binder</th><th className="num">CaO</th><th className="num">SiO<sub>2</sub></th>
                  <th className="num">Al<sub>2</sub>O<sub>3</sub></th><th className="num">Fe<sub>2</sub>O<sub>3</sub></th>
                  <th className="num">MgO</th><th className="num">SO<sub>3</sub></th><th>Evidence (mass percent)</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(data.oxides.binders).map(([id, b]) => (
                  <tr key={id}>
                    <td>{b.label}</td>
                    {['CaO', 'SiO2', 'Al2O3', 'Fe2O3', 'MgO', 'SO3'].map((ox) => <td key={ox} className="num">{b[ox]}</td>)}
                    <td>{b.evidence} {b.citation}. <a href={b.url}>Link</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <footer>
        {m && (
          <p>
            Model: {m.model}, trained {m.trained_at.slice(0, 10)} on {m.train_rows} lab results from{' '}
            {m.train_mixes} mixes. "Design mixes" runs entirely in your browser. "Ping server for a new
            batch" calls the same pipeline as a Vercel API route (<code>api/design.js</code>) instead, with a
            fresh random seed each call.
          </p>
        )}
        <p>
          Data: Yeh, I-C. (1998). Concrete Compressive Strength. UCI Machine Learning Repository.{' '}
          <a href="https://doi.org/10.24432/C5PK67">doi.org/10.24432/C5PK67</a> ·{' '}
          <a href={REPO}>Source code on GitHub</a>
        </p>
      </footer>
      </>
      )}
    </main>
    </>
  )
}
