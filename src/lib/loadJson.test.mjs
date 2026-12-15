import test from 'node:test'
import assert from 'node:assert/strict'
import { loadJson } from './loadJson.js'

// A scripted fetch: each entry is a Response-like object, or an Error to throw. It counts its calls.
const scripted = (...steps) => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url, init })
    const step = steps[Math.min(calls.length - 1, steps.length - 1)]
    if (step instanceof Error) throw step
    return step
  }
  return { fetchImpl, calls }
}
const ok = (body) => ({ ok: true, status: 200, json: async () => body })
const status = (code) => ({ ok: false, status: code, json: async () => { throw new SyntaxError('not json') } })
const noWait = { sleep: async () => {}, retries: 1 }

test('a file that is there comes back parsed', async () => {
  const { fetchImpl, calls } = scripted(ok({ tasks: [1, 2] }))
  assert.deepEqual(await loadJson('pipeline/index.json', { fetchImpl, ...noWait }), { tasks: [1, 2] })
  assert.equal(calls.length, 1)
})

test('404 and 410 mean "not exported": null, with no retry', async () => {
  for (const code of [404, 410]) {
    const { fetchImpl, calls } = scripted(status(code))
    assert.equal(await loadJson('x.json', { fetchImpl, ...noWait }), null)
    assert.equal(calls.length, 1)
  }
})

test('a 200 that is not JSON (a host that serves its home page for every address) also means "not exported"', async () => {
  const { fetchImpl, calls } = scripted({ ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <') } })
  assert.equal(await loadJson('x.json', { fetchImpl, ...noWait }), null)
  assert.equal(calls.length, 1)
})

test('a dropped connection is an error, not "not exported", after one retry', async () => {
  const { fetchImpl, calls } = scripted(new TypeError('Failed to fetch'))
  await assert.rejects(loadJson('x.json', { fetchImpl, ...noWait }), /connection failed/)
  assert.equal(calls.length, 2)
})

test('a failure that passes on the retry gives the file', async () => {
  const { fetchImpl, calls } = scripted(new TypeError('Failed to fetch'), ok({ a: 1 }))
  assert.deepEqual(await loadJson('x.json', { fetchImpl, ...noWait }), { a: 1 })
  assert.equal(calls.length, 2)
})

test('a server error is retried, and reported with its status when it persists', async () => {
  const first = scripted(status(503), ok({ a: 1 }))
  assert.deepEqual(await loadJson('x.json', { fetchImpl: first.fetchImpl, ...noWait }), { a: 1 })
  const persistent = scripted(status(500))
  await assert.rejects(loadJson('x.json', { fetchImpl: persistent.fetchImpl, ...noWait }), /HTTP 500/)
  assert.equal(persistent.calls.length, 2)
})

test('a refusal (403) is reported at once, without a retry', async () => {
  const { fetchImpl, calls } = scripted(status(403))
  await assert.rejects(loadJson('x.json', { fetchImpl, ...noWait }), /HTTP 403/)
  assert.equal(calls.length, 1)
})

test('a body cut off part-way is a connection failure, not "not exported"', async () => {
  const cut = { ok: true, status: 200, json: async () => { throw new TypeError('terminated') } }
  const { fetchImpl, calls } = scripted(cut)
  await assert.rejects(loadJson('x.json', { fetchImpl, ...noWait }), /before the file arrived/)
  assert.equal(calls.length, 2)
})

test('a server that never answers is given up on after the timeout', async () => {
  // Never resolves unless the request is aborted, as a stalled connection behaves.
  const fetchImpl = (url, init) => new Promise((resolve, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))
  await assert.rejects(loadJson('x.json', { fetchImpl, retries: 0, timeout: 20 }), /did not answer in time/)
})

test('each attempt gets its own abort signal, and the retry waits first', async () => {
  const waits = []
  const { fetchImpl, calls } = scripted(new TypeError('Failed to fetch'), ok({ a: 1 }))
  await loadJson('x.json', { fetchImpl, retries: 1, delay: 123, sleep: async (ms) => { waits.push(ms) } })
  assert.deepEqual(waits, [123])
  assert.notEqual(calls[0].init.signal, calls[1].init.signal)
})
