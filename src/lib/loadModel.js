import { prepareKnown } from './nearest.js'
import { loadJson } from './loadJson.js'

// Downloads the JSON files in public/model/ once, when the page opens.
// Everything after this runs in the browser with no network calls.
export async function loadModel() {
  const base = import.meta.env.BASE_URL + 'model/'
  // SHA-256 of the two strength models, so an exported experiment plan can name the exact files that made its predictions.
  // The browser only offers this on localhost and https; elsewhere the fingerprint is null and the plan says so.
  const fingerprints = {}
  const sha256 = async (text) => {
    if (!globalThis.crypto?.subtle) return null
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }
  // loadJson tries a failed request once more and gives up on a server that never answers. Its errors say what went wrong ("The
  // connection failed."); a file that is not there, or not JSON, is named here.
  const fingerprinted = (name) => async (res) => {
    const text = await res.text()
    fingerprints[name] = await sha256(text).catch(() => null)
    return JSON.parse(text)
  }
  const get = async (name) => {
    const data = await loadJson(base + name, name === 'model.json' || name === 'model_low.json' ? { read: fingerprinted(name) } : {})
    if (data === null) throw new Error(`${name} is not on the server.`)
    return data
  }
  const names = ['features', 'model', 'model_low', 'metrics', 'known', 'space', 'factors', 'test_points', 'materials', 'frontier', 'exposure', 'oxides']
  const [spec, model, modelLow, metrics, knownRaw, space, factorFile, testPoints, materialFile, frontierFile, exposure, oxides] = await Promise.all(names.map((n) => get(n + '.json')))
  return {
    spec, model, modelLow, metrics, space, testPoints, factorFile, materialFile, frontierFile, exposure, oxides, fingerprints,
    factors: factorFile.ingredients,
    known: prepareKnown(knownRaw, space, spec.ingredients),
  }
}
