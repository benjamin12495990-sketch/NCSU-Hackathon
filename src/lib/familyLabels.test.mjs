// The Source and Licence lines on each family page come from public/model/<family>/family.json, which
// scripts/build_family_files.mjs writes. Those lines once said "not confirmed" for months after the licences had been
// confirmed in the README, because the words were typed into the script and nothing compared them with anything else.
// This test pins the confirmed values, so a rebuild or an edit cannot bring the old wording back. If a source or its
// licence really changes, change this file in the same commit as the script and the cards.
// It reads only the per-family folders named below.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const card = (id) => JSON.parse(readFileSync(new URL(`../../public/model/${id}/family.json`, import.meta.url), 'utf8')).data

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
}
