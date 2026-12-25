import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Environment, Float, Sparkles } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import { REDUCED } from '../store';

const HDRI_URL = `${import.meta.env.BASE_URL}hdrs/art_studio_1k.hdr`;

const SHIELD_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const SHIELD_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uAccent;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
void main() {
  float fres = pow(1.0 - max(0.0, dot(normalize(vN), normalize(vV))), 2.1);
  float scan = smoothstep(0.08, 0.0, abs(fract(vUv.y * 4.0 - uTime * 0.4) - 0.5));
  float grid = smoothstep(0.04, 0.0, abs(fract(vUv.x * 16.0) - 0.5)) * 0.35;
  vec3 col = uAccent * (fres * 1.4 + scan * 0.85 + grid);
  float a = clamp(fres * 0.65 + scan * 0.35 + 0.06, 0.0, 0.85);
  gl_FragColor = vec4(col, a);
}`;

const CAT_COLORS = ['#ff3d00', '#ff8a3d', '#c9a227', '#34c47c'];

export default function LabScene({ activeCat = 0 }) {
  const rigRef = useRef(null);
  const shieldMatRef = useRef(null);
  const beaconRefs = useRef([]);

  const uniforms = useMemo(() => ({
    uTime: { value: 0 },
    uAccent: { value: new THREE.Color(CAT_COLORS[0]) },
  }), []);

  useEffect(() => {
    if (shieldMatRef.current) {
      shieldMatRef.current.uniforms.uAccent.value.set(CAT_COLORS[activeCat] || CAT_COLORS[0]);
    }
  }, [activeCat]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt || 1 / 60, 0.05);
    const t = state.clock.elapsedTime;
    if (shieldMatRef.current) {
      shieldMatRef.current.uniforms.uTime.value = REDUCED ? 0 : t;
    }
    if (rigRef.current && !REDUCED) {
      rigRef.current.rotation.y = t * 0.22;
      rigRef.current.rotation.x = Math.sin(t * 0.3) * 0.14;
    }
    beaconRefs.current.forEach((m, idx) => {
      if (!m) return;
      const target = idx === activeCat ? 1.45 : 0.92;
      m.scale.lerp(new THREE.Vector3(target, target, target), 1 - Math.exp(-7 * dt));
      if (!REDUCED) m.rotation.y = t * 0.8 + idx;
    });
  });

  const beacons = [
    [2.1, 0.55, 0],
    [-2.1, 0.55, 0],
    [0, 0.55, 2.1],
    [0, 0.55, -2.1],
  ];

  return (
    <>
      <Suspense fallback={null}>
        <Environment files={HDRI_URL} resolution={64} frames={1} />
      </Suspense>
      <ambientLight intensity={0.45} />
      <pointLight position={[4, 4, 5]} intensity={18} color="#ff8a3d" />
      <pointLight position={[-4, -3, -3]} intensity={12} color="#34c47c" />

      <group ref={rigRef}>
        <Float speed={REDUCED ? 0 : 1.3} rotationIntensity={0.25} floatIntensity={0.25}>
          <mesh>
            <icosahedronGeometry args={[1.15, 3]} />
            <shaderMaterial
              ref={shieldMatRef}
              uniforms={uniforms}
              vertexShader={SHIELD_VERT}
              fragmentShader={SHIELD_FRAG}
              transparent
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh>
            <icosahedronGeometry args={[1.32, 1]} />
            <meshBasicMaterial color={CAT_COLORS[activeCat] || '#ff3d00'} wireframe transparent opacity={0.28} />
          </mesh>
        </Float>

        <mesh rotation={[Math.PI * 0.45, 0.2, 0]}>
          <torusGeometry args={[2.15, 0.014, 16, 120]} />
          <meshStandardMaterial color="#c9a227" metalness={0.88} roughness={0.2} />
        </mesh>
        <mesh rotation={[-Math.PI * 0.35, -0.35, 0.2]}>
          <torusGeometry args={[2.45, 0.01, 12, 120]} />
          <meshBasicMaterial color="#ff3d00" transparent opacity={0.34} />
        </mesh>

        {beacons.map((pos, idx) => (
          <mesh
            key={idx}
            ref={(el) => { beaconRefs.current[idx] = el; }}
            position={pos}
          >
            <octahedronGeometry args={[0.22, 0]} />
            <meshPhysicalMaterial
              color={CAT_COLORS[idx]}
              metalness={0.18}
              roughness={0.1}
              transmission={0.62}
              ior={1.5}
              iridescence={0.85}
              emissive={CAT_COLORS[idx]}
              emissiveIntensity={idx === activeCat ? 0.9 : 0.28}
            />
          </mesh>
        ))}
      </group>

      <Sparkles count={REDUCED ? 15 : 65} scale={[8, 6, 6]} size={2.6} speed={REDUCED ? 0 : 0.35} color="#ffa03d" opacity={0.5} />
      {!REDUCED && (
        <EffectComposer multisampling={0}>
          <Bloom intensity={0.3} luminanceThreshold={0.7} luminanceSmoothing={0.35} mipmapBlur />
        </EffectComposer>
      )}
    </>
  );
}
