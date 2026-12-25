const assert = require('node:assert/strict');
const { existsSync, readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const test = require('node:test');
const review = require('../review-engine.js');

const root = path.resolve(__dirname, '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
const html = read('index.html');
const pkg = JSON.parse(read('package.json'));

function srcFiles() {
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(jsx?|css)$/.test(entry.name)) out.push(readFileSync(full, 'utf8'));
    }
  };
  walk(path.join(root, 'src'));
  return out.join('\n');
}

test('the app is a Vite + React Three Fiber build with the motion stack', () => {
  assert.equal(pkg.scripts.build, 'vite build');
  assert.equal(pkg.scripts.dev, 'vite --port 4173 --host 127.0.0.1');
  for (const dep of ['react', 'react-dom', 'three', '@react-three/fiber', '@react-three/drei', 'gsap', 'lenis']) {
    assert.ok(pkg.dependencies[dep], 'missing dependency ' + dep);
  }
  assert.ok(pkg.devDependencies.vite && pkg.devDependencies['@vitejs/plugin-react']);
  assert.match(read('vite.config.js'), /base:\s*'\.\/'/);
  assert.match(read('src/App.jsx'), /<Canvas[\s\S]*?WorldScene/);
  assert.match(read('src/hooks/useMotion.js'), /registerPlugin\(ScrollTrigger\)/);
  assert.match(read('src/hooks/useMotion.js'), /new Lenis\(/);
  assert.match(read('src/three/WorldScene.jsx'), /makeCardTexture/);
  assert.match(read('src/three/GateScene.jsx'), /Sparkles/);
  assert.match(read('src/three/GateScene.jsx'), /Float/);
});

test('the page makes no remote or review API request', () => {
  assert.doesNotMatch(html, /<(?:script|link)[^>]+(?:src|href)=["']https?:\/\//i);
  const src = srcFiles();
  assert.doesNotMatch(src, /fonts\.googleapis|fonts\.gstatic|api\/review|window\.claude|claude\.use/);
  assert.doesNotMatch(src, /\bfetch\s*\(/);
  assert.match(read('public/_headers'), /connect-src 'self'/);
});

test('offline cache contains only local app assets and excludes source entries', () => {
  const worker = read('public/sw.js');
  assert.match(worker, /request\.method !== 'GET'/);
  assert.match(worker, /new URL\(path, self\.registration\.scope\)/);
  assert.match(worker, /const CACHE = 'redquill-static-v37'/);
  // v4.5.4: Explore 3D rooms strip scrapped entirely (component, render, CSS)
  assert.doesNotMatch(read('src/App.jsx') + read('src/components/Sections.jsx') + read('src/index.css'), /ExploreStrip|explore-card|explore-strip/);
  // v4.5.1: header page-nav pill and ⌘K button removed (pages remain
  // reachable via hash routes and the Ctrl+K keyboard palette)
  assert.doesNotMatch(read('src/components/Sections.jsx'), /page-nav|cmd-trigger/);
  // v4.5.2: fresh loads always land on Desk (stale #lab hashes can't strand
  // the main site); subpages get a visible way back
  assert.doesNotMatch(read('src/App.jsx'), /function initialPage/);
  assert.doesNotMatch(read('src/App.jsx'), /page-back|initialHash|PAGE_HASHES/);
  // v4.5.5: Atlas/Craft/Lab pages removed entirely; single-page desk app
  assert.doesNotMatch(read('src/App.jsx'), /page !== 'desk' \? 'never'/);
  assert.doesNotMatch(read('src/App.jsx'), /opacity: page === 'desk'/);
  assert.match(worker, /cache\.put\(page, response\.clone\(\)\)/);
  assert.match(worker, /caches\.match\(request\)/);
  assert.doesNotMatch(worker, /https?:\/\//);
  assert.doesNotMatch(worker, /api\/review/);
});

test('file imports stay local, can be retried, and cannot overwrite newer edits', () => {
  const desk = srcFiles();
  assert.match(desk, /readIdRef\.current\+\+/);
  assert.match(desk, /readId !== readIdRef\.current\) return/);
  assert.match(desk, /readAsText\(f\)/);
  assert.match(desk, /source\.includes\('\\u0000'\)/);
});

test('deployment is Cloudflare Pages only, with no server functions or API keys', () => {
  assert.ok(!existsSync(path.join(root, 'netlify.toml')), 'netlify.toml removed');
  assert.ok(!existsSync(path.join(root, 'vercel.json')), 'vercel.json removed');
  const wrangler = read('wrangler.toml');
  assert.match(wrangler, /name = "redquill"/);
  assert.match(wrangler, /pages_build_output_dir = "dist"/);
  assert.doesNotMatch(wrangler, /ANTHROPIC_API_KEY|api\/review/i);
  const headers = read('public/_headers');
  assert.match(headers, /Content-Security-Policy:/);
  assert.match(headers, /Cache-Control: public, max-age=31536000, immutable/);
  const deploy = read('.github/workflows/deploy.yml');
  assert.match(deploy, /wrangler-action/);
  assert.match(deploy, /pages deploy dist --project-name=redquill/);
  assert.match(pkg.scripts.deploy, /wrangler pages deploy dist/);
  assert.ok(pkg.devDependencies.wrangler, 'wrangler devDependency present');
});

test('Redquill is installable with PNG icons and its own browser install flow', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.ok(manifest.icons.some((icon) => icon.sizes === '192x192'));
  assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose.includes('maskable')));
  for (const size of [180, 192, 512]) {
    const file = path.join(root, 'public', 'icons', `icon-${size}.png`);
    const data = readFileSync(file);
    assert.equal(data.readUInt32BE(16), size);
    assert.equal(data.readUInt32BE(20), size);
  }
  assert.match(html, /rel="apple-touch-icon" href="\.\/icons\/icon-180\.png"/);
  assert.match(read('src/components/Sections.jsx'), /id="install-app"/);
  assert.match(read('src/App.jsx'), /id="install-help"/);
  assert.match(read('src/App.jsx'), /beforeinstallprompt/);
  assert.match(read('src/App.jsx'), /Add to Home Screen/);
});

test('the production build emits a complete, self-contained static site', () => {
  execFileSync(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build'], { cwd: root, stdio: 'pipe' });
  for (const file of ['index.html', 'sw.js', 'manifest.webmanifest', 'icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png']) {
    assert.ok(existsSync(path.join(root, 'dist', file)), `dist/${file} is deployable`);
  }
  const distHtml = read('dist/index.html');
  assert.match(distHtml, /assets\/index-[^"]+\.js/);
  assert.match(distHtml, /assets\/index-[^"]+\.css/);
  assert.doesNotMatch(distHtml, /src="\/src\/main\.jsx"/);
});

test('reduced motion keeps the story readable and stills the 3D', () => {
  assert.match(read('src/store.js'), /prefers-reduced-motion: reduce/);
  assert.match(read('src/App.jsx'), /frameloop=\{REDUCED \? 'demand' : 'always'\}/);
  assert.match(read('src/index.css'), /prefers-reduced-motion:reduce\)\{[\s\S]*?\.story\.is-pinned \.story-step\{position:relative[\s\S]*?visibility:visible!important/);
  assert.match(read('src/components/Cursor.jsx'), /if \(REDUCED\) return null/);
});

test('the signature reference layer is present: splash, badges, HUD, manifesto, wordmark', () => {
  const sections = read('src/components/Sections.jsx');
  assert.match(sections, /className="hud"/);
  assert.match(sections, /SpinBadge/);
  assert.match(sections, /className="manifesto"/);
  assert.match(sections, /className="wordmark-strip"/);
  assert.match(sections, /story-ghost/);
  assert.match(read('src/components/Gate.jsx'), /rq-splash/);
  assert.match(read('src/hooks/useMotion.js'), /'\.mw'/);
  assert.match(read('src/index.css'), /scanlines|repeating-linear-gradient\(to bottom,transparent 0 3px/);
});

test('a single cinematic theme: no light mode, no theme toggle, monumental hero', () => {
  assert.doesNotMatch(html, /rq-theme|data-theme/);
  const src = srcFiles();
  assert.doesNotMatch(src, /data-theme|toggleTheme|paper-light/);
  assert.match(src, /--pink:/);
  const sections = read('src/components/Sections.jsx');
  assert.match(sections, /mega-word/);
  assert.match(sections, /mega-disc/);
  assert.match(sections, /sticker/);
  assert.match(sections, /hero-bar/);
  assert.match(read('src/three/QuillScene.jsx'), /Sparkles/);
  assert.match(read('src/three/WorldScene.jsx'), /CAM_POS/);
  assert.match(read('src/three/WorldScene.jsx'), /makeCardTexture/);
  assert.match(read('src/three/textures.js'), /makeCardTexture/);
  assert.doesNotMatch(read('src/three/textures.js'), /makePageTexture/);
  assert.ok(!existsSync(path.join(root, 'src/three/PaperScene.jsx')), 'paper tunnel removed');
  assert.ok(!existsSync(path.join(root, 'src/three/HeroScene.jsx')), 'hero scene absorbed into world');
  assert.match(read('src/components/Sections.jsx'), /marks dissolving/);
  assert.match(read('src/main.jsx'), /@fontsource\/inter/);
  assert.match(read('src/App.jsx'), /aurora/);
  assert.match(read('src/App.jsx'), /contours/);
  assert.match(read('src/three/WorldScene.jsx'), /Environment/);
  assert.match(read('src/three/WorldScene.jsx'), /<Grid/);
  assert.match(read('src/three/WorldScene.jsx'), /Bloom/);
  assert.match(read('src/three/WorldScene.jsx'), /splineVec/);
  assert.match(read('src/components/Sections.jsx'), /className="signature"/);
  assert.match(read('src/hooks/useMotion.js'), /skewY/);
  assert.ok(existsSync(path.join(root, 'public/hdrs/art_studio_1k.hdr')), 'HDRI bundled');
  assert.ok(existsSync(path.join(root, 'public/models/quill.glb')), 'GLB quill bundled');
  const glbHead = readFileSync(path.join(root, 'public/models/quill.glb')).subarray(0, 4).toString('ascii');
  assert.equal(glbHead, 'glTF');
  assert.match(read('src/three/QuillScene.jsx'), /useGLTF/);
  assert.match(read('src/three/GateScene.jsx'), /useGLTF/);
  assert.doesNotMatch(read('src/three/GateScene.jsx'), /GRAD_FRAG/);
  assert.ok(existsSync(path.join(root, 'src/assets/lottie/scribble.json')), 'lottie animation present');
  assert.match(read('src/index.css'), /liquid glass/);
  assert.match(read('src/index.css'), /tone-light/);
  assert.match(read('src/index.css'), /act-light/);
  assert.match(read('src/three/WorldScene.jsx'), /LIGHT_K/);
  assert.match(read('src/three/WorldScene.jsx'), /makeCardTexture/);
  assert.match(read('src/three/WorldScene.jsx'), /SphereGeometry/);
  assert.doesNotMatch(read('src/three/textures.js'), /DISC_FRAG/);
  assert.match(read('src/index.css'), /--red:#ff3d00/);
  assert.ok(!existsSync(path.join(root, 'docs')), 'internal design docs removed');
  assert.match(read('src/components/ErrorBoundary.jsx'), /getDerivedStateFromError/);
  assert.match(read('src/App.jsx'), /<ErrorBoundary>/);
  assert.match(read('src/index.css'), /--dur-micro/);
  assert.match(read('src/index.css'), /--bg:#0c0c0b/);
  assert.match(read('src/three/WorldScene.jsx'), /#f4f1ea/);
  assert.match(read('src/three/WorldScene.jsx'), /aP1/);
  assert.match(read('src/three/WorldScene.jsx'), /intersectObjects/);
  assert.match(read('src/review/ReviewDesk.jsx'), /burstSeq/);
  assert.match(read('src/components/Sections.jsx'), /id="track"/);
  assert.match(read('src/index.css'), /--ca/);
});

test('the opening gate is an accessible progressbar that hands over to the hero', () => {
  const gate = read('src/components/Gate.jsx');
  assert.match(gate, /role="progressbar"/);
  assert.match(gate, /aria-valuenow=\{pct\}/);
  assert.match(gate, /motion\.gateProgress = p/);
  assert.match(read('src/App.jsx'), /<Gate onEntered=\{onEntered\} \/>/);
  assert.doesNotMatch(gate, /Open Redquill|onClick=\{enter\}/);
  assert.match(gate, /setTimeout\(enter/);
});

test('the reviewer keeps its finding model: count ring, severity profile, tabs', () => {
  const desk = read('src/review/ReviewDesk.jsx');
  assert.match(desk, /RedquillReview\.review\(code, lang\)/);
  assert.match(desk, /finding-count/);
  assert.match(desk, /Finding distribution/);
  assert.match(desk, /Areas of attention/);
  assert.match(desk, /Suggested edits/);
  assert.match(desk, /known match/);
  assert.doesNotMatch(desk, /Safe edits|r\.score|pattern score/);
  assert.equal(review.ruleCount, 70);
});

test('the review runs in a Web Worker with a synchronous fallback and exports folder reports', () => {
  const desk = read('src/review/ReviewDesk.jsx');
  assert.ok(existsSync(path.join(root, 'src/review/review.worker.js')), 'missing review worker');
  assert.match(read('src/review/review.worker.js'), /onmessage/);
  assert.match(read('src/review/review.worker.js'), /engine\.js/);
  assert.match(desk, /new Worker\(new URL\('\.\/review\.worker\.js'/);
  assert.match(desk, /syncFallback/);
  assert.match(desk, /const reviewAsync = useCallback/);
  assert.match(desk, /result: res/);
  assert.match(desk, /const combinedSarif = /);
  assert.match(desk, /const combinedMarkdown = /);
  assert.match(desk, /Folder SARIF/);
  assert.match(desk, /Folder report \.md/);
});

test('the app identity is Redquill in its metadata and reviewer engine', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest'));
  assert.match(html, /<title>Redquill — your code, annotated<\/title>/);
  assert.match(html, /name="author" content="Akshat Verma"/);
  assert.match(read('src/components/Sections.jsx'), /className="creator-name">Akshat Verma<\/strong>/);
  assert.match(read('src/components/Sections.jsx'), /Created by <strong>Akshat Verma<\/strong>/);
  assert.doesNotMatch(html + srcFiles(), /Marginalia|VIBE CODED/i);
  assert.equal(manifest.name, 'Redquill — your code, annotated');
  assert.equal(manifest.short_name, 'Redquill');
  assert.equal(pkg.name, '@i-akshat/redquill');
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.equal(JSON.parse(read('package-lock.json')).version, pkg.version);
  assert.match(read('review-engine.js'), /root\.RedquillReview = api/);
  assert.match(read('public/icon.svg'), />R<\/text>/);
});

test('the v3.8 cinematic layer ships: dispersion shells, drag orbit, context cursor, gliding pills, split diff, stamp', () => {
  const world = read('src/three/WorldScene.jsx');
  assert.match(world, /SHELL_VERT/);
  assert.match(world, /SHELL_FRAG/);
  assert.match(world, /NormalBlending/);
  assert.match(world, /dragYaw/);
  assert.match(world, /rq-drag/);
  assert.match(world, /document\.body\.classList\.contains\('act-light'\)/);
  assert.match(world, /motion\.deskFade/);
  const cursor = read('src/components/Cursor.jsx');
  assert.match(cursor, /click 3d/);
  assert.match(cursor, /q-tag/);
  assert.match(cursor, /drag · orbit/);
  assert.ok(existsSync(path.join(root, 'src/components/Glide.jsx')), 'Glide indicator present');
  assert.match(read('src/review/ReviewDesk.jsx'), /<Glide containerRef=\{filterRef\}/);
  assert.match(read('src/review/ReviewDesk.jsx'), /<Glide containerRef=\{tabGroupRef\}/);
  const desk = read('src/review/ReviewDesk.jsx');
  assert.match(desk, /splitRows/);
  assert.match(desk, /Unified/);
  assert.match(desk, /Split/);
  assert.match(desk, /createPortal/);
  assert.match(desk, /rq-stamp/);
  assert.match(desk, /style\.width <= 700|innerWidth <= 700/);
  const motionSrc = read('src/hooks/useMotion.js');
  assert.match(motionSrc, /quickTo\(el, 'x'/);
  assert.match(motionSrc, /ScrollTrigger\.addEventListener\('refresh', measureZones\)/);
  assert.doesNotMatch(motionSrc, /gsap\.to\(gl, \{ opacity: 0\.14/);
  const css = read('src/index.css');
  assert.match(css, /\.glide\.pill/);
  assert.match(css, /\.code-split/);
  assert.match(css, /\.rq-stamp\{/);
  assert.match(css, /#q \.q-tag/);
  assert.match(css, /\.mq-wrap\{overflow-x:clip/);
  assert.match(read('src/components/Sections.jsx'), /data-act/);
  assert.match(read('src/components/Sections.jsx'), /requestAnimationFrame\(update\)/);
  // glitch guards: pointer magnetism, scroll/intro parallax, and CSS hover
  // each own a separate span; reduced motion still tracks the tonal act
  const sectionsSrc = read('src/components/Sections.jsx');
  assert.match(sectionsSrc, /mega-ch-in/);
  assert.match(sectionsSrc, /mega-ch-face/);
  assert.match(sectionsSrc, /Math\.round\(last\.x\)/);
  assert.match(motionSrc, /querySelectorAll\('\.mega-ch-in'\)/);
  assert.match(world, /MutationObserver/);
  assert.match(world, /if \(REDUCED\) s\.lightCur = lightTarget/);
  assert.doesNotMatch(css, /\.mega-ch\{[^}]*transition:transform/);
  assert.match(css, /\.mega-ch-in\{/);
  assert.match(css, /\.mega-ch-face\{/);
  assert.match(css, /\.mega-ch-in\{[^}]*pointer-events:none/);
  assert.match(sectionsSrc, /hero-hint/);
  // v3.9 guards: the gate curtain lifts with the imported gsap (never a
  // window global), the 3D gate scene is wired under it, the reduced-motion
  // branch cleans up its listeners, and the backdrop shader streaks scroll
  const gateSrc = read('src/components/Gate.jsx');
  assert.doesNotMatch(gateSrc, /window\.gsap/);
  assert.match(gateSrc, /import\('\.\.\/three\/GateScene'\)/);
  assert.match(gateSrc, /rq-gate-scene/);
  assert.match(motionSrc, /window\.removeEventListener\('scroll', setAct\)/);
  assert.doesNotMatch(motionSrc, /const skewEls = [^\n]*credit-banner/);
  assert.match(world, /scroll streaks/);
  assert.match(world, /const env = REDUCED \? \(lightTarget \? 0\.3 : 0\.12\)/);
  assert.match(html, /og:image/);
  // v3.9.1 glitch guards: gate camera only pushes in gently and the stage
  // fades before unmount; CSS pulses run on compositor properties only;
  // the world render loop allocates no colors per frame
  const gateSceneSrc = read('src/three/GateScene.jsx');
  assert.match(gateSceneSrc, /smallW \? 12 : 9\.4, smallW \? 10\.4 : 8\.0/);
  assert.match(gateSrc, /autoAlpha: 0/);
  assert.match(css, /@keyframes floaty\{from\{translate:0 0\}/);
  assert.match(css, /@keyframes discPulse\{0%,100%\{scale:1\}/);
  assert.doesNotMatch(world, /lerpColors\(new THREE\.Color/);
  assert.doesNotMatch(world, /\.lerp\(new THREE\.Color/);
  assert.match(world, /smoothstep\(0\.6, 0\.95, streak\) \* 0\.10/);
  // v3.9.2 cursor-path guards: parallax rides quickTo (no per-event tween
  // churn), pointer handlers coalesce into one rAF write, and the cursor
  // loop is the single writer for its open/drag modes
  assert.match(motionSrc, /quickTo\(subEl, 'x'/);
  assert.match(motionSrc, /quickTo\(discEl, 'x'/);
  assert.doesNotMatch(motionSrc, /overwrite: 'auto'/);
  assert.match(motionSrc, /pending\.set\(el, fn\)/);
  const cursorSrc = read('src/components/Cursor.jsx');
  assert.match(cursorSrc, /single writer for open\/drag/);
  assert.match(world, /coalesce to the latest event/);
  // v3.9.3: rebuilt cursor (transform-only outer, size set on target change,
  // frame-rate-independent damping) and the compositing load cuts
  assert.match(cursorSrc, /q-box/);
  assert.match(cursorSrc, /1 - Math\.exp\(-22 \* dt\)/);
  assert.doesNotMatch(cursorSrc, /q\.style\.width/);
  assert.doesNotMatch(css, /\.card\{[^}]*backdrop-filter/);
  assert.doesNotMatch(css, /\.desk\{[^}]*backdrop-filter/);
  assert.doesNotMatch(css, /mix-blend-mode/);
  assert.match(world, /multisampling=\{2\}/);
  assert.match(read('src/App.jsx'), /small \? 1\.25 : 1\.5/);
  // v3.10 polish guards: scramble on every section kicker, gallery tilt,
  // desk-calm arc cards, dead postprocessing imports gone, social card meta
  assert.match(sectionsSrc, /<span className="kicker" data-scramble>sample findings<\/span>/);
  assert.match(sectionsSrc, /<span className="kicker" data-scramble>the index<\/span>/);
  assert.match(motionSrc, /--hry/);
  assert.match(css, /\.hcard\{[^}]*perspective\(900px\) rotateX\(var\(--hrx/);
  assert.match(world, /0\.4 \+ 0\.6 \* deskFade/);
  assert.doesNotMatch(read('src/three/QuillScene.jsx'), /EffectComposer/);
  assert.match(html, /twitter:card/);
  // v3.11 cinematography guards: domain-warped backdrop with horizon band,
  // handheld look offset with dt-based roll/FOV, vignette in both composers
  assert.match(world, /domain warp/);
  assert.match(world, /float horizon = exp/);
  assert.match(world, /_lookW\.set\(_look\.x \+ hx \* 0\.35/);
  assert.match(world, /<Vignette offset=\{0\.24\} darkness=\{0\.72\} \/>/);
  assert.match(read('src/three/GateScene.jsx'), /<Vignette offset=\{0\.3\} darkness=\{0\.8\} \/>/);
  assert.match(motionSrc, /\.paper\.spec-compare/);
  // v3.12 hero-depth guards: motes pigment-flip into light acts, the core
  // disc slowly rotates, nebula depth scales by act light, gradient slides
  assert.match(world, /uTint/);
  assert.match(world, /w\.shellMat, w\.moteMat/);
  assert.match(world, /w\.disc\.rotation\.y = t \* 0\.045/);
  assert.match(world, /1 - lightK \* 0\.55/);
  assert.match(css, /@keyframes gradSlide/);
  // v4.5.3: no background-clip:text on the transformed-letter wordmark flex
  // container (Chromium misaligns the clip from glyphs → faded/ghosted type)
  assert.doesNotMatch(css, /\.mega-word\{[^}]*background-clip:text/);
  assert.match(css, /\.hcard:active/);
  // v3.13 micro-enhancement guards (11 safe additions, no behavior removed)
  assert.match(cursorSrc, /pressTimer/);
  assert.match(css, /@keyframes qRing/);
  assert.match(css, /\.desk:focus-within/);
  assert.match(css, /@keyframes railPulse/);
  assert.match(css, /@keyframes busyPulse/);
  assert.match(css, /\.paper::after/);
  assert.match(css, /\.language-chip:active\{scale:\.94\}/);
  assert.match(motionSrc, /--hx/);
  assert.match(motionSrc, /mqHover/);
  assert.match(motionSrc, /clearProps: 'transform'/);
  assert.match(read('src/App.jsx'), /meta\[name="theme-color"\]/);
  assert.match(desk, /e\.key !== '\/'/);
  // v3.14 visual batch guards (21 additive enhancements, nothing removed)
  assert.match(css, /\.credit-banner:hover::after/);
  assert.match(css, /\.hero-chip:hover::after/);
  assert.match(css, /\.card:hover h2\{background-size:100% 2px\}/);
  assert.match(css, /\.hcard:hover \.hcard-g/);
  assert.match(css, /\.issue:hover h3\{color:var\(--c\)\}/);
  assert.match(css, /\.sl\.bad:hover \.hotspot-pin\{scale:1\.18\}/);
  assert.match(css, /\.mw\.em\{[^}]*text-shadow/);
  assert.match(css, /\.story-ghost\{[^}]*--m,0/);
  assert.match(css, /\.wordmark-strip:hover \.wordmark-track/);
  assert.match(css, /\.ft-note strong\{color:var\(--red\)\}/);
  assert.match(css, /\.spec-callout:hover\{outline-color/);
  assert.match(css, /\.logo:hover i\{color:var\(--ember\)\}/);
  assert.match(css, /#code\{caret-color:var\(--red\)\}/);
  assert.match(css, /\.chip:hover\{[^}]*translate:0 -2px/);
  assert.match(css, /@keyframes discSpin/);
  assert.match(motionSrc, /--bry/);
  assert.match(motionSrc, /'\.badge-hero', \{ rotate: 120/);
  // v3.15 maximum-safe batch guards
  assert.match(read('src/components/Gate.jsx'), /onPointerDown=\{skip\}/);
  assert.match(sectionsSrc, /aria-current/);
  assert.match(desk, /role="tablist"/);
  assert.match(desk, /aria-selected=\{tab === n\}/);
  assert.match(desk, /aria-pressed=\{filter === f\}/);
  assert.match(desk, /drop-hint/);
  assert.match(desk, /wrap="off"/);
  assert.match(css, /@media \(prefers-contrast:more\)/);
  assert.match(css, /scroll-margin-top:84px/);
  assert.match(css, /@keyframes targetPulse/);
  assert.match(world, /ChromaticAberration/);
  assert.match(world, /caRef\.current\.offset\.set/);
  assert.match(read('src/components/Sections.jsx'), /Copy link/);
  // v3.16 cards/footer fix guards: no horizontal entrance shove (overlap
  // source), focus-transparency model, narrow-safe tracks, footer actions row
  assert.doesNotMatch(motionSrc, /x: i % 2 \? 70 : -70/);
  assert.match(motionSrc, /card-focus/);
  assert.match(css, /\.cards\.card-focus \.card\{opacity:\.45\}/);
  assert.match(css, /minmax\(min\(270px,100%\),1fr\)/);
  assert.match(css, /\.ft-actions\{grid-column:2/);
  assert.match(read('src/components/Sections.jsx'), /ft-actions/);
  // v3.17 section-transition guards: feathered paper edges, act hysteresis,
  // gentler ground crossfade rate
  assert.match(css, /calc\(100% - 150px\)/);
  assert.match(motionSrc, /actLight/);
  assert.match(world, /Math\.exp\(-5\.5 \* dt\)/);
  // v3.18 transparency guards: glass credit banner, eased panel alphas,
  // desk/code surfaces intentionally stay near-solid for legibility
  assert.match(css, /rgba\(244,241,234,\.62\)/);
  assert.match(css, /\.credit-banner\{[^}]*backdrop-filter:blur\(5px\)/);
  assert.match(css, /\.card\{[^}]*panel\) 80%/);
  assert.match(css, /\.paper\{[^}]*panel\) 85%/);
  assert.match(css, /--bg\) 60%,transparent/);
  // v3.19 hero/choreography guards
  assert.match(motionSrc, /motion\.pulseSeq = \(motion\.pulseSeq \|\| 0\) \+ 1/);
  assert.match(motionSrc, /'\.hero-kicker', \{ opacity: 0/);
  assert.match(motionSrc, /--nx/);
  assert.match(css, /\.mega-disc::after/);
  assert.match(css, /\.card:hover::before/);
  assert.match(css, /@keyframes pinPop/);
  assert.match(css, /#review h2\.t,.index-title/);
  assert.match(world, /count=\{95\}/);
  // v3.20 black-flash guards: shaders pre-compiled in all three scenes,
  // canvas sized on the large viewport (no URL-bar realloc), tone-matched
  // canvas backdrop during any GPU stall, calmer shard belt
  assert.match(world, /gl\.compile\(scene, camera\)/);
  assert.doesNotMatch(world, /compileAsync/);
  assert.match(read('src/three/GateScene.jsx'), /gl\.compile\(scene, camera\)/);
  assert.match(read('src/three/QuillScene.jsx'), /gl\.compile\(scene, camera\)/);
  assert.match(css, /\.glwrap\{[^}]*100lvh/);
  assert.match(css, /body\.act-light \.glwrap\{background:#f4f1ea\}/);
  assert.match(world, /w\.belt\.mat\.opacity = 0\.5 \* env/);
  assert.ok(!existsSync(path.join(root, 'src/pages/AtlasPage.jsx')), 'AtlasPage removed');
  assert.ok(!existsSync(path.join(root, 'src/pages/CraftPage.jsx')), 'CraftPage removed');
  assert.ok(!existsSync(path.join(root, 'src/three/AtlasScene.jsx')), 'AtlasScene removed');
  assert.ok(!existsSync(path.join(root, 'src/three/CraftScene.jsx')), 'CraftScene removed');
  assert.ok(!existsSync(path.join(root, 'src/pages/LabPage.jsx')), 'LabPage removed');
  assert.ok(!existsSync(path.join(root, 'src/three/LabScene.jsx')), 'LabScene removed');
  // v4.5.6 finale choreography guards: arrival shockwave pulses, wordmark
  // click pulse, footer/index reveals, splash breathing, desk busy glow
  assert.match(motionSrc, /bottom 85%/);
  assert.match(motionSrc, /onWordDown/);
  assert.match(motionSrc, /'\.ft > \*'/);
  assert.match(motionSrc, /'\.index-note'/);
  assert.match(css, /@keyframes splashBreath/);
  assert.match(css, /@keyframes deskBusyGlow/);
  // v4.5.7 scroll-animation guards: rail progress fill, specimen parallax,
  // pulse feedback on picks/copies, credit badge + quill drift, hue progress
  assert.match(css, /\.alt-ticks::before/);
  assert.match(read('src/components/Sections.jsx'), /nav\.style\.setProperty\('--alt'/);
  assert.match(motionSrc, /'\.spt'/);
  assert.match(motionSrc, /'\.badge-credit'/);
  assert.match(motionSrc, /hue-rotate\(50deg\)/);
  assert.match(read('src/App.jsx'), /motion\.pulseSeq/);
  // v4.5.8 scene/choreography guards: wire sphere, desk FOV focus, backdrop
  // sparkle, story-meter fade, gate percentage readout
  assert.match(world, /SphereGeometry\(1\.92, 28, 18\)/);
  assert.match(world, /deskFade\) \* 2\.5/);
  assert.match(world, /float sparkle/);
  assert.match(motionSrc, /'\.story-meter'/);
  assert.match(css, /\.rq-splash-pct/);
  // v4.6.0 guards: heal-swell globe, desk camera push, ring heal emissive,
  // wordmark exit drift, credit heading parallax, minimap near-sync, knob pulse
  assert.match(world, /uSize\.value = 3\.2 \+ heal \* 0\.9/);
  assert.match(world, /1 - deskFade\) \* 0\.55/);
  assert.match(world, /ringMat\.emissiveIntensity = 0\.1 \+ heal \* 0\.35/);
  assert.match(motionSrc, /'\.mega-word', \{ yPercent: -12/);
  assert.match(motionSrc, /'\.credit-heading'/);
  assert.match(css, /\.mm-tick\.near/);
  assert.match(css, /@keyframes knobPulse/);
  assert.match(read('src/review/ReviewDesk.jsx'), /data-line=\{iss\.line\}/);
  assert.ok(existsSync(path.join(root, 'src/components/CommandPalette.jsx')), 'CommandPalette present');
});

test('version tags create a tested GitHub release and publish the static package', () => {
  const workflow = read('.github/workflows/release.yml');
  assert.match(workflow, /tags:\s*\['v\*'\]/);
  assert.match(workflow, /packages:\s*write/);
  assert.match(workflow, /npm test/);
  assert.match(workflow, /npm run build/);
  assert.match(workflow, /npm run package:release/);
  assert.match(workflow, /npm publish/);
  assert.match(workflow, /redquill-static\.zip/);
  assert.match(workflow, /softprops\/action-gh-release@v3/);
  assert.match(read('README.md'), /is public/);
  assert.match(read('README.md'), /still need a token/);
});
