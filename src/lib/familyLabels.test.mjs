// The Source and Licence lines on each family page come from public/model/<family>/family.json, which
// scripts/build_family_files.mjs writes. Those lines once said "not confirmed" for weeks after the licences had been
// confirmed in the README, because the words were typed into the script and nothing compared them with anything else (LES-027).
// This test pins the confirmed values, so a rebuild or an edit cannot bring the old wording back, and it compares the other
// places that print the same facts with the card. If a source or its licence really changes, change this file in the same
// commit as the script and the cards.
// It reads only the per-family cards named below and the source files it checks.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { familyProvenance, dataCredit } from './evidence/family.js'
import { SOURCES } from './evidence/results.js'

const file = (rel) => new URL(rel, import.meta.url)
const family = (id) => JSON.parse(readFileSync(file(`../../public/model/${id}/family.json`), 'utf8'))
const card = (id) => family(id).data

const CONFIRMED = {
  materials: { licence: 'Apache License 2.0', citation: 'Borg et al., Scientific Data 7, 430 (2020)' }, // MPEA_dataset LICENSE, read 2026-12-12
  polymers: { licence: 'CC BY 4.0', doi: '10.5281/zenodo.19242815' }, // Zenodo record, read 2026-12-13
  insulators: { licence: 'CC BY 4.0', doi: '10.18126/racd-go9m' },
}

for (const [id, want] of Object.entries(CONFIRMED)) {
  test(`${id}: source, citation and licence on the family card are confirmed values`, () => {
    const d = card(id)
    assert.equal(d.licence, want.licence)
    assert.doesNotMatch(`${d.citation} ${d.licence} ${d.source}`, /not confirmed/i)
    if (want.citation) assert.equal(d.citation, want.citation)
    if (want.doi) assert.ok(d.citation.includes(want.doi) || String(d.source).includes(want.doi), `${id}: DOI ${want.doi} not on the card`)
  })

  test(`${id}: the evidence block's Data line is the card's citation and licence`, () => {
    const fam = family(id)
    const nnData = { features: new Array(fam.data.inputs).fill('x') }
    const line = familyProvenance({ family: id, fam, nnData }).find(([k]) => k === 'Data')[1]
    assert.ok(line.startsWith(dataCredit(fam.data)), line)
    assert.ok(line.includes(fam.data.licence) && line.includes(fam.data.citation), line)
  })

  test(`${id}: the results page's source text agrees with the card`, () => {
    const d = card(id)
    const text = SOURCES[id].text
    assert.ok(text.includes(d.licence), `${id}: results.js does not say ${d.licence}`)
    if (CONFIRMED[id].doi) assert.ok(text.includes(CONFIRMED[id].doi), `${id}: results.js does not carry DOI ${CONFIRMED[id].doi}`)
  })
}

test('polymers: the copolymer result footer names the same record and licence as the card', () => {
  const jsx = readFileSync(file('../components/PolymerResult.jsx'), 'utf8')
  assert.ok(jsx.includes(CONFIRMED.polymers.doi) && jsx.includes(CONFIRMED.polymers.licence))
})
