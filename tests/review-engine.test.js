const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const review = require('../review-engine.js');

test('ships more than twenty deterministic local pattern checks', () => {
  assert.ok(review.ruleCount >= 24);
  assert.equal(review.maxChars, 40000);
  const first = review.review('const answer = eval(input);', 'JavaScript');
  const second = review.review('const answer = eval(input);', 'JavaScript');
  assert.deepEqual(first, second);
  assert.equal(first.local, true);
});

test('flags dynamic code with a source line and an actionable note', () => {
  const result = review.review('const safe = 1;\nconst value = eval(input);', 'JavaScript');
  const issue = result.issues.find((entry) => entry.title === 'Dynamic code execution');
  assert.equal(issue.line, 2);
  assert.match(issue.fix, /parser|lookup table|JSON/);
});

test('keeps source locations correct across LF, CRLF, and CR line endings', () => {
  const result = review.review('eval(first);\reval(second);\r\neval(third);\n', 'JavaScript');
  assert.deepEqual(
    result.issues.filter((entry) => entry.title === 'Dynamic code execution').map((entry) => entry.line),
    [1, 2, 3]
  );
});

test('finds SQL concatenation and prioritizes critical findings', () => {
  const result = review.review('query = "SELECT * FROM users WHERE name = \'" + user', 'Python');
  assert.ok(result.issues.some((entry) => entry.title === 'Query built from dynamic text'));
  assert.equal(result.issues[0].severity, 'critical');
  assert.ok(result.categories.security > 0);
});

test('reports a credential-like literal but accepts an environment reference', () => {
  const literal = review.review('SERVICE_SECRET = "replace-this-example-only"', 'Python');
  const environment = review.review('SERVICE_SECRET = os.environ["SERVICE_SECRET"]', 'Python');
  assert.ok(literal.issues.some((entry) => entry.title === 'Hard-coded credential'));
  assert.ok(!environment.issues.some((entry) => entry.title === 'Hard-coded credential'));
});

test('skips language-specific JavaScript checks for Python', () => {
  const result = review.review('left = a == b\nprint(left)', 'Python');
  assert.ok(!result.issues.some((entry) => entry.title === 'Loose equality'));
  assert.ok(result.issues.some((entry) => entry.title === 'Debug output'));
});

test('does not rewrite JavaScript equality or variable scope', () => {
  const source = 'var count = 1;\nif (count == "1") console.log(count);';
  const result = review.review(source, 'JavaScript');
  assert.match(result.fixed_code, /var count = 1/);
  assert.match(result.fixed_code, /count == "1"/);
  assert.match(result.fixed_code, /console\.log\(count\)/);
  assert.ok(result.issues.some((entry) => entry.title === 'Loose equality'));
  assert.ok(result.issues.some((entry) => entry.title === 'Function-scoped variable'));
});

test('limits automatic edits to a narrow Python exception cleanup and final newline', () => {
  const result = review.review('try:\n    work()\nexcept:\n    pass', 'Python');
  assert.match(result.fixed_code, /except Exception:/);
  assert.ok(result.fixed_code.endsWith('\n'));
  assert.equal(result.changes.length, 2);
});

test('does not rewrite bare-except examples inside Python strings or comments', () => {
  const source = '# except:\nexample = """\nexcept:\n    pass\n"""\ntry:\n    work()\nexcept:  # keep this explanation\n    pass\n';
  const result = review.review(source, 'Python');
  assert.equal(result.fixed_code, source.replace('except:  # keep this explanation', 'except Exception:  # keep this explanation'));
  assert.equal(result.changes.length, 1);
  assert.match(result.changes[0], /review the behavior/);
});

test('leaves code unchanged when no safe edit is available', () => {
  const source = 'function add(a, b) { return a + b; }\n';
  const result = review.review(source, 'JavaScript');
  assert.equal(result.fixed_code, source);
  assert.deepEqual(result.changes, []);
  assert.equal('score' in result, false);
  assert.match(result.summary, /not a correctness score/);
});

test('auto-detects broken C++ and reports the defects that a 100 score hid', () => {
  const source = `#include <iostream>
#include <string>
#include <vector>
using namespace std
class Student {
private:
  std::string name;
  int age
  double* grades;
public:
  Student(std::string n, int count) { name = n; grades = new double[count]; }
  ~Student() { delete grades; }
  void setGrade(int index, double value) { if (index >= 0 && index <= gradeCount) grades[index] = value; }
  void printInfo() { std::cout << name; }
}
class GraduateStudent : Student {
public:
  void display() { std::cout << name; }
};
int* createArray(int size) {
  int arr[size];
  for (int i = 0; i < size; ++i) { arr[i] = i; }
  return arr;
}
void processReference(int& value) { value += 5; }
template <typename T> T addValues(T a, T b) { return a + b; }
int main() {
  Student first("Ada", 3);
  Student second = first;
  GraduateStudent graduate;
  const Student fixed("Lin", 2);
  fixed.printInfo();
  graduate.printInfo();
  graduate.display();
  processReference(10);
  double result = addValues(5, 3.5);
  std::vector<int> numbers = {1, 2, 3};
  for (auto it = numbers.begin(); it != numbers.end(); ++it) { if (*it == 2) { numbers.erase(it); } }
  int x = 10;
  if (x = 5) { std::cout << x; }
  switch (x) { case 1: int local = 1; break; case 5: break; }
  int* uninitialized;
  *uninitialized = 42;
  char buffer[5];
  strcpy(buffer, "too long");
  return "Success";
}`;
  const result = review.review(source, 'Auto-detect');
  const titles = new Set(result.issues.map((entry) => entry.title));
  assert.equal(result.language, 'cpp');
  for (const title of [
    'Missing semicolon after using directive',
    'Possible missing semicolon on declaration',
    'Missing semicolon after class definition',
    'Array allocation uses scalar delete',
    'Likely off-by-one array bound',
    'Function returns a local array',
    'Temporary passed to a non-const reference',
    'Iterator used after erase',
    'Assignment used as a condition',
    'Template arguments have conflicting types',
    'Non-const method called on a const object',
    'Base method is inaccessible through private inheritance',
    'Owning raw pointer is copied shallowly',
    'Derived class accesses a private base member',
    'Pointer may be used before initialization',
    'Unbounded C string operation',
    'main returns text instead of an integer',
    'Switch case jumps over a variable initialization'
  ]) assert.ok(titles.has(title), `missing C++ finding: ${title}`);
  assert.equal('score' in result, false);
  assert.ok(result.checksRun > 30);
});

test('catches the compile and correctness defects in the exact reported C++ sample', () => {
  const source = readFileSync(path.join(__dirname, 'fixtures', 'broken-student.cpp'), 'utf8');
  const result = review.review(source, 'Auto-detect');
  const titles = new Set(result.issues.map((entry) => entry.title));
  assert.equal(result.language, 'cpp');
  for (const title of [
    'Missing semicolon after using directive',
    'Possible missing semicolon on declaration',
    'Missing semicolon after class definition',
    'Array allocation uses scalar delete',
    'Likely off-by-one array bound',
    'Function returns a local array',
    'Temporary passed to a non-const reference',
    'Iterator used after erase',
    'Assignment used as a condition',
    'Template arguments have conflicting types',
    'Non-const method called on a const object',
    'Base method is inaccessible through private inheritance',
    'Owning raw pointer is copied shallowly',
    'Allocated array elements may be read before initialization',
    'Derived class accesses a private base member',
    'Pointer may be used before initialization',
    'Unbounded C string operation',
    'main returns text instead of an integer',
    'Switch case jumps over a variable initialization'
  ]) assert.ok(titles.has(title), `missing finding in the reported sample: ${title}`);
  assert.equal('score' in result, false);
});

test('ignores comment-only code for pattern matches while checking secrets in comments', () => {
  const result = review.review('// eval(userInput)\n// SERVICE_SECRET = "example-secret-value"', 'JavaScript');
  assert.ok(!result.issues.some((entry) => entry.title === 'Dynamic code execution'));
  assert.ok(result.issues.some((entry) => entry.title === 'Hard-coded credential'));
});

test('detects Python from syntax when the language is set to auto-detect', () => {
  const result = review.review('import sqlite3\ndef get_user(name):\n    return name', 'Auto-detect');
  assert.equal(result.language, 'python');
});

test('distinguishes basic C and C++ during auto-detection', () => {
  const c = review.review('#include <stdio.h>\nint main() { return 0; }', 'Auto-detect');
  const cpp = review.review('#include <string>\nint main() { return 0; }', 'Auto-detect');
  assert.equal(c.language, 'c');
  assert.equal(cpp.language, 'cpp');
});

test('rejects oversized input before scanning or rendering it', () => {
  assert.throws(() => review.review('x'.repeat(40001), 'JavaScript'), RangeError);
  assert.throws(() => review.review(Array(10002).fill('x').join('\n'), 'JavaScript'), RangeError);
  assert.throws(() => review.review(null, 'JavaScript'), TypeError);
});

test('bounds large result sets while retaining higher-priority findings', () => {
  assert.equal(review.maxFindings, 500);
  const source = '#include <iostream>\n' + Array(700).fill('TODO review this later').join('\n') + '\nint* pointer;\n*pointer = 1;';
  const result = review.review(source, 'C++');
  assert.equal(result.issues.length, 500);
  assert.ok(result.omittedFindings > 0);
  assert.equal(result.severityCounts.high, 1);
  assert.equal(result.categories.maintainability, 700);
  assert.ok(result.issues.some((entry) => entry.title === 'Pointer may be used before initialization'));
  assert.match(result.summary, /Showing the 500 highest-priority notes/);
});
