import { Component, type ErrorInfo, type ReactNode } from 'react'

/**
 * If a screen crashes while rendering, show this instead of a blank page.
 * Only rendering errors land here; failed saves and loads already show a toast.
 * (Error boundaries are the one React feature that still needs a class.)
 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    return (
      <div className="center">
        <div className="card error-screen" role="alert">
          <h1>Something went wrong</h1>
          <p className="muted">Reloading usually fixes it. Your logged food is safe.</p>
          <button type="button" className="primary full" onClick={() => location.reload()}>
            Reload
          </button>
          <details>
            <summary>Details</summary>
            <pre>{error.message}</pre>
          </details>
        </div>
      </div>
    )
  }
}
