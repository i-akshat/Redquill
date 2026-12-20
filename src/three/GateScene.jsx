import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Float, Sparkles, Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { motion, REDUCED, clamp01, damp, lerp } from '../store';
import { makeGlowTexture, makeDiscMaterial } from './textures';

// The opening act, rebuilt around the orb (no book, no pages): a hot cracked
// disc with gyroscope rings and a quill resting against it. The red ribbon
// arcs around the disc and draws itself with loader progress; entering
// dollies the camera into the disc's face, continuing into the hero world.
export default function GateScene() {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const groupRef = useRef(null);
  const ring1Ref = useRef(null);
  const ring2Ref = useRef(null);
  const ribbonRef = useRef(null);
  const quillRef = useRef(null);
  const mouseRef = useRef({ x: 0, y: 0 });

  const built = useMemo(() => {
    const shared = { uTime: { value: 0 }, uHeal: { value: 0 }, uOpacity: { value: 1 } };
    const discMat = makeDiscMaterial(shared);

    // ribbon arc wrapping ~300 degrees around the disc
    const pts = [];
    for (let k = 0; k <= 48; k++) {
      const a = -0.5 + (k / 48) * Math.PI * 1.75;
      pts.push(new THREE.Vector3(Math.cos(a) * 2.2, Math.sin(a) * 2.2, 0.16));
    }
    const ribbonGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.026, 6, false);
    const glowTex = makeGlowTexture('rgba(255,160,95,.95)', 'rgba(255,77,141,0)');
    return { shared, discMat, ribbonGeo, glowTex };
  }, []);

  useEffect(() => {
    const onMove = (e) => {
      mouseRef.current.x = e.clientX / window.innerWidth - 0.5;
      mouseRef.current.y = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    if (REDUCED) invalidate();
    return () => window.removeEventListener('pointermove', onMove);
  }, [invalidate]);

  useEffect(() => {
    return () => {
      built.discMat.dispose();
      built.ribbonGeo.dispose();
      built.glowTex.dispose();
    };
  }, [built]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt || 1 / 60, 0.05);
    const t = state.clock.elapsedTime;
    const open = motion.gateOpen;
    const mx = mouseRef.current.x;
    const my = mouseRef.current.y;
    built.shared.uTime.value = t;

    const g = groupRef.current;
    if (g) {
      g.rotation.y = damp(g.rotation.y, -0.18 + mx * 0.3 + open * 0.1, 3, dt);
      g.rotation.x = Math.sin(t * 0.35) * 0.03 - my * 0.12;
      g.position.y = damp(g.position.y, lerp(-0.1, 0.15, open), 3, dt);
      const gx = state.size.width < 700 ? 0.35 : 1.35;
      g.position.x = damp(g.position.x, gx, 4, dt);
    }
    if (ring1Ref.current) { ring1Ref.current.rotation.z = t * 0.16; ring1Ref.current.rotation.x = 1.12 + Math.sin(t * 0.3) * 0.07; }
    if (ring2Ref.current) { ring2Ref.current.rotation.z = -t * 0.11; ring2Ref.current.rotation.y = 0.5 + Math.cos(t * 0.22) * 0.1; }

    const ribbon = ribbonRef.current;
    if (ribbon) {
      const qq = clamp01(Math.max(motion.gateProgress, open));
      const count = ribbon.geometry.index.count;
      ribbon.geometry.setDrawRange(0, Math.floor((count * qq) / 3) * 3);
    }

    const quill = quillRef.current;
    if (quill) {
      quill.position.y = 0.15 + open * 0.7 + (REDUCED ? 0 : Math.sin(t * 1.05) * 0.05);
      quill.rotation.z = -0.68 + open * 0.5;
    }

    // fly into the disc face as the gate opens
    const cz = lerp(9.4, 3.1, open) + (state.size.width < 700 ? 2.6 : 0);
    const cx = lerp(mx * 0.8, 1.35, open);
    const cy = lerp(0.35 - my * 0.5, 0.1, open);
    camera.position.x = damp(camera.position.x, cx, 3.2, dt);
    camera.position.y = damp(camera.position.y, cy, 3.2, dt);
    camera.position.z = damp(camera.position.z, cz, 3.2, dt);
    camera.lookAt(lerp(0.4, 1.35, open), lerp(0.2, 0.05, open), 0);
    camera.fov = damp(camera.fov, lerp(42, 36, open), 4, dt);
    camera.updateProjectionMatrix();
  });

  const quill = (
    <group ref={quillRef} position={[1.9, 0.15, 0.55]} rotation={[0.15, 0.25, -0.68]}>
      <mesh scale={[0.15, 1.35, 0.045]} position={[0, 0.55, 0]}>
        <sphereGeometry args={[0.5, 20, 14]} />
        <meshStandardMaterial color="#f6ecd8" roughness={0.85} emissive="#2a1208" emissiveIntensity={0.55} />
      </mesh>
      <mesh position={[0, -0.35, 0.01]}>
        <cylinderGeometry args={[0.016, 0.03, 2.5, 8]} />
        <meshStandardMaterial color="#dcc79f" roughness={0.6} />
      </mesh>
      <mesh position={[0, -1.5, 0.01]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.05, 0.26, 10]} />
        <meshStandardMaterial color="#ff4633" roughness={0.4} emissive="#5c0d05" emissiveIntensity={0.7} />
      </mesh>
    </group>
  );

  return (
    <>
      <Environment resolution={64} frames={1}>
        <group rotation={[-Math.PI / 3, 0, 1]}>
          <Lightformer form="circle" intensity={5} position={[0, 5, -9]} scale={2} color="#ff8a5c" />
          <Lightformer form="rect" intensity={2} position={[-5, 1, -1]} scale={[3, 1.5, 1]} color="#ff4d8d" />
        </group>
      </Environment>
      <ambientLight intensity={0.6} />
      <directionalLight position={[-5, 4, 6]} intensity={1.1} color="#9db4ff" />
      <pointLight position={[3, 2, 4]} intensity={28} distance={16} decay={2} color="#ffb37a" />
      <pointLight position={[-2.5, -1.5, 3]} intensity={10} distance={12} decay={2} color="#ff4d8d" />
      <group ref={groupRef} position={[1.35, -0.1, 0]}>
        <sprite scale={[9, 9, 1]}>
          <spriteMaterial map={built.glowTex} transparent opacity={0.45} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        <mesh material={built.discMat}>
          <circleGeometry args={[1.7, 64]} />
        </mesh>
        <mesh ref={ring1Ref}>
          <torusGeometry args={[2.2, 0.018, 8, 140]} />
          <meshBasicMaterial color="#ff4d8d" transparent opacity={0.65} depthWrite={false} />
        </mesh>
        <mesh ref={ring2Ref}>
          <torusGeometry args={[2.55, 0.013, 8, 140]} />
          <meshBasicMaterial color="#ffa03d" transparent opacity={0.5} depthWrite={false} />
        </mesh>
        <mesh ref={ribbonRef} geometry={built.ribbonGeo}>
          <meshBasicMaterial color="#ff4633" />
        </mesh>
        {REDUCED ? quill : <Float speed={1.5} rotationIntensity={0.25} floatIntensity={0.55}>{quill}</Float>}
      </group>
      <Sparkles count={110} scale={[11, 7, 5]} position={[0, 0, -1]} size={3.2} speed={0.35} color="#ffb37a" opacity={0.75} />
    </>
  );
}
