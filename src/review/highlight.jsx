// Lightweight, dependency-free, XSS-safe syntax highlighter returning React
// elements only (no dangerouslySetInnerHTML). Built for editorial code views
// in Specimen and ReviewDesk.

const KEYWORDS = new Set([
  'import', 'from', 'export', 'default', 'as', 'def', 'return', 'class', 'struct',
  'function', 'const', 'let', 'var', 'if', 'elif', 'else', 'for', 'while', 'do',
  'switch', 'case', 'break', 'continue', 'try', 'except', 'catch', 'finally',
  'throw', 'raise', 'with', 'async', 'await', 'yield', 'new', 'this', 'self',
  'super', 'public', 'private', 'protected', 'static', 'void', 'int', 'float',
  'double', 'char', 'bool', 'boolean', 'string', 'auto', 'fn', 'mut', 'pub',
  'impl', 'trait', 'enum', 'match', 'package', 'func', 'defer', 'go', 'chan',
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'UPDATE', 'DELETE', 'JOIN',
  'AND', 'OR', 'NOT', 'ORDER', 'BY', 'GROUP', 'LIMIT', 'VALUES', 'SET',
  'select', 'from', 'where', 'insert', 'into', 'update', 'delete', 'join',
  'True', 'False', 'None', 'true', 'false', 'null', 'undefined', 'nil', 'pass',
  'include', 'using', 'namespace', 'template', 'typename', 'sizeof', 'typeof',
]);

const TOKEN_RE =
  /(\/\/.*$|#.*$|--\s.*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b(?=\s*\())|(\b[A-Za-z_][A-Za-z0-9_]*\b)|([=+\-*/<>!&|?:;.,()[\]{}]+)/gm;

export function highlightLine(line) {
  if (!line) return ' ';
  const out = [];
  let last = 0;
  let k = 0;
  TOKEN_RE.lastIndex = 0;
  let m;
  while ((m = TOKEN_RE.exec(line)) !== null) {
    if (m.index > last) {
      out.push(line.slice(last, m.index));
    }
    const [text, comment, str, num, fnCall, ident, op] = m;
    if (comment) {
      out.push(<span key={k++} className="tk-com">{text}</span>);
    } else if (str) {
      out.push(<span key={k++} className="tk-str">{text}</span>);
    } else if (num) {
      out.push(<span key={k++} className="tk-num">{text}</span>);
    } else if (fnCall) {
      out.push(
        <span key={k++} className={KEYWORDS.has(text) ? 'tk-kw' : 'tk-fn'}>
          {text}
        </span>
      );
    } else if (ident) {
      if (KEYWORDS.has(text)) {
        out.push(<span key={k++} className="tk-kw">{text}</span>);
      } else {
        out.push(text);
      }
    } else if (op) {
      out.push(<span key={k++} className="tk-op">{text}</span>);
    }
    last = m.index + text.length;
  }
  if (last < line.length) {
    out.push(line.slice(last));
  }
  return out;
}
