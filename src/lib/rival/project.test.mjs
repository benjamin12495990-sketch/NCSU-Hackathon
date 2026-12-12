// The page-side helpers of the rival-explanations tool: typed numbers, pasted tables, the project file, the lab sheet, and the
// sentence the page writes about the simulation study.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { autoRange, blankProject, equationOf, fmt, fromExample, labSheet, num, odds, parseTable, pct, pointsText, rangeDigits, readProject, toEngine } from './project.js'
import { EXAMPLES } from './examples.js'
import { analyse } from './engine.js'
import { LAWS } from './library.js'
import { CHECKED, REFERENCES } from './references.js'
import { studyText } from './study.js'

test('numbers as people type them', () => {
  assert.equal(num('1,5'), 1.5)
  assert.equal(num(' 2.5e-3 '), 0.0025)
  assert.equal(num('−4'), -4) // typographic minus
  assert.equal(num('.5'), 0.5)
  for (const bad of ['', '  ', 'abc', '1,2,3', '1.2.3', '12 kg', 'NaN', 'Infinity']) assert.ok(Number.isNaN(num(bad)), bad)
  assert.equal(fmt(0.000012345), '1.234e−5')
  assert.equal(fmt(-0.000012345), '−1.234e−5')
  assert.equal(fmt(1234.5678), '1235')
  assert.equal(fmt(-0.5), '−0.5')
  assert.equal(fmt(NaN), '–')
  assert.equal(pct(0.999), '>99%'); assert.equal(pct(0.001), '<1%'); assert.equal(pct(0.5), '50%'); assert.equal(pct(0), '0%')
  assert.equal(odds(9.44), '9.4 to 1'); assert.equal(odds(5000), 'more than 1,000 to 1')
  // a narrow range is printed with enough digits to show its two ends apart
  const d = rangeDigits(137.02, 136.91, 137.13)
  assert.notEqual(fmt(136.91, d), fmt(137.13, d))
  assert.equal(rangeDigits(10, 5, 15), 3); assert.equal(rangeDigits(1, 1, 1), 4)
})

test('a pasted block: tabs, commas, semicolons with decimal commas, spaces, a header, a third column', () => {
  assert.deepEqual(parseTable('T\tk\n300\t1.5\n310\t2.5\n').rows, [[300, 1.5], [310, 2.5]])
  assert.deepEqual(parseTable('T\tk\n300\t1.5').header, ['T', 'k'])
  assert.deepEqual(parseTable('1,2\n3,4').rows, [[1, 2], [3, 4]])
  assert.deepEqual(parseTable('1,5;2,5\n3,5;4,5').rows, [[1.5, 2.5], [3.5, 4.5]])
  assert.deepEqual(parseTable('1.0   2.0  0.1\n2.0   3.9  0.1').rows, [[1, 2, 0.1], [2, 3.9, 0.1]])
  const messy = parseTable('# comment\nx,y\n1,2\n\nbroken,row\n3,4\n')
  assert.deepEqual(messy.rows, [[1, 2], [3, 4]])
  assert.equal(messy.skipped, 1)
  assert.deepEqual(parseTable('').rows, [])
})

test('the range assumed when none is typed stays on the measured side of zero', () => {
  assert.deepEqual(autoRange([0, 10]), { lo: 0, hi: 12.5 })
  assert.deepEqual(autoRange([300, 400]), { lo: 275, hi: 425 })
  assert.deepEqual(autoRange([-10, 10]), { lo: -15, hi: 15 })
  assert.equal(autoRange([5]), null)
  assert.equal(autoRange([5, 5]), null)
})

test('the assumed range never touches zero when every measured input is on one side of it', () => {
  // a range that reached zero would keep every law with no value there (a power law, 1/x, a logarithm) out of the search for rivals
  assert.deepEqual(autoRange([1, 10]), { lo: 0.5, hi: 12.25 })
  assert.deepEqual(autoRange([5, 50]), { lo: 2.5, hi: 61.25 })
  assert.deepEqual(autoRange([-10, -1]), { lo: -12.25, hi: -0.5 })
  assert.deepEqual(autoRange([-10, 0]), { lo: -12.5, hi: 0 })
  assert.deepEqual(autoRange([340, 400]), { lo: 325, hi: 415 })
})

test('a typed equation is shown without its left-hand side, and a library law in its own symbols', () => {
  assert.equal(equationOf({ eq: 'signal = s0 / (1 + k * time)' }).text, 's0 / (1 + k * time)')
  assert.equal(equationOf({ eq: 'a * x + b' }).text, 'a * x + b')
  assert.equal(equationOf({ lawId: 'line', eq: 'ignored' }).text, 'a + b * x')
})

test('proposed points as a phrase, with a repeated point named as a repeat', () => {
  assert.equal(pointsText([260], 'K'), '260 K')
  assert.equal(pointsText([260, 305], 'K'), '260 K, then 305 K')
  assert.equal(pointsText([60, 60], 'min'), '60 min, then again at 60 min')
  assert.equal(pointsText([1.5, 2, 2]), '1.5, then 2, then again at 2')
})

test('toEngine drops empty lines, counts unreadable ones and clamps the planning settings', () => {
  const p = blankProject()
  p.rows = [{ id: 'a', x: '1', y: '2', sd: '' }, { id: 'b', x: '', y: '', sd: '' }, { id: 'c', x: '3', y: 'oops', sd: '' }, { id: 'd', x: '4', y: '5,5', sd: '0.1' }]
  p.models = [{ id: 'm1', name: 'Line', lawId: 'line', on: true }, { id: 'm2', name: 'Off', lawId: 'quadratic', on: false }]
  p.settings.count = 99; p.settings.replicates = 0
  const e = toEngine(p)
  assert.deepEqual(e.rows.map((r) => [r.x, r.y, r.sd]), [[1, 2, undefined], [4, 5.5, 0.1]])
  assert.deepEqual(e.incomplete, ['c'])
  assert.deepEqual(e.models.map((m) => m.id), ['m1'])
  assert.equal(e.settings.count, 4); assert.equal(e.settings.replicates, 1)
  assert.deepEqual(e.settings.range, { lo: 0.25, hi: 4.75, step: null })
  assert.deepEqual(e.settings.noise, { mode: 'estimate' })
})

test('every example loads through the page path and gives the same analysis as the engine path', () => {
  for (const ex of EXAMPLES) {
    const viaPage = analyse(toEngine(fromExample(ex)))
    const direct = analyse({ rows: ex.rows, xName: ex.xName, models: ex.models, settings: ex.settings })
    assert.deepEqual(viaPage.entries.map((e) => e.share), direct.entries.map((e) => e.share), ex.id)
    assert.deepEqual(viaPage.planning.picks.map((p) => p.x), direct.planning.picks.map((p) => p.x), ex.id)
  }
})

test('a saved project reads back; anything else is refused', () => {
  const p = fromExample(EXAMPLES[0])
  p.rows.push({ id: 'new', x: '900', y: '90', sd: '', added: true })
  const back = readProject(JSON.stringify(p))
  assert.deepEqual(back.rows.map((r) => [r.x, r.y, !!r.added]), p.rows.map((r) => [r.x, r.y, !!r.added]))
  assert.deepEqual(back.models.map((m) => [m.id, m.name, m.eq]), p.models.map((m) => [m.id, m.name, m.eq]))
  assert.deepEqual(back.settings, p.settings)
  assert.throws(() => readProject('not json'), /not a project/)
  assert.throws(() => readProject('{"rows":[]}'), /not a project/)
  // hostile or broken content is cut down, not trusted
  const odd = readProject(JSON.stringify({ format: p.format, rows: [{ x: { a: 1 }, y: 'x'.repeat(500) }], models: [{ id: '<script>', name: 5, eq: 'a*x' }, { lawId: 'no-such-law' }],
    settings: { noiseMode: 'evil', count: 'many', extra: 1 } }))
  assert.equal(odd.rows[0].x, ''); assert.equal(odd.rows[0].y.length, 40)
  assert.equal(odd.models.length, 1); assert.notEqual(odd.models[0].id, '<script>')
  assert.equal(odd.settings.noiseMode, 'estimate'); assert.equal(odd.settings.count, 1); assert.ok(!('extra' in odd.settings))
})

test('the lab sheet lists each proposed point with what every explanation expects, and says these are predictions', () => {
  const ex = EXAMPLES.find((e) => e.id === 'misra')
  const project = fromExample(ex)
  const a = analyse(toEngine({ ...project, settings: { ...project.settings, count: 2 } }))
  const letters = new Map(project.models.map((m, i) => [m.id, 'ABCD'[i]]))
  const sheet = labSheet(project, a.planning, letters)
  const lines = sheet.trim().split('\n')
  assert.match(lines[0], /^pressure,repeats,measured volume,A expects,A low \(90%\),A high \(90%\),B expects/)
  assert.equal(lines[1].split(',').length, 3 + 3 * 4)
  assert.equal(Number(lines[1].split(',')[0]), a.planning.picks[0].x)
  assert.match(sheet, /predictions from fitted equations, not measurements/)
})

test('every library law cites a source that is in the reference list', () => {
  for (const law of LAWS) if (law.ref) assert.ok(REFERENCES[law.ref], `${law.id} cites ${law.ref}`)
  assert.ok(CHECKED.found > 0 && CHECKED.found < CHECKED.total)
})

test('the sentence about the simulation study follows the wording table of docs/AGENTS.md', () => {
  const here = dirname(fileURLToPath(import.meta.url))
  const real = JSON.parse(readFileSync(join(here, '..', '..', '..', 'research', 'rival_models', 'simulation_summary.json'), 'utf8'))
  const text = studyText(real)
  assert.match(text, /^In simulation/)
  // an interval is printed to one decimal, so neither end is rounded past its value
  const pt1 = (v) => (100 * v).toFixed(1), two = real.pooled['designed-minus-even-after-2'], four = real.pooled['designed-minus-even-after-4']
  assert.ok(text.includes(`${pt1(two.diff)} percentage points [${pt1(two.lo)}, ${pt1(two.hi)}]`), text)
  assert.ok(text.includes(`${pt1(four.diff)} percentage points [${pt1(four.lo)}, ${pt1(four.hi)}]`), text)
  const p = real.pooled['designed-minus-even-after-2']
  const allScenarios = p.perScenario.every((s) => s.lo > 0)
  if (p.lo > 0 && allScenarios) assert.match(text, /clearly better/)
  else if (p.lo > 0) assert.match(text, /clearly better in \d of \d/)
  else if (p.hi >= 0) assert.match(text, /no clear difference/i)
  // made-up summaries: the wording must follow the interval, whatever the numbers are
  const fake = (lo, hi, per) => ({ ...real, pooled: { ...real.pooled, 'designed-minus-even-after-2': { diff: (lo + hi) / 2, lo, hi, perScenario: per.map(([a, b], i) => ({ id: `s${i}`, diff: (a + b) / 2, lo: a, hi: b })) } } })
  assert.match(studyText(fake(-0.02, 0.05, [[-0.1, 0.1], [-0.1, 0.1]])), /no clear difference/i)
  assert.doesNotMatch(studyText(fake(-0.02, 0.05, [[-0.1, 0.1], [-0.1, 0.1]])), /clearly better than evenly/)
  assert.match(studyText(fake(0.1, 0.2, [[0.05, 0.3], [-0.1, 0.1]])), /clearly better in 1 of 2/)
  assert.match(studyText(fake(0.1, 0.2, [[0.05, 0.3], [0.02, 0.1]])), /in each of the 2 scenarios/)
  assert.match(studyText(fake(-0.3, -0.1, [[-0.3, -0.1], [-0.3, -0.1]])), /clearly worse/)
})
