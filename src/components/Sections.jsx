import { useEffect, useId, useRef } from 'react';
import RedquillReview from '../review/engine.js';
import { REDUCED } from '../store';

export const LANGS = [
  'JavaScript', 'TypeScript', 'Python', 'Java', 'C', 'C++', 'Go',
  'PHP', 'SQL', 'Ruby', 'Rust', 'C#', 'Shell',
];

function toggleTheme(e) {
  const d = document.documentElement;
  const flip = () => {
    const dark = getComputedStyle(d).getPropertyValue('--bg').trim().toLowerCase();
    const isDark = dark === '#0e0c0a' || dark === 'rgb(14, 12, 10)';
    d.dataset.theme = isDark ? 'light' : 'dark';
    try { localStorage.setItem('rq-theme', d.dataset.theme); } catch (err) { /* ignore */ }
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.content = isDark ? '#f1e1c3' : '#0e0c0a';
  };
  if (REDUCED || !document.startViewTransition) { flip(); return; }
  const x = e?.clientX ?? window.innerWidth / 2;
  const y = e?.clientY ?? window.innerHeight / 2;
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  try {
    document.startViewTransition(flip).ready.then(() => d.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 800, easing: 'cubic-bezier(.7,0,.2,1)', pseudoElement: '::view-transition-new(root)' }
    )).catch(() => {});
  } catch (err) { flip(); }
}

// Haoqi-style instrument readout: live local time + pointer coordinates.
function Hud() {
  const timeRef = useRef(null);
  const coordRef = useRef(null);
  useEffect(() => {
    const pad = (n) => String(n).padStart(2, '0');
    const tickTime = () => {
      if (!timeRef.current) return;
      const d = new Date();
      timeRef.current.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} LOCAL`;
    };
    tickTime();
    const iv = setInterval(tickTime, 1000);
    let raf = 0;
    let last = null;
    const onMove = (e) => {
      last = { x: e.clientX, y: e.clientY };
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (coordRef.current && last) {
          coordRef.current.textContent =
            `X ${String(last.x).padStart(4, '0')} Y ${String(last.y).padStart(4, '0')}`;
        }
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      clearInterval(iv);
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
    };
  }, []);
  return (
    <div className="hud" aria-hidden="true">
      <span ref={timeRef}>--:--:-- LOCAL</span>
      <span ref={coordRef}>X 0000 Y 0000</span>
    </div>
  );
}

export function Header() {
  return (
    <header id="site-header">
      <a className="logo" href="#top" aria-label="Redquill home">Red<i>quill</i></a>
      <div className="creator-lockup" aria-label="Independent project by Akshat Verma">
        <span className="creator-note">An independent project by</span>
        <strong className="creator-name">Akshat Verma</strong>
      </div>
      <div className="hr">
        <Hud />
        <button id="th" type="button" aria-label="Toggle theme" onClick={toggleTheme}>◐ theme</button>
        <button id="install-app" type="button">Install</button>
        <a href="#review">review code</a>
      </div>
    </header>
  );
}

export function SpinBadge({ text, className = '' }) {
  const rawId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const pathId = `circ-${rawId}`;
  return (
    <div className={'spin-badge ' + className} aria-hidden="true">
      <svg viewBox="0 0 120 120">
        <defs>
          <path id={pathId} d="M60,60 m-45,0 a45,45 0 1,1 90,0 a45,45 0 1,1 -90,0" />
        </defs>
        <text><textPath href={`#${pathId}`}>{text}</textPath></text>
      </svg>
      <span className="spin-core">✳</span>
    </div>
  );
}

export function Hero() {
  return (
    <section className="hero">
      <span className="kicker">local code review</span>
      <h1 tabIndex={-1} id="hero-title">
        <span className="l"><span>Every line,</span></span>
        <span className="l">
          <span>
            <em className="ann">
              annotated.
              <svg viewBox="0 0 520 120" preserveAspectRatio="none" aria-hidden="true">
                <path pathLength="1" d="M14 66C8 26 140 6 272 8c150 2 244 28 238 64-6 38-150 46-264 42C118 112 4 102 14 58" />
              </svg>
            </em>
          </span>
        </span>
      </h1>
      <p className="lede">
        Paste code or drop a file. Redquill checks it here, marks common risky patterns,
        and shows where to look next. Your source stays in this browser.
      </p>
      <div className="hero-actions">
        <a className="btn" href="#review">Review code</a>
        <a className="btn ghost" href="#specimen">See an example</a>
      </div>
      <ul className="proof">
        <li><b id="rule-count">{RedquillReview.ruleCount}</b> local pattern checks across languages</li>
        <li>no API; files stay on device</li>
        <li>works offline after first visit</li>
      </ul>
      <span className="cue" aria-hidden="true">scroll</span>
      <SpinBadge text="LOCAL FIRST · NO SERVER · NO ACCOUNT · " className="badge-hero" />
    </section>
  );
}

const MANIFESTO_WORDS = (
  'Redquill reads your code where it lives — in this browser, offline, in the margin — and puts the risk in *red* *ink* before it ever ships.'
).split(' ');

export function Manifesto() {
  return (
    <section className="manifesto" aria-label="Redquill statement">
      <p>
        {MANIFESTO_WORDS.map((w, i) => (
          <span key={i} className={'mw' + (w.startsWith('*') ? ' em' : '')}>
            {w.replace(/\*/g, '')}{' '}
          </span>
        ))}
      </p>
    </section>
  );
}

export function WordmarkStrip() {
  const chunk = (
    <>
      RED<span className="wm-dot" />QUILL<span className="wm-dot" />
    </>
  );
  return (
    <div className="wordmark-strip" aria-hidden="true">
      <div className="wordmark-track">{chunk}{chunk}{chunk}</div>
    </div>
  );
}

const CARDS = [
  {
    n: '01',
    icon: <><circle cx="14" cy="14" r="8" /><path d="M20 20l8 8" /></>,
    title: 'A useful first pass.',
    body: 'Local checks flag known risky patterns across security, correctness, performance and maintainability. Each note points to a line and explains what to inspect.',
  },
  {
    n: '02',
    icon: <><path d="M5 6h22v15H14l-6 5v-5H5z" /></>,
    title: 'Every note explains why.',
    body: 'See the location, severity, risk and a concrete next step. Filter findings and jump straight to the marked code.',
  },
  {
    n: '03',
    icon: <><path d="M8 3h11l6 6v20H8z" /><path d="M12 18l4 4 6-8" /></>,
    title: 'Keep control of the file.',
    body: 'Copy or download your original, a suggested edit to inspect, or a Markdown report. Your source is never sent to a server.',
  },
];

export function Cards() {
  return (
    <section aria-label="What Redquill does">
      <div className="cards">
        {CARDS.map((c) => (
          <article className="card" key={c.n}>
            <svg className="ic" viewBox="0 0 32 32" aria-hidden="true">{c.icon}</svg>
            <b>{c.n}</b>
            <h2>{c.title}</h2>
            <p>{c.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

const SPEC_LINES = [
  { n: 1, code: 'def login(user, pw):' },
  { n: 2, code: '  q = "SELECT * FROM u WHERE n=\'" + user', note: 'critical · SQL injection' },
  { n: 3, code: '  row = db.execute(q).fetchone()' },
  { n: 4, code: '  h = md5(pw.encode()).hexdigest()', note: 'high · weak hash' },
  { n: 5, code: '  ok = row and row[2] == h' },
  { n: 6, code: '  print("login", user, pw)', note: 'medium · logs the password' },
  { n: 7, code: '  return ok' },
];

export function Specimen() {
  return (
    <section className="spec">
      <div className="specwrap">
        <div className="spt">
          <span className="kicker">sample findings</span>
          <h2>One line. One finding.</h2>
          <p>
            This example flags SQL built from user input, a weak hash, and a password in
            debug output. Each annotation gives a severity, a reason, and a next step.
          </p>
        </div>
        <div className="paper" id="specimen" data-lenis-prevent>
          {SPEC_LINES.map((l) => (
            <div className={'sl' + (l.note ? ' bad' : '')} key={l.n} {...(l.note ? { 'data-n': l.note } : {})}>
              <i>{l.n}</i>
              <code>{l.code}</code>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function LanguageIndex({ onPick }) {
  return (
    <section className="language-index" aria-labelledby="index-title">
      <div className="index-inner">
        <div className="index-copy">
          <span className="kicker">the index</span>
          <h2 className="index-title" id="index-title">Many languages.<br /><em>One quiet desk.</em></h2>
          <p>Choose a language to set the review desk. Leave it on Auto-detect to let Redquill make a best effort from the code.</p>
        </div>
        <div className="language-chips" id="language-chips" role="group" aria-label="Choose a review language">
          {LANGS.map((lang) => (
            <button key={lang} type="button" className="language-chip" onClick={() => onPick(lang)}>
              {lang}
            </button>
          ))}
        </div>
        <p className="index-note"><b>{LANGS.length}</b> languages available · select one to prepare a review</p>
      </div>
    </section>
  );
}

export function Story() {
  return (
    <section className="story" id="story" aria-label="A short passage through the Redquill reading experience">
      <div className="story-frame">
        <div className="story-copy">
          <article className="story-step">
            <span className="story-ghost" aria-hidden="true">01</span>
            <small>01 / the whole page</small>
            <h2>Before the mark, the whole page.</h2>
            <p>A few lines only make sense in the context around them. Take in the shape of the sheet before you settle on a detail.</p>
          </article>
          <article className="story-step">
            <span className="story-ghost" aria-hidden="true">02</span>
            <small>02 / the turn</small>
            <h2>The margin follows the thought.</h2>
            <p>As the pages move, red ink gives way to a clearer next step. Follow the line from the wider pattern to the place worth a closer read.</p>
          </article>
          <article className="story-step">
            <span className="story-ghost" aria-hidden="true">03</span>
            <small>03 / the desk</small>
            <h2>Then it is over to you.</h2>
            <p>The page turns stop at the review desk. The observations are yours to weigh, and every change stays yours to make.</p>
          </article>
        </div>
        <div className="story-meter" aria-hidden="true">
          <span>marks on the page</span><b id="marks">23</b><em>sample pages</em>
        </div>
        <div className="story-progress" aria-hidden="true">
          <span>turn the page</span><i className="on" /><i /><i />
        </div>
      </div>
    </section>
  );
}

export function Marquee() {
  const text = 'SECURITY  ·  CORRECTNESS  ·  PERFORMANCE  ·  READABILITY  ·  LOCAL FIRST  ·  JAVASCRIPT  ·  PYTHON  ·  C++  ·  SQL  ·  ';
  return (
    <div className="mq" aria-hidden="true">
      <div id="mq">{text.repeat(4)}</div>
    </div>
  );
}

export function Credit() {
  return (
    <section className="credit-section" aria-labelledby="credit-title">
      <SpinBadge text="MADE WITH CARE · AKSHAT VERMA · " className="badge-credit" />
      <aside className="credit-banner">
        <p className="credit-label">An independent project</p>
        <h2 className="credit-heading" id="credit-title">MADE WITH CARE <span>BY AKSHAT VERMA</span></h2>
        <p className="credit-note">Redquill keeps code on your device and puts common risks in the margin.</p>
        <hr className="credit-rule" />
      </aside>
    </section>
  );
}

export function Footer({ onTop }) {
  return (
    <footer>
      <div className="ft">
        <a className="logo" href="#top" aria-label="Redquill home">Red<i>quill</i></a>
        <p className="ft-note">
          Created by <strong>Akshat Verma</strong>. Source code stays in this browser;
          inspect findings and run your tests before applying changes.
        </p>
        <div className="motion-stack" aria-label="Motion and scene tools">
          <span><small>3D scene</small>React Three Fiber</span>
          <span><small>Scroll choreography</small>GSAP ScrollTrigger</span>
          <span><small>Smooth scroll</small>Lenis</span>
        </div>
        <button className="btn ghost sm" id="up" type="button" onClick={onTop}>Back to top ↑</button>
      </div>
    </footer>
  );
}
