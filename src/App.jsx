import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import WorldScene, { QualityGuard } from './three/WorldScene';
import Gate from './components/Gate';
import Cursor from './components/Cursor';
import InkField from './components/InkField';
import ReviewDesk from './review/ReviewDesk';
import AtlasPage from './pages/AtlasPage';
import CraftPage from './pages/CraftPage';
import LabPage from './pages/LabPage';
import CommandPalette from './components/CommandPalette';
import { Header, Hero, Cards, Specimen, Manifesto, HGal, LanguageIndex, Story, WordmarkStrip, Marquee, Credit, ExploreStrip, Footer, ChapterRail } from './components/Sections';
import useMotion from './hooks/useMotion';
import { motion, REDUCED, scrollToEl } from './store';
import ErrorBoundary from './components/ErrorBoundary';

function GlowFollower() {
  const ref = useRef(null);
  useEffect(() => {
    if (REDUCED || !ref.current) return undefined;
    const el = ref.current;
    let tx = window.innerWidth / 2;
    let ty = window.innerHeight / 2;
    let x = tx;
    let y = ty;
    let raf = 0;
    let lastT = 0;
    const onMove = (e) => { tx = e.clientX; ty = e.clientY; };
    const loop = (t) => {
      raf = requestAnimationFrame(loop);
      const dt = lastT ? Math.min((t - lastT) / 1000, 0.05) : 1 / 60;
      lastT = t;
      const k = 1 - Math.exp(-6 * dt);
      x += (tx - x) * k;
      y += (ty - y) * k;
      el.style.transform = `translate(${x}px,${y}px)`;
    };
    raf = requestAnimationFrame(loop);
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
    };
  }, []);
  if (REDUCED) return null;
  return <div ref={ref} className="glow-follow" aria-hidden="true" />;
}

const PAGE_HASHES = new Set(['desk', 'atlas', 'craft', 'lab']);

function initialPage() {
  // The main site always opens on the Desk. A stale page hash in the URL
  // (#lab from an earlier visit) must never strand a fresh load on a
  // subpage; page hashes only take effect on in-session hashchange.
  return 'desk';
}

export default function App() {
  const [page, setPage] = useState(initialPage);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [presetPayload, setPresetPayload] = useState(null);
  const [lang, setLang] = useState('Auto-detect');
  const [toastMsg, setToastMsg] = useState('');
  const [degraded, setDegraded] = useState(false);
  const [small, setSmall] = useState(() => typeof window !== 'undefined' && window.innerWidth < 700);
  const [demoNonce, setDemoNonce] = useState(0);
  const [tipWord, setTipWord] = useState(null);
  const tipRef = useRef(null);
  const toastTimer = useRef(0);
  const lastMouse = useRef({ x: -999, y: -999 });

  useEffect(() => {
    const onMove = (e) => {
      lastMouse.current = { x: e.clientX, y: e.clientY };
      if (tipRef.current) {
        tipRef.current.style.transform = `translate(${e.clientX + 18}px,${e.clientY - 14}px)`;
      }
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    if (tipWord && tipRef.current) {
      const { x, y } = lastMouse.current;
      if (x > -100) tipRef.current.style.transform = `translate(${x + 18}px,${y - 14}px)`;
    }
  }, [tipWord]);

  useMotion();

  useEffect(() => {
    const onResize = () => setSmall(window.innerWidth < 700);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // mobile browser chrome follows the tonal act (paper vs void)
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return undefined;
    const syncTheme = () => {
      meta.setAttribute('content', document.body.classList.contains('act-light') ? '#f4f1ea' : '#0c0c0b');
    };
    syncTheme();
    const mo = new MutationObserver(syncTheme);
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, []);

  const showToast = useCallback((m) => {
    setToastMsg(m);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 2400);
  }, []);

  const onEntered = useCallback(() => {
    if (motion.beginEntry) motion.beginEntry();
    const title = document.querySelector('#hero-title');
    if (title && !REDUCED) title.focus({ preventScroll: true });
  }, []);

  const pickLanguage = useCallback((l) => {
    setLang(l);
    showToast(l + ' selected');
    scrollToEl(document.querySelector('#review'), -70);
  }, [showToast]);

  const flyToDemo = useCallback((word) => {
    setDemoNonce((n) => n + 1);
    scrollToEl(document.querySelector('#review'), -70);
    showToast(word ? `${word} · sample loaded locally` : 'Sample loaded locally');
  }, [showToast]);

  const onCardHover = useCallback((w) => setTipWord(w), []);

  const toTop = useCallback(() => {
    if (motion.lenis) motion.lenis.scrollTo(0, { duration: 1.8 });
    else window.scrollTo({ top: 0, behavior: REDUCED ? 'auto' : 'smooth' });
  }, []);

  const copyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('Link copied');
    } catch (e) {
      showToast('Link is in the address bar');
    }
  }, [showToast]);

  const navigatePage = useCallback((nextPage, targetSel = null) => {
    setPage(nextPage);
    if (typeof window !== 'undefined' && PAGE_HASHES.has(nextPage) && !targetSel) {
      const nextHash = `#${nextPage}`;
      if (window.location.hash !== nextHash) {
        window.history.pushState(null, '', nextHash);
      }
    }
    if (nextPage !== 'desk') {
      document.body.classList.remove('act-light');
    }
    requestAnimationFrame(() => {
      if (targetSel) {
        const el = document.querySelector(targetSel);
        if (el) { scrollToEl(el, -70); return; }
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
      if (motion.lenis) motion.lenis.scrollTo(0, { immediate: true });
    });
  }, []);

  useEffect(() => {
    // Ignore the initial-load hashchange (browsers fire it when opening a
    // URL that already carries #lab/#atlas): a fresh load always lands on
    // Desk; only later, deliberate hash changes switch pages.
    const initialHash = window.location.hash.replace('#', '').toLowerCase();
    let firstHash = true;
    const onHash = () => {
      const h = window.location.hash.replace('#', '').toLowerCase();
      if (firstHash) {
        firstHash = false;
        if (h === initialHash) return;
      }
      if (PAGE_HASHES.has(h)) setPage(h);
    };
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('hashchange', onHash);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const launchFromAtlas = useCallback((picked) => {
    setLang(picked);
    showToast(`${picked} selected`);
    navigatePage('desk', '#review');
  }, [navigatePage, showToast]);

  const tryThreatInDesk = useCallback((pickedLang, snippet) => {
    setPresetPayload({ lang: pickedLang, code: snippet, nonce: Date.now() });
    showToast(`${pickedLang} threat loaded`);
    navigatePage('desk', '#review');
  }, [navigatePage, showToast]);

  const loadSampleCmd = useCallback((pickedLang) => {
    const samples = {
      Python: 'def login(user, pw):\n  q = "SELECT * FROM u WHERE n=\'" + user\n  return db.execute(q).fetchone()\n',
      JavaScript: 'function run(req) {\n  return eval(req.query.expr);\n}\n',
      'C++': 'void f(const char* s) {\n  char b[16];\n  strcpy(b, s);\n}\n',
      SQL: 'DELETE FROM sessions;\n',
    };
    setPresetPayload({ lang: pickedLang, code: samples[pickedLang] || '', nonce: Date.now() });
    navigatePage('desk', '#review');
  }, [navigatePage]);

  // PWA install flow (native prompt where supported, guided fallback otherwise)
  useEffect(() => {
    const button = document.getElementById('install-app');
    const guide = document.getElementById('install-help');
    const instructions = document.getElementById('install-instructions');
    if (!button || !guide || !instructions) return undefined;
    let promptEvent = null;
    const standalone = () =>
      window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (standalone()) button.hidden = true;

    const onBefore = (event) => { event.preventDefault(); promptEvent = event; };
    const onInstalled = () => { promptEvent = null; button.hidden = true; };
    const onClick = async () => {
      if (promptEvent) {
        const ev = promptEvent;
        promptEvent = null;
        try {
          await ev.prompt();
          const choice = await ev.userChoice;
          if (choice.outcome === 'accepted') button.hidden = true;
          return;
        } catch (e) { /* fall through to the guide */ }
      }
      if (!window.isSecureContext) {
        instructions.textContent = 'Open Redquill from its HTTPS address (or localhost) before installing.';
      } else if (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
        instructions.textContent = 'In Safari, tap Share, then choose “Add to Home Screen”.';
      } else {
        instructions.textContent = 'Open your browser’s menu and choose “Install app” or “Add to Home Screen”.';
      }
      guide.showModal();
    };
    const onClose = () => guide.close();
    const onGuideClick = (event) => { if (event.target === guide) guide.close(); };

    window.addEventListener('beforeinstallprompt', onBefore);
    window.addEventListener('appinstalled', onInstalled);
    button.addEventListener('click', onClick);
    document.getElementById('install-close')?.addEventListener('click', onClose);
    guide.addEventListener('click', onGuideClick);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBefore);
      window.removeEventListener('appinstalled', onInstalled);
      button.removeEventListener('click', onClick);
      document.getElementById('install-close')?.removeEventListener('click', onClose);
      guide.removeEventListener('click', onGuideClick);
    };
  }, []);

  return (
    <>
      <a className="skip" href="#review">Skip to code review</a>
      <div id="toast" role="status" aria-live="polite" className={toastMsg ? 'on' : ''}>{toastMsg}</div>
      <div id="pg" aria-hidden="true" />
      <div className="glwrap" aria-hidden="true" style={{ opacity: page === 'desk' ? 1 : 0 }}>
        <ErrorBoundary>
        <Canvas
          frameloop={page !== 'desk' ? 'never' : REDUCED ? 'demand' : 'always'}
          dpr={degraded ? 1 : [1, small ? 1.25 : 1.5]}
          camera={{ fov: 40, near: 0.1, far: 60, position: [0, 0.35, 9.2] }}
          gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', stencil: false }}
          onCreated={(state) => {
            if (REDUCED) state.invalidate();
            // Cinematic tone mapping: ACESFilmic for a proper filmic response,
            // slightly raised exposure so the plum-black void keeps detail.
            state.gl.toneMapping = THREE.ACESFilmicToneMapping;
            state.gl.toneMappingExposure = 1.15;
            state.gl.outputColorSpace = THREE.SRGBColorSpace;
          }}
        >
          <WorldScene effects={!small && !degraded} onCardHover={onCardHover} onCardClick={flyToDemo} />
          <QualityGuard onDegrade={() => setDegraded(true)} />
        </Canvas>
        </ErrorBoundary>
      </div>
      <div className="aurora" aria-hidden="true" />
      <div className="contours" aria-hidden="true" />
      <GlowFollower />
      <InkField />
      <div className="vignette" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />

      <Header page={page} onNavigate={navigatePage} />
      {page !== 'desk' && (
        <button type="button" className="btn ghost sm page-back" onClick={() => navigatePage('desk')}>← Desk</button>
      )}
      <dialog id="install-help" className="install-help" aria-labelledby="install-title">
        <h2 id="install-title">Keep Redquill close.</h2>
        <p id="install-instructions">Open your browser’s menu and choose “Install app” or “Add to Home Screen”.</p>
        <button id="install-close" className="btn sm ghost" type="button">Continue browsing</button>
      </dialog>

      <div hidden={page !== 'desk'}>
        <main id="top">
          <Hero />
          <Cards />
          <Specimen />
          <Manifesto />
          <HGal onPick={flyToDemo} />
          <LanguageIndex onPick={pickLanguage} activeLang={lang} />
          <Story />
          <WordmarkStrip />
          <ReviewDesk lang={lang} setLang={setLang} onToast={showToast} demoNonce={demoNonce} presetPayload={presetPayload} />
          <Marquee />
          <Credit />
          <ExploreStrip onNavigate={navigatePage} />
        </main>
        <ChapterRail />
      </div>
      {page === 'atlas' && <AtlasPage activeLang={lang} onLaunchReview={launchFromAtlas} />}
      {page === 'craft' && <CraftPage onGoDesk={() => navigatePage('desk', '#review')} />}
      {page === 'lab' && <LabPage onTryThreat={tryThreatInDesk} />}
      <Footer onTop={toTop} onShare={copyLink} />
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} onNavigate={navigatePage} onLoadSample={loadSampleCmd} />

      <Cursor />
      {tipWord && (
        <div id="tip" ref={tipRef} className="on" role="status">
          <small>Finding</small>
          <b>{tipWord}</b>
        </div>
      )}
      <Gate onEntered={onEntered} />
    </>
  );
}
