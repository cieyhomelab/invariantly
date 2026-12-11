import type { ChildProcess, SpawnOptions } from "node:child_process";
import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { analyze, checkSources, loadPrompt, MESSAGES, printable, type AnalyzeDeps } from "../src/analyze.js";
import type { Candidate } from "../src/candidates.js";
import type { Probe } from "../src/doctor.js";

// Unit tests of `analyze` with a fake probe, an in-memory spawner and fake file-system
// seams: no process is ever started. Every run goes through `deps()`, which always sets
// all three runner seams, so a test can never fall back to the real probe or `spawn`.
// `openRepo` reads a real temporary directory holding a minimal `.git/objects/`.

const PROMPT = new URL("../prompts/candidates-v3.md", import.meta.url);
/** First 12 hex digits of the SHA-256 of prompts/candidates-v3.md. Edit the prompt → update this pin and decide whether it is v4. */
const PROMPT_PIN = "529e7e6776cd";
const CLAUDE = "/fake/bin/claude";

const candidate = (source: string, statement = "A promise"): Candidate => ({
  statement,
  source,
  sourceKind: "documented",
  evidence: [`${source}:1 quoted`],
  rationale: "Users rely on it.",
  lens: "7",
});
const envelope = (candidates: Candidate[], extra: object = {}) =>
  JSON.stringify({ type: "result", is_error: false, result: "done", permission_denials: [], structured_output: { candidates }, ...extra });

function fakeProbe(options: { platform?: string; executable?: boolean } = {}) {
  const calls: string[] = [];
  const probe: Probe = {
    platform: options.platform ?? "linux",
    async statExecutable(path) {
      calls.push(`stat ${path}`);
      return options.executable ?? path === CLAUDE;
    },
    async runVersion(path) {
      calls.push(`version ${path}`);
      return { ok: true, stdout: "2.1.211 (Claude Code)\n" };
    },
  };
  return { probe, calls };
}

class FakeChild extends EventEmitter {
  stdin = new PassThrough();
  stdout = new PassThrough();
  stderr = new PassThrough();
  exited = false;
  prompt = "";
  constructor() {
    super();
    this.stdin.on("data", (chunk: Buffer) => (this.prompt += chunk.toString("utf8")));
  }
  kill(signal: string) {
    this.finish(null, "", signal);
    return true;
  }
  finish(code: number | null, stdout = "", signal: string | null = null) {
    if (this.exited) return;
    this.exited = true;
    this.stdout.end(stdout);
    this.stderr.end("raw stderr text that must never be printed");
    setImmediate(() => this.emit("exit", code, signal));
  }
}

type Behaviour = ((child: FakeChild) => void) | "hang";
function fakeSpawner(behaviour: Behaviour) {
  const spawned: Array<{ path: string; args: readonly string[]; options: SpawnOptions; prompt: () => string }> = [];
  const spawner = (path: string, args: readonly string[], options: SpawnOptions) => {
    const child = new FakeChild();
    spawned.push({ path, args, options, prompt: () => child.prompt });
    child.stdin.on("finish", () => {
      if (behaviour !== "hang") behaviour(child);
    });
    return child as unknown as ChildProcess;
  };
  return { spawner, spawned };
}
const exitWith = (code: number, stdout: string): Behaviour => (child) => setImmediate(() => child.finish(code, stdout));

/** A temporary repository root: `.git/objects/` is all `openRepo` needs. */
function repo(files: Record<string, string> = { "README.md": "# demo\n" }) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "invariantly-analyze-unit-")));
  mkdirSync(join(root, ".git", "objects"), { recursive: true });
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(root, name, ".."), { recursive: true });
    writeFileSync(join(root, name), text);
  }
  return root;
}

interface Run {
  exitCode: number;
  stdout: string[];
  stderr: string[];
  /** stderr lines and spawns, in the order they happened. */
  events: string[];
  spawned: ReturnType<typeof fakeSpawner>["spawned"];
  probeCalls: string[];
  lstatCalls: string[];
  readdirCalls: string[];
}

async function run(dir: string, behaviour: Behaviour, options: { json?: boolean; env?: Record<string, string>; probe?: { platform?: string; executable?: boolean }; promptUrl?: URL; timeoutMs?: number } = {}): Promise<Run> {
  const events: string[] = [];
  const stderr: string[] = [];
  const { probe, calls: probeCalls } = fakeProbe(options.probe);
  const fake = fakeSpawner(behaviour);
  const lstatCalls: string[] = [];
  const readdirCalls: string[] = [];
  const { lstat, readdir } = await import("node:fs/promises");
  const deps: AnalyzeDeps = {
    env: { PATH: "/fake/bin", HOME: "/fake/home", ...options.env },
    probe,
    spawner: (path, args, opts) => {
      events.push("spawn");
      return fake.spawner(path, args, opts);
    },
    lstat: (path) => {
      lstatCalls.push(path);
      return lstat(path);
    },
    readdir: (path) => {
      readdirCalls.push(path);
      return readdir(path);
    },
    stderr: (line) => {
      stderr.push(line);
      events.push(`stderr ${line}`);
    },
    promptUrl: options.promptUrl ?? PROMPT,
    ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
  };
  const result = await analyze(dir, { json: options.json ?? false }, deps);
  return { ...result, stderr, events, spawned: fake.spawned, probeCalls, lstatCalls, readdirCalls };
}

describe("the versioned prompt", () => {
  it("is pinned by hash, has the interface-contract lens and no longer drops 'purely technical' promises (D30)", async () => {
    const bytes = readFileSync(PROMPT);
    expect(createHash("sha256").update(bytes).digest("hex").slice(0, 12)).toBe(PROMPT_PIN);
    const text = bytes.toString("utf8");
    expect(text).toContain("7. Interface contracts:");
    expect(text).not.toContain("purely technical");
    expect(await loadPrompt(PROMPT)).toEqual({ prompt: text, promptVersion: `candidates-v3+${PROMPT_PIN}` });
  });

  it("is copied byte for byte into dist/prompts by the build", () => {
    expect(readFileSync(new URL("../dist/prompts/candidates-v3.md", import.meta.url)).equals(readFileSync(PROMPT))).toBe(true);
  });
});

describe("printable", () => {
  it("removes CSI and OSC sequences, C0 and C1 controls and bidirectional controls", () => {
    expect(printable("a\x1b[2Jb\x1b[1;31mc\x1b[0m")).toBe("abc");
    expect(printable("a\x1b]0;title\x07b\x1b]8;;https://x.invalid\x1b\\c")).toBe("abc");
    expect(printable("a\x00b\x07c\x7fd\x85e\x9bf")).toBe("abcdef");
    expect(printable("a\u202eb\u2066c\u2069d\u200ee\u200ff\u061cg\u202ah")).toBe("abcdefgh");
  });

  it("turns tab, CR and LF into a space and collapses runs of spaces", () => {
    expect(printable("a\tb\r\nc   d\n\n e")).toBe("a b c d e");
    expect(printable("  padded  ")).toBe("padded");
  });

  it("cuts to the limit, the last character being …", () => {
    const long = printable("x".repeat(5_000));
    expect(Array.from(long)).toHaveLength(2_000);
    expect(long.endsWith("…")).toBe(true);
    expect(printable("x".repeat(2_000))).toBe("x".repeat(2_000));
    expect(printable("abcdef", 4)).toBe("abc…");
  });
});

describe("checkSources", () => {
  const root = "/repo";
  const fs = (entries: Record<string, "file" | "dir" | "symlink" | "ENOTDIR" | "EACCES">) => {
    const calls: string[] = [];
    return {
      calls,
      lstat: async (path: string) => {
        calls.push(path);
        const kind = entries[path];
        if (kind === undefined) throw Object.assign(new Error("missing"), { code: "ENOENT" });
        if (kind === "ENOTDIR" || kind === "EACCES") throw Object.assign(new Error(kind), { code: kind });
        return { isSymbolicLink: () => kind === "symlink" };
      },
    };
  };

  it("[INV-17] drops a lexically outside source without any file-system call", async () => {
    const outside = ["", "a\x07b", "a\\b", "docs\\x.md", "/etc/passwd", "C:/x", "c:x", "..", "../x", "a/../../x", "./../x", "../x:12", "/abs:3-9"];
    const f = fs({});
    const { kept, warnings } = await checkSources(root, outside.map((s) => candidate(s)), f);
    expect(kept).toEqual([]);
    expect(f.calls).toEqual([]);
    expect(warnings).toHaveLength(outside.length);
    expect(warnings[4]).toBe('source-outside: candidate 5: source "/etc/passwd" is outside the repository; dropped');
    expect(warnings[1]).toBe('source-outside: candidate 2: source "ab" is outside the repository; dropped');
    for (const w of warnings) expect(w).toMatch(/^source-outside: candidate \d+: source ".*" is outside the repository; dropped$/);
  });

  it("[INV-17] keeps inside sources, lstat'ing each segment from the root and never following a symlink", async () => {
    const f = fs({ "/repo/README.md": "file", "/repo/docs": "dir", "/repo/docs/a.md": "file", "/repo/link": "symlink", "/repo/README.md/x": "ENOTDIR", "/repo/locked": "EACCES" });
    const sources = ["README.md", "README.md:12", "README.md:3-9", "./docs/a.md", "docs//a.md", "docs/gone.md", "link/file.md", "README.md/x", "locked/y", "docs/../README.md", "."];
    const { kept, warnings } = await checkSources(root, sources.map((s) => candidate(s)), f);
    expect(kept.map((c) => c.source)).toEqual(sources);
    expect(warnings).toEqual([
      'source-missing: candidate 6: source "docs/gone.md" was not found in the repository; kept',
      'source-unverified: candidate 7: source "link/file.md" goes through a symbolic link; not followed',
      'source-missing: candidate 8: source "README.md/x" was not found in the repository; kept',
      'source-unverified: candidate 9: source "locked/y" could not be checked (EACCES); kept',
    ]);
    expect(f.calls).not.toContain("/repo/link/file.md");
    expect(f.calls.filter((p) => !p.startsWith("/repo/"))).toEqual([]);
    expect(f.calls.slice(0, 3)).toEqual(["/repo/README.md", "/repo/README.md", "/repo/README.md"]);
  });

  it("quotes a source in a warning through printable(), cut to 200 characters", async () => {
    const { warnings } = await checkSources(root, [candidate(`/\x1b[2J${"y".repeat(500)}`)], fs({}));
    const quoted = /source "(.*)" is outside/.exec(warnings[0]!)![1]!;
    expect(Array.from(quoted)).toHaveLength(200);
    expect(quoted.startsWith("/yyy")).toBe(true);
    expect(quoted.endsWith("…")).toBe(true);
  });
});

describe("analyze", () => {
  const sourced = [candidate("README.md", "Exit codes are stable"), candidate("../x.md"), candidate("docs/gone.md")];

  it("[INV-18] success: one job with the prompt, the notice first, then candidates; exit 0", async () => {
    const root = repo();
    const r = await run(root, exitWith(0, envelope(sourced)));
    expect(r.exitCode).toBe(0);
    expect(r.spawned).toHaveLength(1);
    expect(r.spawned[0]!.path).toBe(CLAUDE);
    expect(r.spawned[0]!.options.cwd).toBe(root);
    expect(r.spawned[0]!.prompt()).toBe(readFileSync(PROMPT, "utf8"));
    expect(r.events.slice(0, 5)).toEqual([...MESSAGES.notice(root).map((l) => `stderr ${l}`), "spawn"]);
    expect(r.stderr.slice(4)).toEqual([
      '⚠ source-outside: candidate 2: source "../x.md" is outside the repository; dropped',
      '⚠ source-missing: candidate 3: source "docs/gone.md" was not found in the repository; kept',
    ]);
    expect(r.stdout).toEqual([
      `Candidate rules for ${root}: a draft to review; nothing was written`,
      "",
      "1. Exit codes are stable",
      "   source:   README.md (documented)",
      "   lens:     7",
      "   why:      Users rely on it.",
      "   evidence: README.md:1 quoted",
      "",
      "2. A promise",
      "   source:   docs/gone.md (documented)",
      "   lens:     7",
      "   why:      Users rely on it.",
      "   evidence: docs/gone.md:1 quoted",
      "",
      `✔ 2 candidate rule(s), prompt candidates-v3+${PROMPT_PIN}. Nothing was written.`,
      "  Rules the agent missed must come from you.",
    ]);
  });

  it("[INV-18] --json prints exactly the E03 report, with the warnings in it and not on stderr", async () => {
    const root = repo();
    const r = await run(root, exitWith(0, envelope(sourced)), { json: true });
    expect(r.exitCode).toBe(0);
    expect(r.stdout).toHaveLength(1);
    const doc = JSON.parse(r.stdout[0]!);
    expect(doc).toEqual({
      schemaVersion: 1,
      promptVersion: `candidates-v3+${PROMPT_PIN}`,
      candidates: [sourced[0], sourced[2]],
      warnings: [
        'source-outside: candidate 2: source "../x.md" is outside the repository; dropped',
        'source-missing: candidate 3: source "docs/gone.md" was not found in the repository; kept',
      ],
    });
    expect(Object.keys(doc)).toEqual(["schemaVersion", "promptVersion", "candidates", "warnings"]);
    expect(r.stderr).toEqual(MESSAGES.notice(root));
  });

  it("[INV-17] exits 1 with stdout empty when every source is outside", async () => {
    for (const json of [true, false]) {
      const r = await run(repo(), exitWith(0, envelope([candidate("/etc/passwd"), candidate("../../x")])), { json });
      expect(r.exitCode).toBe(1);
      expect(r.stdout).toEqual([]);
      expect(r.stderr.at(-1)).toBe("✖ analyze: every candidate named a source outside the repository; none was used");
      expect(r.stderr.filter((l) => l.startsWith("⚠ source-outside"))).toHaveLength(2);
      expect(r.lstatCalls).toEqual([]);
    }
  });

  it("[INV-18] maps every runner failure to its exit code with stdout empty, in both modes", async () => {
    const cases: Array<[string, Behaviour, { env?: Record<string, string>; probe?: { platform?: string; executable?: boolean } }, number, string]> = [
      ["invalid-output", exitWith(0, "hello"), {}, 1, "could not be used"],
      ["empty", exitWith(0, envelope([])), {}, 1, "no candidate rules"],
      ["denied-tool", exitWith(0, envelope([candidate("README.md")], { permission_denials: [{ tool_name: "Bash" }] })), {}, 1, "not allowed to use"],
      ["agent-error", exitWith(1, JSON.stringify({ is_error: true, result: "boom" })), {}, 2, "before returning a result"],
      ["not-signed-in", exitWith(1, JSON.stringify({ is_error: true, result: "Not logged in" })), {}, 2, "not signed in"],
      ["missing", exitWith(0, envelope(sourced)), { probe: { executable: false } }, 2, "invariantly doctor"],
      ["unsupported-platform", exitWith(0, envelope(sourced)), { probe: { platform: "win32" } }, 2, "Windows"],
    ];
    for (const [kind, behaviour, options, code, text] of cases) {
      for (const json of [true, false]) {
        const r = await run(repo(), behaviour, { ...options, json });
        expect(r.exitCode, `${kind} ${json}`).toBe(code);
        expect(r.stdout, kind).toEqual([]);
        expect(r.stderr.join("\n"), kind).toContain(text);
        expect(r.stderr.join("\n"), kind).not.toMatch(/boom|Not logged in|raw stderr/);
      }
    }
  });

  it("[INV-18] stops a hanging agent at the timeout given through the unit seam: exit 2, stdout empty", async () => {
    const started = Date.now();
    const r = await run(repo(), "hang", { timeoutMs: 500, json: true });
    expect(r.exitCode).toBe(2);
    expect(r.stdout).toEqual([]);
    expect(r.stderr.at(-1)).toContain("no result within 500 ms");
    expect(Date.now() - started).toBeLessThan(5_000);
  });

  it("[INV-12] in CI prints the runner's CI message and nothing else, and touches nothing", async () => {
    for (const ci of ["true", "1", "yes"]) {
      const r = await run("/nonexistent/dir", exitWith(0, envelope(sourced)), { env: { CI: ci } });
      expect(r.exitCode).toBe(2);
      expect(r.stdout).toEqual([]);
      expect(r.stderr[0]).toBe(`✖ claude runner: not available in CI (CI=${ci})`);
      expect(r.stderr.join("\n")).not.toContain("ℹ analyze");
      expect([...r.spawned, ...r.probeCalls, ...r.lstatCalls, ...r.readdirCalls]).toEqual([]);
    }
  });

  it("[INV-18] exits 2 without starting anything for a missing directory, a file, a non-repository or an empty repository", async () => {
    const root = repo();
    const plain = realpathSync(mkdtempSync(join(tmpdir(), "invariantly-analyze-plain-")));
    writeFileSync(join(plain, "a.md"), "x\n");
    const empty = realpathSync(mkdtempSync(join(tmpdir(), "invariantly-analyze-empty-")));
    mkdirSync(join(empty, ".git", "objects"), { recursive: true });
    const cases: Array<[string, string]> = [
      [join(root, "nope"), `✖ analyze: ${join(root, "nope")} does not exist`],
      [join(root, "README.md"), `✖ analyze: ${join(root, "README.md")} is not a directory`],
      [plain, `✖ analyze: no git repository found at or above ${plain}`],
      [empty, `✖ analyze: nothing to analyse in ${empty}: it holds only .git`],
    ];
    for (const [dir, line] of cases) {
      const r = await run(dir, exitWith(0, envelope(sourced)));
      expect(r.exitCode, dir).toBe(2);
      expect(r.stdout).toEqual([]);
      expect(r.stderr).toEqual([line]);
      expect(r.spawned).toEqual([]);
      expect(r.probeCalls).toEqual([]);
    }
  });

  it("[INV-18] exits 2 for a missing prompt file (a broken install) before the notice", async () => {
    const r = await run(repo(), exitWith(0, envelope(sourced)), { promptUrl: pathToFileURL("/nonexistent/prompts/candidates-v3.md") });
    expect(r.exitCode).toBe(2);
    expect(r.stdout).toEqual([]);
    expect(r.stderr).toEqual(MESSAGES.brokenInstall("/nonexistent/prompts/candidates-v3.md"));
    expect(r.spawned).toEqual([]);
  });

  it("analyses the work-tree root that contains a subdirectory", async () => {
    const root = repo({ "docs/a.md": "x\n" });
    const r = await run(join(root, "docs"), exitWith(0, envelope([candidate("docs/a.md")])), { json: true });
    expect(r.exitCode).toBe(0);
    expect(r.spawned[0]!.options.cwd).toBe(root);
    expect(r.readdirCalls).toEqual([root]);
  });

  it("strips hostile text from every printed field", async () => {
    const hostile = { ...candidate("README.md", `\x1b[2Jtitle\x1b]0;x\x07\r\u202e${"z".repeat(5_000)}`), rationale: "a\x1b[31mb", lens: "7\u2066", evidence: ["e\x00\n1", "e2\x9b"] };
    const r = await run(repo(), exitWith(0, envelope([hostile])));
    expect(r.exitCode).toBe(0);
    const out = r.stdout.join("\n");
    expect(out).not.toMatch(/[\x00-\x09\x0b-\x1f\x7f-\x9f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/);
    expect(r.stdout[2]!.slice(3).startsWith("title z")).toBe(true);
    expect(Array.from(r.stdout[2]!.slice(3))).toHaveLength(2_000);
    expect(r.stdout).toContain("   evidence: e 1");
    expect(r.stdout).toContain("             e2");
  });
});
