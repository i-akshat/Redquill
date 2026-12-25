import { useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import LabScene from '../three/LabScene';
import ErrorBoundary from '../components/ErrorBoundary';
import { REDUCED } from '../store';

const THREATS = [
  {
    name: 'Injection',
    lang: 'Python',
    risky: 'q = "SELECT * FROM users WHERE name = \'" + name + "\'"\ndb.execute(q)',
    healed: 'db.execute("SELECT * FROM users WHERE name = %s", (name,))',
    note: 'SQL, OS command, and dynamic eval() string concatenation caught before runtime.',
  },
  {
    name: 'Crypto',
    lang: 'Python',
    risky: 'h = hashlib.md5(pw.encode()).hexdigest()',
    healed: 'h = argon2.PasswordHasher().hash(pw)',
    note: 'Detects MD5, SHA-1, ECB cipher modes, and permissive TLS verification callbacks.',
  },
  {
    name: 'Memory',
    lang: 'C++',
    risky: 'char buf[32];\nstrcpy(buf, input);\nint* p = new int(7);',
    healed: 'std::string buf(input);\nauto p = std::make_unique<int>(7);',
    note: 'Flags unbounded C string writes, raw new leaks, and missing bounds checks.',
  },
  {
    name: 'Shell & Secrets',
    lang: 'JavaScript',
    risky: 'const SECRET = "sk_live_example_12345";\nexec("ls " + userDir);',
    healed: 'const SECRET = process.env.SERVICE_SECRET;\nexecFile("ls", [userDir]);',
    note: 'Catches hardcoded credentials, credential logging, and shell-interpolated commands.',
  },
];

export default function LabPage({ onTryThreat }) {
  const [cat, setCat] = useState(0);
  const current = THREATS[cat];

  return (
    <main id="top" className="subpage page-enter">
      <section className="sub-hero">
        <span className="hero-kicker">03 · Security Lab</span>
        <h1 className="sub-title">
          <span>Every pattern mapped.</span>
          <em>Zero cloud exposure.</em>
        </h1>
        <p className="sub-lede">
          Inspect the four core threat families Redquill detects deterministically on your own device,
          then launch any example straight into the Review Desk.
        </p>
        <div className="craft-modes" role="group" aria-label="Threat category">
          {THREATS.map((t, idx) => (
            <button
              key={t.name}
              type="button"
              className={'btn sm' + (cat === idx ? ' on' : ' ghost')}
              onClick={() => setCat(idx)}
            >
              {t.name}
            </button>
          ))}
        </div>
      </section>

      <section className="atlas-grid">
        <div className="atlas-stage" aria-label="Interactive 3D threat shield matrix">
          <ErrorBoundary>
            <Canvas
              frameloop={REDUCED ? 'demand' : 'always'}
              dpr={[1, 1.75]}
              camera={{ fov: 42, position: [0, 0.3, 6.0] }}
              gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
              onCreated={(s) => {
                if (REDUCED) s.invalidate();
                s.gl.toneMapping = THREE.ACESFilmicToneMapping;
                s.gl.toneMappingExposure = 1.15;
              }}
            >
              <LabScene activeCat={cat} />
            </Canvas>
          </ErrorBoundary>
          <span className="stage-hint">Threat shield · {current.name}</span>
        </div>

        <div className="atlas-panel">
          <div className="atlas-card">
            <div className="atlas-card-head">
              <div>
                <span className="kicker">threat family</span>
                <h2>{current.name}</h2>
              </div>
              <span className="lang-pill">{current.lang}</span>
            </div>
            <p className="lab-note">{current.note}</p>
            <div className="lab-diff">
              <div className="lab-box bad">
                <small>Flagged pattern</small>
                <pre>{current.risky}</pre>
              </div>
              <div className="lab-box good">
                <small>Healed pattern</small>
                <pre>{current.healed}</pre>
              </div>
            </div>
            <div className="atlas-actions">
              <button
                type="button"
                className="btn"
                onClick={() => onTryThreat(current.lang, current.risky)}
              >
                Test in Review Desk →
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
