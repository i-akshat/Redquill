import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import WorldScene, { QualityGuard } from './three/WorldScene';
import Gate from './components/Gate';
import Cursor from './components/Cursor';
import InkField from './components/InkField';
import ReviewDesk from './review/ReviewDesk';
import { Header, Hero, Cards, Specimen, Manifesto, LanguageIndex, Story, WordmarkStrip, Marquee, Credit, Footer } from './components/Sections';
import useMotion from './hooks/useMotion';
import { motion, REDUCED, scrollToEl } from './store';

export default function App() {
  const [lang, setLang] = useState('Auto-detect');
  const [toastMsg, setToastMsg] = useState('');
  const [degraded, setDegraded] = useState(false);
  const [small, setSmall] = useState(() => typeof window !== 'undefined' && window.innerWidth < 700);
  const toastTimer = useRef(0);

  useMotion();

  useEffect(() => {
    const onResize = () => setSmall(window.innerWidth < 700);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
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

  const toTop = useCallback(() => {
    if (motion.lenis) motion.lenis.scrollTo(0, { duration: 1.8 });
    else window.scrollTo({ top: 0, behavior: REDUCED ? 'auto' : 'smooth' });
  }, []);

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
      <div className="glwrap" aria-hidden="true">
        <Canvas
          frameloop={REDUCED ? 'demand' : 'always'}
          dpr={degraded ? 1 : [1, small ? 1.5 : 1.75]}
          camera={{ fov: 40, near: 0.1, far: 60, position: [0, 0.35, 9.2] }}
          gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', stencil: false }}
          onCreated={(state) => { if (REDUCED) state.invalidate(); }}
        >
          <WorldScene effects={!small && !degraded} />
          <QualityGuard onDegrade={() => setDegraded(true)} />
        </Canvas>
      </div>
      <div className="aurora" aria-hidden="true" />
      <div className="contours" aria-hidden="true" />
      <InkField />
      <div className="vignette" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />

      <Header />
      <dialog id="install-help" className="install-help" aria-labelledby="install-title">
        <h2 id="install-title">Keep Redquill close.</h2>
        <p id="install-instructions">Open your browser’s menu and choose “Install app” or “Add to Home Screen”.</p>
        <button id="install-close" className="btn sm ghost" type="button">Continue browsing</button>
      </dialog>

      <main id="top">
        <Hero />
        <Cards />
        <Specimen />
        <Manifesto />
        <LanguageIndex onPick={pickLanguage} />
        <Story />
        <WordmarkStrip />
        <ReviewDesk lang={lang} setLang={setLang} onToast={showToast} />
        <Marquee />
        <Credit />
      </main>
      <Footer onTop={toTop} />

      <Cursor />
      <Gate onEntered={onEntered} />
    </>
  );
}
