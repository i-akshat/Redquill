import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, scrollToEl } from '../store';

export default function CommandPalette({ open, onClose, onNavigate, onLoadSample }) {
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  const commands = useMemo(() => [
    { id: 'p-desk', group: 'Pages', label: 'Desk — Main Review Experience', run: () => onNavigate('desk') },
    { id: 'p-atlas', group: 'Pages', label: '3D Atlas — 13 Languages in Orbit', run: () => onNavigate('atlas') },
    { id: 'p-craft', group: 'Pages', label: 'Craft — Shaders & Architecture', run: () => onNavigate('craft') },
    { id: 'p-lab', group: 'Pages', label: 'Security Lab — 3D Threat Matrix', run: () => onNavigate('lab') },
    { id: 's-py', group: 'Samples', label: 'Load Python Sample & Annotate', run: () => onLoadSample('Python') },
    { id: 's-js', group: 'Samples', label: 'Load JavaScript Sample & Annotate', run: () => onLoadSample('JavaScript') },
    { id: 's-cpp', group: 'Samples', label: 'Load C++ Sample & Annotate', run: () => onLoadSample('C++') },
    { id: 's-sql', group: 'Samples', label: 'Load SQL Sample & Annotate', run: () => onLoadSample('SQL') },
    { id: 'j-spec', group: 'Sections', label: 'Jump to Sample Findings (Specimen)', run: () => { onNavigate('desk', '#specimen'); } },
    { id: 'j-rev', group: 'Sections', label: 'Jump to Review Desk', run: () => { onNavigate('desk', '#review'); } },
    { id: 'fx-burst', group: '3D', label: 'Trigger 3D Checkmark Burst', run: () => { motion.burstSeq = (motion.burstSeq || 0) + 1; } },
    { id: 'fx-top', group: 'Sections', label: 'Scroll to Top', run: () => scrollToEl(document.querySelector('#top'), 0) },
  ], [onNavigate, onLoadSample]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q));
  }, [commands, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  if (!open) return null;

  return (
    <div className="cmd-backdrop" role="dialog" aria-modal="true" aria-label="Command palette" onClick={onClose}>
      <div className="cmd-box" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-head">
          <input
            ref={inputRef}
            type="text"
            placeholder="Jump to page, sample, or 3D action…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && filtered[0]) {
                filtered[0].run();
                onClose();
              }
            }}
          />
          <button type="button" className="cmd-esc" onClick={onClose}>ESC</button>
        </div>
        <div className="cmd-list" role="listbox">
          {filtered.map((c) => (
            <button
              key={c.id}
              type="button"
              className="cmd-item"
              onClick={() => { c.run(); onClose(); }}
            >
              <small>{c.group}</small>
              <span>{c.label}</span>
            </button>
          ))}
          {!filtered.length && <p className="cmd-empty">No matching commands.</p>}
        </div>
      </div>
    </div>
  );
}
