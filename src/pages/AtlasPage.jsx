import { useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import AtlasScene from '../three/AtlasScene';
import ErrorBoundary from '../components/ErrorBoundary';
import RedquillReview from '../review/engine.js';
import { REDUCED } from '../store';

const RULE_MAP = {
  Python: [
    ['critical', 'SQL string concatenation', 'Flags dynamic query assembly instead of parameterized placeholders.'],
    ['high', 'Weak MD5/SHA1 digest', 'Flags legacy hash algorithms for credentials and recommends Argon2id.'],
    ['high', 'Unsafe pickle deserialization', 'Warns on untrusted pickle.loads() and shell os.system() calls.'],
    ['medium', 'Bare except & credential prints', 'Catches swallowed exceptions and plaintext secrets in stdout.'],
  ],
  JavaScript: [
    ['critical', 'Dynamic eval() & Function()', 'Flags arbitrary code execution from untrusted strings.'],
    ['high', 'innerHTML & prototype risks', 'Highlights unescaped DOM sinks and unsafe object merges.'],
    ['medium', 'Loose equality == & empty catch', 'Surfaces type-coercion bugs and silent error blocks.'],
    ['low', 'Debug leftovers & TODOs', 'Marks unfinished markers and noisy console diagnostics.'],
  ],
  TypeScript: [
    ['critical', 'eval() & dynamic execution', 'Detects runtime code evaluation bypassing static types.'],
    ['high', 'Unsafe any escapes & DOM sinks', 'Flags raw HTML injection and unchecked external payloads.'],
    ['medium', 'Empty catch & loose equality', 'Keeps error propagation and strict comparisons explicit.'],
    ['low', 'Hardcoded placeholders', 'Catches sample tokens and unfinished TODO comments.'],
  ],
  Java: [
    ['critical', 'SQL statement concatenation', 'Prefers PreparedStatement parameter binding.'],
    ['high', 'String identity == comparison', 'Flags == on String objects instead of .equals().'],
    ['high', 'Weak cipher / trust-all SSL', 'Marks ECB mode, MD5, and permissive TrustManager setups.'],
    ['medium', 'Swallowed catch blocks', 'Prevents silent exception loss in request handlers.'],
  ],
  C: [
    ['critical', 'strcpy / strcat / gets', 'Flags unbounded buffer writes prone to stack overflows.'],
    ['high', 'Unbounded sprintf / scanf("%s")', 'Recommends snprintf and width-limited format specifiers.'],
    ['high', 'system() shell execution', 'Warns on shell invocation from formatted strings.'],
    ['medium', 'Ignored return codes', 'Highlights unchecked allocation or I/O status results.'],
  ],
  'C++': [
    ['critical', 'Unbounded C-string APIs', 'Flags strcpy/sprintf where std::string or std::format fits.'],
    ['high', 'Raw new without RAII', 'Detects leak-prone manual heap ownership across early returns.'],
    ['high', 'system() & unsafe casts', 'Flags shell commands and unchecked pointer conversions.'],
    ['medium', 'Missing bounds / empty catch', 'Highlights catch(...) blocks and unguarded array indexing.'],
  ],
  Go: [
    ['critical', 'SQL query formatting', 'Flags fmt.Sprintf SQL strings instead of $1 / ? args.'],
    ['high', 'exec.Command shell strings', 'Warns on passing concatenated strings to sh -c.'],
    ['high', 'InsecureSkipVerify: true', 'Catches disabled TLS certificate verification.'],
    ['medium', 'Ignored error returns', 'Highlights discarded err values on I/O and encoding calls.'],
  ],
  PHP: [
    ['critical', 'eval() & unserialize()', 'Flags remote code execution and object-injection sinks.'],
    ['critical', 'Unescaped SQL interpolation', 'Recommends PDO prepared statements over variable strings.'],
    ['high', 'shell_exec / system', 'Warns on OS command execution from request input.'],
    ['medium', 'Loose == comparisons', 'Recommends strict === checks for auth and token comparisons.'],
  ],
  SQL: [
    ['critical', 'DELETE without WHERE', 'Flags destructive full-table deletes lacking a filter.'],
    ['high', 'UPDATE without WHERE', 'Prevents accidental whole-table mutations.'],
    ['medium', 'SELECT * wildcards', 'Encourages explicit column lists for schema stability.'],
    ['low', 'Dynamic EXEC blocks', 'Marks unparameterized dynamic SQL strings.'],
  ],
  Ruby: [
    ['critical', 'eval() & Marshal.load', 'Detects arbitrary code execution and unsafe deserialization.'],
    ['high', 'Shell interpolation', 'Flags backticks and %x{} with interpolated variables.'],
    ['high', 'YAML.load / open()', 'Prefers safe_load and explicit File.open paths.'],
    ['medium', 'Rescue nil / broad rescue', 'Prevents silent error masking in service objects.'],
  ],
  Rust: [
    ['high', 'Command::new("sh")', 'Flags shell wrappers instead of direct binary arguments.'],
    ['high', 'unsafe blocks & unwrap()', 'Highlights panicking unwrap() paths and raw pointer blocks.'],
    ['medium', 'Weak hash crates', 'Warns on legacy MD5/SHA1 usage for integrity/auth.'],
    ['low', 'todo!() / unimplemented!()', 'Surfaces unfinished panic macros before release.'],
  ],
  'C#': [
    ['critical', 'SQL string concatenation', 'Recommends parameterized SqlCommand queries.'],
    ['high', 'Permissive TLS callback', 'Flags ServerCertificateCustomValidationCallback returning true.'],
    ['high', 'BinaryFormatter / Process', 'Warns on unsafe deserialization and shell execution.'],
    ['medium', 'Empty catch blocks', 'Catches swallowed exceptions in async/controller flows.'],
  ],
  Shell: [
    ['critical', 'eval & curl | sh', 'Flags remote script piping and dynamic eval execution.'],
    ['high', 'Unquoted $VAR expansions', 'Warns on word-splitting and globbing hazards.'],
    ['high', 'rm -rf with unguarded vars', 'Highlights destructive recursive deletes on empty variables.'],
    ['medium', 'Missing set -euo pipefail', 'Encourages strict fail-fast script headers.'],
  ],
};

const LANGS = Object.keys(RULE_MAP);

export default function AtlasPage({ activeLang, onLaunchReview }) {
  const initial = RULE_MAP[activeLang] ? activeLang : 'Python';
  const [selected, setSelected] = useState(initial);
  const [sevFilter, setSevFilter] = useState('all');
  const [autoOrbit, setAutoOrbit] = useState(true);
  const allRules = RULE_MAP[selected] || RULE_MAP.Python;
  const rules = sevFilter === 'all' ? allRules : allRules.filter(([sev]) => sev === sevFilter);

  return (
    <main id="top" className="subpage page-enter">
      <section className="sub-hero">
        <span className="hero-kicker">01 · Rule Constellation</span>
        <h1 className="sub-title">
          <span>{RedquillReview.ruleCount} local checks.</span>
          <em>13 languages in orbit.</em>
        </h1>
        <p className="sub-lede">
          Drag the 3D constellation or click any orbital crystal to inspect the heuristic checks
          Redquill runs inside your browser—zero servers, zero uploads.
        </p>
        <div className="sub-telemetry" role="list">
          <span role="listitem"><b>{RedquillReview.ruleCount}</b> pattern rules</span>
          <span role="listitem"><b>13</b> languages</span>
          <span role="listitem"><b>0 B</b> uploaded</span>
        </div>
      </section>

      <section className="atlas-grid">
        <div className="atlas-stage" aria-label="Interactive 3D language constellation">
          <ErrorBoundary>
            <Canvas
              frameloop={REDUCED ? 'demand' : 'always'}
              dpr={[1, 1.75]}
              camera={{ fov: 42, position: [0, 0.2, 6.8] }}
              gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
              onCreated={(s) => {
                if (REDUCED) s.invalidate();
                s.gl.toneMapping = THREE.ACESFilmicToneMapping;
                s.gl.toneMappingExposure = 1.15;
              }}
            >
              <AtlasScene languages={LANGS} activeLang={selected} onSelectLang={setSelected} autoOrbit={autoOrbit} />
            </Canvas>
          </ErrorBoundary>
          <button
            type="button"
            className="stage-toggle"
            onClick={() => setAutoOrbit((v) => !v)}
          >
            {autoOrbit ? 'Pause orbit' : 'Auto orbit'}
          </button>
          <span className="stage-hint">Drag to orbit · Click any node</span>
        </div>

        <div className="atlas-panel">
          <div className="atlas-pills" role="group" aria-label="Select language">
            {LANGS.map((l) => (
              <button
                key={l}
                type="button"
                className={'language-chip' + (selected === l ? ' is-active' : '')}
                onClick={() => setSelected(l)}
              >
                {l}
              </button>
            ))}
          </div>

          <div className="atlas-card">
            <div className="atlas-card-head">
              <div>
                <span className="kicker">active node</span>
                <h2>{selected}</h2>
              </div>
              <div className="atlas-sev-bar" role="group" aria-label="Filter rules by severity">
                {['all', 'critical', 'high', 'medium'].map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={sevFilter === f ? 'on' : ''}
                    onClick={() => setSevFilter(f)}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="atlas-rules">
              {rules.length ? rules.map(([sev, title, desc]) => (
                <div key={title} className={`atlas-rule sev-${sev}`}>
                  <small>{sev}</small>
                  <strong>{title}</strong>
                  <p>{desc}</p>
                </div>
              )) : (
                <p className="atlas-empty">No {sevFilter} sample rules listed for {selected} — switch filter to inspect all checks.</p>
              )}
            </div>
            <div className="atlas-actions">
              <button type="button" className="btn" onClick={() => onLaunchReview(selected)}>
                Open {selected} in Review Desk →
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
