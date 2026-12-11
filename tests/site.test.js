const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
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
  assert.match(worker, /const CACHE = 'redquill-static-v3'/);
  assert.match(worker, /await cache\.put\(page, response\.clone\(\)\)/);
  assert.match(worker, /return \(await caches\.match\(page\)\) \|\| new Response/);
  assert.doesNotMatch(worker, /https?:\/\//);
  assert.doesNotMatch(worker, /api\/review/);
});

test('deployment config has no serverless functions or API key setup', () => {
  const config = readFileSync(path.join(root, 'netlify.toml'), 'utf8');
  assert.doesNotMatch(config, /functions|ANTHROPIC_API_KEY|api\/review/i);
  assert.match(config, /publish = "."/);
});

test('the editorial interlude is restored while redundant review copy stays removed', () => {
  assert.match(html, /class="spec"/);
  assert.match(html, /id="specimen"/);
  assert.equal((html.match(/<section id="review">/g) || []).length, 1);
  assert.match(html, /class="cards"/);
  assert.match(html, /class="credit-banner"/);
  assert.match(html, /id="mq"/);
  assert.doesNotMatch(html, /class="story"|id="story"|class="promo-banner"|Your next good catch/);
  assert.match(html, /endTrigger:'#review'/);
  assert.match(html, /gsap\.utils\.toArray\('\.card'\)/);
  assert.match(html, /Three\.js<\/span><span><small>Scroll choreography<\/small>GSAP ScrollTrigger/);
  assert.match(html, /known matches/);
  assert.doesNotMatch(html, /r\.score|pattern score/);
  assert.match(html, /<option>C<\/option><option>C\+\+<\/option>/);
  assert.match(html, /<h2>A useful first pass\.<\/h2>/);
  assert.match(html, /<h2>Every note explains why\.<\/h2>/);
  assert.match(html, /<h2>Keep control of the file\.<\/h2>/);
  assert.match(html, /MADE WITH CARE <span>BY AKSHAT VERMA<\/span>/);
  assert.match(html, /SECURITY  ·  CORRECTNESS  ·  PERFORMANCE/);
  assert.match(html, /const mq=\$\('#mq'\);mq\.style\.animation='none'/);
});

test('the browser keeps its native cursor without a competing custom cursor', () => {
  assert.doesNotMatch(html, /id="cur"|#cur\s*\{|quickTo\(c,'x'/);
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
  assert.equal(pkg.version, '2.1.1');
  assert.equal(pkg.publishConfig.registry, 'https://npm.pkg.github.com');
  assert.equal(pkg.repository.url, 'https://github.com/i-akshat/Redquill.git');
  assert.match(readFileSync(path.join(root, 'review-engine.js'), 'utf8'), /root\.RedquillReview = api/);
  assert.match(readFileSync(path.join(root, 'sw.js'), 'utf8'), /redquill-static-v3/);
  assert.match(readFileSync(path.join(root, 'scripts/build.ps1'), 'utf8'), /redquill-static\.zip/);
  assert.match(readFileSync(path.join(root, 'icon.svg'), 'utf8'), />R<\/text>/);
});

test('version tags create a tested GitHub release and publish the static package', () => {
  const workflow = readFileSync(path.join(root, '.github/workflows/release.yml'), 'utf8');
  assert.match(workflow, /tags:\s*\['v\*'\]/);
  assert.match(workflow, /packages:\s*write/);
  assert.match(workflow, /npm test/);
  assert.match(workflow, /npm run build/);
  assert.match(workflow, /npm publish/);
  assert.match(workflow, /redquill-static\.zip/);
  assert.match(workflow, /softprops\/action-gh-release@v3/);
  assert.match(readFileSync(path.join(root, 'README.md'), 'utf8'), /is public/);
  assert.match(readFileSync(path.join(root, 'README.md'), 'utf8'), /still need a token/);
});
