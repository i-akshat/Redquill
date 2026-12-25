import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Environment, Float, Sparkles, useGLTF } from '@react-three/drei';
import { EffectComposer, Bloom, DepthOfField } from '@react-three/postprocessing';
import * as THREE from 'three';
import { REDUCED } from '../store';

const HDRI_URL = `${import.meta.env.BASE_URL}hdrs/art_studio_1k.hdr`;
const QUILL_MODEL_URL = `${import.meta.env.BASE_URL}models/quill.glb`;

const TERRAIN_VERT = /* glsl */ `
uniform float uTime;
uniform float uMode;
varying float vElev;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  float w1 = sin(p.x * 1.15 + uTime * 0.85) * cos(p.y * 1.05 - uTime * 0.65);
  float w2 = sin((p.x + p.y) * 2.1 - uTime * 1.2) * 0.35;
  float elev = (w1 + w2) * (0.42 + uMode * 0.14);
  p.z += elev;
  vElev = elev;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const TERRAIN_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uColorA;
uniform vec3 uColorB;
varying float vElev;
varying vec2 vUv;
void main() {
  float contour = smoothstep(0.05, 0.0, abs(fract(vElev * 5.0) - 0.5));
  float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x)
             * smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
  vec3 col = mix(uColorA, uColorB, clamp(vElev * 0.8 + 0.5, 0.0, 1.0));
  col += uColorB * contour * 0.75;
  float alpha = (0.28 + contour * 0.55) * edge;
  gl_FragColor = vec4(col, alpha);
}`;

const CURL_VERT = /* glsl */ `
attribute float aSeed;
uniform float uTime;
varying float vAlpha;
void main() {
  vec3 p = position;
  float t = uTime * 0.45 + aSeed * 6.2831;
  p.x += sin(p.y * 1.6 + t) * 0.35;
  p.y += cos(p.z * 1.4 - t * 0.8) * 0.25;
  p.z += sin(p.x * 1.3 + t * 0.6) * 0.3;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (2.4 + aSeed * 2.2) * (6.0 / -mv.z);
  vAlpha = 0.45 + 0.45 * sin(t * 1.5);
}`;

const CURL_FRAG = /* glsl */ `
uniform vec3 uColorB;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.0, d) * vAlpha;
  gl_FragColor = vec4(uColorB * 1.35, a);
}`;

function CraftQuill() {
  const { scene } = useGLTF(QUILL_MODEL_URL);
  const obj = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((o) => { if (o.isMesh) o.material.envMapIntensity = 1.4; });
    return c;
  }, [scene]);
  return <primitive object={obj} scale={0.95} />;
}

const CAM_PRESETS = [
  [0, 0.55, 5.6],
  [2.3, 0.12, 4.4],
  [0, 3.6, 3.2],
];

export default function CraftScene({ mode = 0, camIdx = 0, wireframe = false }) {
  const matRef = useRef(null);
  const polyRef = useRef(null);
  const camGoal = useMemo(() => new THREE.Vector3(0, 0.55, 5.6), []);

  const uniforms = useMemo(() => ({
    uTime: { value: 0 },
    uMode: { value: 0 },
    uColorA: { value: new THREE.Color('#240d09') },
    uColorB: { value: new THREE.Color('#ff3d00') },
  }), []);

  const inkwellGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.01, -0.45),
      new THREE.Vector2(0.42, -0.45),
      new THREE.Vector2(0.48, -0.15),
      new THREE.Vector2(0.36, 0.22),
      new THREE.Vector2(0.24, 0.34),
      new THREE.Vector2(0.28, 0.42),
    ];
    return new THREE.LatheGeometry(pts, 32);
  }, []);

  const curlGeo = useMemo(() => {
    const N = 360;
    const pos = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 6;
      const r = 1.1 + ((i * 17) % 100) / 60;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = (((i * 29) % 100) / 100 - 0.5) * 2.2;
      pos[i * 3 + 2] = Math.sin(a) * r * 0.7;
      seed[i] = ((i * 37) % 100) / 100;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    return g;
  }, []);

  useEffect(() => () => {
    inkwellGeo.dispose();
    curlGeo.dispose();
  }, [inkwellGeo, curlGeo]);

  useEffect(() => {
    if (!matRef.current) return;
    if (mode === 0) {
      matRef.current.uniforms.uColorA.value.set('#240d09');
      matRef.current.uniforms.uColorB.value.set('#ff3d00');
    } else if (mode === 1) {
      matRef.current.uniforms.uColorA.value.set('#1f180b');
      matRef.current.uniforms.uColorB.value.set('#c9a227');
    } else {
      matRef.current.uniforms.uColorA.value.set('#0a2417');
      matRef.current.uniforms.uColorB.value.set('#34c47c');
    }
  }, [mode]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt || 1 / 60, 0.05);
    const t = state.clock.elapsedTime;
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = REDUCED ? 0 : t;
      matRef.current.uniforms.uMode.value += (mode - matRef.current.uniforms.uMode.value) * (1 - Math.exp(-5 * dt));
    }
    if (polyRef.current && !REDUCED) {
      polyRef.current.rotation.y = t * 0.25;
      polyRef.current.rotation.x = Math.sin(t * 0.35) * 0.18;
    }
    const preset = CAM_PRESETS[camIdx] || CAM_PRESETS[0];
    camGoal.set(preset[0], preset[1], preset[2]);
    state.camera.position.lerp(camGoal, REDUCED ? 1 : 1 - Math.exp(-4.5 * dt));
    state.camera.lookAt(0, -0.15, 0);
  });

  return (
    <>
      <Suspense fallback={null}>
        <Environment files={HDRI_URL} resolution={64} frames={1} />
      </Suspense>
      <ambientLight intensity={0.45} />
      <pointLight position={[3, 4, 4]} intensity={20} color="#ff8a3d" />
      <pointLight position={[-4, -2, 3]} intensity={14} color="#34c47c" />

      <mesh rotation={[-Math.PI * 0.36, 0, 0]} position={[0, -1.05, -0.4]}>
        <planeGeometry args={[12, 8, 64, 48]} />
        <shaderMaterial
          ref={matRef}
          uniforms={uniforms}
          vertexShader={TERRAIN_VERT}
          fragmentShader={TERRAIN_FRAG}
          transparent
          depthWrite={false}
          wireframe={wireframe}
          side={THREE.DoubleSide}
        />
      </mesh>

      <group ref={polyRef} position={[0, 0.35, 0]}>
        <Float speed={REDUCED ? 0 : 1.5} rotationIntensity={0.35} floatIntensity={0.4}>
          <Suspense fallback={null}>
            <group position={[0.25, -0.1, 0.4]} rotation={[0.2, 0.4, -0.45]}>
              <CraftQuill />
            </group>
          </Suspense>
          <mesh position={[-1.4, 0.5, -0.3]}>
            <icosahedronGeometry args={[0.42, 0]} />
            <meshPhysicalMaterial
              color="#ff8a3d"
              metalness={0.1}
              roughness={0.08}
              transmission={0.75}
              ior={1.52}
              iridescence={0.9}
              thickness={0.7}
            />
          </mesh>
          <group position={[-0.72, -0.38, 0.25]}>
            <mesh geometry={inkwellGeo}>
              <meshPhysicalMaterial
                color="#1c1917"
                metalness={0.15}
                roughness={0.08}
                transmission={0.68}
                ior={1.52}
                thickness={0.65}
              />
            </mesh>
            <mesh position={[0, 0.14, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.26, 24]} />
              <meshStandardMaterial color="#ff3d00" emissive="#ff3d00" emissiveIntensity={0.8} roughness={0.15} />
            </mesh>
          </group>
          <mesh rotation={[Math.PI * 0.35, 0.3, 0]}>
            <torusGeometry args={[1.68, 0.015, 16, 96]} />
            <meshStandardMaterial color="#c9a227" metalness={0.9} roughness={0.22} />
          </mesh>
          <mesh position={[1.45, 0.65, -0.5]}>
            <octahedronGeometry args={[0.34, 0]} />
            <meshPhysicalMaterial
              color="#c9a227"
              metalness={0.25}
              roughness={0.12}
              transmission={0.65}
              ior={1.48}
              iridescence={0.8}
            />
          </mesh>
        </Float>
      </group>

      <points geometry={curlGeo}>
        <shaderMaterial
          uniforms={uniforms}
          vertexShader={CURL_VERT}
          fragmentShader={CURL_FRAG}
          transparent
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>

      <Sparkles count={REDUCED ? 15 : 65} scale={[9, 5, 5]} size={2.8} speed={REDUCED ? 0 : 0.35} color="#ffa03d" opacity={0.5} />
      {!REDUCED && (
        <EffectComposer multisampling={0}>
          <DepthOfField focusDistance={0.012 + camIdx * 0.008} focalLength={0.035} bokehScale={1.8} />
          <Bloom intensity={0.32} luminanceThreshold={0.68} luminanceSmoothing={0.35} mipmapBlur />
        </EffectComposer>
      )}
    </>
  );
}
