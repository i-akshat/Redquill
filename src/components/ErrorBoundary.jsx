import { Component } from 'react';

// WebGL failure must never take the page with it:
// if a canvas throws (no WebGL, context loss), render nothing and keep
// every DOM interaction fully available.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    // Intentionally silent in production; the DOM fallback carries the page.
    // (Log retained for diagnosis: boundary trips must never be invisible.)
    console.error('RQBOUNDARY', error?.message || error, info?.componentStack?.slice(0, 600));
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}
