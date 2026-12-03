import { HUMIDITY, WEAR } from '../lib/exposure.js'
import { OBJECTIVES } from '../lib/rank.js'
import ReqRow from './ReqRow.jsx'

// Filters for the table of existing materials. They take effect at once and never change the generated concrete mixes, which use
// the constraints in the form (Requirements.jsx).
export default function ReferenceFilters({ filters, setFilters }) {
  const set = (key, patch) => setFilters({ ...filters, [key]: { ...filters[key], ...patch } })
  const lifeCanAct = filters.humidity.on || filters.wear.on
  const years = filters.life.years
  return (
    <fieldset className="reqs refs">
      <legend>Filters for the existing materials</legend>
      <p className="note small">
        These change the table below at once. They do not change the generated mixes: those use the constraints in the form, applied when you press Design mixes.
      </p>
      <div className="fields two">
        <div>
          <label htmlFor="objective">Rank by</label>
          <select id="objective" value={filters.objective} onChange={(e) => setFilters({ ...filters, objective: e.target.value })}>
            {Object.entries(OBJECTIVES).map(([id, o]) => <option key={id} value={id}>{o.label}</option>)}
          </select>
        </div>
      </div>
      <ReqRow name="Humidity resistance needed" on={filters.humidity.on} onToggle={(on) => set('humidity', { on })}
        min={1} max={3} step={1} value={filters.humidity.level} onValue={(level) => set('humidity', { level })}
        text={HUMIDITY[filters.humidity.level - 1].label} />
      <ReqRow name="Wear resistance needed" on={filters.wear.on} onToggle={(on) => set('wear', { on })}
        min={1} max={3} step={1} value={filters.wear.level} onValue={(level) => set('wear', { level })}
        text={WEAR[filters.wear.level - 1]} />
      <ReqRow name="Highest service temperature" on={filters.serviceTemp.on} onToggle={(on) => set('serviceTemp', { on })}
        min={50} max={1500} step={50} value={filters.serviceTemp.value} onValue={(value) => set('serviceTemp', { value })}
        text={`${filters.serviceTemp.value} °C in continuous use`} />
      <ReqRow name="Long service life (adds to the two ratings above)" on={filters.life.on} onToggle={(on) => set('life', { on })}
        min={10} max={100} step={10} value={years} onValue={(v) => set('life', { years: v })}
        text={`${years} years${years < 50 ? ': under 50 years adds no step' : ': raises the humidity and wear ratings a material needs by one step'}`}
        note={lifeCanAct ? undefined : 'No effect while humidity and wear resistance are both off: a long life only raises those two ratings'} />
    </fieldset>
  )
}
