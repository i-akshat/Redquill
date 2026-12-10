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

test('the page moves directly from one sample to one local code desk', () => {
  assert.match(html, /class="spec"/);
  assert.match(html, /id="specimen"/);
  assert.equal((html.match(/<section id="review">/g) || []).length, 1);
  assert.doesNotMatch(html, /class="cards"|class="story"|class="promo-banner"|id="mq"/);
  assert.match(html, /endTrigger:'#review'/);
  assert.match(html, /Three\.js<\/span><span><small>Scroll choreography<\/small>GSAP ScrollTrigger/);
  assert.match(html, /known matches/);
  assert.doesNotMatch(html, /r\.score|pattern score/);
  assert.match(html, /<option>C<\/option><option>C\+\+<\/option>/);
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
  assert.match(readFileSync(path.join(root, 'package.json'), 'utf8'), /"name": "redquill-static"/);
  assert.match(readFileSync(path.join(root, 'review-engine.js'), 'utf8'), /root\.RedquillReview = api/);
  assert.match(readFileSync(path.join(root, 'sw.js'), 'utf8'), /redquill-static-v3/);
  assert.match(readFileSync(path.join(root, 'scripts/build.ps1'), 'utf8'), /redquill-static\.zip/);
  assert.match(readFileSync(path.join(root, 'icon.svg'), 'utf8'), />R<\/text>/);
});
