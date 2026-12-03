// One URL per tool: "#/concrete", "#/solubility", and so on, with the concrete form's inputs after a "?". A hash route needs nothing from the
// host, so it works on any static server. Pushing an entry when the tool changes is what lets the browser's Back button return to the
// previous tool; changing inputs only replaces the entry, so Back is not cluttered by every keystroke.
import { DEFAULT_DOMAIN, DOMAINS, domainBySlug } from './domains.js'

export function parseRoute(hash = typeof location === 'undefined' ? '' : location.hash) {
  const m = /^#\/([a-z0-9-]+)(?:\?(.*))?$/.exec(hash || '')
  const domain = m ? domainBySlug(m[1]) : null
  return { id: domain?.id ?? null, params: new URLSearchParams(m?.[2] ?? '') }
}

export const hashFor = (id, params) => {
  const slug = DOMAINS.find((d) => d.id === id)?.slug ?? id
  const q = params ? String(params) : ''
  return `#/${slug}${q ? `?${q}` : ''}`
}

export const initialDomain = () => parseRoute().id ?? DEFAULT_DOMAIN

// Make the address bar name the tool. `replace` keeps the history as it is (used for the first load and for input changes).
export function writeRoute(id, params, { replace = false } = {}) {
  const next = hashFor(id, params)
  if (location.hash === next) return
  history[replace ? 'replaceState' : 'pushState'](null, '', next)
}
