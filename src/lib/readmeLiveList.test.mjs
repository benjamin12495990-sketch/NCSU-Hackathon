// The README's menu list must say what src/lib/domains.js says (the README once claimed four live families while all were live).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { README, liveList, readmeBlock } from '../../scripts/readme_live_list.mjs'
import { DOMAINS } from './domains.js'

test('README live list matches domains.js (fix: node scripts/readme_live_list.mjs --write)', () => {
  assert.equal(readmeBlock(readFileSync(README, 'utf8')).body, '\n' + liveList() + '\n')
})

test('the list counts live and planned families from the flags', () => {
  const two = [{ id: 'a', label: 'A', purposeText: 'does a', live: true }, { id: 'b', label: 'B', purposeText: 'does b' }]
  const text = liveList(two)
  assert.match(text, /^The menu has 2 simulations \(families of materials\), 1 of them live, plus 0 overview page\./)
  assert.match(text, /\*\*B\*\* \(planned, not live\)/)
  assert.equal(DOMAINS.filter((d) => !d.overview).length + DOMAINS.filter((d) => d.overview).length, DOMAINS.length)
})
