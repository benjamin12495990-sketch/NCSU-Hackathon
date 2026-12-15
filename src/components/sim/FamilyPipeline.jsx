import { usePipeline } from '../../lib/usePipeline.js'
import LoadFailed from '../LoadFailed.jsx'
import PipelineResults from './PipelineResults.jsx'
import PropertyFinder from './PropertyFinder.jsx'
import './sim.css'

// Added to the existing family pages (alloys, insulators, polymers): a requirement-driven finder over the rows the pipeline held out,
// then the pipeline's own results (network, strongest trees, their blend). Renders nothing until an export exists, and a failure
// card with Try again when the request for index.json did not get through.
export default function FamilyPipeline({ family }) {
  const { data: index, failed, busy, retry } = usePipeline('index.json')
  const tasks = (index?.tasks ?? []).filter((t) => t.site === family)
  if (failed) return <LoadFailed what="The pipeline's results" onRetry={retry} busy={busy} />
  if (!tasks.length) return null
  return (
    <>
      {index?.rehearsal && <section className="card fam-section"><p className="flag low">Rehearsal export: the pipeline numbers below mean nothing.</p></section>}
      <PropertyFinder family={family} index={index} tasks={tasks} />
      {tasks.map((t) => <PipelineResults key={t.id} task={t} />)}
    </>
  )
}
