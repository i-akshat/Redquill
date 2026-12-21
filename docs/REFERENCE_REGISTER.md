# REFERENCE REGISTER — REDQUILL

Evidence labels: OBSERVED / DOCUMENTED / INFERRED / PROPOSED / UNVERIFIED.

## 3D rendering & scene foundations

| Reference | Exact page/state | Date inspected | Evidence | Relevant lesson | Adaptation | Confidence |
|---|---|---|---|---|---|---|
| Three.js | threejs.org/examples/ | 21 Dec 2026 | DOCUMENTED | Bloom, DoF, post-processing, ShaderMaterial | Selective bloom already in WorldScene; extend with nebula shader layers | High |
| React Three Fiber | r3f.docs.pmnd.rs | 21 Dec 2026 | DOCUMENTED | R3F v9 pairs with React 19; `useFrame`, refs, pointer events | Matches installed stack; keep one R3F canvas | High |
| Drei | github.com/pmndrs/drei | 21 Dec 2026 | DOCUMENTED | `Environment`, `Sparkles`, `Grid`, `useGLTF`, `Float` | Already used; keep helpers tuned to plum/vermilion palette | High |

## Shader, procedural material & visual effects

| Reference | Exact page/state | Date inspected | Evidence | Relevant lesson | Adaptation | Confidence |
|---|---|---|---|---|---|---|
| ShaderGradient | github.com/ruucm/shadergradient | 21 Dec 2026 | DOCUMENTED | Animated gradient fields, smooth colour transitions | Procedural nebula colour fields behind the disc in plum/orange/vermilion | Medium |
| Scroll Shaders | scrollshaders.com | 21 Dec 2026 | UNVERIFIED | Scroll progress as shader uniform, displacement, masked reveals | Map scroll progress to nebula density and disc emissive shift | Low |
| Liquid Glass JS | github.com/dashersw/liquid-glass-js | 21 Dec 2026 | UNVERIFIED | Refraction, rim highlights, layered glass appearance | Pure-CSS liquid glass on buttons and panels (already in index.css) | Medium |
| Three.js examples | threejs.org/examples/ | 21 Dec 2026 | DOCUMENTED | Bloom, depth of field, screen-space reflections | Selective bloom on vermilion emissive details only | High |

## Animation, choreography & scroll control

| Reference | Exact page/state | Date inspected | Evidence | Relevant lesson | Adaptation | Confidence |
|---|---|---|---|---|---|---|
| GSAP | gsap.com | 21 Dec 2026 | DOCUMENTED | Timelines, ScrollTrigger, scrub, pin, snap | Owns DOM transforms and scroll timeline; shared `motion` store bridges to R3F | High |
| Theatre.js | theatrejs.com | 21 Dec 2026 | UNVERIFIED | Visual keyframe authoring, camera paths | Prototype camera beats in Theatre.js, consolidate to GSAP + useFrame | Low |
| Lenis | lenis.dev | 21 Dec 2026 | DOCUMENTED | Smooth scroll + ScrollTrigger integration | Already in useMotion.js; keep reduced-motion native path | High |
| MotionSites | motionsites.ai | 21 Dec 2026 | UNVERIFIED | Opening sequences, scroll choreography, motion pacing | Reference for hero intro timing | Low |
| AnimMasterLib | animmasterlib.dev | 21 Dec 2026 | UNVERIFIED | Entrance/exit choreography, reusable motion primitives | Reference for reveal patterns | Low |

## Visual inspiration & immersive studios

| Reference | Exact page/state | Date inspected | Evidence | Relevant lesson | Adaptation | Confidence |
|---|---|---|---|---|---|---|
| Digital Panda | digitalpanda.com | 21 Dec 2026 | UNVERIFIED | Motion supports narrative, design+development as one system | Connect brand, motion and 3D into one authored world | Medium |
| Phantom Land | phantom.land | 21 Dec 2026 | UNVERIFIED | Spatial navigation, continuous visual identity | Not applicable — code review desk, not portfolio | Low |
| 6G Studio | 6g-studio.com | 21 Dec 2026 | UNVERIFIED | High-end studio presentation, restraint, typography | Benchmark framing and restraint | Medium |
| HAOQI | haoqi.design | 21 Dec 2026 | UNVERIFIED | Composition, type/image balance, restraint | Quality benchmark, not copyable | Medium |
| Xenolex | i-akshat.github.io/Xenolex/ | 21 Dec 2026 | UNVERIFIED | Cosmic theme, glowing planet, orbital systems, nebula, red signal | Glowing disc, orbital rings, nebula depth — adapted to plum/vermilion | Medium |

## UI & component libraries

| Reference | Exact page/state | Date inspected | Evidence | Relevant lesson | Adaptation | Confidence |
|---|---|---|---|---|---|---|
| React Bits | reactbits.dev | 21 Dec 2026 | UNVERIFIED | Text animation, cursor effects, scroll reveals | Restrained microinteractions for navigation | Low |
| Aceternity UI | ui.aceternity.com | 21 Dec 2026 | UNVERIFIED | Animated borders, highlights, hover states | Secondary UI finish only | Low |
| Skiper UI | skiper-ui.com | 21 Dec 2026 | UNVERIFIED | Section transitions, motion-led layouts | Selected transition patterns | Low |
| Vengeance UI | vengenceui.com | 21 Dec 2026 | UNVERIFIED | Experimental components, bold treatments | Borrow only elements that strengthen hierarchy | Low |
| Kokonut UI | kokonutui.com | 21 Dec 2026 | UNVERIFIED | React/Tailwind components, hero treatments | Supporting UI patterns, reworked to plum/vermilion | Low |
| Watermelon UI | ui.watermelon.sh | 21 Dec 2026 | UNVERIFIED | Interface composition, hierarchy | Source of interface patterns | Low |

## Assets

| Reference | Exact page/state | Date inspected | Evidence | Relevant lesson | Adaptation | Confidence |
|---|---|---|---|---|---|---|
| Poly Haven | polyhaven.com | 21 Dec 2026 | DOCUMENTED | HDR environment maps, surface textures | Existing `art_studio_1k.hdr` used as image-based lighting | High |

## Do-not-copy list
- Do not copy Xenolex's exact cosmic composition, planet geometry, or colour relationships.
- Do not add generic sci-fi HUD panels, neon outlines, or cursor trails.
- Do not replace Redquill's plum-black/paper-and-ink identity with a different aesthetic.
- Do not add a second WebGL renderer or background canvas.
- Do not add audio/sound design.

## Adaptation summary
Xenolex's orbital/nebula techniques (glowing central body, orbital lattice, layered nebulae, ember motes) are adapted to Redquill's vermilion signal on plum-black void: the disc becomes a glowing signal planet, the gyroscope rings become an orbital system, and nebula layers add depth without noise.
