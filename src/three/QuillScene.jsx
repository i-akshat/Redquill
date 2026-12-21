import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Float, Sparkles, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { REDUCED } from '../store';
import { makeGlowTexture } from './textures';
import ErrorBoundary from '../components/ErrorBoundary';

const QUILL_MODEL_URL = `${import.meta.env.BASE_URL}models/quill.glb`;

// The GLB quill (procedurally modelled, exported by scripts/make-glb.mjs).
function GltfQuill() {
  const { scene } = useGLTF(QUILL_MODEL_URL);
  const obj = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((o) => { if (o.isMesh) o.material.envMapIntensity = 1.25; });
    return c;
  }, [scene]);
  return (
    <group scale={0.62}>
      <primitive object={obj} />
    </group>
  );
}
useGLTF.preload(QUILL_MODEL_URL);

function QuillSet() {
  const groupRef = useRef(null);
  const discRef = useRef(null);
  const ringRef = useRef(null);
  const mouseRef = useRef({ x: 0, y: 0 });
  const gl = useThree((s) => s.gl);

  const glowTex = useMemo(() => makeGlowTexture('rgba(255,150,90,.9)', 'rgba(255,77,141,0)'), []);

  useEffect(() => {
    const onMove = (e) => {
      mouseRef.current.x = e.clientX / window.innerWidth - 0.5;
      mouseRef.current.y = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => () => glowTex.dispose(), [glowTex]);
  useEffect(() => () => { gl?.dispose(); }, [gl]);

  useFrame((state, rawDt) => {
    const t = state.clock.elapsedTime;
    const g = groupRef.current;
    if (g) {
      g.rotation.y = Math.sin(t * 0.45) * 0.22 + mouseRef.current.x * 0.5;
      g.rotation.x = Math.sin(t * 0.3) * 0.06 - mouseRef.current.y * 0.25;
    }
    if (discRef.current) {
      const s = 1 + Math.sin(t * 1.4) * 0.045;
      discRef.current.scale.set(s, s, 1);
    }
    if (ringRef.current) ringRef.current.rotation.z = t * 0.12;
  });

  const inner = (
    <group ref={groupRef}>
      {/* the accent disc + halo ring (DigitalPanda dot, made 3D) */}
      <sprite scale={[5.2, 5.2, 1]}>
        <spriteMaterial map={glowTex} transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <mesh ref={discRef}>
        <circleGeometry args={[1.05, 48]} />
        <meshBasicMaterial color="#ff3d00" transparent opacity={0.95} depthWrite={false} />
      </mesh>
      <mesh ref={ringRef} position={[0, 0, -0.02]}>
        <ringGeometry args={[1.32, 1.38, 64]} />
        <meshBasicMaterial color="#ff4d1a" transparent opacity={0.55} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* the quill: GLB asset when loaded, procedural build as fallback */}
      <group position={[0.15, 0.1, 0.35]} rotation={[0.15, 0.2, -0.68]}>
        <Suspense fallback={
          <>
            <mesh scale={[0.17, 1.5, 0.05]} position={[0, 0.62, 0]}>
              <sphereGeometry args={[0.5, 20, 14]} />
              <meshStandardMaterial color="#f6ecd8" roughness={0.85} emissive="#2a1208" emissiveIntensity={0.55} />
            </mesh>
            <mesh position={[0, -0.3, 0.01]}>
              <cylinderGeometry args={[0.015, 0.028, 2.4, 8]} />
              <meshStandardMaterial color="#dcc79f" roughness={0.6} />
            </mesh>
            <mesh position={[0, -1.42, 0.01]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.045, 0.22, 10]} />
              <meshStandardMaterial color="#ff4633" roughness={0.4} emissive="#5c0d05" emissiveIntensity={0.7} />
            </mesh>
          </>
        }>
          <GltfQuill />
        </Suspense>
      </group>
    </group>
  );

  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight position={[-4, 3, 5]} intensity={1.1} color="#9db4ff" />
      <pointLight position={[2.5, 1.5, 3.5]} intensity={26} distance={14} decay={2} color="#ff7a3d" />
      <pointLight position={[-2, -1, 3]} intensity={10} distance={12} decay={2} color="#ffa03d" />
      {REDUCED ? inner : <Float speed={1.4} rotationIntensity={0.3} floatIntensity={0.65}>{inner}</Float>}
      <Sparkles count={70} scale={[5, 5, 2]} size={3} speed={REDUCED ? 0 : 0.4} color="#ffa03d" opacity={0.8} />
    </>
  );
}

export default function QuillStage() {
  const wrapRef = useRef(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (REDUCED) { setLive(true); return undefined; }
    const el = wrapRef.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(
      (entries) => setLive(entries[0].isIntersecting),
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className="quill-stage" ref={wrapRef} aria-hidden="true">
      <ErrorBoundary>
      <Canvas
        frameloop={REDUCED ? 'demand' : live ? 'always' : 'never'}
        dpr={[1, 1.75]}
        camera={{ fov: 38, position: [0, 0, 6], near: 0.1, far: 30 }}
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
        onCreated={(state) => {
          if (REDUCED) state.invalidate();
          state.gl.toneMapping = THREE.ACESFilmicToneMapping;
          state.gl.toneMappingExposure = 1.15;
          state.gl.outputColorSpace = THREE.SRGBColorSpace;
        }}
      >
        <QuillSet />
      </Canvas>
      </ErrorBoundary>
    </div>
  );
}
