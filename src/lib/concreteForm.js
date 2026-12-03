// The concrete form's rules, as pure functions: what counts as a valid strength, a snapshot of the inputs a run was made with, and which
// inputs have changed since. The page marks a result "old" from this, so every edited input is treated the same way, including one
// that is no longer a number.
export const TARGET_MIN_MPA = 5
export const TARGET_MAX_MPA = 80

// Accept plain decimals only ("35", "35.5", "35,5", "35 MPa"); reject forms such as 0x23 or 3e1 that JavaScript would quietly turn into a
// number. Returns { mpa } or { problem: { kind, message } }.
export function checkTarget(text) {
  const t = String(text ?? '').trim().replace(/\s*mpa$/i, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(t)) {
    return { problem: { kind: 'format', message: 'Type the strength you need in MPa as a number, for example 35.' } }
  }
  const mpa = Number(t)
  if (mpa < TARGET_MIN_MPA || mpa > TARGET_MAX_MPA) {
    return { problem: { kind: 'range', message: `Choose a strength between ${TARGET_MIN_MPA} and ${TARGET_MAX_MPA} MPa. The lab results behind the model run from about 2 to 83 MPa.` } }
  }
  return { mpa }
}

// The inputs a run used, copied at the moment it was made. The filters for the table of existing materials are not among them: that
// table is not generated, so they act at once and never make a design list old.
export const inputsOf = ({ asked, age, cautious, onlySupported, allowSlag, allowFlyAsh, req }) =>
  ({ asked, age, cautious, onlySupported, allowSlag, allowFlyAsh, req: JSON.parse(JSON.stringify(req)) })

// Names of the inputs whose current value differs from the run's. `now` has the form's values as typed (`target` is the text).
export function changedInputs(run, now) {
  if (!run) return []
  const out = []
  const t = checkTarget(now.target)
  if (t.problem) out.push(t.problem.kind === 'range' ? `Strength needed (outside ${TARGET_MIN_MPA} to ${TARGET_MAX_MPA} MPa)` : 'Strength needed (not a valid number)')
  else if (t.mpa !== run.asked) out.push('Strength needed')
  if (now.age !== run.age) out.push('Curing days')
  if (now.allowSlag !== run.allowSlag) out.push('Slag available')
  if (now.allowFlyAsh !== run.allowFlyAsh) out.push('Fly ash available')
  if (now.cautious !== run.cautious) out.push('Cautious estimate')
  if (now.onlySupported !== run.onlySupported) out.push('Only mixes backed by nearby lab results')
  if (JSON.stringify(now.req) !== JSON.stringify(run.req)) out.push('Constraints on the generated mix')
  return out
}

// "Results are for 25 MPa at 28 days", with the environment's change to the brief when there is one.
export const runLabel = (result) => {
  const base = `Results are for ${result.asked} MPa at ${result.ageDays} days`
  return result.targetMPa > result.asked ? `${base} (designed for ${result.targetMPa} MPa, raised by your environment)` : base
}

// ---- The form in the address bar: "#/concrete?t=35&d=28&s=1&a=1&c=1&b=1&h=1:2&r=1" ----
export const AGES = [3, 7, 14, 28, 56, 90]
export const DEFAULT_FORM = { target: '25', age: 28, allowSlag: true, allowFlyAsh: true, cautious: true, onlySupported: true, ran: false }
const bit = (v) => (v ? '1' : '0')
const flag = (params, key, fallback) => { const v = params.get(key); return v === '1' ? true : v === '0' ? false : fallback }
const MIX_KEYS = { h: 'humidity', f: 'freeze', w: 'wear' }

// The concrete form as URL parameters. `ran` says a design had been made, so opening the link makes it again (the design is deterministic).
export function formToParams(f) {
  const p = new URLSearchParams()
  p.set('t', String(f.target ?? ''))
  p.set('d', String(f.age))
  p.set('s', bit(f.allowSlag))
  p.set('a', bit(f.allowFlyAsh))
  p.set('c', bit(f.cautious))
  p.set('b', bit(f.onlySupported))
  for (const [k, name] of Object.entries(MIX_KEYS)) if (f.req?.[name]?.on) p.set(k, `1:${f.req[name].level}`)
  if (f.ran) p.set('r', '1')
  return p
}

// The other way, defending against anything a pasted link might hold: unknown values fall back to the defaults.
export function paramsToForm(params, baseReq) {
  const req = JSON.parse(JSON.stringify(baseReq))
  for (const [k, name] of Object.entries(MIX_KEYS)) {
    const m = /^1:([123])$/.exec(params.get(k) ?? '')
    if (m) req[name] = { on: true, level: Number(m[1]) }
  }
  const age = Number(params.get('d'))
  return {
    target: params.has('t') ? String(params.get('t')).slice(0, 12) : DEFAULT_FORM.target,
    age: AGES.includes(age) ? age : DEFAULT_FORM.age,
    allowSlag: flag(params, 's', DEFAULT_FORM.allowSlag),
    allowFlyAsh: flag(params, 'a', DEFAULT_FORM.allowFlyAsh),
    cautious: flag(params, 'c', DEFAULT_FORM.cautious),
    onlySupported: flag(params, 'b', DEFAULT_FORM.onlySupported),
    req,
    ran: params.get('r') === '1',
  }
}
