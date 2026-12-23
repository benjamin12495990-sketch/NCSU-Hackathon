// docs/RIVALS_GUIDE.md quotes sentences and numbers from the page. This test produces them again from the page's own code, so the
// guide cannot quietly go out of date: if the engine, an example or the wording changes, the quoted line is no longer found.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { analyse, findRivals } from './engine.js'
import { EXAMPLES, exampleById, simulate } from './examples.js'
import { FAMILIES, LAWS, lawById } from './library.js'
import { FUNCTION_NAMES, compile } from './expr.js'
import { aPct, blankProject, fmt, fromExample, parseTable, pct, pointsText, toEngine } from './project.js'
import { FITTER_NOTE } from './references.js'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..', '..')
const raw = readFileSync(join(root, 'docs', 'RIVALS_GUIDE.md'), 'utf8')
// one long line: quoted blocks ("> ...") and wrapped list items joined, so a sentence can be searched whole
const guide = raw.replace(/\n\s*>\s?/g, ' ').replace(/\s+/g, ' ')
const says = (text, why = '') => assert.ok(guide.includes(text), `the guide no longer contains: ${text} ${why}`)

// The sentence of section 4 of the page, as src/components/rival/RivalPage.jsx writes it for one proposed point.
const planSentence = (project, planning) => {
  const p = planning.picks[0]
  return `Measure at ${project.xName} = ${pointsText([p.x], project.xUnit)}. This one measurement is expected to settle ${pct(p.frac)} of the open question, with ${aPct(p.pDecide)} chance of leaving one explanation with at least 95%.`
}
// "Proposed point 1 lies far outside what you measured": further from the measurements than their whole range is wide.
const farOutside = (project, x) => { const xs = project.rows.map((r) => Number(r.x)), lo = Math.min(...xs), hi = Math.max(...xs); return x < lo - (hi - lo) || x > hi + (hi - lo) }
const settledAt = (planning, x) => planning.curve.filter((c) => c && Number.isFinite(c.frac)).reduce((a, c) => (!a || Math.abs(c.x - x) < Math.abs(a.x - x) ? c : a), null)

test('guide, section 3: the tour of the simulated example says what the page says', () => {
  const ex = exampleById('conductivity')
  says(ex.title)
  const project = fromExample(ex)
  const a = analyse(toEngine(project))
  const share = Object.fromEntries(a.entries.map((e) => [e.name, pct(e.share)]))
  says(`A ${share.Arrhenius}, B ${share['Vogel-Fulcher-Tammann (VFT)']}`)
  says(a.judgement.verdict.sentence)
  says(planSentence(project, a.planning))
  assert.ok(farOutside(project, a.planning.picks[0].x))
  says('"Proposed point 1 lies far outside what you measured (340 to 400 K)…')
  const [A, B] = a.planning.picks[0].predictions
  says(`A about ${fmt(A.value, 2)} S/cm, B about ${fmt(B.value, 2)} S/cm`)
  const mine = settledAt(a.planning, 410)
  assert.equal(mine.x, 410)
  assert.ok(mine.frac < 0.5 * a.planning.picks[0].frac)
  says(`A measurement at T = ${fmt(mine.x)} K is expected to settle ${pct(mine.frac)} of the open question; the proposed point, ${pct(a.planning.picks[0].frac)}. A result at your point is expected to tell less than half as much as one at the proposed point.`)

  // "Simulate it" on a freshly loaded page: the seed the page uses for the first press (RivalPage.jsx)
  const x = a.planning.picks[0].x
  const y = Number(simulate(ex, x, 5000 + project.rows.length * 7 + 0).toPrecision(4))
  says(`about ${Number(y.toPrecision(3)).toFixed(7)} S/cm`)
  project.rows.push({ id: 'new', x: String(x), y: String(y), sd: '', added: true, simulated: true })
  const b = analyse(toEngine(project))
  says(b.judgement.verdict.sentence)
  assert.deepEqual(b.entries.map((e) => pct(e.share)), ['<1%', '>99%'])
  says('then under 1% and over 99%')
  assert.equal(b.planning.reason, 'decided')
  says(`(here, T = ${fmt(b.planning.check.x)} K)`)
})

test('guide, section 4: the practice numbers give the sentences the guide quotes', () => {
  const block = /## 4\. Use it on your own measurements[\s\S]*?```\n([\s\S]*?)```/.exec(raw)
  assert.ok(block, 'the practice numbers are in a code block of section 4')
  const table = parseTable(block[1])
  assert.deepEqual(table.header, ['time', 'signal'])
  says(`${table.rows.length} rows read; the first as ${fmt(table.rows[0][0], 8)} and ${fmt(table.rows[0][1], 8)}; columns named time and signal.`)

  const project = blankProject()
  Object.assign(project, { xName: 'time', yName: 'signal', xUnit: 'min', yUnit: 'mV' })
  project.rows = table.rows.map(([x, y], i) => ({ id: `r${i}`, x: String(x), y: String(y), sd: '' }))
  const exp = lawById('decay-exp')
  project.models = [{ id: 'a', name: exp.name, lawId: exp.id, eq: exp.eq, on: true }]
  assert.equal(analyse(toEngine(project)).judgement.verdict.level, 'single')

  // the equation the guide has the reader type
  assert.deepEqual(compile('s0 / (1 + k * time)', ['time']).params, ['s0', 'k'])
  says('"Reads time as the measured input and will fit 2 numbers: s0, k."')
  project.models.push({ id: 'b', name: 'Second order, my version', eq: 's0 / (1 + k * time)', x: 'time', on: true })

  // "Find rivals for me" with those two listed: the straight line comes first
  const two = toEngine(project)
  const found = findRivals(two, analyse(two))
  assert.equal(found.rivals[0].lawId, 'line')
  says(`it lists ${['no', 'one', 'two', 'three', 'four', 'five'][found.rivals.length]}`)
  says(`"No clear difference from ${exp.name} (${Math.max(found.rivals[0].ratioVsBest, 1 / found.rivals[0].ratioVsBest).toFixed(1)} to 1)"`)
  project.models.push({ id: 'c', name: lawById('line').name, lawId: 'line', eq: lawById('line').eq, on: true })

  let a = analyse(toEngine(project))
  says(a.judgement.verdict.sentence)
  says(`The shares are ${a.entries.map((e) => pct(e.share)).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`)
  // no range typed: the assumed one
  says(`the page proposes ${pointsText([a.planning.picks[0].x], 'min')} and expects that measurement to settle only ${pct(a.planning.picks[0].frac)} of the question`)
  // the range of the guide
  Object.assign(project.settings, { lo: '0', hi: '60', step: '5' })
  a = analyse(toEngine(project))
  says(planSentence(project, a.planning))
  assert.ok(farOutside(project, a.planning.picks[0].x))
  says('as it does here for 60 min')
  const [pa, pb, pc] = a.planning.picks[0].predictions.map((q) => Math.round(q.value))
  says(`the exponential expects about ${pa} mV, the second-order equation about ${pb} mV, and the straight line about ${fmt(pc)} mV`)
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) { // "their ranges do not overlap"
    const p = a.planning.picks[0].predictions[i], q = a.planning.picks[0].predictions[j]
    assert.ok(p.high < q.low || q.high < p.low, `${p.name} and ${q.name} overlap`)
  }
  // a batch of two: the second is a repeat of the first, and the page says so
  project.settings.count = 2
  assert.equal(pointsText(analyse(toEngine(project)).planning.picks.map((p) => p.x), 'min'), '60 min, then again at 60 min')
  says('"then again at 60 min"')
  project.settings.count = 1
  // the made-up result of step 5
  project.rows.push({ id: 'new', x: '60', y: '16.4', sd: '', added: true })
  const after = analyse(toEngine(project))
  assert.equal(after.judgement.verdict.level, 'very-strong')
  assert.equal(after.judgement.ranked[0].name, exp.name)
  says('the page then reports very strong evidence for the exponential')
  assert.equal(after.planning.reason, 'decided')
  says(`names the hardest test of that verdict, at ${fmt(after.planning.check.x)} min`)
})

test('guide, section 5.5: the wording of the verdict changes at the ratios the guide gives', async () => {
  const { verdict, ratioText } = await import('./evidence.js')
  const level = (ratio) => verdict([{ id: 'a', name: 'A', share: ratio, adequacy: 'ok' }, { id: 'b', name: 'B', share: 1, adequacy: 'ok' }]).level
  assert.deepEqual([2.99, 3, 19.99, 20, 149.99, 150].map(level), ['no-clear-difference', 'leaning', 'leaning', 'strong', 'strong', 'very-strong'])
  for (const row of ['| No clear difference between A and B | under 3 to 1 |', '| A is ahead of B, but not decisively | 3 to 1 or more, under 20 to 1 |',
    '| Strong evidence for A over B | 20 to 1 or more, under 150 to 1 |', '| Very strong evidence for A over B | 150 to 1 or more |']) says(row)
  assert.equal(ratioText(19.96), '19.9')
  says('(19.9 to 1, not 20 to 1)')
  assert.equal(ratioText(1000), 'more than 1,000')
  says('from 1,000 on is printed as "more than 1,000 to 1"')
})

test('guide, section 5: the counts, the library table and the equation rules match the code', () => {
  says(`one of ${['zero', 'one', 'two', 'three', 'four', 'five'][EXAMPLES.length]} examples`)
  assert.equal(EXAMPLES.filter((e) => e.kind === 'simulated').length, 1)
  says(`has ${LAWS.length} equations in ${['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][FAMILIES.length]} kinds`)
  for (const f of FAMILIES) says(`| ${f.label} |`, '(a row of the library table, named as in the list on the page)')
  // every row of the library table lists as many equations as that kind has
  for (const f of FAMILIES) {
    const row = raw.split('\n').find((l) => l.startsWith(`| ${f.label} |`))
    assert.equal(row.split('|')[3].split(',').length, LAWS.filter((l) => l.family === f.id).length, `equations listed for "${f.label}"`)
  }
  // the functions the guide lists are the ones the equation box accepts ("arctan" is a second spelling of "atan")
  const listed = /- Functions: ([\s\S]*?)\.\n/.exec(raw)[1].match(/`(\w+)/g).map((s) => s.slice(1))
  assert.deepEqual(listed.filter((f) => f !== 'pow').sort(), FUNCTION_NAMES.filter((f) => f !== 'arctan').sort())
  for (const fn of FUNCTION_NAMES) assert.ok(compile(`a * ${fn}(x)`, ['x']).params.includes('a'))
  // rules stated in section 5.4
  assert.throws(() => compile('2x + a', ['x']), /may be missing/)
  assert.deepEqual(compile('a * e^x', ['x']).params, ['a']) // "e^x ... read as exp(…)"
  assert.equal(compile('a * e^x', ['x']).euler, true)
  assert.deepEqual(compile('a * e * x', ['x']).params, ['a', 'e']) // "Anywhere else, e is a name like any other"
  assert.deepEqual(compile('K * x + k', ['x']).params, ['K', 'k']) // names are case-sensitive
  // messages quoted in section 6
  for (const [eq, message] of [['1,5 * a * x', 'A comma is not expected here. Write decimals with a point: 8.314, not 8,314'], ['a * x)', 'One ")" too many, or a "(" is missing before it'],
    ['(a + b * x', 'The equation ends too early: expected ")"'], ['ln(y) = a + b * x', 'The left side is ln(...), a function of what you measure.']]) {
    assert.throws(() => compile(eq, ['x']), (e) => e.message.startsWith(message), eq)
    says(`| ${message.replace('*', '\\*')}`)
  }
  assert.deepEqual(compile('a * pi * x', ['x']).params, ['a'])
})

test('guide, sections 5 and 9: the marks and limits the guide names are those of the code', async () => {
  const { DECIDED_SHARE } = await import('./evidence.js')
  const { MIN_SHARE } = await import('./engine.js')
  const { MAX_MODELS } = await import('./project.js')
  assert.equal(DECIDED_SHARE, 0.95)
  says('One explanation holds at least 95% of the evidence among those listed.')
  assert.equal(MIN_SHARE, 1e-4)
  says('its share is under 0.01%')
  assert.equal(MAX_MODELS, 12)
  says('Up to twelve explanations can be listed.')
  const most = toEngine({ ...blankProject(), settings: { ...blankProject().settings, count: 9, replicates: 9 } }).settings
  assert.deepEqual([most.count, most.replicates], [4, 5])
  says('| Measurements to plan | 1 to 4.')
  says('| Repeats at each point | 1 to 5.')
})

test('guide, section 7: the study numbers are those of the summary file', () => {
  const s = JSON.parse(readFileSync(join(root, 'research', 'rival_models', 'after_endsfirst', 'simulation_summary.json'), 'utf8'))
  // the first run, which the guide gives next to the second
  const s1 = JSON.parse(readFileSync(join(root, 'research', 'rival_models', 'simulation_summary.json'), 'utf8'))
  const iv1 = (q) => `${(100 * q.diff).toFixed(1)} [${(100 * q.lo).toFixed(1)}, ${(100 * q.hi).toFixed(1)}]`
  says(`The first run gave ${iv1(s1.pooled['designed-minus-even-after-2'])} and ${iv1(s1.pooled['designed-minus-even-after-4'])}.`)
  // what the guide says about the fitter is what the page says (FITTER_NOTE, checked by fit.test.mjs)
  assert.match(FITTER_NOTE, /all 17 with each random seed tested \(three in the tests; ten in one further run\)/)
  says('reaches the certified answer in all 17 with no starting values given, with each random seed tested (three in the tests; ten in one further run)')
  const pt = (v) => (100 * v).toFixed(1)
  const two = s.pooled['designed-minus-even-after-2'], four = s.pooled['designed-minus-even-after-4']
  assert.ok(two.lo > 0, 'the guide says "clearly better": the whole interval must be above zero')
  says(`${pt(two.diff)} percentage points [${pt(two.lo)}, ${pt(two.hi)}]`)
  // the ends-first baseline (post-hoc): the guide states its numbers and the K of N of its own scenarios
  const ends = s.pooled['designed-minus-ends-after-2'], ends4 = s.pooled['designed-minus-ends-after-4']
  assert.ok(ends.lo > 0 && ends.posthoc, 'the guide says "clearly better, but by under one point": the whole interval is above zero, and it is post-hoc')
  assert.ok(ends.diff < 0.01, 'the guide says "by under one point"')
  const better = ends.perScenario.filter((q) => q.lo > 0).length, worse = ends.perScenario.filter((q) => q.hi < 0).length
  says(`leaves the proposed measurements ${pt(ends.diff)} percentage points [${pt(ends.lo)}, ${pt(ends.hi)}] ahead after two added measurements`)
  says(`they were clearly better in ${better} of ${ends.perScenario.length} and clearly worse in ${worse} of ${ends.perScenario.length}`)
  says(`(${pt(ends4.diff)} [${pt(ends4.lo)}, ${pt(ends4.hi)}] against the two ends first)`)
  says(`clearly better in ${two.perScenario.filter((q) => q.lo > 0).length} of ${two.perScenario.length}`)
  says(`${pt(four.diff)} percentage points [${pt(four.lo)}, ${pt(four.hi)}]`)
  const listed = s.scenarios.filter((q) => !q.misspecified), un = s.scenarios.find((q) => q.misspecified)
  says(`(${listed.length} scenarios, ${listed[0].runs} runs each)`)
  const whole = (v) => `${(100 * v).toFixed(0)}%`
  says(`a wrong law reached 95% in ${whole(un.after[1].designed.wrong)} of ${un.runs} runs after a single proposed measurement`)
  assert.equal(un.after[1].designed.leaderFlagged, un.after[2].designed.leaderFlagged)
  says(`warned in ${whole(un.after[1].designed.leaderFlagged)} of those runs after one and after two added measurements, and in ${whole(un.after[4].designed.leaderFlagged)} after four`)
})

test('guide, section 7: the second test, fixed in advance, is quoted from its summary file', () => {
  const f = JSON.parse(readFileSync(join(root, 'research', 'rival_models', 'interior', 'simulation_summary.json'), 'utf8'))
  const pt = (v) => (100 * v).toFixed(1)
  const q = f.pooled['designed-minus-gap-after-3']
  assert.ok(q.primary && q.lo <= 0 && q.hi >= 0, 'the guide says "not clearly different": the interval includes zero')
  says(`**not clearly different** after three added measurements, pooled: ${pt(q.diff)} percentage points [${pt(q.lo)}, ${pt(q.hi)}]`)
  const n = q.perScenario.length, better = q.perScenario.filter((r) => r.lo > 0), worse = q.perScenario.filter((r) => r.hi < 0)
  assert.equal(n, 8)
  says(`clearly better in ${better.length} of ${n} (the mixture of two components: ${pt(better[0].diff)} [${pt(better[0].lo)}, ${pt(better[0].hi)}]) and clearly worse in ${worse.length} of ${n}`)
  assert.equal(better[0].id, 'mixgt-B')
  const near = (v, k = 1) => v >= k - 0.0025 - 1e-9 // 399 of 400 runs
  const all = f.scenarios.filter((r) => r.after[3].designed.correct === 1 && r.after[3].gap.correct === 1).length
  const most = f.scenarios.filter((r) => near(r.after[3].designed.correct) && near(r.after[3].gap.correct)).length - all
  const atStart = f.scenarios.filter((r) => near(r.after[0].designed.correct)).length
  says(`In ${all} of the ${n} both rules had decided every run by the third added measurement (in ${most} more, all but one run of 400), and ${atStart} of the ${n} were already decided in at least 399 of 400 runs before any measurement was added`)
  const m2 = f.pooled['designed-minus-gap-after-2'].perScenario.find((r) => r.id === 'mixgt-B')
  says(`(the mixture, after two added measurements: ${pt(m2.diff)} [${pt(m2.lo)}, ${pt(m2.hi)}])`)
  says('It used 8 set-ups in which both ends were already measured')
})
