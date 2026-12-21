# SCENE GRAPH — REDQUILL

## Scene name: WorldScene (persistent 3D stage behind the page)

## Purpose
Authored 3D instrument behind the review desk: a glowing vermilion disc (signal planet) at center, gyroscope/orbital rings, morphing particle globe (globe → galaxy → orbit), floating code glyphs, finding-card arc, dust and ember motes, sparkles. One camera rig, one renderer, no second canvas.

## Coordinate convention
- World up: +Y
- Unit convention: arbitrary world units, disc radius 1.12, ring radius 1.95, card arc radius 5.2
- Camera near/far: 0.1 / 60
- Coordinate origin: center of disc
- Parent-child ownership: group → disc/ring/globe/arcs/cards/dust/motes; quill in nested group

## Camera
- Type: PerspectiveCamera, fov 40, near 0.1, far 60
- Hero pose: position [0, 0.35, 9.2], lookAt [0, 0.3, 0]
- Path: Catmull-Rom spline CAM_POS (10 keys) / CAM_LOOK (10 keys), driven by `motion.progress` 0→1
- Modes: intro (heroIn), hero (settled), explore (scroll), reduced-motion (static pose)
- Pointer offset: bounded additive, never overrides authored path

## Background
- Color: BG_DARK #0c0c0b / BG_LIGHT #f4f1ea, lerped by tonal act
- HDRI: `hdrs/art_studio_1k.hdr` via Drei `Environment` (resolution 64, frames 1)
- Fog: none (void background)

## Root groups (in buildWorld order)
1. **disc** — SphereGeometry(1.12, 80, 60), MeshStandardMaterial, vermilion, emissive, glow sprite (additive)
2. **globe** — Points, 24k vertices (9k on mobile), ShaderMaterial morph globe→galaxy→orbit, additive blending
3. **hotspots** — Points, 16 nodes on globe surface, glow texture
4. **arcs** — LineSegments, 22 quadratic bezier curves, traveling-pulse shader
5. **glyphGroup** — Sprites, 12 code glyphs ({ }, </>, λ, etc.), depth layer, counter-orbit
6. **ring** — TorusGeometry(1.95, 0.018), metallic, instrument ring
7. **cards** — 7 PlaneGeometry(1.7, 2.27) holders in arc, red/green materials, finding cards
8. **dust** — Points, 150 motes, additive
9. **motes** — Points, 160 rising embers, shader material, vertical recycle
10. **quill** — GLB model (procedural fallback), nested group at [1.55, -0.55, 1.1]
11. **burst** — Points, 1300 checkmark particles, renderOrder 9, fired on burstSeq

## Lighting
- keyLight: DirectionalLight [-3, 4, 5], intensity 1.15, white, castShadow
- rimLight: PointLight [3, -1, 4], intensity 22, distance 18, decay 2, #ff8a3d (ember)
- fillLight: PointLight [-3, 2, -4], intensity 14, distance 16, decay 2, #34c47c (green)
- Breathing: rim ±4, fill ±3, key ±0.06 (slow, authored)

## Materials
- Disc: MeshStandardMaterial, color #ff3d00, roughness 0.3, metalness 0.2, envMapIntensity 1.4, emissive #ff3d00 (0.18)
- Ring: MeshStandardMaterial, color #ff4d1a, metalness 0.95, roughness 0.2, envMapIntensity 1.8, emissive #ff4d1a (0.1)
- Cards: MeshBasicMaterial canvas textures (red finding / green reviewed), no lighting
- Globe/arcs/motes: custom ShaderMaterial, additive blending, depthWrite false
- Glyphs: SpriteMaterial, canvas textures, additive, low opacity

## Interactive objects
- 7 finding-card arc holders (redMesh/greenMesh) — raycast hover → tooltip word
- Quill group — pointer presence (no click action)
- Disc — visual only (no interaction, preserves composition)

## Animation owners
- Camera position/lookAt: `useFrame` spline interpolation of `motion.progress`
- Group scale/position/rotation: `useFrame` (heroIn ease, pointer offset, two full turns)
- Disc scale pulse: `useFrame` (sinusoidal)
- Disc/ring colors: `useFrame` (lerp by lightK and heal)
- Card bob/rotate: `useFrame` (per-card phase)
- Glyph float: `useFrame` (per-glyph phase)
- Dust rotation: `useFrame`
- Motes vertical recycle: shader vertex (uTime)
- Arc pulse: shader fragment (uTime)
- Burst: `useFrame` (uBurst from motion.burstSeq)

## Render layers
- Default: all scene objects
- Burst: renderOrder 9 (on top)

## Post-processing
- Selective Bloom (intensity 0.3, luminanceThreshold 0.6, luminanceSmoothing 0.35, mipmapBlur, radius 0.7) via `@react-three/postprocessing` EffectComposer
- Only when `effects` prop true and not REDUCED
- Bloom affects emissive disc/ring highlights only

## Responsive variants
- Mobile (<700px): 9k globe points (vs 24k), camera +1.4 z, group scale 0.5, stickers hidden by CSS
- Degraded (low FPS): DPR 1, dust draw range halved, frameloop demand

## Fallback
- ErrorBoundary wraps canvas → renders nothing on WebGL failure, DOM fully available
- Reduced motion: frameloop demand, still frame, no ambient loops
- GLB load failure: procedural quill fallback (sphere/cylinder/cone)
