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

// The inputs a run used, copied at the moment it was made.
export const inputsOf = ({ asked, age, cautious, onlySupported, allowSlag, allowFlyAsh, req, objective, field }) =>
  ({ asked, age, cautious, onlySupported, allowSlag, allowFlyAsh, req: JSON.parse(JSON.stringify(req)), objective, field })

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
  if (JSON.stringify(now.req) !== JSON.stringify(run.req)) out.push('What it has to survive')
  if (now.objective !== run.objective) out.push('Rank other materials by')
  if (now.field !== run.field) out.push('What are you building')
  return out
}

// "Results are for 25 MPa at 28 days", with the environment's change to the brief when there is one.
export const runLabel = (result) => {
  const base = `Results are for ${result.asked} MPa at ${result.ageDays} days`
  return result.targetMPa > result.asked ? `${base} (designed for ${result.targetMPa} MPa, raised by your environment)` : base
}
