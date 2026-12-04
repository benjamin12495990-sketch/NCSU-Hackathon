import { getMode, setMode, useMode } from '../lib/mode.js'
import './themetoggle.css'

// The presentation switch beside the dark-mode switch. Same look; see src/lib/mode.js for what it changes (and what it never changes).
export default function ModeToggle() {
  const present = useMode() === 'present'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={present}
      aria-label="Presentation mode"
      title="Presentation mode: same numbers, less method text, bigger result and 3D view"
      className="themetoggle"
      onClick={() => setMode(getMode() === 'present' ? 'lab' : 'present')}
    >
      <span className="themelabel">Presentation</span>
      <span className="modeshort" aria-hidden="true">Demo</span>
      <span className="track" aria-hidden="true"><i /></span>
    </button>
  )
}
