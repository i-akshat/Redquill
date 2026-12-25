import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor, Sparkles, Environment, Grid, useGLTF } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette, ChromaticAberration } from '@react-three/postprocessing';
import * as THREE from 'three';
import { motion, REDUCED, clamp01 } from '../store';
import { makeRnd, makeGlowTexture, makeCardTexture, makeNoteTexture, makePlanetReliefTexture, NOTE_TEXT } from './textures';

// Persistent world: a morphing particle globe
// (globe -> galaxy -> orbit rings) wrapped around the vermilion disc core,
// city hotspots joined by traveling-pulse bezier arcs, floating code glyphs
// for depth, and an arc of finding cards. The camera rides a Catmull-Rom
// spline through act poses; scroll rotates the whole world two full turns.

const HDRI_URL = `${import.meta.env.BASE_URL}hdrs/art_studio_1k.hdr`;
const QUILL_MODEL_URL = `${import.meta.env.BASE_URL}models/quill.glb`;

function backOut(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function track(p, keys) {
  if (p <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (p <= keys[i][0]) {
      const [t0, v0] = keys[i - 1];
      const [t1, v1] = keys[i];
      let k = (p - t0) / Math.max(t1 - t0, 0.0001);
      k = k * k * (3 - 2 * k);
      return v0 + (v1 - v0) * k;
    }
  }
  return keys[keys.length - 1][1];
}

function splineVec(p, keys, out) {
  const n = keys.length;
  if (p <= keys[0][0]) return out.set(...keys[0][1]);
  if (p >= keys[n - 1][0]) return out.set(...keys[n - 1][1]);
  let i = 0;
  while (i < n - 2 && p > keys[i + 1][0]) i++;
  const p0 = keys[Math.max(0, i - 1)][1];
  const p1 = keys[i][1];
  const p2 = keys[i + 1][1];
  const p3 = keys[Math.min(n - 1, i + 2)][1];
  const t = THREE.MathUtils.clamp((p - keys[i][0]) / Math.max(keys[i + 1][0] - keys[i][0], 0.0001), 0, 1);
  const t2 = t * t;
  const t3 = t2 * t;
  for (let a = 0; a < 3; a++) {
    out.setComponent(
      a,
      0.5 * (2 * p1[a] + (-p0[a] + p2[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t3)
    );
  }
  return out;
}

const CAM_POS = [
  [0, [0, 0.35, 9.4]], [0.12, [1.6, 0.3, 8.2]], [0.24, [-1.5, 0.4, 8.8]],
  [0.32, [0, 0.5, 11]], [0.42, [1.3, 0.3, 8.4]], [0.52, [0, 0.3, 5.8]],
  [0.62, [0, 0.3, 4.4]], [0.78, [-1.8, 0.4, 7.6]], [1, [0.8, 0.4, 9.4]],
];
const CAM_LOOK = [
  [0, [0, 0.3, 0]], [0.12, [1, 0.2, 0]], [0.24, [-0.6, 0.2, 0]],
  [0.32, [0, 0.3, 0]], [0.42, [0.5, 0.2, 0]], [0.52, [0, 0.3, 0]],
  [0.62, [0, 0.3, 0]], [0.78, [-1, 0.1, 0]], [1, [0.3, 0.2, 0]],
];
const LIGHT_K = [[0, 1], [0.2, 1], [0.24, 0], [0.29, 0], [0.33, 1], [0.365, 1], [0.39, 0], [0.88, 0], [0.94, 1], [1, 1]];
const ARC_OP = [[0, 1], [0.12, 0.92], [0.24, 0.6], [0.32, 0.12], [0.42, 0.85], [0.52, 1], [0.62, 1], [0.78, 0.15], [0.9, 0.55], [1, 0.55]];

const BG_LIGHT = new THREE.Color('#f4f1ea');
const BG_DARK = new THREE.Color('#0c0c0b');
const DISC_RED = new THREE.Color('#ff3d00');
const DISC_GREEN = new THREE.Color('#34c47c');
const DISC_CHARCOAL = new THREE.Color('#7a3b26');
const RING_RED = new THREE.Color('#ff4d1a');
const RING_GREEN = new THREE.Color('#34c47c');
const RING_LIGHT = new THREE.Color('#262019');
const A_DARK = new THREE.Color('#ff8a3d');
const B_DARK = new THREE.Color('#ff3d00');
const A_LIGHT = new THREE.Color('#171310');
const B_LIGHT = new THREE.Color('#ff3d00');
const A_GREEN = new THREE.Color('#7dffb0');
const B_GREEN = new THREE.Color('#2fbf71');
const DUST_DARK = new THREE.Color('#ffa03d');
const DUST_LIGHT = new THREE.Color('#9a5a28');
// Nebula depth palette (plum/vermilion/ember adapted to Redquill signal)
const NEBULA_INNER = new THREE.Color('#ff3d00');   // vermilion core
const NEBULA_MID = new THREE.Color('#ff8a3d');     // ember mid
const NEBULA_OUTER = new THREE.Color('#7a2a1a');   // deep plum-red falloff
const ORBIT_GOLD = new THREE.Color('#c9a227');     // orbital lattice gold (subordinate)
const ORBIT_SILVER = new THREE.Color('#d9dce2');   // third-axis hairline silver ring
const STAR_COLOR = new THREE.Color('#f4f1ea');

export function QualityGuard({ onDegrade }) {
  return <PerformanceMonitor flipFlops={2} onDecline={() => onDegrade && onDegrade()} />;
}

function GltfQuill() {
  const { scene } = useGLTF(QUILL_MODEL_URL);
  const obj = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((o) => { if (o.isMesh) o.material.envMapIntensity = 1.25; });
    return c;
  }, [scene]);
  return (
    <group scale={0.55}>
      <primitive object={obj} />
    </group>
  );
}
useGLTF.preload(QUILL_MODEL_URL);

const GLOBE_VERT = /* glsl */ `
attribute vec3 aP1;
attribute vec3 aP2;
attribute float aR;
uniform float uTime, uM, uV, uPR, uSize, uFade;
uniform vec3 uA, uB;
varying vec3 vC;
varying float vA;
void main() {
  float m1 = smoothstep(aR * 0.35, aR * 0.35 + 0.65, clamp(uM, 0.0, 1.0));
  float m2 = smoothstep(aR * 0.35, aR * 0.35 + 0.65, clamp(uM - 1.0, 0.0, 1.0));
  vec3 p = mix(position, aP1, m1);
  p = mix(p, aP2, m2);
  vec3 n = normalize(p + 0.001);
  p += vec3(sin(p.y * 1.3 + uTime * 0.6), sin(p.z * 1.3 + uTime * 0.5), sin(p.x * 1.3 + uTime * 0.4)) * 0.05 * (0.25 + uM);
  p += n * sin(uTime * 0.8 + aR * 40.0 + p.y * 2.0) * 0.04 * (1.0 + uV * 8.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = 0.55 + 0.45 * sin(uTime * 2.0 + aR * 30.0);
  gl_PointSize = uSize * uPR * (1.0 + aR * 1.4) * tw * (1.0 + uV * 2.5) * (9.0 / -mv.z);
  vC = mix(uA, uB, clamp(p.y * 0.2 + 0.5 + aR * 0.25, 0.0, 1.0));
  vA = tw * uFade;
}`;
const GLOBE_FRAG = /* glsl */ `
varying vec3 vC;
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(vC * (1.0 + a), a * a * vA);
}`;
const ARC_VERT = /* glsl */ `
attribute float aT;
attribute float aO;
varying float vT;
varying float vO;
void main() {
  vT = aT; vO = aO;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const ARC_FRAG = /* glsl */ `
uniform float uTime, uFade;
uniform vec3 uA, uB;
varying float vT;
varying float vO;
void main() {
  float x = fract(vT - uTime * 0.35 - vO);
  float a = (smoothstep(0.3, 0.0, x) * 0.95 + 0.05) * uFade;
  gl_FragColor = vec4(mix(uA, uB, vT) * 1.5, a);
}`;
// refractive dispersion shell: a thin glass rim whose edge splits light into
// offset RGB bands (chromatic dispersion), so the particle field
// behind it reads as if it were being bent through the lens.
const SHELL_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  vP = position;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const SHELL_FRAG = /* glsl */ `
uniform float uTime, uFade, uHeal, uLight;
uniform vec3 uA, uB;
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
void main() {
  float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float r = pow(clamp(f + 0.06, 0.0, 1.0), 3.0);
  float g = pow(clamp(f, 0.0, 1.0), 3.5);
  float b = pow(clamp(f - 0.06, 0.0, 1.0), 4.0);
  float band = 0.55 + 0.45 * sin(vP.y * 8.0 + uTime * 0.7 + atan(vP.x, vP.z) * 3.0);
  vec3 tint = mix(vec3(1.0, 0.32, 0.06), vec3(0.32, 1.0, 0.62), uHeal);
  tint = mix(tint, vec3(0.62, 0.18, 0.06), uLight * 0.6);
  vec3 col = tint * (r * 1.05 + g * 0.6 + b * 0.4);
  // cool fringe: the blue channel bends furthest from the surface normal
  col += vec3(0.25, 0.48, 1.0) * pow(clamp(f - 0.2, 0.0, 1.0), 6.0) * 0.55;
  col += mix(uA, uB, band) * 0.04;
  float a = (pow(clamp(f, 0.0, 1.0), 3.2) * 0.9 + band * 0.05) * uFade;
  gl_FragColor = vec4(col, a);
}`;
const BURST_VERT = /* glsl */ `
attribute vec3 aFrom;
attribute vec3 aDir;
attribute float aR;
uniform float uTime, uBurst, uPR;
varying float vA;
void main() {
  float f = smoothstep(0.0, 1.0, uBurst);
  vec3 p = mix(aFrom, position, f);
  p += aDir * sin(f * 3.14159) * (1.0 - f * 0.35) * 1.1;
  p += vec3(sin(uTime * 2.0 + aR * 20.0), cos(uTime * 2.3 + aR * 17.0), sin(uTime * 1.7 + aR * 9.0)) * 0.035 * (1.0 - f * 0.8);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = 3.4 * uPR * (9.0 / -mv.z) * (1.0 + aR);
  vA = aR;
}`;
const BURST_FRAG = /* glsl */ `
uniform float uAlpha;
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(mix(vec3(1.0, 0.45, 0.10), vec3(0.25, 0.95, 0.55), vA) * 1.4, a * uAlpha);
}`;

// Nebula: multi-octave noise + domain warping, soft irregular layers,
// slow time evolution, plum/vermilion/ember colour field. Depth via scale/alpha.
const NEBULA_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const NEBULA_FRAG = /* glsl */ `
uniform float uTime;
uniform float uScale;
uniform float uOpacity;
uniform float uVel;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
varying vec2 vUv;
varying vec3 vWorldPos;

float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise2d(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  float a=hash21(i), b=hash21(i+vec2(1.0,0.0)), c=hash21(i+vec2(0.0,1.0)), d=hash21(i+vec2(1.0,1.0));
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
float fbm(vec2 p){
  float v=0.0, a=0.5; vec2 shift=vec2(100.0);
  for(int i=0;i<5;i++){
    v+=a*noise2d(p); p=p*2.0+shift; a*=0.5;
  }
  return v;
}
void main(){
  vec2 uv=vUv*uScale + vec2(0.0, uVel * 0.08);
  vec2 q=vec2(fbm(uv+vec2(0.0,0.0)), fbm(uv+vec2(5.2,1.3)));
  vec2 r=vec2(fbm(uv+4.0*q+vec2(1.7,9.2)), fbm(uv+4.0*q+vec2(8.3,2.8)));
  float n=fbm(uv+4.0*r);
  float layer=smoothstep(0.30,0.78,n);
  float warp=1.0+0.35*sin(uTime*0.08+vWorldPos.x*0.5+vWorldPos.z*0.3);
  float alpha=layer*uOpacity*warp;
  vec3 col=mix(uColorC,uColorB,layer);
  col=mix(col,uColorA,pow(layer,1.6));
  gl_FragColor=vec4(col,alpha);
}`;

// Fresnel atmosphere rim shell around the central signal disc
const FRESNEL_VERT = /* glsl */ `
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FRESNEL_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  float rim = pow(1.0 - max(dot(normalize(vWorldNormal), V), 0.0), 3.1);
  gl_FragColor = vec4(uColor * 1.45, rim * uOpacity);
}`;

// Monumental vertical light beam along the central axis
const BEAM_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const BEAM_FRAG = /* glsl */ `
uniform float uTime, uOpacity;
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  float x = abs(vUv.x - 0.5) * 2.0;
  float core = exp(-x * x * 14.0);
  float axial = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
  float shimmer = 0.88 + 0.12 * sin(uTime * 1.3 + vUv.y * 10.0);
  float a = core * axial * shimmer * uOpacity;
  gl_FragColor = vec4(uColor * 1.35, a);
}`;

function buildWorld(gl, small) {
  const aniso = Math.min(4, gl.capabilities.getMaxAnisotropy());
  const rnd = makeRnd(99);
  const group = new THREE.Group();

  const shared = {
    uTime: { value: 0 }, uM: { value: 0 }, uV: { value: 0 }, uFade: { value: 1 },
    uPR: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uA: { value: A_LIGHT.clone() }, uB: { value: B_LIGHT.clone() },
  };

  // disc core (engraved relief sphere) + polar spikes & diamond beacons + Fresnel atmosphere rim + halo glow + vertical light beam
  const reliefTex = makePlanetReliefTexture();
  const discMat = new THREE.MeshStandardMaterial({
    color: DISC_RED.clone(), roughness: 0.32, metalness: 0.34, envMapIntensity: 1.65,
    bumpMap: reliefTex, bumpScale: 0.055, roughnessMap: reliefTex,
    emissive: DISC_RED.clone(), emissiveIntensity: 0.22, transparent: true, opacity: 1,
  });
  const disc = new THREE.Mesh(new THREE.SphereGeometry(1.12, 80, 60), discMat);
  const spikeMat = new THREE.MeshStandardMaterial({ color: '#c9a227', metalness: 0.92, roughness: 0.22, envMapIntensity: 1.7 });
  const spikeGeo = new THREE.ConeGeometry(0.032, 0.26, 8);
  const topSpike = new THREE.Mesh(spikeGeo, spikeMat);
  topSpike.position.set(0, 1.24, 0);
  const botSpike = new THREE.Mesh(spikeGeo, spikeMat);
  botSpike.position.set(0, -1.24, 0);
  botSpike.rotation.x = Math.PI;
  const beaconGeo = new THREE.OctahedronGeometry(0.082, 0);
  const beaconMat = new THREE.MeshStandardMaterial({ color: '#ff5a2b', emissive: '#ff3d00', emissiveIntensity: 1.65, roughness: 0.18, metalness: 0.65 });
  const topBeacon = new THREE.Mesh(beaconGeo, beaconMat);
  topBeacon.position.set(0, 1.41, 0);
  const botBeacon = new THREE.Mesh(beaconGeo, beaconMat);
  botBeacon.position.set(0, -1.41, 0);
  disc.add(topSpike, botSpike, topBeacon, botBeacon);
  group.add(disc);
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color('#ff6a2b') }, uOpacity: { value: 0.65 } },
    vertexShader: FRESNEL_VERT, fragmentShader: FRESNEL_FRAG,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide,
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.24, 64, 48), atmoMat);
  group.add(atmo);
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uOpacity: { value: 0.22 }, uColor: { value: new THREE.Color('#ff4d1a') } },
    vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 16), beamMat);
  beam.position.z = -0.35;
  group.add(beam);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture('rgba(255,150,90,.9)', 'rgba(255,90,40,0)'),
    transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  glow.scale.set(5, 5, 1);
  group.add(glow);

  // two glass shells: inner rim hugs the core, outer rim catches the field
  const shellMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime, uFade: shared.uFade, uHeal: { value: 0 }, uLight: { value: 1 },
      uA: shared.uA, uB: shared.uB,
    },
    vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide,
  });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1.24, 64, 48), shellMat);
  group.add(shell);
  const shell2 = new THREE.Mesh(new THREE.SphereGeometry(1.78, 48, 32), shellMat);
  shell2.rotation.x = 0.4;
  group.add(shell2);

  // ---- morphing particle globe (globe -> galaxy -> orbit rings) ----
  const N = small ? 9000 : 24000;
  const P0 = new Float32Array(N * 3);
  const P1 = new Float32Array(N * 3);
  const P2 = new Float32Array(N * 3);
  const AR = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const yy = 1 - 2 * ((i + 0.5) / N);
    const rr0 = Math.sqrt(Math.max(0, 1 - yy * yy));
    const th = i * 2.399963;
    const rs = 1.9;
    P0.set([Math.cos(th) * rr0 * rs, yy * rs, Math.sin(th) * rr0 * rs], i * 3);
    const gr = Math.pow(rnd(), 0.6) * 3.6;
    const ga = gr * 1.15 + (i % 3) * 2.094 + (rnd() - 0.5) * 0.5;
    P1.set([Math.cos(ga) * gr, (rnd() - 0.5) * 0.4, Math.sin(ga) * gr], i * 3);
    const u = rnd() * Math.PI * 2;
    const v = rnd() * Math.PI * 2;
    const tr = 2.35 + rnd() * 0.5;
    const ox = (2.1 + tr * Math.cos(v)) * Math.cos(u);
    const oy = tr * Math.sin(v);
    const oz = (2.1 + tr * Math.cos(v)) * Math.sin(u);
    const tilt = 0.5;
    P2.set([ox, oy * Math.cos(tilt) - oz * Math.sin(tilt), oy * Math.sin(tilt) + oz * Math.cos(tilt)], i * 3);
    AR[i] = rnd();
  }
  const globeGeo = new THREE.BufferGeometry();
  globeGeo.setAttribute('position', new THREE.BufferAttribute(P0, 3));
  globeGeo.setAttribute('aP1', new THREE.BufferAttribute(P1, 3));
  globeGeo.setAttribute('aP2', new THREE.BufferAttribute(P2, 3));
  globeGeo.setAttribute('aR', new THREE.BufferAttribute(AR, 1));
  const globeMat = new THREE.ShaderMaterial({
    uniforms: { ...shared, uSize: { value: 3.2 } },
    vertexShader: GLOBE_VERT, fragmentShader: GLOBE_FRAG,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const globe = new THREE.Points(globeGeo, globeMat);
  globe.frustumCulled = false;
  group.add(globe);

  // faint latitude/longitude wire sphere under the point globe: structure
  // that reads through the particles and counter-rotates as the world turns
  const wireMat = new THREE.MeshBasicMaterial({ color: ORBIT_GOLD.clone(), wireframe: true, transparent: true, opacity: 0, depthWrite: false });
  const wire = new THREE.Mesh(new THREE.SphereGeometry(1.92, 28, 18), wireMat);
  wire.rotation.x = 0.22;
  group.add(wire);

  // hotspot nodes on the globe + traveling-pulse arcs between them
  const hotDirs = [];
  for (let i = 0; i < 16; i++) {
    const yy = 1 - 2 * ((i + 0.5) / 16);
    const r0 = Math.sqrt(Math.max(0, 1 - yy * yy));
    const th = i * 2.4 + 0.7;
    hotDirs.push(new THREE.Vector3(Math.cos(th) * r0, yy, Math.sin(th) * r0).multiplyScalar(1.62));
  }
  const hotGeo = new THREE.BufferGeometry();
  hotGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(hotDirs.flatMap((v) => v.toArray())), 3));
  const hotMat = new THREE.PointsMaterial({
    color: 0xff5a36, size: 0.32, transparent: true, opacity: 0.9, depthWrite: false,
    map: makeGlowTexture('rgba(255,200,150,1)', 'rgba(255,90,40,0)'),
    alphaTest: 0.01, blending: THREE.AdditiveBlending,
  });
  const hotspots = new THREE.Points(hotGeo, hotMat);
  group.add(hotspots);

  const AP = [];
  const AT = [];
  const AO = [];
  for (let n = 0; n < 22; n++) {
    const a = hotDirs[(rnd() * hotDirs.length) | 0];
    const b = hotDirs[(rnd() * hotDirs.length) | 0];
    if (a === b) continue;
    const mid = a.clone().add(b).multiplyScalar(0.5).setLength(2.0 + a.distanceTo(b) * 0.32);
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const ptsArc = curve.getPoints(36);
    const off = rnd();
    for (let j = 0; j < 36; j++) {
      [ptsArc[j], ptsArc[j + 1]].forEach((pv, e) => {
        AP.push(pv.x, pv.y, pv.z);
        AT.push((j + e) / 36);
        AO.push(off);
      });
    }
  }
  const arcGeo = new THREE.BufferGeometry();
  arcGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(AP), 3));
  arcGeo.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(AT), 1));
  arcGeo.setAttribute('aO', new THREE.BufferAttribute(new Float32Array(AO), 1));
  const arcMat = new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uFade: { value: 1 }, uA: shared.uA, uB: shared.uB },
    vertexShader: ARC_VERT, fragmentShader: ARC_FRAG,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const arcs = new THREE.LineSegments(arcGeo, arcMat);
  arcs.frustumCulled = false;
  group.add(arcs);

  // floating code glyphs (depth layer)
  const glyphGroup = new THREE.Group();
  const glyphChars = ['{ }', '</>', 'λ', '&&', '→', '✓', '!', 'ƒ(x)', '⌁', '≡', '::', '=>'];
  const glyphMats = [];
  const glyphRnd = makeRnd(7);
  glyphChars.forEach((ch, i) => {
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    const ctx = c.getContext('2d');
    ctx.font = '700 84px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(ch, 80, 84);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xff8a5c,
    });
    glyphMats.push(mat);
    const sp = new THREE.Sprite(mat);
    const near = i % 3 === 0;
    const r = near ? 4.5 + glyphRnd() * 2 : 7 + glyphRnd() * 4;
    const th = glyphRnd() * Math.PI * 2;
    const ph = Math.acos(2 * glyphRnd() - 1);
    sp.position.set(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.7, r * Math.sin(ph) * Math.sin(th) - 1);
    sp.scale.setScalar(near ? 2.1 : 1.1 + glyphRnd() * 0.9);
    sp.userData = { y: sp.position.y, p: glyphRnd() * 6 };
    glyphGroup.add(sp);
  });
  group.add(glyphGroup);

  // metallic instrument ring + orbiting satellite diamond
  const ringMat = new THREE.MeshStandardMaterial({ color: RING_RED.clone(), metalness: 0.95, roughness: 0.2, envMapIntensity: 1.8, emissive: RING_RED.clone(), emissiveIntensity: 0.1, transparent: true, opacity: 0.95 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.018, 8, 140), ringMat);
  ring.rotation.x = 1.25;
  const sat1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), beaconMat);
  sat1.position.set(1.95, 0, 0);
  ring.add(sat1);
  group.add(ring);

  // gold orbital accent ring (subordinate to the vermilion signal ring) + gold satellite
  const goldRingMat = new THREE.MeshStandardMaterial({ color: ORBIT_GOLD.clone(), metalness: 0.9, roughness: 0.25, envMapIntensity: 1.6, emissive: ORBIT_GOLD.clone(), emissiveIntensity: 0.05, transparent: true, opacity: 0.7 });
  const goldRing = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.012, 6, 120), goldRingMat);
  goldRing.rotation.x = -0.9;
  goldRing.rotation.z = 0.4;
  const sat2 = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 16), goldRingMat);
  sat2.position.set(-2.35, 0, 0);
  goldRing.add(sat2);
  group.add(goldRing);

  // silver third-axis hairline ring (completes the 3-axis gyroscope lattice)
  const silverRingMat = new THREE.MeshStandardMaterial({ color: ORBIT_SILVER.clone(), metalness: 0.95, roughness: 0.18, envMapIntensity: 1.5, transparent: true, opacity: 0.48 });
  const silverRing = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.008, 6, 128), silverRingMat);
  silverRing.rotation.y = 0.75;
  silverRing.rotation.x = 0.35;
  group.add(silverRing);

  // nebula depth shells behind the stage
  const nebula = buildNebula(shared, small);
  nebula.shells.forEach((m) => group.add(m));

  // starfield at depth
  const stars = buildStars(shared, small);
  group.add(stars.points);

  // the finding-card arc
  const cardGeo = new THREE.PlaneGeometry(1.7, 2.27);
  const NC = 7;
  const cards = [];
  const hitMeshes = [];
  for (let i = 0; i < NC; i++) {
    const a = -0.95 + (i / (NC - 1)) * 1.9;
    const R = 5.2;
    const holder = new THREE.Group();
    holder.position.set(Math.sin(a) * R, Math.cos(a) * 0.55 - 0.55, -Math.cos(a) * 1.1 - 0.4);
    holder.rotation.y = -a * 0.62;
    const word = NOTE_TEXT[i % NOTE_TEXT.length];
    const redMat = new THREE.MeshBasicMaterial({
      map: makeCardTexture(word, false, aniso, rnd), transparent: true, opacity: 1, side: THREE.FrontSide,
    });
    const greenMat = new THREE.MeshBasicMaterial({
      map: makeCardTexture(word, true, aniso, rnd), transparent: true, opacity: 0, side: THREE.FrontSide,
    });
    const redMesh = new THREE.Mesh(cardGeo, redMat);
    const greenMesh = new THREE.Mesh(cardGeo, greenMat);
    greenMesh.position.z = 0.004;
    redMesh.userData.word = word;
    greenMesh.userData.word = word;
    hitMeshes.push(redMesh, greenMesh);
    holder.add(redMesh, greenMesh);
    group.add(holder);
    cards.push({ holder, redMat, greenMat, phase: rnd() * Math.PI * 2, baseY: holder.position.y, baseRotY: holder.rotation.y, idx: i, word });
  }

  // dust motes
  const N2 = 150;
  const pg = new THREE.BufferGeometry();
  const pp = new Float32Array(N2 * 3);
  for (let i = 0; i < N2; i++) {
    pp[i * 3] = (rnd() - 0.5) * 13;
    pp[i * 3 + 1] = (rnd() - 0.5) * 6;
    pp[i * 3 + 2] = -rnd() * 5 + 1;
  }
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const dustMat = new THREE.PointsMaterial({
    color: DUST_DARK.clone(), size: 0.055, transparent: true, opacity: 0.32, depthWrite: false,
    map: makeGlowTexture('rgba(255,190,120,1)', 'rgba(255,160,60,0)'),
    alphaTest: 0.01, blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(pg, dustMat);
  group.add(dust);

  // rising ember motes — dark-act atmosphere
  const MN = 160;
  const mg = new THREE.BufferGeometry();
  const mp = new Float32Array(MN * 3);
  const mr = new Float32Array(MN);
  for (let i = 0; i < MN; i++) {
    mp[i * 3] = (rnd() - 0.5) * 12;
    mp[i * 3 + 1] = (rnd() - 0.5) * 7;
    mp[i * 3 + 2] = -rnd() * 4 - 0.5;
    mr[i] = rnd();
  }
  mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  mg.setAttribute('aR', new THREE.BufferAttribute(mr, 1));
  const moteMat = new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uFade: { value: 0 }, uPR: shared.uPR, uTint: { value: new THREE.Color('#ff8c38') } },
    vertexShader: /* glsl */ `
      attribute float aR;
      uniform float uTime, uPR;
      varying float vA;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + uTime * (0.12 + aR * 0.22), 7.0) - 3.5;
        p.x += sin(uTime * 0.4 + aR * 40.0) * 0.35;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (2.2 + aR * 3.0) * uPR * (9.0 / -mv.z);
        vA = aR;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uFade;
      uniform vec3 uTint;
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.0, d) * uFade * (0.35 + vA * 0.65);
        gl_FragColor = vec4(uTint * 1.4, a);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const motes = new THREE.Points(mg, moteMat);
  motes.frustumCulled = false;
  group.add(motes);

  // upper-right logarithmic spiral galaxy (deep cosmic depth layer)
  const galaxy = buildGalaxy(shared, small);
  group.add(galaxy.points);

  // satellite planetary cluster (foreground/midground/background depth)
  const satellites = buildSatellites(rnd);
  group.add(satellites.group);

  // far-field procedural gradient / aurora backdrop plane (scroll, pointer, and act reactive)
  const backdrop = buildBackdrop(shared);
  group.add(backdrop.mesh);

  // instanced metallic orbital shard belt (1 draw call, rich specular depth)
  const belt = buildOrbitalBelt(small);
  group.add(belt.mesh);

  // expanding GLSL shockwave pulse ring (breathes continuously, bursts on review)
  const pulseRing = buildPulseRing(shared);
  group.add(pulseRing.mesh);

  // 3 sculpted orbital prism relics (wireframe + core octahedra for 3D parallax drama)
  const relics = buildPrismRelics(rnd);
  group.add(relics.group);

  // subtle deep-space shooting comet streaks (dark acts, velocity-reactive)
  const comets = buildComets(rnd);
  group.add(comets.group);

  // fluted-glass volumetric light-ray & dithered horizon glow behind the disc
  const horizonGlow = buildHorizonGlow(shared);
  group.add(horizonGlow.mesh);

  // GLSL topographic contour wave floor (dark-act depth, velocity & heal reactive)
  const contourFloor = buildContourFloor(shared);
  group.add(contourFloor.mesh);

  // GPGPU-style curl-flow particle ribbon weaving around the disc
  const curlFlow = buildCurlFlow(shared, small);
  group.add(curlFlow.points);

  return { group, disc, discMat, reliefTex, atmo, atmoMat, beam, beamMat, ring, ringMat, goldRing, silverRing, silverRingMat, cards, hitMeshes, cardGeo, dust, dustMat, glow, globe, globeMat, shared, arcs, arcMat, hotspots, hotMat, glyphGroup, glyphMats, moteMat, nebula, stars, galaxy, satellites, backdrop, belt, pulseRing, relics, comets, horizonGlow, contourFloor, curlFlow, topBeacon, botBeacon, beaconMat, shell, shell2, shellMat, wire, wireMat };
}

function buildContourFloor(shared) {
  const geo = new THREE.PlaneGeometry(24, 16, 48, 36);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uVel: shared.uV,
      uOpacity: { value: 0.32 },
      uColorA: { value: new THREE.Color('#240d09') },
      uColorB: { value: new THREE.Color('#ff3d00') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uVel;
      varying float vElev;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float speed = 0.75 + min(uVel, 1.0) * 0.6;
        float w1 = sin(p.x * 0.7 + uTime * speed) * cos(p.y * 0.65 - uTime * 0.55);
        float w2 = sin((p.x + p.y) * 1.3 - uTime * 0.9) * 0.32;
        float elev = (w1 + w2) * 0.42;
        p.z += elev;
        vElev = elev;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform vec3 uColorA, uColorB;
      varying float vElev;
      varying vec2 vUv;
      void main() {
        float contour = smoothstep(0.055, 0.0, abs(fract(vElev * 5.0) - 0.5));
        float edge = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x)
                   * smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.8, vUv.y);
        vec3 col = mix(uColorA, uColorB, clamp(vElev * 0.8 + 0.5, 0.0, 1.0)) + uColorB * contour * 0.75;
        float a = (0.16 + contour * 0.52) * edge * uOpacity;
        gl_FragColor = vec4(col, a);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI * 0.42;
  mesh.position.set(0, -2.35, -2.5);
  mesh.frustumCulled = false;
  return { mesh, geo, mat };
}

function buildCurlFlow(shared, small) {
  const N = small ? 160 : 340;
  const pos = new Float32Array(N * 3);
  const seed = new Float32Array(N);
  const rnd = makeRnd(911);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 6;
    const r = 1.65 + rnd() * 1.9;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = (rnd() - 0.5) * 2.4;
    pos[i * 3 + 2] = Math.sin(a) * r * 0.85;
    seed[i] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uOpacity: { value: 0.55 },
      uColor: { value: new THREE.Color('#ff8a3d') },
      uPR: shared.uPR,
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime, uPR;
      varying float vA;
      void main() {
        vec3 p = position;
        float t = uTime * 0.42 + aSeed * 6.2831;
        p.x += sin(p.y * 1.4 + t) * 0.36;
        p.y += cos(p.z * 1.3 - t * 0.8) * 0.28;
        p.z += sin(p.x * 1.2 + t * 0.6) * 0.32;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (2.0 + aSeed * 2.0) * uPR * (6.5 / -mv.z);
        vA = 0.4 + 0.45 * sin(t * 1.5);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform vec3 uColor;
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.0, d) * vA * uOpacity;
        gl_FragColor = vec4(uColor * 1.35, a);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, geo, mat };
}

function buildHorizonGlow(shared) {
  const geo = new THREE.PlaneGeometry(24, 14, 1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uOpacity: { value: 0.24 },
      uColor: { value: new THREE.Color('#ff5a2b') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec2 uv = vUv - 0.5;
        float flute = 0.5 + 0.5 * sin(uv.x * 46.0 + sin(uv.y * 5.0 + uTime * 0.25) * 1.4);
        float rays = pow(flute, 2.4) * exp(-abs(uv.y) * 4.2) * exp(-abs(uv.x) * 2.2);
        float horizon = exp(-pow(uv.y * 5.5, 2.0)) * exp(-pow(uv.x * 1.8, 2.0)) * 0.65;
        float dither = (hash(gl_FragCoord.xy + fract(uTime) * 13.0) - 0.5) * 0.04;
        float a = clamp((rays * 0.58 + horizon + dither) * uOpacity, 0.0, 0.48);
        gl_FragColor = vec4(uColor * 1.35, a);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0.2, -7.8);
  mesh.frustumCulled = false;
  return { mesh, geo, mat };
}

function buildPulseRing(shared) {
  const geo = new THREE.PlaneGeometry(7.2, 7.2, 1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uShock: { value: 0 },
      uOpacity: { value: 0.36 },
      uColor: { value: new THREE.Color('#ff5a2b') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uShock, uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float t1 = fract(uTime * 0.16);
        float t2 = fract(uTime * 0.16 + 0.5);
        float r1 = smoothstep(0.035, 0.0, abs(d - t1)) * (1.0 - t1);
        float r2 = smoothstep(0.03, 0.0, abs(d - t2)) * (1.0 - t2) * 0.6;
        float shock = smoothstep(0.06, 0.0, abs(d - uShock)) * (1.0 - uShock) * 1.45;
        float a = (r1 + r2 + shock) * smoothstep(1.0, 0.85, d) * uOpacity;
        gl_FragColor = vec4(uColor * 1.5, a);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI * 0.42;
  mesh.position.z = -0.25;
  mesh.frustumCulled = false;
  return { mesh, geo, mat };
}

function buildPrismRelics(rnd) {
  const group = new THREE.Group();
  const specs = [
    { pos: [-3.4, 1.25, -1.2], scale: 0.24, speed: 0.36, color: '#ff3d00' },
    { pos: [3.2, 1.45, -1.8], scale: 0.2, speed: -0.29, color: '#c9a227' },
    { pos: [-2.6, -1.5, -0.8], scale: 0.18, speed: 0.44, color: '#d9dce2' },
  ];
  const coreGeo = new THREE.OctahedronGeometry(0.65, 0);
  const wireGeo = new THREE.EdgesGeometry(new THREE.OctahedronGeometry(1.18, 0));
  const items = specs.map((sp) => {
    const holder = new THREE.Group();
    holder.position.set(...sp.pos);
    holder.scale.setScalar(sp.scale);
    const coreMat = new THREE.MeshStandardMaterial({
      color: sp.color, metalness: 0.85, roughness: 0.18,
      emissive: sp.color, emissiveIntensity: 0.25, transparent: true, opacity: 0.88,
    });
    const wireMat = new THREE.LineBasicMaterial({ color: sp.color, transparent: true, opacity: 0.55 });
    const core = new THREE.Mesh(coreGeo, coreMat);
    const wire = new THREE.LineSegments(wireGeo, wireMat);
    holder.add(core, wire);
    group.add(holder);
    return { holder, core, wire, baseY: sp.pos[1], baseX: sp.pos[0], baseZ: sp.pos[2], phase: rnd() * Math.PI * 2, speed: sp.speed, coreMat, wireMat };
  });
  return { group, items, coreGeo, wireGeo };
}

function buildComets(rnd) {
  const group = new THREE.Group();
  const count = 4;
  const geo = new THREE.PlaneGeometry(2.6, 0.032, 1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0.45 }, uColor: { value: new THREE.Color('#ffb37a') } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity; uniform vec3 uColor; varying vec2 vUv;
      void main() {
        float trail = smoothstep(0.0, 0.92, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        float core = exp(-pow((vUv.y - 0.5) * 4.2, 2.0));
        gl_FragColor = vec4(uColor * 1.6, trail * core * uOpacity);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const items = Array.from({ length: count }, (_, i) => {
    const m = new THREE.Mesh(geo, mat);
    m.rotation.z = -0.34 - rnd() * 0.14;
    group.add(m);
    return {
      mesh: m,
      speed: 0.22 + rnd() * 0.18,
      offset: i / count + rnd() * 0.15,
      yBase: -2.2 + i * 1.55,
      z: -3.2 - rnd() * 4.5,
    };
  });
  return { group, items, geo, mat };
}

function buildOrbitalBelt(small) {
  const count = small ? 48 : 96;
  const geo = new THREE.OctahedronGeometry(1, 0);
  const mat = new THREE.MeshStandardMaterial({
    color: '#d9c3a2', metalness: 0.88, roughness: 0.26, envMapIntensity: 1.65,
    transparent: true, opacity: 0.82,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const rnd = makeRnd(719);
  const dummy = new THREE.Object3D();
  const cGold = new THREE.Color('#c9a227');
  const cObsidian = new THREE.Color('#3a322d');
  const cVermilion = new THREE.Color('#ff5a2b');
  const tmpC = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.22;
    const radius = 2.55 + rnd() * 1.15;
    const y = (rnd() - 0.5) * 0.34;
    dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    dummy.rotation.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI);
    const s = 0.018 + Math.pow(rnd(), 2.2) * 0.055;
    dummy.scale.set(s * (0.8 + rnd() * 0.6), s * (0.5 + rnd() * 0.9), s * (0.8 + rnd() * 0.5));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    const pick = rnd();
    if (pick < 0.48) tmpC.copy(cObsidian);
    else if (pick < 0.84) tmpC.copy(cGold);
    else tmpC.copy(cVermilion);
    mesh.setColorAt(i, tmpC);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.rotation.x = 0.42;
  mesh.rotation.z = -0.28;
  return { mesh, geo, mat };
}

function buildBackdrop(shared) {
  const geo = new THREE.PlaneGeometry(120, 80, 1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uScroll: { value: 0 },
      uVel: shared.uV,
      uLight: { value: 1 },
      uHeal: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uScroll, uVel, uLight, uHeal;
      uniform vec2 uMouse;
      varying vec2 vUv;
      float h21(vec2 p){p=fract(p*vec2(127.1,311.7));p+=dot(p,p+34.5);return fract(p.x*p.y);}
      float n2(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);
      }
      void main() {
        vec2 uv = vUv - 0.5;
        vec2 m = uMouse * 0.16;
        float t = uTime * 0.08 + uScroll * 1.45;
        float w1 = n2(uv * 2.4 + vec2(t, -t * 0.7) + m);
        float w2 = n2(uv * 4.2 - vec2(t * 0.6, t * 0.9) - m * 1.5);
        // scroll streaks: thin bands race along the scroll direction
        float streak = n2(vec2(uv.x * 5.0 + m.x * 2.0, uv.y * (16.0 - min(uVel, 1.0) * 7.0) - uScroll * 9.0 + t * 0.5));
        float warp = n2(uv * 3.1 + vec2(w1 * 2.2, w2 * 2.2) - vec2(t * 0.4, t * 0.3));
        float flow = smoothstep(0.2, 0.88, w1 * 0.38 + w2 * 0.28 + warp * 0.32 + smoothstep(0.6, 0.95, streak) * 0.10);
        float ribbon = smoothstep(0.08, 0.0, abs(uv.y - sin(uv.x * 3.4 + t * 1.2) * 0.16)) * 0.32;
        float radial = exp(-dot(uv - m * 0.5, uv - m * 0.5) * (2.6 - min(uVel, 1.0) * 0.5));
        vec3 darkBase = vec3(0.047, 0.047, 0.043);
        vec3 darkPlum = vec3(0.15, 0.045, 0.042);
        vec3 darkEmber = mix(vec3(0.48, 0.12, 0.03), vec3(0.09, 0.38, 0.24), uHeal * 0.82);
        vec3 darkCol = mix(darkBase, darkPlum, flow * 0.74);
        darkCol = mix(darkCol, darkEmber, flow * radial * 0.42 + ribbon * (0.45 + uHeal * 0.45));
        float horizon = exp(-abs(uv.y + 0.08) * 6.5);
        darkCol += darkEmber * horizon * 0.12 * (0.55 + 0.45 * flow);
        vec3 lightBase = vec3(0.957, 0.945, 0.918);
        vec3 lightWarm = vec3(0.91, 0.86, 0.79);
        vec3 lightCol = mix(lightBase, lightWarm, flow * 0.52 * (1.0 - radial * 0.32));
        vec3 col = mix(darkCol, lightCol, uLight);
        // sparse twinkling dust in the far field, suppressed on paper acts
        float sparkle = step(0.9975, h21(floor(vUv * vec2(360.0, 200.0)) + floor(uTime * 1.5)));
        col += vec3(1.0, 0.85, 0.7) * sparkle * 0.05 * (1.0 - uLight * 0.75);
        float alpha = mix(0.9, 0.38, uLight);
        gl_FragColor = vec4(col, alpha);
      }`,
    transparent: true, depthWrite: false, side: THREE.FrontSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0, -14.5);
  mesh.frustumCulled = false;
  return { mesh, geo, mat };
}

function buildGalaxy(shared, small) {
  const N = small ? 900 : 2200;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const rnd = makeRnd(503);
  const cCore = new THREE.Color('#ff8a3d');
  const cArm = new THREE.Color('#ff3d00');
  const cOut = new THREE.Color('#8f3d28');
  const tmp = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const r = Math.pow(rnd(), 1.35) * 3.1;
    const arm = (i % 3) * ((Math.PI * 2) / 3);
    const spin = r * 1.65;
    const scatter = (rnd() - 0.5) * (0.28 + r * 0.16);
    const a = arm + spin + scatter;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = (rnd() - 0.5) * (0.22 * (1 - r / 3.4));
    pos[i * 3 + 2] = Math.sin(a) * r;
    const k = Math.min(1, r / 2.8);
    tmp.copy(cCore).lerp(cArm, Math.min(1, k * 1.4)).lerp(cOut, Math.max(0, k - 0.45));
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.055, vertexColors: true, transparent: true, opacity: 0.62,
    depthWrite: false, blending: THREE.AdditiveBlending,
    map: makeGlowTexture('rgba(255,220,180,1)', 'rgba(255,90,40,0)'),
  });
  const points = new THREE.Points(geo, mat);
  points.position.set(4.5, 2.4, -5.6);
  points.rotation.set(0.75, -0.3, -0.45);
  return { points, geo, mat };
}

function buildSatellites(rnd) {
  const group = new THREE.Group();
  const specs = [
    { pos: [-4.6, 2.1, -3.2], r: 0.28, color: '#2b2623', metal: 0.65, rough: 0.45, ring: true, speed: 0.14 },
    { pos: [4.2, -1.9, -2.0], r: 0.36, color: '#8f2410', metal: 0.35, rough: 0.5, ring: false, speed: -0.11 },
    { pos: [-3.5, -2.2, -4.4], r: 0.21, color: '#c9a227', metal: 0.85, rough: 0.28, ring: false, speed: 0.19 },
    { pos: [2.4, 3.0, -6.2], r: 0.44, color: '#1b1918', metal: 0.5, rough: 0.65, ring: true, speed: 0.08 },
    { pos: [-5.3, 0.3, -6.8], r: 0.32, color: '#d6cfc4', metal: 0.25, rough: 0.7, ring: false, speed: -0.09 },
  ];
  const items = specs.map((sp) => {
    const holder = new THREE.Group();
    holder.position.set(...sp.pos);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(sp.r, 32, 24),
      new THREE.MeshStandardMaterial({ color: sp.color, metalness: sp.metal, roughness: sp.rough, envMapIntensity: 1.3 })
    );
    holder.add(mesh);
    if (sp.ring) {
      const rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(sp.r * 1.65, 0.008, 6, 48),
        new THREE.MeshStandardMaterial({ color: '#c9a227', metalness: 0.9, roughness: 0.25, transparent: true, opacity: 0.6 })
      );
      rMesh.rotation.x = 1.15;
      rMesh.rotation.y = (rnd() - 0.5) * 0.6;
      holder.add(rMesh);
    }
    group.add(holder);
    return { holder, mesh, basePos: new THREE.Vector3(...sp.pos), phase: rnd() * Math.PI * 2, speed: sp.speed };
  });
  return { group, items };
}

function buildBurstPoints() {
  // checkmark glyph sampled from canvas -> target points; sources on a shell
  const c = document.createElement('canvas');
  c.width = c.height = 240;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.font = '900 190px Inter, Arial, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('✓', 120, 128);
  const data = x.getImageData(0, 0, 240, 240).data;
  const sampled = [];
  for (let yy = 0; yy < 240; yy += 3) {
    for (let xx = 0; xx < 240; xx += 3) {
      if (data[(yy * 240 + xx) * 4 + 3] > 128) sampled.push([xx, yy]);
    }
  }
  const N = 1300;
  const pos = new Float32Array(N * 3);
  const from = new Float32Array(N * 3);
  const dir = new Float32Array(N * 3);
  const rr = new Float32Array(N);
  const rnd = makeRnd(31);
  for (let i = 0; i < N; i++) {
    const [px, py] = sampled[(rnd() * sampled.length) | 0] || [120, 120];
    pos.set(((px - 120) / 120) * 1.5, ((120 - py) / 120) * 1.5, 0, i * 3);
    const th = rnd() * Math.PI * 2;
    const ph = Math.acos(2 * rnd() - 1);
    const rad = 2.4 + rnd() * 1.2;
    from.set([Math.sin(ph) * Math.cos(th) * rad, Math.cos(ph) * rad, Math.sin(ph) * Math.sin(th) * rad], i * 3);
    const dx = rnd() * 2 - 1;
    const dy = rnd() * 2 - 1;
    const dz = rnd() * 2 - 1;
    const dl = Math.hypot(dx, dy, dz) || 1;
    dir.set([dx / dl, dy / dl, dz / dl], i * 3);
    rr[i] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aFrom', new THREE.BufferAttribute(from, 3));
  geo.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
  geo.setAttribute('aR', new THREE.BufferAttribute(rr, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uBurst: { value: 0 }, uAlpha: { value: 0 },
      uPR: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: BURST_VERT, fragmentShader: BURST_FRAG,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 9;
  return { points, mat, geo };
}

function buildNebula(shared, small) {
  // Three depth-separated nebula shells with different noise scales and opacity.
  const count = small ? 2 : 3;
  const shells = [];
  const rnd = makeRnd(121);
  for (let i = 0; i < count; i++) {
    const radius = 6.0 + i * 4.0;
    const geo = new THREE.PlaneGeometry(radius * 2, radius * 2, 1, 1);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: shared.uTime,
        uScale: { value: 1.6 + i * 0.5 },
        uOpacity: { value: 0.14 + i * 0.06 },
        uVel: shared.uV,
        uColorA: { value: NEBULA_INNER.clone() },
        uColorB: { value: NEBULA_MID.clone() },
        uColorC: { value: NEBULA_OUTER.clone() },
      },
      vertexShader: NEBULA_VERT, fragmentShader: NEBULA_FRAG,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.z = -4.0 - i * 3.5;
    mesh.position.y = (i % 2 === 0 ? 0.6 : -0.9);
    mesh.rotation.x = 0.35 + i * 0.25;
    mesh.rotation.z = rnd() * 0.6;
    mesh.frustumCulled = false;
    mesh.userData = { spin: 0.0015 + i * 0.0008, tilt: rnd() * 0.4 };
    shells.push(mesh);
  }
  return { shells };
}

function buildStars(shared, small) {
  const N = small ? 120 : 280;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  const size = new Float32Array(N);
  const phase = new Float32Array(N);
  const rnd = makeRnd(77);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (rnd() - 0.5) * 24;
    pos[i * 3 + 1] = (rnd() - 0.5) * 14;
    pos[i * 3 + 2] = -rnd() * 20 - 2;
    size[i] = 0.03 + rnd() * 0.095;
    phase[i] = rnd() * Math.PI * 2;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPR: shared.uPR },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime, uPR;
      varying float vA;
      varying float vP;
      void main(){
        vec3 p=position;
        p.z=mod(p.z+uTime*(0.03+aSize*60.0), 22.0)-2.0;
        vec4 mv=modelViewMatrix*vec4(p,1.0);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=aSize*uPR*(9.0/-mv.z);
        vA=0.45+aSize*1.6;
        vP=aPhase;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying float vA;
      varying float vP;
      void main(){
        float d=length(gl_PointCoord-0.5);
        if(d>0.5) discard;
        float tw=0.52+0.48*sin(uTime*1.8+vP*6.2831);
        float a=smoothstep(0.5,0.0,d)*vA*tw;
        vec3 starCol=mix(vec3(1.0,0.88,0.74),vec3(0.86,0.92,1.0),fract(vP));
        gl_FragColor=vec4(starCol*1.25,a);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, mat };
}

const _bg = new THREE.Color('#f4f1ea');
const _pos = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _look = new THREE.Vector3();
const _lookCur = new THREE.Vector3(0, 0.3, 0);
const _lookW = new THREE.Vector3();
const _tmpC = new THREE.Color();
const _tmpC2 = new THREE.Color();
// preallocated hot-path colors: allocating in useFrame caused GC hitches
const _discHot = new THREE.Color('#d93814');
const _atmoHot = new THREE.Color('#ff6a2b');
const _beamHot = new THREE.Color('#ff4d1a');
const _glowHot = new THREE.Color('#ff5a2b');
const _cometHot = new THREE.Color('#ffb37a');
const _ringHot = new THREE.Color('#4a281e');
const _dustHot = new THREE.Color('#3a352f');
const _moteDark = new THREE.Color('#ff8c38');
const _moteLight = new THREE.Color('#8a4a1c');
const _tmpScale = new THREE.Vector3();
const _ray = new THREE.Raycaster();
const _ndc = new THREE.Vector2();

export default function WorldScene({ effects = false, onCardHover = null, onCardClick = null }) {
  const caRef = useRef(null);
  const keyLightRef = useRef(null);
  const rimLightRef = useRef(null);
  const fillLightRef = useRef(null);
  const cursorLightRef = useRef(null);
  const gridGroupRef = useRef(null);
  const quillGroupRef = useRef(null);
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => { scene.background = _bg; }, [scene]);
  // Pre-compile every reachable program shortly after mount, while the gate
  // splash still covers the screen: lazily compiling on first reveal stalls
  // the main thread for 100-270ms mid-scroll as a black flash. Synchronous
  // compile only (deferred out of commit): async parallel compile leaves
  // programs pending on some GPUs and objects silently skip rendering.
  useEffect(() => {
    const id = setTimeout(() => {
      try { gl.compile(scene, camera); } catch (e) { /* warm-up only */ }
    }, 0);
    return () => clearTimeout(id);
  }, [gl, scene, camera]);
  // reduced motion renders a single still frame per act: repaint it when the
  // tonal act flips so the paper/void ground always matches the DOM section
  useEffect(() => {
    if (!REDUCED) return undefined;
    const mo = new MutationObserver(() => invalidate());
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, [invalidate]);
  const small0 = typeof window !== 'undefined' && window.innerWidth < 700;
  const world = useMemo(() => buildWorld(gl, small0), [gl, small0]);
  const burst = useMemo(() => buildBurstPoints(), []);
  const st = useRef({
    lastY: typeof window !== 'undefined' ? window.scrollY : 0,
    vel: 0, mx: 0, my: 0, mxCur: 0, myCur: 0, clientX: -999, clientY: -999, frames: 0, acc: 0, degraded: false, spin: 0, roll: 0,
    burstStart: -10, burstSeqSeen: 0, pulseStart: -10, pulseSeqSeen: 0, hoverWord: null, hoverCand: null, hoverCandN: 0, frameN: 0, zeroG: 0,
    lightCur: 1, lightZones: [],
    dragYaw: 0, dragPitch: 0, dragging: false, pointerSeen: false, overUi: false, lightBlend: 0,
  });
  const propsRef = useRef({ onCardHover, onCardClick });
  propsRef.current = { onCardHover, onCardClick };

  useEffect(() => {
    const s = st.current;
    const UI_SEL = 'a,button,textarea,select,input,label,.desk,.hcard,.paper,.code,pre,.language-chip,.credit-banner,header,footer,#rq-gate';
    const drag = { on: false, id: -1, x: 0, y: 0, sx: 0, sy: 0, moved: false };
    const clearHover = () => {
      if (!s.hoverWord) return;
      s.hoverWord = null;
      if (propsRef.current.onCardHover) propsRef.current.onCardHover(null);
    };
    const applyMove = (e) => {
      s.clientX = e.clientX;
      s.clientY = e.clientY;
      s.mx = e.clientX / window.innerWidth - 0.5;
      s.my = e.clientY / window.innerHeight - 0.5;
      s.pointerSeen = true;
      s.overUi = !!(e.target && e.target.closest && e.target.closest(UI_SEL));
      if (s.overUi) clearHover();
      if (drag.on && e.pointerId === drag.id) {
        if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) {
          drag.moved = true;
          s.dragging = true;
          document.documentElement.classList.add('rq-drag');
          clearHover();
        }
        if (drag.moved) {
          const dx = e.clientX - drag.x;
          const dy = e.clientY - drag.y;
          s.dragYaw = THREE.MathUtils.clamp(s.dragYaw + dx * 0.0034, -0.95, 0.95);
          s.dragPitch = THREE.MathUtils.clamp(s.dragPitch + dy * 0.0018, -0.42, 0.42);
        }
        drag.x = e.clientX;
        drag.y = e.clientY;
      }
    };
    // raw pointermove outruns the frame rate: coalesce to the latest event
    // per frame so closest() walks and drag math run once, not per event
    let moveEv = null;
    let moveRaf = 0;
    const onMove = (e) => {
      moveEv = e;
      if (moveRaf) return;
      moveRaf = requestAnimationFrame(() => {
        moveRaf = 0;
        if (moveEv) applyMove(moveEv);
        moveEv = null;
      });
    };
    const onDown = (e) => {
      if (e.button !== 0) return;
      const blocked = e.target.closest && e.target.closest(UI_SEL);
      if (blocked || window.scrollY >= window.innerHeight * 1.7) return;
      if (e.pointerType === 'touch') return;
      drag.on = true;
      drag.id = e.pointerId;
      drag.x = drag.sx = e.clientX;
      drag.y = drag.sy = e.clientY;
      drag.moved = false;
    };
    const onUp = (e) => {
      if (!drag.on) return;
      const wasClick = !drag.moved;
      drag.on = false;
      drag.moved = false;
      s.dragging = false;
      document.documentElement.classList.remove('rq-drag');
      if (!wasClick) return; // a drag only orbits; a stationary press is a click
      const t = e.target;
      if (t && t.closest && t.closest(UI_SEL)) return;
      if (s.hoverWord && propsRef.current.onCardClick) {
        propsRef.current.onCardClick(s.hoverWord);
        return;
      }
      if (!REDUCED) {
        // zero-g scatter: clicking the core disc or a prism relic kicks the scene
        const nx = (e.clientX / window.innerWidth) * 2 - 1;
        const ny = -(e.clientY / window.innerHeight) * 2 + 1;
        _ndc.set(nx, ny);
        _ray.setFromCamera(_ndc, camera);
        const targets = [world.disc, ...(world.relics ? world.relics.items.map((r) => r.core) : [])];
        if (_ray.intersectObjects(targets, false).length > 0) {
          s.zeroG = 1.0;
          s.spin += 1.6;
        }
      }
    };
    const onLeave = () => {
      s.pointerSeen = false;
      clearHover();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    document.addEventListener('pointerleave', onLeave);
    window.addEventListener('blur', onLeave);
    return () => {
      document.documentElement.classList.remove('rq-drag');
      cancelAnimationFrame(moveRaf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onLeave);
    };
  }, [world, camera]);

  useEffect(() => {
    return () => {
      world.group.traverse((o) => {
        if (o.geometry && o.geometry !== world.cardGeo) o.geometry.dispose();
        if (o.material) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
            if (m.map) m.map.dispose();
            m.dispose();
          });
        }
      });
      world.cardGeo.dispose();
      burst.geo.dispose();
      burst.mat.dispose();
      world.nebula.shells.forEach((sh) => {
        sh.geometry?.dispose();
        sh.material?.dispose();
      });
      world.stars.points?.geometry?.dispose();
      world.stars.mat?.dispose();
      world.galaxy?.geo?.dispose();
      world.galaxy?.mat?.dispose();
      world.backdrop?.geo?.dispose();
      world.backdrop?.mat?.dispose();
      world.belt?.geo?.dispose();
      world.belt?.mat?.dispose();
      world.pulseRing?.geo?.dispose();
      world.pulseRing?.mat?.dispose();
      world.relics?.coreGeo?.dispose();
      world.relics?.wireGeo?.dispose();
      world.relics?.items?.forEach((it) => { it.coreMat?.dispose(); it.wireMat?.dispose(); });
      world.comets?.geo?.dispose();
      world.comets?.mat?.dispose();
      world.horizonGlow?.geo?.dispose();
      world.horizonGlow?.mat?.dispose();
      world.contourFloor?.geo?.dispose();
      world.contourFloor?.mat?.dispose();
      world.curlFlow?.geo?.dispose();
      world.curlFlow?.mat?.dispose();
      world.reliefTex?.dispose();
    };
  }, [world, burst]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt || 1 / 60, 0.05);
    const t = state.clock.elapsedTime;
    const s = st.current;
    const w = world;

    const y = window.scrollY;
    s.vel += (y - s.lastY - s.vel) * 0.14;
    s.lastY = y;

    if (!REDUCED && !s.degraded) {
      s.acc += rawDt * 1000;
      s.frames++;
      if (s.frames === 120 && s.acc / 120 > 26) {
        s.degraded = true;
        gl.setPixelRatio(1);
        w.dust.geometry.setDrawRange(0, 75);
      }
    }

    const p = REDUCED ? 0 : motion.progress;
    const hi = REDUCED ? 1 : motion.heroIn;
    const heal = REDUCED ? 0 : clamp01(motion.wipe + Math.max(0, motion.deskMood || 0) * (1 - motion.deskFade));
    const small = state.size.width < 700;
    // one source of truth for tonal acts: the DOM-measured body class, so the
    // canvas ground and the paper CSS can never disagree after layout shifts
    const lightTarget = document.body.classList.contains('act-light') ? 1 : 0;
    s.lightCur += (lightTarget - s.lightCur) * (1 - Math.exp(-5.5 * dt));
    if (REDUCED) s.lightCur = lightTarget;
    const lightK = s.lightCur;
    const deskFade = clamp01(motion.deskFade ?? 1);
    const env = REDUCED ? (lightTarget ? 0.3 : 0.12) : track(p, ARC_OP) * (0.35 + 0.65 * clamp01(hi)) * deskFade;
    _bg.lerpColors(BG_DARK, BG_LIGHT, lightK);

    // morph: globe (hero..index) -> galaxy (story) -> orbit (desk)
    const morph = heal * 2;
    w.shared.uTime.value = t;
    w.shared.uM.value = morph;
    w.globeMat.uniforms.uSize.value = 3.2 + heal * 0.9;
    w.shared.uV.value = Math.min(Math.abs(s.vel) / 40, 1);
    w.shared.uFade.value = env;
    // palette uniforms: ink/vermilion on paper, ember/vermilion on black, greens when healed
    _tmpC.lerpColors(A_LIGHT, A_DARK, 1 - lightK).lerp(A_GREEN, heal * (1 - lightK));
    _tmpC2.lerpColors(B_LIGHT, B_DARK, 1 - lightK).lerp(B_GREEN, heal * (1 - lightK));
    w.shared.uA.value.copy(_tmpC);
    w.shared.uB.value.copy(_tmpC2);
    // additive light is invisible on warm paper: switch the luminous layers to
    // normal blending with ink/vermilion pigments whenever the act is light
    const wantLightBlend = lightK > 0.55 ? 1 : 0;
    if (wantLightBlend !== s.lightBlend) {
      s.lightBlend = wantLightBlend;
      const blend = wantLightBlend ? THREE.NormalBlending : THREE.AdditiveBlending;
      // blending is render state, not a shader define for transparent layers:
      // flip it in place without forcing a mid-scroll program recompile
      [w.globeMat, w.arcMat, w.shellMat, w.moteMat, ...w.glyphMats].forEach((m) => { m.blending = blend; });
    }
    w.arcMat.uniforms.uFade.value = env * (1 - clamp01((morph - 0.5) / 0.6));
    w.hotMat.opacity = 0.85 * env * (1 - clamp01((morph - 0.3) / 0.5));

    // review burst: particle checkmark forms in front of the desk act
    const seq = motion.burstSeq || 0;
    if (seq !== s.burstSeqSeen) {
      s.burstSeqSeen = seq;
      s.burstStart = t;
    }
    const pSeq = motion.pulseSeq || 0;
    if (pSeq !== s.pulseSeqSeen) {
      s.pulseSeqSeen = pSeq;
      s.pulseStart = t;
    }
    const bk = (t - s.burstStart) / 3.2;
    if (bk >= 0 && bk < 1) {
      burst.mat.uniforms.uTime.value = t;
      burst.mat.uniforms.uBurst.value = bk;
      burst.mat.uniforms.uAlpha.value = clamp01(bk / 0.12) * (1 - clamp01((bk - 0.78) / 0.22));
    } else {
      burst.mat.uniforms.uAlpha.value = 0;
    }

    // hover raycast against arc cards (throttled, suppressed over DOM UI/desk;
    // the cards belong to the hero arc)
    s.frameN++;
    const heroZone = window.scrollY < window.innerHeight * 0.95;
    if (!REDUCED && propsRef.current.onCardHover && s.frameN % 4 === 0) {
      let word = null;
      const canHit = heroZone && s.pointerSeen && !s.overUi && !s.dragging
        && motion.deskFade >= 0.5 && env >= 0.35 && s.clientX >= 0 && s.clientY >= 0;
      if (canHit) {
        const hitEl = document.elementFromPoint(s.clientX, s.clientY);
        const blocked = hitEl && hitEl.closest && hitEl.closest('a,button,textarea,input,select,.desk,.card,.paper,.hcard,.language-chip,.credit-banner,header,footer,#rq-gate');
        if (!blocked) {
          _ndc.set(s.mx * 2, -s.my * 2);
          _ray.setFromCamera(_ndc, camera);
          const hits = _ray.intersectObjects(w.hitMeshes, false);
          word = hits.length ? (hits[0].object.userData.word || null) : null;
        }
      }
      if (word !== s.hoverWord) {
        if (!word) {
          // exits commit immediately (UI block, leaving the zone, fast rolls)
          s.hoverWord = null;
          s.hoverCand = null;
          s.hoverCandN = 0;
          propsRef.current.onCardHover(null);
        } else if (word === s.hoverCand) {
          // hysteresis: a new card must win two consecutive checks before it
          // commits, so raycast flicker along card edges can't flap the
          // tooltip, the cursor tag, or re-render the app at edge-crossing rate
          s.hoverCandN += 1;
          if (s.hoverCandN >= 2) {
            s.hoverWord = word;
            s.hoverCand = null;
            s.hoverCandN = 0;
            propsRef.current.onCardHover(word);
          }
        } else {
          s.hoverCand = word;
          s.hoverCandN = 1;
        }
      } else {
        s.hoverCand = null;
        s.hoverCandN = 0;
      }
    } else if (!heroZone && s.hoverWord) {
      s.hoverWord = null;
      if (propsRef.current.onCardHover) propsRef.current.onCardHover(null);
    }

    // camera on spline + silk Steadicam damping + handheld life + press-drag orbit
    const pLerp = 1 - Math.exp(-6.5 * dt);
    s.mxCur += (s.mx - s.mxCur) * pLerp;
    s.myCur += (s.my - s.myCur) * pLerp;
    splineVec(p, CAM_POS, _pos);
    splineVec(p, CAM_LOOK, _look);
    if (!s.dragging) {
      s.dragYaw *= Math.pow(0.02, dt);
      s.dragPitch *= Math.pow(0.02, dt);
    }
    const yaw = REDUCED ? 0 : s.dragYaw;
    const pitch = REDUCED ? 0 : s.dragPitch;
    const introPull = (1 - clamp01(hi)) * 2.6;
    const hx = REDUCED ? 0 : Math.sin(t * 1.7) * 0.028 + Math.sin(t * 2.9) * 0.012 + Math.sin(t * 0.43) * 0.02;
    const hy = REDUCED ? 0 : Math.cos(t * 1.3) * 0.022 + Math.sin(t * 3.7) * 0.01 + Math.cos(t * 0.31) * 0.016;
    _camGoal.set(
      _pos.x + s.mxCur * 0.55 + hx,
      _pos.y - s.myCur * 0.38 + hy,
      _pos.z + introPull + (small ? 1.4 : 0) - (1 - deskFade) * 0.55
    );
    const ox = _camGoal.x - _look.x;
    const oz = _camGoal.z - _look.z;
    const ca = Math.cos(yaw);
    const sa = Math.sin(yaw);
    _camGoal.x = _look.x + ox * ca + oz * sa;
    _camGoal.z = _look.z - ox * sa + oz * ca;
    _camGoal.y += pitch * 1.7;
    camera.position.lerp(_camGoal, 1 - Math.exp(-5.5 * dt));
    _lookW.set(_look.x + hx * 0.35, _look.y + hy * 0.35, _look.z);
    _lookCur.lerp(_lookW, 1 - Math.exp(-4.5 * dt));
    camera.lookAt(_lookCur);
    const rollT = THREE.MathUtils.clamp(s.vel * 0.0009, -0.06, 0.06);
    s.roll += (rollT - s.roll) * (1 - Math.exp(-4 * dt));
    camera.rotation.z += s.roll * 0.5 + yaw * 0.06;
    const fovT = 40 + Math.min(Math.abs(s.vel) * 0.06, 6) + (REDUCED ? 0 : Math.sin(t * 0.5) * 0.35) - (1 - deskFade) * 2.5;
    if (Math.abs(camera.fov - fovT) > 0.02) {
      camera.fov += (fovT - camera.fov) * (1 - Math.exp(-6 * dt));
      camera.updateProjectionMatrix();
    }

    s.spin += dt * Math.min(Math.abs(s.vel) * 0.012, 2.4);
    s.spin *= Math.pow(0.4, dt);

    const ease = backOut(clamp01(hi));
    const gScale = Math.max(ease, 0.0001) * (small ? 0.5 : 0.82);
    w.group.scale.set(gScale, gScale, gScale);
    w.group.position.set(s.mxCur * 0.35, 0.35 - s.myCur * 0.25 + Math.sin(t * 0.4) * 0.06, 0);
    // two full turns across the page + spin inertia
    w.group.rotation.y = p * Math.PI * 4 + s.mxCur * 0.22 + s.spin * 0.55;

    const pulse = 1 + Math.sin(t * 1.25) * 0.035;
    w.disc.scale.set(pulse, pulse, pulse);
    w.disc.rotation.y = t * 0.045;
    w.atmo.scale.set(pulse, pulse, pulse);
    _tmpC.lerpColors(DISC_RED, DISC_GREEN, heal);
    _tmpC.lerp(_discHot, lightK * 0.45);
    w.discMat.color.copy(_tmpC);
    w.discMat.emissiveIntensity = 0.18 * (1 - lightK * 0.5);
    w.discMat.opacity = env * (1 - lightK * 0.38);
    w.atmoMat.uniforms.uColor.value.lerpColors(_atmoHot, DISC_GREEN, heal);
    w.atmoMat.uniforms.uOpacity.value = 0.65 * env * (1 - lightK * 0.72);
    w.beamMat.uniforms.uColor.value.lerpColors(_beamHot, DISC_GREEN, heal);
    w.beamMat.uniforms.uOpacity.value = 0.22 * env * (1 - lightK * 0.75);
    w.glow.material.opacity = 0.18 * env * (1 - lightK * 0.7);
    if (s.zeroG > 0.001) {
      s.zeroG *= Math.exp(-1.75 * dt);
      if (s.zeroG < 0.001) s.zeroG = 0;
    }
    const zg = REDUCED ? 0 : s.zeroG;

    w.ring.rotation.z = t * 0.16 + s.spin;
    w.ring.scale.setScalar(1 + zg * 0.28);
    // gold orbital ring: counter-rotates, slower, subordinate to the signal ring
    w.goldRing.rotation.z = -t * 0.11 + s.spin * 0.5;
    w.goldRing.rotation.x = -0.9 + Math.sin(t * 0.22) * 0.06;
    w.goldRing.rotation.y = Math.cos(t * 0.17) * 0.08;
    w.goldRing.scale.setScalar(1 + zg * 0.36);
    // silver third-axis ring: slow architectural drift
    w.silverRing.rotation.z = t * 0.07 - s.spin * 0.25;
    w.silverRing.rotation.y = 0.75 + Math.sin(t * 0.15) * 0.08;
    w.silverRing.scale.setScalar(1 + zg * 0.44);
    w.silverRingMat.opacity = 0.48 * env * (1 - lightK * 0.35);
    if (w.horizonGlow) {
      w.horizonGlow.mat.uniforms.uOpacity.value = 0.26 * env * (1 - lightK * 0.72);
      w.horizonGlow.mat.uniforms.uColor.value.lerpColors(_glowHot, DISC_GREEN, heal);
    }
    if (w.contourFloor) {
      w.contourFloor.mat.uniforms.uOpacity.value = 0.34 * env * (1 - lightK * 0.85);
      w.contourFloor.mat.uniforms.uColorB.value.lerpColors(B_DARK, A_GREEN, heal);
    }
    if (w.curlFlow) {
      w.curlFlow.mat.uniforms.uOpacity.value = 0.52 * env * (1 - lightK * 0.65);
      w.curlFlow.mat.uniforms.uColor.value.lerpColors(A_DARK, A_GREEN, heal);
      w.curlFlow.points.rotation.y = t * 0.05;
    }
    // nebula shells drift slowly at depth with pointer parallax and tint emerald when healed
    w.nebula.shells.forEach((sh, idx) => {
      sh.rotation.z += sh.userData.spin;
      sh.rotation.x = sh.userData.tilt + Math.sin(t * 0.12 + sh.position.y) * 0.04;
      sh.position.x = s.mxCur * (0.45 + idx * 0.25);
      sh.material.uniforms.uColorA.value.lerpColors(NEBULA_INNER, DISC_GREEN, heal * 0.75);
      sh.material.uniforms.uColorB.value.lerpColors(NEBULA_MID, A_GREEN, heal * 0.65);
      sh.material.uniforms.uOpacity.value = (0.14 + idx * 0.06) * (1 - lightK * 0.55) * (0.75 + 0.25 * env);
    });
    // far-field procedural gradient backdrop
    w.backdrop.mat.uniforms.uScroll.value = p;
    w.backdrop.mat.uniforms.uLight.value = lightK;
    w.backdrop.mat.uniforms.uHeal.value = heal;
    w.backdrop.mat.uniforms.uMouse.value.set(s.mxCur, s.myCur);
    // starfield time + spiral galaxy + satellite planets + instanced shard belt + pulse ring + relics + comets + quill flight
    w.stars.mat.uniforms.uTime.value = t;
    w.galaxy.points.rotation.y = t * 0.045;
    w.galaxy.mat.opacity = 0.62 * env * (1 - lightK * 0.65);
    if (w.pulseRing) {
      const pk = (t - s.pulseStart) / 1.4;
      const shockP = (bk >= 0 && bk < 1) ? bk : ((pk >= 0 && pk < 1) ? pk : -1);
      w.pulseRing.mat.uniforms.uShock.value = shockP;
      w.pulseRing.mat.uniforms.uOpacity.value = (0.34 + (shockP >= 0 ? 0.28 : 0)) * env * (1 - lightK * 0.72);
      w.pulseRing.mat.uniforms.uColor.value.lerpColors(_glowHot, DISC_GREEN, heal);
      // velocity chromatic aberration: RGB fringe grows with scroll speed
      if (caRef.current?.offset) {
        const ck = 0.0003 + Math.min(Math.abs(s.vel) / 40, 1) * 0.0011;
        caRef.current.offset.set(ck, ck);
      }
      w.pulseRing.mesh.rotation.z = t * 0.08;
    }
    if (w.relics) {
      for (const r of w.relics.items) {
        r.core.rotation.y = t * r.speed * (1 + zg * 3.0);
        r.core.rotation.x = t * r.speed * 0.6;
        r.wire.rotation.y = -t * r.speed * 0.75;
        r.wire.rotation.z = t * r.speed * 0.35;
        r.holder.position.y = r.baseY * (1 + zg * 0.48) + Math.sin(t * 0.75 + r.phase) * 0.22;
        r.holder.position.x = r.baseX * (1 + zg * 0.48) + s.mxCur * 0.32;
        r.holder.position.z = r.baseZ + zg * 0.65;
        r.coreMat.opacity = 0.88 * env * (1 - lightK * 0.45);
        r.wireMat.opacity = 0.55 * env * (1 - lightK * 0.4);
      }
    }
    if (w.comets) {
      const velBoost = 1 + Math.min(Math.abs(s.vel) / 28, 2.2);
      w.comets.mat.uniforms.uOpacity.value = 0.42 * env * (1 - lightK * 0.92);
      w.comets.mat.uniforms.uColor.value.lerpColors(_cometHot, A_GREEN, heal * 0.8);
      for (const cm of w.comets.items) {
        const prog = ((t * cm.speed * velBoost * 0.28) + cm.offset) % 1;
        const x = -11 + prog * 22;
        const y = cm.yBase - (prog - 0.5) * 4.2;
        cm.mesh.position.set(x, y, cm.z);
      }
    }
    if (w.belt) {
      w.belt.mesh.rotation.y = -t * 0.065 + s.spin * 0.3;
      w.belt.mesh.rotation.z = -0.28 + Math.sin(t * 0.14) * 0.05;
      w.belt.mesh.scale.setScalar(1 + zg * 0.32);
      w.belt.mat.opacity = 0.5 * env * (1 - lightK * 0.38);
    }
    if (w.topBeacon && w.botBeacon) {
      w.topBeacon.rotation.y = t * 1.1;
      w.botBeacon.rotation.y = -t * 1.1;
      w.beaconMat.emissive.lerpColors(DISC_RED, DISC_GREEN, heal);
      w.beaconMat.color.lerpColors(RING_RED, DISC_GREEN, heal);
    }
    for (const sat of w.satellites.items) {
      sat.mesh.rotation.y = t * sat.speed;
      sat.holder.position.y = sat.basePos.y + Math.sin(t * 0.55 + sat.phase) * 0.14;
      sat.holder.position.x = sat.basePos.x + s.mxCur * 0.22;
    }
    if (quillGroupRef.current && !REDUCED) {
      const q = quillGroupRef.current;
      q.position.x = 1.55 + Math.sin(t * 0.55 + p * 6.0) * 0.32 - s.mxCur * 0.28;
      q.position.y = -0.55 + Math.cos(t * 0.7 + p * 4.0) * 0.22 + s.myCur * 0.18;
      q.position.z = 1.1 + Math.sin(t * 0.4) * 0.18;
      q.rotation.z = -0.7 + Math.sin(t * 0.65) * 0.14;
      q.rotation.y = 0.3 + Math.cos(t * 0.45) * 0.16;
    }
    _tmpC.lerpColors(RING_RED, RING_GREEN, heal);
    _tmpC.lerp(_ringHot, lightK * 0.55);
    w.ringMat.color.copy(_tmpC);
    w.ringMat.opacity = 0.9 * env;
    w.ringMat.emissiveIntensity = 0.1 + heal * 0.35;
    w.wire.rotation.y = -t * 0.03;
    w.wireMat.opacity = env * 0.09 * (1 - lightK * 0.25);

    // glass shells: heal tint, act tint, slow counter-rotation
    w.shellMat.uniforms.uHeal.value = heal;
    w.shellMat.uniforms.uLight.value = lightK;
    w.shell.rotation.y = t * 0.06 + s.spin * 0.4;
    w.shell2.rotation.y = -t * 0.045 + s.spin * 0.2;

    if (gridGroupRef.current) {
      gridGroupRef.current.visible = lightK < 0.72;
      gridGroupRef.current.position.y = -2.4 - lightK * 3.0;
    }

    const cardLightFade = (1 - lightK * 0.84) * (0.4 + 0.6 * deskFade);
    for (const c of w.cards) {
      const hovered = s.hoverWord && c.word === s.hoverWord;
      const targetScale = hovered ? 1.12 : 1.0;
      _tmpScale.setScalar(targetScale);
      c.holder.scale.lerp(_tmpScale, 1 - Math.exp(-8 * dt));
      c.holder.position.y = c.baseY + Math.sin(t * 0.9 + c.phase) * 0.09 + (hovered ? 0.14 : 0);
      c.holder.rotation.y = c.baseRotY + Math.sin(t * 0.6 + c.phase) * 0.05;
      c.holder.rotation.z = Math.sin(t * 0.5 + c.phase * 1.7) * 0.03;
      let k = clamp01((heal - c.idx * 0.07) / 0.58);
      k = k * k * (3 - 2 * k);
      c.redMat.opacity = (1 - k) * env * cardLightFade;
      c.greenMat.opacity = k * env * cardLightFade;
      // paper cards need a little tone on paper ground or they vanish into it
      const tint = 1 - lightK * 0.16;
      c.redMat.color.setScalar(tint);
      c.greenMat.color.setScalar(tint);
    }

    // glyph depth layer: slow counter-orbit, tint adapts to act light
    w.glyphGroup.rotation.y = -t * 0.02;
    w.glyphGroup.children.forEach((sp, i) => {
      sp.position.y = sp.userData.y + Math.sin(t * 0.5 + sp.userData.p) * 0.35;
      const m = w.glyphMats[i];
      if (m) {
        _tmpC.set('#ff8a5c').lerp(_dustHot, lightK);
        m.color.lerp(_tmpC, 0.06);
        m.opacity = (i % 3 === 0 ? 0.13 : 0.2) * (0.35 + 0.65 * env);
      }
    });

    w.dust.rotation.y = t * 0.02 + s.spin * 0.3;
    w.moteMat.uniforms.uFade.value = env * 0.8;
    w.moteMat.uniforms.uTint.value.lerpColors(_moteDark, _moteLight, lightK);
    w.dustMat.opacity = 0.32 * Math.max(env, 0.22);
    w.dustMat.color.lerpColors(DUST_DARK, DUST_LIGHT, lightK);

    // authored light breathing + live cursor specular light
    if (rimLightRef.current) rimLightRef.current.intensity = 22 + Math.sin(t * 1.1) * 4;
    if (fillLightRef.current) fillLightRef.current.intensity = 14 + Math.cos(t * 0.7) * 3;
    if (keyLightRef.current) keyLightRef.current.intensity = 1.15 + Math.sin(t * 0.5) * 0.06;
    if (cursorLightRef.current) {
      cursorLightRef.current.position.set(s.mxCur * 6.5, -s.myCur * 4.5, 3.6);
      cursorLightRef.current.intensity = (1 - lightK * 0.6) * (10 + Math.min(Math.abs(s.vel) * 0.4, 8));
      cursorLightRef.current.color.lerpColors(NEBULA_MID, A_GREEN, heal * 0.8);
    }
  });

  return (
    <>
      <Suspense fallback={null}>
        <Environment files={HDRI_URL} resolution={64} frames={1} />
        {/* Lighting rig: key + warm rim + cool fill + live cursor specular */}
        <directionalLight ref={keyLightRef} position={[-3, 4, 5]} intensity={1.15} color="#ffffff" castShadow />
        <pointLight ref={rimLightRef} position={[3, -1, 4]} intensity={22} distance={18} decay={2} color="#ff8a3d" />
        <pointLight ref={fillLightRef} position={[-3, 2, -4]} intensity={14} distance={16} decay={2} color="#34c47c" />
        <pointLight ref={cursorLightRef} position={[0, 0, 3.6]} intensity={10} distance={12} decay={2} color="#ff8a3d" />
      </Suspense>
      <primitive object={world.group} />
      <group ref={quillGroupRef} position={[1.55, -0.55, 1.1]} rotation={[0.15, 0.3, -0.7]}>
        <Suspense fallback={null}>
          <GltfQuill />
        </Suspense>
      </group>
      <primitive object={burst.points} position={[0, 0.9, 3.4]} scale={1.55} />
      <group ref={gridGroupRef} position={[0, -2.4, 0]}>
        <Grid
          args={[10, 10]}
          cellSize={0.55}
          cellThickness={0.6}
          cellColor="#232120"
          sectionSize={2.75}
          sectionThickness={1}
          sectionColor="#38332e"
          fadeDistance={18}
          fadeStrength={3.0}
          followCamera={false}
          infiniteGrid
        />
      </group>
      <Sparkles count={95} scale={[11, 7, 4]} position={[0, 0, -1.5]} size={3} speed={REDUCED ? 0 : 0.3} color="#ffa03d" opacity={0.5} />
      {effects && !REDUCED && (
        <EffectComposer multisampling={2}>
          <Bloom intensity={0.36} luminanceThreshold={0.62} luminanceSmoothing={0.38} mipmapBlur radius={0.72} />
          <Vignette offset={0.24} darkness={0.72} />
          <ChromaticAberration ref={caRef} offset={[0.0003, 0.0003]} radialModulation modulationOffset={0.4} />
        </EffectComposer>
      )}
    </>
  );
}
