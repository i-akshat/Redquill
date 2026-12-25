import { useEffect, useRef } from 'react';
import { REDUCED } from '../store';

// One ink point that stretches with speed, snaps around controls, becomes a
// caret over text, and morphs into a labelled instrument over 3D objects,
// draggable hero space and reading surfaces.
//
// Built to be glitch-proof on the pointermove hot path:
// - the outer element only ever moves by transform (compositor-only),
// - the inner box changes size only when the mode/target changes (CSS
//   transition morphs it), never per frame,
// - damping is frame-rate independent (exp kernel over real dt), so the
//   cursor feels identical at 30fps and 144Hz,
// - the frame loop is the single writer for the open/drag subtypes.
const TAGS = {
  read: 'read',
  inspect: 'inspect',
  open: 'click 3d',
  drag: 'drag · orbit',
};

const BOX = {
  free: [12, 12, 6],
  text: [2.5, 24, 2],
  point: [9, 9, 5],
};

export default function Cursor() {
  const ref = useRef(null);

  useEffect(() => {
    if (REDUCED || !window.matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    const q = ref.current;
    if (!q) return;
    const box = q.firstElementChild;
    const label = box && box.querySelector('.q-tag');
    if (!box) return;
    document.documentElement.classList.add('qc');

    let mx = window.innerWidth / 2;
    let my = window.innerHeight / 2;
    let x = mx, y = my;
    let tgt = null;
    let mode = '';
    let tag = '';
    let down = false;
    let pressTimer = 0;
    let raf = 0;
    let tick = 0;
    let lastT = 0;
    let ang = 0;
    const SEL = 'a,button,label,select,summary,[role=button]';
    const TXT = 'textarea,input:not([type=checkbox]):not([type=radio]),[contenteditable]';
    const READ = '.paper,.code,pre,.fixed-pre';
    const INSPECT = '.hcard,.issue,.card';

    const applyBox = (w, h, r) => {
      box.style.width = `${Math.round(w * 10) / 10}px`;
      box.style.height = `${Math.round(h * 10) / 10}px`;
      box.style.borderRadius = `${Math.round(r * 10) / 10}px`;
    };

    const setMode = (next, nextTag) => {
      if (next === mode && nextTag === tag) return;
      mode = next;
      tag = nextTag || '';
      q.classList.remove('snap', 'text', 'read', 'inspect', 'open', 'drag');
      if (mode) q.classList.add(mode);
      if (tag) q.dataset.tag = tag;
      else delete q.dataset.tag;
      if (label) label.textContent = TAGS[tag] || '';
      if (mode === 'text') applyBox(...BOX.text);
      else if (mode === 'read' || mode === 'inspect' || mode === 'open' || mode === 'drag') applyBox(...BOX.point);
      else if (mode !== 'snap') applyBox(...BOX.free);
      // snap sizing is applied in the loop when the target changes
    };

    const snapTo = (el) => {
      tgt = el;
      const b = el.getBoundingClientRect();
      const pad = 8;
      const h = b.height + pad * 2;
      const r = Math.min(parseFloat(getComputedStyle(el).borderRadius) || 8, h / 2) + pad;
      applyBox(b.width + pad * 2, h, r);
    };

    const onMove = (e) => {
      if (e.pointerType === 'touch') { q.classList.add('hide'); return; }
      mx = e.clientX;
      my = e.clientY;
      if (q.classList.contains('hide')) q.classList.remove('hide');
    };
    const onDown = (e) => {
      if (e.pointerType === 'touch') { q.classList.add('hide'); return; }
      down = true;
      q.classList.add('press');
      clearTimeout(pressTimer);
      pressTimer = setTimeout(() => q.classList.remove('press'), 500);
    };
    const onUp = () => { down = false; };
    const onScroll = () => {
      if (mode === 'drag' || mode === 'open') setMode('', '');
    };
    const onLeave = () => q.classList.add('hide');
    const onEnter = () => q.classList.remove('hide');

    const onOver = (e) => {
      const t = e.target;
      if (!t.closest) return;
      // reading surfaces first: the specimen paper carries an invisible
      // range input for the laser wipe, which must not win text mode
      if (t.closest(READ)) { setMode('read', 'read'); tgt = null; return; }
      if (t.closest(TXT)) { setMode('text', ''); tgt = null; return; }
      if (t.closest(INSPECT)) { setMode('inspect', 'inspect'); tgt = null; return; }
      const next = t.closest('.page-nav,.cmd-trigger') ? null : t.closest(SEL);
      if (next) {
        if (next !== tgt) snapTo(next);
        setMode('snap', '');
        return;
      }
      tgt = null;
      // hero open/drag is owned by the frame loop below: two writers racing
      // each other (pointerover drag vs loop open) made the tag flap
      if (mode !== 'open' && mode !== 'drag') setMode('', '');
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('pointerover', onOver);
    document.addEventListener('pointerleave', onLeave);
    document.addEventListener('pointerenter', onEnter);

    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const dt = lastT ? Math.min((now - lastT) / 1000, 0.05) : 1 / 60;
      lastT = now;

      // a hovered 3D card opens a tooltip: the cursor becomes "click 3d".
      // This loop is the single writer for open/drag subtypes.
      if ((tick++ & 7) === 0 && mode !== 'snap' && mode !== 'text' && mode !== 'read' && mode !== 'inspect') {
        const hot = document.querySelector('#tip.on');
        if (hot) {
          if (mode !== 'open') setMode('open', 'open');
        } else {
          const over = document.elementFromPoint(mx, my);
          if (over && over.closest && over.closest('.hero')) {
            if (mode !== 'drag') setMode('drag', 'drag');
          } else if (mode === 'open' || mode === 'drag') setMode('', '');
        }
      }

      let tx = mx, ty = my;
      if (mode === 'snap' && tgt && tgt.isConnected) {
        const b = tgt.getBoundingClientRect();
        tx = b.left + b.width / 2 + (mx - (b.left + b.width / 2)) * 0.12;
        ty = b.top + b.height / 2 + (my - (b.top + b.height / 2)) * 0.12;
      }

      // frame-rate independent damping: same feel at any refresh rate
      const kp = 1 - Math.exp(-22 * dt);
      const vx = tx - x;
      const vy = ty - y;
      x += vx * kp;
      y += vy * kp;

      // speed stretch in free mode only, smoothed angle, compositor vars.
      // In every morph mode the angle decays to 0 so a caret/ring can never
      // inherit the rotation of the stroke that approached it.
      let sx = 1, sy = 1;
      if (!mode) {
        const dist = Math.hypot(vx, vy);
        const sp = Math.min(dist / 700, 0.5);
        sx = 1 + sp;
        sy = 1 - sp * 0.45;
        if (dist > 24) {
          const target = Math.atan2(vy, vx);
          let d = target - ang;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          ang += d * (1 - Math.exp(-14 * dt));
        }
      } else {
        let d0 = -ang;
        while (d0 > Math.PI) d0 -= Math.PI * 2;
        while (d0 < -Math.PI) d0 += Math.PI * 2;
        ang += d0 * (1 - Math.exp(-18 * dt));
        if (Math.abs(ang) < 0.001) ang = 0;
      }
      if (down) { sx *= 0.82; sy *= 0.82; }

      q.style.transform = `translate(${Math.round(x * 10) / 10}px,${Math.round(y * 10) / 10}px)`;
      box.style.setProperty('--qsx', sx.toFixed(3));
      box.style.setProperty('--qsy', sy.toFixed(3));
      box.style.setProperty('--qr', `${ang.toFixed(3)}rad`);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(pressTimer);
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
      <span className="q-box">
        <span className="q-tag" />
      </span>
    </div>
  );
}
