// Words for the summary under the concrete form (src/components/RunSummary.jsx). Pure functions.
export const kg = (v) => Math.round(v).toLocaleString()
export const pct = (v) => {
  const n = Math.round(v * 100)
  return n === 0 ? '0%' : `${n > 0 ? '+' : '−'}${Math.abs(n)}%`
}

// The sentence a screen reader hears when a run finishes (also used as the summary's accessible description).
export function runAnnouncement(result) {
  if (!result) return ''
  const best = result.top?.[0]
  const head = `Design finished for ${result.targetMPa} MPa at ${result.ageDays} days.`
  if (!best) return `${head} No new mix reaches the target with these settings.`
  const n = result.top.length
  return `${head} ${n} new ${n === 1 ? 'candidate' : 'candidates'}. The top one is expected to reach ${best.strength.toFixed(1)} MPa, `
    + `with a cautious estimate of ${best.low.toFixed(1)} MPa and ${kg(best.co2)} kilograms of CO2 equivalent per cubic metre.`
}

