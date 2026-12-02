// "What backs this": the same evidence block on every simulation page, under the detail of the selected item. Plain statements
// built only from the exported data (no confidence score is ever invented), what the data does not record, and which model, check
// and dataset produced the number. The concrete designer has its own, larger version (src/components/Evidence.jsx).
//
//   statements  sentences about this one item, each a count, a measured value or a fact about the data
//   missing     { items: [conditions the data does not record], what: 'sample' }: rendered as one sentence
//   provenance  [[label, text or element], ...]: model, how it was checked, data source and licence
export default function EvidenceNotes({ statements = [], missing = null, provenance = [] }) {
  if (!statements.length && !missing?.items?.length && !provenance.length) return null
  return (
    <div className="ev-notes">
      <h3>What backs this</h3>
      {statements.length > 0 && (
        <ul className="ev-statements">
          {statements.map((s) => <li key={s}>{s}</li>)}
        </ul>
      )}
      {missing?.items?.length > 0 && (
        <p className="fine">
          Not in the data: {missing.items.join('; ')}. Two {missing.what ?? 'samples'} that look the same here can differ for these reasons.
        </p>
      )}
      {provenance.length > 0 && (
        <dl className="readme ev-prov">
          {provenance.map(([dt, dd]) => (
            <div key={dt}>
              <dt>{dt}</dt>
              <dd>{dd}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
