const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const test = require('node:test');
const review = require('../review-engine.js');

const root = path.resolve(__dirname, '..');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');

test('every runtime dependency is bundled in the project', () => {
  for (const asset of [
    'vendor/gsap.min.js',
    'vendor/ScrollTrigger.min.js',
    'vendor/three.module.js',
    'vendor/three.core.js',
    'vendor/lenis.mjs',
    'review-engine.js',
    'img/paper-light.jpg',
    'img/paper-dark.jpg',
    'manifest.webmanifest',
    'sw.js'
  ]) assert.ok(existsSync(path.join(root, asset)), 'missing ' + asset);
  assert.match(html, /id="rule-count">\d+</);
  assert.equal(Number(html.match(/id="rule-count">(\d+)</)[1]), review.ruleCount);
});

test('the bundled motion stack drives the 3D scene and honors reduced motion', () => {
  assert.match(html, /import \* as THREE from "\.\/vendor\/three\.module\.js"/);
  assert.match(html, /import Lenis from "\.\/vendor\/lenis\.mjs"/);
  assert.match(html, /gsap\.registerPlugin\(ScrollTrigger\)/);
  assert.match(html, /lenis\.on\('scroll',ScrollTrigger\.update\)/);
  assert.match(html, /gsap\.ticker\.add\(t=>lenis\.raf\(t\*1000\)\)/);
  assert.match(html, /new THREE\.WebGLRenderer/);
  assert.match(html, /webglcontextlost/);
  assert.match(html, /ScrollTrigger\.create\(\{trigger:'#review'/);
  const license = readFileSync(path.join(root, 'THIRD-PARTY-LICENSES.md'), 'utf8');
  assert.match(license, /Three\.js \| 0\.187\.0/);
  assert.match(license, /GSAP and ScrollTrigger \| 3\.15\.1/);
  assert.match(license, /Lenis \| 1\.3\.30/);
});

test('the page makes no remote or review API request', () => {
  assert.doesNotMatch(html, /<(?:script|link)[^>]+(?:src|href)=["']https?:\/\//i);
  assert.doesNotMatch(html, /fonts\.googleapis|fonts\.gstatic|api\/review|window\.claude|claude\.use/);
  assert.doesNotMatch(html, /\bfetch\s*\(/);
  assert.match(readFileSync(path.join(root, 'netlify.toml'), 'utf8'), /connect-src 'self'/);
});

test('the in-page module has valid JavaScript syntax', () => {
  const module = html.match(/<script type="module">([\s\S]*?)<\/script>/);
  assert.ok(module, 'main module script is present');
  const result = spawnSync(process.execPath, ['--check', '--input-type=module'], {
    input: module[1],
    encoding: 'utf8'
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test('offline cache contains only local app assets and excludes source entries', () => {
  const worker = readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.match(worker, /request\.method !== 'GET'/);
  assert.match(worker, /new URL\(path, self\.registration\.scope\)/);
  assert.match(worker, /const CACHE = 'redquill-static-v8'/);
  assert.match(worker, /await cache\.put\(page, response\.clone\(\)\)/);
  assert.match(worker, /return \(await caches\.match\(page\)\) \|\| new Response/);
  assert.doesNotMatch(worker, /https?:\/\//);
  assert.doesNotMatch(worker, /api\/review/);
});

test('file imports stay local, can be retried, and cannot overwrite newer edits', () => {
  const start = html.indexOf("const ta=$('#code')");
  const end = html.indexOf("$('#up').onclick", start);
  assert.ok(start >= 0 && end > start, 'file import handlers are present');
  const importCode = html.slice(start, end);
  assert.match(importCode, /fileInput\.value=''/);
  assert.match(importCode, /const readId=\+\+fileReadId/);
  assert.match(importCode, /if\(readId!==fileReadId\)return/);
  assert.match(importCode, /if\(readId===fileReadId\)/);
  assert.match(importCode, /sourceExtension=ext;ta\.value=source/);
  assert.match(importCode, /ta\.addEventListener\('input',\(\)=>\{fileReadId\+\+/);
  assert.doesNotMatch(importCode, /sourceExtension=ext[^\n]*readAsText/);
});

test('deployment config has no serverless functions or API key setup', () => {
  const config = readFileSync(path.join(root, 'netlify.toml'), 'utf8');
  assert.doesNotMatch(config, /functions|ANTHROPIC_API_KEY|api\/review/i);
  assert.match(config, /command = "npm run build"/);
  assert.match(config, /publish = "dist"/);
  const vercel = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  assert.equal(vercel.buildCommand, 'npm run build');
  assert.equal(vercel.outputDirectory, 'dist');
});

test('Redquill is installable with PNG icons and its own browser install flow', () => {
  const manifest = JSON.parse(readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.ok(manifest.icons.some(icon => icon.sizes === '192x192'));
  assert.ok(manifest.icons.some(icon => icon.sizes === '512x512' && icon.purpose.includes('maskable')));
  for (const size of [180, 192, 512]) {
    const file=path.join(root, 'icons', `icon-${size}.png`), data=readFileSync(file);
    assert.equal(data.readUInt32BE(16),size);assert.equal(data.readUInt32BE(20),size);
  }
  assert.match(html, /rel="apple-touch-icon" href="\.\/icons\/icon-180\.png"/);
  assert.match(html, /id="install-app"/);
  assert.match(html, /id="install-help"/);
  assert.match(html, /beforeinstallprompt/);
  assert.match(html, /Add to Home Screen/);
});

test('cross-platform deployment build includes the PWA shell and icons', () => {
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.build, 'node scripts/build.js');
  execFileSync(process.execPath, ['scripts/build.js'], { cwd: root, stdio: 'pipe' });
  for (const file of ['index.html', 'manifest.webmanifest', 'sw.js', 'review-engine.js', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'vendor/three.module.js', 'assets/fonts']) {
    assert.ok(existsSync(path.join(root, 'dist', file)), `dist/${file} is deployable`);
  }
});

test('Linux-compatible build emits a complete, self-contained static site', () => {
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.build, 'node scripts/build.js');
  execFileSync(process.execPath, ['scripts/build.js'], { cwd: root, stdio: 'pipe' });
  for (const file of ['index.html', 'review-engine.js', 'sw.js', 'manifest.webmanifest', 'icon.svg', 'vendor/three.module.js', 'vendor/lenis.mjs', 'assets/fonts']) {
    assert.ok(existsSync(path.join(root, 'dist', file)), `dist/${file} is deployable`);
  }
});

test('the editorial sequence is restored without reviving a duplicate reviewer section', () => {
  assert.match(html, /class="spec"/);
  assert.match(html, /id="specimen"/);
  assert.equal((html.match(/<section id="review">/g) || []).length, 1);
  assert.match(html, /class="cards"/);
  assert.match(html, /class="language-index"/);
  assert.match(html, /id="language-chips"/);
  assert.match(html, /id="language-count"/);
  assert.match(html, /\$\('#language-count'\)\.textContent=chips\.childElementCount/);
  assert.match(html, /class="story" id="story"/);
  assert.equal((html.match(/class="story-step"/g) || []).length, 3);
  assert.match(html, /The margin follows the thought\./);
  assert.match(html, /The observations are yours to weigh/);
  assert.match(html, /class="credit-banner"/);
  assert.match(html, /id="mq"/);
  assert.doesNotMatch(html, /class="promo-banner"|Your next good catch|Hundreds of lines\. A few of them will hurt you/);
  assert.match(html, /\.to\(U\.m,\{value:1,duration:\.34,ease:'none'\},\.3\)/);
  assert.match(html, /gsap\.utils\.toArray\('\.card'\)/);
  assert.match(html, /trigger:story,start:'top top',end:'bottom bottom',scrub:\.65/);
  assert.match(html, /\[\.\.\.choices\.options\]\.filter\(option=>option\.value&&option\.value!=='Auto-detect'\)/);
  assert.match(html, /choices\.value=option\.value/);
  assert.match(html, /Three\.js<\/span><span><small>Scroll choreography<\/small>GSAP ScrollTrigger/);
  assert.match(html, /known matches/);
  assert.match(html, /mark=h\('div','finding-count'\)/);
  assert.doesNotMatch(html, /id="arc"|strokeDashoffset:402|class="ring"/);
  assert.match(html, /const LEVELS=\['critical','high','medium','low'\]/);
  assert.match(html, /Finding distribution: no known patterns matched/);
  assert.match(html, /chart\.setAttribute\('role','img'\)/);
  assert.match(html, /aria-valuemax',String\(peak\)/);
  assert.match(html, /Areas of attention/);
  assert.match(html, /h\('div','severity-profile'\)/);
  assert.match(html, /Suggested edits/);
  assert.doesNotMatch(html, /Safe edits|r\.score|pattern score/);
  assert.match(html, /<option>C<\/option><option>C\+\+<\/option>/);
  assert.match(html, /<h2>A useful first pass\.<\/h2>/);
  assert.match(html, /<h2>Every note explains why\.<\/h2>/);
  assert.match(html, /<h2>Keep control of the file\.<\/h2>/);
  assert.match(html, /MADE WITH CARE <span>BY AKSHAT VERMA<\/span>/);
  assert.match(html, /SECURITY  ·  CORRECTNESS  ·  PERFORMANCE/);
  assert.match(html, /const mq=\$\('#mq'\);mq\.style\.animation='none'/);
});

test('reduced motion keeps the full story and avoids creating a WebGL renderer', () => {
  assert.match(html, /behavior:reduce\?'auto':'smooth'/);
  assert.match(html, /if\(reduce\)\$\('#gl'\)\.remove\(\)/);
  assert.match(html, /prefers-reduced-motion:reduce\)\{\.story\.is-pinned\{height:auto/);
  assert.match(html, /\.story\.is-pinned \.story-step\{position:relative[\s\S]*?visibility:visible!important/);
});

test('the browser uses one quill cursor on precise pointers, with native fallback elsewhere', () => {
  assert.equal((html.match(/q\.id='q'/g)||[]).length,1);
  assert.match(html, /@media\(hover:hover\) and \(pointer:fine\)\{html\.qc,html\.qc \*\{cursor:none!important\}\}/);
  assert.match(html, /@media\(prefers-reduced-motion:reduce\)\{#ink,#q\{display:none\}\}/);
  assert.doesNotMatch(html, /id="cur"|quickTo\(c,'x'/);
});

test('the restored cinematic pass has loader recovery, saved themes, live ink and local margin notes', () => {
  const sw = readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.match(html, /id="pre" role="progressbar"/);
  assert.match(html, /window\.LOAD=\{set:/);
  assert.match(html, /9s watchdog: never trap the visitor/);
  assert.match(html, /<canvas id="ink" aria-hidden="true"><\/canvas>/);
  assert.match(html, /localStorage\.setItem\('rq-theme'/);
  assert.match(html, /const NOTE=\['SQL injection'/);
  assert.match(html, /class="story-meter"/);
  assert.match(html, /startViewTransition/);
  assert.match(html, /\['dragover','drop'\]\.forEach\(t=>addEventListener\(t,e=>\{if\(e\.dataTransfer/);
  assert.match(sw, /const own = .*html\|js\|webmanifest/);
});

test('the app identity is Redquill in its metadata and reviewer engine', () => {
  const manifest = JSON.parse(readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  assert.match(html, /<title>Redquill — your code, annotated<\/title>/);
  assert.match(html, /name="author" content="Akshat Verma"/);
  assert.match(html, /class="creator-lockup" aria-label="Independent project by Akshat Verma"[\s\S]*?class="creator-name">Akshat Verma<\/strong>/);
  assert.match(html, /Created by <strong>Akshat Verma<\/strong>/);
  assert.doesNotMatch(html, /Marginalia|VIBE CODED/i);
  assert.equal(manifest.name, 'Redquill — your code, annotated');
  assert.equal(manifest.short_name, 'Redquill');
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.name, '@i-akshat/redquill');
  assert.equal(pkg.version, '2.2.2');
  assert.equal(pkg.publishConfig.registry, 'https://npm.pkg.github.com');
  assert.equal(pkg.repository.url, 'https://github.com/i-akshat/Redquill.git');
  assert.match(readFileSync(path.join(root, 'review-engine.js'), 'utf8'), /root\.RedquillReview = api/);
  assert.match(readFileSync(path.join(root, 'sw.js'), 'utf8'), /redquill-static-v8/);
  assert.match(readFileSync(path.join(root, 'scripts/build.ps1'), 'utf8'), /redquill-static\.zip/);
  assert.match(readFileSync(path.join(root, 'icon.svg'), 'utf8'), />R<\/text>/);
});

test('version tags create a tested GitHub release and publish the static package', () => {
  const workflow = readFileSync(path.join(root, '.github/workflows/release.yml'), 'utf8');
  assert.match(workflow, /tags:\s*\['v\*'\]/);
  assert.match(workflow, /packages:\s*write/);
  assert.match(workflow, /npm test/);
  assert.match(workflow, /npm run build/);
  assert.match(workflow, /npm run package:release/);
  assert.match(workflow, /npm publish/);
  assert.match(workflow, /redquill-static\.zip/);
  assert.match(workflow, /softprops\/action-gh-release@v3/);
  assert.match(readFileSync(path.join(root, 'README.md'), 'utf8'), /is public/);
  assert.match(readFileSync(path.join(root, 'README.md'), 'utf8'), /still need a token/);
});
