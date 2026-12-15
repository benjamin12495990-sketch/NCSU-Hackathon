// Fetches one JSON file and says what happened in terms a page can act on:
//   an object or array   the file;
//   null                 the file is not there (404 or 410), or what came back is not JSON (a host that answers every unknown
//                        address with its home page). That is a fact about the site, "not exported yet", not about the connection;
//   throws               the request failed: no connection, no answer in time, a server error, a refused request, a body cut off.
//                        The file may well be there, so the page should say the connection failed and offer another try.
// A failure that may pass (a network error, a timeout, a 5xx, 408 or 429, a cut body) is tried again `retries` times after `delay` ms
// before it is reported. A refusal such as 403 is reported at once. `timeout` is how long to wait for the server to begin answering;
// a body that has begun to arrive is not cut off. `read(response)` turns the answer into a value (default: its parsed JSON); a caller
// that needs the raw text, to fingerprint it, passes its own.
const MAY_PASS = new Set([408, 425, 429])

export async function loadJson(url, {
  fetchImpl = (...a) => fetch(...a),
  retries = 1,
  delay = 700,
  timeout = 30000,
  read = (res) => res.json(),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  let last = new Error('The connection failed.')
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await sleep(delay)
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), timeout)
    let res
    try {
      res = await fetchImpl(url, { signal: ctl.signal })
    } catch {
      last = new Error(ctl.signal.aborted ? 'The server did not answer in time.' : 'The connection failed.')
      continue
    } finally {
      clearTimeout(timer)
    }
    if (res.status === 404 || res.status === 410) return null
    if (!res.ok) {
      last = new Error(`The server answered HTTP ${res.status}.`)
      if (res.status >= 500 || MAY_PASS.has(res.status)) continue
      throw last
    }
    try {
      return await read(res)
    } catch (e) {
      if (e instanceof SyntaxError) return null
      last = new Error('The connection failed before the file arrived.')
    }
  }
  throw last
}
