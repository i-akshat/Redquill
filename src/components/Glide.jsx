import { useEffect, useState } from 'react';

// A spring indicator that glides between pills instead of snapping
// (aceternity / skiper gliding tab indicator). It measures the active child
// and animates a single element underneath, so state changes never flicker.
export default function Glide({ containerRef, active, selector = 'button', variant = 'pill', offsetY = 0, height = null, anchor = 'top' }) {
  const [box, setBox] = useState(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const nodes = Array.from(el.querySelectorAll(selector));
        const node = nodes[active];
        if (!node) { setBox(null); return; }
        const a = el.getBoundingClientRect();
        const b = node.getBoundingClientRect();
        const y = anchor === 'bottom'
          ? b.top - a.top + b.height + 4
          : b.top - a.top + offsetY;
        setBox({ x: b.left - a.left, y, w: b.width, h: height || b.height });
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    Array.from(el.querySelectorAll(selector)).forEach((n) => ro.observe(n));
    window.addEventListener('resize', measure);
    if (document.fonts) document.fonts.ready.then(measure).catch(() => {});
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [containerRef, active, selector, offsetY, height]);

  if (!box) return null;
  return (
    <span
      className={'glide ' + variant}
      aria-hidden="true"
      style={{
        width: box.w + 'px',
        height: box.h + 'px',
        transform: `translate3d(${box.x}px,${box.y}px,0)`,
      }}
    />
  );
}
