import { useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';
import GateScene from '../three/GateScene';
import ErrorBoundary from './ErrorBoundary';
import { motion, REDUCED } from '../store';

const MSG = ['// hello, reviewer', 'SELECT * FROM users …', 'eval( … )?', 'os.system(cmd)', 'TODO: ship it', 'Ready. The desk is yours.'];
const TITLE = ['R', 'e', 'd'];
const TITLE2 = ['q', 'u', 'i', 'l', 'l'];

// The opening act: a dark stage where the loader, the title card and the
// book-open reveal are one continuous shot. The red ribbon in the 3D scene
// draws itself with real load progress; Enter pushes the camera through
// the book into the hero.
export default function Gate({ onEntered }) {
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [gone, setGone] = useState(false);
  const gateRef = useRef(null);
  const copyRef = useRef(null);
  const splashRef = useRef(null);
  const [splashGone, setSplashGone] = useState(REDUCED);
  const doneRef = useRef(false);

  useEffect(() => {
    let first = true;
    try {
      first = !sessionStorage.getItem('rq-gate');
      sessionStorage.setItem('rq-gate', '1');
    } catch (e) { /* private mode */ }
    const minT = REDUCED ? 0 : first ? 2000 : 950;
    const LD = { f: 0, i: 0, shown: 0, t0: performance.now(), done: false };
    let raf = 0;

    if (REDUCED) {
      LD.f = LD.i = 1;
    } else {
      Promise.race([
        document.fonts ? document.fonts.ready : Promise.resolve(),
        new Promise((r) => setTimeout(r, 2800)),
      ]).then(() => { LD.f = 1; });
      // shader compile warm-up counts as the scene share of the loader
      setTimeout(() => { LD.i = 1; }, 450);
    }

    const tick = () => {
      if (doneRef.current) return;
      const now = performance.now();
      const raw = LD.f * 0.42 + LD.i * 0.33 + Math.min(1, (now - LD.t0) / Math.max(minT, 1)) * 0.25;
      const el = minT ? (now - LD.t0) / minT : 1;
      const tg = Math.min(raw, el, 1);
      LD.shown = Math.min(tg, LD.shown + (tg - LD.shown) * 0.12 + 0.0008);
      const p = LD.shown;
      motion.gateProgress = p;
      setProgress(p);
      if ((p >= 0.995 && raw >= 0.99) || now - LD.t0 > 9000) {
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

    const gate = gateRef.current;
    if (gate && !REDUCED) gate.style.clipPath = 'circle(150% at 50% 55%)';
    // 6G-style color-block splash: one saturated field, one black mark,
    // then it lifts away to reveal the book stage already in motion.
    if (splashRef.current && !REDUCED) {
      gsap.to(splashRef.current, {
        yPercent: -101,
        duration: 0.95,
        delay: 1.15,
        ease: 'power4.inOut',
        onComplete: () => setSplashGone(true),
      });
    }
    if (copyRef.current && !REDUCED) {
      gsap.fromTo(copyRef.current.children,
        { y: 26, opacity: 0 },
        { y: 0, opacity: 1, stagger: 0.11, duration: 0.9, ease: 'power3.out', delay: 0.25, clearProps: 'transform' });
    }
    return () => cancelAnimationFrame(raf);
  }, []);

  const enter = () => {
    if (!ready || doneRef.current) return;
    doneRef.current = true;
    if (REDUCED || !window.gsap) {
      motion.gateOpen = 1;
      setGone(true);
      onEntered();
      return;
    }
    gsap.to(motion, { gateOpen: 1, duration: 1.3, ease: 'power3.inOut' });
    gsap.to(copyRef.current.children, { y: -30, opacity: 0, stagger: 0.05, duration: 0.5, ease: 'power2.in' });
    gsap.to(gateRef.current, {
      clipPath: 'circle(0% at 50% 55%)',
      duration: 1.15,
      delay: 0.4,
      ease: 'power3.inOut',
      onComplete: () => setGone(true),
    });
    setTimeout(onEntered, 480);
  };

  // fully automatic: the moment loading completes, the disc flight plays
  // itself — no manual step between the visitor and the hero
  useEffect(() => {
    if (!ready || doneRef.current) return undefined;
    const t = setTimeout(enter, REDUCED ? 60 : 650);
    return () => clearTimeout(t);
  }, [ready]);

  if (gone) return null;
  const pct = Math.round(progress * 100);
  const msg = MSG[Math.min(5, Math.floor(progress * 5.99))];

  return (
    <section
      id="rq-gate"
      ref={gateRef}
      aria-label="Welcome to Redquill"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
    >
      {!splashGone && (
        <div className="rq-splash" ref={splashRef} aria-hidden="true">
          <span className="rq-splash-mark">R</span>
          <span className="rq-splash-word">Redquill — every line, annotated</span>
        </div>
      )}
      <div className="rq-gate-scene" aria-hidden="true">
        <ErrorBoundary>
          <Canvas
            frameloop={REDUCED ? 'demand' : 'always'}
            dpr={[1, 1.75]}
            camera={{ fov: 42, position: [0, 0.35, 8.4], near: 0.1, far: 40 }}
            gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
            onCreated={(state) => {
              if (REDUCED) state.invalidate();
              state.gl.toneMapping = THREE.ACESFilmicToneMapping;
              state.gl.toneMappingExposure = 1.15;
              state.gl.outputColorSpace = THREE.SRGBColorSpace;
            }}
          >
            <GateScene />
          </Canvas>
        </ErrorBoundary>
      </div>
      <div className="rq-gate-copy" ref={copyRef}>
        <span className="rq-gate-kicker">A quieter way to read code</span>
        <h1 className="rq-gate-title" aria-label="Redquill">
          {TITLE.map((c, i) => (
            <span key={i} className="rq-lt" style={{ animationDelay: `${0.15 + i * 0.07}s` }} aria-hidden="true">{c}</span>
          ))}
          <em aria-hidden="true">
            {TITLE2.map((c, i) => (
              <span key={i} className="rq-lt" style={{ animationDelay: `${0.36 + i * 0.07}s` }}>{c}</span>
            ))}
          </em>
        </h1>
        <svg className="rq-gate-stroke" viewBox="0 0 520 28" preserveAspectRatio="none" aria-hidden="true">
          <path pathLength="1" style={{ strokeDashoffset: 1 - progress }} d="M6 18C90 6 200 22 330 12S470 14 514 10" />
        </svg>
        <p className="rq-gate-sub">A little room to look closer.<br />Enter the margins.</p>
        <span id="rq-enter" aria-hidden="true" className={ready ? 'ready' : ''}>
          {ready ? 'Entering the margins ↗' : 'Binding the pages…'}
        </span>
        <span className="rq-gate-status" role="status">{msg}</span>
        <small className="rq-gate-foot">Independent project · Akshat Verma</small>
      </div>
      <span className="rq-gate-pct" aria-hidden="true">{String(pct).padStart(3, '0')}</span>
      <span className="rq-gate-motto" aria-hidden="true">every line, annotated</span>
      <div className="rq-gate-bar" aria-hidden="true">
        <i style={{ transform: `scaleX(${progress})` }} />
      </div>
    </section>
  );
}
