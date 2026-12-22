// A small, safe equation language for the rival-models tool: the person types "A * exp(-Ea / (8.314 * T))" and this file turns it into
// a function of the data and the parameters, together with its exact derivative with respect to each parameter.
//
// Nothing is passed to eval or to the Function constructor. The text is tokenised, parsed into a tree, and compiled to a short list of
// arithmetic steps (a "tape"). One forward pass over the tape gives the value; one backward pass gives every partial derivative
// (reverse-mode automatic differentiation), which the fitter in fit.js needs.
//
// Grammar:  expr := term (('+' | '-') term)*      term := unary (('*' | '/') unary)*
//           unary := ('-' | '+') unary | power    power := atom (('^' | '**') unary)?      (so -x^2 is -(x^2) and 2^-3 works)
//           atom := number | name | name '(' expr (',' expr)* ')' | '(' expr ')'
// A name is a data column if the caller lists it as a variable, a constant if it is in CONSTANTS, and otherwise a parameter to fit.
// A name is letters, digits, "_" and subscript digits (T₀). Superscript digits are a power: x² is x^2, d⁻¹ is d^(-1).
// e^(...) is Euler's number to a power (the same as exp(...)), unless e is the measured input; a bare e is a parameter like any other.

const SQRT_PI = Math.sqrt(Math.PI)

// erf to about 1e-15: a power series near zero and a continued fraction for the tail (both standard; see stats.js for the same pair
// used through the incomplete gamma function). Kept here so an equation can use erf() without importing the statistics file.
export function erf(x) {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? NaN : Math.sign(x)
  const a = Math.abs(x)
  if (a < 2.5) { // series: erf(x) = 2/sqrt(pi) * sum_{n>=0} (-1)^n x^(2n+1) / (n! (2n+1))
    let term = a, sum = a
    for (let n = 1; n < 200; n++) {
      term *= -a * a / n
      const add = term / (2 * n + 1)
      sum += add
      if (Math.abs(add) < 1e-17 * Math.abs(sum)) break
    }
    return Math.sign(x) * (2 / SQRT_PI) * sum
  }
  return Math.sign(x) * (1 - erfcTail(a))
}
// erfc for x >= 2.5 by the continued fraction erfc(x) = exp(-x^2)/(x sqrt(pi)) * 1/(1+ 1/(2x^2)/(1+ 2/(2x^2)/(1+ ...)))
function erfcTail(x) {
  let f = 0
  for (let k = 60; k >= 1; k--) f = (k / 2) / (x + f)
  return Math.exp(-x * x) / (SQRT_PI * (x + f))
}
export const erfc = (x) => (x >= 2.5 ? erfcTail(x) : 1 - erf(x))

// name -> [value function, derivative function of (argument, value)]
const FUNCTIONS = {
  exp: [Math.exp, (a, v) => v],
  log: [Math.log, (a) => 1 / a],
  ln: [Math.log, (a) => 1 / a],
  log10: [Math.log10, (a) => 1 / (a * Math.LN10)],
  log2: [Math.log2, (a) => 1 / (a * Math.LN2)],
  sqrt: [Math.sqrt, (a, v) => 0.5 / v],
  abs: [Math.abs, (a) => Math.sign(a)],
  sin: [Math.sin, (a) => Math.cos(a)],
  cos: [Math.cos, (a) => -Math.sin(a)],
  tan: [Math.tan, (a, v) => 1 + v * v],
  asin: [Math.asin, (a) => 1 / Math.sqrt(1 - a * a)],
  acos: [Math.acos, (a) => -1 / Math.sqrt(1 - a * a)],
  atan: [Math.atan, (a) => 1 / (1 + a * a)],
  arctan: [Math.atan, (a) => 1 / (1 + a * a)],
  sinh: [Math.sinh, (a) => Math.cosh(a)],
  cosh: [Math.cosh, (a) => Math.sinh(a)],
  tanh: [Math.tanh, (a, v) => 1 - v * v],
  erf: [erf, (a) => (2 / SQRT_PI) * Math.exp(-a * a)],
  erfc: [erfc, (a) => -(2 / SQRT_PI) * Math.exp(-a * a)],
}
export const FUNCTION_NAMES = Object.keys(FUNCTIONS)
// Only pi. Physical constants are written as numbers in the equation, so their units stay visible and no letter is taken from the
// person (R may be a gas constant or a resistance).
export const CONSTANTS = { pi: Math.PI }

export class ExprError extends Error {
  constructor(message, at = null) {
    super(message)
    this.name = 'ExprError'
    this.at = at // character position in the text, when known
  }
}

// A name: a letter or "_", then letters, digits, "_" and subscript digits. Superscript digits are not part of a name.
const NAME_BODY = '[\\p{L}_][\\p{L}\\p{Nd}_\u2080-\u2089]*'
const NAME_START = new RegExp('^' + NAME_BODY, 'u')
const NAME_WHOLE = new RegExp('^' + NAME_BODY + '$', 'u')
export const isName = (s) => typeof s === 'string' && NAME_WHOLE.test(s)
const SUPERSCRIPT = { '\u2070': '0', '\u00b9': '1', '\u00b2': '2', '\u00b3': '3', '\u2074': '4', '\u2075': '5', '\u2076': '6', '\u2077': '7', '\u2078': '8', '\u2079': '9', '\u207b': '-', '\u207a': '+' }
// Left of "=": the name of what is measured, optionally with one bracketed note such as "sigma(T)".
const LEFT_SIDE = new RegExp('^\\s*(' + NAME_BODY + ')\\s*(\\([^()]*\\))?\\s*$', 'u')

function tokenize(text) {
  const out = []
  let i = 0
  const s = text
  while (i < s.length) {
    const c = s[i]
    if (/\s/.test(c)) { i++; continue }
    const numMatch = /^(?:\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)/.exec(s.slice(i))
    if (numMatch) {
      out.push({ t: 'num', v: Number(numMatch[0]), at: i })
      i += numMatch[0].length
      continue
    }
    const idMatch = NAME_START.exec(s.slice(i))
    if (idMatch) {
      out.push({ t: 'id', v: idMatch[0], at: i })
      i += idMatch[0].length
      continue
    }
    if (Object.hasOwn(SUPERSCRIPT, c)) { // x² : a power written the way a paper prints it
      let j = i, plain = ''
      while (j < s.length && Object.hasOwn(SUPERSCRIPT, s[j])) plain += SUPERSCRIPT[s[j++]]
      if (!/^[-+]?\d+$/.test(plain)) throw new ExprError('A raised sign needs a raised number after it', i)
      out.push({ t: '^', at: i })
      if (plain[0] === '-') out.push({ t: '-', at: i })
      out.push({ t: 'num', v: Number(plain.replace(/^[-+]/, '')), at: i })
      i = j
      continue
    }
    if (c === '*' && s[i + 1] === '*') { out.push({ t: '^', at: i }); i += 2; continue }
    if ('+-*/^(),'.includes(c)) { out.push({ t: c, at: i }); i++; continue }
    if (c === '−' || c === '–') { out.push({ t: '-', at: i }); i++; continue } // a typographic minus pasted from a paper
    if (c === '×' || c === '·') { out.push({ t: '*', at: i }); i++; continue }
    throw new ExprError(`Unexpected character "${c}"`, i)
  }
  return out
}

// Text -> tree. A leading "y =" (or any "name =") is dropped, so a full equation can be pasted. A left side that is a function of
// the value, such as "ln(k) = ...", is refused: dropping it would fit the right side to the value itself, which is another equation.
export function parse(text) {
  if (typeof text !== 'string' || !text.trim()) throw new ExprError('The equation is empty')
  let body = text
  const eq = text.indexOf('=')
  if (eq >= 0) {
    if (text.indexOf('=', eq + 1) >= 0) throw new ExprError('Only one "=" is allowed', text.indexOf('=', eq + 1))
    const left = LEFT_SIDE.exec(text.slice(0, eq))
    if (!left) throw new ExprError('Left of "=" there should be only the name of what you measure', 0)
    if (left[2] && (Object.hasOwn(FUNCTIONS, left[1]) || left[1] === 'pow')) {
      throw new ExprError(`The left side is ${left[1]}(...), a function of what you measure. Write the equation for the measured value itself`
        + `${['log', 'ln'].includes(left[1]) ? ' (exp(...) of the right side); to fit on the log scale, tick "the scatter grows with the value" in step 1' : ''}.`, 0)
    }
    body = ' '.repeat(eq + 1) + text.slice(eq + 1) // keep character positions
  }
  const toks = tokenize(body)
  if (!toks.length) throw new ExprError('The equation is empty')
  let p = 0
  const peek = () => toks[p]
  const take = (t) => {
    const k = toks[p]
    if (k && k.t === ',' && t === ')') throw new ExprError('A comma is not expected here. Write decimals with a point: 8.314, not 8,314', k.at)
    if (!k || k.t !== t) throw new ExprError(k ? `Expected "${t}" here` : `The equation ends too early: expected "${t}"`, k ? k.at : text.length)
    p++
    return k
  }
  const expr = () => {
    let a = term()
    while (peek() && (peek().t === '+' || peek().t === '-')) {
      const op = toks[p++].t
      a = { t: 'bin', op, a, b: term() }
    }
    return a
  }
  const term = () => {
    let a = unary()
    while (peek() && (peek().t === '*' || peek().t === '/')) {
      const op = toks[p++].t
      a = { t: 'bin', op, a, b: unary() }
    }
    return a
  }
  const unary = () => {
    if (peek() && peek().t === '-') { p++; return { t: 'neg', a: unary() } }
    if (peek() && peek().t === '+') { p++; return unary() }
    return power()
  }
  const power = () => {
    const a = atom()
    if (peek() && peek().t === '^') { p++; return { t: 'bin', op: '^', a, b: unary() } }
    return a
  }
  const atom = () => {
    const k = peek()
    if (!k) throw new ExprError('The equation ends too early', text.length)
    if (k.t === 'num') { p++; return { t: 'num', v: k.v } }
    if (k.t === '(') { p++; const e = expr(); take(')'); return e }
    if (k.t === 'id') {
      p++
      if (peek() && peek().t === '(') {
        const fn = k.v
        if (!Object.hasOwn(FUNCTIONS, fn) && fn !== 'pow') {
          const low = fn.toLowerCase()
          throw new ExprError(Object.hasOwn(FUNCTIONS, low) || low === 'pow' ? `Unknown function "${fn}": function names are lower case, write ${low}(...)`
            : `Unknown function "${fn}". If ${fn} is a number to fit, a "*" is missing before the bracket: ${fn} * (...). Available: ${FUNCTION_NAMES.join(', ')}, pow`, k.at)
        }
        p++
        const args = [expr()]
        while (peek() && peek().t === ',') { p++; args.push(expr()) }
        take(')')
        const want = fn === 'pow' ? 2 : 1
        if (args.length !== want) throw new ExprError(`${fn}() takes ${want} argument${want > 1 ? 's' : ''}`, k.at)
        return fn === 'pow' ? { t: 'bin', op: '^', a: args[0], b: args[1] } : { t: 'call', fn, a: args[0] }
      }
      return { t: 'sym', name: k.v, at: k.at }
    }
    throw new ExprError(`Unexpected "${k.t}"`, k.at)
  }
  const tree = expr()
  if (p < toks.length) {
    const k = toks[p]
    if (k.t === ')') throw new ExprError('One ")" too many, or a "(" is missing before it', k.at)
    if (k.t === ',') throw new ExprError('A comma is not expected here. Write decimals with a point: 8.314, not 8,314', k.at)
    throw new ExprError(`Unexpected "${k.t === 'id' || k.t === 'num' ? k.v : k.t}" (a "*" may be missing)`, k.at)
  }
  return tree
}

// Every name in the tree, in order of first appearance.
export function symbolsOf(tree) {
  const seen = []
  const walk = (n) => {
    if (n.t === 'sym') { if (!seen.includes(n.name)) seen.push(n.name) } else if (n.t === 'bin') { walk(n.a); walk(n.b) } else if (n.t === 'neg' || n.t === 'call') walk(n.a)
  }
  walk(tree)
  return seen
}

const OP = { CONST: 0, ADD: 1, SUB: 2, MUL: 3, DIV: 4, POW: 5, NEG: 6, CALL: 7 }

// Compile an equation. `variables` are the data-column names the equation may use; every other name (apart from pi) becomes a
// parameter. Returns { params, variables, value(x, theta), valueGrad(x, theta, grad) } where x is an array in the order of
// `variables` and grad is filled with d value / d theta. A value that is not finite (log of a negative number, a division by zero)
// is returned as NaN: the fitter treats it as "this parameter set is not allowed".
export function compile(text, variables = ['x']) {
  const parsed = typeof text === 'string' ? parse(text) : text
  // e^(...) is Euler's number to a power, unless e is one of the data columns.
  let euler = false
  const rewrite = (n) => {
    if (n.t === 'bin') {
      if (n.op === '^' && n.a.t === 'sym' && n.a.name === 'e' && !variables.includes('e')) { euler = true; return { t: 'call', fn: 'exp', a: rewrite(n.b) } }
      return { ...n, a: rewrite(n.a), b: rewrite(n.b) }
    }
    return n.t === 'neg' || n.t === 'call' ? { ...n, a: rewrite(n.a) } : n
  }
  const tree = rewrite(parsed)
  const names = symbolsOf(tree)
  const clash = names.find((n) => Object.hasOwn(FUNCTIONS, n) || n === 'pow')
  if (clash) throw new ExprError(`"${clash}" is a function: write ${clash}(...)`)
  const params = names.filter((n) => !variables.includes(n) && !Object.hasOwn(CONSTANTS, n))
  const used = variables.filter((v) => names.includes(v))

  // Registers: [variables..., parameters..., constants and intermediate results...]
  const nv = variables.length, np = params.length
  const init = [] // initial values of the registers after the variables and parameters
  const tape = [] // [op, out, a, b, fnIndex]
  const dep = [] // does this register depend on a parameter?
  for (let i = 0; i < nv; i++) dep.push(false)
  for (let i = 0; i < np; i++) dep.push(true)
  const fns = []
  const reg = (v, d) => { init.push(v); dep.push(d); return nv + np + init.length - 1 }
  const emit = (n) => {
    if (n.t === 'num') return reg(n.v, false)
    if (n.t === 'sym') {
      const vi = variables.indexOf(n.name)
      if (vi >= 0) return vi
      if (Object.hasOwn(CONSTANTS, n.name)) return reg(CONSTANTS[n.name], false)
      return nv + params.indexOf(n.name)
    }
    if (n.t === 'neg') { const a = emit(n.a); const o = reg(0, dep[a]); tape.push([OP.NEG, o, a, 0, 0]); return o }
    if (n.t === 'call') {
      const a = emit(n.a); const o = reg(0, dep[a])
      fns.push(FUNCTIONS[n.fn])
      tape.push([OP.CALL, o, a, 0, fns.length - 1])
      return o
    }
    const a = emit(n.a), b = emit(n.b)
    const o = reg(0, dep[a] || dep[b])
    tape.push([{ '+': OP.ADD, '-': OP.SUB, '*': OP.MUL, '/': OP.DIV, '^': OP.POW }[n.op], o, a, b, 0])
    return o
  }
  const outReg = emit(tree)
  const nreg = nv + np + init.length
  const r = new Float64Array(nreg)
  const adj = new Float64Array(nreg)
  const initArr = Float64Array.from(init)

  const forward = (x, theta) => {
    for (let i = 0; i < nv; i++) r[i] = x[i]
    for (let i = 0; i < np; i++) r[nv + i] = theta[i]
    r.set(initArr, nv + np)
    for (let k = 0; k < tape.length; k++) {
      const t = tape[k], a = r[t[2]], b = r[t[3]]
      switch (t[0]) {
        case OP.ADD: r[t[1]] = a + b; break
        case OP.SUB: r[t[1]] = a - b; break
        case OP.MUL: r[t[1]] = a * b; break
        case OP.DIV: r[t[1]] = a / b; break
        case OP.POW: r[t[1]] = Math.pow(a, b); break
        case OP.NEG: r[t[1]] = -a; break
        default: r[t[1]] = fns[t[4]][0](a)
      }
    }
    const v = r[outReg]
    return Number.isFinite(v) ? v : NaN
  }

  const value = (x, theta) => forward(x, theta)

  const valueGrad = (x, theta, grad) => {
    const v = forward(x, theta)
    if (Number.isNaN(v)) { for (let i = 0; i < np; i++) grad[i] = NaN; return NaN }
    adj.fill(0)
    adj[outReg] = 1
    for (let k = tape.length - 1; k >= 0; k--) {
      const t = tape[k], g = adj[t[1]]
      if (g === 0) continue
      const ia = t[2], ib = t[3], a = r[ia], b = r[ib]
      switch (t[0]) {
        case OP.ADD: adj[ia] += g; adj[ib] += g; break
        case OP.SUB: adj[ia] += g; adj[ib] -= g; break
        // A factor that is exactly zero passes nothing back, even when the other side has an unbounded slope there: in
        // sqrt(eta * g) at g = 0 the slope with respect to eta is 0, not "infinity times zero".
        case OP.MUL: if (dep[ia] && b !== 0) adj[ia] += g * b; if (dep[ib] && a !== 0) adj[ib] += g * a; break
        case OP.DIV: if (dep[ia]) adj[ia] += g / b; if (dep[ib] && a !== 0) adj[ib] -= g * a / (b * b); break
        case OP.POW:
          // d/da a^b = b a^(b-1); d/db a^b = a^b ln a. The second is skipped when the exponent has no parameter in it, so x^2 with
          // a negative x has a clean derivative.
          if (dep[ia]) adj[ia] += g * (b === 0 ? 0 : b * Math.pow(a, b - 1))
          if (dep[ib]) adj[ib] += g * (r[t[1]] === 0 ? 0 : r[t[1]] * Math.log(a))
          break
        case OP.NEG: adj[ia] -= g; break
        default: adj[ia] += g * fns[t[4]][1](a, r[t[1]])
      }
    }
    let ok = true
    for (let i = 0; i < np; i++) { grad[i] = adj[nv + i]; if (!Number.isFinite(grad[i])) ok = false }
    if (!ok) { for (let i = 0; i < np; i++) grad[i] = NaN; return NaN }
    return v
  }

  return { text: typeof text === 'string' ? text : null, tree, params, variables, usedVariables: used, euler, value, valueGrad }
}

// The same model on the natural-log scale: value -> ln(value), for fitting data whose scatter is proportional to the value.
// A value that is not positive has no logarithm and is returned as NaN.
export function logOf(model) {
  return {
    ...model,
    logScale: true,
    value: (x, theta) => { const v = model.value(x, theta); return v > 0 ? Math.log(v) : NaN },
    valueGrad: (x, theta, grad) => {
      const v = model.valueGrad(x, theta, grad)
      if (!(v > 0)) { for (let i = 0; i < grad.length; i++) grad[i] = NaN; return NaN }
      for (let i = 0; i < model.params.length; i++) grad[i] /= v
      return Math.log(v)
    },
  }
}
