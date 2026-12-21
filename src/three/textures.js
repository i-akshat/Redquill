import * as THREE from 'three';

// Shared procedural helpers: margin-note sprites, glow sprites, and the
// signature disc shader (hot cracked ember disc that heals red -> green).
// The old paper-page painter is gone — no sheets anywhere in the new world.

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

export const DISC_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const DISC_FRAG = /* glsl */ `
uniform float uTime;
uniform float uHeal;
uniform float uOpacity;
uniform float uLight;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}
void main() {
  vec2 c = vUv - 0.5;
  float r = length(c) * 2.0;
  vec2 p = vUv * 7.0 + vec2(uTime * 0.03, -uTime * 0.021);
  float n = fbm(p);
  float vein = 1.0 - abs(fbm(p * 1.7 + 13.1) * 2.0 - 1.0);
  float cracks = smoothstep(0.86, 0.99, vein) * (1.0 - uHeal * smoothstep(0.2, 0.9, uHeal));
  // hot ember state
  vec3 hot = mix(vec3(0.82, 0.16, 0.06), vec3(1.0, 0.42, 0.12), n);
  hot = mix(hot, vec3(1.0, 0.68, 0.26), smoothstep(0.60, 0.92, n) * 0.75);
  hot *= 1.0 - cracks * 0.7;
  hot += vec3(1.0, 0.5, 0.18) * cracks * 0.3;
  // healed state: calm deep green-teal with a soft sheen
  vec3 calm = mix(vec3(0.015, 0.13, 0.09), vec3(0.07, 0.42, 0.30), n);
  calm = mix(calm, vec3(0.15, 0.55, 0.38), smoothstep(0.66, 0.95, n) * 0.38);
  vec3 col = mix(hot, calm, uHeal);
  // molten edge light that shifts hue with the heal
  float rim = smoothstep(0.62, 1.0, r) * (1.0 - smoothstep(0.97, 1.0, r));
  col += mix(vec3(1.0, 0.42, 0.12), vec3(0.30, 0.85, 0.52), uHeal) * rim * 0.5;
  // light-act state: charcoal disc, ember veins glowing through the cracks
  vec3 lightCol = mix(vec3(0.16, 0.12, 0.13), vec3(0.05, 0.04, 0.05), n);
  lightCol += vec3(1.0, 0.30, 0.10) * cracks * 0.9;
  lightCol += vec3(0.85, 0.25, 0.08) * rim * 0.7;
  col = mix(col, lightCol, uLight);
  float alpha = (1.0 - smoothstep(0.965, 1.0, r)) * uOpacity;
  gl_FragColor = vec4(col, alpha);
}`;

export function makeDiscMaterial(shared) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uHeal: shared.uHeal,
      uOpacity: shared.uOpacity,
      uLight: shared.uLight || { value: 0 },
    },
    vertexShader: DISC_VERT,
    fragmentShader: DISC_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
