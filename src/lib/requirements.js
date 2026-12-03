// The concrete page has two separate sets of requirements, because they do different things:
//
//   MIX constraints (humidity, freezing, wear): limits on the concrete itself (a maximum water/binder ratio, a minimum strength). They are
//   applied when "Design mixes" is pressed, so changing one marks the list made earlier as out of date.
//
//   REFERENCE filters (service temperature, humidity and wear ratings, service life, and what to rank by): filters on the table of existing
//   materials. That table is not generated, so they take effect at once and never change the generated mixes.
//
// "What are you building?" presets both sets. These starting points are our choices, not values from a standard.
export const DEFAULT_MIX = {
  humidity: { on: false, level: 1 },
  freeze: { on: false, level: 1 },
  wear: { on: false, level: 1 },
}

export const DEFAULT_REF = {
  objective: 'co2',
  humidity: { on: false, level: 1 },
  wear: { on: false, level: 1 },
  serviceTemp: { on: false, value: 200 },
  life: { on: false, years: 50 },
}

export const FIELDS = {
  general: { label: 'General (nothing switched on)', objective: 'co2', set: {} },
  civil: { label: 'Building or bridge', objective: 'co2', set: { humidity: { on: true, level: 1 }, life: { on: true, years: 50 } } },
  pavement: { label: 'Pavement or industrial floor', objective: 'co2', set: { humidity: { on: true, level: 1 }, freeze: { on: true, level: 2 }, wear: { on: true, level: 2 }, life: { on: true, years: 30 } } },
  marine: { label: 'Marine or coastal', objective: 'co2', set: { humidity: { on: true, level: 3 }, life: { on: true, years: 50 } } },
  aerospace: { label: 'Aerospace', objective: 'mass', set: { serviceTemp: { on: true, value: 150 }, humidity: { on: true, level: 1 }, life: { on: true, years: 30 } } },
  automotive: { label: 'Automotive or machinery', objective: 'mass', set: { serviceTemp: { on: true, value: 150 }, wear: { on: true, level: 2 }, life: { on: true, years: 20 } } },
  energy: { label: 'Energy or high temperature', objective: 'strength', set: { serviceTemp: { on: true, value: 800 }, life: { on: true, years: 30 } } },
  biomedical: { label: 'Biomedical or wet service', objective: 'mass', set: { humidity: { on: true, level: 2 }, wear: { on: true, level: 1 }, life: { on: true, years: 20 } } },
}

// The state a kind of work presets: { mix, ref }, each starting from everything off.
export function presetState(id) {
  const set = FIELDS[id]?.set ?? {}
  const off = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'object' ? { ...v, on: false } : v]))
  const mix = off(DEFAULT_MIX)
  const ref = off(DEFAULT_REF)
  for (const [k, v] of Object.entries(set)) {
    if (k in mix) mix[k] = { ...mix[k], ...v }
    if (k in ref) ref[k] = { ...ref[k], ...v }
  }
  ref.objective = FIELDS[id]?.objective ?? 'co2'
  return { mix, ref }
}
