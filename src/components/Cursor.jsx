import { useEffect, useRef } from 'react';
import { REDUCED } from '../store';

// One ink point that stretches with speed, snaps around controls, becomes a
// caret over text, and morphs into a labelled instrument over 3D objects,
// draggable hero space and reading surfaces.
const TAGS = {
  read: 'read',
  inspect: 'inspect',
  open: 'click 3d',
  drag: 'drag · orbit',
};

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
    let tgtRadius = 8;
    let mode = '';
    let tag = '';
    let down = false;
    let raf = 0;
    let tick = 0;
    const SEL = 'a,button,label,select,summary,[role=button]';
    const TXT = 'textarea,input:not([type=checkbox]):not([type=radio]),[contenteditable]';
    const READ = '.paper,.code,pre,.fixed-pre';
    const INSPECT = '.hcard,.issue,.card';

    q.classList.add('hide');
    const onMove = (e) => {
      if (e.pointerType === 'touch') { q.classList.add('hide'); return; }
      mx = e.clientX;
      my = e.clientY;
      if (q.classList.contains('hide')) q.classList.remove('hide');
    };
    const onDown = (e) => {
      if (e.pointerType === 'touch') { q.classList.add('hide'); return; }
      down = true;
    };
    const onUp = () => { down = false; };
    const onScroll = () => {
      if (mode === 'drag' || mode === 'open') setMode('', '');
    };
    const onLeave = () => q.classList.add('hide');
    const onEnter = () => q.classList.remove('hide');

    const setMode = (next, nextTag) => {
      if (next === mode && nextTag === tag) return;
      mode = next;
      tag = nextTag || '';
      q.className = mode;
      if (tag) q.dataset.tag = tag;
      else delete q.dataset.tag;
      const label = q.firstElementChild;
      if (label) label.textContent = TAGS[tag] || '';
    };

    const onOver = (e) => {
      const t = e.target;
      if (!t.closest) return;
      const inText = t.closest(TXT);
      if (inText) { setMode('text', ''); tgt = null; return; }
      const read = t.closest(READ);
      if (read) { setMode('read', 'read'); tgt = null; return; }
      const inspect = t.closest(INSPECT);
      if (inspect) { setMode('inspect', 'inspect'); tgt = null; return; }
      tgt = t.closest(SEL);
      if (tgt) { setMode('snap', ''); return; }
      if (t.closest('.hero')) { setMode('drag', 'drag'); return; }
      setMode('', '');
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('pointerover', onOver);
    document.addEventListener('pointerleave', onLeave);
    document.addEventListener('pointerenter', onEnter);

    const loop = () => {
      raf = requestAnimationFrame(loop);
      // a hovered 3D card opens a tooltip: the cursor becomes "click 3d"
      if ((tick++ & 7) === 0 && mode !== 'snap' && mode !== 'text') {
        const hot = document.querySelector('#tip.on');
        if (hot && mode !== 'open') setMode('open', 'open');
        else if (!hot && mode === 'open') {
          const over = document.elementFromPoint(mx, my);
          if (over && over.closest && over.closest('.hero')) setMode('drag', 'drag');
          else setMode('', '');
        }
      }
      let tx = mx, ty = my, tw = 12, th = 12, tr = 6;
      if (mode === 'snap' && tgt && tgt.isConnected) {
        const b = tgt.getBoundingClientRect();
        const pad = 8;
        tw = b.width + pad * 2;
        th = b.height + pad * 2;
        if (tgt !== loop.tgt) {
          loop.tgt = tgt;
          tgtRadius = parseFloat(getComputedStyle(tgt).borderRadius) || 8;
        }
        tr = Math.min(tgtRadius, th / 2) + pad;
        tx = b.left + b.width / 2 + (mx - (b.left + b.width / 2)) * 0.12;
        ty = b.top + b.height / 2 + (my - (b.top + b.height / 2)) * 0.12;
      } else if (mode === 'text') {
        tw = 2.5; th = 24; tr = 2;
      } else if (mode === 'read' || mode === 'inspect' || mode === 'open' || mode === 'drag') {
        tw = 9; th = 9; tr = 5;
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
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('pointerenter', onEnter);
    };
  }, []);

  if (REDUCED) return null;
  return (
    <div id="q" ref={ref} aria-hidden="true">
      <span className="q-tag" />
    </div>
  );
}
