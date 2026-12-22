import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { loadPipeline } from './pipeline.js'

// Loads files of public/pipeline/ for a component and keeps four different answers apart:
//   data undefined, failed false   still loading (or no file asked for);
//   data null,      failed false   the file is not there: the export has not been written (a fact about the site);
//   data present,   failed false   the file;
//   failed true                    the request did not get through (a dropped connection, no answer, a server error).
// After a failure `retry()` asks again for every file that failed. While it does, `failed` stays true and `busy` is true, so the failure card the page shows
// stays on screen (and keeps keyboard focus on its button) until the new answer arrives.
//
// The state of each file is kept here, once, not per component: several components of one page ask for the same file (index.json
// most of all), and one Try again must update every card that is showing the failure.
// `usePipelineFiles(names)` takes a list (falsy entries are skipped) and gives `data` as a list in the same order.
const entries = new Map() // file name -> { status: 'loading' | 'ready' | 'failed', data, retrying }
const listeners = new Set()
let version = 0

// The list `usePipelineFiles` hands back is the same array for as long as every file in it is the same entry, so a page can memoise on it.
const lists = new Map() // list key -> { got, value }
function stableList(listKey, got) {
  const prev = lists.get(listKey)
  if (prev && prev.got.length === got.length && prev.got.every((e, i) => e === got[i])) return prev.value
  const value = got.map((e) => e.data)
  lists.set(listKey, { got, value })
  return value
}

const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }
const snapshot = () => version
function publish(name, entry) {
  entries.set(name, entry)
  version += 1
  for (const fn of listeners) fn()
}

function fetchInto(name, retrying) {
  const mine = { status: 'loading', data: undefined, retrying }
  entries.set(name, mine)
  loadPipeline(name).then(
    (data) => { if (entries.get(name) === mine) publish(name, { status: 'ready', data, retrying: false }) },
    () => { if (entries.get(name) === mine) publish(name, { status: 'failed', data: undefined, retrying: false }) },
  )
  return mine
}

export function usePipelineFiles(names) {
  const listKey = names.filter(Boolean).join('|')
  useSyncExternalStore(subscribe, snapshot)
  useEffect(() => {
    for (const name of listKey ? listKey.split('|') : []) if (!entries.has(name)) fetchInto(name, false)
  }, [listKey])
  // A dropped connection fails every file the page asked for, so Try again asks again for all the files that failed, not only the ones
  // this component needs: one click clears every failure card on the page.
  const retry = useCallback(() => {
    const failed = [...entries].filter(([, e]) => e.status === 'failed').map(([name]) => name)
    if (!failed.length) return
    for (const name of failed) fetchInto(name, true)
    version += 1
    for (const fn of listeners) fn()
  }, [])
  const list = listKey ? listKey.split('|') : []
  const got = list.map((n) => entries.get(n) ?? { status: 'loading', data: undefined, retrying: false })
  const busy = got.some((e) => e.status === 'loading' && e.retrying)
  const failed = busy || got.some((e) => e.status === 'failed')
  const data = list.length && !failed && got.every((e) => e.status === 'ready') ? stableList(listKey, got) : undefined
  return { data, failed, busy, retry }
}

export function usePipeline(name) {
  const r = usePipelineFiles([name])
  return { ...r, data: r.data ? r.data[0] : undefined }
}
