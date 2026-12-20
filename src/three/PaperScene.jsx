import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import { motion, REDUCED, clamp01, damp } from '../store';
import { makeRnd, layout, makePageTexture, makeNoteTexture, paintNote, makeShadowTexture, makeGlowTexture, NOTE_TEXT } from './textures';

const VERT = /* glsl */ `
uniform float uTime;
uniform float uBend;
uniform float uOff;
varying vec2 vUv;
varying float vShade;
varying float vDist;
void main() {
  vUv = uv;
  vec3 p = position;
  float w = sin(p.y * 1.15 + uTime * 1.1 + uOff) * (0.05 + uBend)
          + sin(p.x * 1.7 + uTime * 0.8 + uOff * 1.7) * uBend * 0.5;
  p.z += w + pow(uv.x, 3.0) * (0.1 + uBend * 1.6) * sin(uOff + uTime * 0.4);
  vShade = w;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMapA;
uniform sampler2D uMapB;
uniform float uWipe;
uniform float uFade;
varying vec2 vUv;
varying float vShade;
varying float vDist;
void main() {
  vec4 ca = texture2D(uMapA, vUv);
  vec4 cb = texture2D(uMapB, vUv);
  float p = uWipe * 1.5 - 0.25;
  float s = (1.0 - vUv.y) * 0.75 + vUv.x * 0.25;
  float q = (p - s) * 12.0;
  float k = smoothstep(s - 0.05, s + 0.05, p);
  float glow = exp(-q * q);
  vec3 col = mix(ca.rgb, cb.rgb, k) + vec3(1.0, 0.72, 0.3) * glow * 0.28;
  float e = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  col *= (0.8 + 0.2 * smoothstep(0.0, 0.035, e)) * (1.0 + vShade * 0.9);
  float gr = fract(sin(dot(floor(vUv * 340.0), vec2(12.9898, 78.233))) * 43758.5453);
  col *= 0.972 + 0.045 * gr;
  col += vec3(1.0, 0.93, 0.78) * max(vShade, 0.0) * 0.5;
  col = mix(col, vec3(0.93, 0.84, 0.68), smoothstep(6.0, 26.0, vDist) * 0.55);
  float al = (1.0 - smoothstep(13.0, 30.0, vDist)) * smoothstep(0.4, 2.2, vDist);
  gl_FragColor = vec4(col, al * uFade);
}`;

function buildWorld(small, aniso) {
  const rnd = makeRnd(11);
  const Q = small ? 1.2 : 1.6;
  const group = new THREE.Group();

  const shared = {
    uTime: { value: 0 },
    uBend: { value: 0 },
    uWipe: { value: 0 },
    uFade: { value: REDUCED ? 0.5 : 1 },
  };

  const NS = small ? 8 : 12;
  const gap = small ? 3.3 : 2.55;
  const geo = new THREE.PlaneGeometry(2.6, 3.58, 12, 16);
  const sheets = [];
  const notesBySheet = [];

  for (let i = 0; i < NS; i++) {
    const L = layout(rnd);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMapA: { value: makePageTexture(L, false, Q, aniso, rnd) },
        uMapB: { value: makePageTexture(L, true, Q, aniso, rnd) },
        uWipe: shared.uWipe,
        uTime: shared.uTime,
        uBend: shared.uBend,
        uFade: shared.uFade,
        uOff: { value: rnd() * 6 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.scale.setScalar(small ? 0.82 : 1.0);
    // Wide low arc across the stage (hero is centered type now, sheets sweep
    // the lower frame); pushed stage-right again by the story act in-frame.
    const baseX = small ? 0.85 + (rnd() - 0.5) * 0.9 : -1.5 + (i % 4) * 1.7 + (rnd() - 0.5) * 0.85;
    m.position.set(baseX, (rnd() - 0.5) * 2.0 - 0.25, -2.6 - i * gap);
    m.rotation.set((rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.65 - (small ? 0 : 0.22), (rnd() - 0.5) * 0.42);
    m.userData = {
      p: rnd() * 6,
      y: m.position.y,
      x: m.position.x,
      rx: m.rotation.x,
      rz: m.rotation.z,
      L,
      z: -2.6 - i * gap,
    };
    group.add(m);
    sheets.push(m);

    // floating margin notes beside the first two flagged lines
    const set = [];
    let made = 0;
    L.forEach((l, k) => {
      if (!l.bad || made >= 2) return;
      made++;
      const px = Math.min(24 + l.ind + l.w + 36, 252);
      const py = 52 + k * 21.5 + 3;
      const tx = THREE.MathUtils.clamp((px / 320 - 0.5) * 2.6, -1.02, 1.02);
      const ty = (0.5 - py / 440) * 3.58;
      const mk = (txt, ok) => {
        const tex = makeNoteTexture(txt, ok, aniso);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
        sp.scale.set(0.98, 0.245, 1);
        sp.position.set(tx, ty, 0.05);
        sp.visible = false;
        m.add(sp);
        return sp;
      };
      const r = mk(NOTE_TEXT[(i * 3 + k) % NOTE_TEXT.length], false);
      const g = mk('reviewed', true);
      set.push({ r, g, ty, ph: rnd() * 6 });
    });
    notesBySheet.push({ z: -2.6 - i * gap, set });
  }

  // soft contact shadows behind the nearest sheets
  const shTex = makeShadowTexture();
  const shMat = new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, opacity: 0.5 });
  const shGeo = new THREE.PlaneGeometry(3.5, 4.6);
  sheets.slice(0, 3).forEach((s) => {
    const q = new THREE.Mesh(shGeo, shMat);
    q.position.set(0.16, -0.22, -0.12);
    s.add(q);
  });

  // the accent disc: a glowing orb that anchors the hero stage, then
  // dissolves as the flight begins (DigitalPanda's dot, made 3D)
  const discGroup = new THREE.Group();
  discGroup.position.set(0.3, 1.15, -7.5);
  const discMat = new THREE.MeshBasicMaterial({ color: 0xff4633, transparent: true, opacity: 0.92, depthWrite: false });
  const discMesh = new THREE.Mesh(new THREE.CircleGeometry(1.35, 48), discMat);
  discGroup.add(discMesh);
  const discRing = new THREE.Mesh(
    new THREE.RingGeometry(1.62, 1.68, 64),
    new THREE.MeshBasicMaterial({ color: 0xff4d8d, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide })
  );
  discGroup.add(discRing);
  const discGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture('rgba(255,150,90,.9)', 'rgba(255,77,141,0)'),
    transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  discGlow.scale.set(10, 10, 1);
  discGroup.add(discGlow);
  group.add(discGroup);

  // red ink ribbons that draw themselves as the camera approaches
  const inkMat = new THREE.MeshBasicMaterial({ color: 0xff4633, transparent: true, opacity: 0.9, depthWrite: false });
  const ribbons = [];
  const tunnel = NS * gap;
  for (let i = 0; i < 7; i++) {
    const z = -2 - i * (tunnel / 7);
    const x0 = (small ? (rnd() - 0.5) * 2 : -1.2 + rnd() * 4.2);
    const y0 = (rnd() - 0.5) * 3;
    const len = 1.6 + rnd() * 1.6;
    const pts = [];
    for (let k = 0; k <= 8; k++) {
      pts.push(new THREE.Vector3(x0 + (len * k) / 8, y0 + Math.sin(k * 1.3 + i) * 0.12 + k * 0.02 * (rnd() - 0.3), z + (rnd() - 0.5) * 0.4));
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.016, 5, false);
    const mesh = new THREE.Mesh(g, inkMat);
    group.add(mesh);
    ribbons.push({ g, z, n: g.index.count });
  }

  // warm dust motes drifting through the tunnel
  const N = small ? 150 : 300;
  const pg = new THREE.BufferGeometry();
  const pp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pp[i * 3] = (rnd() - 0.5) * 18;
    pp[i * 3 + 1] = (rnd() - 0.5) * 11;
    pp[i * 3 + 2] = -rnd() * (tunnel + 4);
  }
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const pm = new THREE.PointsMaterial({ color: 0xff9a66, size: 0.04, transparent: true, opacity: 0.45, depthWrite: false });
  const points = new THREE.Points(pg, pm);
  group.add(points);

  return { group, sheets, ribbons, notesBySheet, inkMat, points, shared, gap, NS, geo, disc: { group: discGroup, mat: discMat, ring: discRing, glow: discGlow, baseX: small ? 0.55 : 0.3, baseY: small ? 1.75 : 1.15, baseS: small ? 0.55 : 1 } };
}

const RED = new THREE.Color(0xff4633);
const GREEN = new THREE.Color(0x4fe3a5);

export function QualityGuard({ onDegrade }) {
  return <PerformanceMonitor flipFlops={3} onDecline={() => onDegrade && onDegrade()} />;
}

export default function PaperScene() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const small = size.width < 700;

  const world = useMemo(() => {
    const aniso = Math.min(4, gl.capabilities.getMaxAnisotropy());
    return buildWorld(small, aniso);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [small]);

  const stateRef = useRef({
    lastY: typeof window !== 'undefined' ? window.scrollY : 0,
    vel: 0,
    mx: 0,
    my: 0,
    look: new THREE.Vector3(1.4, 0, -6),
    tmp: new THREE.Vector3(),
    frames: 0,
    acc: 0,
    degraded: false,
    sheetFade: 1,
    zones: null,
  });

  useEffect(() => {
    const st = stateRef.current;
    const onMove = (e) => {
      st.mx = e.clientX / window.innerWidth - 0.5;
      st.my = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    // section zones: sheets hold the hero + story, thin out behind the
    // reading acts (cards / specimen / index) so copy always wins.
    const measure = () => {
      const top = (sel) => {
        const el = document.querySelector(sel);
        return el ? el.getBoundingClientRect().top + window.scrollY : 0;
      };
      const story = document.querySelector('#story');
      st.zones = {
        cardsTop: top('.cards'),
        storyTop: top('#story'),
        storyBottom: story ? top('#story') + story.offsetHeight : 0,
      };
    };
    measure();
    const mTimer = setTimeout(measure, 1200);
    window.addEventListener('resize', measure);
    if (document.fonts) document.fonts.ready.then(measure).catch(() => {});
    const cleanupMeasure = () => {
      clearTimeout(mTimer);
      window.removeEventListener('resize', measure);
    };
    if (document.fonts) {
      document.fonts.load('700 60px Caveat').then(() => {
        world.notesBySheet.forEach((n) =>
          n.set.forEach((o) => {
            paintNote(o.r.material.map);
            paintNote(o.g.material.map);
          })
        );
        if (REDUCED) invalidate();
      }).catch(() => {});
    }
    return () => {
      window.removeEventListener('pointermove', onMove);
      cleanupMeasure();
    };
  }, [world, invalidate]);

  useEffect(() => {
    return () => {
      world.group.traverse((o) => {
        if (o.geometry && o.geometry !== world.geo) o.geometry.dispose();
        if (o.material) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
            if (m.map) m.map.dispose();
            if (m.uniforms?.uMapA) m.uniforms.uMapA.value.dispose();
            if (m.uniforms?.uMapB) m.uniforms.uMapB.value.dispose();
            m.dispose();
          });
        }
      });
      world.geo.dispose();
    };
  }, [world]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt || 1 / 60, 0.05);
    const st = stateRef.current;
    const t = _.clock.elapsedTime;
    const { sheets, ribbons, notesBySheet, inkMat, points, shared, gap, NS } = world;
    const endZ = -(NS - 1) * gap;

    // scroll velocity (smoothed) drives bend + lens punch
    const y = window.scrollY;
    const dy = y - st.lastY;
    st.lastY = y;
    st.vel += (dy - st.vel) * 0.14;
    motion.velocity = st.vel;
    shared.uBend.value = damp(shared.uBend.value, Math.min(Math.abs(st.vel) * 0.011, 0.42), 6, dt);
    shared.uTime.value = t;
    shared.uWipe.value = motion.wipe;
    // zone fade: full in hero + story, a whisper behind reading acts
    let fadeTarget = small ? 0.48 : 1;
    const z = st.zones;
    if (z && z.cardsTop > 0) {
      const vh = window.innerHeight;
      if (y > z.storyTop - vh * 0.4 && y < z.storyBottom) fadeTarget = small ? 0.8 : 0.95;
      else if (y > z.cardsTop - vh * 0.95) fadeTarget = small ? 0.16 : 0.22;
    }
    st.sheetFade = damp(st.sheetFade, fadeTarget, 2.2, dt);
    shared.uFade.value = (REDUCED ? 0.5 : 1) * motion.deskFade * st.sheetFade;

    const p = motion.progress;
    const intro = 1 - motion.gateOpen;
    // heroFactor: 1 at the top of the page, easing out over the first stretch.
    // The camera sits low, looking up at the wordmark stage; the disc burns
    // brightest here and dissolves as the flight begins.
    let hf = clamp01(1 - p * 5.5);
    hf = hf * hf * (3 - 2 * hf);
    const camBaseX = small ? 0 : -1.15;
    const tx = camBaseX + Math.sin(p * Math.PI * 2) * (small ? 0.25 : 0.8) + intro * 1.7 + st.mx * 0.45;
    const ty = Math.sin(p * Math.PI) * 0.45 - intro * 0.9 - st.my * 0.28 - hf * 0.55;
    const tz = 7.2 + (endZ + 5.2 - 7.2) * p + intro * 7.5;
    camera.position.x = damp(camera.position.x, tx, 3.2, dt);
    camera.position.y = damp(camera.position.y, ty, 3.2, dt);
    camera.position.z = damp(camera.position.z, tz, 3.2, dt);
    st.tmp.set(camera.position.x * 0.5 + (small ? 0 : 0.35), camera.position.y * 0.55 + hf * 0.55, camera.position.z - 6);
    st.look.lerp(st.tmp, 1 - Math.exp(-4 * dt));
    camera.lookAt(st.look);
    camera.rotation.z = damp(camera.rotation.z, Math.sin(p * 6.283) * 0.028 - THREE.MathUtils.clamp(st.vel * 0.0014, -0.05, 0.05), 5, dt);

    const fovT = 42 + Math.min(Math.abs(st.vel) * 0.09, 8);
    if (Math.abs(camera.fov - fovT) > 0.02) {
      camera.fov = damp(camera.fov, fovT, 6, dt);
      camera.updateProjectionMatrix();
    }

    // adaptive quality: if the first frames crawl, drop resolution once
    if (!REDUCED && !st.degraded) {
      st.acc += rawDt * 1000;
      st.frames++;
      if (st.frames === 120) {
        if (st.acc / 120 > 26) {
          st.degraded = true;
          gl.setPixelRatio(1);
          world.points.geometry.setDrawRange(0, (small ? 150 : 300) >> 1);
        }
      }
    }

    // disc orb life: pulse + slow ring spin, hero-weighted opacity
    const disc = world.disc;
    if (disc) {
      const pulse = (1 + Math.sin(t * 1.3) * 0.045) * disc.baseS;
      disc.group.scale.set(pulse, pulse, 1);
      disc.group.position.x = disc.baseX + Math.sin(t * 0.3) * 0.25;
      disc.group.position.y = disc.baseY + Math.sin(t * 0.23) * 0.18;
      disc.ring.rotation.z = t * 0.15;
      disc.mat.opacity = 0.92 * hf;
      disc.glow.material.opacity = 0.5 * hf;
      disc.ring.material.opacity = 0.5 * hf;
      disc.group.visible = hf > 0.02;
    }

    const bendRot = THREE.MathUtils.clamp(st.vel * 0.005, -0.28, 0.28);
    // during the story the arc parts stage-right so captions stay clear
    let storyPush = clamp01((p - 0.36) / 0.19);
    storyPush = storyPush * storyPush * (3 - 2 * storyPush);
    for (const s of sheets) {
      const u = s.userData;
      s.position.y = u.y + Math.sin(t * 0.9 + u.p) * 0.13 - hf * 0.85;
      s.position.x = u.x + Math.sin(t * 0.55 + u.p * 1.7) * 0.05 + (small ? 0 : storyPush * 3.4);
      s.rotation.z = u.rz + Math.sin(t * 0.6 + u.p) * 0.045;
      s.rotation.x = u.rx + bendRot;
    }

    inkMat.color.lerpColors(RED, GREEN, motion.wipe);
    let nearestRibbon = Infinity;
    for (const r of ribbons) {
      let q = clamp01(1 - (camera.position.z - r.z - 2) / 9);
      q = q * q * (3 - 2 * q);
      r.g.setDrawRange(0, Math.floor((r.n * q) / 3) * 3);
      nearestRibbon = Math.min(nearestRibbon, Math.abs(camera.position.z - r.z));
    }
    // ribbons dissolve just before the camera passes through them
    inkMat.opacity = 0.9 * clamp01((nearestRibbon - 1.1) / 2.2);

    points.rotation.z = t * 0.03;
    points.position.x = st.mx * 0.5;

    const w = motion.wipe;
    for (const n of notesBySheet) {
      const d = Math.abs(camera.position.z - n.z);
      const f = (1 - clamp01((d - 4.5) / 6)) * clamp01((d - 1.6) / 1.4);
      const on = f > 0.01;
      for (const o of n.set) {
        o.r.visible = o.g.visible = on;
        if (!on) continue;
        o.r.material.opacity = f * clamp01(1 - (w - 0.28) / 0.3) * 0.9;
        o.g.material.opacity = f * clamp01((w - 0.55) / 0.3) * 0.9;
        const bob = Math.sin(t * 1.3 + o.ph) * 0.025;
        o.r.position.y = o.ty + bob;
        o.g.position.y = o.ty + bob;
      }
    }
  });

  return <primitive object={world.group} />;
}
