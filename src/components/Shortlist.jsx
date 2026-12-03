import { useMemo, useState } from 'react'
import { OBJECTIVES, groupByStrengthKind, humidityNeed, rankMaterials, wearNeed } from '../lib/rank.js'
import ReferenceFilters from './ReferenceFilters.jsx'

const fmt = (v, digits = 0) => (v == null ? '–' : Number(v).toLocaleString(undefined, { maximumFractionDigits: digits }))

// One number from the reference table. A dot marks a value that was seen in a
// cited paper tonight; values without a dot are typical figures.
function Val({ m, field, digits, unit = '' }) {
  if (m[field] == null) return '–'
  const sourced = m.sourced.includes(field)
  return (
    <span title={sourced ? "Seen tonight in a search tool's summary of a cited paper" : 'Typical value, not individually checked'}>
      {fmt(m[field], digits)}{unit}{sourced && <span className="srcdot" aria-label="sourced"> ●</span>}
    </span>
  )
}

// Everything beyond the concrete design: which exposure limits were applied,
// the ranked shortlist of other engineering materials, and frontier materials.
export default function Shortlist({ result, data, mixReq, filters, setFilters }) {
  // The ranking follows the filters beside it at once; the concrete limits above it belong to the run that made the list.
  const { rows, excluded, considered } = useMemo(
    () => rankMaterials(data.materialFile.materials, filters, result.asked, filters.objective),
    [data, filters, result.asked],
  )
  const [showAll, setShowAll] = useState(false) // each kind of strength opens on its five best rows
  const groups = groupByStrengthKind(rows)
  const objective = OBJECTIVES[filters.objective]
  const { limits } = result
  const req = filters
  const left = considered - rows.length
  const reasons = [
    excluded.strength && `${excluded.strength} weaker than ${result.asked} MPa`,
    excluded.temperature && `${excluded.temperature} below ${req.serviceTemp.value} °C`,
    excluded.humidity && `${excluded.humidity} with a humidity rating under ${humidityNeed(req)}`,
    excluded.wear && `${excluded.wear} with a wear rating under ${wearNeed(req)}`,
  ].filter(Boolean)
  const tags = ['strength', 'low_carbon', req.humidity.on && 'humidity', req.wear.on && 'wear', (req.serviceTemp.on || mixReq.freeze.on) && 'temperature'].filter(Boolean)
  const frontier = [...data.frontierFile.frontier]
    .map((f) => ({ ...f, match: f.helps_with.filter((t) => tags.includes(t)).length }))
    .sort((a, b) => b.match - a.match)

  return (
    <>
      {(limits.applied.length > 0 || limits.wear) && (
        <section>
          <h2>Environment limits applied to the concrete</h2>
          <div className="tablewrap">
            <table className="wrap">
              <thead>
                <tr><th>Rule</th><th>Condition</th><th className="num">Water / binder at most</th><th className="num">Strength at least</th><th>Evidence</th></tr>
              </thead>
              <tbody>
                {limits.applied.map((c) => (
                  <tr key={c.name}>
                    <td>ACI 318 class {c.name}</td>
                    <td>{c.condition}</td>
                    <td className="num">{c.max_w_cm ?? 'no limit'}</td>
                    <td className="num">{c.min_fc_MPa} MPa</td>
                    <td><span className={c.evidence === 'sourced' ? 'flag ok' : 'flag low'}>{c.evidence === 'sourced' ? `Seen in ${c.sources_seen} secondary source${c.sources_seen === 1 ? '' : 's'}` : 'Recalled, not confirmed'}</span></td>
                  </tr>
                ))}
                {limits.wear && (
                  <tr>
                    <td>Wear surface</td>
                    <td>{limits.wear.guidance}</td>
                    <td className="num">no limit</td>
                    <td className="num">{limits.wear.min_fc_MPa} MPa</td>
                    <td><span className="flag low">Recalled, not confirmed</span></td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="note small">{data.exposure.note}</p>
        </section>
      )}

      <section>
        <h2>Existing materials for comparison (not generated)</h2>
        <p className="note">
          These are existing materials, listed for comparison with the concrete. This page generates concrete mixes only (alloys and solid
          electrolytes have their own generators). {rows.length} of {considered} reference materials pass the filters, ranked by “{objective.label}”.
          {left > 0 && ` Left out: ${reasons.join(', ')}.`}
        </p>
        <ReferenceFilters filters={filters} setFilters={setFilters} />
        <p className="note small">
          Strength is not one quantity: the materials report compressive, tensile (yield or ultimate) or flexural strength. Each kind is ranked
          on its own below, and a number in one group is not comparable with a number in another.
        </p>
        {groups.length === 0 && <p className="note">No reference material passes these filters. Switch one off or lower a requirement.</p>}
        {groups.map(({ kind, rows: rs }) => {
          const shown = showAll ? rs : rs.slice(0, 5)
          const compressive = kind === 'compressive'
          return (
            <div key={kind} className="kindgroup">
              <h3>{kind[0].toUpperCase() + kind.slice(1)} strength <small>({rs.length} {rs.length === 1 ? 'material' : 'materials'})</small></h3>
              <p className="note small">
                {compressive
                  ? `The same kind of strength as your ${result.asked} MPa target.`
                  : `A different kind of strength from the concrete target, which is compressive: these materials are screened against the same ${result.asked} MPa number and ranked among themselves.`}
              </p>
              <div className="tablewrap">
                <table className="compact">
                  <thead>
                    <tr>
                      <th>#</th><th>Material</th><th className="num">Strength (MPa)</th><th className="num">Density (kg/m³)</th>
                      <th className="num">Highest service temperature (°C)</th>
                      <th className="num">Humidity rating, out of 5 (AI judgment)</th>
                      <th className="num">Wear rating, out of 5 (AI judgment)</th>
                      <th className="num">CO<sub>2</sub>e per kg</th>
                      <th className="num">{objective.unit}</th><th>Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map(({ m, index }, i) => (
                      <tr key={m.name}>
                        <td>{i + 1}</td>
                        <td className="wraps"><strong>{m.name}</strong><span className="label">{m.family}</span></td>
                        <td className="num"><Val m={m} field="strength_MPa" /></td>
                        <td className="num"><Val m={m} field="density_kg_m3" /></td>
                        <td className="num"><Val m={m} field="max_service_temp_C" /></td>
                        <td className="num" title={m.humidity_reason}>{m.humidity_resistance_1to5}</td>
                        <td className="num" title={m.wear_reason}>{m.wear_resistance_1to5}</td>
                        <td className="num"><Val m={m} field="embodied_CO2_kg_per_kg" digits={2} /></td>
                        <td className="num strong">{index == null ? 'no CO₂ figure' : fmt(index, index < 10 ? 2 : 0)}</td>
                        <td>{m.sources[0]?.url ? <a href={m.sources[0].url}>Paper</a> : '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        })}
        {groups.some((g) => g.rows.length > 5) && (
          <p className="more">
            <button type="button" className="chip" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Show the first 5 of each kind only' : `Show all ${rows.length} materials`}
            </button>
          </p>
        )}
        <p className="note small">{data.materialFile.note}</p>
      </section>

      <section>
        <h2>Research frontier: published by others, not generated here</h2>
        <p className="note">{data.frontierFile.note} Listed first: the ones most relevant to what you switched on.</p>
        <div className="cards">
          {frontier.map((f) => (
            <article key={f.name} className="mini">
              <h3>{f.name}</h3>
              <span className="flag plain">{f.readiness}</span>
              <p>{f.best_at}</p>
              <p className="headline">{f.headline_number}</p>
              <p className="fine">Barrier: {f.main_barrier}</p>
              <p className="fine"><a href={f.url}>Source paper</a></p>
              {f.note && (
                <details>
                  <summary>Evidence notes</summary>
                  <p className="fine">{f.note}</p>
                </details>
              )}
            </article>
          ))}
        </div>
      </section>
    </>
  )
}
