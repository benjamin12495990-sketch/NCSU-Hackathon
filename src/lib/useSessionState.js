import { useEffect, useState } from 'react'

// useState that survives a refresh (sessionStorage, so it is per tab and ends with it). A value that cannot be stored is simply not kept.
export function useSessionState(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = sessionStorage.getItem(`fd:${key}`)
      return raw === null ? initial : { ...initial, ...JSON.parse(raw) }
    } catch { return initial }
  })
  useEffect(() => {
    try { sessionStorage.setItem(`fd:${key}`, JSON.stringify(value)) } catch { /* not kept */ }
  }, [key, value])
  return [value, setValue]
}
