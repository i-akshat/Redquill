# HERO COMPOSITION — REDQUILL

## Primary message
Redquill — every line, annotated; local code review, your source never leaves this browser.

## Supporting message
Paste code or drop a file — Redquill marks the risky patterns and shows you where to look next.

## Primary action
"Review code" → #review

## Secondary action
"See an example" → #specimen

## Main focal subject
The RED●QUILL wordmark — monumental, centered, the "R" and "Q" separated by the accent disc (the ●), backed by the persistent 3D stage (disc orb, gyroscope rings, ink ribbon loop).

## Secondary focal subject
The vermilion disc core in the 3D stage behind the wordmark, glowing as a signal planet.

## Composition
Centered wordmark, kicker above, lede and CTAs below, stickers at depth layers, hero-bar at bottom. The 3D WorldScene canvas sits behind all DOM content in `.glwrap` (z-index 0), forming a continuous stage that does not compete with the wordmark.

## Camera / crop
Single R3F canvas behind the page; camera on Catmull-Rom spline (CAM_POS/CAM_LOOK in WorldScene.jsx), hero framing at p≈0. FOV 40, position [0, 0.35, 9.2]. One camera rig only — no second renderer.

## Negative-space zones
- Top 130px: header clearance, avoids crowding the wordmark.
- Bottom 150px: hero-bar clearance, keeps CTA reachable.
- Left/right: side margins (var(--mx)) keep the wordmark centered within a breathable column.

## Typography & placement
- Kicker: "Local code review", Caveat, rotated -2°, red, above the wordmark.
- Wordmark: RED●QUILL, Inter 900, clamp(58px–224px), letter-spacing -0.045em, bone ink, centered.
- Sub: "every line, annotated.", Fraunces italic, vermilion/ember gradient on "annotated.", with an SVG ink stroke underline.
- Lede: Inter, clamp(17px–21px), max-width 560px, centered.
- CTAs: two buttons side by side (Review code = vermilion primary; See an example = ghost).

## Palette roles
- Background: plum-black void (#0c0c0b) with radial vignette.
- Wordmark: bone ink (#f4f1ea).
- Accent disc: vermilion radial glow (#ff3d00 → #c92a00 → #8f1400).
- Stickers: bone on glass-lite panels; "hot" sticker vermilion.
- Hero-bar: mute text, vermilion count number.

## Material & lighting notes
- 3D stage: disc core lit with key + warm rim + cool fill (WorldScene lighting rig).
- Selective bloom (intensity 0.3, threshold 0.6) on disc emissive only.
- HDRI environment for ring/quill reflections.

## Opening state
Gate opens → disc scales in via `backOut`, title letters stagger in (yPercent 120 → 0, rotate 5 → 0), accent disc pops (scale 0 → 1 via back.out(2.4)), accent stroke draws in, count numbers up.

## Settled state
Wordmark readable, 3D stage stable behind, navigation available, scroll cue animates.

## Motion sequence
1. Gate disc flight completes.
2. `motion.playIntro()`: heroIn 0→1 (1.7s), letters rise, disc pops, sub/kicker/lede/actions fade up, stickers stagger, logo/hr rise, ink stroke draws.
3. Ambient: disc pulse, ring slow rotation, ember drift, pointer parallax on wordmark/stickers.

## Responsive variants
- Desktop: full composition, stickers visible, fine parallax, DPR up to 1.75.
- Tablet (≤900px): stickers hidden, reduced padding.
- Mobile (≤640px): padding-top 72px, padding-bottom 170px, hero-bar wrapped/centered, right side hidden, disc smaller, no stickers.

## Reduced-motion state
Animations reduced to .01s, transitions none, 3D renders as still frame (frameloop demand), cursor/ink field disabled, ink stroke already drawn, disc pulse frozen.

## Acceptance screenshots
- Initial load (post-gate).
- Settled hero at 1440×900, 1280×800, 1024×768, 768×1024, 390×844, 360×800.
- Hero with all motion disabled (still frame readable).
- Hero with CTA focused/hovered.
