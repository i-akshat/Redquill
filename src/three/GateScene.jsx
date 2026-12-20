import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Float, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { motion, REDUCED, clamp01, damp, lerp } from '../store';
import { makeRnd, layout, makePageTexture, makeGlowTexture } from './textures';

function bentPageGeometry(w, h, curl) {
  const g = new THREE.PlaneGeometry(w, h, 20, 10);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = Math.abs(x) / (w / 2);
    pos.setZ(i, -Math.pow(u, 2.4) * curl + Math.sin(y * 1.4) * 0.012);
  }
  g.computeVertexNormals();
  return g;
}

export default function GateScene() {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const bookRef = useRef();
  const leftRef = useRef();
  const rightRef = useRef();
  const quillRef = useRef();
  const ribbonRef = useRef();
  const mouseRef = useRef({ x: 0, y: 0 });

  const built = useMemo(() => {
    const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    const rnd = makeRnd(47);
    const pageGeoL = bentPageGeometry(2.3, 3.1, 0.24);
    const pageGeoR = bentPageGeometry(2.3, 3.1, 0.24);
    const coverGeo = new THREE.BoxGeometry(2.4, 3.2, 0.06);
    const texL = makePageTexture(layout(makeRnd(31)), false, 2, aniso, rnd);
    const texR = makePageTexture(layout(makeRnd(77)), true, 2, aniso, rnd);

    const ribbonPts = [
      new THREE.Vector3(-1.9, 1.15, 0.34),
      new THREE.Vector3(-0.9, 0.55, 0.42),
      new THREE.Vector3(-0.15, 0.78, 0.46),
      new THREE.Vector3(0.55, 0.3, 0.44),
      new THREE.Vector3(1.25, 0.62, 0.4),
      new THREE.Vector3(1.95, 0.18, 0.34),
      new THREE.Vector3(1.7, -0.55, 0.3),
      new THREE.Vector3(1.15, -1.05, 0.26),
    ];
    const ribbonGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribbonPts), 140, 0.024, 6, false);

    const glowTex = makeGlowTexture('rgba(255,180,110,.85)', 'rgba(255,120,60,0)');
    return { pageGeoL, pageGeoR, coverGeo, texL, texR, ribbonGeo, glowTex };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      Object.values(built).forEach((v) => {
        if (v && v.dispose) v.dispose();
      });
    };
  }, [built]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt || 1 / 60, 0.05);
    const t = state.clock.elapsedTime;
    const open = motion.gateOpen;
    const mx = mouseRef.current.x;
    const my = mouseRef.current.y;

    // camera dolly-in as the gate opens
    const cz = lerp(8.6, 5.6, open);
    camera.position.x = damp(camera.position.x, mx * 0.9, 3, dt);
    camera.position.y = damp(camera.position.y, 0.35 - my * 0.55, 3, dt);
    camera.position.z = damp(camera.position.z, cz, 3.2, dt);
    camera.lookAt(0.1, 0.05, 0);
    camera.fov = damp(camera.fov, lerp(42, 38, open), 4, dt);
    camera.updateProjectionMatrix();

    const book = bookRef.current;
    if (book) {
      book.rotation.y = damp(book.rotation.y, -0.34 + mx * 0.3 + open * 0.3, 3, dt);
      book.rotation.x = -0.38 + Math.sin(t * 0.4) * 0.012 * (REDUCED ? 0 : 1);
      book.position.y = damp(book.position.y, lerp(-0.7, -0.45, open), 3, dt);
    }
    // leaves sweep open on enter
    const leaf = lerp(0.1, 0.52, open * open * (3 - 2 * open));
    if (leftRef.current) leftRef.current.rotation.y = damp(leftRef.current.rotation.y, leaf, 5, dt);
    if (rightRef.current) rightRef.current.rotation.y = damp(rightRef.current.rotation.y, -leaf, 5, dt);

    // ribbon draws with loader progress, completes as the book opens
    const ribbon = ribbonRef.current;
    if (ribbon) {
      const q = clamp01(Math.max(motion.gateProgress, open));
      const count = ribbon.geometry.index.count;
      ribbon.geometry.setDrawRange(0, Math.floor((count * q) / 3) * 3);
    }

    const quill = quillRef.current;
    if (quill) {
      quill.position.y = 0.1 + open * 0.9 + (REDUCED ? 0 : Math.sin(t * 1.1) * 0.05);
      quill.rotation.z = -0.62 + open * 0.45;
      quill.rotation.y = 0.35 - open * 0.2;
    }
  });

  const pageMat = (tex) => (
    <meshStandardMaterial map={tex} roughness={0.92} metalness={0} side={THREE.DoubleSide} />
  );
  const coverMat = <meshStandardMaterial color="#2a0f16" roughness={0.62} metalness={0.08} />;

  const bookBody = (
    <group ref={bookRef} position={[2.1, -0.7, 0]} rotation={[-0.38, -0.34, 0.02]} scale={0.78}>
      {/* spine */}
      <mesh position={[0, 0, -0.06]}>
        <boxGeometry args={[0.16, 3.3, 0.12]} />
        <meshStandardMaterial color="#3d1420" roughness={0.55} metalness={0.1} />
      </mesh>
      {/* left leaf */}
      <group ref={leftRef} rotation={[0, 0.1, 0]}>
        <mesh geometry={built.coverGeo} position={[-1.23, 0, -0.075]}>{coverMat}</mesh>
        <mesh geometry={built.pageGeoL} position={[-1.15, 0, 0.02]}>{pageMat(built.texL)}</mesh>
      </group>
      {/* right leaf */}
      <group ref={rightRef} rotation={[0, -0.1, 0]}>
        <mesh geometry={built.coverGeo} position={[1.23, 0, -0.075]}>{coverMat}</mesh>
        <mesh geometry={built.pageGeoR} position={[1.15, 0, 0.02]}>{pageMat(built.texR)}</mesh>
      </group>
      {/* the red ribbon that draws itself */}
      <mesh ref={ribbonRef} geometry={built.ribbonGeo}>
        <meshBasicMaterial color="#ff5a38" />
      </mesh>
      {/* quill resting on the right page, lifting as the gate opens */}
      <group ref={quillRef} position={[1.5, 0.1, 0.62]} rotation={[0.2, 0.35, -0.75]}>
        <mesh scale={[0.13, 1.15, 0.04]} position={[0, 0.5, 0]}>
          <sphereGeometry args={[0.5, 20, 14]} />
          <meshStandardMaterial color="#f3e9d2" roughness={0.85} emissive="#2a1a08" emissiveIntensity={0.5} />
        </mesh>
        <mesh position={[0, -0.35, 0.01]} rotation={[0, 0, 0]}>
          <cylinderGeometry args={[0.016, 0.03, 2.3, 8]} />
          <meshStandardMaterial color="#d8c49a" roughness={0.6} />
        </mesh>
      </group>
    </group>
  );

  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[-6, 4, 6]} intensity={1.15} color="#9db4ff" />
      <pointLight position={[3.2, 2.4, 4.2]} intensity={30} distance={16} decay={2} color="#ffb37a" />
      <pointLight position={[-2.5, -1.5, 3]} intensity={10} distance={12} decay={2} color="#ff4d8d" />
      {/* warm halo behind the book */}
      <sprite position={[1.7, -0.3, -2.6]} scale={[9, 9, 1]}>
        <spriteMaterial map={built.glowTex} transparent opacity={0.3} depthWrite={false} />
      </sprite>
      {REDUCED ? bookBody : <Float speed={1.5} rotationIntensity={0.22} floatIntensity={0.55}>{bookBody}</Float>}
      <Sparkles count={110} scale={[11, 7, 5]} position={[0, 0, -1]} size={3.2} speed={0.35} color="#ffb37a" opacity={0.75} />
    </>
  );
}
