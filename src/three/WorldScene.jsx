import { Suspense, useEffect, useMemo, useRef } from 'react';

const HDRI_URL = `${import.meta.env.BASE_URL}hdrs/art_studio_1k.hdr`;
import { useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor, Sparkles, Environment, Grid } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import { motion, REDUCED, clamp01 } from '../store';
import { makeRnd, makeGlowTexture, makeNoteTexture, makeDiscMaterial, NOTE_TEXT } from './textures';

// One persistent 3D world behind the whole page: a cracked-ember disc orb
// that heals red -> green at the story climax, wrapped in metallic gyroscope
// rings (procedural HDRI reflections), a wireframe globe overlay, orbiting
// margin notes and an ink ribbon, grounded by an infinite grid floor with a
// soft contact shadow. The camera rides a Catmull-Rom spline through
// act-keyframed poses with handheld micro-noise and velocity-reactive spin.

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

// Catmull-Rom through keyframed Vector3 poses — continuous velocity, no
// ease-snaps at segment joins (the Lando/13G fluidity secret).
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
  [0, [0, 0.35, 9.2]], [0.12, [1.5, 0.3, 7.8]], [0.3, [2.1, 0.5, 8.8]],
  [0.45, [0.7, 0.3, 6.8]], [0.6, [0, 0.3, 5.6]], [0.75, [-1.4, 0.4, 7.2]], [1, [-2, 0.4, 8.6]],
];
const CAM_LOOK = [
  [0, [0, 0.55, 0]], [0.12, [1.2, 0.3, 0]], [0.3, [1.7, 0.3, 0]],
  [0.45, [0, 0.35, 0]], [0.6, [0, 0.3, 0]], [0.75, [-1, 0.1, 0]], [1, [-1.4, 0.2, 0]],
];
const DISC_OP = [[0, 1], [0.1, 0.45], [0.3, 0.2], [0.42, 0.95], [0.62, 1], [0.72, 0.08], [1, 0.04]];
// tonal acts: warm paper light up top, deep black from the specimen onward
const LIGHT_K = [[0, 1], [0.16, 1], [0.24, 0], [1, 0]];
const BG_LIGHT = new THREE.Color('#f3eee5');
const BG_DARK = new THREE.Color('#080708');
const RING_LIGHT = new THREE.Color('#2a2019');
const RING2_LIGHT = new THREE.Color('#3a2417');
const WIRE_LIGHT = new THREE.Color('#8a2a1a');
const WIRE_DARK = new THREE.Color('#ff8a70');
const DUST_DARK = new THREE.Color('#ffa03d');
const DUST_LIGHT = new THREE.Color('#9a5a28');
// the orb migrates across the stage by act: hero right-third (type owns the
// clean center), story close-up center, desk exit left
const ORB_X = [[0, 2.0], [0.12, 2.3], [0.3, 2.5], [0.45, 0.7], [0.6, 0], [0.75, -1.3], [1, -1.7]];

const RING_RED = new THREE.Color('#ff4d8d');
const RING_GREEN = new THREE.Color('#4fe3a5');
const RING2_RED = new THREE.Color('#ffa03d');
const RING2_GREEN = new THREE.Color('#2be8c8');
const RIBBON_RED = new THREE.Color('#ff4633');
const RIBBON_GREEN = new THREE.Color('#4fe3a5');

export function QualityGuard({ onDegrade }) {
  return <PerformanceMonitor flipFlops={3} onDecline={() => onDegrade && onDegrade()} />;
}

function buildWorld(gl) {
  const aniso = Math.min(4, gl.capabilities.getMaxAnisotropy());
  const rnd = makeRnd(99);
  const group = new THREE.Group();
  const shared = { uTime: { value: 0 }, uHeal: { value: 0 }, uOpacity: { value: 1 }, uLight: { value: 1 } };

  const discMat = makeDiscMaterial(shared);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 64), discMat);
  group.add(disc);

  // wireframe globe shell — the blueprint layer over the orb (Lando helmet energy)
  const wireMat = new THREE.MeshBasicMaterial({ color: 0xff8a70, wireframe: true, transparent: true, opacity: 0.16, depthWrite: false });
  const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(1.74, 2), wireMat);
  group.add(wire);

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture('rgba(255,160,95,.95)', 'rgba(255,77,141,0)'),
    transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  glow.scale.set(4.2, 4.2, 1);
  group.add(glow);

  const ring1Mat = new THREE.MeshStandardMaterial({ color: RING_RED.clone(), metalness: 0.9, roughness: 0.28, envMapIntensity: 1.6, transparent: true, opacity: 0.85 });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.016, 8, 140), ring1Mat);
  group.add(ring1);
  const ring2Mat = new THREE.MeshStandardMaterial({ color: RING2_RED.clone(), metalness: 0.9, roughness: 0.34, envMapIntensity: 1.45, transparent: true, opacity: 0.65 });
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.012, 8, 140), ring2Mat);
  group.add(ring2);

  // ink ribbon loop
  const pts = [];
  for (let k = 0; k <= 40; k++) {
    const a = (k / 40) * Math.PI * 1.82;
    pts.push(new THREE.Vector3(Math.cos(a) * 2.25, Math.sin(a) * 0.95, Math.sin(a * 2) * 0.22));
  }
  const ribbonGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.018, 6, false);
  const ribbonMat = new THREE.MeshStandardMaterial({ color: RIBBON_RED.clone(), metalness: 0.5, roughness: 0.42, envMapIntensity: 1.0, transparent: true, opacity: 0.9 });
  const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbon.rotation.x = 0.5;
  group.add(ribbon);

  // orbiting margin notes (red pair fades out, green pair fades in with heal)
  const words = NOTE_TEXT.slice(0, 6);
  const pivots = words.map((word, i) => {
    const pivot = new THREE.Group();
    pivot.rotation.x = -0.35 - (i % 3) * 0.22;
    const radius = 2.5 + (i % 3) * 0.45;
    const mk = (txt, ok) => {
      const tex = makeNoteTexture(txt, ok, aniso);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      sp.scale.set(1.15, 0.29, 1);
      sp.position.set(radius, (rnd() - 0.5) * 0.5, 0);
      pivot.add(sp);
      return mat;
    };
    const red = mk(word, false);
    const green = mk('reviewed', true);
    group.add(pivot);
    return { pivot, red, green, speed: (0.14 + (i % 3) * 0.05) * (i % 2 ? -1 : 1), phase: rnd() * Math.PI * 2 };
  });

  // dust swirl (soft round sprites)
  const N = 170;
  const pg = new THREE.BufferGeometry();
  const pp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 1.9 + rnd() * 2.4;
    pp[i * 3] = Math.cos(a) * r;
    pp[i * 3 + 1] = Math.sin(a) * r * 0.42 + (rnd() - 0.5) * 0.8;
    pp[i * 3 + 2] = (rnd() - 0.5) * 2.2;
  }
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xffa03d, size: 0.055, transparent: true, opacity: 0.34, depthWrite: false,
    map: makeGlowTexture('rgba(255,190,120,1)', 'rgba(255,160,60,0)'),
    alphaTest: 0.01, blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(pg, dustMat);
  group.add(dust);

  // soft contact shadow grounding the orb on the grid floor
  const shadowTex = makeGlowTexture('rgba(0,0,0,.85)', 'rgba(0,0,0,0)');
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.55, depthWrite: false });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -3.6;
  group.add(shadow);

  return { group, disc, shared, ring1, ring1Mat, ring2, ring2Mat, ribbon, ribbonMat, ribbonGeo, pivots, dust, dustMat, glow, wire, wireMat, shadow, shadowMat };
}

const _pos = new THREE.Vector3();
const _look = new THREE.Vector3();
const _lookCur = new THREE.Vector3(0, 0.5, 0);

const _bg = new THREE.Color('#f3eee5');
const _ringTmp = new THREE.Color();
const _ringTmp2 = new THREE.Color();

export default function WorldScene({ effects = false }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  useEffect(() => { scene.background = _bg; }, [scene]);
  const world = useMemo(() => buildWorld(gl), [gl]);
  const st = useRef({
    lastY: typeof window !== 'undefined' ? window.scrollY : 0,
    vel: 0, mx: 0, my: 0, frames: 0, acc: 0, degraded: false,
    spin: 0, roll: 0,
  });

  useEffect(() => {
    const s = st.current;
    const onMove = (e) => {
      s.mx = e.clientX / window.innerWidth - 0.5;
      s.my = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    return () => {
      world.group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
            if (m.map) m.map.dispose();
            m.dispose();
          });
        }
      });
    };
  }, [world]);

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
        w.dust.geometry.setDrawRange(0, 150);
      }
    }

    const p = REDUCED ? 0 : motion.progress;
    const hi = REDUCED ? 1 : motion.heroIn;
    const heal = REDUCED ? 0 : motion.wipe;
    const small = state.size.width < 700;

    // camera on a Catmull-Rom spline through the act poses + handheld life
    splineVec(p, CAM_POS, _pos);
    splineVec(p, CAM_LOOK, _look);
    const introPull = (1 - clamp01(hi)) * 2.6;
    const hx = REDUCED ? 0 : Math.sin(t * 1.7) * 0.016 + Math.sin(t * 2.9) * 0.008;
    const hy = REDUCED ? 0 : Math.cos(t * 1.3) * 0.013 + Math.sin(t * 3.7) * 0.006;
    camera.position.set(
      _pos.x + s.mx * 0.55 + hx,
      _pos.y - s.my * 0.4 + hy,
      _pos.z + introPull + (small ? 1.6 : 0)
    );
    _lookCur.lerp(_look, 1 - Math.exp(-4 * dt));
    camera.lookAt(_lookCur);
    // velocity roll with spring decay (fluidity juice)
    const rollT = THREE.MathUtils.clamp(s.vel * 0.0012, -0.045, 0.045);
    s.roll += (rollT - s.roll) * 0.07;
    camera.rotation.z += s.roll * 0.12;
    const fovT = 40 + Math.min(Math.abs(s.vel) * 0.045, 5);
    if (Math.abs(camera.fov - fovT) > 0.02) {
      camera.fov += (fovT - camera.fov) * 0.08;
      camera.updateProjectionMatrix();
    }

    // scroll-velocity spin inertia: the fastest you scroll, the more the
    // gyroscope rings wind up; it decays smoothly when you stop.
    s.spin += dt * Math.min(Math.abs(s.vel) * 0.012, 2.4);
    s.spin *= Math.pow(0.4, dt);

    const ease = backOut(clamp01(hi));
    const gScale = Math.max(ease, 0.0001) * 0.8 * (small ? 0.5 : 1);
    w.group.scale.set(gScale, gScale, gScale);
    w.group.position.set(track(p, ORB_X) + s.mx * 0.4, 0.5 - s.my * 0.3 + Math.sin(t * 0.4) * 0.06, 0);
    w.group.rotation.y = Math.sin(p * Math.PI * 2) * 0.14 + s.mx * 0.3;

    const env = REDUCED ? 0.35 : track(p, DISC_OP) * (0.35 + 0.65 * clamp01(hi));
    const lightK = REDUCED ? 1 : track(p, LIGHT_K);
    w.shared.uTime.value = t;
    w.shared.uHeal.value = heal;
    w.shared.uOpacity.value = env;
    w.shared.uLight.value = lightK;
    _bg.lerpColors(BG_DARK, BG_LIGHT, lightK);

    const pulse = 1 + Math.sin(t * 1.25) * 0.04;
    w.disc.scale.set(pulse, pulse, 1);
    w.glow.material.opacity = 0.18 * env;
    w.wire.rotation.y = -t * 0.07 - s.spin * 0.4;
    w.wire.rotation.x = t * 0.045;
    w.wireMat.opacity = 0.07 * env;
    w.wireMat.color.lerpColors(WIRE_DARK, WIRE_LIGHT, lightK);
    w.shadowMat.opacity = 0.5 * env * (1 - Math.sin(t * 1.25) * 0.08);
    const shadowS = 1 + Math.sin(t * 1.25) * 0.03;
    w.shadow.scale.set(shadowS, shadowS, 1);

    w.ring1.rotation.z = t * 0.18 + s.spin;
    w.ring1.rotation.x = 1.15 + Math.sin(t * 0.3) * 0.08;
    _ringTmp.lerpColors(RING_RED, RING_GREEN, heal);
    _ringTmp2.copy(RING_LIGHT).lerp(_ringTmp, 1 - lightK);
    w.ring1Mat.color.copy(_ringTmp2);
    w.ring1Mat.opacity = 0.85 * env;
    w.ring2.rotation.z = -t * 0.12 - s.spin * 0.6;
    w.ring2.rotation.y = 0.5 + Math.cos(t * 0.24) * 0.1;
    _ringTmp.lerpColors(RING2_RED, RING2_GREEN, heal);
    _ringTmp2.copy(RING2_LIGHT).lerp(_ringTmp, 1 - lightK);
    w.ring2Mat.color.copy(_ringTmp2);
    w.ring2Mat.opacity = 0.65 * env;

    w.ribbon.rotation.z = t * 0.1 + s.spin * 0.5;
    w.ribbonMat.color.lerpColors(RIBBON_RED, RIBBON_GREEN, heal);
    w.ribbonMat.opacity = 0.9 * env;
    w.dust.rotation.z = t * 0.05 + s.spin * 0.3;
    w.dustMat.opacity = 0.34 * Math.max(env, 0.25);
    w.dustMat.color.lerpColors(DUST_DARK, DUST_LIGHT, lightK);

    for (const pv of w.pivots) {
      pv.pivot.rotation.y = t * pv.speed * (0.35 + 0.65 * clamp01(hi)) + pv.phase;
      pv.red.opacity = 0.8 * env * clamp01(1 - (heal - 0.25) / 0.3);
      pv.green.opacity = 0.85 * env * clamp01((heal - 0.5) / 0.3);
    }
  });

  return (
    <>
      {/* Poly Haven art_studio HDRI (CC0, self-hosted) for metallic reflections */}
      <Suspense fallback={null}>
        <Environment files={HDRI_URL} resolution={64} frames={1} />
      </Suspense>
      <primitive object={world.group} />
      <Grid
        position={[0, -2.4, 0]}
        args={[10, 10]}
        cellSize={0.55}
        cellThickness={0.6}
        cellColor="#241118"
        sectionSize={2.75}
        sectionThickness={1}
        sectionColor="#3d1622"
        fadeDistance={26}
        fadeStrength={2.2}
        followCamera={false}
        infiniteGrid
      />
      <Sparkles count={90} scale={[11, 7, 4]} position={[0, 0, -1.5]} size={3} speed={REDUCED ? 0 : 0.35} color="#ffa03d" opacity={0.6} />
      {effects && !REDUCED && (
        <EffectComposer multisampling={4}>
          <Bloom intensity={0.32} luminanceThreshold={0.45} luminanceSmoothing={0.35} mipmapBlur radius={0.7} />
        </EffectComposer>
      )}
    </>
  );
}
