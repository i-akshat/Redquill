import { useEffect, useRef } from 'react';
import scribbleData from '../assets/lottie/scribble.json';
import { REDUCED } from '../store';

// Hand-authored Lottie loop (scribbled circle that draws and erases itself),
// lazy-loaded so it costs nothing until the empty desk actually shows it.
export default function LottieMark({ className = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    if (REDUCED || !ref.current) return undefined;
    let anim = null;
    let dead = false;
    import('lottie-web')
      .then((mod) => {
        if (dead || !ref.current) return;
        const lottie = mod.default || mod;
        anim = lottie.loadAnimation({
          container: ref.current,
          renderer: 'svg',
          loop: true,
          autoplay: true,
          animationData: scribbleData,
        });
      })
      .catch(() => {});
    return () => {
      dead = true;
      if (anim) anim.destroy();
    };
  }, []);

  return <div ref={ref} className={className} aria-hidden="true" />;
}
