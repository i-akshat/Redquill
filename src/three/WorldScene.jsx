import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { motion, REDUCED, clamp01 } from '../store';
import { makeRnd, makeGlowTexture, makeNoteTexture, makeDiscMaterial, NOTE_TEXT } from './textures';

// One persistent 3D world behind the whole page. No pages, no sheets —
// a glowing disc orb with gyroscope rings and orbiting margin notes.
// The camera is choreographed act-by-act (hero -> drift -> story close-up
// -> desk dissolve) and the disc shader heals red -> green during the story.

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

const CAM_POS = [
  [0, [0, 0.35, 9.2]], [0.12, [1.5, 0.3, 7.8]], [0.3, [2.1, 0.5, 8.8]],
  [0.45, [0.7, 0.3, 5.6]], [0.6, [0, 0.3, 3.6]], [0.75, [-1.4, 0.4, 7.2]], [1, [-2, 0.4, 8.6]],
];
const CAM_LOOK = [
  [0, [0, 0.55, 0]], [0.12, [1.2, 0.3, 0]], [0.3, [1.7, 0.3, 0]],
  [0.45, [0, 0.35, 0]], [0.6, [0, 0.3, 0]], [0.75, [-1, 0.1, 0]], [1, [-1.4, 0.2, 0]],
];
const DISC_OP = [[0, 1], [0.1, 0.45], [0.3, 0.2], [0.42, 0.95], [0.62, 1], [0.72, 0.08], [1, 0.04]];

const RING_RED = new THREE.Color('#ff4d8d');
const RING_GREEN = new THREE.Color('#4fe3a5');
const RING2_RED = new THREE.Color('#ffa03d');
const RING2_GREEN = new THREE.Color('#2be8c8');

export function QualityGuard({ onDegrade }) {
  return <PerformanceMonitor flipFlops={3} onDecline={() => onDegrade && onDegrade()} />;
}

function buildWorld(gl) {
  const aniso = Math.min(4, gl.capabilities.getMaxAnisotropy());
  const rnd = makeRnd(99);
  const group = new THREE.Group();
  const shared = { uTime: { value: 0 }, uHeal: { value: 0 }, uOpacity: { value: 1 } };

  const discMat = makeDiscMaterial(shared);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 64), discMat);
  group.add(disc);

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture('rgba(255,160,95,.95)', 'rgba(255,77,141,0)'),
    transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  glow.scale.set(8.5, 8.5, 1);
  group.add(glow);

  const ring1Mat = new THREE.MeshBasicMaterial({ color: RING_RED.clone(), transparent: true, opacity: 0.7, depthWrite: false });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.016, 8, 140), ring1Mat);
  group.add(ring1);
  const ring2Mat = new THREE.MeshBasicMaterial({ color: RING2_RED.clone(), transparent: true, opacity: 0.5, depthWrite: false });
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.012, 8, 140), ring2Mat);
  group.add(ring2);

  // ink ribbon loop
  const pts = [];
  for (let k = 0; k <= 40; k++) {
    const a = (k / 40) * Math.PI * 1.82;
    pts.push(new THREE.Vector3(Math.cos(a) * 2.25, Math.sin(a) * 0.95, Math.sin(a * 2) * 0.22));
  }
  const ribbonGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.018, 6, false);
  const ribbonMat = new THREE.MeshBasicMaterial({ color: 0xff4633, transparent: true, opacity: 0.85, depthWrite: false });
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

  // dust swirl
  const N = 300;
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
    color: 0xffa03d, size: 0.09, transparent: true, opacity: 0.5, depthWrite: false,
    map: makeGlowTexture('rgba(255,190,120,1)', 'rgba(255,160,60,0)'),
    alphaTest: 0.01, blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(pg, dustMat);
  group.add(dust);

  return { group, disc, shared, ring1, ring1Mat, ring2, ring2Mat, ribbon, ribbonMat, ribbonGeo, pivots, dust, dustMat, glow };
}

const _pos = new THREE.Vector3();
const _look = new THREE.Vector3();
const _lookCur = new THREE.Vector3(0, 0.5, 0);

export default function WorldScene() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const world = useMemo(() => buildWorld(gl), [gl]);
  const st = useRef({ lastY: typeof window !== 'undefined' ? window.scrollY : 0, vel: 0, mx: 0, my: 0, frames: 0, acc: 0, degraded: false });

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

    // adaptive quality: one-step resolution drop if frames crawl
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

    // camera choreography: keyframed poses interpolated by scroll progress
    for (let i = 0; i < 3; i++) {
      _pos.setComponent(i, track(p, CAM_POS.map(([tt, v]) => [tt, v[i]])));
      _look.setComponent(i, track(p, CAM_LOOK.map(([tt, v]) => [tt, v[i]])));
    }
    const introPull = (1 - clamp01(hi)) * 2.6;
    camera.position.set(
      _pos.x + s.mx * 0.55,
      _pos.y - s.my * 0.4,
      _pos.z + introPull + (small ? 1.6 : 0)
    );
    _lookCur.lerp(_look, 1 - Math.exp(-4 * dt));
    camera.lookAt(_lookCur);
    camera.rotation.z += ((-THREE.MathUtils.clamp(s.vel * 0.0012, -0.04, 0.04)) - camera.rotation.z) * 0.06;
    const fovT = 40 + Math.min(Math.abs(s.vel) * 0.045, 5);
    if (Math.abs(camera.fov - fovT) > 0.02) {
      camera.fov += (fovT - camera.fov) * 0.08;
      camera.updateProjectionMatrix();
    }

    // disc group: intro scale, slow drift, mouse parallax
    const ease = backOut(clamp01(hi));
    const gScale = Math.max(ease, 0.0001) * 0.8 * (small ? 0.5 : 1);
    w.group.scale.set(gScale, gScale, gScale);
    w.group.position.set(s.mx * 0.4, 0.5 - s.my * 0.3 + Math.sin(t * 0.4) * 0.06, 0);
    w.group.rotation.y = Math.sin(p * Math.PI * 2) * 0.14 + s.mx * 0.3;

    // envelopes: the orb owns hero + story, whispers elsewhere, dies at the desk
    const env = REDUCED ? 0.35 : track(p, DISC_OP) * (0.35 + 0.65 * clamp01(hi));
    w.shared.uTime.value = t;
    w.shared.uHeal.value = heal;
    w.shared.uOpacity.value = env;

    const pulse = 1 + Math.sin(t * 1.25) * 0.04;
    w.disc.scale.set(pulse, pulse, 1);
    w.glow.material.opacity = 0.5 * env;

    w.ring1.rotation.z = t * 0.18 + s.vel * 0.002;
    w.ring1.rotation.x = 1.15 + Math.sin(t * 0.3) * 0.08;
    w.ring1Mat.color.lerpColors(RING_RED, RING_GREEN, heal);
    w.ring1Mat.opacity = 0.7 * env;
    w.ring2.rotation.z = -t * 0.12;
    w.ring2.rotation.y = 0.5 + Math.cos(t * 0.24) * 0.1;
    w.ring2Mat.color.lerpColors(RING2_RED, RING2_GREEN, heal);
    w.ring2Mat.opacity = 0.5 * env;

    w.ribbon.rotation.z = t * 0.1;
    w.ribbonMat.color.lerpColors(new THREE.Color('#ff4633'), new THREE.Color('#4fe3a5'), heal);
    w.ribbonMat.opacity = 0.85 * env;
    w.dust.rotation.z = t * 0.05;
    w.dustMat.opacity = 0.5 * Math.max(env, 0.25);

    for (const pv of w.pivots) {
      pv.pivot.rotation.y = t * pv.speed * (0.35 + 0.65 * clamp01(hi)) + pv.phase;
      pv.red.opacity = 0.8 * env * clamp01(1 - (heal - 0.25) / 0.3);
      pv.green.opacity = 0.85 * env * clamp01((heal - 0.5) / 0.3);
    }
  });

  return (
    <>
      <primitive object={world.group} />
      <Sparkles count={90} scale={[11, 7, 4]} position={[0, 0, -1.5]} size={3} speed={REDUCED ? 0 : 0.35} color="#ffa03d" opacity={0.6} />
    </>
  );
}
