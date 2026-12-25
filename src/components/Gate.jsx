import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import gsap from 'gsap';
import { motion, REDUCED } from '../store';
import ErrorBoundary from './ErrorBoundary';

// The opening act: one vermilion splash curtain with the R mark that lifts
// directly into the hero as soon as fonts and scene warm-up are ready. On wide
// fine-pointer screens the orb, gyroscope rings, ribbon and quill stage of the
// 3D gate scene sit underneath the curtain, so the lift reveals the orb
// dollying into its disc face before handing over to the hero world.
const GateScene = lazy(() => import('../three/GateScene'));
const SHOW_GATE_3D =
  !REDUCED &&
  typeof window !== 'undefined' &&
  window.matchMedia('(min-width: 901px) and (pointer: fine)').matches;
export default function Gate({ onEntered }) {
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [gone, setGone] = useState(false);
  const gateRef = useRef(null);
  const splashRef = useRef(null);
  const sceneRef = useRef(null);
  const doneRef = useRef(false);

  useEffect(() => {
    let first = true;
    try {
      first = !sessionStorage.getItem('rq-gate');
      sessionStorage.setItem('rq-gate', '1');
    } catch (e) { /* private mode */ }
    const minT = REDUCED ? 0 : first ? 900 : 450;
    const LD = { f: 0, i: 0, shown: 0, t0: performance.now(), done: false };
    let raf = 0;

    if (REDUCED) {
      LD.f = LD.i = 1;
    } else {
      Promise.race([
        document.fonts ? document.fonts.ready : Promise.resolve(),
        new Promise((r) => setTimeout(r, 2000)),
      ]).then(() => { LD.f = 1; });
      setTimeout(() => { LD.i = 1; }, 350);
    }

    const tick = () => {
      if (doneRef.current) return;
      const now = performance.now();
      const raw = LD.f * 0.42 + LD.i * 0.33 + Math.min(1, (now - LD.t0) / Math.max(minT, 1)) * 0.25;
      const el = minT ? (now - LD.t0) / minT : 1;
      const tg = Math.min(raw, el, 1);
      LD.shown = Math.min(tg, LD.shown + (tg - LD.shown) * 0.18 + 0.002);
      const p = LD.shown;
      motion.gateProgress = p;
      setProgress(p);
      if ((p >= 0.995 && raw >= 0.99) || now - LD.t0 > 6000) {
        if (!LD.done) {
          LD.done = true;
          motion.gateProgress = 1;
          setProgress(1);
          setReady(true);
        }
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(raf);
  }, []);

  const enter = (force = false) => {
    if (doneRef.current || (!ready && !force)) return;
    doneRef.current = true;
    motion.gateOpen = 1;
    if (REDUCED || !gsap || !splashRef.current) {
      setGone(true);
      onEntered();
      return;
    }
    // fade the 3d stage out as the curtain lifts so its unmount never pops
    if (sceneRef.current) {
      gsap.to(sceneRef.current, { autoAlpha: 0, duration: 0.6, ease: 'power2.out' });
    }
    gsap.to(splashRef.current, {
      yPercent: -101,
      duration: 0.85,
      ease: 'power4.inOut',
      onComplete: () => setGone(true),
    });
    setTimeout(onEntered, 220);
  };

  const skip = () => {
    // click/tap skips the opening act once it is visibly underway
    if (!doneRef.current && progress > 0.3) enter(true);
  };

  useEffect(() => {
    if (!ready || doneRef.current) return undefined;
    const t = setTimeout(enter, REDUCED ? 20 : 120);
    return () => clearTimeout(t);
  }, [ready]);

  if (gone) return null;
  const pct = Math.round(progress * 100);

  return (
    <section
      id="rq-gate"
      ref={gateRef}
      aria-label="Welcome to Redquill"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      onPointerDown={skip}
    >
      {SHOW_GATE_3D && (
        <div className="rq-gate-scene" ref={sceneRef} aria-hidden="true">
          <ErrorBoundary>
            <Canvas
              frameloop="always"
              dpr={[1, 1.5]}
              camera={{ fov: 42, near: 0.1, far: 60, position: [0, 0.35, 9.4] }}
              gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', stencil: false }}
            >
              <Suspense fallback={null}>
                <GateScene />
              </Suspense>
            </Canvas>
          </ErrorBoundary>
        </div>
      )}
      <div className="rq-splash" ref={splashRef} aria-hidden="true">
        <span className="rq-splash-mark">R</span>
        <span className="rq-splash-word">Redquill - every line, annotated</span>
        <span className="rq-splash-pct">{pct}%</span>
        <div className="rq-gate-bar">
          <i style={{ transform: `scaleX(${progress})` }} />
        </div>
      </div>
    </section>
  );
}
