import { useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import CraftScene from '../three/CraftScene';
import ErrorBoundary from '../components/ErrorBoundary';
import { REDUCED } from '../store';

const SHADER_MODES = [
  { id: 0, label: 'Aurora Flow', desc: 'Vermilion contour field driven by multi-frequency GLSL sine harmonics.' },
  { id: 1, label: 'Signal Grid', desc: 'Gold telemetry elevation waves with refractive glass polyhedra.' },
  { id: 2, label: 'Emerald Heal', desc: 'Post-review healed spectrum showing clean-state convergence.' },
];

const PIPELINE = [
  ['01', 'Local Ingest', 'Paste source or drop a file anywhere on the page. Binary null-bytes and oversized payloads (>40,000 chars) are rejected before parsing.'],
  ['02', 'Deterministic Scan', 'review-engine.js runs 70 language-scoped checks across 13 languages in a single pass on a background web worker—no network calls, no telemetry.'],
  ['03', 'Margin Annotation', 'Findings map to exact line numbers across LF, CRLF, and CR endings with severity ranking, gutter dots, and clickable minimap ticks.'],
  ['04', 'Safe Diff & Export', 'Preview narrow safe edits in Unified or Split syntax-highlighted diff, copy single fixes, or export a Markdown review or SARIF report—and a combined report across a whole scanned folder.'],
];

const CAM_LABELS = ['Orbital', 'Low Horizon', 'Blueprint'];

export default function CraftPage({ onGoDesk }) {
  const [mode, setMode] = useState(0);
  const [camIdx, setCamIdx] = useState(0);
  const [wireframe, setWireframe] = useState(false);
  const [stage, setStage] = useState(0);

  return (
    <main id="top" className="subpage page-enter">
      <section className="sub-hero">
        <span className="hero-kicker">02 · Architecture &amp; Shaders</span>
        <h1 className="sub-title">
          <span>Zero bytes uploaded.</span>
          <em>Every frame authored.</em>
        </h1>
        <p className="sub-lede">
          Redquill pairs a dependency-free local code reviewer with real-time WebGL shaders,
          physically based glass, and scroll-choreographed editorial typography.
        </p>
        <div className="craft-modes" role="group" aria-label="Shader terrain preset">
          {SHADER_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={'btn sm' + (mode === m.id ? ' on' : ' ghost')}
              onClick={() => setMode(m.id)}
            >
              {m.label}
            </button>
          ))}
          {CAM_LABELS.map((lbl, idx) => (
            <button
              key={lbl}
              type="button"
              className={'btn sm' + (camIdx === idx ? ' on' : ' ghost')}
              onClick={() => setCamIdx(idx)}
            >
              {lbl}
            </button>
          ))}
          <button
            type="button"
            className={'btn sm' + (wireframe ? ' on' : ' ghost')}
            onClick={() => setWireframe((v) => !v)}
          >
            {wireframe ? 'Solid mesh' : 'Wireframe'}
          </button>
        </div>
      </section>

      <section className="craft-stage-wrap">
        <div className="craft-stage" aria-label="Interactive 3D shader terrain and quill">
          <ErrorBoundary>
            <Canvas
              frameloop={REDUCED ? 'demand' : 'always'}
              dpr={[1, 1.75]}
              camera={{ fov: 40, position: [0, 0.55, 5.6] }}
              gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
              onCreated={(s) => {
                if (REDUCED) s.invalidate();
                s.gl.toneMapping = THREE.ACESFilmicToneMapping;
                s.gl.toneMappingExposure = 1.15;
              }}
            >
              <CraftScene mode={mode} camIdx={camIdx} wireframe={wireframe} />
            </Canvas>
          </ErrorBoundary>
          <div className="craft-caption">
            <small>{SHADER_MODES[mode].label}</small>
            <p>{SHADER_MODES[mode].desc}</p>
          </div>
        </div>
      </section>

      <section className="craft-pipeline" aria-label="Local review pipeline">
        <div className="pipeline-grid">
          {PIPELINE.map(([num, title, body], idx) => (
            <button
              key={num}
              type="button"
              className={'pipe-card' + (stage === idx ? ' is-active' : '')}
              onClick={() => setStage(idx)}
            >
              <b>{num}</b>
              <h3>{title}</h3>
              <p>{body}</p>
            </button>
          ))}
        </div>
        <div className="craft-cta">
          <button type="button" className="btn" onClick={onGoDesk}>
            Return to Review Desk →
          </button>
        </div>
      </section>
    </main>
  );
}
