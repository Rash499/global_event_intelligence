import { Component } from "react";

/**
 * Route-level error boundary for workspace views.
 *
 * A render throw inside a view used to unmount the whole application
 * and leave a blank page (the country-selection crash). Views should
 * still fix their root causes; this boundary guarantees that any
 * unexpected failure degrades to an explained, recoverable error
 * inside the workspace instead of an empty screen. Keyed by screen in
 * App so navigating away always resets it.
 */
export default class ViewErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Keep the failure visible in diagnostics rather than swallowing it.
    console.error("Workspace view failed to render:", error, info);
  }

  render() {
    const { error } = this.state;
    if (error) {
      return (
        <main className="app app-page">
          <div className="ws-error" role="alert">
            <strong>This workspace hit an unexpected error</strong>
            <p>{error?.message || "Something went wrong while rendering this view."}</p>
            <button
              type="button"
              className="ws-button"
              onClick={() => this.setState({ error: null })}
            >
              Try again
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
