import * as THREE from 'three';

// Procedural paper pages: aged cream sheets with ruled text lines, red-pencil
// annotations on the "before" texture and quiet green ticks on the "after".

export function makeRnd(seedStart = 11) {
  let seed = seedStart;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

export function layout(rnd) {
  const L = [];
  for (let i = 0; i < 19; i++) {
    const ind = Math.floor(rnd() * 4) * 20;
    L.push({ ind, w: 50 + rnd() * (230 - ind), bad: rnd() < 0.24, t: Math.floor(rnd() * 4) });
  }
  return L;
}

const GLYPHS = ['?', 'fix', '!', 'no'];

export function makePageTexture(L, fixed, Q, aniso, rnd) {
  const c = document.createElement('canvas');
  c.width = 320 * Q;
  c.height = 440 * Q;
  const x = c.getContext('2d');
  x.scale(Q, Q);

  // aged paper: vertical warm gradient + speckle
  const g = x.createLinearGradient(0, 0, 320, 440);
  g.addColorStop(0, '#f4ecd9');
  g.addColorStop(0.55, '#efe5cd');
  g.addColorStop(1, '#e9dcbf');
  x.fillStyle = g;
  x.fillRect(0, 0, 320, 440);
  x.fillStyle = 'rgba(120,90,50,.12)';
  for (let i = 0; i < 260; i++) x.fillRect(rnd() * 320, rnd() * 440, 1.4, 1.4);

  // title bar + rule
  x.fillStyle = 'rgba(31,26,23,.72)';
  x.fillRect(24, 16, 96, 9);
  x.fillStyle = 'rgba(31,26,23,.35)';
  x.fillRect(24, 30, 280, 1.5);

  // margin rule + frame
  x.strokeStyle = 'rgba(200,50,30,.30)';
  x.lineWidth = 1;
  x.beginPath();
  x.moveTo(16, 0);
  x.lineTo(16, 440);
  x.stroke();
  x.strokeStyle = 'rgba(120,90,60,.22)';
  x.strokeRect(1, 1, 318, 438);

  let y = 52;
  L.forEach((l) => {
    // text line body: soft bar with tapered ends
    const grad = x.createLinearGradient(24 + l.ind, 0, 24 + l.ind + l.w, 0);
    grad.addColorStop(0, 'rgba(31,26,23,.52)');
    grad.addColorStop(1, 'rgba(31,26,23,.40)');
    x.fillStyle = grad;
    x.beginPath();
    x.roundRect(24 + l.ind, y, l.w, 7, 3.5);
    x.fill();

    if (l.bad) {
      if (!fixed) {
        x.fillStyle = 'rgba(200,50,30,.16)';
        x.beginPath();
        x.roundRect(20 + l.ind, y - 4, l.w + 8, 15, 4);
        x.fill();
        // wavy red underline
        x.strokeStyle = '#c8321e';
        x.lineWidth = 2;
        x.beginPath();
        x.moveTo(24 + l.ind, y + 13);
        for (let k = 0; k <= l.w; k += 8) x.lineTo(24 + l.ind + k, y + 13 + (k / 8 % 2 ? 2.5 : -0.5));
        x.stroke();
        x.font = 'bold 20px Caveat, cursive';
        x.fillStyle = '#c8321e';
        x.fillText(GLYPHS[l.t], Math.min(24 + l.ind + l.w + 10, 276), y + 6);
      } else {
        // quiet green tick at line end
        const tx = Math.min(24 + l.ind + l.w + 10, 282);
        x.strokeStyle = '#3d6b4f';
        x.lineWidth = 2.6;
        x.lineCap = 'round';
        x.beginPath();
        x.moveTo(tx, y + 4);
        x.lineTo(tx + 6, y + 10);
        x.lineTo(tx + 18, y - 4);
        x.stroke();
        x.strokeStyle = 'rgba(61,107,79,.55)';
        x.lineWidth = 1.6;
        x.beginPath();
        x.moveTo(24 + l.ind, y + 13);
        x.lineTo(24 + l.ind + l.w, y + 13);
        x.stroke();
      }
    }
    y += 21.5;
  });

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = aniso;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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

export function makeShadowTexture() {
  return makeGlowTexture('rgba(30,16,4,.55)', 'rgba(30,16,4,0)');
}
