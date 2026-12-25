import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import RedquillReview from './engine.js';
import LottieMark from '../components/LottieMark';
import Glide from '../components/Glide';
import { scrollToEl, REDUCED, motion } from '../store';
import { highlightLine } from './highlight.jsx';

const MAX_CHARS = RedquillReview.maxChars;
const MAX_LINES = RedquillReview.maxLines;
const SEV = {
  critical: ['var(--red)', 25],
  high: ['var(--red)', 14],
  medium: ['var(--amber)', 7],
  low: ['var(--mute)', 3],
};
const CATS = ['security', 'correctness', 'quality', 'performance', 'maintainability'];
const LEVELS = ['critical', 'high', 'medium', 'low'];
const ORDER = ['critical', 'high', 'medium', 'low'];
const EXT = {
  JavaScript: 'js', TypeScript: 'ts', Python: 'py', Java: 'java', C: 'c', 'C++': 'cpp',
  Go: 'go', PHP: 'php', SQL: 'sql', Ruby: 'rb', Rust: 'rs', 'C#': 'cs', Shell: 'sh',
};
const BYEXT = {
  js: 'JavaScript', jsx: 'JavaScript', ts: 'TypeScript', tsx: 'TypeScript', py: 'Python',
  java: 'Java', c: 'C', h: 'C', cpp: 'C++', cc: 'C++', cxx: 'C++', hpp: 'C++', hh: 'C++',
  go: 'Go', php: 'PHP', sql: 'SQL', rb: 'Ruby', rs: 'Rust', cs: 'C#', sh: 'Shell',
};
const LANG_OPTIONS = [
  'Auto-detect', 'JavaScript', 'TypeScript', 'Python', 'Java', 'C', 'C++', 'Go',
  'PHP', 'SQL', 'Ruby', 'Rust', 'C#', 'Shell',
];

const SAMPLE = `import sqlite3, hashlib, pickle, os

SERVICE_SECRET = "replace-this-example-only"

def get_user(name):
    db = sqlite3.connect("app.db")
    q = "SELECT * FROM users WHERE name = '" + name + "'"
    return db.execute(q).fetchall()

def login(user, pw):
    h = hashlib.md5(pw.encode()).hexdigest()
    try:
        row = get_user(user)[0]
    except:
        pass
    if row[2] == h:
        print("login ok", user, pw)
        return True

def load(blob):
    return pickle.loads(blob)

def run(cmd):
    os.system("ls " + cmd)
`;

const QUICK_SAMPLES = {
  Python: { ext: 'py', code: SAMPLE },
  JavaScript: {
    ext: 'js',
    code: `function runQuery(req, res) {\n  const out = eval(req.query.expr);\n  if (req.body.role == "admin") res.send(out);\n  try { saveAudit(out); } catch (e) {}\n}\n`,
  },
  'C++': {
    ext: 'cpp',
    code: `#include <cstring>\nvoid copyInput(const char* in) {\n  char buf[32];\n  strcpy(buf, in);\n  int* ptr = new int(7);\n  if (!in[0]) return;\n  delete ptr;\n}\n`,
  },
  SQL: {
    ext: 'sql',
    code: `SELECT * FROM users;\nDELETE FROM sessions;\nUPDATE accounts SET tier = 'pro';\n`,
  },
};
function diffRows(a, b) {
  const A = a.split('\n');
  const B = b.split('\n');
  const n = A.length;
  const m = B.length;
  if (n * m > 4e6) return null;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    }
  }
  const rows = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { rows.push({ t: A[i], c: '', s: ' ' }); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) { rows.push({ t: A[i++], c: 'dm', s: '−' }); }
    else { rows.push({ t: B[j++], c: 'dp', s: '+' }); }
  }
  while (i < n) rows.push({ t: A[i++], c: 'dm', s: '−' });
  while (j < m) rows.push({ t: B[j++], c: 'dp', s: '+' });
  return rows;
}

// Pair each run of removed/added lines so a split view reads left-to-right
// like a proof: old line on the left, its replacement on the right.
function splitRows(rows) {
  const out = [];
  let i = 0;
  while (i < rows.length) {
    if (rows[i].c === '') { out.push({ l: rows[i], r: rows[i] }); i++; continue; }
    const del = [];
    const add = [];
    while (i < rows.length && rows[i].c !== '') {
      if (rows[i].c === 'dm') del.push(rows[i]); else add.push(rows[i]);
      i++;
    }
    const n = Math.max(del.length, add.length);
    for (let k = 0; k < n; k++) out.push({ l: del[k] || null, r: add[k] || null });
  }
  return out;
}

function saveFile(name, text) {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch (e) { /* download unavailable */ }
}

export default function ReviewDesk({ lang, setLang, onToast, demoNonce = 0, presetPayload = null }) {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [filter, setFilter] = useState('all');
  const [tab, setTab] = useState(0);
  const [shown, setShown] = useState(0);
  const [barOn, setBarOn] = useState(false);
  const [drag, setDrag] = useState(false);
  const [diffMode, setDiffMode] = useState('unified');
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 700);
  const [stamp, setStamp] = useState(0);
  const [dropHint, setDropHint] = useState(false);
  const [folderFiles, setFolderFiles] = useState([]);
  const [undoStack, setUndoStack] = useState([]);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [customRules, setCustomRules] = useState(() => {
    try { return JSON.parse(localStorage.getItem('redquill.customRules') || '[]'); } catch { return []; }
  });
  const [mutedTitles, setMutedTitles] = useState(() => {
    try { return JSON.parse(localStorage.getItem('redquill.mutedRules') || '[]'); } catch { return []; }
  });
  const [ruleTitle, setRuleTitle] = useState('');
  const [rulePattern, setRulePattern] = useState('');
  const [ruleSev, setRuleSev] = useState('medium');
  const [liveScan, setLiveScan] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem('redquill.history') || '[]'); } catch { return []; }
  });
  const [issueCursor, setIssueCursor] = useState(-1);

  const stampTimer = useRef(0);
  const folderRef = useRef(null);
  const filterRef = useRef(null);
  const tabGroupRef = useRef(null);
  const taRef = useRef(null);
  const gutRef = useRef(null);
  const fileRef = useRef(null);
  const deskRef = useRef(null);
  const outRef = useRef(null);
  const headRef = useRef(null);
  const codeBoxRef = useRef(null);
  const lineRefs = useRef({});
  const readIdRef = useRef(0);
  const extRef = useRef('txt');
  const dragCountRef = useRef(0);
  const winDragRef = useRef(0);
  const pendingLineRef = useRef(null);
  // Review engine runs in a Web Worker so large pastes and folder scans don't
  // block the UI. Falls back to the synchronous engine when no Worker exists
  // or the worker fails to start/responds badly.
  const workerRef = useRef(null);
  const pendingRef = useRef(new Map());
  const reqSeqRef = useRef(0);
  const workerBrokenRef = useRef(false);

  const ensureWorker = useCallback(() => {
    if (workerBrokenRef.current || typeof Worker === 'undefined') return null;
    if (!workerRef.current) {
      try {
        const w = new Worker(new URL('./review.worker.js', import.meta.url), { type: 'module' });
        w.onmessage = (event) => {
          const { id, ok, result, error } = event.data || {};
          const entry = pendingRef.current.get(id);
          if (!entry) return;
          pendingRef.current.delete(id);
          if (ok) entry.resolve(result);
          else { const err = new Error(error || 'Review failed'); err.syncFallback = false; entry.reject(err); }
        };
        w.onerror = () => {
          workerBrokenRef.current = true;
          for (const entry of pendingRef.current.values()) {
            const err = new Error('Review worker unavailable');
            err.syncFallback = true;
            entry.reject(err);
          }
          pendingRef.current.clear();
          try { workerRef.current && workerRef.current.terminate(); } catch (e) { /* ignore */ }
          workerRef.current = null;
        };
        workerRef.current = w;
      } catch (e) {
        workerBrokenRef.current = true;
        return null;
      }
    }
    return workerRef.current;
  }, []);

  const reviewAsync = useCallback((code, lang) => {
    const w = ensureWorker();
    if (!w) return Promise.resolve(RedquillReview.review(code, lang));
    return new Promise((resolve, reject) => {
      const id = ++reqSeqRef.current;
      const timer = setTimeout(() => {
        if (!pendingRef.current.has(id)) return;
        pendingRef.current.delete(id);
        workerBrokenRef.current = true;
        try { w.terminate(); } catch (e) { /* ignore */ }
        workerRef.current = null;
        const err = new Error('Review worker timed out');
        err.syncFallback = true;
        reject(err);
      }, 30000);
      pendingRef.current.set(id, {
        resolve: (result) => { clearTimeout(timer); resolve(result); },
        reject: (err) => { clearTimeout(timer); reject(err); },
      });
      w.postMessage({ id, code, lang });
    });
  }, [ensureWorker]);

  useEffect(() => () => {
    try { workerRef.current && workerRef.current.terminate(); } catch (e) { /* ignore */ }
    workerRef.current = null;
  }, []);

  const linesCount = code ? code.split(/\r\n|\r|\n/).length : 0;
  const over = code.length > MAX_CHARS || linesCount > MAX_LINES;
  const cntText = code
    ? `${linesCount.toLocaleString()} / ${MAX_LINES.toLocaleString()} lines · ${code.length.toLocaleString()} / ${MAX_CHARS.toLocaleString()} chars`
    : '';

  const loadFile = useCallback((f) => {
    if (!f) return;
    const readId = ++readIdRef.current;
    if (fileRef.current) fileRef.current.value = '';
    if (f.size > MAX_CHARS * 4) { setMsg('Keep files under 40,000 characters and 10,000 lines.'); return; }
    setMsg('Reading ' + f.name + ' locally…');
    const rawExt = (f.name.split('.').pop() || 'txt').toLowerCase();
    const ext = rawExt.replace(/[^a-z0-9]/g, '') || 'txt';
    const fr = new FileReader();
    fr.onload = () => {
      if (readId !== readIdRef.current) return;
      const source = String(fr.result || '');
      const lc = source ? source.split(/\r\n|\r|\n/).length : 0;
      if (source.length > MAX_CHARS || lc > MAX_LINES) { setMsg('Keep files under 40,000 characters and 10,000 lines.'); return; }
      if (source.includes('\u0000')) { setMsg('That file does not look like plain text. Choose a text source file.'); return; }
      extRef.current = ext;
      setCode(source);
      setLang(BYEXT[rawExt] || 'Auto-detect');
      setMsg('Loaded ' + f.name + '. Press Annotate.');
    };
    fr.onerror = () => {
      if (readId === readIdRef.current) setMsg('Could not read that file. Try another text file.');
    };
    fr.readAsText(f);
  }, [setLang]);

  // drops anywhere on the page land on the desk, with a full-page hint
  useEffect(() => {
    const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    const over = (e) => { if (hasFiles(e)) e.preventDefault(); };
    const enter = (e) => { if (hasFiles(e)) { winDragRef.current++; setDropHint(true); } };
    const leave = (e) => {
      if (!hasFiles(e)) return;
      winDragRef.current = Math.max(0, winDragRef.current - 1);
      if (!winDragRef.current) setDropHint(false);
    };
    const drop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      winDragRef.current = 0;
      setDropHint(false);
      if (deskRef.current && !deskRef.current.contains(e.target)) {
        loadFile(e.dataTransfer.files[0]);
        scrollToEl(deskRef.current, -90);
      }
    };
    window.addEventListener('dragover', over);
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [loadFile]);

  // press "/" anywhere outside a field to jump to the desk and focus the editor
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t && ((t.tagName === 'INPUT' && t.type !== 'checkbox' && t.type !== 'radio') || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      e.preventDefault();
      scrollToEl(deskRef.current, -90);
      setTimeout(() => { if (taRef.current) taRef.current.focus({ preventScroll: true }); }, REDUCED ? 0 : 450);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const runReview = useCallback(async () => {
    if (busy) return;
    if (!code.trim()) { setMsg('Paste or drop a little code first.'); return; }
    const lc = code ? code.split(/\r\n|\r|\n/).length : 0;
    if (code.length > MAX_CHARS || lc > MAX_LINES) { setMsg('Keep the review under 40,000 characters and 10,000 lines.'); return; }
    setBusy(true);
    setResult(null);
    setMsg('Checking your code locally…');
    let r;
    try {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      try {
        r = await reviewAsync(code, lang);
      } catch (workerErr) {
        if (workerErr && workerErr.syncFallback) r = RedquillReview.review(code, lang);
        else throw workerErr;
      }
      if (mutedTitles.length) {
        r.issues = r.issues.filter((iss) => !mutedTitles.includes(iss.title));
      }
      if (customRules.length) {
        const srcLines = code.split(/\r\n|\r|\n/);
        for (const cr of customRules) {
          try {
            const re = new RegExp(cr.pattern, 'i');
            srcLines.forEach((lnText, idx) => {
              if (re.test(lnText)) {
                r.issues.push({
                  line: idx + 1,
                  severity: cr.severity || 'medium',
                  category: 'quality',
                  title: cr.title,
                  why: `Matched custom local rule /${cr.pattern}/.`,
                  fix: 'Inspect and update the matched line.',
                });
              }
            });
          } catch { /* invalid regex skipped */ }
        }
      }
      const counts = { critical: 0, high: 0, medium: 0, low: 0 };
      const cats = { security: 0, correctness: 0, quality: 0, performance: 0, maintainability: 0 };
      for (const iss of r.issues) {
        if (counts[iss.severity] !== undefined) counts[iss.severity]++;
        if (cats[iss.category] !== undefined) cats[iss.category]++;
      }
      r.severityCounts = counts;
      r.categories = cats;
    } catch (e) {
      setMsg(e && e.message ? e.message : 'Could not review that input.');
      setBusy(false);
      return;
    }
    setMsg('Review complete · source stayed in your browser.');
    setBusy(false);
    setFilter('all');
    setTab(0);
    setResult(r);
    setIssueCursor(-1);
    setHistory((prev) => {
      const entry = {
        ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        lang: r.language || lang,
        count: r.issues.length,
        code: code.slice(0, MAX_CHARS),
      };
      const next = [entry, ...prev.filter((x) => x.code !== entry.code)].slice(0, 8);
      try { localStorage.setItem('redquill.history', JSON.stringify(next)); } catch {}
      return next;
    });
    const hasHigh = !!(r.severityCounts?.critical || r.severityCounts?.high);
    motion.deskMood = r.issues.length === 0 ? 1 : (hasHigh ? -1 : 0);
    if (r.issues.length === 0) motion.burstSeq = (motion.burstSeq || 0) + 1;
    else if (hasHigh) motion.pulseSeq = (motion.pulseSeq || 0) + 1;
    // a reviewed stamp lands in the top-right margin as the 3D burst forms
    clearTimeout(stampTimer.current);
    setStamp((n) => n + 1);
    stampTimer.current = setTimeout(() => setStamp(0), 3200);
    requestAnimationFrame(() => {
      scrollToEl(outRef.current, -80);
      if (headRef.current) headRef.current.focus({ preventScroll: true });
    });
  }, [busy, code, lang, reviewAsync, mutedTitles, customRules]);

  // count-up for the finding ring
  useEffect(() => {
    if (!result) { setShown(0); setBarOn(false); return; }
    const total = result.issues.length + (result.omittedFindings || 0);
    setBarOn(false);
    const t0 = performance.now();
    const dur = REDUCED ? 0 : 1300;
    let raf = 0;
    const step = (now) => {
      const k = dur ? Math.min(1, (now - t0) / dur) : 1;
      setShown(Math.round(total * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const bt = setTimeout(() => setBarOn(true), 80);
    return () => { cancelAnimationFrame(raf); clearTimeout(bt); };
  }, [result]);

  const fixed = result ? (result.fixed_code ?? code) : code;

  const annotated = useMemo(() => {
    if (!result) return null;
    const by = {};
    const more = {};
    result.issues.forEach((i) => {
      if (i.line) {
        more[i.line] = (more[i.line] || 0) + 1;
        if (!by[i.line]) by[i.line] = i;
      }
    });
    return { by, more };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const diff = useMemo(() => (result && tab === 2 ? diffRows(code, fixed) : null), [result, tab, code, fixed]);
  // split columns are unreadable on a phone: fall back to the unified diff there
  const diffLayout = narrow ? 'unified' : diffMode;

  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth <= 700);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => () => clearTimeout(stampTimer.current), []);

  const scrollToLine = useCallback((line) => {
    const el = lineRefs.current[line];
    const box = codeBoxRef.current;
    if (el && box) {
      box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2;
      el.classList.remove('pulse');
      void el.offsetWidth;
      el.classList.add('pulse');
    }
  }, []);

  useEffect(() => {
    if (pendingLineRef.current && tab === 0) {
      const line = pendingLineRef.current;
      pendingLineRef.current = null;
      const t = setTimeout(() => scrollToLine(line), 60);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [tab, result, scrollToLine]);

  const jumpTo = (issue) => {
    if (!issue.line) { scrollToEl(outRef.current, -80); return; }
    pendingLineRef.current = issue.line;
    setTab(0);
    scrollToEl(codeBoxRef.current || outRef.current, -110);
    setTimeout(() => scrollToLine(issue.line), 350);
  };

  // highlight the minimap tick nearest the line at the viewport's center;
  // the editor grows with content, so this follows page scroll (and any
  // internal textarea scroll on very large inputs)
  const syncNearTick = useCallback(() => {
    const el = taRef.current;
    if (!el) return;
    const ticks = el.parentElement?.querySelectorAll('.mm-tick');
    if (!ticks?.length) return;
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) {
      ticks.forEach((t) => t.classList.remove('near'));
      return;
    }
    const lh = parseFloat(getComputedStyle(el).lineHeight) || 24.5;
    const midLine = Math.floor((el.scrollTop + (window.innerHeight / 2 - r.top)) / lh) + 1;
    ticks.forEach((t) => t.classList.toggle('near', Math.abs(Number(t.dataset.line) - midLine) <= 2));
  }, []);

  useEffect(() => {
    window.addEventListener('scroll', syncNearTick, { passive: true });
    syncNearTick();
    return () => window.removeEventListener('scroll', syncNearTick);
  }, [syncNearTick]);

  const demo = useCallback(() => {
    readIdRef.current++;
    if (fileRef.current) fileRef.current.value = '';
    setCode(SAMPLE);
    setLang('Python');
    extRef.current = 'py';
    setMsg('Example loaded locally. Press Annotate.');
  }, [setLang]);

  // external triggers (arc card click, horizontal gallery pick)
  useEffect(() => {
    if (!presetPayload || !presetPayload.nonce) return;
    readIdRef.current++;
    if (fileRef.current) fileRef.current.value = '';
    setCode(presetPayload.code || '');
    setLang(presetPayload.lang || 'Auto-detect');
    extRef.current = EXT[presetPayload.lang] || 'txt';
    setMsg(`${presetPayload.lang || 'Sample'} loaded locally. Press Annotate.`);
  }, [presetPayload, setLang]);

  useEffect(() => {
    if (!liveScan || busy || !code.trim()) return undefined;
    const lc = code.split(/\r\n|\r|\n/).length;
    if (code.length > MAX_CHARS || lc > MAX_LINES) return undefined;
    const timer = setTimeout(() => {
      try {
        const r = RedquillReview.review(code, lang);
        setResult(r);
        setMsg('Live scan · source stayed in your browser.');
      } catch {}
    }, 450);
    return () => clearTimeout(timer);
  }, [liveScan, code, lang, busy]);

  const htmlReportText = (r) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>Redquill Audit Report</title>` +
    `<style>body{font-family:system-ui,sans-serif;max-width:860px;margin:40px auto;padding:0 20px;background:#f4f1ea;color:#141210}` +
    `h1{font-size:28px}li{margin:10px 0;padding:10px 14px;background:#fff;border-left:4px solid #c22600;border-radius:6px}` +
    `</style><body><h1>Redquill Local Audit</h1><p>${r.summary}</p><ul>` +
    r.issues.map((i) => `<li><b>[${i.severity}]</b> ${i.line ? 'Line ' + i.line + ' · ' : ''}${i.title}: ${i.why} <em>Fix: ${i.fix}</em></li>`).join('') +
    `</ul></body></html>`;

  const clear = () => {
    readIdRef.current++;
    if (fileRef.current) fileRef.current.value = '';
    setCode('');
    extRef.current = 'txt';
    setResult(null);
    motion.deskMood = 0;
    setMsg('');
    onToast('Desk cleared');
    if (taRef.current) taRef.current.focus();
  };

  const dlfile = (name, text) => { saveFile(name, text); onToast('Downloaded ' + name); };
  const reportText = (r) => `# Redquill local code review\n\n${r.summary}\n\n` +
    r.issues.map((i) => `- **[${i.severity}]** ${i.line ? 'line ' + i.line + ': ' : ''}${i.title} — ${i.why} *Fix:* ${i.fix}`).join('\n');
  const sarifText = (r) => JSON.stringify({
    version: '2.1.0',
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    runs: [{
      tool: { driver: { name: 'Redquill', version: '4.2.0', rules: [] } },
      results: r.issues.map((i) => ({
        ruleId: i.title,
        level: i.severity === 'critical' || i.severity === 'high' ? 'error' : i.severity === 'medium' ? 'warning' : 'note',
        message: { text: `${i.why} Fix: ${i.fix}` },
        locations: [{ physicalLocation: { artifactLocation: { uri: `source.${EXT[lang] || extRef.current || 'txt'}` }, region: { startLine: i.line || 1 } } }],
      })),
    }],
  }, null, 2);
  // Aggregate every scanned file into one SARIF run and one Markdown report.
  const combinedSarif = (files) => JSON.stringify({
    version: '2.1.0',
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    runs: [{
      tool: { driver: { name: 'Redquill', version: '4.2.0', rules: [] } },
      results: files.flatMap((f) => (f.result?.issues || []).map((i) => ({
        ruleId: i.title,
        level: i.severity === 'critical' || i.severity === 'high' ? 'error' : i.severity === 'medium' ? 'warning' : 'note',
        message: { text: `${i.why} Fix: ${i.fix}` },
        locations: [{ physicalLocation: { artifactLocation: { uri: f.name }, region: { startLine: i.line || 1 } } }],
      }))),
    }],
  }, null, 2);
  const combinedMarkdown = (files) => {
    const all = files.flatMap((f) => (f.result?.issues || []).map((i) => ({ file: f.name, ...i })));
    const lines = ['# Redquill folder review', '', `Scanned ${files.length} files · ${all.length} finding${all.length === 1 ? '' : 's'}.`, ''];
    for (const f of files) {
      const n = (f.result?.issues || []).length;
      lines.push(`## ${f.name} — ${n} finding${n === 1 ? '' : 's'}`);
      if (n === 0) { lines.push('_No known patterns matched._'); lines.push(''); continue; }
      for (const i of f.result.issues) lines.push(`- **[${i.severity}]** ${i.line ? 'line ' + i.line + ': ' : ''}${i.title} — ${i.why} *Fix:* ${i.fix}`);
      lines.push('');
    }
    return lines.join('\n');
  };

  const loadFolder = useCallback(async (fileList) => {
    const allowed = new Set(Object.keys(BYEXT));
    const picks = [...(fileList || [])]
      .filter((f) => {
        const rel = f.webkitRelativePath || f.name;
        if (/node_modules|\.git|dist[\\/]/.test(rel)) return false;
        const ext = (f.name.split('.').pop() || '').toLowerCase();
        return allowed.has(ext) && f.size > 0 && f.size <= MAX_CHARS * 4;
      })
      .slice(0, 24);
    if (!picks.length) { setMsg('No supported source files found in that folder.'); return; }
    setMsg(`Scanning ${picks.length} local files…`);
    const scanned = [];
    for (const f of picks) {
      try {
        const text = await f.text();
        if (!text || text.includes('\u0000') || text.length > MAX_CHARS) continue;
        const ext = (f.name.split('.').pop() || 'txt').toLowerCase();
        const detected = BYEXT[ext] || 'Auto-detect';
        const res = await reviewAsync(text, detected);
        scanned.push({ name: f.webkitRelativePath || f.name, ext, lang: detected, code: text, result: res, count: res.issues.length, high: (res.severityCounts?.critical || 0) + (res.severityCounts?.high || 0) });
      } catch { /* skip unreadable */ }
    }
    setFolderFiles(scanned);
    if (scanned.length) {
      setCode(scanned[0].code);
      setLang(scanned[0].lang);
      extRef.current = scanned[0].ext;
      setMsg(`Scanned ${scanned.length} files locally. Click any file below to inspect.`);
    }
  }, [setLang, reviewAsync]);

  const applySafeEdits = () => {
    if (!result || fixed === code) return;
    setUndoStack((s) => [...s, code]);
    setCode(fixed);
    onToast('Applied suggested edits locally');
  };

  const undoEdit = () => {
    if (!undoStack.length) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setCode(prev);
    onToast('Reverted edit');
  };

  const addCustomRule = (e) => {
    e.preventDefault();
    if (!ruleTitle.trim() || !rulePattern.trim()) return;
    try { new RegExp(rulePattern); } catch { onToast('Invalid regular expression'); return; }
    const next = [...customRules, { title: ruleTitle.trim(), pattern: rulePattern.trim(), severity: ruleSev }];
    setCustomRules(next);
    try { localStorage.setItem('redquill.customRules', JSON.stringify(next)); } catch {}
    setRuleTitle('');
    setRulePattern('');
    onToast('Added local rule');
  };

  const removeCustomRule = (idx) => {
    const next = customRules.filter((_, i) => i !== idx);
    setCustomRules(next);
    try { localStorage.setItem('redquill.customRules', JSON.stringify(next)); } catch {}
  };

  const toggleMuteTitle = (t) => {
    const next = mutedTitles.includes(t) ? mutedTitles.filter((x) => x !== t) : [...mutedTitles, t];
    setMutedTitles(next);
    try { localStorage.setItem('redquill.mutedRules', JSON.stringify(next)); } catch {}
  };

  const copyText = async (text, btn, doneLabel) => {
    const original = btn.textContent;
    try {
      await navigator.clipboard.writeText(text);
      motion.pulseSeq = (motion.pulseSeq || 0) + 1;
      btn.textContent = doneLabel;
      onToast(doneLabel === 'Copied ✓' ? 'Copied to clipboard' : doneLabel);
    } catch (e) {
      btn.textContent = 'Select it manually';
    }
    setTimeout(() => { btn.textContent = original; }, 1600);
  };

  // derived result data
  let topBlock = null;
  let issuesBlock = null;
  let pagesBlock = null;
  const totalCount = result ? result.issues.length + (result.omittedFindings || 0) : 0;
  const sorted = result ? [...result.issues].sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity)) : [];
  const visible = filter === 'all' ? sorted : sorted.filter((i) => i.severity === filter);

  if (result) {
    const cn = result.severityCounts || {};
    const worstCol = cn.critical || cn.high ? 'var(--red)' : cn.medium ? 'var(--amber)' : result.issues.length ? 'var(--mute)' : 'var(--green)';
    const sevVals = Object.fromEntries(LEVELS.map((k) => [k, Math.max(0, Number(cn[k] || 0))]));
    const sevTotal = LEVELS.reduce((n, k) => n + sevVals[k], 0);
    const peak = Math.max(1, ...CATS.map((c) => Number((result.categories || {})[c] || 0)));
    const CIRC = 2 * Math.PI * 76;
    const frac = totalCount ? Math.min(1, 0.12 + totalCount / 14) : 0;
    topBlock = (
      <div className="top">
        <div
          className="finding-count"
          role="img"
          aria-label={`${totalCount} known pattern ${totalCount === 1 ? 'match' : 'matches'} found; this is not a correctness score`}
        >
          <svg viewBox="0 0 170 170" aria-hidden="true">
            <circle className="ring-track" cx="85" cy="85" r="76" />
            <circle
              className="ring-prog"
              cx="85" cy="85" r="76"
              style={{
                stroke: worstCol,
                strokeDasharray: CIRC,
                strokeDashoffset: barOn ? CIRC * (1 - frac) : CIRC,
              }}
            />
          </svg>
          <span className="count-overline">pattern</span>
          <b>{shown}</b>
          <span className="count-label" style={{ color: worstCol }}>
            {totalCount === 1 ? 'known match' : 'known matches'}
          </span>
        </div>
        <div className="top-side">
          <p className="sum">{result.summary || ''}</p>
          {chipsRow(cn, setFilter)}
          <div className="severity-profile" role="group" aria-labelledby="severity-title">
            <div className="profile-head">
              <h3 id="severity-title">Finding distribution</h3>
              <span>by severity</span>
            </div>
            <div
              className="severity-track"
              role="img"
              aria-label={sevTotal ? `Finding distribution: ${LEVELS.map((k) => `${sevVals[k]} ${k}`).join(', ')}.` : 'Finding distribution: no known patterns matched.'}
            >
              {LEVELS.map((k) => (
                <span
                  key={k}
                  className={'severity-segment ' + k}
                  aria-hidden="true"
                  style={{ width: barOn && sevTotal ? `${(100 * sevVals[k]) / sevTotal}%` : '0%' }}
                />
              ))}
            </div>
            <div className="severity-legend" role="list">
              {LEVELS.map((k) => (
                <div
                  key={k}
                  className="severity-key"
                  role="listitem"
                  style={{ '--sev': k === 'critical' ? 'color-mix(in srgb,var(--red) 64%,var(--ink))' : k === 'high' ? 'var(--red)' : k === 'medium' ? 'var(--amber)' : 'var(--mute)' }}
                >
                  <i /><span>{k}</span><b>{sevVals[k]}</b>
                </div>
              ))}
            </div>
          </div>
          <h3 className="areas-head">Areas of attention</h3>
          <div className="cats">
            {CATS.map((c) => {
              const v = Math.max(0, Number((result.categories || {})[c] || 0));
              return (
                <div key={c} className="cat" role="progressbar" aria-label={c.replace('_', ' & ') + ' findings'} aria-valuemin={0} aria-valuemax={peak} aria-valuenow={v}>
                  {c.replace('_', ' & ')} · {v}
                  <div><i style={{ width: barOn && v ? `${(100 * v) / peak}%` : '0%', background: v ? 'var(--red)' : 'var(--line)' }} /></div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );

    issuesBlock = (
      <>
        <div className="tabs">
          <h3 ref={headRef} tabIndex={-1}>
            {sorted.length
              ? `${sorted.length} note${sorted.length > 1 ? 's' : ''} in the margin${result.omittedFindings ? ` · first ${sorted.length} shown` : ''}`
              : 'Nothing in the margin'}
          </h3>
          {visible.length > 0 && (
            <div className="issue-stepper" role="group" aria-label="Step between findings">
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => {
                  const next = issueCursor <= 0 ? visible.length - 1 : issueCursor - 1;
                  setIssueCursor(next);
                  jumpTo(visible[next]);
                }}
              >
                ↑ Prev
              </button>
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => {
                  const next = (issueCursor + 1) % visible.length;
                  setIssueCursor(next);
                  jumpTo(visible[next]);
                }}
              >
                ↓ Next
              </button>
            </div>
          )}
        </div>
        {!sorted.length && (
          <div className="clean">
            <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 25l9 9 19-21" /></svg>
            <p>No known patterns matched. This is a heuristic read, not a clean bill of health: compile the code, run your tests and keep reviewing.</p>
          </div>
        )}
        {!!sorted.length && (
          <div className="fl" role="group" aria-label="Filter by severity" ref={filterRef}>
            <Glide containerRef={filterRef} active={['all', ...ORDER].indexOf(filter)} />
            {['all', ...ORDER].map((f) => {
              const count = f === 'all' ? sorted.length : (cn[f] || 0);
              return (
                <button key={f} type="button" aria-pressed={filter === f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
                  {f} <span className="fl-n">{count}</span>
                </button>
              );
            })}
          </div>
        )}
        {visible.map((issue, ix) => {
          const s = SEV[issue.severity] || SEV.low;
          const first = ix === 0 && (issue.severity === 'critical' || issue.severity === 'high');
          return (
            <article
              key={ix}
              className={'issue' + (first ? ' first' : '')}
              style={{ '--c': s[0], animationDelay: `${Math.min(ix, 10) * 0.06}s` }}
              onClick={() => jumpTo(issue)}
            >
              <button
                type="button"
                className="m issue-jump"
                aria-label={`Jump to ${issue.line ? 'line ' + issue.line : 'summary'}: ${issue.title}`}
                onClick={(e) => { e.stopPropagation(); jumpTo(issue); }}
              >
                {issue.line ? 'line ' + issue.line : 'overall'}
                <small>{issue.severity || 'low'} · {issue.category || ''}</small>
              </button>
              <div>
                <h3>{issue.title || ''}</h3>
                <p>{issue.why || ''}</p>
                <div className="fix">
                  <span>{issue.fix || ''}</span>
                  {issue.fix && (
                    <button
                      type="button"
                      className="issue-copy"
                      onClick={(e) => { e.stopPropagation(); copyText(issue.fix, e.currentTarget, 'Copied ✓'); }}
                    >
                      Copy fix
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </>
    );

    pagesBlock = (
      <>
        <div className="tabs">
          <h3>The pages</h3>
          <span className="tabgroup" ref={tabGroupRef} role="tablist" aria-label="Review views">
            <Glide containerRef={tabGroupRef} active={tab} variant="tab" anchor="bottom" height={2} />
            {[['Annotated', 0], ['Suggested edits', 1], ['Diff', 2]].map(([label, n]) => (
              <button
                key={label}
                type="button"
                role="tab"
                id={`desk-tab-${n}`}
                aria-selected={tab === n}
                tabIndex={tab === n ? 0 : -1}
                className={'btn sm' + (tab === n ? ' on' : ' ghost')}
                onClick={() => setTab(n)}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
                  e.preventDefault();
                  const next = e.key === 'Home' ? 0 : e.key === 'End' ? 2 : (tab + (e.key === 'ArrowRight' ? 1 : -1) + 3) % 3;
                  setTab(next);
                  requestAnimationFrame(() => document.getElementById(`desk-tab-${next}`)?.focus());
                }}
              >{label}</button>
            ))}
          </span>
          <span className="sp" />
          {tab === 2 && (
            <span className="seg" role="group" aria-label="Diff layout">
              <button type="button" className={diffMode === 'unified' ? 'on' : ''} aria-pressed={diffMode === 'unified'} onClick={() => setDiffMode('unified')}>Unified</button>
              <button type="button" className={diffMode === 'split' ? 'on' : ''} aria-pressed={diffMode === 'split'} onClick={() => setDiffMode('split')}>Split</button>
            </span>
          )}
          <button type="button" className="btn sm ghost" onClick={(e) => copyText(fixed, e.currentTarget, 'Copied ✓')}>Copy edits</button>
          {fixed !== code && (
            <button type="button" className="btn sm ghost" onClick={applySafeEdits}>Apply edits</button>
          )}
          {undoStack.length > 0 && (
            <button type="button" className="btn sm ghost" onClick={undoEdit}>Undo</button>
          )}
          <button type="button" className="btn sm ghost" onClick={() => dlfile('redquill-suggested-edits.' + (EXT[lang] || extRef.current || 'txt'), fixed)}>Download</button>
          <button type="button" className="btn sm ghost" onClick={(e) => copyText(reportText(result), e.currentTarget, 'Copied ✓')}>Copy report</button>
          <button type="button" className="btn sm ghost" onClick={() => dlfile('redquill-report.md', reportText(result))}>Report .md</button>
          <button type="button" className="btn sm ghost" onClick={() => dlfile('redquill-report.sarif', sarifText(result))}>SARIF</button>
          <button type="button" className="btn sm ghost" onClick={() => dlfile('redquill-report.html', htmlReportText(result))}>HTML</button>
        </div>
        <div className="pages-view" role="tabpanel" id="desk-panel" aria-labelledby={`desk-tab-${tab}`}>
          {tab === 0 && annotated && (
            <div className="code" ref={codeBoxRef} data-lenis-prevent>
              {code.split('\n').map((l, idx) => {
                const lineNo = idx + 1;
                const iss = annotated.by[lineNo];
                return (
                  <div
                    key={lineNo}
                    id={'L' + lineNo}
                    ref={(el) => { if (el) lineRefs.current[lineNo] = el; }}
                    className={'row' + (iss ? ' f' : '')}
                    style={iss ? { '--c': (SEV[iss.severity] || SEV.low)[0] } : undefined}
                  >
                    <span className="ln">{lineNo}</span>
                    <span className="tx">{highlightLine(l)}</span>
                    {iss && (
                      <span className="mn">
                        ← {iss.title}{annotated.more[lineNo] > 1 ? `  +${annotated.more[lineNo] - 1} more` : ''}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {tab === 1 && (
            <div className="code" data-lenis-prevent>
              <pre className="fixed-pre">
                {(fixed || '').split('\n').map((l, idx) => (
                  <span key={idx} className="fixed-line">{highlightLine(l)}{'\n'}</span>
                ))}
              </pre>
            </div>
          )}
          {tab === 2 && (
            <div className={'code' + (diffLayout === 'split' ? ' code-split' : '')} data-lenis-prevent>
              {diff === null ? (
                <div className="note2" style={{ padding: '0 14px' }}>File is too large to diff here. View it in Suggested edits.</div>
              ) : (
                <>
                  {diff.length === 0 || diff.every((r) => r.c === '') ? (
                    <div className="note2" style={{ padding: '0 14px' }}>No automatic edits were needed. Your source is unchanged.</div>
                  ) : null}
                  {diffLayout === 'unified'
                    ? diff.map((r, i) => (
                      <div key={i} className={'row ' + r.c}>
                        <span className="ln">{r.s}</span>
                        <span className="tx">{highlightLine(r.t || ' ')}</span>
                      </div>
                    ))
                    : splitRows(diff).map((pair, i) => (
                      <div className="drow" key={i}>
                        <div className={'row dm-side' + (pair.l ? (pair.l.c === 'dm' ? ' dm' : '') : ' empty')}>
                          <span className="ln">{pair.l ? pair.l.s : ' '}</span>
                          <span className="tx">{highlightLine((pair.l && pair.l.t) || ' ')}</span>
                        </div>
                        <div className={'row dp-side' + (pair.r ? (pair.r.c === 'dp' ? ' dp' : '') : ' empty')}>
                          <span className="ln">{pair.r ? pair.r.s : ' '}</span>
                          <span className="tx">{highlightLine((pair.r && pair.r.t) || ' ')}</span>
                        </div>
                      </div>
                    ))}
                </>
              )}
            </div>
          )}
        </div>
        <div className="note2">
          {result.changes && result.changes.length
            ? result.changes.join(' ') + ' No other changes were made automatically.'
            : 'No automatic code changes were made. Read the notes and apply fixes deliberately.'}
        </div>
      </>
    );
  }

  function chipsRow(cn, applyFilter) {
    const items = LEVELS.filter((k) => cn[k]);
    if (!items.length) return null;
    return (
      <div className="chips">
        {items.map((k) => (
          <button
            key={k}
            type="button"
            className="chip"
            style={{ '--c': SEV[k][0] }}
            onClick={() => applyFilter(k)}
          >
            {cn[k]} {k}
          </button>
        ))}
      </div>
    );
  }

  const deskEvents = {
    onDragEnter: (e) => { e.preventDefault(); dragCountRef.current++; setDrag(true); },
    onDragOver: (e) => { e.preventDefault(); },
    onDragLeave: (e) => {
      dragCountRef.current--;
      if (dragCountRef.current <= 0) { dragCountRef.current = 0; setDrag(false); }
    },
    onDrop: (e) => {
      e.preventDefault();
      dragCountRef.current = 0;
      setDrag(false);
      loadFile(e.dataTransfer.files[0]);
    },
  };

  return (
    <section id="review">
      {stamp > 0 && !REDUCED && createPortal(
        // portalled to <body> so a skewed/transformed <main> can never trap it
        <div className="rq-stamp" key={stamp} role="status" aria-live="polite">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} style={{ '--a': `${(i * 360) / 14}deg`, '--d': `${0.75 + (i % 4) * 0.14}s` }} aria-hidden="true" />
          ))}
          <span className="rq-stamp-ring" aria-hidden="true">
            <svg viewBox="0 0 48 48"><path pathLength="36" d="M11 25l9 9 17-19" /></svg>
          </span>
          <span className="rq-stamp-copy">
            <b>Reviewed locally</b>
            <small>{`${result ? result.issues.length : 0} findings · source stayed on device`}</small>
          </span>
        </div>,
        document.body
      )}
      {dropHint && (
        <div className="drop-hint" aria-hidden="true">Drop to review locally</div>
      )}
      <div className="wrap">
        <h2 className="t">
          Review code{' '}
          <span className="ann u-line">
            locally.
            <svg viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden="true">
              <path pathLength="1" d="M4 16C70 10 170 19 296 11" />
            </svg>
          </span>
        </h2>
        <p className="sub">
          Paste code or drop a supported file. Local pattern coverage varies by language; Redquill does not
          compile or run your project. Limit: 40,000 characters or 10,000 lines.
        </p>
        <div className={'desk' + (busy ? ' busy' : '') + (drag ? ' drag' : '')} id="desk" ref={deskRef} {...deskEvents}>
          <div className="bar">
            <select id="lang" aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value)}>
              {LANG_OPTIONS.map((o) => <option key={o}>{o}</option>)}
            </select>
            <label className="btn ghost sm" htmlFor="file" style={{ cursor: 'pointer' }}>Upload a file</label>
            <input id="file" ref={fileRef} type="file" hidden accept=".js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.h,.go,.php,.sql,.rb,.rs,.cs,.sh,.md,.txt" onChange={(e) => loadFile(e.target.files[0])} />
            <label className="btn ghost sm" htmlFor="folder" style={{ cursor: 'pointer' }}>Folder</label>
            <input id="folder" ref={folderRef} type="file" hidden webkitdirectory="" directory="" multiple onChange={(e) => loadFolder(e.target.files)} />
            <button className="btn ghost sm" id="demo" type="button" onClick={demo}>Load sample code</button>
            <div className="quick-samples" role="group" aria-label="Quick language samples">
              {Object.keys(QUICK_SAMPLES).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    readIdRef.current++;
                    if (fileRef.current) fileRef.current.value = '';
                    setCode(QUICK_SAMPLES[k].code);
                    setLang(k);
                    extRef.current = QUICK_SAMPLES[k].ext;
                    setMsg(`${k} sample loaded locally. Press Annotate.`);
                  }}
                >
                  {k === 'JavaScript' ? 'JS' : k}
                </button>
              ))}
            </div>
            <button className="btn ghost sm" id="clr" type="button" onClick={clear}>Clear</button>
            <button className={'btn sm' + (rulesOpen ? ' on' : ' ghost')} type="button" onClick={() => setRulesOpen((v) => !v)}>
              Rules ({RedquillReview.ruleCount + customRules.length})
            </button>
            <button className={'btn sm' + (liveScan ? ' on' : ' ghost')} type="button" onClick={() => setLiveScan((v) => !v)} aria-pressed={liveScan}>
              {liveScan ? 'Live: ON' : 'Live scan'}
            </button>
            {history.length > 0 && (
              <button className={'btn sm' + (historyOpen ? ' on' : ' ghost')} type="button" onClick={() => setHistoryOpen((v) => !v)}>
                History ({history.length})
              </button>
            )}
            <span className="sp" />
            <button className="btn" id="go" type="button" disabled={busy} onClick={runReview}>
              {busy ? 'Annotating…' : 'Annotate this code'}
            </button>
          </div>
          {folderFiles.length > 0 && (
            <div className="folder-strip" role="group" aria-label="Scanned folder files">
              {folderFiles.map((f) => (
                <button
                  key={f.name}
                  type="button"
                  className="folder-file"
                  onClick={() => {
                    readIdRef.current++;
                    setCode(f.code);
                    setLang(f.lang);
                    extRef.current = f.ext;
                    setMsg(`Loaded ${f.name} (${f.count} findings). Press Annotate.`);
                  }}
                >
                  <span>{f.name.split('/').pop()}</span>
                  <b>{f.count}</b>
                </button>
              ))}
              <div className="folder-actions">
                <button type="button" className="btn sm ghost" onClick={() => dlfile('redquill-folder.sarif', combinedSarif(folderFiles))}>Folder SARIF</button>
                <button type="button" className="btn sm ghost" onClick={() => dlfile('redquill-folder.md', combinedMarkdown(folderFiles))}>Folder report .md</button>
              </div>
            </div>
          )}
          {rulesOpen && (
            <div className="rules-drawer" role="region" aria-label="Local rule settings">
              <form className="rules-form" onSubmit={addCustomRule}>
                <input
                  type="text"
                  placeholder="Rule title (e.g. No console.log)"
                  value={ruleTitle}
                  onChange={(e) => setRuleTitle(e.target.value)}
                />
                <input
                  type="text"
                  placeholder="Regex pattern (e.g. console\\.log)"
                  value={rulePattern}
                  onChange={(e) => setRulePattern(e.target.value)}
                />
                <select aria-label="Custom rule severity" value={ruleSev} onChange={(e) => setRuleSev(e.target.value)}>
                  <option value="critical">critical</option>
                  <option value="high">high</option>
                  <option value="medium">medium</option>
                  <option value="low">low</option>
                </select>
                <button type="submit" className="btn sm">Add rule</button>
              </form>
              <div className="rules-list">
                {['TODO marker', 'SELECT *', 'Loose equality'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={'rule-chip' + (mutedTitles.includes(t) ? ' muted' : '')}
                    onClick={() => toggleMuteTitle(t)}
                  >
                    {mutedTitles.includes(t) ? 'Muted: ' : 'Active: '}{t}
                  </button>
                ))}
                {customRules.map((cr, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="rule-chip"
                    onClick={() => removeCustomRule(idx)}
                    title="Click to remove custom rule"
                  >
                    {cr.severity} · {cr.title} ×
                  </button>
                ))}
              </div>
            </div>
          )}
          {historyOpen && history.length > 0 && (
            <div className="folder-strip" role="group" aria-label="Local review history">
              {history.map((h, i) => (
                <button
                  key={i}
                  type="button"
                  className="folder-file"
                  onClick={() => {
                    readIdRef.current++;
                    setCode(h.code);
                    setLang(h.lang);
                    setMsg(`Restored ${h.lang} session (${h.ts}).`);
                  }}
                >
                  <span>{h.lang} · {h.ts}</span>
                  <b>{h.count}</b>
                </button>
              ))}
            </div>
          )}
          <div className="ta">
            <label className="sr-only" htmlFor="code">Code to review</label>
            <div className="gutter" ref={gutRef} aria-hidden="true">
              {Array.from({ length: Math.max(1, Math.min(linesCount, 800)) }, (_, i) => {
                const iss = annotated?.by[i + 1];
                return (
                  <span key={i} className={iss ? `g-hit sev-${iss.severity}` : undefined}>
                    {i + 1}
                  </span>
                );
              })}
              {linesCount > 800 && <span>…</span>}
            </div>
            <textarea
              id="code"
              ref={taRef}
              data-lenis-prevent
              spellCheck={false}
              wrap="off"
              aria-keyshortcuts="Control+Enter"
              placeholder="Paste code here or drop a file…"
              value={code}
              onChange={(e) => { readIdRef.current++; extRef.current = 'txt'; setCode(e.target.value); }}
              onScroll={(e) => {
                if (gutRef.current) gutRef.current.scrollTop = e.currentTarget.scrollTop;
                syncNearTick();
              }}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runReview(); }
              }}
            />
            {result && sorted.length > 0 && (
              <div className="ta-minimap" aria-label="Issue line minimap">
                {sorted.filter((i) => i.line).map((iss, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`mm-tick sev-${iss.severity}`} data-line={iss.line}
                    style={{ top: `${Math.min(96, Math.max(2, ((iss.line - 1) / Math.max(1, linesCount - 1)) * 100))}%` }}
                    title={`Line ${iss.line} · ${iss.severity}: ${iss.title}`}
                    aria-label={`Jump to line ${iss.line}: ${iss.title}`}
                    onClick={() => jumpTo(iss)}
                  />
                ))}
              </div>
            )}
            <div className="scan" aria-hidden="true" />
          </div>
          <div className="desk-status">
            <div id="msg" role="status">{msg}</div>
            {result?.language && <span className="lang-pill">{result.language}</span>}
            <span className={'cnt' + (over ? ' over' : '')}>{cntText}</span>
            <span className="hint"><kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Enter</kbd> to annotate · <kbd>/</kbd> to focus</span>
          </div>
        </div>
        <div id="out" ref={outRef}>
          {result ? (
            <>
              {topBlock}
              {issuesBlock}
              {pagesBlock}
            </>
          ) : (
            <div className="desk-empty" aria-hidden="true">
              <LottieMark className="lottie-scribble" />
              <span className="desk-empty-hand">the margin is blank</span>
              <p>Paste code, drop a file, or load the sample — then annotate. Findings appear here as notes in the margin, each with a severity, a reason and a next step.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
