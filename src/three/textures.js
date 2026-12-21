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
varying vec3 vNormalW;
varying vec3 vViewW;
varying vec3 vObj;
void main() {
  vObj = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewW = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

export const DISC_FRAG = /* glsl */ `
uniform float uTime;
uniform float uHeal;
uniform float uOpacity;
uniform float uLight;
varying vec3 vNormalW;
varying vec3 vViewW;
varying vec3 vObj;
float hash3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash3(i);
  float n100 = hash3(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash3(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash3(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash3(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash3(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash3(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash3(i + vec3(1.0, 1.0, 1.0));
  return mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
             mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
}
float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.55;
  for (int i = 0; i < 4; i++) { v += a * noise3(p); p *= 2.07; a *= 0.5; }
  return v;
}
void main() {
  vec3 dir = normalize(vObj);
  float ca = cos(uTime * 0.02);
  float sa = sin(uTime * 0.02);
  dir.xz = mat2(ca, -sa, sa, ca) * dir.xz;
  float cont = fbm3(dir * 2.3);
  float veinN = fbm3(dir * 4.6 + 13.1);
  float cracks = smoothstep(0.84, 0.98, 1.0 - abs(veinN * 2.0 - 1.0));
  cracks *= 1.0 - uHeal * smoothstep(0.25, 0.9, uHeal);

  vec3 N = normalize(vNormalW);
  vec3 V = normalize(vViewW);
  vec3 L = normalize(vec3(-0.55, 0.62, 0.75));
  float dif = smoothstep(-0.25, 0.95, dot(N, L));
  float ndl = max(dot(N, L), 0.0);

  // hot state: dark rock, lava glowing through the cracks (brightest unsunlit)
  vec3 hot = mix(vec3(0.10, 0.05, 0.04), vec3(0.36, 0.10, 0.04), cont);
  hot *= 0.30 + 0.85 * dif;
  hot += vec3(1.0, 0.34, 0.08) * cracks * (0.55 + 0.75 * max(dif, 0.2)) * 1.5;
  hot += vec3(1.0, 0.55, 0.15) * smoothstep(0.72, 0.95, cont) * 0.22 * dif;

  // healed state: calm teal stone with a soft specular sheen
  vec3 calm = mix(vec3(0.015, 0.13, 0.09), vec3(0.07, 0.42, 0.30), cont);
  calm *= 0.30 + 0.85 * dif;
  calm += vec3(0.55, 0.95, 0.70) * pow(max(dot(reflect(-L, N), V), 0.0), 42.0) * 0.5 * uHeal;
  calm *= 1.0 - cracks * 0.35 * (1.0 - uHeal);

  vec3 col = mix(hot, calm, uHeal);

  // light-act state: charcoal stone, ember veins in the cracks
  vec3 lightCol = mix(vec3(0.17, 0.15, 0.14), vec3(0.06, 0.05, 0.05), cont);
  lightCol *= 0.55 + 0.65 * dif;
  lightCol += vec3(0.9, 0.24, 0.05) * cracks * 0.85;
  col = mix(col, lightCol, uLight);

  // instrument graticule etched into the surface
  float latBand = pow(abs(sin(dir.y * 9.0)), 24.0);
  float lonBand = pow(abs(sin(atan(dir.z, dir.x) * 8.0)), 24.0);
  float grat = max(latBand, lonBand) * 0.09;
  col += vec3(0.85, 0.92, 1.0) * grat * (0.35 + 0.65 * uHeal) * (1.0 - uLight * 0.45);

  // fresnel rim
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  col += mix(vec3(1.0, 0.36, 0.08), vec3(0.30, 0.90, 0.55), uHeal) * fres * 0.55 * (1.0 - uLight * 0.55);

  gl_FragColor = vec4(col, uOpacity);
}`;

export const ATMOS_VERT = /* glsl */ `
varying vec3 vNormal;
void main() {
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const ATMOS_FRAG = /* glsl */ `
uniform float uHeal;
uniform float uOpacity;
uniform float uLight;
varying vec3 vNormal;
void main() {
  float intensity = pow(0.74 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.0);
  vec3 col = mix(vec3(1.0, 0.42, 0.12), vec3(0.30, 0.90, 0.55), uHeal);
  float a = clamp(intensity, 0.0, 1.0) * uOpacity * (1.0 - uLight * 0.85);
  gl_FragColor = vec4(col, a);
}`;

export function makeAtmosphereMaterial(shared) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uHeal: shared.uHeal,
      uOpacity: shared.uOpacity,
      uLight: shared.uLight || { value: 0 },
    },
    vertexShader: ATMOS_VERT,
    fragmentShader: ATMOS_FRAG,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
}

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
