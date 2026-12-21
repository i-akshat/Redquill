import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Float, Sparkles, Environment, useGLTF } from '@react-three/drei';

const QUILL_MODEL_URL = `${import.meta.env.BASE_URL}models/quill.glb`;
function GltfQuill() {
  const { scene } = useGLTF(QUILL_MODEL_URL);
  const obj = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((o) => { if (o.isMesh) o.material.envMapIntensity = 1.3; });
    return c;
  }, [scene]);
  return (
    <group scale={0.8}>
      <primitive object={obj} />
    </group>
  );
}
useGLTF.preload(QUILL_MODEL_URL);
import * as THREE from 'three';
import { motion, REDUCED, clamp01, damp, lerp } from '../store';
import { makeGlowTexture, makeDiscMaterial, makeAtmosphereMaterial } from './textures';

const HDRI_URL = `${import.meta.env.BASE_URL}hdrs/art_studio_1k.hdr`;

const GRAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const GRAD_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0; float a = 0.55;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}
void main() {
  vec2 p = vUv * 3.0 + vec2(uTime * 0.028, -uTime * 0.019);
  float n = fbm(p);
  vec3 col = mix(vec3(0.015, 0.015, 0.015), vec3(0.30, 0.05, 0.02), smoothstep(0.25, 0.78, n));
  col = mix(col, vec3(0.36, 0.07, 0.05), smoothstep(0.55, 0.95, fbm(p * 1.4 + 7.0)) * 0.5);
  float vig = smoothstep(1.05, 0.32, length(vUv - 0.5) * 1.45);
  col *= mix(0.5, 1.0, vig);
  gl_FragColor = vec4(col, 1.0);
}`;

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
    const gradMat = new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime },
      vertexShader: GRAD_VERT,
      fragmentShader: GRAD_FRAG,
      depthWrite: false,
    });
    const atmosMat = makeAtmosphereMaterial(shared);
    return { shared, discMat, ribbonGeo, glowTex, gradMat, atmosMat };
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
      built.gradMat.dispose();
      built.atmosMat.dispose();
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
      const gx = state.size.width < 700 ? 0.35 : 2.15;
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
    const discX = state.size.width < 700 ? 0.35 : 2.15;
    const cz = lerp(9.4, 3.1, open) + (state.size.width < 700 ? 2.6 : 0);
    const cx = lerp(mx * 0.8, discX, open);
    const cy = lerp(0.35 - my * 0.5, 0.1, open);
    camera.position.x = damp(camera.position.x, cx, 3.2, dt);
    camera.position.y = damp(camera.position.y, cy, 3.2, dt);
    camera.position.z = damp(camera.position.z, cz, 3.2, dt);
    camera.lookAt(lerp(0.4, discX, open), lerp(0.2, 0.05, open), 0);
    camera.fov = damp(camera.fov, lerp(42, 36, open), 4, dt);
    camera.updateProjectionMatrix();
  });

  const quillFallback = (
    <>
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
    </>
  );
  const quill = (
    <group ref={quillRef} position={[1.9, 0.15, 0.55]} rotation={[0.15, 0.25, -0.68]}>
      <Suspense fallback={quillFallback}>
        <GltfQuill />
      </Suspense>
    </group>
  );

  return (
    <>
      <Suspense fallback={null}>
        <Environment files={HDRI_URL} resolution={64} frames={1} />
      </Suspense>
      <ambientLight intensity={0.6} />
      <directionalLight position={[-5, 4, 6]} intensity={1.1} color="#9db4ff" />
      <pointLight position={[3, 2, 4]} intensity={28} distance={16} decay={2} color="#ffb37a" />
      <pointLight position={[-2.5, -1.5, 3]} intensity={10} distance={12} decay={2} color="#ff7a3d" />
      {/* ShaderGradient-style animated backdrop */}
      <mesh position={[0, 0, -7]} material={built.gradMat}>
        <planeGeometry args={[38, 22]} />
      </mesh>
      <group ref={groupRef} position={[2.15, -0.1, 0]} scale={0.82}>
        <sprite scale={[9, 9, 1]}>
          <spriteMaterial map={built.glowTex} transparent opacity={0.45} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        <mesh material={built.discMat}>
          <sphereGeometry args={[1.7, 64, 48]} />
        </mesh>
        <mesh material={built.atmosMat}>
          <sphereGeometry args={[2.08, 48, 32]} />
        </mesh>
        <mesh ref={ring1Ref}>
          <torusGeometry args={[2.2, 0.018, 8, 140]} />
          <meshBasicMaterial color="#ff5a36" transparent opacity={0.65} depthWrite={false} />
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
