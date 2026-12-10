const assert = require('node:assert/strict');
const test = require('node:test');
const MarginaliaReview = require('../review-engine.js');

test('ships more than twenty deterministic local pattern checks', () => {
  assert.ok(MarginaliaReview.ruleCount >= 24);
  assert.equal(MarginaliaReview.maxChars, 40000);
  const first = MarginaliaReview.review('const answer = eval(input);', 'JavaScript');
  const second = MarginaliaReview.review('const answer = eval(input);', 'JavaScript');
  assert.deepEqual(first, second);
  assert.equal(first.local, true);
});

test('flags dynamic code with a source line and an actionable note', () => {
  const result = MarginaliaReview.review('const safe = 1;\nconst value = eval(input);', 'JavaScript');
  const issue = result.issues.find((entry) => entry.title === 'Dynamic code execution');
  assert.equal(issue.line, 2);
  assert.match(issue.fix, /parser|lookup table|JSON/);
});

test('finds SQL concatenation and prioritizes critical findings', () => {
  const result = MarginaliaReview.review('query = "SELECT * FROM users WHERE name = \'" + user', 'Python');
  assert.ok(result.issues.some((entry) => entry.title === 'Query built from dynamic text'));
  assert.equal(result.issues[0].severity, 'critical');
  assert.ok(result.score < 100);
});

test('reports a credential-like literal but accepts an environment reference', () => {
  const literal = MarginaliaReview.review('SERVICE_SECRET = "replace-this-example-only"', 'Python');
  const environment = MarginaliaReview.review('SERVICE_SECRET = os.environ["SERVICE_SECRET"]', 'Python');
  assert.ok(literal.issues.some((entry) => entry.title === 'Hard-coded credential'));
  assert.ok(!environment.issues.some((entry) => entry.title === 'Hard-coded credential'));
});

test('skips language-specific JavaScript checks for Python', () => {
  const result = MarginaliaReview.review('left = a == b\nprint(left)', 'Python');
  assert.ok(!result.issues.some((entry) => entry.title === 'Loose equality'));
  assert.ok(result.issues.some((entry) => entry.title === 'Debug output'));
});

test('does not rewrite JavaScript equality or variable scope', () => {
  const source = 'var count = 1;\nif (count == "1") console.log(count);';
  const result = MarginaliaReview.review(source, 'JavaScript');
  assert.match(result.fixed_code, /var count = 1/);
  assert.match(result.fixed_code, /count == "1"/);
  assert.match(result.fixed_code, /console\.log\(count\)/);
  assert.ok(result.issues.some((entry) => entry.title === 'Loose equality'));
  assert.ok(result.issues.some((entry) => entry.title === 'Function-scoped variable'));
});

test('limits automatic edits to a narrow Python exception cleanup and final newline', () => {
  const result = MarginaliaReview.review('try:\n    work()\nexcept:\n    pass', 'Python');
  assert.match(result.fixed_code, /except Exception:/);
  assert.ok(result.fixed_code.endsWith('\n'));
  assert.equal(result.changes.length, 2);
});

test('leaves code unchanged when no safe edit is available', () => {
  const source = 'function add(a, b) { return a + b; }\n';
  const result = MarginaliaReview.review(source, 'JavaScript');
  assert.equal(result.fixed_code, source);
  assert.deepEqual(result.changes, []);
  assert.match(result.summary, /cannot prove code safe or correct/);
});

test('ignores comment-only code for pattern matches while checking secrets in comments', () => {
  const result = MarginaliaReview.review('// eval(userInput)\n// SERVICE_SECRET = "example-secret-value"', 'JavaScript');
  assert.ok(!result.issues.some((entry) => entry.title === 'Dynamic code execution'));
  assert.ok(result.issues.some((entry) => entry.title === 'Hard-coded credential'));
});

test('detects Python from syntax when the language is set to auto-detect', () => {
  const result = MarginaliaReview.review('import sqlite3\ndef get_user(name):\n    return name', 'Auto-detect');
  assert.equal(result.language, 'python');
});

test('rejects oversized input before scanning or rendering it', () => {
  assert.throws(() => MarginaliaReview.review('x'.repeat(40001), 'JavaScript'), RangeError);
  assert.throws(() => MarginaliaReview.review(Array(10002).fill('x').join('\n'), 'JavaScript'), RangeError);
  assert.throws(() => MarginaliaReview.review(null, 'JavaScript'), TypeError);
});
