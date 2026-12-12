// The laws the rival-models tool can put up against each other: named equations from physical chemistry and materials science,
// grouped by the kind of relationship they describe, plus plain shapes (a straight line, a power law) that serve as the sceptic's
// alternatives. Each equation is written in the language of expr.js with the family's own symbol for the measured input.
//
// Every law carries a reference key. The references, and whether each one was matched to a record in OpenAlex, are in
// research/references/rival_models.md and in REFERENCES below. An equation here is a functional form; the tool never claims that a
// law applies to a material, only that its curve does or does not fit the numbers given.

import { compile } from './expr.js'

const R_GAS = '8.314462618' // J/(mol K): the molar gas constant, exact since the 2019 SI (k_B times N_A), rounded to 10 digits

// Least-squares line v = intercept + slope u, used to turn a linearised form of a law into a starting point for the fit.
function line(u, v) {
  const n = u.length
  let su = 0, sv = 0, suu = 0, suv = 0
  for (let i = 0; i < n; i++) { su += u[i]; sv += v[i]; suu += u[i] * u[i]; suv += u[i] * v[i] }
  const den = n * suu - su * su
  if (!(Math.abs(den) > 0)) return null
  const slope = (n * suv - su * sv) / den
  return { slope, intercept: (sv - slope * su) / n }
}
// Starting points from a linearised form: f maps (x, y) rows to (u, v), g maps the line back to parameters. Skipped when the
// transform is not defined for these data (a logarithm of a value that is not positive).
const fromLine = (f, g) => (d) => {
  const u = [], v = []
  for (let i = 0; i < d.x.length; i++) {
    const [a, b] = f(d.x[i], d.y[i])
    if (!Number.isFinite(a) || !Number.isFinite(b)) return []
    u.push(a); v.push(b)
  }
  const l = line(u, v)
  if (!l) return []
  const t = g(l, d)
  return t.every(Number.isFinite) ? [t] : []
}
const ln = Math.log

export const FAMILIES = [
  { id: 'generic', label: 'Plain shapes (no theory)', x: 'x', hint: 'Use these as the sceptic’s alternatives: if a straight line explains the data as well as a mechanism does, the data are not evidence for the mechanism.' },
  { id: 'temperature', label: 'Temperature dependence (rates, conductivity, viscosity)', x: 'T', hint: 'T in kelvin. For values that span orders of magnitude, switch on "scatter grows with the value".' },
  { id: 'saturation', label: 'Uptake that saturates (adsorption isotherms)', x: 'c', hint: 'c is the concentration or pressure; the value is the amount taken up.' },
  { id: 'growth', label: 'Growth toward a plateau over time', x: 't', hint: 't is time from the start, zero or positive.' },
  { id: 'decay', label: 'Decay over time', x: 't', hint: 't is time from the start, zero or positive.' },
  { id: 'mixing', label: 'Property of a two-component blend or copolymer', x: 'w', domain: 'fraction', hint: 'w is the fraction of component 2, from 0 to 1. P1 and P2 are the pure-component values.' },
  { id: 'porosity', label: 'Strength against porosity', x: 'p', domain: 'fraction', hint: 'p is the pore fraction, from 0 to 1.' },
  { id: 'watercement', label: 'Concrete strength against water/cement ratio', x: 'r', hint: 'r is the water/cement ratio by mass.' },
  { id: 'grainsize', label: 'Strength against grain size', x: 'd', hint: 'd is the grain size, in one unit throughout.' },
  { id: 'flow', label: 'Flow curves (shear stress against shear rate)', x: 'g', hint: 'g is the shear rate; the value is the shear stress.' },
]

const pos = (name, about) => ({ name, about, lower: 1e-300 })
const any = (name, about) => ({ name, about })

// needs: 'xpos' = defined only for x > 0, 'xnonneg' = for x >= 0. start(d): optional starting points from { x, y, xmin, xmax }.
export const LAWS = [
  // ---- plain shapes ----
  { id: 'constant', family: 'generic', name: 'No dependence (constant)', shape: 'constant', eq: 'a', params: [any('a', 'the level')], ref: null },
  { id: 'proportional', family: 'generic', name: 'Proportional', shape: 'straight line through zero', eq: 'b * x', params: [any('b', 'slope')], ref: null },
  { id: 'line', family: 'generic', name: 'Straight line', shape: 'straight line', eq: 'a + b * x', params: [any('a', 'value at x = 0'), any('b', 'slope')], ref: null },
  { id: 'quadratic', family: 'generic', name: 'Quadratic', shape: 'parabola', eq: 'a + b * x + c * x^2', params: [any('a', 'value at x = 0'), any('b', 'slope at x = 0'), any('c', 'curvature')], ref: null },
  { id: 'power', family: 'generic', name: 'Power law', shape: 'power law', eq: 'a * x^b', needs: 'xpos', params: [any('a', 'value at x = 1'), any('b', 'exponent')], ref: null,
    start: fromLine((x, y) => [ln(x), ln(y)], (l) => [Math.exp(l.intercept), l.slope]) },
  { id: 'exponential', family: 'generic', name: 'Exponential', shape: 'exponential', eq: 'a * exp(b * x)', params: [any('a', 'value at x = 0'), any('b', 'rate')], ref: null,
    start: fromLine((x, y) => [x, ln(y)], (l) => [Math.exp(l.intercept), l.slope]) },
  { id: 'logarithm', family: 'generic', name: 'Logarithmic', shape: 'logarithm', eq: 'a + b * log(x)', needs: 'xpos', params: [any('a', 'value at x = 1'), any('b', 'change per e-fold of x')], ref: null },
  { id: 'reciprocal', family: 'generic', name: 'Reciprocal', shape: 'offset plus 1/x', eq: 'a + b / x', needs: 'xpos', params: [any('a', 'limit at large x'), any('b', 'coefficient of 1/x')], ref: null },
  { id: 'hyperbola', family: 'generic', name: 'Saturating hyperbola', shape: 'saturating hyperbola', eq: 'a * x / (b + x)', needs: 'xnonneg', params: [any('a', 'plateau'), pos('b', 'x at half the plateau')], ref: null },
  { id: 'expplateau', family: 'generic', name: 'Exponential approach to a plateau, with offset', shape: 'offset plus exponential approach', eq: 'a + b * (1 - exp(-c * x))', params: [any('a', 'value at x = 0'), any('b', 'total change'), pos('c', 'rate')], ref: null },

  // ---- temperature dependence ----
  { id: 'arrhenius', family: 'temperature', name: 'Arrhenius', shape: 'exponential in 1/x', eq: `A * exp(-Ea * 1000 / (${R_GAS} * T))`, needs: 'xpos',
    params: [pos('A', 'prefactor (same unit as the value)'), any('Ea', 'activation energy, kJ/mol')], ref: 'arrhenius1889',
    start: fromLine((x, y) => [1 / x, ln(y)], (l) => [Math.exp(l.intercept), -l.slope * 8.314462618 / 1000]) },
  { id: 'arrhenius-t', family: 'temperature', name: 'Arrhenius with a 1/T prefactor (the σT form for ion conduction)', shape: 'exponential in 1/x, divided by x', eq: `(A / T) * exp(-Ea * 1000 / (${R_GAS} * T))`, needs: 'xpos',
    params: [pos('A', 'prefactor'), any('Ea', 'activation energy, kJ/mol')], ref: null,
    start: fromLine((x, y) => [1 / x, ln(y * x)], (l) => [Math.exp(l.intercept), -l.slope * 8.314462618 / 1000]) },
  { id: 'eyring', family: 'temperature', name: 'Eyring (transition state)', shape: 'exponential in 1/x, times x', eq: `A * T * exp(-dH * 1000 / (${R_GAS} * T))`, needs: 'xpos',
    params: [pos('A', 'prefactor'), any('dH', 'activation enthalpy, kJ/mol')], ref: 'eyring1935',
    start: fromLine((x, y) => [1 / x, ln(y / x)], (l) => [Math.exp(l.intercept), -l.slope * 8.314462618 / 1000]) },
  { id: 'vft', family: 'temperature', name: 'Vogel-Fulcher-Tammann (VFT)', shape: 'exponential in 1/(x - x0)', eq: 'A * exp(-B / (T - T0))', needs: 'xpos',
    params: [pos('A', 'prefactor'), any('B', 'strength, K'), { name: 'T0', about: 'Vogel temperature, K (0 gives Arrhenius)', lower: 0, upper: (d) => d.xmin - 1e-6 * Math.abs(d.xmin) - 1e-9 }],
    // Below its Vogel temperature the law has no value: the formula still returns a number there, but it is not the law's.
    defined: (x, p) => x > p.T0,
    ref: 'vft', start: (d) => [0, 0.3, 0.5, 0.7, 0.85, 0.95].flatMap((f) => fromLine((x, y) => [1 / (x - f * d.xmin), ln(y)], (l) => [Math.exp(l.intercept), -l.slope, f * d.xmin])(d)) },
  { id: 'power-t', family: 'temperature', name: 'Power law in T', shape: 'power law', eq: 'A * T^n', needs: 'xpos', params: [pos('A', 'prefactor'), any('n', 'exponent')], ref: null,
    start: fromLine((x, y) => [ln(x), ln(y)], (l) => [Math.exp(l.intercept), l.slope]) },

  // ---- saturation ----
  { id: 'henry', family: 'saturation', name: 'Henry (linear, no saturation)', shape: 'straight line through zero', eq: 'KH * c', needs: 'xnonneg', params: [any('KH', 'Henry constant')], ref: null },
  { id: 'langmuir', family: 'saturation', name: 'Langmuir', shape: 'saturating hyperbola', eq: 'qm * K * c / (1 + K * c)', needs: 'xnonneg', params: [pos('qm', 'capacity of a full single layer'), pos('K', 'affinity')], ref: 'langmuir1918' },
  { id: 'freundlich', family: 'saturation', name: 'Freundlich', shape: 'power law', eq: 'Kf * c^m', needs: 'xnonneg', params: [pos('Kf', 'value at c = 1'), pos('m', 'exponent (1/n)')], ref: 'freundlich1907',
    start: fromLine((x, y) => [ln(x), ln(y)], (l) => [Math.exp(l.intercept), l.slope]) },
  { id: 'sips', family: 'saturation', name: 'Sips (Langmuir-Freundlich)', shape: 'saturating power law', eq: 'qm * (K * c)^n / (1 + (K * c)^n)', needs: 'xnonneg', params: [pos('qm', 'capacity'), pos('K', 'affinity'), pos('n', 'heterogeneity exponent')], ref: 'sips1948' },
  { id: 'toth', family: 'saturation', name: 'Tóth', shape: 'saturating, asymmetric', eq: 'qm * K * c / (1 + (K * c)^t)^(1 / t)', needs: 'xnonneg', params: [pos('qm', 'capacity'), pos('K', 'affinity'), pos('t', 'heterogeneity exponent')], ref: 'toth1971' },
  { id: 'redlich-peterson', family: 'saturation', name: 'Redlich-Peterson', shape: 'hyperbola with a power in the denominator', eq: 'K * c / (1 + a * c^g)', needs: 'xnonneg', params: [pos('K', 'initial slope'), pos('a', 'coefficient'), { name: 'g', about: 'exponent, between 0 and 1', lower: 1e-6, upper: 1 }], ref: 'redlich1959' },
  { id: 'temkin', family: 'saturation', name: 'Temkin', shape: 'logarithm', eq: 'B * log(A * c)', needs: 'xpos', params: [any('B', 'slope per e-fold of c'), pos('A', 'equilibrium constant')], ref: 'temkin1940' },

  // ---- growth toward a plateau ----
  { id: 'first-order', family: 'growth', name: 'First order (exponential approach)', shape: 'exponential approach', eq: 'yinf * (1 - exp(-k * t))', needs: 'xnonneg', params: [any('yinf', 'plateau'), pos('k', 'rate constant')], ref: 'lagergren1898' },
  { id: 'second-order', family: 'growth', name: 'Second order (hyperbolic approach)', shape: 'saturating hyperbola', eq: 'yinf * k * t / (1 + k * t)', needs: 'xnonneg', params: [any('yinf', 'plateau'), pos('k', 'rate constant (times the plateau)')], ref: 'ho1999' },
  { id: 'avrami', family: 'growth', name: 'Avrami (stretched approach)', shape: 'stretched exponential approach', eq: 'yinf * (1 - exp(-(k * t)^n))', needs: 'xnonneg', params: [any('yinf', 'plateau'), pos('k', 'rate constant'), pos('n', 'Avrami exponent')], ref: 'avrami1939' },
  { id: 'growth-power', family: 'growth', name: 'Power law (no plateau)', shape: 'power law', eq: 'k * t^n', needs: 'xnonneg', params: [any('k', 'value at t = 1'), pos('n', 'exponent (0.5 for diffusion control)')], ref: null,
    start: fromLine((x, y) => [ln(x), ln(y)], (l) => [Math.exp(l.intercept), l.slope]) },
  { id: 'growth-log', family: 'growth', name: 'Logarithmic (Elovich type, no plateau)', shape: 'logarithm of 1 + x', eq: 'a * log(1 + b * t)', needs: 'xnonneg', params: [any('a', 'scale'), pos('b', 'rate')], ref: null },

  // ---- decay ----
  { id: 'decay-exp', family: 'decay', name: 'Exponential (first order)', shape: 'exponential', eq: 'y0 * exp(-k * t)', needs: 'xnonneg', params: [any('y0', 'value at t = 0'), pos('k', 'rate constant')], ref: null,
    start: fromLine((x, y) => [x, ln(y)], (l) => [Math.exp(l.intercept), -l.slope]) },
  { id: 'decay-exp-floor', family: 'decay', name: 'Exponential to a floor', shape: 'offset plus exponential approach', eq: 'yinf + (y0 - yinf) * exp(-k * t)', needs: 'xnonneg', params: [any('yinf', 'value it settles at'), any('y0', 'value at t = 0'), pos('k', 'rate constant')], ref: null },
  { id: 'decay-second', family: 'decay', name: 'Second order (hyperbolic)', shape: 'hyperbolic decay', eq: 'y0 / (1 + k * t)', needs: 'xnonneg', params: [any('y0', 'value at t = 0'), pos('k', 'rate constant (times y0)')], ref: null },
  { id: 'decay-stretched', family: 'decay', name: 'Stretched exponential (Kohlrausch-Williams-Watts)', shape: 'stretched exponential', eq: 'y0 * exp(-(t / tau)^beta)', needs: 'xnonneg', params: [any('y0', 'value at t = 0'), pos('tau', 'relaxation time'), { name: 'beta', about: 'stretching exponent', lower: 1e-3, upper: 3 }], ref: 'kww1970' },
  { id: 'decay-power', family: 'decay', name: 'Power-law decay', shape: 'power-law decay', eq: 'y0 / (1 + t / tau)^n', needs: 'xnonneg', params: [any('y0', 'value at t = 0'), pos('tau', 'time scale'), pos('n', 'exponent')], ref: null },
  { id: 'decay-biexp', family: 'decay', name: 'Two exponentials', shape: 'sum of two exponentials', eq: 'a1 * exp(-k1 * t) + a2 * exp(-k2 * t)', needs: 'xnonneg', params: [any('a1', 'first amplitude'), pos('k1', 'first rate'), any('a2', 'second amplitude'), pos('k2', 'second rate')], ref: null },

  // ---- two-component mixing ----
  { id: 'mix-linear', family: 'mixing', name: 'Linear rule of mixtures', shape: 'straight line', eq: '(1 - w) * P1 + w * P2', params: [any('P1', 'pure component 1'), any('P2', 'pure component 2')], ref: null },
  { id: 'fox', family: 'mixing', name: 'Fox', shape: 'harmonic mean', eq: '1 / ((1 - w) / P1 + w / P2)', params: [pos('P1', 'pure component 1 (kelvin for Tg)'), pos('P2', 'pure component 2')], ref: 'fox1956' },
  { id: 'gordon-taylor', family: 'mixing', name: 'Gordon-Taylor', shape: 'weighted mean with one constant', eq: '((1 - w) * P1 + k * w * P2) / ((1 - w) + k * w)', params: [any('P1', 'pure component 1'), pos('k', 'Gordon-Taylor constant'), any('P2', 'pure component 2')], ref: 'gordon1952' },
  { id: 'kwei', family: 'mixing', name: 'Kwei', shape: 'weighted mean plus an interaction term', eq: '((1 - w) * P1 + k * w * P2) / ((1 - w) + k * w) + q * w * (1 - w)', params: [any('P1', 'pure component 1'), pos('k', 'Gordon-Taylor constant'), any('P2', 'pure component 2'), any('q', 'interaction strength')], ref: 'kwei1984' },
  { id: 'mix-quadratic', family: 'mixing', name: 'Linear with one interaction term (Jenckel-Heusch form)', shape: 'parabola', eq: '(1 - w) * P1 + w * P2 + b * w * (1 - w)', params: [any('P1', 'pure component 1'), any('P2', 'pure component 2'), any('b', 'interaction strength')], ref: 'jenckel1953' },

  // ---- strength against porosity ----
  { id: 'ryshkewitch', family: 'porosity', name: 'Ryshkewitch (exponential)', shape: 'exponential', eq: 's0 * exp(-b * p)', params: [pos('s0', 'strength at zero porosity'), any('b', 'decay constant')], ref: 'ryshkewitch1953',
    start: fromLine((x, y) => [x, ln(y)], (l) => [Math.exp(l.intercept), -l.slope]) },
  { id: 'balshin', family: 'porosity', name: 'Balshin (power of the solid fraction)', shape: 'power of (1 - x)', eq: 's0 * (1 - p)^n', params: [pos('s0', 'strength at zero porosity'), any('n', 'exponent')], ref: 'balshin1949',
    start: fromLine((x, y) => [ln(1 - x), ln(y)], (l) => [Math.exp(l.intercept), l.slope]) },
  { id: 'hasselman', family: 'porosity', name: 'Hasselman (linear)', shape: 'straight line', eq: 's0 * (1 - a * p)', params: [any('s0', 'strength at zero porosity'), any('a', 'slope constant')], ref: 'hasselman1969' },
  { id: 'schiller', family: 'porosity', name: 'Schiller (logarithmic)', shape: 'logarithm', eq: 'n * log(p0 / p)', needs: 'xpos', params: [any('n', 'scale'), pos('p0', 'porosity at zero strength')], ref: 'schiller1971' },

  // ---- concrete: strength against water/cement ratio ----
  { id: 'abrams', family: 'watercement', name: 'Abrams', shape: 'exponential', eq: 'A / B^r', needs: 'xpos', params: [pos('A', 'strength scale'), pos('B', 'base')], ref: 'abrams1918',
    start: fromLine((x, y) => [x, ln(y)], (l) => [Math.exp(l.intercept), Math.exp(-l.slope)]) },
  { id: 'bolomey', family: 'watercement', name: 'Bolomey', shape: 'offset plus 1/x', eq: 'K * (1 / r - a)', needs: 'xpos', params: [any('K', 'strength scale'), any('a', 'offset (often near 0.5)')], ref: 'bolomey1935' },
  { id: 'feret', family: 'watercement', name: 'Féret (air neglected)', shape: 'inverse square of 1 + q x', eq: 'K / (1 + q * r)^2', needs: 'xpos', params: [pos('K', 'strength scale'), pos('q', 'density ratio of cement to water (about 3.15)')], ref: 'feret1892' },

  // ---- strength against grain size ----
  { id: 'hall-petch', family: 'grainsize', name: 'Hall-Petch (inverse square root)', shape: 'offset plus inverse square root', eq: 's0 + k / sqrt(d)', needs: 'xpos', params: [any('s0', 'strength of a very coarse grain'), any('k', 'Hall-Petch coefficient')], ref: 'hallpetch' },
  { id: 'grain-inverse', family: 'grainsize', name: 'Inverse grain size', shape: 'offset plus 1/x', eq: 's0 + k / d', needs: 'xpos', params: [any('s0', 'strength of a very coarse grain'), any('k', 'coefficient')], ref: 'dunstan2014' },
  { id: 'grain-power', family: 'grainsize', name: 'Free exponent', shape: 'offset plus power law', eq: 's0 + k * d^(-n)', needs: 'xpos', params: [any('s0', 'strength of a very coarse grain'), any('k', 'coefficient'), pos('n', 'exponent (0.5 gives Hall-Petch)')], ref: null },

  // ---- flow curves ----
  { id: 'newtonian', family: 'flow', name: 'Newtonian', shape: 'straight line through zero', eq: 'eta * g', needs: 'xnonneg', params: [any('eta', 'viscosity')], ref: null },
  { id: 'ostwald', family: 'flow', name: 'Power law (Ostwald-de Waele)', shape: 'power law', eq: 'K * g^n', needs: 'xnonneg', params: [pos('K', 'consistency'), pos('n', 'flow index')], ref: 'ostwald1925',
    start: fromLine((x, y) => [ln(x), ln(y)], (l) => [Math.exp(l.intercept), l.slope]) },
  { id: 'bingham', family: 'flow', name: 'Bingham', shape: 'straight line', eq: 'tau0 + eta * g', needs: 'xnonneg', params: [any('tau0', 'yield stress'), any('eta', 'plastic viscosity')], ref: 'bingham1922' },
  { id: 'herschel-bulkley', family: 'flow', name: 'Herschel-Bulkley', shape: 'offset plus power law', eq: 'tau0 + K * g^n', needs: 'xnonneg', params: [any('tau0', 'yield stress'), pos('K', 'consistency'), pos('n', 'flow index')], ref: 'herschel1926' },
  { id: 'casson', family: 'flow', name: 'Casson', shape: 'square of a square-root sum', eq: '(sqrt(tau0) + sqrt(eta * g))^2', needs: 'xnonneg', params: [pos('tau0', 'yield stress'), pos('eta', 'Casson viscosity')], ref: 'casson1959' },
]

export const lawById = (id) => LAWS.find((l) => l.id === id) ?? null
export const familyById = (id) => FAMILIES.find((f) => f.id === id) ?? null
export const lawsOf = (familyId) => LAWS.filter((l) => l.family === familyId)
export const symbolOf = (law) => familyById(law.family).x

// A law's equation compiled, in the family's symbol. Where the law says it has no value (VFT at or below its Vogel temperature),
// the compiled equation has none either, so nothing downstream plots, plans or judges with a number the law does not give.
const compiled = new Map()
export function lawModel(law) {
  if (compiled.has(law.id)) return compiled.get(law.id)
  const base = compile(law.eq, [symbolOf(law)])
  let model = base
  if (law.defined) {
    const named = (theta) => Object.fromEntries(base.params.map((n, j) => [n, theta[j]]))
    model = {
      ...base,
      value: (x, theta) => (law.defined(x[0], named(theta)) ? base.value(x, theta) : NaN),
      valueGrad: (x, theta, grad) => {
        if (law.defined(x[0], named(theta))) return base.valueGrad(x, theta, grad)
        for (let i = 0; i < grad.length; i++) grad[i] = NaN
        return NaN
      },
    }
  }
  compiled.set(law.id, model)
  return model
}

// Bounds and starting points for a law on these data, in the order the fitter uses: the order in which the parameters first
// appear in the equation, which need not be the order they are described in. d: { x: number[], y: number[] } (y on the original scale).
export function lawSetup(law, d) {
  const info = { ...d, xmin: Math.min(...d.x), xmax: Math.max(...d.x) }
  const val = (b, fallback) => (typeof b === 'function' ? b(info) : b ?? fallback)
  const at = lawModel(law).params.map((name) => law.params.findIndex((p) => p.name === name))
  const lower = at.map((i) => val(law.params[i].lower, -Infinity))
  const upper = at.map((i) => val(law.params[i].upper, Infinity))
  let starts = []
  try { starts = (law.start ? law.start(info) : []).map((s) => at.map((i) => s[i])) } catch { starts = [] }
  return { lower, upper, starts }
}

// Is this law written for a fraction (a family with domain: 'fraction')? Outside 0 to 1 its formula still has a value, but its
// parameters no longer mean what their names say (a "pure component" value at w = 35 is not one), so it is not used there.
export const forFraction = (law) => familyById(law.family)?.domain === 'fraction'

// Why this law cannot be used on these x values, as a sentence, or null if it can.
export function lawProblem(law, xs) {
  if (forFraction(law) && !xs.every((v) => v >= 0 && v <= 1)) return 'This law is written for a fraction: it needs every input value between 0 and 1. If yours are percentages, divide them by 100.'
  if (law.needs === 'xpos' && !xs.every((v) => v > 0)) return 'This law needs every input value above zero.'
  if (law.needs === 'xnonneg' && !xs.every((v) => v >= 0)) return 'This law needs every input value at zero or above.'
  return null
}
export const lawApplies = (law, xs) => lawProblem(law, xs) === null
