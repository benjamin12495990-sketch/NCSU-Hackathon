import test from 'node:test'
import assert from 'node:assert/strict'
import { compile, erf, ExprError, logOf, parse, symbolsOf } from './expr.js'

const close = (a, b, tol = 1e-12) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} vs ${b}`)

test('arithmetic, precedence and functions', () => {
  const v = (text, x = 2) => compile(text, ['x']).value([x], [])
  close(v('1 + 2 * 3'), 7)
  close(v('(1 + 2) * 3'), 9)
  close(v('-x^2'), -4) // the minus applies after the power
  close(v('2^-1'), 0.5)
  close(v('2^3^2'), 512) // right-associative
  close(v('2**3'), 8)
  close(v('x / 4 / 2'), 0.25)
  close(v('exp(log(x))'), 2)
  close(v('sqrt(x) * sqrt(x)'), 2)
  close(v('pow(x, 3)'), 8)
  close(v('log10(1000) + ln(1)'), 3)
  close(v('2 * pi'), 2 * Math.PI)
  close(v('1.5e2 + .5 + 77.6E0'), 228.1)
  close(v('3 − 1'), 2) // a typographic minus from a pasted paper
  close(v('y = 3 * x'), 6) // a leading "name =" is dropped
})

test('names: variables, parameters, constants', () => {
  const m = compile('A * exp(-Ea / (8.314 * T)) + pi * 0', ['T'])
  assert.deepEqual(m.params, ['A', 'Ea'])
  assert.deepEqual(symbolsOf(parse('b * a + a')), ['b', 'a'])
  close(m.value([300], [2, 0]), 2)
})

test('errors say what is wrong', () => {
  for (const bad of ['', '2 +', '(1 + 2', 'foo(2)', '2 x', 'a = b = c', '1 $ 2', 'exp', 'exp(1, 2)']) assert.throws(() => compile(bad, ['x']), ExprError, bad)
})

test('a value that is not finite is reported as NaN, not thrown', () => {
  const m = compile('a * log(x - b)', ['x'])
  assert.ok(Number.isNaN(m.value([1], [1, 2])))
  const g = [0, 0]
  assert.ok(Number.isNaN(m.valueGrad([1], [1, 2], g)))
  assert.ok(Number.isNaN(compile('1 / (x - a)', ['x']).value([1], [1])))
})

test('gradients match finite differences', () => {
  const cases = [
    ['a * exp(-b / (x - c))', [3.1], [2, 5, 0.7]],
    ['qm * (K * x)^n / (1 + (K * x)^n)', [1.7], [4, 0.6, 1.3]],
    ['((1 - x) * p1 + k * x * p2) / ((1 - x) + k * x) + q * x * (1 - x)', [0.35], [300, 380, 0.6, -12]],
    ['(sqrt(t0) + sqrt(eta * x))^2', [12], [3, 0.4]],
    ['a + b * sin(c * x) - cos(x / d) + tanh(e * x) + atan(a * x) + erf(b * x) + abs(c - x) + log10(d)', [0.8], [0.5, 1.1, 2, 3, 0.2]],
    ['b1 * (1-(1+b2*x/2)**(-2))', [434.8], [338, 3.9e-4]],
    ['a * x^b + c^x + asin(a / 10) + acos(b / 10) + sinh(a) + cosh(b) + tan(c / 10) + erfc(a) + log2(b) + ln(c)', [2.5], [0.7, 1.4, 2.2]],
    ['(-x)^2 * a + x^3 * b', [-1.5], [2, 3]], // a negative base with a constant exponent
  ]
  for (const [text, x, theta] of cases) {
    const m = compile(text, ['x'])
    const g = new Array(theta.length)
    const v = m.valueGrad(x, theta, g)
    close(v, m.value(x, theta))
    theta.forEach((t, j) => {
      const h = 1e-6 * Math.max(1, Math.abs(t))
      const up = theta.slice(), dn = theta.slice()
      up[j] += h; dn[j] -= h
      const fd = (m.value(x, up) - m.value(x, dn)) / (2 * h)
      assert.ok(Math.abs(g[j] - fd) <= 1e-6 * Math.max(1, Math.abs(fd)), `${text}: d/d${m.params[j]} ${g[j]} vs ${fd}`)
    })
  }
})

test('logOf gives ln(value) and its gradient', () => {
  const base = compile('a * x^b', ['x'])
  const m = logOf(base)
  const g = [0, 0]
  close(m.valueGrad([3], [2, 1.5], g), Math.log(2 * 3 ** 1.5))
  close(g[0], 1 / 2)
  close(g[1], Math.log(3))
  assert.ok(Number.isNaN(m.value([3], [-2, 1.5]))) // no logarithm of a negative value
})

test('erf is accurate across the series and the tail', () => {
  close(erf(0.5), 0.5204998778130465, 1e-14)
  close(erf(2.4), 0.999311486103355, 1e-14)
  close(erf(2.6), 0.9997639655834707, 1e-14)
  close(erf(-1), -0.8427007929497149, 1e-14)
})
