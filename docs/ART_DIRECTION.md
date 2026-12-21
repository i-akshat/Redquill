# ART_DIRECTION.md — REDQUILL

Visual thesis:
"A disciplined reviewer's desk: plum-black void and warm paper, vermilion signal ink, monumental but readable typography, with a persistent 3D instrument behind the page that feels like a precision tool rather than decoration. Detailed and mysterious rather than noisy or neon-saturated."

Emotional character: Focused, private, immediate; the risk is in the margin before it ships.
Visual metaphor: Paper and ink on a desk; the 3D world is a persistent instrument (vermilion disc core, gyroscope rings, quill) behind the page.
Material vocabulary: Vermilion signal ink, warm paper, graphite/metal rings, glass-lite backdrop panels, additive glow.
Shape vocabulary: Circular disc and rings (signal), rectangular paper/editor panels (control), slender quill (annotation).
Motion vocabulary: Slow damped camera drift, scroll-scrubbed reveals, burst particle checkmark on completion, no constant orbit/shake.
Typography character: Fraunces display, Inter body, Caveat handwritten accents, JetBrains Mono code/UI.
Contrast character: High signal contrast on dark void; warm paper acts for reading zones; vermilion reserved for risk/actions.
Must not resemble: Generic sci-fi dashboard, glowing-cards-everywhere template, neon UI, constant cursor trails, a second competing renderer.

Art-direction pillars:
1. One cinematic theme only — no light mode, no theme toggle (plum-black void / warm paper).
2. Signal-on-bone-and-ink palette — vermilion for risk/actions, green for healed/reviewed; never both at equal intensity.
3. Depth through the persistent 3D world, not UI clutter — backdrop panels are subtle, the 3D instrument owns depth.
4. Restrained motion — scroll-scrubbed choreography, damped camera, reduced-motion stillness.

Colour roles (from index.css, verified):
- --bg #0c0c0b — plum-black void (primary surface)
- --paper #161514 / #f4f1ea (tone-light acts) — warm paper reading ground
- --ink #f4f1ea / #141210 — primary text
- --red #ff3d00 — vermilion signal (risk, primary CTA)
- --ember #ff8a3d — supporting warmth
- --green #34c47c — healed/reviewed only
- --pink #ff3d5e — secondary accent

3D colour roles (WorldScene.jsx):
- DISC_RED #ff3d00 — disc core (signal)
- RING_RED #ff4d1a — metallic instrument ring
- BG_DARK #0c0c0b / BG_LIGHT #f4f1ea — background act tone
- DUST_DARK/LIGHT — depth motes

Hero composition (verified, Sections.jsx Hero):
- Centered RED●QUILL wordmark, accent disc as the ●
- Kicker above, lede and CTAs below, stickers at depth layers, hero-bar at bottom
- 3D stage (WorldScene) behind via glwrap canvas

3D instrument (WorldScene.jsx, verified):
- Vermilion disc core (SphereGeometry 1.12) + additive glow sprite
- Morphing particle globe (24k points) → galaxy → orbit rings via shader
- 16 hotspot nodes + 22 traveling-pulse bezier arcs
- Floating code glyphs (depth layer)
- Metallic torus ring (1.95 radius)
- 7 finding-card arc holders (front/back materials)
- Dust motes, sparkles, grid floor
- Camera on Catmull-Rom spline (CAM_POS/CAM_LOOK), scroll-driven, pointer offset
- Selective bloom post-processing (intensity 0.3)

GateScene (verified opening):
- Cracked disc + gyroscope rings + quill, ribbon draws with loader progress
- Camera dollies into disc face on entry

QuillStage (verified credit):
- Disc + halo ring + quill GLB in a small canvas at credit section

Scope control:
- Must preserve: on-device privacy model, all 13 languages/61 checks, 34 tests, Cloudflare Pages deploy, accessibility (skip link, focus-visible, reduced motion)
- May improve: 3D lighting/material richness, hero composition strength, bundle size
- Must not change: review engine verdicts, deploy target, privacy premise
- Must not add: audio, second WebGL renderer, remote API
