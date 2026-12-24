// Runs the dependency-free engine off the main thread so large pastes and
// folder scans don't block the UI. The engine publishes itself on
// globalThis.RedquillReview when imported for side effects; in a worker that
// global is the worker scope. ReviewDesk falls back to the synchronous path
// when no Worker is available or the worker fails.
import './engine.js';

const review = globalThis.RedquillReview;

self.onmessage = (event) => {
  const { id, code, lang } = event.data || {};
  try {
    const result = review.review(code, lang);
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    // Engine validation errors (oversized input, non-string) surface to the
    // caller as ok:false rather than triggering a synchronous retry.
    self.postMessage({ id, ok: false, error: err && err.message ? err.message : String(err) });
  }
};
