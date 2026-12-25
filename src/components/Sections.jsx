import { useEffect, useId, useRef, useState } from 'react';
import RedquillReview from '../review/engine.js';
import QuillStage from '../three/QuillScene';
import { scrollToEl } from '../store';
import { highlightLine } from '../review/highlight.jsx';
import Glide from './Glide';

export const LANGS = [
  'JavaScript', 'TypeScript', 'Python', 'Java', 'C', 'C++', 'Go',
  'PHP', 'SQL', 'Ruby', 'Rust', 'C#', 'Shell',
];

// Instrument readout: live local time + pointer coordinates.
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
          const cx = String(Math.round(last.x)).padStart(4, '0');
          const cy = String(Math.round(last.y)).padStart(4, '0');
          const next = `X ${cx} Y ${cy}`;
          if (coordRef.current.textContent !== next) coordRef.current.textContent = next;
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
      <span ref={coordRef}>X ---- Y ----</span>
    </div>
  );
}

export function Header({ page = 'desk', onNavigate = null, onOpenCmd = null }) {
  const navRef = useRef(null);
  const pages = ['desk', 'atlas', 'craft', 'lab'];
  const activeIdx = Math.max(0, pages.indexOf(page));
  const nav = (p) => (e) => {
    if (!onNavigate) return;
    e.preventDefault();
    onNavigate(p);
  };
  return (
    <header id="site-header">
      <a className="logo" href="#top" aria-label="Redquill home" onClick={nav('desk')}>Red<i>quill</i></a>
      <div className="creator-lockup" aria-label="Independent project by Akshat Verma">
        <span className="creator-note">An independent project by</span>
        <strong className="creator-name">Akshat Verma</strong>
      </div>
      <div className="hr">
        <nav className="page-nav" ref={navRef} aria-label="Primary pages">
          <Glide containerRef={navRef} active={activeIdx} variant="pill" />
          <button type="button" className={page === 'desk' ? 'on' : ''} onClick={() => onNavigate && onNavigate('desk')}>Desk</button>
          <button type="button" className={page === 'atlas' ? 'on' : ''} onClick={() => onNavigate && onNavigate('atlas')}>3D Atlas</button>
          <button type="button" className={page === 'craft' ? 'on' : ''} onClick={() => onNavigate && onNavigate('craft')}>Craft</button>
          <button type="button" className={page === 'lab' ? 'on' : ''} onClick={() => onNavigate && onNavigate('lab')}>Lab</button>
        </nav>
        {onOpenCmd && (
          <button type="button" className="cmd-trigger" onClick={onOpenCmd} title="Command Palette (Ctrl+K)" aria-label="Open command palette">
            ⌘K
          </button>
        )}
        <Hud />
        <button id="install-app" type="button">Install</button>
        <a href="#review" onClick={(e) => { if (page !== 'desk' && onNavigate) { e.preventDefault(); onNavigate('desk', '#review'); } }}>review code</a>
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
    <section className="hero tone-light">
      <div className="hero-nebula" aria-hidden="true" />
      <div className="hero-orbit" aria-hidden="true">
        <span className="orbit-ring" /><span className="orbit-ring" /><span className="orbit-ring" />
      </div>
      <span className="hero-kicker" data-scramble>Local code review</span>
      <h1 tabIndex={-1} id="hero-title" aria-label="Redquill — every line, annotated">
        <span className="mega-word-wrap" aria-hidden="true">
          <span className="mega-word">
            <span className="mega-ch"><span className="mega-ch-in"><span className="mega-ch-face">R</span></span></span><span className="mega-ch"><span className="mega-ch-in"><span className="mega-ch-face">E</span></span></span><span className="mega-ch"><span className="mega-ch-in"><span className="mega-ch-face">D</span></span></span><span className="mega-disc" /><span className="mega-ch"><span className="mega-ch-in"><span className="mega-ch-face">Q</span></span></span><span className="mega-ch"><span className="mega-ch-in"><span className="mega-ch-face">U</span></span></span><span className="mega-ch"><span className="mega-ch-in"><span className="mega-ch-face">I</span></span></span><span className="mega-ch"><span className="mega-ch-in"><span className="mega-ch-face">L</span></span></span><span className="mega-ch"><span className="mega-ch-in"><span className="mega-ch-face">L</span></span></span>
          </span>
        </span>
        <span className="mega-sub" aria-hidden="true">
          every line,{' '}
          <em className="ann">
            annotated.
            <svg viewBox="0 0 520 120" preserveAspectRatio="none" aria-hidden="true">
              <path pathLength="1" d="M14 66C8 26 140 6 272 8c150 2 244 28 238 64-6 38-150 46-264 42C118 112 4 102 14 58" />
            </svg>
          </em>
        </span>
      </h1>
      <p className="lede">
        Paste code or drop a file — Redquill marks the risky patterns and shows you where
        to look next. Your source never leaves this browser.
      </p>
      <div className="hero-actions">
        <a className="btn" href="#review">Review code</a>
        <a className="btn ghost" href="#specimen">See an example</a>
      </div>
      <span className="hero-hint" aria-hidden="true">drag the stage to orbit · click a floating card</span>
      <span className="sticker s1" data-depth="26" aria-hidden="true">61 local checks</span>
      <span className="sticker s2 hot" data-depth="34" aria-hidden="true">Zero upload</span>
      <span className="sticker s3" data-depth="20" aria-hidden="true">13 languages</span>
      <a className="hero-chip hc-left" data-depth="42" href="#specimen" aria-label="Jump to sample SQL injection finding">
        <small>critical · line 2</small>
        <code>eval(user_input)</code>
      </a>
      <a className="hero-chip hc-right" data-depth="30" href="#specimen" aria-label="Jump to sample weak hash finding">
        <small>high · line 4</small>
        <code>md5(pw.encode())</code>
      </a>
      <SpinBadge text="LOCAL FIRST · NO SERVER · NO ACCOUNT · " className="badge-hero" />
      <div className="hero-bar" aria-hidden="true">
        <span><b id="rule-count">{RedquillReview.ruleCount}</b> pattern checks</span>
        <span className="hero-cue">scroll</span>
        <span className="hb-right">0 bytes uploaded · works offline</span>
      </div>
    </section>
  );
}

const MANIFESTO_WORDS = (
  'Redquill reads your code where it lives — in this browser, offline, in the margin — and puts the risk in *red* *ink* before it ever ships.'
).split(' ');

const MANIFESTO_BEATS = [
  ['01', 'Runs in-browser'],
  ['02', 'Works offline'],
  ['03', 'Marks the margin'],
];

export function Manifesto() {
  return (
    <section className="manifesto" aria-label="Redquill statement">
      <div className="manifesto-inner">
        <span className="manifesto-kicker" data-scramble>00 · the premise</span>
        <p>
          {MANIFESTO_WORDS.map((w, i) => {
            const clean = w.replace(/\*/g, '');
            const isEm = w.startsWith('*');
            const isLastEm = clean === 'ink';
            return (
              <span key={i} className={'mw' + (isEm ? ' em' : '')}>
                {clean}
                {isLastEm && (
                  <svg className="mw-underline" viewBox="0 0 180 18" preserveAspectRatio="none" aria-hidden="true">
                    <path pathLength="1" d="M3 12 C 48 4, 126 15, 177 7" />
                  </svg>
                )}{' '}
              </span>
            );
          })}
        </p>
        <span className="manifesto-note" aria-hidden="true">← zero bytes leave your machine</span>
        <div className="manifesto-beats" aria-hidden="true">
          {MANIFESTO_BEATS.map(([n, label]) => (
            <span className="mbeat" key={n}><b>{n}</b>{label}</span>
          ))}
        </div>
      </div>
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
    <section aria-label="What Redquill does" className="cards-section tone-light">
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

const SPEC_SAMPLES = {
  Python: [
    { n: 1, code: 'def login(user, pw):', healed: 'def login(user, pw):' },
    { n: 2, pin: '01', code: '  q = "SELECT * FROM u WHERE n=\'" + user', healed: '  q = db.execute("SELECT * FROM u WHERE n = %s", (user,))', note: 'critical · SQL injection', fix: 'Use parameterized queries (? or %s) instead of string concatenation.' },
    { n: 3, code: '  row = db.execute(q).fetchone()', healed: '  row = q.fetchone()' },
    { n: 4, pin: '02', code: '  h = md5(pw.encode()).hexdigest()', healed: '  h = argon2.hash(pw.encode())', note: 'high · weak hash', fix: 'Replace MD5 with Argon2id or bcrypt for password hashing.' },
    { n: 5, code: '  ok = row and row[2] == h', healed: '  ok = row and verify_hash(row[2], pw)' },
    { n: 6, pin: '03', code: '  print("login", user, pw)', healed: '  logger.info("login", extra={"user": user})', note: 'medium · logs the password', fix: 'Never log raw credentials; omit pw from diagnostic output.' },
    { n: 7, code: '  return ok', healed: '  return ok' },
  ],
  JS: [
    { n: 1, code: 'function run(req, res) {', healed: 'function run(req, res) {' },
    { n: 2, pin: '01', code: '  const out = eval(req.query.expr);', healed: '  const out = parseExpr(req.query.expr);', note: 'critical · dynamic eval()', fix: 'Avoid eval() on user input; use a strict parser or allowlist.' },
    { n: 3, code: '  const role = req.body.role;', healed: '  const role = req.body.role;' },
    { n: 4, pin: '02', code: '  if (role == "admin") grant();', healed: '  if (role === "admin") grant();', note: 'medium · loose equality', fix: 'Use strict equality (===) to avoid type coercion bugs.' },
    { n: 5, code: '  try { save(out); }', healed: '  try { save(out); }' },
    { n: 6, pin: '03', code: '  catch (e) {}', healed: '  catch (e) { log.error(e); }', note: 'medium · swallowed error', fix: 'Log or rethrow caught errors instead of leaving catch empty.' },
    { n: 7, code: '}', healed: '}' },
  ],
  'C++': [
    { n: 1, code: 'void copy(const char* in) {', healed: 'void copy(std::string_view in) {' },
    { n: 2, pin: '01', code: '  char buf[32];', healed: '  std::string buf(in);', note: 'high · fixed stack buffer', fix: 'Prefer std::string or bounded std::array over raw char buffers.' },
    { n: 3, pin: '02', code: '  strcpy(buf, in);', healed: '  if (buf.size() > 31) return;', note: 'critical · unbounded strcpy', fix: 'Replace strcpy with std::string or bounds-checked copying.' },
    { n: 4, code: '  int* p = new int(7);', healed: '  auto p = std::make_unique<int>(7);' },
    { n: 5, pin: '03', code: '  if (!ok()) return;', healed: '  if (!ok()) return;', note: 'high · raw pointer leak', fix: 'Use std::unique_ptr so early returns cannot leak heap memory.' },
    { n: 6, code: '  delete p;', healed: '  use(*p);' },
    { n: 7, code: '}', healed: '}' },
  ],
  SQL: [
    { n: 1, code: '-- Audit user query', healed: '-- Audit user query' },
    { n: 2, pin: '01', code: 'SELECT * FROM users;', healed: 'SELECT id, email FROM users WHERE active = 1;', note: 'low · unbounded SELECT *', fix: 'Name explicit columns and add a WHERE or LIMIT clause.' },
    { n: 3, code: '-- Cleanup inactive rows', healed: '-- Cleanup inactive rows' },
    { n: 4, pin: '02', code: 'DELETE FROM sessions;', healed: 'DELETE FROM sessions WHERE expires_at < NOW();', note: 'critical · DELETE without WHERE', fix: 'Always scope DELETE statements with an explicit WHERE predicate.' },
    { n: 5, code: '-- Update user role', healed: '-- Update user role' },
    { n: 6, pin: '03', code: 'UPDATE accounts SET tier = "pro";', healed: 'UPDATE accounts SET tier = \'pro\' WHERE id = ?;', note: 'high · UPDATE without WHERE', fix: 'Bind a WHERE condition so updates cannot affect the entire table.' },
    { n: 7, code: 'COMMIT;', healed: 'COMMIT;' },
  ],
};

export function Specimen() {
  const [langKey, setLangKey] = useState('Python');
  const lines = SPEC_SAMPLES[langKey];
  const [active, setActive] = useState(2);
  const [wipe, setWipe] = useState(62);
  const current = lines.find((l) => l.n === active && l.note) || lines.find((l) => l.note);
  const pickLang = (k) => {
    setLangKey(k);
    const first = SPEC_SAMPLES[k].find((l) => l.note);
    if (first) setActive(first.n);
  };
  return (
    <section className="spec tone-light">
      <div className="specwrap">
        <div className="spt">
          <span className="kicker" data-scramble>sample findings</span>
          <h2>One line. One finding.</h2>
          <p>
            Switch languages, click any numbered pin, or drag the laser beam to compare risky code against its healed counterpart.
          </p>
          <div className="spec-callout" role="status">
            <small>{langKey} · Pin {current.pin} · Line {current.n} · {current.note}</small>
            <p>{current.fix}</p>
          </div>
        </div>
        <div className="spec-stage">
          <div className="spec-bar">
            <div className="spec-langs" role="group" aria-label="Sample language">
              {Object.keys(SPEC_SAMPLES).map((k) => (
                <button key={k} type="button" className={langKey === k ? 'on' : ''} onClick={() => pickLang(k)}>{k}</button>
              ))}
            </div>
            <div className="spec-modes" role="group" aria-label="Code comparison presets">
              <button type="button" className={wipe >= 95 ? 'on' : ''} onClick={() => setWipe(100)}>Risky</button>
              <button type="button" className={wipe > 5 && wipe < 95 ? 'on' : ''} onClick={() => setWipe(50)}>Split</button>
              <button type="button" className={wipe <= 5 ? 'on' : ''} onClick={() => setWipe(0)}>Healed</button>
            </div>
            <span className="spec-meter">{100 - wipe}% healed</span>
          </div>
          <div
            className="paper spec-compare"
            id="specimen"
            data-lenis-prevent
            style={{ '--wipe': `${wipe}%` }}
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              e.currentTarget.style.setProperty('--lx', `${((e.clientX - r.left) / Math.max(1, r.width)) * 100}%`);
              e.currentTarget.style.setProperty('--ly', `${((e.clientY - r.top) / Math.max(1, r.height)) * 100}%`);
            }}
          >
            <div className="paper-layer paper-risky">
              {lines.map((l) => (
                <div
                  className={'sl' + (l.note ? ' bad' : '') + (l.n === active ? ' is-selected' : '')}
                  key={l.n}
                  {...(l.note ? {
                    'data-n': l.note,
                    role: 'button',
                    tabIndex: 0,
                    onClick: () => setActive(l.n),
                    onKeyDown: (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActive(l.n);
                      }
                    },
                  } : {})}
                >
                  <i>{l.n}</i>
                  {l.pin && <span className="hotspot-pin" aria-hidden="true">{l.pin}</span>}
                  <code>{highlightLine(l.code)}</code>
                </div>
              ))}
            </div>
            <div className="paper-layer paper-healed" aria-hidden="true">
              {lines.map((l) => (
                <div className={'sl' + (l.note ? ' good' : '')} key={l.n}>
                  <i>{l.n}</i>
                  {l.pin && <span className="hotspot-pin ok">✓</span>}
                  <code>{highlightLine(l.healed)}</code>
                </div>
              ))}
            </div>
            <div className="laser-beam" aria-hidden="true">
              <span className="laser-knob">⇆</span>
            </div>
            <input
              className="laser-range"
              type="range"
              min={0}
              max={100}
              value={wipe}
              onChange={(e) => setWipe(Number(e.target.value))}
              aria-label="Drag to compare risky and healed code"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

export function LanguageIndex({ onPick, activeLang }) {
  return (
    <section className="language-index tone-light" aria-labelledby="index-title">
      <div className="index-inner">
        <div className="index-copy">
          <span className="kicker" data-scramble>the index</span>
          <h2 className="index-title" id="index-title">Many languages.<br /><em>One quiet desk.</em></h2>
          <p>Choose a language to set the review desk. Leave it on Auto-detect to let Redquill make a best effort from the code.</p>
        </div>
        <div className="language-chips" id="language-chips" role="group" aria-label="Choose a review language">
          {LANGS.map((lang) => (
            <button
              key={lang}
              type="button"
              className={'language-chip' + (activeLang === lang ? ' is-active' : '')}
              aria-pressed={activeLang === lang}
              onClick={() => onPick(lang)}
            >
              {lang}
            </button>
          ))}
        </div>
        <p className="index-note"><b>{LANGS.length}</b> languages available · select one to prepare a review</p>
      </div>
    </section>
  );
}

const FINDINGS = [
  ['SQL', 'SQL injection', 'critical · parameterize it'],
  ['eval()', 'Dynamic execution', 'critical · parse, don’t run it'],
  ['{}', 'Weak hash', 'high · Argon2id for passwords'],
  ['⌁', 'TODO markers', 'low · unfinished work'],
  ['SELECT *', 'Selects everything', 'low · name the columns'],
  ['catch {}', 'Swallowed errors', 'medium · handle, then report'],
  ['==', 'Loose equality', 'medium · strict === wins'],
  ['os.system', 'Shell from a string', 'high · argv, never a shell'],
];

const CHAPTERS = [
  ['#top', '01', 'Hero'],
  ['#specimen', '02', 'Specimen'],
  ['#hgal-sec', '03', 'Gallery'],
  ['#story', '04', 'Story'],
  ['#review', '05', 'Desk'],
];

export function ChapterRail() {
  const railRef = useRef(null);
  useEffect(() => {
    // Tracked live on every scroll tick (rAF-throttled) against the viewport
    // mid-line so instant jumps, Lenis glides, pinning and keyboard travel all
    // land on the right chapter without relying on intersection heuristics.
    const nav = railRef.current;
    if (!nav) return undefined;
    const btns = [...nav.querySelectorAll('button[data-act]')];
    const altVal = nav.querySelector('#alt-val');
    const altNeedle = nav.querySelector('#alt-needle');
    let raf = 0;
    const update = () => {
      raf = 0;
      const sy = window.scrollY;
      const mid = sy + window.innerHeight * 0.44;
      let activeIdx = 0;
      btns.forEach((btn, idx) => {
        const sel = btn.dataset.act;
        const el = sel === '#top' ? document.querySelector('.hero') : document.querySelector(sel);
        if (!el) return;
        const r = el.getBoundingClientRect();
        const top = r.top + sy;
        const bottom = r.bottom + sy;
        if (mid >= top && mid <= bottom) activeIdx = idx;
        else if (mid >= top && idx > activeIdx) activeIdx = idx;
      });
      btns.forEach((btn, idx) => {
        const on = idx === activeIdx;
        btn.classList.toggle('on', on);
        if (on) btn.setAttribute('aria-current', 'true');
        else btn.removeAttribute('aria-current');
      });
      const maxY = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.max(0, Math.min(1, sy / maxY));
      if (altVal) altVal.textContent = String(Math.round(pct * 100)).padStart(2, '0');
      if (altNeedle) altNeedle.style.setProperty('--alt', pct.toFixed(3));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);
  return (
    <nav className="chapter-rail" aria-label="Page chapters" ref={railRef}>
      <div className="chapter-dots">
        {CHAPTERS.map(([sel, num, label], i) => (
          <button
            key={sel}
            type="button"
            className={i === 0 ? 'on' : ''}
            data-act={sel}
            onClick={() => scrollToEl(sel === '#top' ? document.querySelector('.hero') : document.querySelector(sel), sel === '#top' ? 0 : -40)}
          >
            <span>{num}</span>
            <em>{label}</em>
          </button>
        ))}
      </div>
      <div className="altitude-ruler" aria-hidden="true">
        <div className="alt-ticks">
          {Array.from({ length: 9 }, (_, i) => <i key={i} className={i % 4 === 0 ? 'maj' : ''} />)}
          <span className="alt-needle" id="alt-needle" />
        </div>
        <span className="alt-val" id="alt-val">00</span>
      </div>
    </nav>
  );
}

export function HGal({ onPick }) {
  return (
    <section className="hgal" id="hgal-sec" aria-label="Common findings, sideways">
      <h2 className="hh">A thousand ways to ship a bug</h2>
      <div className="track" id="track">
        {FINDINGS.map(([g, t, s]) => (
          <button key={t} type="button" className="hcard" onClick={() => onPick && onPick(t)}>
            <small>{s}</small>
            <span className="hcard-g">{g}</span>
            <span className="hcard-t">{t}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function Story() {
  return (
    <section className="story" id="story" aria-label="A short passage through the Redquill reading experience">
      <div className="story-frame">
        <span className="story-wipe-line" aria-hidden="true" />
        <div className="story-copy">
          <article className="story-step">
            <span className="story-ghost" aria-hidden="true">01</span>
            <small>01 / the signal</small>
            <h2>Before the mark, the whole signal.</h2>
            <p>A few lines only make sense in the context around them. Take in the shape of the whole before you settle on a detail.</p>
          </article>
          <article className="story-step">
            <span className="story-ghost" aria-hidden="true">02</span>
            <small>02 / the turn</small>
            <h2>The margin follows the thought.</h2>
            <p>As the disc turns, red ink gives way to a clearer next step. Follow the line from the wider pattern to the place worth a closer read.</p>
          </article>
          <article className="story-step">
            <span className="story-ghost" aria-hidden="true">03</span>
            <small>03 / the desk</small>
            <h2>Then it is over to you.</h2>
            <p>The turn ends at the review desk. The observations are yours to weigh, and every change stays yours to make.</p>
          </article>
        </div>
        <div className="story-meter" aria-hidden="true">
          <span>marks dissolving</span>
          <span className="story-marks-wrap">
            <svg className="story-arc" viewBox="0 0 80 80">
              <circle className="story-arc-track" cx="40" cy="40" r="34" />
              <circle className="story-arc-fill" cx="40" cy="40" r="34" pathLength="1" />
            </svg>
            <b id="marks">23</b>
          </span>
          <em>hot signals</em>
        </div>
        <div className="story-progress" aria-hidden="true">
          <span>follow the turn</span><i className="on" /><i /><i />
        </div>
      </div>
    </section>
  );
}

export function Marquee() {
  const text = 'SECURITY  ·  CORRECTNESS  ·  PERFORMANCE  ·  READABILITY  ·  LOCAL FIRST  ·  JAVASCRIPT  ·  PYTHON  ·  C++  ·  SQL  ·  ';
  return (
    <div className="mq-wrap" aria-hidden="true">
      <div className="mq">
        <div id="mq">{text.repeat(4)}</div>
      </div>
    </div>
  );
}

export function Credit() {
  return (
    <section className="credit-section tone-light" id="credit" aria-labelledby="credit-title">
      <SpinBadge text="MADE WITH CARE · AKSHAT VERMA · " className="badge-credit" />
      <QuillStage />
      <aside className="credit-banner">
        <p className="credit-label" data-scramble>An independent project</p>
        <h2 className="credit-heading" id="credit-title">MADE WITH CARE <span>BY AKSHAT VERMA</span></h2>
        <p className="credit-note">Redquill keeps code on your device and puts common risks in the margin.</p>
        <svg className="signature" viewBox="0 0 320 84" aria-hidden="true">
          <text className="sig-text" x="160" y="52" textAnchor="middle">Redquill</text>
          <path pathLength="1" d="M52 66 C 140 78, 220 70, 272 56" />
        </svg>
        <hr className="credit-rule" />
      </aside>
    </section>
  );
}

export function ExploreStrip({ onNavigate }) {
  const rooms = [
    ['atlas', '01', '3D Atlas', '13 languages in a 3D Fibonacci constellation with live rule filtering.'],
    ['craft', '02', 'Craft & Shaders', 'GLSL contour terrain, refractive glass inkwell, and camera rack-focus.'],
    ['lab', '03', 'Security Lab', '3D threat shield matrix with side-by-side risky vs. healed snippets.'],
  ];
  return (
    <section className="explore-strip" aria-label="Explore 3D rooms">
      <div className="explore-inner">
        <span className="kicker">interactive 3d rooms</span>
        <div className="explore-grid">
          {rooms.map(([id, num, title, desc]) => (
            <button key={id} type="button" className="explore-card" onClick={() => onNavigate && onNavigate(id)}>
              <b>{num}</b>
              <h3>{title} →</h3>
              <p>{desc}</p>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Footer({ onTop, onShare }) {
  return (
    <footer>
      <div className="ft">
        <a className="logo" href="#top" aria-label="Redquill home">Red<i>quill</i></a>
        <p className="ft-note">
          Created by <strong>Akshat Verma</strong>. Source code stays in this browser;
          inspect findings and run your tests before applying changes.
        </p>
        <span className="ft-actions">
          <button className="btn ghost sm" type="button" onClick={onShare}>Copy link</button>
          <button className="btn ghost sm" id="up" type="button" onClick={onTop}>Back to top ↑</button>
        </span>
      </div>
    </footer>
  );
}
