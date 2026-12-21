# PROJECT BRIEF

## Identity
- Project name: Redquill — your code, annotated
- Project type: Private, browser-only code review desk (static site, PWA)
- Live URL: https://i-akshat.github.io/Redquill/
- Repository: https://github.com/i-akshat/Redquill
- Primary owner: Akshat Verma
- Target launch: v4.0 visual overhaul

## Purpose
- What does this experience need to achieve? Let a visitor paste code, get a local review (no server, no source off-device), and feel like they've stepped into a crafted cinematic desk rather than a generic tool.
- What should a visitor understand, feel or do? Understand Redquill is private and local; feel the precision of metallurgy + ink; run a review and see findings.
- Primary conversion or success action: Paste code → run review → read findings.
- Secondary success actions: Browse language chips, install as PWA, explore the 3D hero.

## Audience
- Primary audience: Developers, reviewers, privacy-conscious engineers.
- Their context and intent: Quick local code read, annotated findings, no upload.
- Accessibility needs: Keyboard navigation, focus visibility, contrast, reduced-motion fallback.
- Likely device and connection conditions: Desktop-first; tablet/mobile secondary; offline-capable via service worker.

## Content and structure
- Required pages: Single-page app (hero, cards, specimen, language index, story, review desk, marquee, credit, footer).
- Required sections: hero, cards, specimen, language index, story (pinned), review desk, marquee, credit, footer, opening gate.
- Required content: Code review engine (review-engine.js), language list, creator identity (Akshat Verma), manifest, icons.
- Required interactions: File drop/paste, language select, review run, hover tooltips, card click to demo, install flow.
- Existing CMS/data sources: None (static).

## Visual identity
- Existing brand guidelines: docs/ART_DIRECTION.md (plum-black / paper-and-ink).
- Existing logo and marks: Redquill "R" wordmark, signature SVG.
- Existing fonts: Inter (display/body), Fraunces (titles), Caveat (accent), JetBrains Mono (code).
- Existing colour tokens: plum-black void (#0c0c0b), bone paper (#f4f1ea), vermilion signal (#ff3d00), green (healed #34c47c), ember (#ff8a3d).
- Existing imagery / 3D / video: HDRI (art_studio_1k.hdr), quill.glb, lottie scribble, canvas textures.
- Visual elements that must be preserved: R wordmark, signature, review-engine finding model, tone-light/act-light acts, gate progressbar, ErrorBoundary wrap, no fetch/API calls.

## Constraints
- Framework and versions: React 19 + Vite 7 + React Three Fiber 9 + Three.js 0.182 + Drei + GSAP + Lenis.
- Package manager and lockfile: npm + package-lock.json.
- Hosting/deployment: Cloudflare Pages (wrangler), static dist/.
- Browser/device support: Modern browsers with WebGL; reduced-motion + static fallback.
- Performance budget: Stable 60 FPS desktop, 30–60 FPS mobile; one WebGL renderer; cap DPR.
- Accessibility target: WCAG AA contrast, keyboard operable, prefers-reduced-motion.
- Deadline: v4.0 visual overhaul.
- Dependencies that must not change: No new major framework; no fetch/API; no server functions; no font downloads from remote.

## Scope control
- Must keep: Review engine (61 rules), finding count ring, severity profile, tabs, gate progressbar, ErrorBoundary, PWA install, offline cache, all 34 tests passing.
- May improve: 3D scene richness, materials, lighting, camera choreography, motion, color system, hero composition, section transitions.
- Must not add: Remote API calls, sound/audio, user accounts, second WebGL renderer, generic glowing-card UI.
- Explicitly out of scope: Backend, multiplayer, real-time collab, audio.
- Acceptance criteria: Build passes, 34/34 tests pass, hero is a compelling still frame, reduced-motion works, mobile composition holds.
