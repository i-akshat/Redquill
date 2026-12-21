import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor, Sparkles, Environment, Grid, useGLTF } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import { motion, REDUCED, clamp01 } from '../store';
import { makeRnd, makeGlowTexture, makeCardTexture, makeNoteTexture, NOTE_TEXT } from './textures';

// Persistent world, rebuilt on Xenolex's systems: a morphing particle globe
// (globe -> galaxy -> orbit rings) wrapped around the vermilion disc core,
// city hotspots joined by traveling-pulse bezier arcs, floating code glyphs
// for depth, and the 6G arc of finding cards. The camera rides a Catmull-Rom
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
// Nebula depth palette (plum/vermilion/ember, Xenolex depth adapted to Redquill signal)
const NEBULA_INNER = new THREE.Color('#ff3d00');   // vermilion core
const NEBULA_MID = new THREE.Color('#ff8a3d');     // ember mid
const NEBULA_OUTER = new THREE.Color('#7a2a1a');   // deep plum-red falloff
const ORBIT_GOLD = new THREE.Color('#c9a227');     // orbital lattice gold (subordinate)
const STAR_COLOR = new THREE.Color('#f4f1ea');

export function QualityGuard({ onDegrade }) {
  return <PerformanceMonitor flipFlops={3} onDecline={() => onDegrade && onDegrade()} />;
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
  gl_PointSize = 2.6 * uPR * (9.0 / -mv.z) * (1.0 + aR);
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
  vec2 uv=vUv*uScale;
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

function buildWorld(gl, small) {
  const aniso = Math.min(4, gl.capabilities.getMaxAnisotropy());
  const rnd = makeRnd(99);
  const group = new THREE.Group();

  const shared = {
    uTime: { value: 0 }, uM: { value: 0 }, uV: { value: 0 }, uFade: { value: 1 },
    uPR: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uA: { value: A_LIGHT.clone() }, uB: { value: B_LIGHT.clone() },
  };

  // disc core (lit sphere) + halo glow
  const discMat = new THREE.MeshStandardMaterial({ color: DISC_RED.clone(), roughness: 0.3, metalness: 0.2, envMapIntensity: 1.4, emissive: DISC_RED.clone(), emissiveIntensity: 0.18, transparent: true, opacity: 1 });
  const disc = new THREE.Mesh(new THREE.SphereGeometry(1.12, 80, 60), discMat);
  group.add(disc);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture('rgba(255,150,90,.9)', 'rgba(255,90,40,0)'),
    transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  glow.scale.set(5, 5, 1);
  group.add(glow);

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

  // floating code glyphs (depth layer, Xenolex-style)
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

  // metallic instrument ring
  const ringMat = new THREE.MeshStandardMaterial({ color: RING_RED.clone(), metalness: 0.95, roughness: 0.2, envMapIntensity: 1.8, emissive: RING_RED.clone(), emissiveIntensity: 0.1, transparent: true, opacity: 0.95 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.018, 8, 140), ringMat);
  ring.rotation.x = 1.25;
  group.add(ring);

  // gold orbital accent ring (subordinate to the vermilion signal ring)
  const goldRingMat = new THREE.MeshStandardMaterial({ color: ORBIT_GOLD.clone(), metalness: 0.9, roughness: 0.25, envMapIntensity: 1.6, emissive: ORBIT_GOLD.clone(), emissiveIntensity: 0.05, transparent: true, opacity: 0.7 });
  const goldRing = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.012, 6, 120), goldRingMat);
  goldRing.rotation.x = -0.9;
  goldRing.rotation.z = 0.4;
  group.add(goldRing);

  // nebula depth shells behind the stage
  const nebula = buildNebula(shared, small);
  nebula.shells.forEach((m) => group.add(m));

  // starfield at depth
  const stars = buildStars(shared, small);
  group.add(stars.points);

  // the finding-card arc (6G gallery gesture)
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

  // rising ember motes — dark-act atmosphere (Xenolex nebula drift energy)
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
    uniforms: { uTime: shared.uTime, uFade: { value: 0 }, uPR: shared.uPR },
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
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.0, d) * uFade * (0.35 + vA * 0.65);
        gl_FragColor = vec4(vec3(1.0, 0.55, 0.22) * 1.4, a);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const motes = new THREE.Points(mg, moteMat);
  motes.frustumCulled = false;
  group.add(motes);

  return { group, disc, discMat, ring, ringMat, goldRing, cards, hitMeshes, cardGeo, dust, dustMat, glow, globe, globeMat, shared, arcs, arcMat, hotspots, hotMat, glyphGroup, glyphMats, moteMat, nebula, stars };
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
  const N = small ? 120 : 260;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  const size = new Float32Array(N);
  const rnd = makeRnd(77);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (rnd() - 0.5) * 24;
    pos[i * 3 + 1] = (rnd() - 0.5) * 14;
    pos[i * 3 + 2] = -rnd() * 20 - 2;
    size[i] = 0.03 + rnd() * 0.09;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPR: shared.uPR },
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uTime, uPR;
      varying float vA;
      void main(){
        vec3 p=position;
        p.z=mod(p.z+uTime*(0.03+aSize*60.0), 22.0)-2.0;
        vec4 mv=modelViewMatrix*vec4(p,1.0);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=aSize*uPR*(9.0/-mv.z);
        vA=0.45+aSize*1.6;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying float vA;
      void main(){
        float d=length(gl_PointCoord-0.5);
        if(d>0.5) discard;
        float tw=0.55+0.45*sin(uTime*2.0);
        float a=smoothstep(0.5,0.0,d)*vA*tw;
        gl_FragColor=vec4(vec3(1.0,0.92,0.78)*1.2,a);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, mat };
}

const _bg = new THREE.Color('#f4f1ea');
const _pos = new THREE.Vector3();
const _look = new THREE.Vector3();
const _lookCur = new THREE.Vector3(0, 0.3, 0);
const _tmpC = new THREE.Color();
const _tmpC2 = new THREE.Color();
  const _ray = new THREE.Raycaster();
  const _ndc = new THREE.Vector2();
  const keyLightRef = useRef(null);
  const rimLightRef = useRef(null);
  const fillLightRef = useRef(null);

export default function WorldScene({ effects = false, onCardHover = null, onCardClick = null }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  useEffect(() => { scene.background = _bg; }, [scene]);
  const small0 = typeof window !== 'undefined' && window.innerWidth < 700;
  const world = useMemo(() => buildWorld(gl, small0), [gl, small0]);
  const burst = useMemo(() => buildBurstPoints(), []);
  const st = useRef({
    lastY: typeof window !== 'undefined' ? window.scrollY : 0,
    vel: 0, mx: 0, my: 0, frames: 0, acc: 0, degraded: false, spin: 0, roll: 0,
    burstStart: -10, burstSeqSeen: 0, hoverWord: null, frameN: 0,
    lightCur: 1, lightZones: [],
  });
  const propsRef = useRef({ onCardHover, onCardClick });
  propsRef.current = { onCardHover, onCardClick };

  useEffect(() => {
    const s = st.current;
    const onMove = (e) => {
      s.mx = e.clientX / window.innerWidth - 0.5;
      s.my = e.clientY / window.innerHeight - 0.5;
    };
    const onDown = (e) => {
      if (!s.hoverWord) return;
      if (e.target.closest && e.target.closest('a,button,textarea,select,input,.desk,.hcard')) return;
      if (propsRef.current.onCardClick) propsRef.current.onCardClick(s.hoverWord);
    };
    const measure = () => {
      s.lightZones = [];
      ['.hero', '.cards', '.spec', '.language-index', '.credit-section'].forEach((sel) => {
        const el = document.querySelector(sel);
        if (!el) return;
        const sec = el.closest('section') || el;
        const top = sec.getBoundingClientRect().top + window.scrollY;
        s.lightZones.push([top, top + sec.offsetHeight]);
      });
    };
    measure();
    const mt = setTimeout(measure, 1500);
    if (document.fonts) document.fonts.ready.then(measure).catch(() => {});
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('resize', measure);
    return () => {
      clearTimeout(mt);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('resize', measure);
    };
  }, []);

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
        sh.geometry.dispose();
        sh.material.dispose();
      });
      world.stars.geo.dispose();
      world.stars.mat.dispose();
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
    const heal = REDUCED ? 0 : motion.wipe;
    const small = state.size.width < 700;
    // light state from measured DOM zones (damped), falling back to the
    // progress track only until zones are measured
    let lightTarget = track(p, LIGHT_K);
    if (s.lightZones.length) {
      const mid = y + window.innerHeight * 0.5;
      lightTarget = s.lightZones.some(([a, b]) => mid >= a && mid <= b) ? 1 : 0;
    }
    s.lightCur += (lightTarget - s.lightCur) * (1 - Math.exp(-3.2 * dt));
    const lightK = REDUCED ? 1 : s.lightCur;
    const env = REDUCED ? 0.4 : track(p, ARC_OP) * (0.35 + 0.65 * clamp01(hi));
    _bg.lerpColors(BG_DARK, BG_LIGHT, lightK);

    // morph: globe (hero..index) -> galaxy (story) -> orbit (desk)
    const morph = heal * 2;
    w.shared.uTime.value = t;
    w.shared.uM.value = morph;
    w.shared.uV.value = Math.min(Math.abs(s.vel) / 40, 1);
    w.shared.uFade.value = env;
    // palette uniforms: ink/vermilion on paper, ember/vermilion on black, greens when healed
    _tmpC.lerpColors(A_LIGHT, A_DARK, 1 - lightK).lerp(A_GREEN, heal * (1 - lightK));
    _tmpC2.lerpColors(B_LIGHT, B_DARK, 1 - lightK).lerp(B_GREEN, heal * (1 - lightK));
    w.shared.uA.value.copy(_tmpC);
    w.shared.uB.value.copy(_tmpC2);
    w.arcMat.uniforms.uFade.value = env * (1 - clamp01((morph - 0.5) / 0.6));
    w.hotMat.opacity = 0.85 * env * (1 - clamp01((morph - 0.3) / 0.5));

    // review burst: particle checkmark forms in front of the desk act
    const seq = motion.burstSeq || 0;
    if (seq !== s.burstSeqSeen) {
      s.burstSeqSeen = seq;
      s.burstStart = t;
    }
    const bk = (t - s.burstStart) / 3.2;
    if (bk >= 0 && bk < 1) {
      burst.mat.uniforms.uTime.value = t;
      burst.mat.uniforms.uBurst.value = bk;
      burst.mat.uniforms.uAlpha.value = clamp01(bk / 0.12) * (1 - clamp01((bk - 0.78) / 0.22));
    } else {
      burst.mat.uniforms.uAlpha.value = 0;
    }

    // hover raycast against arc cards (throttled)
    s.frameN++;
    if (!REDUCED && propsRef.current.onCardHover && s.frameN % 4 === 0) {
      _ndc.set(s.mx * 2, -s.my * 2);
      _ray.setFromCamera(_ndc, camera);
      const hits = _ray.intersectObjects(w.hitMeshes, false);
      const word = hits.length ? (hits[0].object.userData.word || null) : null;
      if (word !== s.hoverWord) {
        s.hoverWord = word;
        propsRef.current.onCardHover(word);
      }
    }

    // camera on spline + handheld life
    splineVec(p, CAM_POS, _pos);
    splineVec(p, CAM_LOOK, _look);
    const introPull = (1 - clamp01(hi)) * 2.6;
    const hx = REDUCED ? 0 : Math.sin(t * 1.7) * 0.016 + Math.sin(t * 2.9) * 0.008;
    const hy = REDUCED ? 0 : Math.cos(t * 1.3) * 0.013 + Math.sin(t * 3.7) * 0.006;
    camera.position.set(
      _pos.x + s.mx * 0.5 + hx,
      _pos.y - s.my * 0.35 + hy,
      _pos.z + introPull + (small ? 1.4 : 0)
    );
    _lookCur.lerp(_look, 1 - Math.exp(-4 * dt));
    camera.lookAt(_lookCur);
    const rollT = THREE.MathUtils.clamp(s.vel * 0.0012, -0.045, 0.045);
    s.roll += (rollT - s.roll) * 0.07;
    camera.rotation.z += s.roll * 0.12;
    const fovT = 40 + Math.min(Math.abs(s.vel) * 0.045, 5);
    if (Math.abs(camera.fov - fovT) > 0.02) {
      camera.fov += (fovT - camera.fov) * 0.08;
      camera.updateProjectionMatrix();
    }

    s.spin += dt * Math.min(Math.abs(s.vel) * 0.012, 2.4);
    s.spin *= Math.pow(0.4, dt);

    const ease = backOut(clamp01(hi));
    const gScale = Math.max(ease, 0.0001) * (small ? 0.5 : 0.82);
    w.group.scale.set(gScale, gScale, gScale);
    w.group.position.set(s.mx * 0.35, 0.35 - s.my * 0.25 + Math.sin(t * 0.4) * 0.06, 0);
    // two full turns across the page (Xenolex sc.rot energy) + spin inertia
    w.group.rotation.y = p * Math.PI * 4 + s.mx * 0.22 + s.spin * 0.55;

    const pulse = 1 + Math.sin(t * 1.25) * 0.035;
    w.disc.scale.set(pulse, pulse, pulse);
    _tmpC.lerpColors(DISC_RED, DISC_GREEN, heal);
    _tmpC.lerp(new THREE.Color('#7a3b26'), lightK * 0.9);
    w.discMat.color.copy(_tmpC);
    w.discMat.opacity = env;
    w.glow.material.opacity = 0.18 * env * (1 - lightK * 0.7);
    w.ring.rotation.z = t * 0.16 + s.spin;
    // gold orbital ring: counter-rotates, slower, subordinate to the signal ring
    w.goldRing.rotation.z = -t * 0.11 + s.spin * 0.5;
    w.goldRing.rotation.x = -0.9 + Math.sin(t * 0.22) * 0.06;
    w.goldRing.rotation.y = Math.cos(t * 0.17) * 0.08;
    // nebula shells drift slowly at depth
    w.nebula.shells.forEach((sh) => {
      sh.rotation.z += sh.userData.spin;
      sh.rotation.x = sh.userData.tilt + Math.sin(t * 0.12 + sh.position.y) * 0.04;
    });
    // starfield time
    w.stars.mat.uniforms.uTime.value = t;
    _tmpC.lerpColors(RING_RED, RING_GREEN, heal);
    _tmpC.lerp(new THREE.Color('#262019'), lightK * 0.85);
    w.ringMat.color.copy(_tmpC);
    w.ringMat.opacity = 0.9 * env;

    for (const c of w.cards) {
      c.holder.position.y = c.baseY + Math.sin(t * 0.9 + c.phase) * 0.09;
      c.holder.rotation.y = c.baseRotY + Math.sin(t * 0.6 + c.phase) * 0.05;
      c.holder.rotation.z = Math.sin(t * 0.5 + c.phase * 1.7) * 0.03;
      let k = clamp01((heal - c.idx * 0.07) / 0.58);
      k = k * k * (3 - 2 * k);
      c.redMat.opacity = (1 - k) * env;
      c.greenMat.opacity = k * env;
    }

    // glyph depth layer: slow counter-orbit, tint adapts to act light
    w.glyphGroup.rotation.y = -t * 0.02;
    w.glyphGroup.children.forEach((sp, i) => {
      sp.position.y = sp.userData.y + Math.sin(t * 0.5 + sp.userData.p) * 0.35;
      const m = w.glyphMats[i];
      if (m) {
        _tmpC.set('#ff8a5c').lerp(new THREE.Color('#3a352f'), lightK);
        m.color.lerp(_tmpC, 0.06);
        m.opacity = (i % 3 === 0 ? 0.13 : 0.2) * (0.35 + 0.65 * env);
      }
    });

    w.dust.rotation.y = t * 0.02 + s.spin * 0.3;
    w.moteMat.uniforms.uFade.value = (1 - lightK) * env * 0.85;
    w.dustMat.opacity = 0.32 * Math.max(env, 0.22);
    w.dustMat.color.lerpColors(DUST_DARK, DUST_LIGHT, lightK);

    // authored light breathing: rim breathes warm, fill drifts cool, key holds steady
    if (rimLightRef.current) rimLightRef.current.intensity = 22 + Math.sin(t * 1.1) * 4;
    if (fillLightRef.current) fillLightRef.current.intensity = 14 + Math.cos(t * 0.7) * 3;
    if (keyLightRef.current) keyLightRef.current.intensity = 1.15 + Math.sin(t * 0.5) * 0.06;
  });

  return (
    <>
      <Suspense fallback={null}>
        <Environment files={HDRI_URL} resolution={64} frames={1} />
        {/* Lighting rig: key + warm rim + cool fill, tuned to the vermilion signal palette */}
        <directionalLight ref={keyLightRef} position={[-3, 4, 5]} intensity={1.15} color="#ffffff" castShadow />
        <pointLight ref={rimLightRef} position={[3, -1, 4]} intensity={22} distance={18} decay={2} color="#ff8a3d" />
        <pointLight ref={fillLightRef} position={[-3, 2, -4]} intensity={14} distance={16} decay={2} color="#34c47c" />
      </Suspense>
      <primitive object={world.group} />
      <group position={[1.55, -0.55, 1.1]} rotation={[0.15, 0.3, -0.7]}>
        <Suspense fallback={null}>
          <GltfQuill />
        </Suspense>
      </group>
      <primitive object={burst.points} position={[0, 0.9, 3.4]} scale={1.35} />
      <Grid
        position={[0, -2.4, 0]}
        args={[10, 10]}
        cellSize={0.55}
        cellThickness={0.6}
        cellColor="#232120"
        sectionSize={2.75}
        sectionThickness={1}
        sectionColor="#38332e"
        fadeDistance={26}
        fadeStrength={2.2}
        followCamera={false}
        infiniteGrid
      />
      <Sparkles count={70} scale={[11, 7, 4]} position={[0, 0, -1.5]} size={3} speed={REDUCED ? 0 : 0.3} color="#ffa03d" opacity={0.5} />
      {effects && !REDUCED && (
        <EffectComposer multisampling={4}>
          <Bloom intensity={0.3} luminanceThreshold={0.6} luminanceSmoothing={0.35} mipmapBlur radius={0.7} />
        </EffectComposer>
      )}
    </>
  );
}
