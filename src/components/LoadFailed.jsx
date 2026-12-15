// Shown when a file the page needs did not arrive because the request failed (see src/lib/usePipeline.js), as opposed to a file that
// is simply not in the export. While a new attempt runs the button is aria-disabled, not disabled, so keyboard focus stays on it.
// `inline` draws it as a block inside a card the page already has, instead of as a card of its own.
export default function LoadFailed({ what, onRetry, busy = false, inline = false, className = 'card fam-section', children }) {
  const Box = inline ? 'div' : 'section'
  return (
    <Box className={inline ? undefined : className} role="alert">
      <p className="note">
        <strong>{what} did not load.</strong> Check your connection and try again; if it keeps failing, reload the page.
      </p>
      {children}
      <button type="button" className="chip" aria-disabled={busy} onClick={busy ? undefined : onRetry}>{busy ? 'Trying again…' : 'Try again'}</button>
    </Box>
  )
}
