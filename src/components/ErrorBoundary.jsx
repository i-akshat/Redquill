import { Component } from 'react';

// WebGL failure must never take the page with it (bible U10.8/U13):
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

  componentDidCatch() {
    // Intentionally silent in production; the DOM fallback carries the page.
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}
