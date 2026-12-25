import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Float, Sparkles } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import { REDUCED } from '../store';

const HDRI_URL = `${import.meta.env.BASE_URL}hdrs/art_studio_1k.hdr`;

const CORE_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
uniform float uTime;
void main() {
  vUv = uv;
  vec3 p = position + normal * (sin(position.x * 3.2 + uTime * 1.4) * cos(position.y * 3.1 - uTime * 1.1) * 0.06);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const CORE_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uColorA;
uniform vec3 uColorB;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
void main() {
  float fres = pow(1.0 - max(0.0, dot(normalize(vN), normalize(vV))), 2.2);
  float band = 0.5 + 0.5 * sin(vUv.y * 18.0 - uTime * 2.0 + sin(vUv.x * 12.0 + uTime));
  vec3 col = mix(uColorA, uColorB, band * 0.65 + fres * 0.55);
  col += vec3(1.0, 0.55, 0.3) * fres * 0.85;
  gl_FragColor = vec4(col, 0.94);
}`;

const LANG_COLORS = [
  '#ff3d00', '#ff8a3d', '#c9a227', '#34c47c', '#ff3d5e', '#ff6b4a', '#e09f3e',
  '#4ade80', '#fb923c', '#f43f5e', '#f59e0b', '#10b981', '#ef4444',
];

export default function AtlasScene({ languages, activeLang, onSelectLang, autoOrbit = true }) {
  const rootRef = useRef(null);
  const coreMatRef = useRef(null);
  const nodeRefs = useRef([]);
  const dragRef = useRef({ down: false, sx: 0, sy: 0, yaw: 0.35, pitch: 0.15, tyaw: 0.35, tpitch: 0.15 });
  const { gl, camera } = useThree();

  const nodes = useMemo(() => {
    const n = languages.length;
    const golden = Math.PI * (3 - Math.sqrt(5));
    return languages.map((lang, i) => {
      const y = 1 - (i / Math.max(1, n - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * i;
      const rad = 2.45;
      return {
        lang,
        pos: [Math.cos(theta) * r * rad, y * rad * 0.82, Math.sin(theta) * r * rad],
        color: LANG_COLORS[i % LANG_COLORS.length],
        phase: i * 0.55,
      };
    });
  }, [languages]);

  const filamentGeo = useMemo(() => {
    const pts = [];
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i].pos;
      const b = nodes[(i + 1) % nodes.length].pos;
      const c = nodes[(i + 4) % nodes.length].pos;
      pts.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      pts.push(a[0], a[1], a[2], c[0], c[1], c[2]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [nodes]);

  const coreUniforms = useMemo(() => ({
    uTime: { value: 0 },
    uColorA: { value: new THREE.Color('#2a0d08') },
    uColorB: { value: new THREE.Color('#ff3d00') },
  }), []);

  useEffect(() => {
    const nd = nodes.find((x) => x.lang === activeLang);
    if (!nd) return;
    const [x, y, z] = nd.pos;
    dragRef.current.tyaw = -Math.atan2(x, z);
    dragRef.current.tpitch = THREE.MathUtils.clamp(Math.atan2(y, Math.hypot(x, z)) * 0.65, -0.65, 0.65);
  }, [activeLang, nodes]);

  useEffect(() => () => filamentGeo.dispose(), [filamentGeo]);

  useEffect(() => {
    const el = gl.domElement;
    if (!el) return undefined;
    const onDown = (e) => {
      dragRef.current.down = true;
      dragRef.current.sx = e.clientX;
      dragRef.current.sy = e.clientY;
    };
    const onMove = (e) => {
      if (!dragRef.current.down) return;
      const dx = (e.clientX - dragRef.current.sx) * 0.008;
      const dy = (e.clientY - dragRef.current.sy) * 0.006;
      dragRef.current.sx = e.clientX;
      dragRef.current.sy = e.clientY;
      dragRef.current.tyaw += dx;
      dragRef.current.tpitch = THREE.MathUtils.clamp(dragRef.current.tpitch + dy, -0.75, 0.75);
    };
    const onUp = () => { dragRef.current.down = false; };
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [gl]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt || 1 / 60, 0.05);
    const t = state.clock.elapsedTime;
    const d = dragRef.current;
    if (!d.down && autoOrbit && !REDUCED) d.tyaw += dt * 0.16;
    d.yaw += (d.tyaw - d.yaw) * (1 - Math.exp(-6 * dt));
    d.pitch += (d.tpitch - d.pitch) * (1 - Math.exp(-6 * dt));
    if (rootRef.current) {
      rootRef.current.rotation.y = d.yaw;
      rootRef.current.rotation.x = d.pitch;
    }
    if (coreMatRef.current) {
      coreMatRef.current.uniforms.uTime.value = REDUCED ? 0 : t;
    }
    nodeRefs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const isAct = nodes[idx]?.lang === activeLang;
      const targetScale = isAct ? 1.48 : 1.0;
      mesh.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 1 - Math.exp(-8 * dt));
      if (!REDUCED) {
        mesh.rotation.y = t * 0.7 + nodes[idx].phase;
        mesh.rotation.x = t * 0.4;
      }
    });
    camera.lookAt(0, 0, 0);
  });

  return (
    <>
      <Suspense fallback={null}>
        <Environment files={HDRI_URL} resolution={64} frames={1} />
      </Suspense>
      <ambientLight intensity={0.45} />
      <pointLight position={[4, 4, 5]} intensity={18} color="#ff8a3d" />
      <pointLight position={[-4, -3, -3]} intensity={12} color="#34c47c" />

      <group ref={rootRef}>
        <Float speed={REDUCED ? 0 : 1.4} rotationIntensity={0.2} floatIntensity={0.25}>
          <mesh>
            <icosahedronGeometry args={[0.92, 4]} />
            <shaderMaterial
              ref={coreMatRef}
              uniforms={coreUniforms}
              vertexShader={CORE_VERT}
              fragmentShader={CORE_FRAG}
              transparent
            />
          </mesh>
        </Float>

        <mesh rotation={[Math.PI * 0.42, 0.25, 0]}>
          <torusGeometry args={[2.55, 0.012, 16, 120]} />
          <meshBasicMaterial color="#c9a227" transparent opacity={0.42} />
        </mesh>
        <mesh rotation={[-Math.PI * 0.35, -0.4, 0.5]}>
          <torusGeometry args={[2.75, 0.009, 12, 120]} />
          <meshBasicMaterial color="#ff3d00" transparent opacity={0.32} />
        </mesh>

        <lineSegments geometry={filamentGeo}>
          <lineBasicMaterial color="#ff8a3d" transparent opacity={0.22} />
        </lineSegments>

        {nodes.map((nd, idx) => {
          const isAct = nd.lang === activeLang;
          return (
            <mesh
              key={nd.lang}
              ref={(el) => { nodeRefs.current[idx] = el; }}
              position={nd.pos}
              onClick={(e) => { e.stopPropagation(); onSelectLang(nd.lang); }}
              onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
              onPointerOut={() => { document.body.style.cursor = ''; }}
            >
              <octahedronGeometry args={[isAct ? 0.24 : 0.18, 0]} />
              <meshPhysicalMaterial
                color={isAct ? '#34c47c' : nd.color}
                metalness={0.2}
                roughness={0.1}
                transmission={0.55}
                ior={1.48}
                iridescence={0.85}
                emissive={isAct ? '#34c47c' : nd.color}
                emissiveIntensity={isAct ? 0.85 : 0.32}
              />
            </mesh>
          );
        })}
      </group>

      <Sparkles count={REDUCED ? 15 : 70} scale={[8, 6, 6]} size={2.6} speed={REDUCED ? 0 : 0.35} color="#ffa03d" opacity={0.55} />
      {!REDUCED && (
        <EffectComposer multisampling={0}>
          <Bloom intensity={0.28} luminanceThreshold={0.72} luminanceSmoothing={0.35} mipmapBlur />
        </EffectComposer>
      )}
    </>
  );
}
