// Shared mutable motion state. React re-renders never touch the render loop;
// GSAP/Lenis write here and the Three.js scenes read it every frame.
export const motion = {
  progress: 0, // whole-page scroll progress 0..1 (camera tunnel)
  wipe: 0, // story correction wipe 0..1 (red ink -> green ticks)
  velocity: 0, // smoothed scroll velocity (page bend, FOV punch)
  deskFade: 1, // sheets fade this far down as the desk arrives
  gateProgress: 0, // opening-act loader progress 0..1 (ribbon draw)
  gateOpen: 0, // opening-act exit dolly 0..1
  heroIn: 0, // hero disc-scene intro 0..1 (played by the hero timeline)
  burstSeq: 0, // increment to fire the particle checkmark burst
  pulseSeq: 0, // increment to fire a vermilion shockwave pulse
  deskMood: 0, // -1 critical/high at desk, 0 neutral, 1 clean/healed at desk
  lenis: null,
  playIntro: null,
};

export const REDUCED =
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function scrollToEl(el, offset = -70) {
  if (!el) return;
  if (motion.lenis) motion.lenis.scrollTo(el, { offset, duration: 1.5, easing: (x) => 1 - Math.pow(1 - x, 4) });
  else el.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' });
}

export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
