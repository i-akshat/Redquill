/* Local, dependency-free checks for Marginalia. No source is transmitted. */
(function (root) {
  'use strict';

  const MAX_CHARS = 40000;
  const MAX_LINES = 10000;
  const CATEGORIES = ['security', 'correctness', 'quality', 'performance', 'maintainability', 'docs_tests'];
  const SEVERITY_WEIGHT = { critical: 25, high: 14, medium: 7, low: 3 };
  const RULES = [
    { pattern: /\beval\s*\(|\bnew\s+Function\s*\(/, severity: 'critical', category: 'security', title: 'Dynamic code execution', why: 'A string is being executed as code. If any part comes from user input, it can become arbitrary code execution.', fix: 'Replace it with a parser, a lookup table or JSON.parse.' },
    { pattern: /(?:api[_-]?key|secret|passwd|password|token)\w*\s*[:=]\s*['"][^'"\s]{8,}['"]/i, severity: 'critical', category: 'security', title: 'Hard-coded credential', why: 'Credentials in source can leak through version history, logs and screenshots.', fix: 'Load the value from a secret store and rotate any real credential that was committed.', includeComments: true },
    { pattern: /\b(?:SELECT|INSERT|UPDATE|DELETE)\b[^\n]*(?:['"`]\s*\+|\.format\s*\(|%\s*(?:\(|[a-z_])|f['"`][^\n]*\{)/i, severity: 'critical', category: 'security', title: 'Query built from dynamic text', why: 'Combining SQL and input as text can let an attacker change the query.', fix: 'Use parameterized queries and pass values separately.' },
    { pattern: /\b(?:pickle\.loads?|yaml\.load)\s*\(/i, severity: 'high', category: 'security', title: 'Unsafe deserialization', why: 'Loading untrusted serialized data can execute code or construct unsafe objects.', fix: 'Use JSON or a safe YAML loader for untrusted data.', languages: ['python'] },
    { pattern: /\bos\.system\s*\(|\bsubprocess\.(?:Popen|run|call)\s*\([^\n]*\bshell\s*=\s*True|\bchild_process\.(?:exec|execSync)\s*\(|\bshell_exec\s*\(/, severity: 'high', category: 'security', title: 'Shell command from a string', why: 'Shell metacharacters in input can turn this command into a different command.', fix: 'Pass an argument array to a process API that does not invoke a shell.' },
    { pattern: /\.innerHTML\s*=|\bdocument\.write\s*\(|dangerouslySetInnerHTML/, severity: 'high', category: 'security', title: 'Possible cross-site scripting', why: 'Writing untrusted text as markup can let injected HTML or script run in the page.', fix: 'Use textContent or sanitize markup with a vetted allow-list.', languages: ['javascript', 'typescript'] },
    { pattern: /\b(?:md5|sha1)\s*\(/i, severity: 'high', category: 'security', title: 'Weak cryptographic hash', why: 'MD5 and SHA-1 are unsuitable for password storage and collision-sensitive checks.', fix: 'Use Argon2id, scrypt or bcrypt for passwords; use SHA-256 for checksums.' },
    { pattern: /\bcatch\s*\([^)]*\)\s*\{\s*\}|\bexcept\s*:\s*(?:#.*)?(?:\r?\n\s*(?:pass|$))?/m, severity: 'medium', category: 'correctness', title: 'Error may be swallowed', why: 'An empty or overly broad handler can hide a failure and leave the program in a bad state.', fix: 'Handle the expected error, then report or re-raise unexpected failures.' },
    { pattern: /(?<![=!<>])==(?!=)|!=(?!=)/, severity: 'medium', category: 'correctness', title: 'Loose equality', why: 'JavaScript coerces types for loose comparisons, which can make a condition match unexpectedly.', fix: 'Use strict equality when type coercion is not intended.', languages: ['javascript', 'typescript'] },
    { pattern: /\bvar\s+[A-Za-z_$][\w$]*/, severity: 'low', category: 'quality', title: 'Function-scoped variable', why: 'var is function-scoped and hoisted, which can make block behavior surprising.', fix: 'Prefer const or let after checking the variable’s intended scope.', languages: ['javascript', 'typescript'] },
    { pattern: /\b(?:console\.(?:log|debug)|print)\s*\(/, severity: 'low', category: 'quality', title: 'Debug output', why: 'Temporary output can expose data or clutter production logs.', fix: 'Remove it or send useful, redacted events through the application logger.' },
    { pattern: /\b(?:TODO|FIXME|HACK|XXX)\b/i, severity: 'low', category: 'maintainability', title: 'Unfinished marker', why: 'This marker points to work that may not have an owner or a completion check.', fix: 'Resolve it or track it in the project issue list.' },
    { pattern: /\bverify\s*=\s*False|rejectUnauthorized\s*:\s*false|InsecureSkipVerify\s*:\s*true|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0|_create_unverified_context\s*\(/i, severity: 'high', category: 'security', title: 'TLS verification disabled', why: 'Without certificate checks, a connection can be intercepted without detection.', fix: 'Restore certificate verification and configure the correct certificate authority.' },
    { pattern: /\b(?:gets|strcpy|strcat)\s*\(/, severity: 'high', category: 'security', title: 'Unbounded C string operation', why: 'This operation does not know the destination buffer size and can write past it.', fix: 'Use a bounded API and pass the destination buffer length.', languages: ['c'] },
    { pattern: /\b(?:debug\s*=\s*True|DEBUG\s*=\s*True)/, severity: 'medium', category: 'security', title: 'Debug mode enabled', why: 'Debug mode can expose stack traces, internal state or an interactive console.', fix: 'Set debug mode from a development-only configuration.', languages: ['python'] },
    { pattern: /Math\.random\s*\([^)]*\)[^;\n]*(?:token|key|id|secret|pass)|(token|key|secret)[^;\n]*Math\.random\s*\(/i, severity: 'medium', category: 'security', title: 'Predictable secret generation', why: 'Math.random is not designed to generate values that must be hard to guess.', fix: 'Use crypto.getRandomValues or the platform’s cryptographic random API.', languages: ['javascript', 'typescript'] },
    { pattern: /\bchmod\s+(?:-R\s+)?777\b|\b0o?777\b/, severity: 'medium', category: 'security', title: 'World-writable permissions', why: 'These permissions let every local user modify the file or directory.', fix: 'Grant only the read and write permissions the application needs.' },
    { pattern: /\bSELECT\s+\*/i, severity: 'low', category: 'performance', title: 'Selects every column', why: 'Fetching unused columns increases work and couples this query to the full table schema.', fix: 'List only the columns this code uses.' },
    { pattern: /\bhttp:\/\/(?!localhost|127\.)/i, severity: 'low', category: 'security', title: 'Unencrypted HTTP URL', why: 'Traffic over HTTP can be read or changed in transit.', fix: 'Use HTTPS when the destination supports it.' },
    { pattern: /\bfor\s*\([^\n]*;[^\n]*\)[^\n]*\bawait\b|\bfor\s+\w+\s+in\s+[^\n]+:\s*#?[^\n]*\bawait\b/, severity: 'low', category: 'performance', title: 'Await inside a loop', why: 'Each iteration may wait for the previous one, adding avoidable latency.', fix: 'If order does not matter, collect the work and use Promise.all or an equivalent batch API.' },
    { pattern: /\bnew\s+RegExp\s*\(\s*(?:req(?:uest)?\.|user|input|query|params?\.)/i, severity: 'medium', category: 'performance', title: 'User-controlled regular expression', why: 'A complex user-supplied pattern can take a very long time to evaluate.', fix: 'Use a safe fixed pattern or enforce a strict pattern and input-length limit.', languages: ['javascript', 'typescript'] },
    { pattern: /(?:access-control-allow-origin|Access-Control-Allow-Origin)\s*[:=]\s*['"]?\*['"]?/i, severity: 'medium', category: 'security', title: 'Open cross-origin access', why: 'A wildcard origin allows any website to make cross-origin requests to this service.', fix: 'Allow only the origins that need access.' },
    { pattern: /\bconsole\.(?:log|debug|info)\s*\([^\n]*(?:password|passwd|token|secret|api[_-]?key)/i, severity: 'high', category: 'security', title: 'Sensitive value may be logged', why: 'Secrets in logs can be retained, indexed or exposed to people who should not see them.', fix: 'Remove the sensitive value and redact it from existing logs.', languages: ['javascript', 'typescript'] },
    { pattern: /(?:['"]alg['"]\s*:\s*['"]none['"]|\balgorithm\s*:\s*['"]none['"])/i, severity: 'critical', category: 'security', title: 'JWT signature verification disabled', why: 'Accepting an unsigned token can let a caller forge an identity or claims.', fix: 'Require an approved signing algorithm and verify every token.' },
    { pattern: /\b(?:assert\s+False|throw\s+new\s+Error\s*\(\s*['"]TODO)/i, severity: 'medium', category: 'correctness', title: 'Placeholder failure path', why: 'This path deliberately fails and may still be reachable in a real run.', fix: 'Implement the behavior or return an explicit unsupported result.' }
  ];

  const ALIASES = new Map([
    ['js', 'javascript'], ['javascript', 'javascript'], ['jsx', 'javascript'],
    ['ts', 'typescript'], ['typescript', 'typescript'], ['tsx', 'typescript'],
    ['py', 'python'], ['python', 'python'], ['python 3', 'python'],
    ['c', 'c'], ['c/c++', 'c'], ['c++', 'c'], ['cpp', 'c'],
    ['c#', 'csharp'], ['csharp', 'csharp'], ['cs', 'csharp'],
    ['bash', 'shell'], ['shell', 'shell'], ['sh', 'shell'],
    ['auto-detect', null], ['auto', null], ['text', null], ['unknown', null]
  ]);

  function normalizeLanguage(value) {
    const key = String(value || '').trim().toLowerCase();
    return ALIASES.has(key) ? ALIASES.get(key) : key || null;
  }

  function detectLanguage(code) {
    if (/^\s*(?:from\s+\w+\s+import|import\s+(?:sqlite3|hashlib|pickle|os)\b|def\s+\w+\s*\()/m.test(code)) return 'python';
    if (/\binterface\s+\w+|\btype\s+\w+\s*=|:\s*(?:string|number|boolean)\b/.test(code)) return 'typescript';
    if (/\b(?:const|let|var)\s+[\w$]+|=>|\bfunction\s+[\w$]+\s*\(/.test(code)) return 'javascript';
    return null;
  }

  function isCommentOnly(line, language) {
    const text = line.trimStart();
    if (!text) return false;
    if (['python', 'shell'].includes(language)) return text.startsWith('#');
    if (language === 'sql') return text.startsWith('--') || text.startsWith('/*');
    return text.startsWith('//') || text.startsWith('/*') || text.startsWith('*');
  }

  function safeEdits(code, language) {
    let fixed = code;
    const changes = [];

    if (language === 'python') {
      const next = fixed.replace(/^([\t ]*)except[\t ]*:[\t ]*$/gm, '$1except Exception:');
      if (next !== fixed) {
        fixed = next;
        changes.push('Narrowed bare Python exception handlers to Exception.');
      }
    }

    if (fixed && !/(?:\r\n|\n|\r)$/.test(fixed)) {
      fixed += fixed.includes('\r\n') ? '\r\n' : '\n';
      changes.push('Added a final newline.');
    }
    return { code: fixed, changes };
  }

  function review(code, selectedLanguage) {
    if (typeof code !== 'string') throw new TypeError('Code must be a string.');
    if (code.length > MAX_CHARS) throw new RangeError(`Keep the review under ${MAX_CHARS.toLocaleString()} characters.`);
    const lines = code.split(/\r?\n/);
    if (lines.length > MAX_LINES) throw new RangeError(`Keep the review under ${MAX_LINES.toLocaleString()} lines.`);

    const language = normalizeLanguage(selectedLanguage) || detectLanguage(code);
    const issues = [];
    const lineStarts = [0];
    for (let i = 0; i < code.length; i++) if (code.charCodeAt(i) === 10) lineStarts.push(i + 1);
    const lineAt = (offset) => {
      let low = 0;
      let high = lineStarts.length;
      while (low < high) {
        const mid = (low + high) >>> 1;
        if (lineStarts[mid] <= offset) low = mid + 1;
        else high = mid;
      }
      return Math.max(1, low);
    };

    for (const rule of RULES) {
      if (rule.languages && (!language || !rule.languages.includes(language))) continue;
      const flags = rule.pattern.flags.includes('i') ? 'ig' : 'g';
      const matcher = new RegExp(rule.pattern.source, flags);
      const seenLines = new Set();
      let match;
      while ((match = matcher.exec(code)) !== null) {
        const line = lineAt(match.index);
        if (seenLines.has(line)) continue;
        const text = lines[line - 1] || '';
        if (!rule.includeComments && isCommentOnly(text, language)) continue;
        seenLines.add(line);
        issues.push({ line, severity: rule.severity, category: rule.category, title: rule.title, why: rule.why, fix: rule.fix });
        if (match[0].length === 0) matcher.lastIndex++;
      }
    }

    lines.forEach((line, index) => {
      if (line.length > 140) issues.push({ line: index + 1, severity: 'low', category: 'quality', title: 'Very long line', why: 'Long lines are harder to scan and review.', fix: 'Break the expression into named steps.' });
    });
    issues.sort((a, b) => SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity] || a.line - b.line || a.title.localeCompare(b.title));

    const categories = Object.fromEntries(CATEGORIES.map((category) => [category, 100]));
    let totalPenalty = 0;
    for (const issue of issues) {
      const weight = SEVERITY_WEIGHT[issue.severity] || 0;
      totalPenalty += weight;
      categories[issue.category] = Math.max(0, categories[issue.category] - weight);
    }
    const edits = safeEdits(code, language);
    const languageLabel = language ? `Likely language: ${language}. ` : 'Language not detected; only cross-language patterns ran. ';
    const summary = issues.length
      ? `${languageLabel}Found ${issues.length} pattern match${issues.length === 1 ? '' : 'es'}. Review each note in context; this local pass cannot prove code safe or correct.`
      : `${languageLabel}No known patterns matched. This local pass cannot prove code safe or correct.`;

    return {
      summary,
      score: Math.max(0, Math.round(100 - totalPenalty * 0.7)),
      categories,
      issues,
      fixed_code: edits.code,
      changes: edits.changes,
      local: true,
      language: language || 'unknown'
    };
  }

  const api = Object.freeze({ review, ruleCount: RULES.length, maxChars: MAX_CHARS, maxLines: MAX_LINES });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MarginaliaReview = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
