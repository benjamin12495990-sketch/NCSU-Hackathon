// Reader for NIST StRD nonlinear-regression files (the ".dat" layout: model text, two starting points, certified values, data).
// Used by the tests only.
import { readFileSync } from 'node:fs'

export function readNist(path) {
  const lines = readFileSync(path, 'utf8').split(/\r?\n/)
  const name = /Dataset Name:\s+(\S+)/.exec(lines.join('\n'))[1]
  // Model text: from the line after "N Parameters" to the line before "Starting values".
  const pi = lines.findIndex((l) => /^\s+\d+ Parameters/.test(l))
  const si = lines.findIndex((l, i) => i > pi && /Starting [Vv]alues/.test(l))
  let text = lines.slice(pi + 1, si).filter((l) => l.trim() && !/^\s*pi\s*=/.test(l)).map((l) => l.trim()).join(' ')
  text = text.replace(/\+\s*e\s*$/, '').replace(/\[/g, '(').replace(/\]/g, ')').trim()
  const logY = /^log\(y\)\s*=/.test(text)
  const rhs = text.slice(text.indexOf('=') + 1).trim()
  const params = [], start1 = [], start2 = [], certified = [], certifiedSd = []
  for (const l of lines) {
    const m = /^\s*(b\d+)\s*=\s*(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s*$/.exec(l)
    if (!m) continue
    params.push(m[1]); start1.push(Number(m[2])); start2.push(Number(m[3])); certified.push(Number(m[4])); certifiedSd.push(Number(m[5]))
  }
  const grab = (re) => Number(re.exec(lines.join('\n'))[1])
  const rss = grab(/Residual Sum of Squares:\s+(\S+)/)
  const rsd = grab(/Residual Standard Deviation:\s+(\S+)/)
  const dof = grab(/Degrees of Freedom:\s+(\S+)/)
  const di = lines.findIndex((l, i) => i > si && /^Data:\s+y/.test(l))
  const rows = lines.slice(di + 1).filter((l) => l.trim()).map((l) => l.trim().split(/\s+/).map(Number))
  const nx = rows[0].length - 1
  const variables = nx === 1 ? ['x'] : Array.from({ length: nx }, (_, i) => `x${i + 1}`)
  return { name, equation: rhs, logY, params, start1, start2, certified, certifiedSd, rss, rsd, dof, variables,
    X: rows.map((r) => r.slice(1)), y: rows.map((r) => (logY ? Math.log(r[0]) : r[0])) }
}
