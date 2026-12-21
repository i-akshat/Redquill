# PROJECT ADAPTER — REDQUILL

Created by following `UNIVERSAL_VISUAL_EXPERIENCE_PRODUCTION_SYSTEM` (U1–U20 + worked-example chapters). Evidence labels: OBSERVED / DOCUMENTED / INFERRED / PROPOSED / UNVERIFIED.

## 1. Project identity
- Project name: Redquill — your code, annotated (OBSERVED)
- Project type: Privacy-first, browser-only code review desk (single-page experience + working tool)
- Repository: https://github.com/i-akshat/Redquill
- Live URL: https://redquill-bz9.pages.dev (Cloudflare Pages project `redquill`)
- Owner: Akshat Verma
- Target launch: v3.1.0 released 2026-12-21; `main` continues as the living build

## 2. Purpose and audience
- Primary goal: give developers a private first read of their code — local pattern findings with severity, reasons and next steps, without any source leaving the browser.
- Primary audience: developers reviewing pasted/dropped snippets on desktop and mobile.
- User context: arrives from a shared link, opens the gate, reads the story of the desk, pastes code, annotates.
- Primary user journey: splash → gate (disc + quill, ribbon = real progress) → hero → (cards, specimen, manifesto, horizontal findings, language index) → story/heal → review desk → results → credit.
- Desired user action: paste or drop code and press Annotate; secondary: load sample, filter findings, copy/download report.
- Success criteria: review completes fully offline; every finding explains why; zero console errors; 60fps-class scroll on desktop, graceful on mobile.

## 3. Existing state (verified)
- Framework: React 19.3.1 + Vite 7.3.8; 3D: React Three Fiber 9.8.2 + three 0.182.0 + drei 10.7.9 + @react-three/postprocessing 3.2.2; motion: GSAP 3.15.1 + ScrollTrigger, Lenis 1.3.32; lottie-web (lazy chunk); wrangler (deploy only). (DOCUMENTED — package.json/lockfile)
- Package manager: npm, lockfile committed. Build: `npm run build` → `dist/`. Test: `npm test` (34 tests, node:test). Check: `npm run check`.
- Hosting: Cloudflare Pages (`wrangler pages deploy dist`); GitHub Actions: checks (ci+test+build), release (tag → zip+checksum+GitHub Release+npm publish), deploy (guarded; needs CLOUDFLARE_API_TOKEN/ACCOUNT_ID secrets).
- Routes: single page; anchors `#top`, `#specimen`, `#review`.
- Strengths: zero-upload review engine (61 rules, 13 languages, own test suite); persistent 3D world with spline camera; adaptive quality (DPR drop + PerformanceMonitor); reduced-motion path; offline PWA (SW v9).
- Known issues: see §16 QA (hero orb subtlety on light acts; GLB feather is a stylized silhouette).
- Performance concerns: initial JS 1.6 MB raw (~450 KB gzip est.); HDRI 1.7 MB fetched once then immutable-cached; 3 canvases lifetime-gated (world always, gate until entered, credit via IntersectionObserver).

## 4. Scope and preservation
### Must preserve
- Review engine behaviour and its 20 tests; all user journeys (paste/drop/upload/sample/clear/annotate/filter/jump/copy/download); offline + no-remote-request property; Akshat Verma credit lockups; installable PWA.
### May improve
- Any visual/motion/3D layer; copy tone (never facts); section composition.
### Must not change
- Engine rule semantics; privacy contract (no fetch, no analytics, connect-src 'self'); single-theme direction (no toggle reintroduction).
### Must not add
- Accounts, server, tracking, remote fonts/HDRIs at runtime, second scroll system, second post pipeline.
### Out of scope
- Audio (bible scope exclusion), backend, multi-file project analysis.

## 5. Assets and provenance
| Asset | Location | Type | Rights/license | Intended use | Status |
|---|---|---|---|---|---|
| Fraunces / Caveat / JetBrains Mono | src/assets/fonts | font (woff2, latin subset) | OFL 1.1 (self-hosted) | display/hand/mono | APPROVED |
| Inter | @fontsource/inter (bundled) | font | OFL, via npm | grotesque system | APPROVED |
| art_studio_1k.hdr | public/hdrs | HDRI 1k | CC0 Poly Haven | env lighting only (not visible bg) | APPROVED |
| quill.glb | public/models | GLB (procedural, scripts/make-glb.mjs) | original | credit + gate + world quill | APPROVED |
| scribble.json | src/assets/lottie | Lottie (hand-authored) | original | empty-desk loop | APPROVED |
| App icons | public/icons | PNG regenerated from icon.svg | original | PWA | APPROVED |

## 6. Reference register (evidence from live captures, Dec 2026)
| Reference | State inspected | Evidence | Lesson | Adaptation in Redquill | Confidence |
|---|---|---|---|---|---|
| digitalpanda.com | hero + mid | OBSERVED screenshots | mega wordmark architecture; single vivid disc; serif italic tagline; 3D diorama; corner nav | monumental RED●QUILL hero, vermilion dot, italic subline | High |
| 6g-studio.com | splash + hero | OBSERVED | hot colour-block splash; white void; floating arc gallery; live HUD | vermilion splash beat; card arc world; HUD clock/coords | High |
| phantom.land | hero/loader | OBSERVED | black void restraint; tiny marks; one hairline accent | manifesto black band; restrained acts | High |
| haoqi.design | hero/HUD | OBSERVED (text+loader) | mono labels, live clock/coords, hairline grid | HUD readout; contour+grid environment | Medium |
| lottie-portfolio.framer | hero + mid | OBSERVED | rotating circular badges; sticker shapes; giant statement type | spin badges, stickers, word-reveal manifesto | High |
| 13g.fr | hero + mid | OBSERVED | stacked mega grotesque; rotating badge; one hero object; void | type-first hero scale; badge system | High |
| landonorris.com | hero/mid/end | OBSERVED | split serif+grotesque lockup; contour environment continuity; wireframe-over-subject; signature stroke; ticket HUD | RED/quill split logo; contour layer; signature draw; wireframe history (replaced by graticule) | High |
| Xenolex (own project) | full source + live | OBSERVED | morphing particle globe; arc pulses; glyph depth; word-formation burst; --ca RGB split; horizontal pinned gallery; fake-bloom canvas; hover hotspots | particle morph shell, arcs, glyphs, burst, hgal, --ca, hover cards (see §12) | High |

## 7. Visual thesis
- Desired feeling: an editor's desk at night after the lights of the room changed — precise, quiet, then sudden colour.
- It should communicate: your code stays here; the red pen is honest and explainable.
- Visual metaphor: marks on a signal — findings as ember cracks that heal to green.
- Primary focal point: the wordmark + vermilion dot (hero), the healing disc→galaxy (story), the desk (action).
- Art-direction pillars: (1) Monumental grotesque type; (2) One signal colour, value before hue; (3) Tonal acts (paper ↔ black) as narrative; (4) Orbital precision geometry (rings, arcs, graticule); (5) Handwritten margin voice (Caveat) as the human counterpoint.
- Motion personality: slow monumental camera, elastic small UI, velocity-reactive type.
- It must never feel like: a neon template, a glass-card dashboard, a game UI, or a paper collage (pages deleted deliberately).
- Three most important visual qualities: first-frame hierarchy, tonal-act rhythm, material/light coherence between DOM and WebGL.

## 8. Colour system — "Signal on Bone & Ink"
Roles (production tokens in src/index.css :root):
- Canvas dark `#0c0c0b` / Paper light `#f4f1ea` (the two grounds; scene bg animates between them)
- Surface dark `--panel rgba(22,21,20,.78)` / light `rgba(255,255,255,.62)`
- Text primary `#f4f1ea` on ink, `#141210` on paper; secondary `#a8a29a` / `#6f6a61`
- Signal `--red #ff3d00`, deep `#c92a00`, light-act text signal `#c22600` (contrast-corrected)
- Semantic: heal/reviewed green `#34c47c` (only healed state); warning amber kept for medium severity only
- Heat (ember) exists only inside the orb/disc shaders and burst — never as UI chrome
- Contrast (computed WCAG ratios, DOCUMENTED): bone/ink 17.35:1 · mute/ink 7.73:1 · ink/paper 16.57:1 · mute/paper 4.76:1 · vermilion/ink 5.52:1 · deep vermilion/paper ≈5.2:1 · green/ink 8.70:1. UI vermilion on paper is 3.15:1 → restricted to large display text and graphics (3:1), never small text (hence the light-act deepening).
- 3D colour management: renderer sRGB output (three default in r152+), textures annotated SRGBColorSpace, HDRI env via Poly Haven file, emissive only in shader cracks/burst; bloom threshold 0.6 luminance so only disc/glow bloom (bible A8.5 selective bloom).

## 9. Typography and layout
- Display: Inter 900 (mega wordmark, headings 800 tight); Serif italic accent: Fraunces italic (subline, em accents); Hand: Caveat (margin notes, signature); Mono: JetBrains Mono (HUD, labels, code).
- Scale: fluid clamps (mega 14.5vw→224px cap; h2 5.5vw→72px; body 17px/1.65 Inter).
- Grid: hairline contour+grid environment; content max 1100px (wrap), section side padding via `--mx` margin line.
- Radii: panels 20-26px, pills 999px, cards 8-14px. Borders 1px token lines. Shadows: soft, tinted per act (light acts neutral-warm neutral).
- Responsive: hero recomposes (orb right-third → mobile aspect scale .5, camera +1.4z), stickers hidden <900px, HUD hidden <1120px, desk toolbar wraps.

## 10. Hero production spec
- Primary message: "RED●QUILL — every line, annotated."
- Main focal subject: grotesque wordmark with vermilion disc; supporting: 3D arc gallery + particle globe shell behind, GLB quill foreground-right.
- Composition: centered monumental type on warm paper; negative space top corners (HUD left-clock right); bottom instrument bar (rule count / scroll cue / zero-upload).
- Camera: world spline pose 0 (0, .35, 9.4 → look 0,.3,0), intro dolly pull 2.6 units resolves by heroIn; mouse offset bounded ±0.55.
- Opening state: gate splash (flat vermilion field, black R) → disc flight → light hero.
- Settled state: letters staggered in, disc popped, stickers floating, orb shell dim behind right third.
- Motion sequence: splash lift (0s) → gate disc dolly (1.25s) → letters stagger (0s) → disc pop (.5s) → sub/lede/bar (.55-.85s) → stickers (1s) → ann circle draws (1.25s). Scroll exit: letter-spacing loosens, stage dissolves/scales, world rotates on.
- Reduced motion: static composed hero (no intro offsets applied; disc static red sphere; stickers static).

## 11. Experience map
| Section | Purpose | Primary visual | Interaction | Transition |
|---|---|---|---|---|
| Gate | load + invite | disc + rings + GLB quill + ribbon progress | Enter button (keyboard native) | clip-circle reveal into hero |
| Hero | identity + promise | mega wordmark, arc gallery, particle globe | magnetic CTAs, mouse parallax | letters/track morph on scroll |
| Cards | capability trio | glass cards (tape) | tilt/spotlight hover | drift-in alternating |
| Specimen | proof of annotations | code card with staged marks | scroll-triggered bad-line reveal | paper→manifesto tonal cliff |
| Manifesto | thesis statement | word-by-word ink-in type on black | scrub opacity per word | morph to horizontal |
| HGal | findings at scale | pinned horizontal card rail | click card → desk+sample | pin scrub |
| Index | language choice | mono chips | click → sets desk language | spring chips |
| Story | the heal | pinned: globe morphs to galaxy, cards heal red→green, camera flies through arc | scrub (reversible) | tonal morph to black |
| Desk | the tool | editor + results dashboard | full review journey; burst on complete | focus-pull entrance |
| Marquee/Credit | closure | vermilion band; light credit with GLB emblem + signature | signature draws on scroll | back-to-top |

## 12. Scene and asset plan
- Scene graph: WorldScene(root group: disc sphere standard mat, glow sprite, metal ring, particle globe points [sphere/galaxy/orbit morph attrs], hotspot points, bezier arc lines, glyph sprite group, 7 card holders [red+green pairs], dust points) + scene-root: GLB quill group, burst points, drei Grid floor, Sparkles, Environment(HDRI), optional Bloom. GateScene: vermilion disc + metal rings + ribbon tube + GLB quill + sparkles + gradient-free CSS void. QuillScene (credit): vermilion disc + GLB quill + sparkles, IO-gated loop.
- Coordinates: Y-up, camera looks -Z, 1 unit ≈ prop scale; group scale .82 desktop / .5 mobile-ish aspect factor.
- Camera: single owner = spline pose (CAM_POS/CAM_LOOK Catmull-Rom over scroll progress) + bounded offsets (mouse ≤0.55, handheld ≤0.024, intro pull). Modes: intro/hero/drift/story/desk via progress ranges; reduced = static hero pose demand-render.
- Lighting: HDRI (art_studio, frames=1) + key/fill handled by env; gate/credit add explicit point/directional rigs. No shadow maps (contact via sprite blob + grid).
- Materials: disc standard (rough .38 metal .15 env 1.2); rings standard metal (.9/.3 env 1.5); cards basic map (unlit posters, intentional); points additive shaders; burst additive shader.
- Interactive objects: arc cards (raycast hover tooltip + click→desk sample), desk tilt, magnetic buttons, custom cursor (snap/text modes).
- Asset pipeline: GLB via scripts/make-glb.mjs (three GLTFExporter, deterministic); HDRI downloaded CC0; fonts self-hosted subsets; Lottie hand-authored JSON lazy chunk.
- LOD/tiers: High (24k points, bloom, dpr≤1.75) / Balanced (9k points mobile, no bloom, dpr≤1.5) / Degraded (PerformanceMonitor + fps guard drops dpr/points/no bloom) / Reduced (demand frameloop, hero pose) / No-WebGL (ErrorBoundary → DOM-only, all content reachable).

## 13. Motion system
- Personality: monumental camera, elastic micro-UI, velocity-reactive type.
- Tokens: --dur-micro .25s · --dur-ui .45s · --dur-reveal .9s · --dur-camera 1.2s · --dur-ambient 6s; easings: power4.out (arrivals), power3.out (UI), power2.inOut (camera paths), back.out (disc pop, overshoot only there), elastic.out (desk tilt release only).
- Ownership: GSAP owns DOM transforms + ScrollTrigger progress (single `motion` bridge object in store.js); R3F useFrame owns continuous secondary motion (spin inertia, bob, twinkle); camera position single owner = spline + bounded offsets (never pointer-driven absolute).
- Scroll: Lenis (lerp .085) is the only scroll system; ScrollTrigger.update on lenis scroll; velocity drives skew + --ca RGB split + FOV/roll in 3D.
- Reduced motion: no Lenis, no intro offsets, demand-render stills, story stacks, custom cursor/ink/glow absent, splash skipped — content and navigation fully available.

## 14. Engineering plan
- Architecture: React SPA, single page; three canvases lifetime-gated (gate unmounts after enter; credit IO-gated); shared mutable `motion` bridge (no per-frame React state); gsap.context cleanup in useMotion; ErrorBoundary per canvas (content survives WebGL failure).
- Dependencies retained: three, @react-three/fiber v9 (React 19-matched), drei, @react-three/postprocessing, gsap, lenis. Added with reasons: @fontsource/inter (grotesque system), lottie-web (lazy chunk, one animation), wrangler (deploy only).
- Rendering: WebGLRenderer antialias, alpha-gated canvases for gate/credit, opaque animated background for world; DPR caps + adaptive degrade.
- Rollback: git history per round; previous release v3.1.0 tag remains deployable.

## 15. Responsive and accessibility plan
- Targets: 1440×900, 1280×800, 1024×768 (tablet), 768×1024, 390×844, 360×800 (evidence captured at 1440 + 390 + 1024 in QA runs).
- Keyboard: skip link, focus-visible outlines, native buttons/select/textarea order preserved, gate Enter button focusable, story readable without scroll-jacking (native fraction scrub, reversible).
- Contrast: measured §8 — all body text ≥4.5:1; vermilion small text only via deepened light-act token (≈5.2:1); state never by colour alone (severity icons/text labels accompany chips).
- Reduced motion: see §13. Touch: no hover-only essentials (tooltips duplicated by HGal buttons + desk sample), targets ≥40px.

## 16. QA and acceptance (evidence captured this cycle)
- [x] Initial load (splash) / [x] Settled hero (1440 + 390) / [x] Every major section / [x] Key interactions (review flow, filters via tests + screenshots) / [x] Mobile portrait / [x] Reduced motion (emulated: gate instant-ready, no cursor/ink) / [x] Tablet 1024 hero (capture in QA pass) / [x] Effects-off hero (canvas hidden — DOM composition) / [x] Grayscale hero (filter capture)
- Acceptance gates: build+tests before every ship (34 tests, `npm run build`); production curl 200 + asset hash match after each deploy.
- Known limitations: gate feather reads graphic rather than photoreal (stylized silhouette, accepted); hero particle globe is intentionally whisper-quiet on light acts (density lives in dark acts); bundle initial JS ~1.6MB raw (three+drei+postprocessing) with HDRI 1.7MB cached immutably after first load.

## 17. Decisions and approvals
| Decision | Chosen | Reason (evidence) | Trade-off |
|---|---|---|---|
| Single theme, tonal acts | light↔dark by section, no toggle | refs alternate tones within one page (OBSERVED Lando/Panda/Phantom) | more token management |
| Vermilion signal | #ff3d00 single accent | brand name is literally red; rivals run one accent (OBSERVED) | deep variant needed for paper small-text contrast |
| Disc → arc gallery | cards + dot + GLB quill | 6G arc + Panda dot (OBSERVED) | story heal carried by cards+morph shell |
| Particle morph globe | Xenolex technique adapted | OBSERVED Xenolex source (app.js) | point budget on mobile (9k + degrade) |
| Local GLB pipeline | procedural export script | no Blender in environment; deterministic asset | feather silhouette is stylized, not sculpted |
| HDRI self-hosted | Poly Haven CC0 1k | offline + CSP 'self' preserved | 1.7MB one-time |
| Liquid glass as CSS | material language, not the WebGL lib | lib needs html2canvas sampling (cost + dynamic-content fragility, DOCUMENTED in its README) | no true refraction |

## 18. Release report (current)
- What changed: see git history (v3.0.0 React migration → v3.1.0 GLB/HDRI/Lottie → tonal-act + arc-world rebuilds → Xenolex transplant → this adapter + resilience pass).
- Preserved: review engine + all journeys + offline PWA + credit lockups.
- Build/test: 34 tests passing; production build green each ship.
- Performance: adaptive tiers (§12); measured bundle in §16.
- Accessibility: §8 contrast measured; reduced-motion path verified by emulation.
- Known limitations: §16. Remaining work: none blocking; optional Theatre.js authoring pass evaluated and declined (spline keys already give authored camera; bible A2.2 single-owner rule).
- Release approval: owner-directed iterations; tags v3.0.0 / v3.1.0 published with GitHub Releases + npm packages.
