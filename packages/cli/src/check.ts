import { readdir, readFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { parse } from "yaml";
import { validateText, type Problem } from "./validate.js";

// `invariantly check` links tests to rules by the `[INV-NN]` marker in their names.
// It only reads files: it never writes, never imports or runs the code it scans,
// and makes no network call (INV-05, INV-06).

/** A test (or suite) whose name carries at least one `[INV-NN]` marker. */
export interface TestLink {
  id: string;
  /** Path relative to the registry's directory, with `/` separators. */
  file: string;
  line: number;
  test: string;
  /** `false` when the test or an enclosing suite is skipped or todo. */
  active: boolean;
}

export interface UntestedRule {
  id: string;
  /** Location of the rule in the registry, e.g. "/rules/3". */
  path: string;
  /** How many skipped or todo tests carry this rule's marker. */
  skipped: number;
}

export interface CheckResult {
  file: string;
  ok: boolean;
  ruleCount: number;
  /** Registry problems, exactly as `validate` reports them. */
  problems: Problem[];
  testFileCount: number;
  untested: UntestedRule[];
  unknownMarkers: TestLink[];
  links: TestLink[];
}

/** A `describe`/`it`/`test` call found in a test file. */
export interface FoundTest {
  kind: "suite" | "test";
  name: string;
  line: number;
  active: boolean;
  /** Markers in this call's own name. */
  ownMarkers: string[];
  /** Own markers plus those of enclosing suites. */
  markers: string[];
}

const TEST_FILE = /\.(test|spec)\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const SKIP_DIRS = new Set(["node_modules", "dist", "build", "coverage"]);
const MARKER = /\[(INV-[0-9]{2,})\]/g;

/**
 * Validates the registry, then links every test file under the registry's directory to its rules.
 * Throws only when the registry or a directory cannot be read (the CLI turns that into exit 2).
 */
export async function checkFile(file: string, schema: object): Promise<CheckResult> {
  const text = await readFile(file, "utf8");
  const registry = validateText(text, schema, file);
  const empty = { testFileCount: 0, untested: [], unknownMarkers: [], links: [] };
  if (!registry.ok) return { ...registry, ...empty };

  const rules = (parse(text) as { rules: { id: string }[] }).rules;
  const ids = new Set(rules.map((r) => r.id));
  const root = dirname(file);
  const testFiles = await findTestFiles(root);

  const links: TestLink[] = [];
  const unknownMarkers: TestLink[] = [];
  for (const path of testFiles) {
    const source = await readFile(path, "utf8");
    const rel = relative(root, path).split(sep).join("/");
    for (const t of findTests(source)) {
      if (t.kind === "test") {
        for (const id of t.markers) links.push({ id, file: rel, line: t.line, test: t.name, active: t.active });
      }
      for (const id of t.ownMarkers) {
        if (!ids.has(id)) unknownMarkers.push({ id, file: rel, line: t.line, test: t.name, active: t.active });
      }
    }
  }

  const untested: UntestedRule[] = [];
  rules.forEach((rule, index) => {
    const mine = links.filter((l) => l.id === rule.id);
    if (!mine.some((l) => l.active)) {
      untested.push({ id: rule.id, path: `/rules/${index}`, skipped: mine.length });
    }
  });

  return {
    ...registry,
    ok: untested.length === 0 && unknownMarkers.length === 0,
    testFileCount: testFiles.length,
    untested,
    unknownMarkers,
    links: links.filter((l) => ids.has(l.id)),
  };
}

/** Lists test files below `root`, skipping dependencies, build output, dot-directories and symlinks. */
async function findTestFiles(root: string): Promise<string[]> {
  const found: string[] = [];
  const walk = async (dir: string): Promise<void> => {
    const entries = await readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!entry.name.startsWith(".") && !SKIP_DIRS.has(entry.name)) await walk(path);
      } else if (entry.isFile() && TEST_FILE.test(entry.name)) {
        found.push(path);
      }
    }
  };
  await walk(root);
  return found;
}

// ---------------------------------------------------------------------------
// A small, tolerant scanner for vitest/jest-style test files. It reads the
// source as text — it never evaluates it — and finds `describe`/`it`/`test`
// calls whose first argument is a string literal.

type Token = { type: "id" | "str" | "punct"; value: string; line: number };

const SUITES = new Set(["describe", "suite", "fdescribe"]);
const TESTS = new Set(["it", "test", "fit"]);
const ALWAYS_SKIPPED = new Set(["xdescribe", "xit", "xtest"]);
const INACTIVE_MODIFIERS = new Set(["skip", "todo"]);
const REGEX_AFTER = new Set(["return", "typeof", "case", "do", "else", "in", "of", "new", "delete", "void", "throw", "instanceof", "yield", "await"]);
const CLOSE: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

/** Finds every test and suite call in a test file. Never evaluates the source. */
export function findTests(source: string): FoundTest[] {
  const tokens = tokenize(source);
  const found: FoundTest[] = [];
  type Frame = { close: string; active: boolean; markers: string[] };
  const stack: Frame[] = [{ close: "", active: true, markers: [] }];
  const pending = new Map<number, Omit<Frame, "close">>();

  for (let k = 0; k < tokens.length; k++) {
    const tok = tokens[k]!;
    const top = stack[stack.length - 1]!;
    if (tok.type === "punct") {
      const close = CLOSE[tok.value];
      if (close) {
        stack.push({ close, ...(pending.get(k) ?? { active: top.active, markers: top.markers }) });
      } else if (stack.length > 1 && tok.value === top.close) {
        stack.pop();
      }
      continue;
    }

    const base = tok.value;
    if (tok.type !== "id" || !(SUITES.has(base) || TESTS.has(base) || ALWAYS_SKIPPED.has(base))) continue;
    if (tokens[k - 1]?.value === ".") continue; // obj.it(…) is not a test call

    // Follow the call chain: it.skip(…), test.each([…])(…), describe.skipIf(x)(…).
    const modifiers: string[] = [];
    let j = k + 1;
    let call = -1;
    while (j < tokens.length) {
      const t = tokens[j]!;
      const next = tokens[j + 1];
      if (t.type === "punct" && t.value === "." && next?.type === "id") {
        modifiers.push(next.value);
        j += 2;
      } else if (t.type === "punct" && t.value === "(") {
        const end = matchingParen(tokens, j);
        const after = tokens[end + 1];
        if (end > 0 && after?.type === "punct" && (after.value === "(" || after.value === ".")) {
          j = end + 1; // arguments of a modifier such as .each([...]) — the test call follows
          continue;
        }
        call = j;
        break;
      } else {
        break;
      }
    }
    if (call < 0) continue;

    const nameTok = tokens[call + 1];
    const name = nameTok?.type === "str" ? nameTok.value : "";
    const ownMarkers = [...name.matchAll(MARKER)].map((m) => m[1]!);
    const markers = [...new Set([...top.markers, ...ownMarkers])];
    const isSuite = SUITES.has(base) || base === "xdescribe";
    // A test given only its name (no function) is a todo.
    const noBody = !isSuite && nameTok?.type === "str" && tokens[call + 2]?.value === ")";
    const active =
      top.active && !ALWAYS_SKIPPED.has(base) && !modifiers.some((m) => INACTIVE_MODIFIERS.has(m)) && !noBody;

    found.push({ kind: isSuite ? "suite" : "test", name, line: tok.line, active, ownMarkers, markers });
    pending.set(call, { active, markers });
  }
  return found;
}

function matchingParen(tokens: Token[], open: number): number {
  let depth = 0;
  for (let i = open; i < tokens.length; i++) {
    const v = tokens[i]!;
    if (v.type !== "punct") continue;
    if (v.value === "(") depth++;
    else if (v.value === ")" && --depth === 0) return i;
  }
  return -1;
}

/** Splits source into identifiers, string literals and punctuation; drops comments and whitespace. */
function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  const braces: ("{" | "${")[] = [];
  const templates: Token[] = [];
  let i = 0;
  let line = 1;
  const n = src.length;

  const regexAllowed = (): boolean => {
    const prev = tokens[tokens.length - 1];
    if (!prev) return true;
    if (prev.type === "str") return false;
    if (prev.type === "id") return REGEX_AFTER.has(prev.value);
    return prev.value !== ")" && prev.value !== "]" && prev.value !== "}";
  };

  // Reads template text into `tok` until the closing backtick or a `${`.
  const scanTemplate = (tok: Token): void => {
    while (i < n) {
      const c = src[i]!;
      if (c === "\\") {
        tok.value += src[i + 1] ?? "";
        if (src[i + 1] === "\n") line++;
        i += 2;
      } else if (c === "`") {
        i++;
        templates.pop();
        return;
      } else if (c === "$" && src[i + 1] === "{") {
        tok.value += "${…}";
        braces.push("${");
        i += 2;
        return;
      } else {
        if (c === "\n") line++;
        tok.value += c;
        i++;
      }
    }
    templates.pop();
  };

  while (i < n) {
    const c = src[i]!;
    if (c === "\n") {
      line++;
      i++;
    } else if (c === " " || c === "\t" || c === "\r" || c === "\f" || c === "\v" || c === "﻿") {
      i++;
    } else if (c === "/" && src[i + 1] === "/") {
      while (i < n && src[i] !== "\n") i++;
    } else if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      const stop = end < 0 ? n : end + 2;
      for (let k = i; k < stop; k++) if (src[k] === "\n") line++;
      i = stop;
    } else if (c === '"' || c === "'") {
      const tok: Token = { type: "str", value: "", line };
      i++;
      while (i < n && src[i] !== c && src[i] !== "\n") {
        if (src[i] === "\\") {
          tok.value += src[i + 1] ?? "";
          if (src[i + 1] === "\n") line++;
          i += 2;
        } else {
          tok.value += src[i];
          i++;
        }
      }
      i++;
      tokens.push(tok);
    } else if (c === "`") {
      const tok: Token = { type: "str", value: "", line };
      tokens.push(tok);
      templates.push(tok);
      i++;
      scanTemplate(tok);
    } else if (c === "}" && braces[braces.length - 1] === "${") {
      braces.pop();
      i++;
      const tok = templates[templates.length - 1];
      if (tok) scanTemplate(tok);
    } else if (c === "/" && regexAllowed()) {
      let inClass = false;
      i++;
      while (i < n && src[i] !== "\n") {
        const r = src[i]!;
        if (r === "\\") i++;
        else if (r === "[") inClass = true;
        else if (r === "]") inClass = false;
        else if (r === "/" && !inClass) break;
        i++;
      }
      i++;
      while (i < n && /[a-z]/i.test(src[i]!)) i++;
      tokens.push({ type: "str", value: "", line });
    } else if (/[A-Za-z_$0-9]/.test(c)) {
      const start = i;
      while (i < n && /[\w$.]/.test(src[i]!) && !(src[i] === "." && !/[0-9]/.test(c))) i++;
      tokens.push({ type: "id", value: src.slice(start, i), line });
    } else {
      if (c === "{") braces.push("{");
      else if (c === "}") braces.pop();
      tokens.push({ type: "punct", value: c, line });
      i++;
    }
  }
  return tokens;
}

// ---------------------------------------------------------------------------
// A small scanner for pytest test files. Like the vitest scanner it reads the
// source as text — it never imports, compiles or runs it — and finds
// decorators, `def`/`async def`/`class` scopes and `pytestmark` assignments.

/** A collected pytest test (`kind: "test"`) or test class (`kind: "suite"`). */
export interface PytestTest extends FoundTest {
  /** An otherwise active test carrying `skipif`: its coverage depends on a runtime condition. */
  conditional: boolean;
  /** Names of literal `pytest.mark.NAME` marks on the test, its classes and its module. */
  marks: string[];
}

/** The first lexical fault in a Python file (one-based line and column). */
export interface LexicalFault {
  line: number;
  column: number;
  message: string;
}

/** Where an invariant marker is written: a decorated `def`/`class`, or a `pytestmark` line. */
interface MarkerSite {
  ids: string[];
  line: number;
  name: string;
  active: boolean;
}

interface PytestScan {
  tests: PytestTest[];
  sites: MarkerSite[];
  fault?: LexicalFault;
}

type PyToken = { type: "name" | "str" | "num" | "op"; value: string; line: number; column: number; prefix: string };
type PyLine = { indent: number; tokens: PyToken[] };

/** Last dotted names that make a test, class or module inactive, whatever the prefix. */
const INACTIVATING = new Set(["skip", "xfail", "skipIf", "skipUnless", "expectedFailure"]);
const PY_CLOSE: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
const PY_NAME_START = /[\p{L}_]/u;
const PY_NAME = /[\p{L}\p{N}_]/u;
const STRING_PREFIX = /^(?:[rRbBuUfFtT]|[rR][bBfFtT]|[bBfFtT][rR])$/;
const PY_OPS = ["**=", "//=", ">>=", "<<=", "...", "->", ":=", "==", "!=", "<=", ">=", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "@=", "**", "//", "<<", ">>"];

/** Finds every collected pytest test and test class in a Python file. Never evaluates the source. */
export function findPytestTests(source: string): PytestTest[] {
  return scanPytest(source).tests;
}

class Fault {
  constructor(readonly fault: LexicalFault) {}
}

/**
 * Splits Python source into logical lines of tokens (names, strings, numbers, operators).
 * Comments are dropped; bracket depth and `\` continuations join physical lines.
 * Stops at the first unterminated string or unbalanced bracket; the logical line in
 * progress at that point is dropped.
 */
function tokenizePython(src: string): { lines: PyLine[]; fault?: LexicalFault } {
  const lines: PyLine[] = [];
  let current: PyToken[] = [];
  let indent = 0;
  const brackets: PyToken[] = [];
  const n = src.length;
  let i = 0;
  let line = 1;
  let lineStart = 0;

  const newline = (at: number): void => {
    line++;
    lineStart = at + 1;
  };
  const push = (tok: PyToken, start: number): void => {
    if (current.length === 0) {
      indent = 0;
      for (let k = lineStart; k < start; k++) indent = src[k] === "\t" ? indent + 8 - (indent % 8) : indent + 1;
    }
    current.push(tok);
  };
  const flush = (): void => {
    if (current.length > 0) lines.push({ indent, tokens: current });
    current = [];
  };

  // Reads a string literal starting at the quote at `i`; returns its value (escapes approximated).
  const scanString = (prefix: string, startLine: number, startColumn: number): string => {
    const q = src[i]!;
    const triple = src.startsWith(q + q + q, i);
    const raw = /r/i.test(prefix);
    const formatted = /[ft]/i.test(prefix);
    const unterminated = (): Fault => new Fault({ line: startLine, column: startColumn, message: "unterminated string" });
    i += triple ? 3 : 1;
    let value = "";
    for (;;) {
      if (i >= n) throw unterminated();
      const c = src[i]!;
      if (c === "\\") {
        const next = src[i + 1] ?? "";
        if (next === "\r" && src[i + 2] === "\n") {
          newline(i + 2);
          i += 3;
          continue;
        }
        if (next === "\n") newline(i + 1);
        value += raw ? c + next : next;
        i += 2;
      } else if (triple ? src.startsWith(q + q + q, i) : c === q) {
        i += triple ? 3 : 1;
        return value;
      } else if (c === "\n") {
        if (!triple) throw unterminated();
        newline(i);
        value += c;
        i++;
      } else if (formatted && c === "{") {
        if (src[i + 1] === "{") {
          value += "{";
          i += 2;
        } else {
          i++;
          if (!scanField()) throw unterminated();
          value += "{…}";
        }
      } else {
        value += c;
        i++;
      }
    }
  };

  // Skips an f-string replacement field after its `{`; false when the source ends first.
  const scanField = (): boolean => {
    let depth = 0;
    while (i < n) {
      const c = src[i]!;
      if (c === "\n") {
        newline(i);
        i++;
      } else if (c === "'" || c === '"') {
        scanString("", line, i - lineStart + 1);
      } else if (PY_NAME_START.test(c)) {
        const start = i;
        while (i < n && PY_NAME.test(src[i]!)) i++;
        const word = src.slice(start, i);
        if ((src[i] === "'" || src[i] === '"') && STRING_PREFIX.test(word)) scanString(word, line, start - lineStart + 1);
      } else if (c === "(" || c === "[" || c === "{") {
        depth++;
        i++;
      } else if (c === ")" || c === "]" || (c === "}" && depth > 0)) {
        depth--;
        i++;
      } else if (c === "}") {
        i++;
        return true;
      } else if (c === ":" && depth === 0) {
        // Format spec: literal text up to the closing brace, with nested fields.
        i++;
        while (i < n && src[i] !== "}") {
          if (src[i] === "{") {
            i++;
            if (!scanField()) return false;
          } else {
            if (src[i] === "\n") newline(i);
            i++;
          }
        }
        if (i >= n) return false;
        i++;
        return true;
      } else {
        i++;
      }
    }
    return false;
  };

  try {
    while (i < n) {
      const c = src[i]!;
      const column = i - lineStart + 1;
      if (c === "\n") {
        newline(i);
        i++;
        if (brackets.length === 0) flush();
      } else if (c === " " || c === "\t" || c === "\r" || c === "\f" || c === "\v" || c === "﻿") {
        i++;
      } else if (c === "#") {
        while (i < n && src[i] !== "\n") i++;
      } else if (c === "\\" && (src[i + 1] === "\n" || (src[i + 1] === "\r" && src[i + 2] === "\n"))) {
        i += src[i + 1] === "\n" ? 1 : 2;
        newline(i);
        i++;
      } else if (c === "'" || c === '"') {
        const start = i;
        const startLine = line;
        const value = scanString("", line, column);
        push({ type: "str", value, line: startLine, column, prefix: "" }, start);
      } else if (PY_NAME_START.test(c)) {
        const start = i;
        while (i < n && PY_NAME.test(src[i]!)) i++;
        const word = src.slice(start, i);
        if ((src[i] === "'" || src[i] === '"') && STRING_PREFIX.test(word)) {
          const startLine = line;
          const value = scanString(word, line, column);
          push({ type: "str", value, line: startLine, column, prefix: word.toLowerCase() }, start);
        } else {
          push({ type: "name", value: word, line, column, prefix: "" }, start);
        }
      } else if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
        const start = i;
        while (i < n && /[\w.]/.test(src[i]!)) i++;
        push({ type: "num", value: src.slice(start, i), line, column, prefix: "" }, start);
      } else {
        const op = PY_OPS.find((o) => src.startsWith(o, i)) ?? c;
        const tok: PyToken = { type: "op", value: op, line, column, prefix: "" };
        if (PY_CLOSE[op]) {
          brackets.push(tok);
        } else if (op === ")" || op === "]" || op === "}") {
          const open = brackets.pop();
          if (!open || PY_CLOSE[open.value] !== op) throw new Fault({ line, column, message: `unmatched '${op}'` });
        }
        push(tok, i);
        i += op.length;
      }
    }
    const open = brackets[0];
    if (open) return { lines, fault: { line: open.line, column: open.column, message: `'${open.value}' was never closed` } };
    flush();
    return { lines };
  } catch (error) {
    if (error instanceof Fault) return { lines, fault: error.fault };
    throw error;
  }
}

/** A decorator or `pytestmark` entry: `a.b.c` or `a.b.c(…)`. */
interface Mark {
  /** Last dotted name, e.g. `skip` for `pytest.mark.skip`. */
  last: string;
  /** `NAME` when spelled literally `pytest.mark.NAME`. */
  literal?: string;
  /** Rule ids of a literal `pytest.mark.invariant(…)`. */
  ids: string[];
  line: number;
}

interface PyScope {
  kind: "module" | "class" | "def";
  name: string;
  line: number;
  indent: number;
  parent?: PyScope;
  children: PyScope[];
  decorators: Mark[];
  pytestmark: Mark[];
  /** `__test__ = False` in the body. */
  notCollected: boolean;
  hasInit: boolean;
  testCaseBase: boolean;
}

/** Index of the bracket closing the one at `open`, or -1. */
function closing(tokens: PyToken[], open: number, end = tokens.length): number {
  let depth = 0;
  for (let k = open; k < end; k++) {
    const t = tokens[k]!;
    if (t.type !== "op") continue;
    if (PY_CLOSE[t.value]) depth++;
    else if ((t.value === ")" || t.value === "]" || t.value === "}") && --depth === 0) return k;
  }
  return -1;
}

/** Splits `tokens[start, end)` at top-level commas. */
function splitArgs(tokens: PyToken[], start: number, end: number): [number, number][] {
  const parts: [number, number][] = [];
  let depth = 0;
  let from = start;
  for (let k = start; k < end; k++) {
    const v = tokens[k]!;
    if (v.type === "op" && PY_CLOSE[v.value]) depth++;
    else if (v.type === "op" && (v.value === ")" || v.value === "]" || v.value === "}")) depth--;
    else if (v.type === "op" && v.value === "," && depth === 0) {
      if (k > from) parts.push([from, k]);
      from = k + 1;
    }
  }
  if (end > from) parts.push([from, end]);
  return parts;
}

/** Reads a dotted name at `start`; returns its parts and the index after it. */
function dottedName(tokens: PyToken[], start: number, end: number): { parts: string[]; next: number } {
  const parts: string[] = [];
  let k = start;
  if (tokens[k]?.type !== "name" || k >= end) return { parts, next: k };
  parts.push(tokens[k]!.value);
  k++;
  while (k + 1 < end && tokens[k]!.value === "." && tokens[k + 1]!.type === "name") {
    parts.push(tokens[k + 1]!.value);
    k += 2;
  }
  return { parts, next: k };
}

function readMark(tokens: PyToken[], start: number, end: number, line: number): Mark | undefined {
  const { parts, next } = dottedName(tokens, start, end);
  if (parts.length === 0) return undefined;
  const literal = parts.length === 3 && parts[0] === "pytest" && parts[1] === "mark" ? parts[2] : undefined;
  const ids: string[] = [];
  if (literal === "invariant" && tokens[next]?.value === "(") {
    const close = closing(tokens, next, end);
    if (close > 0) {
      for (const [a, b] of splitArgs(tokens, next + 1, close)) {
        const arg = tokens.slice(a, b);
        // Positional string literals, implicitly concatenated; f-strings and bytes are not ids.
        if (arg.every((t) => t.type === "str" && !/[bft]/.test(t.prefix))) ids.push(arg.map((t) => t.value).join(""));
      }
    }
  }
  return { last: parts[parts.length - 1]!, literal, ids, line };
}

/** Marks assigned by `pytestmark = mark` or `pytestmark = [mark, …]` / `(mark, …)`. */
function readPytestmark(tokens: PyToken[]): Mark[] | undefined {
  if (tokens[0]?.value !== "pytestmark") return undefined;
  let k = 1;
  if (tokens[k]?.value === ":") {
    while (k < tokens.length && tokens[k]!.value !== "=") k++;
  }
  if (tokens[k]?.value !== "=") return undefined;
  const start = k + 1;
  const line = tokens[0].line;
  const first = tokens[start];
  if (first && (first.value === "[" || first.value === "(") && closing(tokens, start) === tokens.length - 1) {
    return splitArgs(tokens, start + 1, tokens.length - 1)
      .map(([a, b]) => readMark(tokens, a, b, line))
      .filter((m): m is Mark => m !== undefined);
  }
  const mark = readMark(tokens, start, tokens.length, line);
  return mark ? [mark] : [];
}

/** True for a module-level `pytest.skip(…, allow_module_level=True)` or `raise …SkipTest`. */
function skipsModule(tokens: PyToken[]): boolean {
  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k]!;
    if (t.type === "name" && t.value === "raise") {
      const { parts } = dottedName(tokens, k + 1, tokens.length);
      if (parts[parts.length - 1] === "SkipTest") return true;
    }
    if (t.value === "pytest" && tokens[k + 1]?.value === "." && tokens[k + 2]?.value === "skip" && tokens[k + 3]?.value === "(") {
      const close = closing(tokens, k + 3);
      for (let a = k + 4; a < (close < 0 ? tokens.length : close) - 2; a++) {
        if (tokens[a]!.value === "allow_module_level" && tokens[a + 1]!.value === "=" && tokens[a + 2]!.value === "True") return true;
      }
    }
  }
  return false;
}

function scanPytest(source: string): PytestScan {
  const { lines, fault } = tokenizePython(source);
  const scope = (kind: PyScope["kind"], name: string, line: number, indent: number, parent?: PyScope): PyScope => ({
    kind, name, line, indent, parent, children: [], decorators: [], pytestmark: [], notCollected: false, hasInit: false, testCaseBase: false,
  });
  const module = scope("module", "", 0, -1);
  const stack: PyScope[] = [module];
  let pending: Mark[] = [];
  let moduleSkipped = false;

  for (const { indent, tokens } of lines) {
    while (stack.length > 1 && indent <= stack[stack.length - 1]!.indent) stack.pop();
    const owner = stack[stack.length - 1]!;
    const head = tokens[0]!;

    if (head.value === "@") {
      const mark = readMark(tokens, 1, tokens.length, head.line);
      if (mark) pending.push(mark);
      continue;
    }
    const at = head.value === "async" && tokens[1]?.value === "def" ? 1 : 0;
    const keyword = tokens[at]!.value;
    if ((keyword === "def" || keyword === "class") && tokens[at + 1]?.type === "name") {
      const name = tokens[at + 1]!.value;
      const s = scope(keyword, name, head.line, indent, owner);
      s.decorators = pending;
      if (keyword === "class" && tokens[at + 2]?.value === "(") {
        const close = closing(tokens, at + 2);
        for (const [a, b] of splitArgs(tokens, at + 3, close < 0 ? tokens.length : close)) {
          const { parts, next } = dottedName(tokens, a, b);
          if (next === b && parts[parts.length - 1]?.endsWith("TestCase")) s.testCaseBase = true;
        }
      }
      if (keyword === "def" && name === "__init__" && owner.kind === "class") owner.hasInit = true;
      owner.children.push(s);
      stack.push(s);
      pending = [];
      continue;
    }
    pending = [];
    if (owner.kind !== "def") {
      const marks = readPytestmark(tokens);
      if (marks) owner.pytestmark.push(...marks);
      if (head.value === "__test__" && tokens[1]?.value === "=" && tokens[2]?.value === "False" && tokens.length === 3) {
        owner.notCollected = true;
      }
    }
    if (owner === module && skipsModule(tokens)) moduleSkipped = true;
  }

  const tests: PytestTest[] = [];
  const sites: MarkerSite[] = [];
  const isInactive = (marks: Mark[]): boolean => moduleSkipped || marks.some((m) => INACTIVATING.has(m.last));
  const ids = (marks: Mark[]): string[] => [...new Set(marks.flatMap((m) => m.ids))];

  const visit = (s: PyScope, inherited: Mark[], path: string[], collected: boolean): void => {
    const own = [...s.decorators, ...s.pytestmark];
    const marks = [...inherited, ...own];
    const name = s.kind === "module" ? "" : [...path, s.name].join("::");
    const active = !isInactive(marks);
    if (s.kind !== "module" && ids(s.decorators).length > 0) {
      sites.push({ ids: ids(s.decorators), line: s.line, name, active });
    }
    for (const m of s.pytestmark) {
      if (m.ids.length > 0) sites.push({ ids: m.ids, line: m.line, name: [...path, ...(name ? [s.name] : []), "pytestmark"].join("::"), active });
    }

    let eligible = false;
    if (s.kind === "class") {
      eligible = collected && !s.notCollected && ((s.name.startsWith("Test") && !s.hasInit) || s.testCaseBase);
    } else if (s.kind === "def") {
      eligible = collected && s.name.startsWith("test");
    }
    if (eligible) {
      tests.push({
        kind: s.kind === "class" ? "suite" : "test",
        name,
        line: s.line,
        active,
        ownMarkers: ids(own),
        markers: ids(marks),
        conditional: active && marks.some((m) => m.last === "skipif"),
        marks: [...new Set(marks.flatMap((m) => (m.literal ? [m.literal] : [])))],
      });
    }
    const childCollected = s.kind === "module" ? !s.notCollected : s.kind === "class" && eligible;
    for (const child of s.children) visit(child, marks, s.kind === "module" ? [] : [...path, s.name], childCollected);
  };
  visit(module, [], [], true);
  return { tests, sites, fault };
}
