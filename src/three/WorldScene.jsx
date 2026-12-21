import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor, Sparkles, Environment, Grid, useGLTF } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import { motion, REDUCED, clamp01 } from '../store';
import { makeRnd, makeGlowTexture, makeCardTexture, NOTE_TEXT } from './textures';

// The post-orb world (6G arc gallery, rebuilt for Redquill): a vermilion disc
// with a floating GLB quill at center, ringed by an arc of editorial finding
// cards. The camera rides a Catmull-Rom spline through act poses — hero
// wide, drifting through cards/specimen, a dark manifesto pull-back, then a
// slow flight THROUGH the arc at the story while every card heals from its
// red-circled state to green. No pages, no planet: cards, dot, quill.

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
// tonal acts: paper light (hero/cards/specimen) -> black (manifesto) ->
// light (index) -> black (story/desk) -> light (credit)
const LIGHT_K = [[0, 1], [0.2, 1], [0.24, 0], [0.29, 0], [0.33, 1], [0.365, 1], [0.39, 0], [0.88, 0], [0.94, 1], [1, 1]];
const ARC_OP = [[0, 1], [0.12, 0.9], [0.24, 0.55], [0.32, 0.1], [0.42, 0.85], [0.52, 1], [0.62, 1], [0.78, 0.15], [0.9, 0.55], [1, 0.55]];

const BG_LIGHT = new THREE.Color('#f2efe9');
const BG_DARK = new THREE.Color('#0a0a0a');
const RING_RED = new THREE.Color('#ff5a36');
const RING_GREEN = new THREE.Color('#3fe0a0');
const RING_LIGHT = new THREE.Color('#2a2019');
const DISC_RED = new THREE.Color('#ff3d00');
const DISC_GREEN = new THREE.Color('#2fbf71');
const DUST_DARK = new THREE.Color('#ffa03d');
const DUST_LIGHT = new THREE.Color('#9a5a28');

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

function buildWorld(gl) {
  const aniso = Math.min(4, gl.capabilities.getMaxAnisotropy());
  const rnd = makeRnd(99);
  const group = new THREE.Group();

  // center disc (the Panda dot, made object) + halo + instrument ring
  const discMat = new THREE.MeshStandardMaterial({ color: DISC_RED.clone(), roughness: 0.38, metalness: 0.15, envMapIntensity: 1.2, transparent: true, opacity: 1 });
  const disc = new THREE.Mesh(new THREE.SphereGeometry(1.12, 64, 48), discMat);
  group.add(disc);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture('rgba(255,150,90,.9)', 'rgba(255,90,40,0)'),
    transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  glow.scale.set(5, 5, 1);
  group.add(glow);
  const ringMat = new THREE.MeshStandardMaterial({ color: RING_RED.clone(), metalness: 0.9, roughness: 0.3, envMapIntensity: 1.5, transparent: true, opacity: 0.9 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.018, 8, 140), ringMat);
  ring.rotation.x = 1.25;
  group.add(ring);

  // the finding-card arc (6G gallery gesture)
  const cardGeo = new THREE.PlaneGeometry(1.5, 2.0);
  const NC = 7;
  const cards = [];
  for (let i = 0; i < NC; i++) {
    const a = -0.95 + (i / (NC - 1)) * 1.9; // arc sweep in radians
    const R = 4.3;
    const holder = new THREE.Group();
    holder.position.set(Math.sin(a) * R, Math.cos(a) * 0.55 - 0.55, -Math.cos(a) * 1.1 - 0.4);
    holder.rotation.y = -a * 0.62;
    const word = NOTE_TEXT[i % NOTE_TEXT.length];
    const redMat = new THREE.MeshBasicMaterial({
      map: makeCardTexture(word, false, aniso, rnd), transparent: true, opacity: 1, side: THREE.DoubleSide,
    });
    const greenMat = new THREE.MeshBasicMaterial({
      map: makeCardTexture(word, true, aniso, rnd), transparent: true, opacity: 0, side: THREE.DoubleSide,
    });
    const redMesh = new THREE.Mesh(cardGeo, redMat);
    const greenMesh = new THREE.Mesh(cardGeo, greenMat);
    greenMesh.position.z = 0.004;
    holder.add(redMesh, greenMesh);
    group.add(holder);
    cards.push({ holder, redMat, greenMat, phase: rnd() * Math.PI * 2, baseY: holder.position.y, baseRotY: holder.rotation.y, idx: i });
  }

  // soft dust motes (round sprites, sparse)
  const N = 170;
  const pg = new THREE.BufferGeometry();
  const pp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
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

  return { group, disc, discMat, ring, ringMat, cards, cardGeo, dust, dustMat, glow };
}

const _bg = new THREE.Color('#f2efe9');
const _pos = new THREE.Vector3();
const _look = new THREE.Vector3();
const _lookCur = new THREE.Vector3(0, 0.3, 0);
const _tmpC = new THREE.Color();

export default function WorldScene({ effects = false }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  useEffect(() => { scene.background = _bg; }, [scene]);
  const world = useMemo(() => buildWorld(gl), [gl]);
  const st = useRef({
    lastY: typeof window !== 'undefined' ? window.scrollY : 0,
    vel: 0, mx: 0, my: 0, frames: 0, acc: 0, degraded: false, spin: 0, roll: 0,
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
        if (o.geometry && o.geometry !== world.cardGeo) o.geometry.dispose();
        if (o.material) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
            if (m.map) m.map.dispose();
            m.dispose();
          });
        }
      });
      world.cardGeo.dispose();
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
        w.dust.geometry.setDrawRange(0, 85);
      }
    }

    const p = REDUCED ? 0 : motion.progress;
    const hi = REDUCED ? 1 : motion.heroIn;
    const heal = REDUCED ? 0 : motion.wipe;
    const small = state.size.width < 700;
    const lightK = REDUCED ? 1 : track(p, LIGHT_K);
    const env = REDUCED ? 0.4 : track(p, ARC_OP) * (0.35 + 0.65 * clamp01(hi));
    _bg.lerpColors(BG_DARK, BG_LIGHT, lightK);

    // camera on a Catmull-Rom spline through act poses + handheld life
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

    // scroll-velocity spin inertia winds the whole arc up as you fly faster
    s.spin += dt * Math.min(Math.abs(s.vel) * 0.012, 2.4);
    s.spin *= Math.pow(0.4, dt);

    const ease = backOut(clamp01(hi));
    const gScale = Math.max(ease, 0.0001) * (small ? 0.58 : 0.82);
    w.group.scale.set(gScale, gScale, gScale);
    w.group.position.set(s.mx * 0.35, 0.35 - s.my * 0.25, 0);
    w.group.rotation.y = Math.sin(p * Math.PI * 2) * 0.1 + s.mx * 0.22 + s.spin * 0.55;

    // disc: lit vermilion sphere that heals green with the story,
    // charcoal stone in the light acts
    const pulse = 1 + Math.sin(t * 1.25) * 0.035;
    w.disc.scale.set(pulse, pulse, pulse);
    _tmpC.lerpColors(DISC_RED, DISC_GREEN, heal);
    _tmpC.lerp(new THREE.Color('#241d19'), lightK * 0.92);
    w.discMat.color.copy(_tmpC);
    w.discMat.opacity = env;
    w.glow.material.opacity = 0.3 * env * (1 - lightK * 0.65);
    w.ring.rotation.z = t * 0.16 + s.spin;
    w.ringMat.color.lerpColors(RING_RED, RING_GREEN, heal);
    if (lightK > 0.02) w.ringMat.color.lerp(RING_LIGHT, lightK * 0.85);
    w.ringMat.opacity = 0.9 * env;

    // cards: float, sway, and heal in a staggered wave across the arc
    for (const c of w.cards) {
      c.holder.position.y = c.baseY + Math.sin(t * 0.9 + c.phase) * 0.09;
      c.holder.rotation.y = c.baseRotY + Math.sin(t * 0.6 + c.phase) * 0.05;
      c.holder.rotation.z = Math.sin(t * 0.5 + c.phase * 1.7) * 0.03;
      let k = clamp01((heal - c.idx * 0.07) / 0.58);
      k = k * k * (3 - 2 * k);
      c.redMat.opacity = (1 - k) * env;
      c.greenMat.opacity = k * env;
    }

    w.dust.rotation.y = t * 0.02 + s.spin * 0.3;
    w.dustMat.opacity = 0.32 * Math.max(env, 0.22);
    w.dustMat.color.lerpColors(DUST_DARK, DUST_LIGHT, lightK);
  });

  return (
    <>
      <Suspense fallback={null}>
        <Environment files={HDRI_URL} resolution={64} frames={1} />
      </Suspense>
      <primitive object={world.group} />
      <group position={[1.55, -0.55, 1.1]} rotation={[0.15, 0.3, -0.7]}>
        <Suspense fallback={null}>
          <GltfQuill />
        </Suspense>
      </group>
      <Grid
        position={[0, -2.4, 0]}
        args={[10, 10]}
        cellSize={0.55}
        cellThickness={0.6}
        cellColor="#2b211c"
        sectionSize={2.75}
        sectionThickness={1}
        sectionColor="#453126"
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
