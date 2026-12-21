import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Float, Sparkles, useGLTF } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import { REDUCED } from '../store';
import { makeGlowTexture, makeRnd } from './textures';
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

// Nebula: multi-octave noise + domain warping, soft irregular layers,
// slow time evolution, plum/vermilion/ember colour field.
const NEBULA_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const NEBULA_FRAG = /* glsl */ `
uniform float uTime;
uniform float uScale;
uniform float uOpacity;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
varying vec2 vUv;
varying vec3 vWorldPos;

float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise2d(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  float a=hash21(i), b=hash21(i+vec2(1.0,0.0)), c=hash21(i+vec2(0.0,1.0)), d=hash21(i+vec2(1.0,1.0));
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
float fbm(vec2 p){
  float v=0.0, a=0.5; vec2 shift=vec2(100.0);
  for(int i=0;i<5;i++){
    v+=a*noise2d(p); p=p*2.0+shift; a*=0.5;
  }
  return v;
}
void main(){
  vec2 uv=vUv*uScale;
  vec2 q=vec2(fbm(uv+vec2(0.0,0.0)), fbm(uv+vec2(5.2,1.3)));
  vec2 r=vec2(fbm(uv+4.0*q+vec2(1.7,9.2)), fbm(uv+4.0*q+vec2(8.3,2.8)));
  float n=fbm(uv+4.0*r);
  float layer=smoothstep(0.30,0.78,n);
  float warp=1.0+0.35*sin(uTime*0.08+vWorldPos.x*0.5+vWorldPos.z*0.3);
  float alpha=layer*uOpacity*warp;
  vec3 col=mix(uColorC,uColorB,layer);
  col=mix(col,uColorA,pow(layer,1.6));
  gl_FragColor=vec4(col,alpha);
}`;

// Starfield at depth: vertical recycle, slow twinkle.
const STAR_VERT = /* glsl */ `
attribute float aSize;
uniform float uTime, uPR;
varying float vA;
void main(){
  vec3 p=position;
  p.z=mod(p.z+uTime*(0.03+aSize*60.0), 22.0)-2.0;
  vec4 mv=modelViewMatrix*vec4(p,1.0);
  gl_Position=projectionMatrix*mv;
  gl_PointSize=aSize*uPR*(9.0/-mv.z);
  vA=0.45+aSize*1.6;
}`;
const STAR_FRAG = /* glsl */ `
uniform float uTime;
varying float vA;
void main(){
  float d=length(gl_PointCoord-0.5);
  if(d>0.5) discard;
  float tw=0.55+0.45*sin(uTime*2.0);
  float a=smoothstep(0.5,0.0,d)*vA*tw;
  gl_FragColor=vec4(vec3(1.0,0.92,0.78)*1.2,a);
}`;

const NEBULA_INNER = new THREE.Color('#ff3d00');
const NEBULA_MID = new THREE.Color('#ff8a3d');
const NEBULA_OUTER = new THREE.Color('#7a2a1a');
const ORBIT_GOLD = new THREE.Color('#c9a227');

function QuillSet() {
  const groupRef = useRef(null);
  const discRef = useRef(null);
  const ringRef = useRef(null);
  const goldRingRef = useRef(null);
  const mouseRef = useRef({ x: 0, y: 0 });
  const gl = useThree((s) => s.gl);

  const small = typeof window !== 'undefined' && window.innerWidth < 700;
  const nebCount = small ? 2 : 3;

  const glowTex = useMemo(() => makeGlowTexture('rgba(255,150,90,.9)', 'rgba(255,77,141,0)'), []);

  // nebula depth shells
  const nebShells = useMemo(() => {
    const rnd = makeRnd(121);
    const shells = [];
    for (let i = 0; i < nebCount; i++) {
      const radius = 6.0 + i * 4.0;
      const geo = new THREE.PlaneGeometry(radius * 2, radius * 2, 1, 1);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uScale: { value: 1.6 + i * 0.5 },
          uOpacity: { value: 0.14 + i * 0.06 },
          uColorA: { value: NEBULA_INNER.clone() },
          uColorB: { value: NEBULA_MID.clone() },
          uColorC: { value: NEBULA_OUTER.clone() },
        },
        vertexShader: NEBULA_VERT, fragmentShader: NEBULA_FRAG,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.z = -4.0 - i * 3.5;
      mesh.position.y = (i % 2 === 0 ? 0.6 : -0.9);
      mesh.rotation.x = 0.35 + i * 0.25;
      mesh.rotation.z = rnd() * 0.6;
      mesh.frustumCulled = false;
      mesh.userData = { spin: 0.0015 + i * 0.0008, tilt: rnd() * 0.4 };
      shells.push({ mesh, geo, mat });
    }
    return shells;
  }, [nebCount]);

  // starfield at depth
  const stars = useMemo(() => {
    const N = small ? 120 : 260;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3);
    const size = new Float32Array(N);
    const rnd = makeRnd(77);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (rnd() - 0.5) * 24;
      pos[i * 3 + 1] = (rnd() - 0.5) * 14;
      pos[i * 3 + 2] = -rnd() * 20 - 2;
      size[i] = 0.03 + rnd() * 0.09;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPR: { value: Math.min(window.devicePixelRatio || 1, 2) } },
      vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    return { points, geo, mat };
  }, [small]);

  // gold orbital ring
  const goldRing = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      color: ORBIT_GOLD.clone(), metalness: 0.9, roughness: 0.25,
      envMapIntensity: 1.6, emissive: ORBIT_GOLD.clone(), emissiveIntensity: 0.05,
      transparent: true, opacity: 0.7,
    });
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.012, 6, 120), mat);
    mesh.rotation.x = -0.9;
    mesh.rotation.z = 0.4;
    return { mesh, mat };
  }, []);

  useEffect(() => {
    const onMove = (e) => {
      mouseRef.current.x = e.clientX / window.innerWidth - 0.5;
      mouseRef.current.y = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => () => glowTex.dispose(), [glowTex]);
  useEffect(() => {
    return () => {
      nebShells.forEach((s) => { s.geo.dispose(); s.mat.dispose(); });
      stars.geo.dispose(); stars.mat.dispose();
      goldRing.mesh.geometry.dispose(); goldRing.mat.dispose();
      gl?.dispose();
    };
  }, [nebShells, stars, goldRing, gl]);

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

    // gold orbital ring: counter-rotates, slower
    if (goldRingRef.current) {
      goldRingRef.current.rotation.z = -t * 0.11;
      goldRingRef.current.rotation.x = -0.9 + Math.sin(t * 0.22) * 0.06;
      goldRingRef.current.rotation.y = Math.cos(t * 0.17) * 0.08;
    }

    // nebula shells drift
    nebShells.forEach((sh) => {
      sh.mesh.rotation.z += sh.mesh.userData.spin;
      sh.mesh.rotation.x = sh.mesh.userData.tilt + Math.sin(t * 0.12 + sh.mesh.position.y) * 0.04;
    });
    // starfield time
    stars.mat.uniforms.uTime.value = t;
  });

  const inner = (
    <group ref={groupRef}>
      {/* nebula depth shells behind the stage */}
      {nebShells.map((s, i) => <primitive key={i} object={s.mesh} />)}
      {/* starfield at depth */}
      <primitive object={stars.points} />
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
      {/* gold orbital ring: counter-rotates, subordinate to the signal ring */}
      <mesh ref={goldRingRef}>
        <torusGeometry args={[2.35, 0.012, 6, 120]} />
        <meshStandardMaterial color="#c9a227" metalness={0.9} roughness={0.25} envMapIntensity={1.6} transparent opacity={0.7} emissive="#c9a227" emissiveIntensity={0.05} />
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
      {!REDUCED && (
        <EffectComposer multisampling={4}>
          <Bloom intensity={0.2} luminanceThreshold={0.6} luminanceSmoothing={0.35} mipmapBlur radius={0.7} />
        </EffectComposer>
      )}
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
