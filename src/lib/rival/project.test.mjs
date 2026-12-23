// The page-side helpers of the rival-explanations tool: typed numbers, pasted tables, the project file, the lab sheet, and the
// sentence the page writes about the simulation study.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MAX_MODELS, MAX_ROWS, aPct, autoRange, blankProject, equationOf, fmt, fromExample, labSheet, notNumber, num, numbers, odds, parseTable, pct, percent, pointsText, rangeDigits, readProject, toCsv, toEngine, resultRow, scatterText, typicalError } from './project.js'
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
  // a unit after the number, or a space inside it, is not read as a number (and never as another number)
  for (const bad of ['', '  ', 'abc', '1,2,3', '1.2.3', '12 kg', '60 min', '1 200', '1 2', 'NaN', 'Infinity']) assert.ok(Number.isNaN(num(bad)), bad)
  assert.ok(notNumber('60 min')); assert.ok(!notNumber('')); assert.ok(!notNumber(' 60 '))
  assert.equal(fmt(0.000012345), '1.234e−5')
  assert.equal(fmt(-0.000012345), '−1.234e−5')
  assert.equal(fmt(1234.5678), '1235')
  assert.equal(fmt(-0.5), '−0.5')
  assert.equal(fmt(NaN), '–')
  assert.equal(pct(0.999), '>99%'); assert.equal(pct(0.001), '<1%'); assert.equal(pct(0.5), '50%')
  // a share or a chance is an estimate: its ends are never printed as certain
  assert.equal(pct(0), '<1%'); assert.equal(pct(1), '>99%'); assert.equal(pct(1 - 1e-17), '>99%')
  assert.equal(percent(0.04), '4%'); assert.equal(percent(0.997), '99.7%'); assert.equal(percent(1.2), '120%')
  assert.equal(aPct(0.87), 'an 87%'); assert.equal(aPct(0.08), 'an 8%'); assert.equal(aPct(0.11), 'an 11%'); assert.equal(aPct(0.18), 'an 18%'); assert.equal(aPct(0.52), 'a 52%'); assert.equal(aPct(0.001), 'a <1%')
  // several repeats typed into one box
  assert.deepEqual(numbers('16.4 16,9; 17.1'), [16.4, 16.9, 17.1]); assert.deepEqual(numbers('16.4, 17.1'), [16.4, 17.1]); assert.deepEqual(numbers(' 5 '), [5])
  assert.equal(numbers('16.4 mV'), null); assert.equal(numbers(''), null)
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
  assert.equal(parseTable('1,200\t3.5\n2,400\t7,1').commaThree, 2) // counted, so the page can say how 1,200 was read
  assert.deepEqual(parseTable('1.0   2.0  0.1\n2.0   3.9  0.1').rows, [[1, 2, 0.1], [2, 3.9, 0.1]])
  const messy = parseTable('# comment\nx,y\n1,2\n\nbroken,row\n3,4\n')
  assert.deepEqual(messy.rows, [[1, 2], [3, 4]])
  assert.equal(messy.skipped, 1)
  assert.deepEqual(parseTable('').rows, [])
})

test('a pasted block with decimal commas and spaces between the columns is read as it was meant, or not at all', () => {
  // as many European instruments export: the comma is the decimal mark, the space separates the columns
  const t = parseTable('1 2,31\n2 3,96\n3 6,1\n4 8,2\n5 9,9\n6 12,2')
  assert.deepEqual(t.rows, [[1, 2.31], [2, 3.96], [3, 6.1], [4, 8.2], [5, 9.9], [6, 12.2]])
  assert.deepEqual(parseTable('1,5 2,31\n2,5 3,96').rows, [[1.5, 2.31], [2.5, 3.96]])
  assert.deepEqual(parseTable('1, 2.31\n2, 3.96').rows, [[1, 2.31], [2, 3.96]]) // an ordinary CSV still splits on its commas
  assert.deepEqual(parseTable('1,2\n3,4').rows, [[1, 2], [3, 4]])
  // a CSV file written with decimal commas quotes its numbers: the comma inside the quotes is the decimal mark
  assert.deepEqual(parseTable('"1,5","2,5"\n"3,5","4,5"').rows, [[1.5, 2.5], [3.5, 4.5]])
  assert.deepEqual(parseTable('"T","k"\n"300","1,5","0,1"').rows, [[300, 1.5, 0.1]])
  // a number with a thousands separator cannot be read: the line is skipped and counted, and is not taken for a header
  const k = parseTable('1,234.5\t2\n3\t4')
  assert.equal(k.header, null); assert.deepEqual(k.rows, [[3, 4]]); assert.equal(k.skipped, 1)
  assert.deepEqual(parseTable('time (min)\tsignal\n1\t2').header, ['time (min)', 'signal'])
})

test('the range assumed when none is typed stays on the measured side of zero', () => {
  assert.deepEqual(autoRange([0, 10]), { lo: 0, hi: 12.5 })
  assert.deepEqual(autoRange([300, 400]), { lo: 275, hi: 425 })
  assert.deepEqual(autoRange(Array.from({ length: 200000 }, (_, i) => i)), { lo: 0, hi: 249999 }) // no stack overflow on a long column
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

test('what is wrong with a typed range is reported, never silently replaced', () => {
  const p = fromExample(EXAMPLES.find((e) => e.id === 'misra'))
  const withRange = (lo, hi, step = '') => toEngine({ ...p, settings: { ...p.settings, lo, hi, step } })
  let e = withRange('0', '60 min')
  assert.equal(e.problems.hi, true); assert.equal(e.assumed.hi, true); assert.equal(e.problems.lo, false)
  e = withRange('500', '100')
  assert.equal(e.problems.order, true)
  e = withRange('100', '500', '1000')
  assert.equal(e.problems.stepTooBig, true); assert.equal(e.settings.range.step, null)
  e = withRange('100', '500', '-5')
  assert.equal(e.problems.step, true)
  e = withRange('100', '500', '50')
  assert.deepEqual(Object.values(e.problems), [false, false, false, false, false, false])
  assert.deepEqual(e.assumed, { lo: false, hi: false })
})

test('an assumed range stays inside 0 to 1 while an equation for a fraction is listed', () => {
  const rows = [0, 0.2, 0.4, 0.6, 0.8, 1].map((x, i) => ({ id: `r${i}`, x: String(x), y: String(380 - 130 * x), sd: '' }))
  const base = { ...blankProject(), rows, models: [{ id: 'f', name: 'Fox', lawId: 'fox', eq: '', on: true }, { id: 'l', name: 'Line', lawId: 'line', eq: '', on: true }] }
  let e = toEngine(base)
  assert.deepEqual(e.auto, { lo: 0, hi: 1 }); assert.equal(e.autoClipped, true); assert.deepEqual([e.settings.range.lo, e.settings.range.hi], [0, 1])
  e = toEngine({ ...base, models: base.models.slice(1) }) // without the fraction law the range is widened as usual
  assert.deepEqual(e.auto, { lo: 0, hi: 1.25 }); assert.equal(e.autoClipped, false)
  e = toEngine({ ...base, models: [{ ...base.models[0], on: false }, base.models[1]] }) // a law that is switched off does not count
  assert.equal(e.autoClipped, false)
  e = toEngine({ ...base, settings: { ...base.settings, lo: '0', hi: '125' } }) // a typed range is never changed, only reported
  assert.equal(e.settings.range.hi, 125); assert.equal(e.problems.fraction, true)
  e = toEngine({ ...base, settings: { ...base.settings, lo: '0.1', hi: '0.9' } })
  assert.equal(e.problems.fraction, false)
})

test('small wordings: a large log-scale scatter as a factor, a repeated point, columns of a pasted block, digits out of range', () => {
  assert.equal(scatterText(6.5, false, 'MPa'), '6.5 MPa'); assert.equal(scatterText(6.5, false), '6.5')
  assert.equal(scatterText(0.04, true), '4% of the value'); assert.equal(scatterText(0.3, true), '30% of the value')
  assert.equal(scatterText(1.033, true), 'a factor of 2.8 either way'); assert.equal(scatterText(119, true), 'more than a factor of 100 either way')
  assert.equal(pointsText([200, 2, 200], 'µm'), '200 µm, then 2 µm, then again at 200 µm')
  assert.equal(pointsText([60, 60], 'min'), '60 min, then again at 60 min')
  assert.equal(parseTable('1\t5\t395\t10\n2\t8\t323\t9').columns, 4)
  assert.equal(parseTable('x y\n1 2\n2 3').columns, 2)
  assert.equal(parseTable('').columns, 0)
  for (const d of [0, -3, 101, 1e9, NaN, 2.6]) assert.doesNotThrow(() => fmt(1234.5678, d)) // a caller's arithmetic can never crash the page
  assert.equal(fmt(1234.5678, 101), '1234.5678'); assert.equal(fmt(1234.5678, NaN), '1235')
})

test('a proposed point is printed with the digits it is stored with', () => {
  // x = 10001 ... 10006: four significant figures would print every proposal as 10000 or 10010
  const rows = [10001, 10002, 10003, 10004, 10005, 10006].map((x, i) => ({ id: `r${i}`, x: String(x), y: String(2 + 0.5 * (x - 10000) + [0.03, -0.05, 0.04, -0.02, 0.05, -0.04][i]), sd: '' }))
  const eng = toEngine({ ...blankProject(), rows, models: [{ id: 'a', name: 'Line', lawId: 'line' }, { id: 'b', name: 'Quadratic', lawId: 'quadratic' }] })
  const a = analyse(eng)
  assert.ok(eng.xDigits >= 6, `digits ${eng.xDigits}`)
  for (const pk of a.planning.picks) assert.equal(num(fmt(pk.x, eng.xDigits)), pk.x, 'the printed x is the stored x')
  assert.ok(a.planning.picks.length > 0)
})

test('the symbol of the measured input stays with a typed equation when the column is renamed', () => {
  const p = fromExample(EXAMPLES.find((e) => e.id === 'danwood')) // equations written with T, column named T
  assert.deepEqual(p.models.map((m) => m.x), ['T', 'T', 'T'])
  const before = analyse(toEngine(p)).entries.map((e) => e.fit.theta)
  for (const xName of ['Temperature', 'a', 'n']) { // a and n are fitted numbers of these equations
    const after = analyse(toEngine({ ...p, xName }))
    assert.deepEqual(after.entries.map((e) => e.error), [null, null, null], xName)
    assert.deepEqual(after.entries.map((e) => e.fit.theta), before, `renaming the column to ${xName} changes no fit`)
    assert.deepEqual(after.entries.map((e) => e.symbol), ['T', 'T', 'T'])
  }
  assert.deepEqual(equationOf(p.models[0]), { text: 'a * T^4', symbol: 'T', law: null })
  // a project saved before the symbol was stored gets it from the column name it was saved with
  const old = JSON.parse(JSON.stringify(p)); for (const m of old.models) delete m.x
  assert.deepEqual(readProject(JSON.stringify(old)).models.map((m) => m.x), ['T', 'T', 'T'])
})

test('a project file keeps its example, and a damaged one is repaired, not half-used', () => {
  const ids = EXAMPLES.map((e) => e.id)
  const p = fromExample(EXAMPLES.find((e) => e.simulated))
  assert.equal(readProject(JSON.stringify(p), ids).exampleId, p.exampleId, 'the simulated example is still known as simulated after a reload')
  assert.equal(readProject(JSON.stringify({ ...p, exampleId: 'no-such-example' }), ids).exampleId, null)
  assert.equal(readProject(JSON.stringify(p)).exampleId, null)
  const twice = { ...p, models: [p.models[0], { ...p.models[1], id: p.models[0].id }], settings: { ...p.settings, count: 99, replicates: -3 } }
  const back = readProject(JSON.stringify(twice), ids)
  assert.notEqual(back.models[0].id, back.models[1].id, 'two explanations never share an id')
  assert.equal(back.settings.count, 4); assert.equal(back.settings.replicates, 1)
  const many = { ...p, models: Array.from({ length: 30 }, (_, i) => ({ id: `m${i}`, name: `E${i}`, eq: `a${i} * x` })) }
  assert.equal(readProject(JSON.stringify(many)).models.length, MAX_MODELS)
})

test('a lab sheet cell that a spreadsheet would run as a formula is written as text', () => {
  const csv = toCsv([['=HYPERLINK("http://x","y")', '+1+1', '@a', -3.2, '-3.2', 'plain']])
  assert.equal(csv, `"'=HYPERLINK(""http://x"",""y"")",'+1+1,'@a,-3.2,-3.2,plain\r\n`)
  assert.equal(toCsv([['x\rA2', 'b']]), '"x\rA2",b\r\n') // a carriage return inside a cell does not start a new line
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
  // a long number is not cut into a different number: it is marked, and reads as not a number
  const long = readProject(JSON.stringify({ format: p.format, rows: [{ x: '0.000000000000000000000000000000000000000012', y: '1' }], models: [] }))
  assert.ok(Number.isNaN(num(long.rows[0].x)))
  const big = readProject(JSON.stringify({ format: p.format, rows: Array.from({ length: MAX_ROWS + 5 }, (_, i) => ({ x: i, y: i })), models: [] }))
  assert.equal(big.rows.length, MAX_ROWS)
  assert.equal(odd.models.length, 1); assert.notEqual(odd.models[0].id, '<script>')
  assert.equal(odd.settings.noiseMode, 'estimate'); assert.equal(odd.settings.count, 1); assert.ok(!('extra' in odd.settings))
})

test('the lab sheet lists each proposed point with what every explanation expects, and says these are predictions', () => {
  const ex = EXAMPLES.find((e) => e.id === 'misra')
  const project = fromExample(ex)
  const a = analyse(toEngine({ ...project, settings: { ...project.settings, count: 2 } }))
  const letters = new Map(project.models.map((m, i) => [m.id, 'ABCD'[i]]))
  const sheet = labSheet(project, a.planning, letters)
  const lines = sheet.trim().split('\r\n')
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
  const real = JSON.parse(readFileSync(join(here, '..', '..', '..', 'research', 'rival_models', 'after_endsfirst', 'simulation_summary.json'), 'utf8'))
  const text = studyText(real, real)
  assert.match(text, /A check added after those results were seen \(post-hoc\)/)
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
  // the ends-first baseline (post-hoc): its numbers are printed as they are, with the wording of its own interval
  const e = real.pooled['designed-minus-ends-after-2']
  assert.ok(text.includes(`${pt1(e.diff)} percentage points [${pt1(e.lo)}, ${pt1(e.hi)}]`), text)
  assert.match(text, /both ends of the range first \(added after the results above were seen: post-hoc\)/)
  const withEnds = (lo, hi, per) => studyText({ ...real, pooled: { ...real.pooled, 'designed-minus-ends-after-2': { diff: (lo + hi) / 2, lo, hi, perScenario: per.map(([a, b], i) => ({ id: `s${i}`, diff: (a + b) / 2, lo: a, hi: b })) } } })
  assert.match(withEnds(0.003, 0.015, [[0.04, 0.09], [-0.035, -0.0025], [0, 0]]), /clearly better pooled.*clearly better in 1 of 3 and clearly worse in 1 of 3/)
  assert.match(withEnds(-0.01, 0.02, [[-0.1, 0.1], [-0.1, 0.1]]), /not clearly different pooled/)
  assert.match(withEnds(-0.3, -0.1, [[-0.3, -0.1], [-0.3, -0.1]]), /clearly worse pooled/)
  assert.match(withEnds(0.1, 0.2, [[0.1, 0.2], [0.1, 0.2]]), /in each of the 2 scenarios/)
  // the closing sentence about the two ends appears only when the ends-first gain is under half the gain over the random order
  assert.match(text, /most of the gain over evenly spaced points in a random order is the value of measuring the two ends/)
  assert.doesNotMatch(withEnds(0.1, 0.2, [[0.1, 0.2], [0.1, 0.2]]), /most of the gain over evenly spaced points/)
  // the second study, fixed in advance (interior/): its primary comparison is printed as it is, with the wording of its own interval
  const fair = JSON.parse(readFileSync(join(here, '..', '..', '..', 'research', 'rival_models', 'interior', 'simulation_summary.json'), 'utf8'))
  const withFair = (lo, hi, per) => studyText(real, real, { ...fair, pooled: { ...fair.pooled, 'designed-minus-gap-after-3': { diff: (lo + hi) / 2, lo, hi, perScenario: per.map(([a, b], i) => ({ id: `s${i}`, diff: (a + b) / 2, lo: a, hi: b })) } } })
  const f = fair.pooled['designed-minus-gap-after-3'], fb = f.perScenario.filter((q) => q.lo > 0).length
  const ftext = studyText(real, real, fair)
  assert.ok(ftext.includes(`${pt1(f.diff)} percentage points [${pt1(f.lo)}, ${pt1(f.hi)}]`), ftext)
  assert.match(ftext, new RegExp(`A second test, fixed in advance, used ${f.perScenario.length} set-ups`))
  assert.match(ftext, new RegExp(`${f.lo > 0 ? 'clearly better' : f.hi < 0 ? 'clearly worse' : 'not clearly different'} pooled after three added measurements`))
  assert.match(ftext, new RegExp(`one scenario at a time clearly better in ${fb} of ${f.perScenario.length}`))
  assert.doesNotMatch(studyText(real, real), /A second test/)
  assert.match(withFair(-0.01, 0.02, [[-0.1, 0.1], [-0.1, 0.1]]), /not clearly different pooled after three/)
  assert.match(withFair(0.05, 0.1, [[0.05, 0.3], [-0.1, 0.1]]), /clearly better pooled after three.*by at least the 3 points set in advance as worth following; one scenario at a time clearly better in 1 of 2/)
  assert.match(withFair(0.005, 0.02, [[0.05, 0.3], [-0.1, 0.1]]), /clearly better pooled after three.*but by less than the 3 points set in advance/)
  assert.match(withFair(-0.3, -0.1, [[-0.3, -0.1], [-0.3, -0.1]]), /clearly worse pooled after three.*clearly worse in 2 of 2/)
})

test('a result recorded when each row has its own error gets an error too, so the fit does not leave it out', () => {
  const rows = [{ x: '1', y: '2', sd: '0.3' }, { x: '2', y: '3', sd: '0.5' }, { x: '3', y: '4', sd: '0.4' }, { x: '4', y: '5', sd: '' }]
  assert.equal(typicalError(rows), 0.4)
  assert.equal(typicalError(rows.slice(0, 2)), 0.4)
  assert.equal(typicalError([{ x: '1', y: '2', sd: '' }]), null)
  assert.equal(resultRow(5, 6, { ownErrors: true, rows }).sd, '0.4')
  assert.equal(resultRow(5, 6, { ownErrors: true, typed: '0.25', rows }).sd, '0.25')
  assert.equal(resultRow(5, 6, { ownErrors: true, typed: 'abc', rows }).sd, '0.4')
  assert.equal(resultRow(5, 6, { ownErrors: false, typed: '0.25', rows }).sd, '')
  const r = resultRow(5, 6.5, { simulated: true })
  assert.deepEqual([r.x, r.y, r.added, r.simulated], ['5', '6.5', true, true])
  // through the engine: the recorded row is used
  const project = { ...blankProject(), rows: [...rows.slice(0, 3), { x: '4', y: '5.1', sd: '0.4' }, { x: '5', y: '5.9', sd: '0.4' }, resultRow(6, 7.2, { ownErrors: true, rows })],
    models: [{ id: 'a', name: 'Line', lawId: 'line', eq: 'a + b * x', on: true }] }
  project.settings = { ...project.settings, noiseMode: 'column' }
  const a = analyse(toEngine(project))
  assert.equal(a.prep.used.length, 6)
  assert.equal(a.prep.dropped.length, 0)
})

test('odds are printed like the verdict prints them', () => {
  assert.equal(odds(19.52), '19.5 to 1')
  assert.equal(odds(1.7), '1.7 to 1')
  assert.equal(odds(Infinity), 'more than 1,000 to 1')
})
