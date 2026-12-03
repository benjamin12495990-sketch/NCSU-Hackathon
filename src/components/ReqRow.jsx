// One requirement: a switch that turns it on and a slider that sets how hard it is. `note` replaces the value text when the row can
// have no effect (for example a service life with humidity and wear both off).
export default function ReqRow({ name, on, onToggle, min, max, step, value, onValue, text, note }) {
  return (
    <div className={on ? 'req' : 'req off'}>
      <label className="switch">
        <input type="checkbox" checked={on} onChange={(e) => onToggle(e.target.checked)} /> {name}
      </label>
      <input type="range" aria-label={name} min={min} max={max} step={step} value={value} disabled={!on}
        onChange={(e) => onValue(Number(e.target.value))} />
      <span className="reqvalue">{on ? (note ?? text) : 'Not a requirement'}</span>
    </div>
  )
}
