import { Component } from 'react'

// Stands in for a part of the page that failed to load or crashed while drawing, so one broken piece cannot blank the whole app.
// The usual cause is a code file that did not download (a dropped connection, or a tab left open across a new release, whose old
// file names no longer exist). React.lazy remembers a failed download, so "try again" cannot work inside the page: the button reloads it.
// `what` names the piece in the sentence; `resetKey` changes when the reader goes to another page, which clears the failure.
export default class ErrorBoundary extends Component {
  state = { failed: false, resetKey: this.props.resetKey }

  static getDerivedStateFromError() { return { failed: true } }

  static getDerivedStateFromProps(props, state) {
    return props.resetKey !== state.resetKey ? { failed: false, resetKey: props.resetKey } : null
  }

  componentDidCatch(error) { console.error(error) }

  render() {
    if (!this.state.failed) return this.props.children
    const what = this.props.what || 'This part of the page'
    return (
      <section className="card" role="alert">
        <h2>{what} did not load</h2>
        <p className="note">
          Check your connection and reload. If it keeps happening, the site may have been updated since this tab was opened; a reload
          fetches the new version.
        </p>
        <button type="button" className="chip" onClick={() => window.location.reload()}>Reload the page</button>
      </section>
    )
  }
}
