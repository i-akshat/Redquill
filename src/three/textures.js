import * as THREE from 'three';

// Shared procedural helpers: margin-note sprites, glow sprites, and poster
// card textures for the floating arc gallery. The old disc/orb shaders and
// paper-page painter are gone — the world is cards, a dot, and a quill.

export function makeRnd(seedStart = 11) {
  let seed = seedStart;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

export const NOTE_TEXT = [
  'SQL injection',
  'weak hash',
  'logs password',
  'unchecked input',
  'off by one',
  'eval()',
  'no timeout',
  'swallowed error',
];

export function makeNoteTexture(txt, ok, aniso) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = aniso;
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData = { txt, ok };
  paintNote(t);
  return t;
}

export function paintNote(t) {
  const { txt, ok } = t.userData;
  const x = t.image.getContext('2d');
  x.clearRect(0, 0, 512, 128);
  x.font = '700 60px Caveat, cursive';
  x.textBaseline = 'middle';
  x.fillStyle = ok ? '#3d6b4f' : '#c8321e';
  x.fillText(txt, 8, 66);
  t.needsUpdate = true;
}

export function makeGlowTexture(inner = 'rgba(255,214,170,.9)', outer = 'rgba(255,214,170,0)') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Poster cards for the arc gallery: editorial finding cards with a red
// circled line (before) or a green tick (after).
export function makeCardTexture(word, ok, aniso, rnd) {
  const W = 384;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  const ink = ok ? '#24513a' : '#8f1d10';
  const accent = ok ? '#2f9e63' : '#f03a00';

  x.fillStyle = '#fbf9f4';
  x.fillRect(0, 0, W, H);
  // frame + header bar
  x.strokeStyle = 'rgba(20,18,16,.85)';
  x.lineWidth = 3;
  x.strokeRect(14, 14, W - 28, H - 28);
  x.fillStyle = '#141210';
  x.fillRect(14, 14, W - 28, 34);
  x.fillStyle = '#f4f1ea';
  x.font = '600 17px "JetBrains Mono", monospace';
  x.fillText(ok ? 'REVIEWED' : 'FINDING', 28, 38);

  // text lines
  let y = 92;
  const marked = 3;
  for (let i = 0; i < 9; i++) {
    const wLine = 180 + rnd() * 130;
    const indent = (i % 3) * 18;
    x.fillStyle = i === marked ? 'rgba(240,58,0,.14)' : 'rgba(20,18,16,.55)';
    x.fillRect(30 + indent, y - 6, wLine, 9);
    y += 30;
  }

  if (!ok) {
    // red hand-circled line (double scribble ellipse)
    x.strokeStyle = '#f03a00';
    x.lineWidth = 4;
    x.beginPath();
    x.ellipse(180, 158, 118, 26, -0.03, 0, Math.PI * 2);
    x.stroke();
    x.lineWidth = 2.4;
    x.beginPath();
    x.ellipse(184, 162, 110, 22, 0.02, 0.4, Math.PI * 1.9);
    x.stroke();
  } else {
    // green tick over the circled line
    x.strokeStyle = '#2f9e63';
    x.lineWidth = 7;
    x.lineCap = 'round';
    x.lineJoin = 'round';
    x.beginPath();
    x.moveTo(120, 160);
    x.lineTo(158, 196);
    x.lineTo(248, 118);
    x.stroke();
  }

  // handwritten verdict at the foot
  x.font = '700 40px Caveat, cursive';
  x.fillStyle = accent;
  x.fillText(ok ? 'reviewed' : word, 30, H - 42);
  x.fillStyle = ink;
  x.font = '500 13px "JetBrains Mono", monospace';
  x.fillText(ok ? 'CHECKED LOCALLY' : 'LOCAL PATTERN MATCH', 30, H - 66);

  const t = new THREE.CanvasTexture(c);
  t.anisotropy = aniso;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Engraved meridian + plated relief map for the central signal planet so it
// catches HDRI specular highlights instead of reading as a smooth sphere.
export function makePlanetReliefTexture() {
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#808080';
  x.fillRect(0, 0, W, H);
  // latitude & longitude instrument grooves
  x.strokeStyle = 'rgba(28,28,28,0.65)';
  x.lineWidth = 1.5;
  for (let i = 1; i < 12; i++) {
    const y = (i / 12) * H;
    x.beginPath();
    x.moveTo(0, y);
    x.lineTo(W, y);
    x.stroke();
  }
  for (let j = 0; j < 24; j++) {
    const lx = (j / 24) * W;
    x.beginPath();
    x.moveTo(lx, 0);
    x.lineTo(lx, H);
    x.stroke();
  }
  // plated micro-relief cells
  const rnd = makeRnd(409);
  for (let k = 0; k < 420; k++) {
    const px = rnd() * W;
    const py = rnd() * H;
    const rw = 8 + rnd() * 28;
    const rh = 4 + rnd() * 14;
    const v = Math.round(105 + rnd() * 95);
    x.fillStyle = `rgba(${v},${v},${v},0.35)`;
    x.fillRect(px, py, rw, rh);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
