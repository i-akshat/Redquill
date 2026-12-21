# COLOR SYSTEM — REDQUILL

Role-based palette derived from Redquill's plum-black / paper-and-ink identity, enriched with Xenolex-inspired depth (plum void, ember nebula, vermilion signal, gold orbital accents).

```css
:root {
  /* --- Surfaces --- */
  --bg:#0c0c0b;                 /* plum-black void (primary surface) */
  --bg2:#121110;                /* slightly lifted void */
  --paper:#161514;              /* warm paper (dark act) */
  --panel:rgba(22,21,20,.78);   /* glass-lite panel */
  --deep:#070605;               /* deepest void for nebula falloff */

  /* --- Text --- */
  --ink:#f4f1ea;                /* primary text (bone) */
  --mute:#a8a29a;               /* secondary text */
  --ink-dim:#6f6a61;            /* muted on light act */

  /* --- Brand / signal --- */
  --red:#ff3d00;                /* vermilion signal (risk, primary CTA) */
  --red-deep:#c92a00;           /* deep vermilion */
  --ember:#ff8a3d;              /* supporting warmth */
  --amber:#ff9e2c;              /* orbital accent */
  --pink:#ff3d5e;               /* secondary accent */
  --gold:#c9a227;               /* orbital lattice gold (Xenolex influence) */
  --gold-deep:#8f6b10;          /* darkened gold for metalness */

  /* --- Semantic --- */
  --green:#34c47c;              /* healed / reviewed only */
  --green-soft:#7dffb0;         /* healed glow */

  /* --- Borders & focus --- */
  --line:rgba(244,241,234,.11);
  --line-strong:rgba(244,241,234,.28);
  --focus:var(--red);

  /* --- Tonal acts --- */
  /* act-light (warm paper ground) overrides: */
  /* --bg:#f4f1ea; --ink:#141210; --panel:rgba(255,255,255,.62); --red:#c22600; */
}
```

## 3D colour roles (WorldScene.jsx)

| Role | Token | Use |
|---|---|---|
| DISC_RED | #ff3d00 | disc core / signal planet |
| DISC_GREEN | #34c47c | healed state tint |
| DISC_CHARCOAL | #7a3b26 | shadowed disc side |
| RING_RED | #ff4d1a | metallic instrument ring |
| RING_GOLD | #c9a227 | orbital lattice gold accent |
| RING_LIGHT | #262019 | darkened ring in light act |
| BG_DARK | #0c0c0b | void background |
| BG_LIGHT | #f4f1ea | paper background |
| DUST_DARK | #ffa03d | ember motes (dark act) |
| DUST_LIGHT | #9a5a28 | dust (light act) |
| NEBULA_INNER | rgba(255,61,0,.06) | vermilion nebula core |
| NEBULA_OUTER | rgba(255,138,61,0) | ember falloff |
| ORBIT_GOLD | #c9a227 | orbital ring highlights |

## Colour relationship rules

1. **Dominant neutral field:** plum-black void (#0c0c0b) owns 60–70% of the frame.
2. **High-chroma accents are scarce:** vermilion (#ff3d00) reserved for risk signals, primary CTA, and disc core; gold (#c9a227) for orbital detail only.
3. **Value contrast before hue contrast:** bone ink (#f4f1ea) on plum void establishes hierarchy; hue reinforces signal.
4. **Never equal intensity:** vermilion and gold never compete at equal brightness; gold is subordinate to vermilion.
5. **No pure black/white everywhere:** tune value range — deep void is #0c0c0b not #000000; bone is #f4f1ea not #ffffff.
6. **Semantic consistency:** green (#34c47c) means healed/reviewed only, never decorative.
7. **Never colour alone for state:** pair colour with icon, text label, or pattern.
8. **Test for colour-vision deficiency:** vermilion/gold/green remain distinguishable in grayscale value structure.

## Colour in 3D

- Renderer: ACESFilmic tone mapping, exposure 1.15, SRGB output color space (already applied in App.jsx, Gate.jsx, QuillScene.jsx).
- Emissive contribution on disc and rings tuned under final camera; bloom threshold 0.6 so only brightest emissive pixels bloom.
- HDRI environment (`art_studio_1k.hdr`) provides metallic reflections on rings and quill.

## Contrast checks (WCAG AA target)

- Ink on void: #f4f1ea on #0c0c0b ≈ 16.8:1 ✓
- Mute on void: #a8a29a on #0c0c0b ≈ 7.4:1 ✓
- Vermilion on void: #ff3d00 on #0c0c0b ≈ 6.9:1 ✓
- Green on void: #34c47c on #0c0c0b ≈ 5.2:1 ✓
- Light act (inverse): ink #141210 on paper #f4f1ea ≈ 16.8:1 ✓

## Approved gradients

| Gradient | Purpose | Stops | Direction |
|---|---|---|---|
| Disc glow | Emissive halo | vermilion → ember → transparent | radial, center-biased |
| Hero vignette | Depth framing | void 78% → transparent | radial |
| Nebula field | Atmospheric depth | vermilion 6% → transparent | radial, off-center |
| Card border-box | Desk accent | red 55% → line → amber 40% | linear 135deg |
| Marquee band | Category rhythm | red-deep 72% → 45% → 72% | linear 90deg |
| Contours | Substrate texture | ink 6% → transparent | grid pattern |

## Disallowed combinations
- Pure white text on pure black (use bone on plum).
- Rainbow or multi-hue gradients without art-direction approval.
- Gold and vermilion at equal visual intensity.
- Neon cyan/magenta accents (not in palette).
