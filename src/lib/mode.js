import { useSyncExternalStore } from 'react'

// Lab or presentation mode, on <html data-mode="lab|present">. index.html sets it before the first paint (the saved choice, else lab).
// Both modes show the same numbers from the same runs. Presentation mode only hides the long method paragraphs (marked .lab-detail),
// folds the big tables away and makes the result and its 3D picture larger; every caveat flag stays visible.
const KEY = 'mode'

export const getMode = () => (document.documentElement.dataset.mode === 'present' ? 'present' : 'lab')

export function setMode(mode) {
  document.documentElement.dataset.mode = mode
  try {
    localStorage.setItem(KEY, mode)
  } catch {
    // Storage can be blocked (private window); the choice then lasts until reload.
  }
}

const subscribe = (notify) => {
  const watcher = new MutationObserver(notify)
  watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] })
  return () => watcher.disconnect()
}

export const useMode = () => useSyncExternalStore(subscribe, getMode, () => 'lab')
