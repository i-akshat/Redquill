import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { motion, REDUCED } from '../store';

// All page choreography lives here: Lenis smooth scroll, the hero intro,
// scroll reveals, the velocity-reactive marquee, the pinned story whose
// scrub drives the Three.js correction wipe, and the desk approach fade.
export default function useMotion() {
  useEffect(() => {
    const root = document;
    const showInk = () => root.querySelectorAll('.ann path').forEach((p) => { p.style.strokeDashoffset = 0; });

    // tonal-act zones: which scroll ranges sit on warm paper ground.
    // Re-measured whenever the page height changes (fonts, pins, results,
    // credit reveal), then re-applied to the current scroll position.
    const lightZones = [];
    let actLight = null;
    const inLight = (scrollY) => {
      // hysteresis: the act only flips after the viewport midline clears a
      // zone edge by 40px, so slow scrolling at a seam can't flap the theme
      const mid = scrollY + window.innerHeight * 0.5;
      if (actLight === null) {
        actLight = lightZones.some(([a, b]) => mid >= a && mid <= b);
      } else if (actLight) {
        actLight = lightZones.some(([a, b]) => mid >= a - 40 && mid <= b + 40);
      } else {
        actLight = lightZones.some(([a, b]) => mid >= a + 40 && mid <= b - 40);
      }
      return actLight;
    };
    const measureZones = () => {
      lightZones.length = 0;
      ['.hero', '.cards', '.spec', '.language-index', '.credit-section'].forEach((sel) => {
        const el = root.querySelector(sel);
        if (!el) return;
        const sec = el.closest('section') || el;
        const top = sec.getBoundingClientRect().top + window.scrollY;
        lightZones.push([top, top + sec.offsetHeight]);
      });
      document.body.classList.toggle('act-light', inLight(window.scrollY));
    };
    measureZones();
    const zoneTimer = setTimeout(measureZones, 1500);
    const onResizeZones = () => measureZones();
    window.addEventListener('resize', onResizeZones);
    if (document.fonts) document.fonts.ready.then(measureZones).catch(() => {});
    let zoneRo = null;
    if (typeof ResizeObserver !== 'undefined') {
      zoneRo = new ResizeObserver(measureZones);
      const mainEl = root.querySelector('main');
      const outEl = root.querySelector('#out');
      if (mainEl) zoneRo.observe(mainEl);
      if (outEl) zoneRo.observe(outEl);
    }

    if (REDUCED) {
      showInk();
      const setAct = () => document.body.classList.toggle('act-light', inLight(window.scrollY));
      setAct();
      window.addEventListener('scroll', setAct, { passive: true });
      root.querySelectorAll('.sl.bad').forEach((e) => e.classList.add('on'));
      motion.beginEntry = () => {
        const t = nowHeroTitle();
        if (t) t.focus({ preventScroll: true });
      };
      return () => {
        clearTimeout(zoneTimer);
        if (zoneRo) zoneRo.disconnect();
        window.removeEventListener('resize', onResizeZones);
        window.removeEventListener('scroll', setAct);
        motion.beginEntry = null;
      };
    }

    gsap.registerPlugin(ScrollTrigger);
    let lenis = null;
    let alive = true;
    const removers = [];

    const ctx = gsap.context(() => {
      lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.95, smoothWheel: true });
      motion.lenis = lenis;
      lenis.stop();
      lenis.on('scroll', ScrollTrigger.update);
      const rafCb = (t) => { if (alive && lenis) lenis.raf(t * 1000); };
      gsap.ticker.add(rafCb);
      removers.push(() => gsap.ticker.remove(rafCb));
      gsap.ticker.lagSmoothing(0);

      const hd = root.querySelector('header');
      const onLenisScroll = (e) => {
        if (hd) {
          hd.classList.toggle('hide', e.direction === 1 && e.scroll > 320);
          hd.classList.toggle('solid', e.scroll > 40);
        }
        document.body.classList.toggle('act-light', inLight(e.scroll));
      };
      document.body.classList.toggle('act-light', inLight(window.scrollY));
      lenis.on('scroll', onLenisScroll);
      // native scrolls (keyboard, find-in-page, programmatic jumps) keep the act in sync too
      const syncAct = () => document.body.classList.toggle('act-light', inLight(window.scrollY));
      window.addEventListener('scroll', syncAct, { passive: true });
      removers.push(() => window.removeEventListener('scroll', syncAct));
      ScrollTrigger.addEventListener('refresh', measureZones);
      removers.push(() => ScrollTrigger.removeEventListener('refresh', measureZones));

      // anchor links ride Lenis
      root.querySelectorAll('a[href^="#"]').forEach((a) => {
        const handler = (ev) => {
          const href = a.getAttribute('href');
          const t = href && href.length > 1 ? root.querySelector(href) : null;
          if (t && lenis) {
            ev.preventDefault();
            lenis.scrollTo(t, { offset: -10, duration: 1.6, easing: (x) => 1 - Math.pow(1 - x, 4) });
          }
        };
        a.addEventListener('click', handler);
        removers.push(() => a.removeEventListener('click', handler));
      });

      // hero initial states + intro (played when the gate opens)
      motion.heroIn = 0;
      gsap.set('.mega-ch', { yPercent: 120, rotate: 5 });
      gsap.set('.mega-disc', { scale: 0 });
      gsap.set('.mega-sub', { opacity: 0, y: 28 });
      gsap.set('.hero-kicker', { opacity: 0, y: 18 });
      gsap.set('.hero .lede, .hero-actions, .hero-bar, .hero-hint', { opacity: 0, y: 24 });
      gsap.set('.sticker, .hero-chip', { opacity: 0 });
      gsap.set('.logo, .hr', { opacity: 0, y: 24 });
      motion.playIntro = () => {
        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
        tl.to(motion, { heroIn: 1, duration: 1.7, ease: 'power3.out' }, 0.1)
          .to('.mega-ch', { yPercent: 0, rotate: 0, duration: 1.05, stagger: 0.07, ease: 'power4.out' }, 0)
          .to('.mega-disc', { scale: 1, duration: 1, ease: 'back.out(2.4)' }, 0.5)
          .to('.mega-sub', { opacity: 1, y: 0, duration: 0.9 }, 0.55)
          .to('.hero-kicker', { opacity: 1, y: 0, duration: 0.7 }, 0.35)
          .to('.hero .lede, .hero-actions, .hero-bar, .hero-hint', { opacity: 1, y: 0, duration: 0.85, stagger: 0.1 }, 0.75)
          .to('.sticker, .hero-chip', { opacity: 1, duration: 0.55, stagger: 0.1, clearProps: 'opacity' }, 0.95)
          .to('.logo, .hr', { opacity: 1, y: 0, duration: 0.9, stagger: 0.09, clearProps: 'transform' }, 0.85)
          .to('.hero .ann path', { strokeDashoffset: 0, duration: 1.3, ease: 'power2.inOut' }, 1.25);
        const rc = root.querySelector('#rule-count');
        if (rc) {
          const rv = +rc.textContent || 0;
          const co = { v: 0 };
          tl.to(co, {
            v: rv, duration: 1.5, ease: 'power2.out',
            onUpdate: () => { rc.textContent = Math.round(co.v); },
            onComplete: () => { rc.textContent = rv; },
          }, 0.9);
        }
        return tl;
      };
      motion.beginEntry = () => {
        if (lenis) lenis.start();
        ScrollTrigger.refresh();
        if (motion.playIntro) motion.playIntro();
        // entrance punctuation: the shockwave ring fires as the curtain lifts
        motion.pulseSeq = (motion.pulseSeq || 0) + 1;
      };

      // hero exit choreography: the 3D stage dissolves and scales open,
      // the wordmark loosens its tracking and fans letters at depth
      const hp = { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true };
      gsap.to('.hero-stage', { opacity: 0.06, scale: 1.14, ease: 'none', scrollTrigger: hp });
      gsap.to('.mega-word', { letterSpacing: '0.13em', ease: 'none', scrollTrigger: hp });
      gsap.to('.mega-word', { yPercent: -12, ease: 'none', scrollTrigger: hp });
      gsap.utils.toArray('.mega-ch').forEach((ch, idx) => {
        gsap.to(ch, { y: idx % 2 ? -22 : 18, ease: 'none', scrollTrigger: hp });
      });
      gsap.to('.mega-sub', { yPercent: -34, ease: 'none', scrollTrigger: hp });
      gsap.to('.hero .lede, .hero-actions', { yPercent: -52, ease: 'none', scrollTrigger: hp });
      gsap.to('.sticker, .hero-chip', { yPercent: -68, ease: 'none', scrollTrigger: hp });
      gsap.to('.hero-orbit', { scale: 1.32, opacity: 0.1, ease: 'none', scrollTrigger: hp });
      gsap.to('.badge-hero', { rotate: 120, ease: 'none', scrollTrigger: hp });
      gsap.fromTo('.hero-kicker', { opacity: 1, y: 0 }, { opacity: 0, y: -26, ease: 'none', immediateRender: false, scrollTrigger: hp });
      gsap.fromTo('.mega-disc', { scale: 1 }, { scale: 0.55, ease: 'none', immediateRender: false, scrollTrigger: hp });
      gsap.fromTo('.hero-hint', { opacity: 1 }, { opacity: 0, ease: 'none', immediateRender: false, scrollTrigger: hp });
      gsap.to('.hero-bar', { yPercent: -24, ease: 'none', scrollTrigger: hp });

      // hero mouse parallax: type, chips, and stickers drift at different depths
      const heroEl = root.querySelector('.hero');
      if (heroEl && window.matchMedia('(pointer:fine)').matches) {
        const layers = [
          ...root.querySelectorAll('.sticker, .hero-chip'),
        ].map((el) => ({ el, depth: parseFloat(el.dataset.depth || '20') }));
        const subEl = root.querySelector('.mega-sub');
        const discEl = root.querySelector('.mega-disc');
        // every letter is its own magnet, isolated on two inner spans so the
        // intro/scroll transform, the pointer tween, and the CSS hover never
        // share one element
        const letters = [...root.querySelectorAll('.mega-ch-in')].map((el) => ({
          x: gsap.quickTo(el, 'x', { duration: 0.9, ease: 'power3.out' }),
          y: gsap.quickTo(el, 'y', { duration: 0.9, ease: 'power3.out' }),
          r: gsap.quickTo(el, 'rotate', { duration: 1.1, ease: 'power3.out' }),
        }));
        // sub-plan, disc, and depth layers ride quickTo too: one reused tween
        // per property instead of a fresh gsap.to (with overwrite churn) on
        // every raw pointermove event
        const subX = subEl ? gsap.quickTo(subEl, 'x', { duration: 0.85, ease: 'power2.out' }) : null;
        const discTo = discEl ? {
          x: gsap.quickTo(discEl, 'x', { duration: 0.65, ease: 'power2.out' }),
          y: gsap.quickTo(discEl, 'y', { duration: 0.65, ease: 'power2.out' }),
        } : null;
        const layerTos = layers.map(({ el, depth }) => ({
          depth,
          x: gsap.quickTo(el, 'x', { duration: 0.9, ease: 'power2.out' }),
          y: gsap.quickTo(el, 'y', { duration: 0.9, ease: 'power2.out' }),
        }));
        const nebEl = root.querySelector('.hero-nebula');
        const onHeroMove = (e) => {
          // viewport fractions: zero layout reads on the pointermove hot path
          const mx = e.clientX / Math.max(window.innerWidth, 1) - 0.5;
          const my = e.clientY / Math.max(window.innerHeight, 1) - 0.5;
          letters.forEach((s, i) => {
            const d = 0.3 + (i % 4) * 0.24;
            s.x(mx * 34 * d);
            s.y(my * 22 * d);
            s.r(mx * 5 * d);
          });
          if (subX) subX(mx * 18);
          if (discTo) { discTo.x(mx * 20); discTo.y(my * 14); }
          if (nebEl) {
            nebEl.style.setProperty('--nx', `${(mx * 16).toFixed(1)}px`);
            nebEl.style.setProperty('--ny', `${(my * 10).toFixed(1)}px`);
          }
          layerTos.forEach(({ depth, x, y }) => { x(mx * depth); y(my * depth * 0.6); });
        };
        heroEl.addEventListener('pointermove', onHeroMove);
        removers.push(() => heroEl.removeEventListener('pointermove', onHeroMove));
        // clicking the wordmark fires the 3D shockwave ring
        const onWordDown = (e) => { if (e.target.closest && e.target.closest('.mega-word')) motion.pulseSeq = (motion.pulseSeq || 0) + 1; };
        heroEl.addEventListener('pointerdown', onWordDown);
        removers.push(() => heroEl.removeEventListener('pointerdown', onWordDown));
      }

      // reading progress + whole-page tunnel progress
      gsap.to('#pg', { scaleX: 1, ease: 'none', scrollTrigger: { scrub: 0.3, start: 0, end: 'max' } });
      gsap.to('#pg', { filter: 'hue-rotate(50deg)', ease: 'none', scrollTrigger: { trigger: document.body, start: 'top top', end: 'bottom bottom', scrub: 1 } });
      gsap.to(motion, {
        progress: 1, ease: 'none',
        scrollTrigger: { trigger: document.body, start: 'top top', end: 'bottom bottom', scrub: 1.1 },
      });

      // reveals + subtle alternating scroll parallax inside the cards deck
      gsap.utils.toArray('.card').forEach((card, i) => {
        gsap.from(card, {
          y: 70, opacity: 0, duration: 1.05, delay: i * 0.08, ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: { trigger: card, start: 'top 90%' },
        });
      });
      gsap.to('.card:nth-child(odd)', {
        y: -18, ease: 'none',
        scrollTrigger: { trigger: '.cards', start: 'top bottom', end: 'bottom top', scrub: true },
      });
      gsap.to('.card:nth-child(even)', {
        y: 18, ease: 'none',
        scrollTrigger: { trigger: '.cards', start: 'top bottom', end: 'bottom top', scrub: true },
      });
      // desk arrival = crisp GPU settle (no blur paint hitch)
      gsap.from('#review .wrap > *', {
        y: 36, opacity: 0, scale: 0.985, duration: 0.95, stagger: 0.1, ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: { trigger: '#review', start: 'top 74%' },
      });
      // encrypted / scramble-decode reveal on monospace kickers
      {
        const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789·';
        root.querySelectorAll('[data-scramble]').forEach((el) => {
          const orig = el.textContent;
          let rafId = 0;
          const runScramble = () => {
            cancelAnimationFrame(rafId);
            const start = performance.now();
            const dur = 540;
            const step = (now) => {
              if (!alive) return;
              const k = Math.min(1, (now - start) / dur);
              const lock = Math.floor(k * orig.length);
              let out = '';
              for (let i = 0; i < orig.length; i++) {
                if (i < lock || orig[i] === ' ' || orig[i] === '·') out += orig[i];
                else out += GLYPHS[(i * 7 + Math.floor(now / 36)) % GLYPHS.length];
              }
              el.textContent = out;
              if (k < 1) rafId = requestAnimationFrame(step);
              else el.textContent = orig;
            };
            rafId = requestAnimationFrame(step);
          };
          ScrollTrigger.create({ trigger: el, start: 'top 90%', once: true, onEnter: runScramble });
          removers.push(() => {
            cancelAnimationFrame(rafId);
            el.textContent = orig;
          });
        });
      }

      // display headings wipe in with a hard clip edge
      gsap.utils.toArray('.spec h2, .index-title, .credit-heading, .hh').forEach((el) => {
        gsap.from(el, {
          clipPath: 'inset(0 100% 0 0)', duration: 1.15, ease: 'power4.out', clearProps: 'clipPath',
          scrollTrigger: { trigger: el, start: 'top 86%' },
        });
      });
      gsap.from('.language-chip', {
        rotateX: 78, opacity: 0, transformOrigin: '50% 0%', duration: 0.7,
        stagger: { each: 0.035, from: 'random' }, ease: 'power3.out', clearProps: 'transform,opacity',
        scrollTrigger: { trigger: '#language-chips', start: 'top 88%' },
      });
      gsap.from('.index-note', {
        y: 16, opacity: 0, duration: 0.7, ease: 'power3.out', clearProps: 'transform,opacity',
        scrollTrigger: { trigger: '#language-chips', start: 'top 82%' },
      });
      gsap.fromTo('.index-copy', { y: 24 }, {
        y: -24, ease: 'none',
        scrollTrigger: { trigger: '.language-index', start: 'top bottom', end: 'bottom top', scrub: true },
      });
      // card icons draw themselves in as each card lands
      root.querySelectorAll('.card .ic path, .card .ic circle').forEach((p) => {
        try {
          const len = p.getTotalLength();
          p.style.strokeDasharray = len;
          p.style.strokeDashoffset = len;
          gsap.to(p, {
            strokeDashoffset: 0, duration: 1.1, ease: 'power2.out',
            scrollTrigger: { trigger: p.closest('.card'), start: 'top 85%' },
          });
        } catch (e) { /* geometry API unavailable — icon stays static */ }
      });
      // horizontal finding gallery
      {
        const trackEl = root.querySelector('#track');
        if (trackEl) {
          gsap.to(trackEl, {
            x: () => Math.min(0, -(trackEl.scrollWidth - window.innerWidth + window.innerWidth * 0.08)),
            ease: 'none',
            scrollTrigger: {
              trigger: '.hgal', start: 'top top', end: () => '+=' + Math.max(trackEl.scrollWidth, window.innerWidth),
              pin: true, scrub: 1, invalidateOnRefresh: true,
            },
          });
        }
      }
      gsap.from('.credit-banner', {
        y: 70, opacity: 0, duration: 1, ease: 'power3.out', clearProps: 'transform,opacity',
        scrollTrigger: { trigger: '.credit-banner', start: 'top 85%' },
      });
      gsap.fromTo('.credit-heading', { y: 20 }, {
        y: -20, ease: 'none',
        scrollTrigger: { trigger: '.credit-section', start: 'top bottom', end: 'bottom top', scrub: true },
      });
      gsap.from('.ft > *', {
        y: 24, opacity: 0, duration: 0.8, stagger: 0.08, ease: 'power3.out', clearProps: 'transform,opacity',
        scrollTrigger: { trigger: 'footer', start: 'top 88%' },
      });
      gsap.to('.badge-credit', { rotate: 180, ease: 'none', scrollTrigger: { trigger: '.credit-section', start: 'top bottom', end: 'bottom top', scrub: true } });
      gsap.fromTo('.quill-stage', { y: 46 }, {
        y: -46, ease: 'none',
        scrollTrigger: { trigger: '.credit-section', start: 'top bottom', end: 'bottom top', scrub: true },
      });
      // signature writes itself in as the credit scrolls into view
      gsap.from('.signature .sig-text', {
        opacity: 0, x: -14, duration: 1.2, ease: 'power3.out',
        scrollTrigger: { trigger: '.credit-banner', start: 'top 70%' },
      });
      gsap.to('.signature path', {
        strokeDashoffset: 0, duration: 1.4, delay: 0.5, ease: 'power2.inOut',
        scrollTrigger: { trigger: '.credit-banner', start: 'top 70%' },
      });
      // velocity skew: non-pinned sections lean into fast scrolls without breaking
      // ScrollTrigger position:fixed pins inside <main>
      {
        const skewEls = root.querySelectorAll('.hero, .cards, .specwrap, .manifesto p, .index-inner, .wordmark-strip, .hh');
        let sv = 0;
        let skew = 0;
        const onSkew = (e) => { sv = e.velocity || 0; };
        lenis.on('scroll', onSkew);
        const tickSkew = () => {
          if (!alive || !skewEls.length) return;
          const target = Math.max(-2.2, Math.min(2.2, sv * 0.045));
          skew += (target - skew) * 0.09;
          sv *= 0.88;
          const ca = Math.min(Math.abs(sv) / 30, 1);
          if (Math.abs(ca - (tickSkew.c || 0)) > 0.04) {
            tickSkew.c = ca;
            document.documentElement.style.setProperty('--ca', ca.toFixed(2));
          }
          // grain tightens on fast scrolls, settles back to stillness
          const grainEl = root.querySelector('.grain');
          if (grainEl) {
            const go = 0.05 + ca * 0.10;
            if (Math.abs(go - (tickSkew.g || 0)) > 0.005) {
              tickSkew.g = go;
              grainEl.style.opacity = go.toFixed(3);
            }
          }
          const val = Math.abs(skew) > 0.01 ? `skewY(${skew.toFixed(3)}deg)` : '';
          if (val !== (tickSkew.v || '')) {
            tickSkew.v = val;
            skewEls.forEach((el) => { el.style.transform = val; });
          }
        };
        gsap.ticker.add(tickSkew);
        removers.push(() => {
          gsap.ticker.remove(tickSkew);
          skewEls.forEach((el) => { el.style.transform = ''; });
        });
      }
      gsap.to('#review .ann path', {
        strokeDashoffset: 0, duration: 1.3, ease: 'power2.inOut',
        scrollTrigger: { trigger: '#review .t', start: 'top 80%' },
      });

      // manifesto: words ink in as you read down the statement,
      // with a light sweep, red-pen underline, and margin beats
      gsap.fromTo('.manifesto-inner', { scale: 0.985 }, {
        scale: 1, ease: 'none',
        scrollTrigger: { trigger: '.manifesto', start: 'top bottom', end: 'bottom top', scrub: true },
      });
      gsap.to('.mw', {
        opacity: 1, stagger: 0.08, ease: 'none',
        scrollTrigger: { trigger: '.manifesto', start: 'top 78%', end: 'bottom 42%', scrub: true },
      });
      gsap.fromTo('.manifesto p', { backgroundPosition: '115% 0' }, {
        backgroundPosition: '-15% 0', ease: 'none',
        scrollTrigger: { trigger: '.manifesto', start: 'top 85%', end: 'bottom 35%', scrub: true },
      });
      gsap.to('.mw-underline path', {
        strokeDashoffset: 0, ease: 'none',
        scrollTrigger: { trigger: '.manifesto', start: 'top 52%', end: 'bottom 44%', scrub: true },
      });
      gsap.fromTo('.manifesto-note', { opacity: 0, x: -16 }, {
        opacity: 1, x: 0, ease: 'none',
        scrollTrigger: { trigger: '.manifesto', start: 'top 62%', end: 'bottom 46%', scrub: true },
      });
      gsap.to('.mbeat', {
        opacity: 1, y: 0, stagger: 0.2, ease: 'none',
        scrollTrigger: { trigger: '.manifesto', start: 'top 68%', end: 'bottom 40%', scrub: true },
      });

      // the giant outline wordmark drifts across the frame before the desk
      gsap.fromTo('.wordmark-track', { xPercent: -13 }, {
        xPercent: 0, ease: 'none',
        scrollTrigger: { trigger: '.wordmark-strip', start: 'top bottom', end: 'bottom top', scrub: true },
      });

      // specimen marks appear one by one
      gsap.from('.sl', {
        clipPath: 'inset(0 100% 0 0)', stagger: 0.09, duration: 0.65, ease: 'power3.out', clearProps: 'clipPath',
        scrollTrigger: { trigger: '#specimen', start: 'top 80%' },
      });
      ScrollTrigger.create({
        trigger: '#specimen', start: 'top 68%', once: true,
        onEnter: () => root.querySelectorAll('.sl.bad').forEach((e, i) => setTimeout(() => e.classList.add('on'), 600 + i * 450)),
      });
      gsap.from('.spec-callout', {
        y: 22, opacity: 0, duration: 0.8, ease: 'power3.out', clearProps: 'transform,opacity',
        scrollTrigger: { trigger: '#specimen', start: 'top 72%' },
      });
      // specimen text column drifts against the scroll at its own depth
      gsap.fromTo('.spt', { y: 30 }, {
        y: -30, ease: 'none',
        scrollTrigger: { trigger: '#specimen', start: 'top bottom', end: 'bottom top', scrub: true },
      });
      // display headings drift against the scroll at their own depth
      gsap.utils.toArray('.spec h2, .index-title').forEach((el) => {
        gsap.fromTo(el, { y: 26 }, {
          y: -26, ease: 'none',
          scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true },
        });
      });
      // specimen paper drifts and settles its tilt as it crosses the frame
      gsap.fromTo('.paper.spec-compare', { rotate: 1.4 }, {
        rotate: 0.2, ease: 'none',
        scrollTrigger: { trigger: '#specimen', start: 'top bottom', end: 'bottom top', scrub: true },
      });

      // desk scans in with a hard clip edge, then the focus-pull settles it
      gsap.from('.desk', {
        clipPath: 'inset(0 0 100% 0)', duration: 1.15, ease: 'power4.inOut', clearProps: 'clipPath',
        scrollTrigger: { trigger: '#review', start: 'top 65%' },
      });
      // gallery glyphs drift subtly against the card rail (depth inside the pin)
      gsap.to('.hcard-g', {
        x: -14, ease: 'none',
        scrollTrigger: { trigger: '.hgal', start: 'top top', end: 'bottom top', scrub: true },
      });
      // ghost numerals parallax through the story
      gsap.to('.story-ghost', {
        yPercent: -24, ease: 'none',
        scrollTrigger: { trigger: '#story', start: 'top bottom', end: 'bottom top', scrub: true },
      });

      // the desk approach: the world layers thin out inside the scene itself
      // (never the canvas ground, so light/dark acts can never mis-match)
      gsap.to(motion, { deskFade: 0.18, ease: 'none', scrollTrigger: { trigger: '#review', start: 'top 90%', end: 'top 25%', scrub: true } });
      gsap.fromTo(motion, { deskFade: 0.18 }, { deskFade: 1, ease: 'none', immediateRender: false, scrollTrigger: { trigger: '#review', start: 'bottom 75%', end: 'bottom 20%', scrub: true } });
      // arrival beats: shockwave rings punctuate the story's end and the
      // desk approach (once each, on first crossing)
      ScrollTrigger.create({
        trigger: '#story', start: 'bottom 85%', once: true,
        onEnter: () => { motion.pulseSeq = (motion.pulseSeq || 0) + 1; },
      });
      ScrollTrigger.create({
        trigger: '#review', start: 'top 62%', once: true,
        onEnter: () => { motion.pulseSeq = (motion.pulseSeq || 0) + 1; },
      });

      // keep ScrollTrigger & tonal zones synced when ReviewDesk expands/collapses
      const reviewEl = root.querySelector('#review');
      if (reviewEl && typeof ResizeObserver !== 'undefined') {
        let rRaf = 0;
        const ro = new ResizeObserver(() => {
          cancelAnimationFrame(rRaf);
          rRaf = requestAnimationFrame(() => {
            measureZones();
            ScrollTrigger.refresh();
          });
        });
        ro.observe(reviewEl);
        removers.push(() => {
          cancelAnimationFrame(rRaf);
          ro.disconnect();
        });
      }

      // marquee follows the reader's pace and direction
      const mq = root.querySelector('#mq');
      if (mq) {
        const mqt = gsap.to(mq, { xPercent: -50, duration: 38, ease: 'none', repeat: -1 });
        let direction = 1;
        let velocity = 0;
        let timeScale = 1;
        const onVel = (e) => {
          if (e.velocity) direction = e.velocity > 0 ? 1 : -1;
          velocity = Math.abs(e.velocity || 0);
        };
        lenis.on('scroll', onVel);
        // hovering the marquee slows it to a crawl so it can be read.
        // pointerover/out (bubbling) as well as enter/leave: entries that
        // happen via scroll-under or child targets miss pointerenter alone.
        let mqHover = false;
        const mqWrap = root.querySelector('.mq-wrap');
        const mqEnter = () => { mqHover = true; };
        const mqLeave = () => { mqHover = false; };
        const mqOver = (e) => { if (e.target.closest && e.target.closest('.mq-wrap')) mqHover = true; };
        const mqOut = (e) => { if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('.mq-wrap')) mqHover = false; };
        if (mqWrap) {
          mqWrap.addEventListener('pointerenter', mqEnter);
          mqWrap.addEventListener('pointerleave', mqLeave);
          mqWrap.addEventListener('pointerover', mqOver);
          mqWrap.addEventListener('pointerout', mqOut);
          removers.push(() => {
            mqWrap.removeEventListener('pointerenter', mqEnter);
            mqWrap.removeEventListener('pointerleave', mqLeave);
            mqWrap.removeEventListener('pointerover', mqOver);
            mqWrap.removeEventListener('pointerout', mqOut);
          });
        }
        const tick = () => {
          if (!alive) return;
          const target = mqHover ? 0.12 : direction * (1 + Math.min(velocity, 40) * 0.35);
          timeScale += (target - timeScale) * 0.08;
          mqt.timeScale(timeScale);
          velocity *= 0.9;
        };
        gsap.ticker.add(tick);
        removers.push(() => gsap.ticker.remove(tick));
      }

      // pinned story: captions crossfade while the wipe corrects every page
      const story = root.querySelector('#story');
      if (story) {
        story.classList.add('is-pinned');
        const steps = gsap.utils.toArray('.story-step');
        const dots = root.querySelectorAll('.story-progress i');
        const marks = root.querySelector('#marks');
        gsap.set(steps.slice(1), { autoAlpha: 0, y: 44 });
        gsap.timeline({
          scrollTrigger: {
            trigger: story, start: 'top top', end: 'bottom bottom', scrub: 0.65, invalidateOnRefresh: true,
            onUpdate: (self) => {
              const active = self.progress < 0.33 ? 0 : self.progress < 0.66 ? 1 : 2;
              dots.forEach((dot, i) => dot.classList.toggle('on', i === active));
            },
          },
        })
          .to(steps[0], { autoAlpha: 0, y: -44, duration: 0.1 }, 0.28)
          .fromTo(steps[1], { autoAlpha: 0, y: 44 }, { autoAlpha: 1, y: 0, duration: 0.1 }, 0.34)
          .to(steps[1], { autoAlpha: 0, y: -44, duration: 0.1 }, 0.62)
          .fromTo(steps[2], { autoAlpha: 0, y: 44 }, { autoAlpha: 1, y: 0, duration: 0.1 }, 0.68)
          .to(motion, { wipe: 1, duration: 0.34, ease: 'none' }, 0.3)
          .set({}, {}, 1);
        gsap.fromTo('.story-meter', { opacity: 0 }, {
          opacity: 1, ease: 'none',
          scrollTrigger: { trigger: story, start: 'top 70%', end: 'top 30%', scrub: true },
        });
        let lm = -1;
        const tick = () => {
          if (!alive) return;
          const m = motion.wipe;
          if (m === lm) return;
          lm = m;
          if (marks) marks.textContent = String(Math.round(23 * (1 - m))).padStart(2, '0');
          story.style.setProperty('--m', m.toFixed(3));
        };
        gsap.ticker.add(tick);
        removers.push(() => gsap.ticker.remove(tick));
      }

      // magnetic buttons + tilting, spotlight cards (fine pointers only).
      // Raw pointermove fires faster than the frame rate; coalesce each
      // element's latest position into one rAF write so rect reads and var
      // writes batch once per frame instead of thrashing per event.
      if (window.matchMedia('(pointer:fine)').matches) {
        const sv = (el, k, v) => el.style.setProperty(k, v);
        const pending = new Map();
        let schedRaf = 0;
        const queue = (el, fn) => {
          pending.set(el, fn);
          if (schedRaf) return;
          schedRaf = requestAnimationFrame(() => {
            schedRaf = 0;
            pending.forEach((f) => f());
            pending.clear();
          });
        };
        root.querySelectorAll('.btn, .hr a, .logo').forEach((b) => {
          const move = (e) => {
            const { clientX, clientY } = e;
            queue(b, () => {
              const r = b.getBoundingClientRect();
              sv(b, '--bx', `${(clientX - r.left - r.width / 2) * 0.22}px`);
              sv(b, '--by', `${(clientY - r.top - r.height / 2) * 0.3}px`);
            });
          };
          const leave = () => { pending.delete(b); sv(b, '--bx', '0px'); sv(b, '--by', '0px'); };
          b.addEventListener('pointermove', move);
          b.addEventListener('pointerleave', leave);
          removers.push(() => { b.removeEventListener('pointermove', move); b.removeEventListener('pointerleave', leave); });
        });
        // desk perimeter spotlight: tracks pointer cleanly without blurring textarea code
        const deskEl = root.querySelector('.desk');
        if (deskEl) {
          const dMove = (e) => {
            const { clientX, clientY } = e;
            queue(deskEl, () => {
              const r = deskEl.getBoundingClientRect();
              sv(deskEl, '--dgx', `${clientX - r.left}px`);
              sv(deskEl, '--dgy', `${clientY - r.top}px`);
            });
          };
          const dLeave = () => { pending.delete(deskEl); sv(deskEl, '--dgx', '50%'); sv(deskEl, '--dgy', '-120px'); };
          deskEl.addEventListener('pointermove', dMove);
          deskEl.addEventListener('pointerleave', dLeave);
          removers.push(() => {
            deskEl.removeEventListener('pointermove', dMove);
            deskEl.removeEventListener('pointerleave', dLeave);
          });
        }
        // hero chips magnet on the independent translate property so they
        // compose with (never fight) their GSAP parallax transforms
        root.querySelectorAll('.hero-chip').forEach((c) => {
          const move = (e) => {
            const { clientX, clientY } = e;
            queue(c, () => {
              const r = c.getBoundingClientRect();
              sv(c, '--hx', `${(clientX - r.left - r.width / 2) * 0.18}px`);
              sv(c, '--hy', `${(clientY - r.top - r.height / 2) * 0.22}px`);
            });
          };
          const leave = () => { pending.delete(c); sv(c, '--hx', '0px'); sv(c, '--hy', '0px'); };
          c.addEventListener('pointermove', move);
          c.addEventListener('pointerleave', leave);
          removers.push(() => { c.removeEventListener('pointermove', move); c.removeEventListener('pointerleave', leave); });
        });
        root.querySelectorAll('.card, .hcard, .language-chip, .paper, .credit-banner').forEach((c) => {
          const move = (e) => {
            const { clientX, clientY } = e;
            queue(c, () => {
              const r = c.getBoundingClientRect();
              const px = (clientX - r.left) / Math.max(r.width, 1);
              const py = (clientY - r.top) / Math.max(r.height, 1);
              if (c.classList.contains('card')) {
                sv(c, '--ry', `${(px - 0.5) * 10}deg`);
                sv(c, '--rx', `${(0.5 - py) * 8}deg`);
              } else if (c.classList.contains('hcard')) {
                sv(c, '--hry', `${(px - 0.5) * 8}deg`);
                sv(c, '--hrx', `${(0.5 - py) * 6}deg`);
              } else if (c.classList.contains('credit-banner')) {
                sv(c, '--bry', `${(px - 0.5) * 5}deg`);
                sv(c, '--brx', `${(0.5 - py) * 4}deg`);
              }
              sv(c, '--gx', `${px * 100}%`);
              sv(c, '--gy', `${py * 100}%`);
            });
          };
          const leave = () => {
            pending.delete(c);
            if (c.classList.contains('card')) { sv(c, '--rx', '0deg'); sv(c, '--ry', '0deg'); }
            else if (c.classList.contains('hcard')) { sv(c, '--hrx', '0deg'); sv(c, '--hry', '0deg'); }
            else if (c.classList.contains('credit-banner')) { sv(c, '--brx', '0deg'); sv(c, '--bry', '0deg'); }
          };
          // focusing one card dims its siblings (transparency model):
          // the hovered card stays solid, the others recede
          const focusOn = () => c.closest('.cards')?.classList.add('card-focus');
          const focusOff = () => c.closest('.cards')?.classList.remove('card-focus');
          c.addEventListener('pointerenter', focusOn);
          c.addEventListener('pointerleave', focusOff);
          c.addEventListener('pointermove', move);
          c.addEventListener('pointerleave', leave);
          removers.push(() => {
            c.removeEventListener('pointermove', move);
            c.removeEventListener('pointerleave', leave);
            c.removeEventListener('pointerenter', focusOn);
            c.removeEventListener('pointerleave', focusOff);
          });
        });

      }
    });

    if (document.fonts) document.fonts.ready.then(() => ScrollTrigger.refresh()).catch(() => {});

    return () => {
      alive = false;
      clearTimeout(zoneTimer);
      if (zoneRo) zoneRo.disconnect();
      window.removeEventListener('resize', onResizeZones);
      removers.forEach((fn) => fn());
      ctx.revert();
      if (lenis) lenis.destroy();
      motion.lenis = null;
      motion.playIntro = null;
      motion.beginEntry = null;
    };
  }, []);
}

function nowHeroTitle() {
  return document.querySelector('#hero-title');
}
