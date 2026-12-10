const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');

test('local preview serves the static site and exposes no review endpoint', async (t) => {
  const child = spawn(process.execPath, ['scripts/serve.mjs'], {
    cwd: root,
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  t.after(() => child.kill());

  let port;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('preview server did not start')), 5000);
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error('preview server exited: ' + code)));
    child.stdout.on('data', (chunk) => {
      const match = chunk.toString().match(/127\.0\.0\.1:(\d+)/);
      if (!match) return;
      clearTimeout(timer);
      port = Number(match[1]);
      resolve();
    });
  });

  const page = await fetch('http://127.0.0.1:' + port + '/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.match(await page.text(), /Marginalia/);

  const engine = await fetch('http://127.0.0.1:' + port + '/review-engine.js');
  assert.equal(engine.status, 200);
  assert.match(engine.headers.get('content-type'), /javascript/);

  const api = await fetch('http://127.0.0.1:' + port + '/api/review');
  assert.equal(api.status, 404);
  const post = await fetch('http://127.0.0.1:' + port + '/api/review', { method: 'POST' });
  assert.equal(post.status, 405);

  const traversal = await fetch('http://127.0.0.1:' + port + '/%2e%2e/%2e%2e/Windows/System32/drivers/etc/hosts');
  assert.notEqual(traversal.status, 200);
});
