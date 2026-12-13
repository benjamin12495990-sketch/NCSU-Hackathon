// Small dense linear algebra for the rival-models tool. Matrices are arrays of rows (number[][]); the sizes here are tiny
// (parameters per model, measurements per plan), so clarity wins over speed.

export const zeros = (n, m = n) => Array.from({ length: n }, () => new Array(m).fill(0))

// Lower-triangular Cholesky factor of a symmetric positive-definite matrix, or null if it is not positive definite.
export function cholesky(A) {
  const n = A.length
  const L = zeros(n)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i][j]
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]
      if (i === j) {
        if (!(s > 0) || !Number.isFinite(s)) return null
        L[i][i] = Math.sqrt(s)
      } else L[i][j] = s / L[j][j]
    }
  }
  return L
}

// Solve L z = b for lower-triangular L.
export function forwardSolve(L, b) {
  const n = L.length
  const z = new Array(n)
  for (let i = 0; i < n; i++) {
    let s = b[i]
    for (let k = 0; k < i; k++) s -= L[i][k] * z[k]
    z[i] = s / L[i][i]
  }
  return z
}

// Solve A x = b given the Cholesky factor L of A.
export function cholSolve(L, b) {
  const n = L.length
  const z = forwardSolve(L, b)
  const x = new Array(n)
  for (let i = n - 1; i >= 0; i--) {
    let s = z[i]
    for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k]
    x[i] = s / L[i][i]
  }
  return x
}

// Eigenvalues and eigenvectors of a symmetric matrix by cyclic Jacobi rotations. Returns { values, vectors } with vectors[k] the
// unit eigenvector of values[k], sorted from the largest eigenvalue to the smallest.
export function symEigen(A) {
  const n = A.length
  const a = A.map((row) => row.slice())
  const v = zeros(n)
  for (let i = 0; i < n; i++) v[i][i] = 1
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] * a[p][q]
    if (off < 1e-300) break
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q])
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
        const c = 1 / Math.sqrt(t * t + 1), s = t * c
        for (let k = 0; k < n; k++) {
          const akp = a[k][p], akq = a[k][q]
          a[k][p] = c * akp - s * akq
          a[k][q] = s * akp + c * akq
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k], aqk = a[q][k]
          a[p][k] = c * apk - s * aqk
          a[q][k] = s * apk + c * aqk
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k][p], vkq = v[k][q]
          v[k][p] = c * vkp - s * vkq
          v[k][q] = s * vkp + c * vkq
        }
      }
    }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[j][j] - a[i][i])
  return { values: order.map((i) => a[i][i]), vectors: order.map((i) => v.map((row) => row[i])) }
}

// Inverse of a symmetric positive semi-definite matrix through its eigen-decomposition, after scaling to unit diagonal so that
// parameters of very different sizes (238 and 0.00055) are treated alike. Directions whose eigenvalue is below `tol` times the
// largest are dropped (a pseudo-inverse) and reported: they are combinations of parameters the data do not pin down.
export function symInverseScaled(A, tol = 1e-12) {
  const n = A.length
  const s = A.map((row, i) => (row[i] > 0 ? Math.sqrt(row[i]) : 1))
  const B = A.map((row, i) => row.map((x, j) => x / (s[i] * s[j])))
  const { values, vectors } = symEigen(B)
  const top = Math.max(values[0], 0)
  const inv = zeros(n)
  let dropped = 0
  const loose = [] // the dropped directions, as unit vectors in the scaled parameters (parameter i divided by 1 / s[i])
  for (let k = 0; k < n; k++) {
    if (!(values[k] > tol * top) || !(top > 0)) { dropped++; loose.push(vectors[k].slice()); continue }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) inv[i][j] += vectors[k][i] * vectors[k][j] / values[k]
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) inv[i][j] /= s[i] * s[j]
  const smallest = values[n - 1]
  return { inverse: inv, dropped, condition: smallest > 0 ? top / smallest : Infinity, weakest: vectors[n - 1], loose, scale: s }
}
