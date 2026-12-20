import { useEffect, useRef } from 'react';
import { REDUCED } from '../store';

// One ink point that stretches with speed, snaps around controls and
// becomes a caret over text. Precise pointers only; native fallback elsewhere.
export default function Cursor() {
  const ref = useRef(null);

  useEffect(() => {
    if (REDUCED || !window.matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    const q = ref.current;
    if (!q) return;
    document.documentElement.classList.add('qc');

    let mx = window.innerWidth / 2;
    let my = window.innerHeight / 2;
    let x = mx, y = my, w = 12, h = 12, r = 6;
    let tgt = null;
    let mode = '';
    let down = false;
    let raf = 0;
    const SEL = 'a,button,label,select,summary,[role=button]';
    const TXT = 'textarea,input:not([type=checkbox]):not([type=radio]),[contenteditable]';

    const onMove = (e) => { mx = e.clientX; my = e.clientY; };
    const onDown = () => { down = true; };
    const onUp = () => { down = false; };
    const onLeave = () => q.classList.add('hide');
    const onEnter = () => q.classList.remove('hide');
    const onOver = (e) => {
      const t = e.target;
      if (!t.closest) return;
      const inText = t.closest(TXT);
      tgt = inText ? null : t.closest(SEL);
      mode = inText ? 'text' : tgt ? 'snap' : '';
      q.className = mode;
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    document.addEventListener('pointerover', onOver);
    document.addEventListener('pointerleave', onLeave);
    document.addEventListener('pointerenter', onEnter);

    const loop = () => {
      raf = requestAnimationFrame(loop);
      let tx = mx, ty = my, tw = 12, th = 12, tr = 6;
      if (mode === 'snap' && tgt && tgt.isConnected) {
        const b = tgt.getBoundingClientRect();
        const cs = getComputedStyle(tgt);
        const pad = 8;
        tw = b.width + pad * 2;
        th = b.height + pad * 2;
        tr = Math.min(parseFloat(cs.borderRadius) || 8, th / 2) + pad;
        tx = b.left + b.width / 2 + (mx - (b.left + b.width / 2)) * 0.12;
        ty = b.top + b.height / 2 + (my - (b.top + b.height / 2)) * 0.12;
      } else if (mode === 'text') {
        tw = 2.5; th = 24; tr = 2;
      }
      if (down) { tw *= 0.82; th *= 0.82; }
      const vx = tx - x, vy = ty - y;
      x += vx * 0.2; y += vy * 0.2;
      w += (tw - w) * 0.18; h += (th - h) * 0.18; r += (tr - r) * 0.18;
      const sp = mode ? 0 : Math.min(Math.hypot(vx, vy) / 60, 0.55);
      const ang = Math.atan2(vy, vx);
      q.style.width = w + 'px';
      q.style.height = h + 'px';
      q.style.borderRadius = r + 'px';
      q.style.transform = `translate(${x - w / 2}px,${y - h / 2}px) rotate(${mode ? 0 : ang}rad) scale(${1 + sp},${1 - sp * 0.5})`;
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      document.documentElement.classList.remove('qc');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('pointerenter', onEnter);
    };
  }, []);

  if (REDUCED) return null;
  return <div id="q" ref={ref} aria-hidden="true" />;
}
