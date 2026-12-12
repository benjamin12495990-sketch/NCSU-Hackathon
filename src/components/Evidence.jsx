import { candidateEvidence } from '../lib/evidence.js'
import { oneSplitQualifier } from '../lib/otherSplits.js'

const short = (hex) => (hex ? `${hex.slice(0, 8)}…` : 'not available in this browser')

// The evidence behind one generated mix: plain statements (no confidence score), the three nearest tested mixes with what they
// measured, and which models and data made the prediction. Every value comes from the design result and the model files.
export default function Evidence({ c, rank, result, data }) {
  const m = data.metrics
  const ev = candidateEvidence(c, result, m)
  const names = ['Cement', 'Slag', 'Fly ash', 'Water', 'Superplast.', 'Coarse agg.', 'Fine agg.']
  const trained = m.trained_at ? new Date(m.trained_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : 'an unrecorded date'
  return (
    <section className="evidence card" id="evidence" aria-labelledby="evidence-title">
      <h2 id="evidence-title">Evidence for candidate #{rank}: {c.name}</h2>
      <ul className="statements">
        {ev.statements.map((s) => <li key={s}>{s}</li>)}
      </ul>

      <h3>The three nearest tested mixes</h3>
      <div className="tablewrap">
        <table className="compact stackable">
          <thead>
            <tr>
              <th className="num">Distance</th>
              <th>Close?</th>
              {names.map((n) => <th key={n} className="num">{n}</th>)}
              <th className="num">Tested at (days)</th>
              <th className="num">Measured (MPa)</th>
              <th>Reached {result.targetMPa} MPa?</th>
            </tr>
          </thead>
          <tbody>
            <tr className="ref">
              <td className="num" data-l="Distance">–</td>
              <td data-l="Mix">This candidate</td>
              {c.mix.map((v, k) => <td key={k} className="num" data-l={names[k]}>{v}</td>)}
              <td className="num" data-l="Tested at (days)">{result.ageDays}</td>
              <td className="num" data-l="Measured (MPa)">not tested</td>
              <td data-l={`Reached ${result.targetMPa} MPa?`}>–</td>
            </tr>
            {ev.neighbours.map((n, i) => (
              <tr key={i}>
                <td className="num" data-l="Distance">{n.distance.toFixed(2)}</td>
                <td data-l="Close?">{n.close ? 'yes' : 'no'}</td>
                {n.mix.map((v, k) => <td key={k} className="num" data-l={names[k]}>{v}</td>)}
                <td className="num" data-l="Tested at (days)">{n.age}</td>
                <td className="num" data-l="Measured (MPa)">{n.strength.toFixed(1)}</td>
                <td data-l={`Reached ${result.targetMPa} MPa?`}>{n.reached ? 'yes' : 'no'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note small">
        Amounts in kg per m³. Distance compares the seven amounts, each divided by its range in the dataset. Close means within{' '}
        {Number.isFinite(ev.closeWithin) ? ev.closeWithin.toFixed(2) : '–'}: nine in ten of the mixes held out for testing were at least that
        near a training mix, so this is the range the model's test error describes. Each tested mix shows its latest result at{' '}
        {result.ageDays} days or younger.
      </p>

      <h3>What made this prediction</h3>
      <dl className="readme">
        <div>
          <dt>Models</dt>
          <dd>Expected strength: {m.model}. Cautious estimate: {m.lower_model}. Trained on {trained}; {m.split}.</dd>
        </div>
        <div>
          <dt>Model files</dt>
          <dd>
            SHA-256 of model.json {short(data.fingerprints?.['model.json'])} and of model_low.json {short(data.fingerprints?.['model_low.json'])}.
            The experiment plan records them in full, with this list's settings and seed.
            {result.source === 'server' && ' This list was made on the server, by its own copy of the models.'}
          </dd>
        </div>
        <div>
          <dt>Checked on</dt>
          <dd>
            {m.test_rows} lab results from {m.test_mixes} mixes held out of training: the expected strength was off by {m.test_mae_MPa.toFixed(1)} MPa
            on average, and the cautious estimate was beaten by {Math.round(m.lower_estimate_coverage * 100)} results in 100. That is an average over
            past mixes of every kind, not this candidate's chance of passing. {oneSplitQualifier()}
          </dd>
        </div>
        <div>
          <dt>Data</dt>
          <dd>
            {m.dataset}, measured in labs; <a href="https://doi.org/10.24432/C5PK67">doi:10.24432/C5PK67</a>, CC BY 4.0.
            It records the seven amounts and the age of each test, and nothing about how the concrete was cured or tested.
          </dd>
        </div>
      </dl>
    </section>
  )
}
