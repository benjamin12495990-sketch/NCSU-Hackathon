import { HUMIDITY, FREEZE, WEAR } from '../lib/exposure.js'
import { FIELDS } from '../lib/requirements.js'
import ReqRow from './ReqRow.jsx'

// The constraints on the generated concrete mix: switch on only what the concrete has to survive. They are applied when Design mixes is
// pressed (changing one marks the list already made as out of date). The filters for the table of existing materials are a separate
// panel next to that table (ReferenceFilters.jsx), because they do something else and take effect at once.
export default function Requirements({ req, setReq, field, onPreset }) {
  const set = (key, patch) => setReq({ ...req, [key]: { ...req[key], ...patch } })
  return (
    <fieldset className="reqs">
      <legend>Constraints on the generated mix</legend>
      <div className="fields two">
        <div>
          <label htmlFor="field">What are you building?</label>
          <select id="field" value={field} onChange={(e) => onPreset(e.target.value)}>
            {Object.entries(FIELDS).map(([id, f]) => <option key={id} value={id}>{f.label}</option>)}
          </select>
        </div>
      </div>
      <ReqRow name="Humidity and water" on={req.humidity.on} onToggle={(on) => set('humidity', { on })}
        min={1} max={3} step={1} value={req.humidity.level} onValue={(level) => set('humidity', { level })}
        text={HUMIDITY[req.humidity.level - 1].label} />
      <ReqRow name="Freezing temperatures" on={req.freeze.on} onToggle={(on) => set('freeze', { on })}
        min={1} max={3} step={1} value={req.freeze.level} onValue={(level) => set('freeze', { level })}
        text={`${FREEZE[req.freeze.level - 1].label}. Also needs entrained air, which this tool cannot design`} />
      <ReqRow name="Wear" on={req.wear.on} onToggle={(on) => set('wear', { on })}
        min={1} max={3} step={1} value={req.wear.level} onValue={(level) => set('wear', { level })}
        text={WEAR[req.wear.level - 1]} />
      <p className="note small">
        These limit the concrete itself: humidity and freezing set a maximum water / binder ratio and a minimum strength (ACI 318 exposure
        classes), and wear from vehicles upward adds one fixed 28 MPa minimum. They apply when you press Design mixes. Choosing a kind of
        work presets these switches and the filters for existing materials (shown with that table, after a design); the presets are our choices.
      </p>
    </fieldset>
  )
}
