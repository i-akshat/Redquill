# MOTION SPEC — REDQUILL

Motion personality: slow monumental camera moves, elastic small UI feedback, scroll-synchronized camera states, restrained ambient loops (nebula drift, ember motes, disc pulse). Every animation has intention, timing, anticipation, and a clear visual purpose.

## Animation ownership matrix

| Property | Single owner | Allowed secondary influence |
|---|---|---|
| Camera base path (WorldScene) | GSAP scroll → `motion.progress` + Catmull-Rom spline | Bounded pointer offset (mx/my) |
| DOM transforms (hero, cards, story) | GSAP ScrollTrigger | None |
| Continuous 3D secondary motion (disc pulse, ring rotation, ember drift) | R3F `useFrame` | None |
| Shader uniforms (morph, palette, fade) | `motion` store (progress, wipe, heroIn) | Timeline progress |
| Scroll position | Lenis | Observers may read it |
| UI state (gate progress, desk fade) | React state / `motion` store | Motion layer reflects it |

GSAP owns authored sequence; R3F `useFrame` owns continuous secondary motion. Never animate the same transform from two systems.

## Motion tokens (from index.css)

| Token | Value | Role |
|---|---|---|
| --dur-micro | .25s | Micro feedback (button press, hover) |
| --dur-ui | .45s | Small UI transitions |
| --dur-reveal | .9s | Content reveals |
| --dur-camera | 1.2s | Camera movement |
| --dur-ambient | 6s | Ambient loops |

## Easing guidance
- Linear: continuous shader progression (globe rotation, ember drift).
- Ease-out (power3.out/power4.out): arrivals, reveals, responsive UI (hero intro, card reveals).
- Ease-in: departures, exits (hero exit, gate closing).
- Ease-in-out (power2.inOut): camera movement, deliberate transitions (ink stroke draw).
- Back/overshoot (back.out(2.4)): small playful pop (accent disc), not every element.

## Key motion specs

### MOT-001 Hero intro
- Trigger: gate open → `motion.playIntro()`
- Start: letters yPercent 120, rotate 5; disc scale 0; sub/kicker/lede/actions opacity 0, y 24
- End: letters yPercent 0, rotate 0; disc scale 1; all fade up
- Duration: 1.7s master, staggered 0.07–0.12s
- Easing: power3.out master, power4.out letters, back.out(2.4) disc
- Reduced-motion: .01s, all static, 3D still frame

### MOT-002 Camera scroll tunnel
- Trigger: Lenis scroll → `motion.progress` 0→1
- Camera spline: CAM_POS/CAM_LOOK interpolated, two full turns across page
- Pointer offset: bounded ±0.5 x, ±0.35 y, ±0.045 roll
- FOV punch: 40 → 45 on fast scroll
- Reduced-motion: camera at hero pose, no scroll-driven movement

### MOT-003 Card reveal
- Trigger: ScrollTrigger `top 90%`
- Start: y ±70, opacity 0
- End: y 0, opacity 1, clearProps
- Duration: 1.05s, stagger 0.08s
- Easing: power3.out
- Reduced-motion: static, opacity 1

### MOT-004 Disc pulse (ambient)
- Trigger: continuous
- Box-shadow expands/contracts 44px↔72px, 110px↔160px
- Duration: 3.2s, ease-in-out infinite
- Reduced-motion: frozen at mid value

### MOT-005 Finding-count ring
- Trigger: review complete
- Stroke-dashoffset animates to count
- Duration: 1.3s, ease-out
- Reduced-motion: static final value

### MOT-006 Story wipe
- Trigger: pinned story scrub
- `motion.wipe` 0→1 drives ink→green correction and mark countdown
- Duration: scrubbed 0.65s
- Reduced-motion: static steps, no pin

### MOT-007 Burst checkmark
- Trigger: `motion.burstSeq` increment
- Particle checkmark forms from shell, 3.2s
- Reduced-motion: skipped

## Scroll behavior
- Lenis smooth scroll (lerp 0.085, wheelMultiplier 0.95).
- ScrollTrigger scrub binds `motion.progress` to camera and uniforms.
- Anchor links ride Lenis (duration 1.6, ease quart-out).
- Header hides on scroll down past 320px, solidifies past 40px.
- Tonal act (light/dark) toggles based on scroll zone mid-point.

## Interaction motion
- Pointer parallax on hero wordmark (×10) and sub (×16), stickers at data-depth.
- Button magnetic offset (--bx/--by), desk tilt (rotateX/Y), card 3D tilt (fine pointers only).
- Hover raycast on arc cards → tooltip.
- Touch: tap-to-focus, drag on desk, no hover states.

## Reduced-motion behavior
- All animations .01s, transitions none.
- 3D frameloop demand (still frame).
- Cursor and ink field hidden.
- Story unpinned, static steps.
- All content and navigation available without animation.
