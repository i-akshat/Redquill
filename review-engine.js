/* Local, dependency-free checks for Redquill. No source is transmitted. */
(function (root) {
  'use strict';

  const MAX_CHARS = 40000;
  const MAX_LINES = 10000;
  const MAX_FINDINGS = 500;
  const CPP_DIAGNOSTIC_COUNT = 12;
  const CATEGORIES = ['security', 'correctness', 'quality', 'performance', 'maintainability', 'docs_tests'];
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
    { pattern: /\b(?:gets|strcpy|strcat|sprintf|vsprintf)\s*\(|\bscanf\s*\(\s*["'][^"']*%(?![0-9*])l?(?:s|\[[^\]]+\])/i, severity: 'high', category: 'security', title: 'Unbounded C string operation', why: 'This operation does not know the destination buffer size and can write past it.', fix: 'Use a bounded API and pass the destination buffer length.', languages: ['c'] },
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
    { pattern: /\b(?:assert\s+False|throw\s+new\s+Error\s*\(\s*['"]TODO)/i, severity: 'medium', category: 'correctness', title: 'Placeholder failure path', why: 'This path deliberately fails and may still be reachable in a real run.', fix: 'Implement the behavior or return an explicit unsupported result.' },
    { pattern: /\b(?:readFile|writeFile|readFileSync|writeFileSync|createReadStream|createWriteStream|unlink|rmdir|rmdirSync|fs\.readFile|fs\.writeFile|path\.join|Path\.Get|Path\.Write|Files\.read|Files\.write)\b[\s\S]{0,160}\.\.[/\\]/, severity: 'critical', category: 'security', title: 'Path traversal in a file operation', why: 'A parent-directory segment in a path passed to a file API can escape the intended directory and read or write files outside it.', fix: 'Resolve the path against a fixed base directory and reject any result that escapes it.' },
    { pattern: /\b(?:fetch|axios(?:\.(?:get|post|put|delete|patch|request))?|http(?:\.(?:get|request))?|got|node-fetch)\s*\(\s*(?:[^)\n]{0,120}?)?\b(?:req(?:uest)?\.(?:body|params|query)?\.(?:url|path|uri)|input|userInput|user\s+input|endpoint|target)\b/, severity: 'high', category: 'security', title: 'Request to a user-controlled URL', why: 'A URL taken from input or a request can be swapped for an internal or attacker-controlled address, reaching services the caller should not reach.', fix: 'Validate the URL against an allow-list and resolve redirects before following them.' },
    { pattern: /\b(?:3DES|DES|RC4|RC2|Blowfish)\b/, severity: 'high', category: 'security', title: 'Weak or deprecated cipher', why: 'This cipher is broken or deprecated and should not protect data today.', fix: 'Use an authenticated cipher such as AES-GCM or ChaCha20-Poly1305 with a vetted library.' },
    { pattern: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s/\n]*:[^\s/\n]*@/, severity: 'critical', category: 'security', title: 'Password embedded in a connection string', why: 'A database or cache password written into the URL can leak through source, logs and configuration files.', fix: 'Load the credentials from a secret store or environment variable and keep them out of the connection string.' },
    { pattern: /\b(?:token|password|secret|api[_-]?key|session|otp|nonce)\b[^\n]{0,120}\brandom\.(?:choice|randint|randrange|random|sample|shuffle)\s*\(|\brandom\.(?:choice|randint|randrange|random|sample|shuffle)\s*\([\s\S]{0,120}?\b(?:token|password|secret|api[_-]?key|session|otp|nonce)\b/i, severity: 'high', category: 'security', title: 'Predictable randomness for a secret', why: 'The non-cryptographic random module can produce guessable values, which is unsafe for tokens and passwords.', fix: 'Use secrets.token_urlsafe, secrets.choice, or the OS crypto randomness instead.', languages: ['python'] },
    { pattern: /\b(?:ldap_search|ldap_add|ldap_modify|ldap_delete|ldap\.(?:search|add|modify|delete)|SearchFilter|build_filter|FilterBuilder)\b[^;\n]{0,160}\+/i, severity: 'high', category: 'security', title: 'LDAP filter built from concatenated text', why: 'Concatenating input into an LDAP filter lets a caller inject additional filter clauses and broaden what a query returns.', fix: 'Use an escaping helper or a parameterized filter for every user value.' },
    { pattern: /\b(?:xpath|XPath|XmlXPath|compileExpression|evaluateXPath|document\.evaluate|xpath\.evaluate)\b[^;\n]{0,160}\+|\b(?:[\w$.]+\.)?evaluate\s*\(\s*['"`][^'"`]*['"`]\s*\+/i, severity: 'high', category: 'security', title: 'XPath expression built from concatenated text', why: 'Concatenating input into an XPath expression lets a caller alter the query and read nodes it should not see.', fix: 'Use parameter bindings or escape user values before building the expression.' },
    { pattern: /\b(?:aesKey|secretKey|privateKey|encryptionKey|signingKey|macKey)\b\s*[=:]\s*["'`][0-9a-fA-F]{16,}["'`]/, severity: 'high', category: 'security', title: 'Hard-coded cryptographic key', why: 'A key written in the source can be extracted from the repository and used to decrypt or forge data.', fix: 'Load the key from a secret store or environment variable and rotate any real key that was committed.' },
    { pattern: /\b(?:jwt\.)?ParseUnverified\b/, severity: 'high', category: 'security', title: 'JWT parsed without signature verification', why: 'A token parsed without verifying its signature accepts forged identities and claims.', fix: 'Use the verified parsing path and supply the expected signing key or public key.' }
  ];

  const LANGUAGE_RULES = [
    { pattern: /\bObjectInputStream\b[\s\S]{0,240}?\breadObject\s*\(/, severity: 'high', category: 'security', title: 'Java native deserialization', why: 'ObjectInputStream can construct object graphs before application validation; untrusted serialized bytes can trigger unsafe gadget behavior.', fix: 'Avoid native Java deserialization for untrusted data. Prefer a constrained format such as JSON and validate its schema.', languages: ['java'] },
    { pattern: /\b\w+\s*==\s*["'][^"']*["']|["'][^"']*["']\s*==\s*\w+\b/, severity: 'medium', category: 'correctness', title: 'Java string may be compared by identity', why: 'The == operator compares object references in Java; two equal strings may be different objects.', fix: 'Use String.equals, and handle null explicitly if either value can be null.', languages: ['java'] },
    { pattern: /\bexec\.Command\s*\(\s*["'](?:sh|bash)["']\s*,\s*["']-c["']/, severity: 'high', category: 'security', title: 'Go launches a shell command string', why: 'Passing a constructed string through sh -c or bash -c can let shell metacharacters change the command.', fix: 'Call the executable directly with separate arguments and validate any user-controlled values.', languages: ['go'] },
    { pattern: /\bunserialize\s*\(\s*\$_(?:GET|POST|REQUEST|COOKIE)\b/i, severity: 'high', category: 'security', title: 'PHP deserializes request data', why: 'Untrusted serialized PHP objects can invoke magic methods and create object-injection paths.', fix: 'Use JSON for request data, or explicitly disable object creation when decoding legacy serialized input.', languages: ['php'] },
    { pattern: /(?<![=!<>])==(?!=)|(?<![=!<>])!=(?!=)/, severity: 'medium', category: 'correctness', title: 'PHP loose comparison can coerce types', why: 'PHP can compare values after type conversion, so strings and numbers may compare equal unexpectedly.', fix: 'Use strict comparison (=== or !==) when the types should match as well as the values.', languages: ['php'] },
    { pattern: /\bEXECUTE\s+IMMEDIATE\b|\bEXEC\s*\(\s*@\w+\s*\)/i, severity: 'high', category: 'security', title: 'SQL executes a dynamic statement', why: 'Dynamically assembled SQL can treat input as executable syntax instead of a value.', fix: 'Use bound parameters for values, and avoid concatenating input into executable SQL text.', languages: ['sql'] },
    { pattern: /\b(?:UPDATE\s+\w+\s+SET|DELETE\s+FROM\s+\w+)\b(?![^\n]*\bWHERE\b)/i, severity: 'high', category: 'correctness', title: 'SQL changes rows without a visible filter', why: 'An UPDATE or DELETE without a WHERE clause can change every row in the table.', fix: 'Add and verify a selective WHERE clause, then review the affected row count before committing.', languages: ['sql'] },
    { pattern: /\bMarshal\.load\s*\(|\bYAML\.unsafe_load(?:_file)?\s*\(/, severity: 'high', category: 'security', title: 'Ruby loads unsafe serialized objects', why: 'These loaders can construct arbitrary object graphs from untrusted serialized data.', fix: 'Use JSON or a safe YAML loader for untrusted input and validate the resulting structure.', languages: ['ruby'] },
    { pattern: /\b(?:system|exec|spawn|popen)\s*(?:\(\s*)?["'][^"']*#\{[^}]*\b(?:params|request|input|user|ARGV)\b/i, severity: 'high', category: 'security', title: 'Ruby interpolates input into a shell command', why: 'Interpolated request or user data can become shell syntax when passed to a command runner.', fix: 'Pass the executable and each argument separately; avoid a shell and validate each value.', languages: ['ruby'] },
    { pattern: /\.unwrap\s*\(\s*\)/, severity: 'medium', category: 'correctness', title: 'Rust unwrap can panic', why: 'If this Result or Option is empty or an error, unwrap stops the current thread or program with a panic.', fix: 'Propagate the error with ?, or handle the error explicitly when recovery is possible.', languages: ['rust'] },
    { pattern: /\bCommand::new\s*\(\s*["'](?:sh|bash)["']\s*\)[\s\S]{0,120}?\.arg\s*\(\s*["']-c["']\s*\)/, severity: 'high', category: 'security', title: 'Rust launches a shell command string', why: 'A shell parses the following command text, so untrusted values can alter which commands run.', fix: 'Invoke the intended executable directly and pass validated values as separate arguments.', languages: ['rust'] },
    { pattern: /\b(?:BinaryFormatter|SoapFormatter)\b[\s\S]{0,200}?\.(?:Deserialize|DeserializeMethodResponse)\s*\(/, severity: 'critical', category: 'security', title: 'C# uses an unsafe object formatter', why: 'Legacy object formatters can instantiate attacker-controlled types while deserializing untrusted data.', fix: 'Replace the formatter with a constrained serializer such as System.Text.Json and validate the input.', languages: ['csharp'] },
    { pattern: /ServerCertificateCustomValidationCallback\s*=\s*[^;\n]*=>\s*true/, severity: 'high', category: 'security', title: 'C# accepts every TLS certificate', why: 'Accepting any server certificate removes the identity check that protects the connection from interception.', fix: 'Remove the permissive callback and validate the server certificate chain and expected hostname.', languages: ['csharp'] },
    { pattern: /\brm\s+-[^\n]*\s+\$(?:[A-Za-z_]\w*|\{[A-Za-z_]\w*\})(?![A-Za-z0-9_}])/, severity: 'high', category: 'security', title: 'Shell removal uses an unquoted variable', why: 'Word splitting and glob expansion can make rm target more paths than the variable was meant to name.', fix: 'Quote the variable and validate the resolved path before a destructive operation.', languages: ['shell'] },
    { pattern: /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:sh|bash)\b/, severity: 'high', category: 'security', title: 'Shell pipes downloaded content into execution', why: 'This executes remote content immediately without a review or integrity check.', fix: 'Download to a file, inspect it, verify its source and checksum, then run it deliberately.', languages: ['shell'] }
  ];

  const CPP_RULES = [
    { pattern: /^\s*using\s+namespace\s+[\w:]+\s*$/m, severity: 'high', category: 'correctness', title: 'Missing semicolon after using directive', why: 'A C++ using directive must end with a semicolon, otherwise compilation stops here.', fix: 'Add a semicolon after the namespace name.', languages: ['cpp'] },
    { pattern: /^\s*(?:(?:const|volatile|unsigned|signed|long|short|static|constexpr)\s+)*(?:(?:std::)?(?:string|bool|char|int|float|double)|[A-Za-z_]\w*(?:::\w+)*)\s*(?:[*&]+\s*)?\s+[A-Za-z_]\w*(?:\s*=\s*[^;{}]+)?\s*$/m, severity: 'high', category: 'correctness', title: 'Possible missing semicolon on declaration', why: 'This looks like a C++ variable declaration without its required terminating semicolon.', fix: 'Add a semicolon, then compile to confirm the declaration is valid.', languages: ['cpp'] },
    { pattern: /\b([A-Za-z_]\w*)\s*=\s*new\s+[\w:]+\s*\[[^\]]+\]\s*;[\s\S]*?\bdelete\s+(?!\[\s*\])\1\s*;/, severity: 'high', category: 'correctness', title: 'Array allocation uses scalar delete', why: 'Memory allocated with new[] must be released with delete[]. Using delete is undefined behavior.', fix: 'Pair the allocation with delete[] or use an owning container such as std::vector.', languages: ['cpp'] },
    { pattern: /^\s*(?:int|double|float|char)\s+[A-Za-z_]\w*\s*\[\s*[A-Za-z_]\w*\s*\]\s*;/m, severity: 'high', category: 'correctness', title: 'Variable-length array is not standard C++', why: 'Standard C++ requires array sizes to be compile-time constants; this declaration is a compiler extension at best.', fix: 'Use std::vector<T> for a runtime-sized array.', languages: ['cpp'] },
    { pattern: /\b(?:index|i|j|k)\s*<=\s*(?:\w*(?:count|length|size)|(?:\w+\.)?size\s*\(\s*\))/i, severity: 'high', category: 'correctness', title: 'Likely off-by-one array bound', why: 'A count or size is usually the first invalid zero-based index, so <= can access one element past the end.', fix: 'Check whether this should use < instead of <=.', languages: ['cpp'] },
    { pattern: /\bif\s*\(\s*[A-Za-z_]\w*\s*(?<![=!<>])=(?!=)/, severity: 'medium', category: 'correctness', title: 'Assignment used as a condition', why: 'This assigns to the variable and then tests the assigned value; it does not compare values.', fix: 'Use == if comparison was intended, or make the assignment explicit outside the condition.', languages: ['cpp'] },
    { pattern: /\bfor\s*\(\s*auto\s+(\w+)\s*=\s*(\w+)\.begin\(\)\s*;(?:(?:[^()]|\([^()]*\))*)\s*;\s*\+\+\1\s*\)[\s\S]{0,600}?\b\2\.erase\(\s*\1\s*\)/, severity: 'high', category: 'correctness', title: 'Iterator used after erase', why: 'Erasing a vector element invalidates that iterator; the loop then increments an invalid iterator.', fix: 'Assign the iterator returned by erase and do not increment it again for that iteration.', languages: ['cpp'] },
    { pattern: /\b(?:int|double|float|char)\s*\*\s*(\w+)\s*;[\s\S]{0,300}?\*\s*\1\s*=/, severity: 'high', category: 'correctness', title: 'Pointer may be used before initialization', why: 'This pointer declaration has no initial value before it is dereferenced.', fix: 'Initialize the pointer to a valid object, or use a value type or smart pointer.', languages: ['cpp'] },
  ];
  const LANGUAGE_NAMES = { cpp: 'C++', c: 'C', javascript: 'JavaScript', typescript: 'TypeScript', python: 'Python', java: 'Java', go: 'Go', php: 'PHP', sql: 'SQL', ruby: 'Ruby', rust: 'Rust', csharp: 'C#', shell: 'Shell' };

  const ALIASES = new Map([
    ['js', 'javascript'], ['javascript', 'javascript'], ['jsx', 'javascript'],
    ['ts', 'typescript'], ['typescript', 'typescript'], ['tsx', 'typescript'],
    ['py', 'python'], ['python', 'python'], ['python 3', 'python'],
    ['c', 'c'], ['c/c++', 'cpp'], ['c / c++', 'cpp'], ['c++', 'cpp'], ['cpp', 'cpp'],
    ['c#', 'csharp'], ['csharp', 'csharp'], ['cs', 'csharp'],
    ['bash', 'shell'], ['shell', 'shell'], ['sh', 'shell'],
    ['auto-detect', null], ['auto', null], ['text', null], ['unknown', null]
  ]);

  function normalizeLanguage(value) {
    const key = String(value || '').trim().toLowerCase();
    return ALIASES.has(key) ? ALIASES.get(key) : key || null;
  }

  function detectLanguage(code) {
    if (/^\s*(?:from\s+[\w.]+\s+import\b|import\s+[\w.]+(?:\s+as\s+\w+)?\s*$|def\s+\w+\s*\([^)]*\)\s*:\s*(?:#.*)?$|class\s+\w+(?:\([^)]*\))?\s*:\s*(?:#.*)?$)/m.test(code)) return 'python';
    if (/^\s*<\?php\b|^\s*\$_(?:GET|POST|REQUEST|COOKIE)\b/m.test(code)) return 'php';
    if (/^\s*(?:SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+(?:TABLE|VIEW|INDEX)|ALTER\s+TABLE|WITH\s+\w+\s+AS|EXECUTE\s+IMMEDIATE)\b/im.test(code)) return 'sql';
    if (/^\s*#!.*\b(?:ba|z|k)?sh\b/m.test(code) || /^\s*set\s+-o\s+(?:pipefail|nounset)\b/m.test(code)) return 'shell';
    if (/^\s*use\s+(?:std|crate)::|\bfn\s+main\s*\(|\bprintln!\s*\(/m.test(code)) return 'rust';
    if (/^\s*package\s+\w+|\bfunc\s+main\s*\(|:=/m.test(code)) return 'go';
    if (/^\s*using\s+System(?:\.\w+)*\s*;|\bConsole\.(?:Write|Read)\w*\s*\(|\bstatic\s+void\s+Main\s*\(/m.test(code)) return 'csharp';
    if (/^\s*import\s+java\.|\bpublic\s+(?:final\s+)?class\s+\w+|\bSystem\.out\.print(?:ln)?\s*\(|\bpublic\s+static\s+void\s+main\s*\(\s*String\s*\[/m.test(code)) return 'java';
    if (/^\s*require\s*['"]|^\s*puts\s+|\bdef\s+\w+\s*\n[\s\S]*^\s*end\s*$/m.test(code)) return 'ruby';
    if (/^\s*#\s*include\s*[<"](?:iostream|string|vector|memory|map|set|array|algorithm|utility)\b/m.test(code) || /\bstd::[A-Za-z_]\w*|\btemplate\s*<\s*(?:typename|class)\b|\busing\s+namespace\s+std\b|\bclass\s+\w+\s*[:{]/.test(code)) return 'cpp';
    if (/^\s*#\s*include\s*[<"](?:stdio\.h|stdlib\.h|string\.h|stdint\.h|stdbool\.h)\s*[>"]/m.test(code) || /\bint\s+main\s*\(/.test(code)) return 'c';
    if (/\binterface\s+\w+|\btype\s+\w+\s*=|:\s*(?:string|number|boolean)\b/.test(code)) return 'typescript';
    if (/\b(?:const|let|var)\s+[\w$]+|=>|\bfunction\s+[\w$]+\s*\(/.test(code)) return 'javascript';
    return null;
  }

  function maskCpp(code, keepStrings) {
    const chars = code.split('');
    let state = 'code';
    let escaped = false;
    for (let i = 0; i < code.length; i++) {
      const ch = code[i], next = code[i + 1];
      if (state === 'line') {
        if (ch === '\n' || ch === '\r') state = 'code';
        else if (ch !== '\r') chars[i] = ' ';
        continue;
      }
      if (state === 'block') {
        if (ch === '*' && next === '/') { chars[i] = chars[i + 1] = ' '; i++; state = 'code'; }
        else if (ch !== '\n' && ch !== '\r') chars[i] = ' ';
        continue;
      }
      if (state === 'single' || state === 'double') {
        if (!keepStrings && ch !== '\n' && ch !== '\r') chars[i] = ' ';
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if ((state === 'single' && ch === "'") || (state === 'double' && ch === '"')) state = 'code';
        continue;
      }
      if (ch === '/' && next === '/') { chars[i] = chars[i + 1] = ' '; i++; state = 'line'; }
      else if (ch === '/' && next === '*') { chars[i] = chars[i + 1] = ' '; i++; state = 'block'; }
      else if (ch === "'") { if (!keepStrings) chars[i] = ' '; state = 'single'; escaped = false; }
      else if (ch === '"') { if (!keepStrings) chars[i] = ' '; state = 'double'; escaped = false; }
    }
    return chars.join('');
  }

  function cppDiagnostics(code, lineAt) {
    const masked = maskCpp(code);
    const visible = maskCpp(code, true);
    const findings = [];
    const add = (offset, severity, category, title, why, fix) => findings.push({ line: lineAt(offset), severity, category, title, why, fix });
    const braceStack = [], bracePairs = new Map();
    for (let i = 0; i < masked.length; i++) {
      if (masked[i] === '{') braceStack.push(i);
      else if (masked[i] === '}' && braceStack.length) bracePairs.set(braceStack.pop(), i);
    }

    const classes = [];
    const classPattern = /\bclass\s+([A-Za-z_]\w*)[^;{}]*\{/g;
    let classMatch;
    while ((classMatch = classPattern.exec(masked)) !== null) {
      const open = classPattern.lastIndex - 1;
      const close = bracePairs.get(open);
      if (close === undefined) continue;
      const body = masked.slice(open + 1, close);
      const header = masked.slice(classMatch.index, open);
      const after = masked.slice(close + 1).trimStart();
      if (/^(?:class|struct|template|using|namespace|int\s+main\b|void\s+\w+\s*\(|double\s+\w+\s*\(|float\s+\w+\s*\(|bool\s+\w+\s*\(|char\s+\w+\s*\()/.test(after)) {
        add(close, 'high', 'correctness', 'Missing semicolon after class definition', 'A C++ class definition must end with a semicolon.', 'Add a semicolon after the closing brace.');
      }
      const base = header.match(/:\s*(?!(?:public|protected|private)\b)([A-Za-z_]\w*)/);
      if (base) add(classMatch.index, 'medium', 'correctness', 'Class inheritance defaults to private', `class ${classMatch[1]} inherits ${base[1]} privately unless an access level is written.`, 'Use public inheritance for an “is-a” relationship, or state the intended access level explicitly.');
      classes.push({ name: classMatch[1], start: classMatch.index, open, close, body });
      classPattern.lastIndex = close + 1;
    }

    for (const cls of classes) {
      const methodAccess = new Map();
      const methodPattern = /\b(?:void|bool|char|short|int|long|float|double|auto|[A-Za-z_]\w*(?:::\w*)?(?:<[^>\n]+>)?)\s+(\w+)\s*\([^;{}]*\)\s*(const\s*)?\{/g;
      let method;
      while ((method = methodPattern.exec(cls.body)) !== null) methodAccess.set(method[1], Boolean(method[2]));

      const constObjectPattern = new RegExp(`\\bconst\\s+${cls.name}\\s+(\\w+)\\b`, 'g');
      let object;
      while ((object = constObjectPattern.exec(masked)) !== null) {
        const callPattern = new RegExp(`\\b${object[1]}\\s*\\.\\s*(\\w+)\\s*\\(`, 'g');
        let call;
        while ((call = callPattern.exec(masked)) !== null) {
          if (methodAccess.has(call[1]) && !methodAccess.get(call[1])) add(call.index, 'high', 'correctness', 'Non-const method called on a const object', `${object[1]} is const, but ${call[1]} is not declared const and cannot be called on it.`, 'Mark the method const if it does not change the object, or remove const from the object if mutation is required.');
        }
      }

      const rawPointerPattern = /\b[A-Za-z_]\w*\s*\*\s*(\w+)\s*;/g;
      let pointer;
      while ((pointer = rawPointerPattern.exec(cls.body)) !== null) {
        const fieldName = pointer[1];
        if (!new RegExp(`\\b${fieldName}\\s*=\\s*new\\b`).test(cls.body)) continue;
        const copySpecialized = new RegExp(`\\b${cls.name}\\s*\\(\\s*const\\s+${cls.name}\\s*&|operator\\s*=\\s*\\(\\s*const\\s+${cls.name}\\s*&`).test(cls.body);
        if (copySpecialized) continue;
        const copyPattern = new RegExp(`\\b${cls.name}\\s+(\\w+)\\s*=\\s*(\\w+)\\s*;`, 'g');
        let copy;
        while ((copy = copyPattern.exec(masked)) !== null) add(copy.index, 'high', 'correctness', 'Owning raw pointer is copied shallowly', `A copy of ${cls.name} duplicates its allocated pointer; both objects can modify or free the same memory.`, 'Use an owning container such as std::vector, or define safe copy/move behavior for the class.');
      }
    }

    for (const child of classes) {
      const childHeader = masked.slice(child.start, child.open);
      const baseMatch = childHeader.match(/:\s*(?:(public|protected|private)\s+)?([A-Za-z_]\w*)/);
      if (!baseMatch) continue;
      const parent = classes.find((candidate) => candidate.name === baseMatch[2]);
      if (!parent) continue;
      const inheritanceAccess = baseMatch[1] || 'private';
      let access = 'private';
      for (const part of parent.body.split(/\b(public|protected|private)\s*:/)) {
        if (part === 'public' || part === 'protected' || part === 'private') { access = part; continue; }
        if (access !== 'private') continue;
        const fieldPattern = /^\s*(?:(?:std::)?[A-Za-z_]\w*(?:::\w*)?(?:<[^>\n]+>)?)(?:\s*[*&]+)?\s+([A-Za-z_]\w*)\s*;/gm;
        let field;
        while ((field = fieldPattern.exec(part)) !== null) {
          const use = new RegExp(`\\b${field[1]}\\b`).exec(child.body);
          if (use) add(child.open + 1 + use.index, 'high', 'correctness', 'Derived class accesses a private base member', `${field[1]} is private in ${parent.name}, so ${child.name} cannot access it directly.`, 'Expose the value through a suitable protected or public member function.');
        }
      }
      if (inheritanceAccess === 'private') {
        const publicMethods = new Set();
        access = 'private';
        const methodPattern = /\b(?:void|bool|char|short|int|long|float|double|auto|[A-Za-z_]\w*(?:::\w*)?(?:<[^>\n]+>)?)\s+(\w+)\s*\([^;{}]*\)\s*(?:const\s*)?(?:;|\{)/g;
        for (const part of parent.body.split(/\b(public|protected|private)\s*:/)) {
          if (part === 'public' || part === 'protected' || part === 'private') { access = part; continue; }
          if (access !== 'public') continue;
          let method;
          while ((method = methodPattern.exec(part)) !== null) publicMethods.add(method[1]);
        }
        const objectPattern = new RegExp(`\\b${child.name}\\s+(\\w+)\\s*(?:\\([^;{}]*\\))?`, 'g');
        let instance;
        while ((instance = objectPattern.exec(masked)) !== null) {
          for (const methodName of publicMethods) {
            const callPattern = new RegExp(`\\b${instance[1]}\\s*\\.\\s*${methodName}\\s*\\(`, 'g');
            const call = callPattern.exec(masked);
            if (call) add(call.index, 'high', 'correctness', 'Base method is inaccessible through private inheritance', `${methodName} is public on ${parent.name}, but ${child.name} inherits privately, so callers cannot use it through a ${child.name} object.`, 'Use public inheritance if the derived type should expose the base interface.');
          }
        }
      }
    }

    const localArrayPattern = /\b(?:int|double|float|char)\s+(\w+)\s*\[[^\]]+\]\s*;/g;
    const functionPattern = /\b([A-Za-z_]\w*)\s*\([^;{}]*\)\s*\{/g;
    const skipped = new Set(['if', 'for', 'while', 'switch', 'catch']);
    let fn;
    while ((fn = functionPattern.exec(masked)) !== null) {
      if (skipped.has(fn[1])) continue;
      const open = functionPattern.lastIndex - 1, close = bracePairs.get(open);
      if (close === undefined) continue;
      const body = masked.slice(open + 1, close);
      const bodyVisible = visible.slice(open + 1, close);
      localArrayPattern.lastIndex = 0;
      let local;
      while ((local = localArrayPattern.exec(body)) !== null) {
        const returned = new RegExp(`\\breturn\\s+${local[1]}\\s*;`).exec(body);
        if (returned) add(open + 1 + returned.index, 'critical', 'correctness', 'Function returns a local array', 'This returns a pointer to an array whose lifetime ends when the function returns, leaving a dangling pointer.', 'Return an owning container such as std::vector<int> instead of a local array.');
      }
      if (fn[1] === 'main') {
        const textReturn = /\breturn\s+["']/.exec(bodyVisible);
        if (textReturn) add(open + 1 + textReturn.index, 'high', 'correctness', 'main returns text instead of an integer', 'The C++ main function must return an integer status code, not a string literal.', 'Return an integer such as 0, and print any message separately.');
      }
    }

    const templatePattern = /template\s*<\s*typename\s+(\w+)\s*>\s*\1\s+(\w+)\s*\(\s*\1\s+\w+\s*,\s*\1\s+\w+\s*\)/g;
    let template;
    while ((template = templatePattern.exec(masked)) !== null) {
      const callPattern = new RegExp(`\\b${template[2]}\\s*\\(\\s*(-?\\d+(?:\\.\\d+)?)[fFlLuU]*\\s*,\\s*(-?\\d+(?:\\.\\d+)?)[fFlLuU]*\\s*\\)`, 'g');
      let call;
      while ((call = callPattern.exec(visible)) !== null) {
        const firstIsFloat = call[1].includes('.'), secondIsFloat = call[2].includes('.');
        if (firstIsFloat !== secondIsFloat) add(call.index, 'high', 'correctness', 'Template arguments have conflicting types', `${template[2]} requires both arguments to deduce the same type, but these numeric literals have different types.`, 'Convert both values to the intended common type, or change the template parameters to accept separate types.');
      }
    }

    const referencePattern = /\b(?:void|bool|char|short|int|long|float|double|auto|[A-Za-z_]\w*(?:::\w*)?)\s+(\w+)\s*\(([^;{}]*&[^;{}]*)\)\s*\{/g;
    let reference;
    while ((reference = referencePattern.exec(masked)) !== null) {
      if (/\bconst\b[^,)]*&/.test(reference[2])) continue;
      const callPattern = new RegExp(`\\b${reference[1]}\\s*\\(\\s*(?:[-+]?\\d+(?:\\.\\d+)?[fF]?|["'])`, 'g');
      const call = callPattern.exec(visible);
      if (call) add(call.index, 'high', 'correctness', 'Temporary passed to a non-const reference', `${reference[1]} takes a non-const lvalue reference, which cannot bind to this temporary value.`, 'Pass a named variable, or accept a const reference/value if mutation is not needed.');
    }

    const dynamicArrayPattern = /\b(\w+)\s*=\s*new\s+(?:bool|char|short|int|long|float|double)\s*\[[^\]]+\]\s*(\(\s*\)|\{\s*\})?\s*;/g;
    let allocation;
    while ((allocation = dynamicArrayPattern.exec(masked)) !== null) {
      if (allocation[2]) continue;
      const accessPattern = new RegExp('\\b' + allocation[1] + '\\s*\\[\\s*[^\\]]+\\s*\\]', 'g');
      let access;
      while ((access = accessPattern.exec(masked)) !== null) {
        const suffix = masked.slice(access.index + access[0].length).match(/^\s*/)[0];
        const next = masked[access.index + access[0].length + suffix.length];
        if (next === '=' && masked[access.index + access[0].length + suffix.length + 1] !== '=') continue;
        add(access.index, 'medium', 'correctness', 'Allocated array elements may be read before initialization', 'A dynamically allocated numeric array is not value-initialized here, but this code reads one of its elements. The value may be indeterminate until every element is assigned.', 'Value-initialize the array or make sure each element is written before any read.');
        break;
      }
    }

    const switchPattern = /\bswitch\s*\([^)]*\)\s*\{/g;
    let switchMatch;
    while ((switchMatch = switchPattern.exec(masked)) !== null) {
      const open = switchPattern.lastIndex - 1, close = bracePairs.get(open);
      if (close === undefined) continue;
      const body = masked.slice(open + 1, close);
      const declarationPattern = /\bcase\s+[^:]+:\s*(?:(?:const|unsigned|signed|long|short|static)\s+)*(?:int|double|float|char|bool|std::\w+)\s+\w+\s*=[^;]+;/g;
      let declaration;
      while ((declaration = declarationPattern.exec(body)) !== null) {
        if (/\bcase\s+[^:]+:/.test(body.slice(declaration.index + declaration[0].length))) add(open + 1 + declaration.index, 'high', 'correctness', 'Switch case jumps over a variable initialization', 'A later case label can jump past this initialized variable, which is not allowed in standard C++.', 'Wrap this case body in braces to give the variable its own scope.');
      }
    }

    return findings;
  }

  function isCommentOnly(line, language) {
    const text = line.trimStart();
    if (!text) return false;
    if (['python', 'shell', 'ruby'].includes(language)) return text.startsWith('#');
    if (language === 'php' && text.startsWith('#') && !text.startsWith('#[')) return true;
    if (language === 'sql') return text.startsWith('--') || text.startsWith('/*');
    return text.startsWith('//') || text.startsWith('/*') || text.startsWith('*');
  }

  function maskPythonStringsAndComments(code) {
    const chars = code.split('');
    for (let i = 0; i < code.length;) {
      const ch = code[i];
      if (ch === '#') {
        while (i < code.length && code[i] !== '\n' && code[i] !== '\r') chars[i++] = ' ';
        continue;
      }
      if (ch !== "'" && ch !== '"') { i++; continue; }

      const quote = ch;
      const triple = code[i + 1] === quote && code[i + 2] === quote;
      const width = triple ? 3 : 1;
      for (let j = i; j < i + width; j++) chars[j] = ' ';
      i += width;
      while (i < code.length) {
        if (code[i] === '\\') {
          chars[i++] = ' ';
          if (i < code.length) {
            if (code[i] !== '\n' && code[i] !== '\r') chars[i] = ' ';
            i++;
          }
          continue;
        }
        if (triple && code[i] === quote && code[i + 1] === quote && code[i + 2] === quote) {
          chars[i] = chars[i + 1] = chars[i + 2] = ' ';
          i += 3;
          break;
        }
        if (!triple && code[i] === quote) { chars[i++] = ' '; break; }
        if (code[i] === '\n' || code[i] === '\r') {
          if (!triple) break;
          i++;
          continue;
        }
        chars[i++] = ' ';
      }
    }
    return chars.join('');
  }

  function safeEdits(code, language) {
    let fixed = code;
    const changes = [];

    if (language === 'python') {
      const sourceLines = fixed.split(/(\r\n|\r|\n)/);
      const visibleLines = maskPythonStringsAndComments(fixed).split(/(\r\n|\r|\n)/);
      for (let i = 0; i < sourceLines.length; i += 2) {
        if (!/^[\t ]*except[\t ]*:[\t ]*$/.test(visibleLines[i])) continue;
        sourceLines[i] = sourceLines[i].replace(/^([\t ]*)except[\t ]*:/, '$1except Exception:');
      }
      const next = sourceLines.join('');
      if (next !== fixed) {
        fixed = next;
        changes.push('Suggested narrowing a bare Python exception handler to Exception; review the behavior before using it.');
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
    const lines = code.split(/\r\n|\r|\n/);
    if (lines.length > MAX_LINES) throw new RangeError(`Keep the review under ${MAX_LINES.toLocaleString()} lines.`);

    const language = normalizeLanguage(selectedLanguage) || detectLanguage(code);
    const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    const issueBuckets = [[], [], [], []];
    const categories = Object.fromEntries(CATEGORIES.map((category) => [category, 0]));
    const severityCounts = {};
    let totalFindings = 0;
    const recordFinding = (issue) => {
      totalFindings++;
      categories[issue.category] = (categories[issue.category] || 0) + 1;
      severityCounts[issue.severity] = (severityCounts[issue.severity] || 0) + 1;
      const rank = severityOrder[issue.severity] ?? 3;
      if (issueBuckets[rank].length < MAX_FINDINGS) issueBuckets[rank].push(issue);
    };
    const lineStarts = [0];
    for (let i = 0; i < code.length; i++) {
      const codeUnit = code.charCodeAt(i);
      if (codeUnit === 13) {
        if (code.charCodeAt(i + 1) === 10) i++;
        lineStarts.push(i + 1);
      } else if (codeUnit === 10) lineStarts.push(i + 1);
    }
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

    const rules = RULES.concat(LANGUAGE_RULES.filter((rule) => rule.languages.includes(language)));
    if (language === 'cpp') rules.push(...CPP_RULES);
    const activeRules = rules.filter((rule) => !rule.languages || (language && (rule.languages.includes(language) || (language === 'cpp' && rule.languages.includes('c')))));
    for (const rule of activeRules) {
      const flags = [...new Set((rule.pattern.flags.replace(/[gy]/g, '') + 'g').split(''))].join('');
      const matcher = new RegExp(rule.pattern.source, flags);
      const seenLines = new Set();
      let match;
      while ((match = matcher.exec(code)) !== null) {
        const line = lineAt(match.index);
        if (seenLines.has(line)) continue;
        const text = lines[line - 1] || '';
        if (!rule.includeComments && isCommentOnly(text, language)) continue;
        seenLines.add(line);
        recordFinding({ line, severity: rule.severity, category: rule.category, title: rule.title, why: rule.why, fix: rule.fix });
        if (match[0].length === 0) matcher.lastIndex++;
      }
    }

    if (language === 'cpp') cppDiagnostics(code, lineAt).forEach(recordFinding);

    lines.forEach((line, index) => {
      if (line.length > 140) recordFinding({ line: index + 1, severity: 'low', category: 'quality', title: 'Very long line', why: 'Long lines are harder to scan and review.', fix: 'Break the expression into named steps.' });
    });
    const issues = issueBuckets.flat().sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity] || a.line - b.line || a.title.localeCompare(b.title)).slice(0, MAX_FINDINGS);
    const omittedFindings = totalFindings - issues.length;

    const edits = safeEdits(code, language);
    const languageLabel = language ? `Likely language: ${LANGUAGE_NAMES[language] || language}. ` : 'Language not detected; only cross-language patterns ran. ';
    const checksRun = activeRules.length + (language === 'cpp' ? CPP_DIAGNOSTIC_COUNT : 0) + 1;
    const summary = totalFindings
      ? languageLabel + 'Found ' + totalFindings + ' heuristic finding' + (totalFindings === 1 ? '' : 's') + ' across ' + checksRun + ' applicable local checks.' + (omittedFindings ? ' Showing the ' + issues.length + ' highest-priority notes.' : '') + ' Review each note in context; this is not a compiler or proof of correctness.'
      : languageLabel + 'No known patterns matched across ' + checksRun + ' applicable local checks. This is not a correctness score, compiler result, or proof of safety.';

    return {
      summary,
      categories,
      severityCounts,
      issues,
      omittedFindings,
      checksRun,
      fixed_code: edits.code,
      changes: edits.changes,
      local: true,
      language: language || 'unknown'
    };
  }

  const api = Object.freeze({ review, ruleCount: RULES.length + LANGUAGE_RULES.length + CPP_RULES.length + CPP_DIAGNOSTIC_COUNT + 1, maxChars: MAX_CHARS, maxLines: MAX_LINES, maxFindings: MAX_FINDINGS });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RedquillReview = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
