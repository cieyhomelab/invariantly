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
