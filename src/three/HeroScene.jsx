import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { motion, REDUCED, clamp01 } from '../store';
import { makeGlowTexture, makeNoteTexture, makeRnd } from './textures';

const NOTE_WORDS = ['SQL injection', 'weak hash', 'logs password', 'eval()', 'off by one', 'no timeout'];

function backOut(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function HeroSet() {
  const groupRef = useRef(null);
  const discRef = useRef(null);
  const ring1Ref = useRef(null);
  const ring2Ref = useRef(null);
  const orbitRef = useRef(null);
  const gl = useThree((s) => s.gl);
  const mouseRef = useRef({ x: 0, y: 0 });

  const built = useMemo(() => {
    const aniso = Math.min(4, gl.capabilities.getMaxAnisotropy());
    const rnd = makeRnd(99);
    const glowTex = makeGlowTexture('rgba(255,160,95,.95)', 'rgba(255,77,141,0)');

    // orbiting margin notes on tilted pivot rings
    const pivots = NOTE_WORDS.map((word, i) => {
      const tex = makeNoteTexture(word, false, aniso);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      sp.scale.set(1.15, 0.29, 1);
      const radius = 2.5 + (i % 3) * 0.45;
      const pivot = new THREE.Group();
      pivot.rotation.x = -0.35 - (i % 3) * 0.22;
      pivot.rotation.z = (rnd() - 0.5) * 0.4;
      sp.position.set(radius, (rnd() - 0.5) * 0.5, 0);
      pivot.add(sp);
      return { pivot, mat, speed: (0.14 + (i % 3) * 0.05) * (i % 2 ? -1 : 1), phase: rnd() * Math.PI * 2 };
    });

    // swirling dust ring
    const N = 260;
    const pg = new THREE.BufferGeometry();
    const pp = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 1.9 + rnd() * 1.9;
      pp[i * 3] = Math.cos(a) * r;
      pp[i * 3 + 1] = Math.sin(a) * r * 0.42 + (rnd() - 0.5) * 0.7;
      pp[i * 3 + 2] = (rnd() - 0.5) * 1.6;
    }
    pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
    const dust = new THREE.Points(pg, new THREE.PointsMaterial({
      color: 0xffa03d, size: 0.035, transparent: true, opacity: 0.55, depthWrite: false,
    }));

    // an ink ribbon loop that never quite closes
    const pts = [];
    for (let k = 0; k <= 40; k++) {
      const a = (k / 40) * Math.PI * 1.82;
      pts.push(new THREE.Vector3(Math.cos(a) * 2.25, Math.sin(a) * 0.95, Math.sin(a * 2) * 0.22));
    }
    const ribbonGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.018, 6, false);
    const ribbon = new THREE.Mesh(ribbonGeo, new THREE.MeshBasicMaterial({
      color: 0xff4633, transparent: true, opacity: 0.85, depthWrite: false,
    }));
    ribbon.rotation.x = 0.5;

    return { pivots, dust, ribbon, ribbonGeo, glowTex };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onMove = (e) => {
      mouseRef.current.x = e.clientX / window.innerWidth - 0.5;
      mouseRef.current.y = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    return () => {
      built.pivots.forEach((p) => { p.mat.map?.dispose(); p.mat.dispose(); });
      built.dust.geometry.dispose();
      built.dust.material.dispose();
      built.ribbonGeo.dispose();
      built.ribbon.material.dispose();
      built.glowTex.dispose();
    };
  }, [built]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt || 1 / 60, 0.05);
    const t = state.clock.elapsedTime;
    const hi = REDUCED ? 1 : motion.heroIn;
    const ease = backOut(clamp01(hi));
    const g = groupRef.current;
    if (g) {
      const aspectK = state.size.width < 700 ? 0.55 : 1;
      const s = Math.max(ease, 0.0001) * 0.62 * aspectK;
      g.scale.set(s, s, s);
      g.rotation.y += dt * 0.05 * hi;
      g.position.x = mouseRef.current.x * 0.5;
      g.position.y = 0.85 - mouseRef.current.y * 0.35;
    }
    if (discRef.current) {
      const pulse = 1 + Math.sin(t * 1.25) * 0.04;
      discRef.current.scale.set(pulse, pulse, 1);
    }
    if (ring1Ref.current) { ring1Ref.current.rotation.z = t * 0.18; ring1Ref.current.rotation.x = 1.15 + Math.sin(t * 0.3) * 0.08; }
    if (ring2Ref.current) { ring2Ref.current.rotation.z = -t * 0.12; ring2Ref.current.rotation.y = 0.5 + Math.cos(t * 0.24) * 0.1; }
    if (orbitRef.current) orbitRef.current.rotation.y = t * 0.06 * hi;
    built.ribbon.rotation.z = t * 0.1 * hi;
    built.ribbon.material.opacity = 0.85 * hi;
    built.dust.rotation.z = t * 0.05 * hi;
    built.dust.material.opacity = 0.55 * hi;
    for (const p of built.pivots) {
      p.pivot.rotation.y = t * p.speed * (0.25 + 0.75 * hi) + p.phase;
      p.mat.opacity = 0.8 * hi;
    }
    // camera dolly-in tied to the intro
    state.camera.position.z = 10.4 - hi * 1.6 + (state.size.width < 700 ? 2.2 : 0);
    state.camera.position.x = mouseRef.current.x * 0.7;
    state.camera.position.y = 0.3 - mouseRef.current.y * 0.45;
    state.camera.lookAt(0, 0.25, 0);
  });

  return (
    <group ref={groupRef} position={[0, 0.25, 0]}>
      <sprite scale={[8.5, 8.5, 1]}>
        <spriteMaterial map={built.glowTex} transparent opacity={REDUCED ? 0.4 : 0.5} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <mesh ref={discRef}>
        <circleGeometry args={[1.5, 56]} />
        <meshBasicMaterial color="#ff4633" transparent opacity={0.96} depthWrite={false} />
      </mesh>
      <mesh ref={ring1Ref}>
        <torusGeometry args={[1.95, 0.016, 8, 120]} />
        <meshBasicMaterial color="#ff4d8d" transparent opacity={0.7} depthWrite={false} />
      </mesh>
      <mesh ref={ring2Ref}>
        <torusGeometry args={[2.3, 0.012, 8, 120]} />
        <meshBasicMaterial color="#ffa03d" transparent opacity={0.55} depthWrite={false} />
      </mesh>
      <primitive object={built.ribbon} />
      <primitive object={built.dust} />
      <group ref={orbitRef}>
        {built.pivots.map((p, i) => <primitive key={i} object={p.pivot} />)}
      </group>
      <Sparkles count={80} scale={[9, 6, 3]} size={3} speed={REDUCED ? 0 : 0.35} color="#ffa03d" opacity={0.75} />
    </group>
  );
}

export default function HeroStage() {
  const wrapRef = useRef(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (REDUCED) { setLive(true); return undefined; }
    const el = wrapRef.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(
      (entries) => setLive(entries[0].isIntersecting),
      { threshold: 0.02 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className="hero-stage" ref={wrapRef} aria-hidden="true">
      <Canvas
        frameloop={REDUCED ? 'demand' : live ? 'always' : 'never'}
        dpr={[1, 1.75]}
        camera={{ fov: 40, position: [0, 0.3, 9.2], near: 0.1, far: 40 }}
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
        onCreated={(state) => { if (REDUCED) state.invalidate(); }}
      >
        <HeroSet />
      </Canvas>
    </div>
  );
}
