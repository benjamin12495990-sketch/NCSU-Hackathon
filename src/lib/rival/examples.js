// Example problems for the rival-models page. Three use real measurements (two NIST reference datasets and one copolymer series
// from the polymer data this project already ships); one is simulated, with its hidden law stated, so the whole loop of
// "measure where the page says, enter the result, watch the odds move" can be tried without a laboratory.

import { compile } from './expr.js'
import { rng } from './stats.js'

const rowsOf = (pairs) => pairs.map(([x, y]) => ({ x, y }))

// A simulated measurement at x from an example's hidden law. Repeatable: the same seed gives the same value. Where the hidden
// law does not hold (truth.defined), there is nothing to simulate: NaN.
export function simulate(example, x, seed) {
  const t = example.truth
  if (t.defined && !t.defined(x)) return NaN
  const clean = compile(t.eq, [t.symbol]).value([x], t.theta)
  const z = rng(seed).normal()
  return t.noise.relative ? clean * Math.exp(t.noise.sd * z) : clean + t.noise.sd * z
}

// The law describes a liquid above T0; at or below it the formula still returns a number, but not a conductivity.
const conductivityTruth = { eq: 'A * exp(-B / (T - T0))', symbol: 'T', theta: [5, 1000, 180], noise: { relative: true, sd: 0.04 },
  defined: (T) => T > 180, domain: 'above 180 K',
  text: 'Vogel-Fulcher-Tammann with A = 5 S/cm, B = 1000 K, T0 = 180 K, and 4% scatter on each value' }
const conductivity = { truth: conductivityTruth }
// Six starting points at the warm end, where the two laws are hard to tell apart. The random draws are fixed (seeds 1000 to 1005);
// with other draws the same six temperatures can start anywhere from "leaning Arrhenius" to "already decided for VFT".
const simulatedRows = [340, 352, 364, 376, 388, 400].map((T, i) => ({ x: T, y: Number(simulate(conductivity, T, 1000 + i).toPrecision(4)) }))

export const EXAMPLES = [
  {
    id: 'misra', kind: 'measured',
    title: 'Gas uptake against pressure (NIST, 14 measurements)',
    blurb: 'NIST lists four different equations for these same 14 measurements. All four follow the points closely. Which one is right matters: they disagree by a factor of 2.7 about the uptake at saturation.',
    xName: 'pressure', yName: 'volume', xUnit: '', yUnit: '',
    rows: rowsOf([[77.6, 10.07], [114.9, 14.73], [141.1, 17.94], [190.8, 23.93], [239.9, 29.61], [289.0, 35.18], [332.8, 40.02], [378.4, 44.82],
      [434.8, 50.76], [477.3, 55.05], [536.8, 61.01], [593.1, 66.40], [689.1, 75.47], [760.0, 81.78]]),
    models: [
      { id: 'misra-a', name: 'Exponential approach (NIST Misra1a)', eq: 'b1 * (1 - exp(-b2 * x))' },
      { id: 'misra-b', name: 'Inverse-square approach (NIST Misra1b)', eq: 'b1 * (1 - (1 + b2 * x / 2)^(-2))' },
      { id: 'misra-c', name: 'Inverse-root approach (NIST Misra1c)', eq: 'b1 * (1 - (1 + 2 * b2 * x)^(-0.5))' },
      { id: 'misra-d', name: 'Hyperbola, the Langmuir form (NIST Misra1d)', eq: 'b1 * b2 * x / (1 + b2 * x)' },
    ],
    settings: { range: { lo: 77.6, hi: 1520, step: null }, count: 1, replicates: 1, logScale: false, noise: { mode: 'estimate' } },
    rangeNote: 'The range is set to twice the highest pressure measured, as an illustration. Set it to what your apparatus can reach.',
    source: 'Measured: a NIST study of monomolecular adsorption in dental research (Misra, 1978), from the NIST Statistical Reference Datasets (Misra1a to Misra1d). The files give no units.',
  },
  {
    id: 'danwood', kind: 'measured',
    title: 'Energy radiated by a lamp filament against temperature (6 measurements)',
    blurb: 'Does the radiated energy grow as the fourth power of temperature, or with another exponent? Six measurements, and a question about one number.',
    xName: 'T', yName: 'energy', xUnit: '1000 K', yUnit: 'per cm² per second',
    rows: rowsOf([[1.309, 2.138], [1.471, 3.421], [1.490, 3.597], [1.565, 4.340], [1.611, 4.882], [1.680, 5.660]]),
    models: [
      { id: 'dan-four', name: 'Fourth power (the Stefan-Boltzmann exponent)', eq: 'a * T^4' },
      { id: 'dan-free', name: 'Power law, exponent free', eq: 'a * T^n' },
      { id: 'dan-exp', name: 'Exponential', eq: 'a * exp(b * T)' },
    ],
    settings: { range: { lo: 1.0, hi: 2.2, step: null }, count: 1, replicates: 1, logScale: false, noise: { mode: 'estimate' } },
    rangeNote: 'The range (1,000 to 2,200 K) is an illustration, not a property of the lamp in the source.',
    source: 'Measured: energy radiated from a carbon filament lamp, in Daniel and Wood, Fitting Equations to Data (1980), first published by Keeping (1962); from the NIST Statistical Reference Datasets (DanWood).',
  },
  {
    id: 'copolymer', kind: 'measured',
    title: 'Glass transition of a copolymer against composition (10 measurements)',
    blurb: 'Methyl acrylate and methyl methacrylate copolymers. Is the simple Fox rule enough, or does the composition dependence need a fitted constant?',
    xName: 'w', yName: 'Tg', xUnit: 'mole fraction of methyl acrylate', yUnit: 'K',
    rows: rowsOf([[0, 378], [0.1143, 375], [0.2246, 364], [0.3333, 349], [0.4354, 338], [0.5369, 326], [0.634, 319], [0.7308, 311], [0.8239, 307], [0.9141, 303]]),
    models: [
      { id: 'co-linear', name: 'Linear rule of mixtures', lawId: 'mix-linear' },
      { id: 'co-fox', name: 'Fox', lawId: 'fox' },
      { id: 'co-gt', name: 'Gordon-Taylor', lawId: 'gordon-taylor' },
      { id: 'co-kwei', name: 'Kwei', lawId: 'kwei' },
    ],
    settings: { range: { lo: 0, hi: 1, step: null }, count: 1, replicates: 1, logScale: false, noise: { mode: 'estimate' } },
    rangeNote: 'The composition is the column x1 of the source file, unchanged. The file does not say what kind of fraction it is; the paper it comes with describes its inputs as mole fractions, and the ten values agree, to within 0.002, with weight fractions of 0, 0.1, … 0.9 converted to mole fractions (arithmetic done for this page, with molar masses 86.09 and 100.12 g/mol). The mixing rules are usually written for weight fractions, so “Fox” here is that rule applied to a mole fraction, and the comparison may come out differently on weight fractions.',
    source: 'Measured: rows MA/MMA of experimental_dataset.csv in Bhati, Afzal, Chew, Browning and Halls, Zenodo (2026), https://doi.org/10.5281/zenodo.19242815, CC BY 4.0; the record reports the values as taken from Penzel, Rieger and Schneider, Polymer 38:325 (1997).',
  },
  {
    id: 'conductivity', kind: 'simulated', simulated: true,
    title: 'Ionic conductivity against temperature (simulated, so you can run the measurements)',
    blurb: 'Six simulated measurements between 340 and 400 K. Arrhenius and VFT both follow them. Because the data are simulated, this example can make the proposed measurement for you.',
    xName: 'T', yName: 'conductivity', xUnit: 'K', yUnit: 'S/cm',
    rows: simulatedRows,
    models: [
      { id: 'cond-arr', name: 'Arrhenius', lawId: 'arrhenius' },
      { id: 'cond-vft', name: 'Vogel-Fulcher-Tammann (VFT)', lawId: 'vft' },
    ],
    settings: { range: { lo: 260, hi: 420, step: 5 }, count: 1, replicates: 1, logScale: true, noise: { mode: 'estimate' } },
    rangeNote: 'The range (260 to 420 K, in steps of 5 K) is part of the made-up scenario.',
    source: `Simulated, not measured. The hidden law is ${conductivityTruth.text}.`,
    truth: conductivityTruth,
  },
]

export const exampleById = (id) => EXAMPLES.find((e) => e.id === id) ?? null
