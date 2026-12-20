// The review engine is a dependency-free UMD-style module that publishes
// window.RedquillReview. Import it for side effects and re-export the API.
import '../../review-engine.js';

const RedquillReview = globalThis.RedquillReview;
export default RedquillReview;
