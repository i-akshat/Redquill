import { useEffect, useRef } from 'react';
import { REDUCED } from '../store';

// Flowing ink strokes that bend around the pointer (paused in hidden tabs).
export default function InkField() {
  const ref = useRef(null);

  useEffect(() => {
    if (REDUCED) return;
    // a full-screen 2d canvas at device pixels is a luxury: skip it entirely
    // on low-core devices where it would cost frames during pointer movement
    if ((navigator.hardwareConcurrency || 8) <= 4) return;
    const c = ref.current;
    const x = c && c.getContext('2d');
    if (!x) return;

    const D = document.documentElement;
    const red = () => getComputedStyle(D).getPropertyValue('--red').trim() || '#ff5a38';
    const ink = () => getComputedStyle(D).getPropertyValue('--ink').trim() || '#f3ead9';
    let mx = window.innerWidth / 2;
    let my = window.innerHeight / 2;
    let W = 0, H = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    let P = [];
    let t = 0;
    let vis = true;
    let fc = 0;
    let R = red();
    let K = ink();

    const size = () => {
      W = c.width = window.innerWidth * dpr;
      H = c.height = window.innerHeight * dpr;
      c.style.width = window.innerWidth + 'px';
      c.style.height = window.innerHeight + 'px';
      const n = Math.round((window.innerWidth * window.innerHeight) / 32000);
      P = Array.from({ length: n }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        l: Math.random() * 200,
        r: Math.random() < 0.14,
      }));
    };
    const ang = (px, py) => Math.sin(px * 0.0016 + t * 0.25) * 1.7 + Math.cos(py * 0.0021 - t * 0.18) * 1.3;

    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!vis) return;
      t += 0.016;
      x.globalCompositeOperation = 'destination-out';
      x.fillStyle = 'rgba(0,0,0,.055)';
      x.fillRect(0, 0, W, H);
      x.globalCompositeOperation = 'source-over';
      if (!(fc++ % 90)) { R = red(); K = ink(); }
      const pmx = mx * dpr;
      const pmy = my * dpr;
      x.lineWidth = 1.1 * dpr;
      x.lineCap = 'round';
      for (const p of P) {
        const a = ang(p.x, p.y);
        const dx = p.x - pmx;
        const dy = p.y - pmy;
        const d2 = dx * dx + dy * dy;
        const inf = 160 * dpr;
        let sx = Math.cos(a) * 0.9 * dpr;
        let sy = Math.sin(a) * 0.9 * dpr;
        if (d2 < inf * inf) {
          const d = Math.sqrt(d2) || 1;
          const k = 1 - d / inf;
          sx += (dx / d) * k * 2.4 * dpr;
          sy += (dy / d) * k * 2.4 * dpr;
        }
        x.strokeStyle = p.r ? R : K;
        x.globalAlpha = p.r ? 0.16 : 0.045;
        x.beginPath();
        x.moveTo(p.x, p.y);
        p.x += sx;
        p.y += sy;
        x.lineTo(p.x, p.y);
        x.stroke();
        if (--p.l < 0 || p.x < 0 || p.x > W || p.y < 0 || p.y > H) {
          p.x = Math.random() * W;
          p.y = Math.random() * H;
          p.l = 120 + Math.random() * 200;
        }
      }
      x.globalAlpha = 1;
    };

    const onMove = (e) => { mx = e.clientX; my = e.clientY; };
    const onVis = () => { vis = !document.hidden; };
    size();
    frame();
    window.addEventListener('resize', size);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('visibilitychange', onVis);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', size);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  if (REDUCED) return null;
  return <canvas id="ink" ref={ref} aria-hidden="true" />;
}
