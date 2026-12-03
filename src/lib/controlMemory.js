// Remembers what a tool's form controls held, so a refresh puts them back. The simulation pages each manage their own state, so this works from
// the outside: it records every control as it changes, in sessionStorage under the tool's name, and puts the saved values back when the
// controls appear (some appear only after the page's data has loaded). Each control is restored once per visit, and only until the visitor
// first touches that tool, so it never fights what they type. The page's own logic then runs as if the visitor had entered the values, which
// also brings back anything the page computes live.
//
// A control is identified by what the visitor sees (its label, or aria-label, or placeholder) with its type, and by its place among controls
// of the same name; an id is used only when it is a fixed one (React's generated "_r_1_q" ids are not).
const KEY = (tool) => `fd:controls:${tool}`
const read = (tool) => { try { return JSON.parse(sessionStorage.getItem(KEY(tool)) || '{}') } catch { return {} } }
const write = (tool, map) => { try { sessionStorage.setItem(KEY(tool), JSON.stringify(map)) } catch { /* private mode: nothing is remembered */ } }

const SETTERS = {
  value: Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set,
  select: Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set,
}
const CONTROLS = 'input:not([type=file]):not([type=password]):not([type=hidden]), select, textarea'
const GENERATED = /^(_r_|:r)/

export const nameOf = (el) => (el.getAttribute('aria-label') || el.labels?.[0]?.textContent || el.placeholder || '').replace(/\s+/g, ' ').trim()
export const baseKey = (el) => (el.id && !GENERATED.test(el.id) ? `#${el.id}` : nameOf(el) ? `${nameOf(el)}|${el.type || el.tagName}` : null)

// {key -> element} for every control under root, the key being the base plus the control's place among those with the same base.
export function keyed(root) {
  const seen = new Map()
  const out = new Map()
  for (const el of root.querySelectorAll(CONTROLS)) {
    const base = baseKey(el)
    if (!base) continue
    const k = seen.get(base) ?? 0
    seen.set(base, k + 1)
    out.set(`${base}#${k}`, el)
  }
  return out
}

export const stateOf = (el) => (el.type === 'checkbox' || el.type === 'radio' ? { checked: el.checked } : { value: el.value })

// Returns true when the saved value is now in place (or needs nothing), false when the control cannot take it yet.
function apply(el, saved) {
  if ('checked' in saved) {
    if (el.checked !== saved.checked) el.click()
    return true
  }
  if (el.disabled) return false
  if (el.value === saved.value) return true
  if (el.tagName === 'SELECT') {
    if (![...el.options].some((o) => o.value === saved.value)) return false
    SETTERS.select.call(el, saved.value)
    el.dispatchEvent(new Event('change', { bubbles: true }))
  } else {
    SETTERS.value.call(el, saved.value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }
  return true
}

// Start remembering and restoring inside `root`. Returns a function that stops both.
export function rememberControls(tool, root, { settleMs = 10000 } = {}) {
  let touched = false
  const done = new Set()
  const saved = read(tool)
  const onUser = (e) => {
    if (!e.isTrusted) return   // a restore dispatches events too; only the visitor's own count
    touched = true
    for (const [key, el] of keyed(root)) {
      if (el === e.target) { const map = read(tool); map[key] = stateOf(el); write(tool, map); break }
    }
  }
  const restore = () => {
    if (touched) return
    const now = keyed(root)
    // switches first: a slider that is disabled until its switch is on takes its value on the next pass
    const entries = Object.entries(saved).sort(([, a], [, b]) => ('checked' in b) - ('checked' in a))
    for (const [key, s] of entries) {
      const el = now.get(key)
      if (!el || done.has(key)) continue
      if (apply(el, s)) done.add(key)
    }
  }
  root.addEventListener('input', onUser, true)
  root.addEventListener('change', onUser, true)
  const mo = new MutationObserver(restore)
  mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] })
  restore()
  const stop = setTimeout(() => mo.disconnect(), settleMs)
  return () => {
    clearTimeout(stop)
    mo.disconnect()
    root.removeEventListener('input', onUser, true)
    root.removeEventListener('change', onUser, true)
  }
}
