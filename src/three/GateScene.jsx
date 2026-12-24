import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Float, Sparkles, Environment, useGLTF } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { motion, REDUCED, clamp01, damp, lerp } from '../store';
import { makeGlowTexture, makeRnd } from './textures';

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

const HDRI_URL = `${import.meta.env.BASE_URL}hdrs/art_studio_1k.hdr`;

// Nebula: multi-octave noise + domain warping, soft irregular layers,
// slow time evolution, plum/vermilion/ember colour field. Depth via scale/alpha.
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

// The opening act, rebuilt around the orb (no book, no pages): a hot cracked
// disc with gyroscope rings and a quill resting against it. The red ribbon
// arcs around the disc and draws itself with loader progress; entering
// dollies the camera into the disc's face, continuing into the hero world.
// Nebula depth shells, a starfield, and a counter-rotating gold orbital ring
// sit behind the disc, plum/vermilion/ember on the void.
export default function GateScene() {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  // warm every program behind the splash so first reveals never stall black
  useEffect(() => {
    const id = setTimeout(() => {
      try { gl.compile(scene, camera); } catch (e) { /* warm-up only */ }
    }, 0);
    return () => clearTimeout(id);
  }, [gl, scene, camera]);
  const groupRef = useRef(null);
  const ring1Ref = useRef(null);
  const ring2Ref = useRef(null);
  const ribbonRef = useRef(null);
  const quillRef = useRef(null);
  const goldRingRef = useRef(null);
  const mouseRef = useRef({ x: 0, y: 0 });

  const small = typeof window !== 'undefined' && window.innerWidth < 700;
  const nebCount = small ? 2 : 3;

  const built = useMemo(() => {
    // ribbon arc wrapping ~300 degrees around the disc
    const pts = [];
    for (let k = 0; k <= 48; k++) {
      const a = -0.5 + (k / 48) * Math.PI * 1.75;
      pts.push(new THREE.Vector3(Math.cos(a) * 1.78, Math.sin(a) * 1.78, 0.16));
    }
    const ribbonGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.026, 6, false);
    const glowTex = makeGlowTexture('rgba(255,160,95,.95)', 'rgba(255,77,141,0)');

    // nebula depth shells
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

    // starfield at depth
    const N = small ? 120 : 260;
    const sgeo = new THREE.BufferGeometry();
    const spos = new Float32Array(N * 3);
    const ssize = new Float32Array(N);
    const srnd = makeRnd(77);
    for (let i = 0; i < N; i++) {
      spos[i * 3] = (srnd() - 0.5) * 24;
      spos[i * 3 + 1] = (srnd() - 0.5) * 14;
      spos[i * 3 + 2] = -srnd() * 20 - 2;
      ssize[i] = 0.03 + srnd() * 0.09;
    }
    sgeo.setAttribute('position', new THREE.BufferAttribute(spos, 3));
    sgeo.setAttribute('aSize', new THREE.BufferAttribute(ssize, 1));
    const smat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPR: { value: Math.min(window.devicePixelRatio || 1, 2) } },
      vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const stars = new THREE.Points(sgeo, smat);
    stars.frustumCulled = false;

    // gold orbital ring (subordinate to the vermilion signal ring)
    const goldRingMat = new THREE.MeshStandardMaterial({
      color: ORBIT_GOLD.clone(), metalness: 0.9, roughness: 0.25,
      envMapIntensity: 1.6, emissive: ORBIT_GOLD.clone(), emissiveIntensity: 0.05,
      transparent: true, opacity: 0.7,
    });
    const goldRing = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.012, 6, 120), goldRingMat);
    goldRing.rotation.x = -0.9;
    goldRing.rotation.z = 0.4;

    return { ribbonGeo, glowTex, shells, stars, goldRing, goldRingMat };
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
      built.ribbonGeo.dispose();
      built.glowTex.dispose();
      built.shells.forEach((s) => { s.geo.dispose(); s.mat.dispose(); });
      built.stars.geometry.dispose();
      built.stars.material.dispose();
      built.goldRing.geometry.dispose();
      built.goldRingMat.dispose();
    };
  }, [built]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt || 1 / 60, 0.05);
    const t = state.clock.elapsedTime;
    const open = motion.gateOpen;
    const mx = mouseRef.current.x;
    const my = mouseRef.current.y;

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

    // gold orbital ring: counter-rotates, slower, subordinate to the signal ring
    if (goldRingRef.current) {
      goldRingRef.current.rotation.z = -t * 0.11;
      goldRingRef.current.rotation.x = -0.9 + Math.sin(t * 0.22) * 0.06;
      goldRingRef.current.rotation.y = Math.cos(t * 0.17) * 0.08;
    }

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

    // nebula shells drift slowly at depth
    built.shells.forEach((sh) => {
      sh.mesh.rotation.z += sh.mesh.userData.spin;
      sh.mesh.rotation.x = sh.mesh.userData.tilt + Math.sin(t * 0.12 + sh.mesh.position.y) * 0.04;
    });
    // starfield time
    built.stars.material.uniforms.uTime.value = t;

    // fly toward the disc face as the gate opens — a gentle push-in only, so
    // the orb grows from stage-right instead of swallowing the whole frame
    const discX = state.size.width < 700 ? 0.35 : 2.15;
    const smallW = state.size.width < 700;
    const cz = lerp(smallW ? 12 : 9.4, smallW ? 10.4 : 8.0, open);
    const cx = lerp(mx * 0.8, discX * 0.4, open);
    const cy = lerp(0.35 - my * 0.5, 0.1, open);
    camera.position.x = damp(camera.position.x, cx, 3.2, dt);
    camera.position.y = damp(camera.position.y, cy, 3.2, dt);
    camera.position.z = damp(camera.position.z, cz, 3.2, dt);
    camera.lookAt(lerp(0.4, discX * 0.4, open), lerp(0.2, 0.05, open), 0);
    camera.fov = damp(camera.fov, lerp(42, 40, open), 4, dt);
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
      {/* nebula depth shells behind the stage */}
      {built.shells.map((s, i) => <primitive key={i} object={s.mesh} />)}
      {/* starfield at depth */}
      <primitive object={built.stars} />
      <group ref={groupRef} position={[2.15, -0.1, 0]} scale={0.82}>
        <sprite scale={[6, 6, 1]}>
          <spriteMaterial map={built.glowTex} transparent opacity={0.16} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        {/* the signal dot: one flat vermilion disc, one ink ring */}
        <mesh>
          <circleGeometry args={[1.35, 64]} />
          <meshStandardMaterial color="#ff3d00" emissive="#ff3d00" emissiveIntensity={0.25} />
        </mesh>
        <mesh ref={ring1Ref}>
          <torusGeometry args={[1.62, 0.02, 8, 140]} />
          <meshStandardMaterial color="#ff4d1a" metalness={0.9} roughness={0.3} envMapIntensity={1.5} transparent opacity={0.85} emissive="#ff4d1a" emissiveIntensity={0.15} />
        </mesh>
        <mesh ref={ring2Ref}>
          <torusGeometry args={[1.85, 0.014, 8, 140]} />
          <meshStandardMaterial color="#241a16" metalness={0.85} roughness={0.35} envMapIntensity={1.3} transparent opacity={0.7} emissive="#241a16" emissiveIntensity={0.05} />
        </mesh>
        {/* gold orbital ring: counter-rotates, subordinate to the signal ring */}
        <mesh ref={goldRingRef}>
          <torusGeometry args={[2.35, 0.012, 6, 120]} />
          <meshStandardMaterial color="#c9a227" metalness={0.9} roughness={0.25} envMapIntensity={1.6} transparent opacity={0.7} emissive="#c9a227" emissiveIntensity={0.05} />
        </mesh>
        <mesh ref={ribbonRef} geometry={built.ribbonGeo}>
          <meshBasicMaterial color="#ff4633" />
        </mesh>
        {REDUCED ? quill : <Float speed={1.5} rotationIntensity={0.25} floatIntensity={0.55}>{quill}</Float>}
      </group>
      <Sparkles count={110} scale={[11, 7, 5]} position={[0, 0, -1]} size={3.2} speed={0.35} color="#ffb37a" opacity={0.75} />
      {/* selective bloom for vermilion/ember glow (gate act only, not reduced) */}
      {!REDUCED && (
        <EffectComposer multisampling={2}>
          <Bloom intensity={0.25} luminanceThreshold={0.55} luminanceSmoothing={0.35} mipmapBlur radius={0.7} />
          <Vignette offset={0.3} darkness={0.8} />
        </EffectComposer>
      )}
    </>
  );
}
