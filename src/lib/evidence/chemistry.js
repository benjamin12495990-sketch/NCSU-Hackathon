import { boundTexts, checkedText, heldOutText, missingFor, modelText, recommendedText, reliabilityText, rowSource, sourceFor, trainedText, valueWords, valuesText } from './results.js'

// "What backs this" for the row selected in the property finder (PropertyFinder.jsx). The finder serves the water-solubility page
// (chemistry) and the pipeline sections of the alloy, polymer and insulator pages, so the words follow the task's family (index.json
// `site`). Built only from the task's index.json entry and its rows file (tab_<family>.json); no score is invented.

const isNum = (v) => typeof v === 'number' && Number.isFinite(v)
const count = (n) => (isNum(n) ? n.toLocaleString() : '–')
const verb = (n, one, many) => (n === 1 ? one : many)

export const CHEMISTRY_MISSING = missingFor('chemistry')

// What the rows of one group have in common, where the export says so.
const GROUP_WORDS = {
  chemistry: 'InChIKey first block',
}

// item: one row of the finder ({r: {i, raw, y, network, trees, blend, group}}); task: its index.json entry; data: its rows file;
// prep: the finder's prepared rows (groups: group -> rows on the site; sampled: the site carries a sample of the rows).
export function rowEvidence({ item, task, data, prep, rehearsal = false }) {
  const r = item.r
  const site = task?.site
  const unit = data?.unit ?? task?.unit ?? ''
  const truthWord = /DFT/i.test(unit) ? 'DFT-calculated' : 'measured'
  const words = valueWords(task, unit)
  const lab = r.raw?.label ?? {}
  const source = rowSource(site, lab)
  const plain = words.plain(r.y)
  const bound = Boolean(lab.censored)
  const statements = [
    bound ? boundTexts({ lab, row: r, task, words, source })[0] : truthWord === 'DFT-calculated'
      ? `DFT-calculated, not measured: ${words.value(r.y)}${plain ? ` (${plain})` : ''} is a calculation${source ? ` in ${source}` : ''}, not a laboratory value.`
      : `Measured, not predicted: ${words.value(r.y)}${plain ? ` (${plain})` : ''} is the value ${source ?? 'the data'} records${reliabilityText(lab)}.`,
    heldOutText(task, data),
  ]
  if (rehearsal) {
    statements.push('Rehearsal: the code ran on a tiny test run, so the predictions for this row mean nothing.')
  } else {
    statements.push(bound ? boundTexts({ lab, row: r, task, words, source })[1] : recommendedText({ task, row: r, iv: data?.interval90 ?? task?.interval90, words, truthWord }))
    // The other rows of its group on the site: held out with it, so none of them trained the models that predicted it.
    if (r.group !== null && r.group !== undefined && task?.mode === 'cv') {
      const mates = (prep?.groups?.get(String(r.group)) ?? []).filter((m) => m !== r)
      const what = GROUP_WORDS[site] ? `its ${GROUP_WORDS[site]} (${r.group})` : site === 'materials' && lab.group === r.group ? 'its composition' : 'its group'
      const shown = data?.rows_shown ?? data?.rows?.length
      const where = prep?.sampled ? ` among the ${count(shown)} on the site` : ' in the export'
      const k = mates.length
      statements.push(k > 0
        ? `${count(k)} other held-out ${verb(k, 'row', 'rows')}${where} ${verb(k, 'shares', 'share')} ${what} and ${verb(k, 'was', 'were')} held out with it: `
          + `${valuesText(truthWord, mates)}.`
        : `No other held-out row${where} shares ${what}.`)
    }
  }
  if (task?.exploratory) statements.push(`Exploratory: ${task.exploratory}.`)
  return {
    statements,
    missing: missingFor(site),
    provenance: [
      ['Model', modelText(task, rehearsal ? 'rehearsal' : 'real')],
      ['Checked on', checkedText(task, data, rehearsal)],
      ['Data', sourceFor(site)?.text ?? 'Not listed in docs/DATA_SOURCES.md.'],
      ['Trained', trainedText(task, data)],
    ],
  }
}
