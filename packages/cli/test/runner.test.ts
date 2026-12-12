import type { ChildProcess, SpawnOptions } from "node:child_process";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { PassThrough } from "node:stream";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Probe, VersionRun } from "../src/doctor.js";
import {
  DEFAULT_TIMEOUT_MS,
  FAILURE_KINDS,
  KILL_GRACE_MS,
  MAX_STDOUT_BYTES,
  RUN_ARGS,
  RUN_ARGS_LINKS,
  describeFailure,
  exitCodeFor,
  runAgents,
  type RunnerDeps,
  type RunnerFailure,
  type RunOptions,
} from "../src/runner.js";

// Unit tests of the runner with a fake probe and an in-memory spawner: no process
// is ever started. Every call goes through `deps()`, which fails when a seam is missing,
// so a test can never fall back to the real probe or the real `spawn`.

const CLAUDE = "/fake/bin/claude";
const CWD = "/fake/repo";

const candidate = (statement = "Orders are never deleted") => ({
  statement,
  source: "docs/orders.md",
  sourceKind: "documented",
  evidence: ["docs/orders.md:3 orders are kept"],
  rationale: "Audits need every order.",
  lens: "data",
});
const envelope = (extra: object = {}) => JSON.stringify({ type: "result", is_error: false, result: "done", permission_denials: [], structured_output: { candidates: [candidate()] }, ...extra });

function fakeProbe(options: { platform?: string; executable?: boolean; version?: VersionRun } = {}) {
  const calls: string[] = [];
  const probe: Probe = {
    platform: options.platform ?? "linux",
    async statExecutable(path) {
      calls.push(`stat ${path}`);
      return options.executable ?? path === CLAUDE;
    },
    async runVersion(path) {
      calls.push(`version ${path}`);
      return options.version ?? { ok: true, stdout: "2.1.211 (Claude Code)\n" };
    },
  };
  return { probe, calls };
}

/** An in-memory child process; `behave` decides what it does once its stdin is closed. */
class FakeChild extends EventEmitter {
  stdin = new PassThrough();
  stdout = new PassThrough();
  stderr = new PassThrough();
  signals: string[] = [];
  exited = false;
  prompt = "";
  constructor(private onKill: (child: FakeChild, signal: string) => void) {
    super();
    this.stdin.on("data", (chunk: Buffer) => (this.prompt += chunk.toString("utf8")));
  }
  kill(signal: string) {
    this.signals.push(signal);
    this.onKill(this, signal);
    return true;
  }
  /** Write `stdout`, end the pipes and exit. */
  finish(code: number | null, stdout = "", signal: string | null = null) {
    if (this.exited) return;
    this.exited = true;
    this.stdout.end(stdout);
    this.stderr.end("raw stderr text that must never be printed");
    setImmediate(() => this.emit("exit", code, signal));
  }
}

type Behaviour = (child: FakeChild) => void;
const succeed = (stdout = envelope(), delayMs = 0): Behaviour => (child) => setTimeout(() => child.finish(0, stdout), delayMs);
const exitWith = (code: number, stdout = ""): Behaviour => (child) => setImmediate(() => child.finish(code, stdout));
const hang: Behaviour = () => {};
const dieOn = (signal: string) => (child: FakeChild, received: string) => {
  if (received === signal || received === "SIGKILL") child.finish(null, "", received);
};

function fakeSpawner(behaviour: Behaviour | { pick: (prompt: string) => Behaviour }, onKill = dieOn("SIGTERM")) {
  const children: FakeChild[] = [];
  const spawned: Array<{ path: string; args: readonly string[]; options: SpawnOptions; at: number }> = [];
  let alive = 0;
  let maxAlive = 0;
  const spawner = (path: string, args: readonly string[], options: SpawnOptions) => {
    spawned.push({ path, args, options, at: Date.now() });
    const child = new FakeChild(onKill);
    children.push(child);
    alive += 1;
    maxAlive = Math.max(maxAlive, alive);
    child.once("exit", () => (alive -= 1));
    child.stdin.on("finish", () => {
      (typeof behaviour === "function" ? behaviour : behaviour.pick(child.prompt))(child);
    });
    return child as unknown as ChildProcess;
  };
  return { spawner, children, spawned, maxAlive: () => maxAlive };
}

/** Per-prompt behaviour, for jobs that must act differently. */
const byPrompt = (map: Record<string, Behaviour>) => ({ pick: (prompt: string) => map[prompt] ?? succeed() });

/** All three seams are required; a missing one fails the test instead of reaching a real process. */
function deps(seams: Partial<RunnerDeps>): RunnerDeps {
  for (const key of ["env", "probe", "spawner"] as const) if (seams[key] === undefined) throw new Error(`test deps: ${key} is missing`);
  return seams as RunnerDeps;
}

const env = (extra: Record<string, string> = {}) => ({ PATH: "/fake/bin", HOME: "/fake/home", ...extra });
const jobs = (...prompts: string[]) => prompts.map((prompt) => ({ prompt }));
const opts = (extra: Partial<RunOptions> = {}): RunOptions => ({ cwd: CWD, ...extra });

afterEach(() => {
  vi.useRealTimers();
});

describe("runner: CI and environment", () => {
  it.each(["true", "1", "yes", "TRUE"])("[INV-12] with CI=%s returns ci before any lookup or start", async (ci) => {
    const { probe, calls } = fakeProbe();
    const s = fakeSpawner(succeed());
    const result = await runAgents(jobs("p"), opts(), deps({ env: env({ CI: ci }), probe, spawner: s.spawner }));
    expect(result).toEqual({ ok: false, failure: { kind: "ci", ci } });
    expect(exitCodeFor(result)).toBe(2);
    expect(calls).toEqual([]);
    expect(s.spawned).toEqual([]);
  });

  it("[INV-12] checks CI even before options", async () => {
    const { probe, calls } = fakeProbe();
    const s = fakeSpawner(succeed());
    const result = await runAgents([], opts({ parallel: 9 }), deps({ env: env({ CI: "true" }), probe, spawner: s.spawner }));
    expect(result.ok === false && result.failure.kind).toBe("ci");
    expect(calls).toEqual([]);
  });

  it.each(["false", "0", "", "FALSE"])("[INV-12] with CI=%j proceeds as when CI is unset", async (ci) => {
    const { probe } = fakeProbe();
    const s = fakeSpawner(succeed());
    const result = await runAgents(jobs("p"), opts(), deps({ env: env({ CI: ci }), probe, spawner: s.spawner }));
    expect(result.ok).toBe(true);
    expect(s.spawned).toHaveLength(1);
  });

  it.each([
    ["unsupported-platform", { platform: "win32" }],
    ["missing", { executable: false }],
    ["unusable", { version: { ok: false, reason: "`--version` exited with code 3" } as VersionRun }],
    ["unusable", { version: { ok: true, stdout: "\n" } as VersionRun }],
  ] as const)("[INV-16] maps doctor status to %s, exit 2, without starting an agent", async (kind, probeOptions) => {
    const { probe } = fakeProbe(probeOptions);
    const s = fakeSpawner(succeed());
    const result = await runAgents(jobs("p"), opts(), deps({ env: env(), probe, spawner: s.spawner }));
    expect(result.ok === false && result.failure.kind).toBe(kind);
    expect(exitCodeFor(result)).toBe(2);
    expect(s.spawned).toEqual([]);
  });
});

describe("runner: options", () => {
  it.each([0, 3, 1.5, "2", Number.NaN, -1, null, Infinity])("[INV-14] rejects parallel %j with bad-options before any lookup", async (parallel) => {
    const { probe, calls } = fakeProbe();
    const s = fakeSpawner(succeed());
    const result = await runAgents(jobs("p"), opts({ parallel }), deps({ env: env(), probe, spawner: s.spawner }));
    expect(result.ok === false && result.failure.kind).toBe("bad-options");
    expect(exitCodeFor(result)).toBe(2);
    expect(calls).toEqual([]);
    expect(s.spawned).toEqual([]);
  });

  it.each([0, -5, 1.5, "100", Number.NaN])("[INV-16] rejects timeoutMs %j with bad-options", async (timeoutMs) => {
    const { probe, calls } = fakeProbe();
    const s = fakeSpawner(succeed());
    const result = await runAgents(jobs("p"), opts({ timeoutMs }), deps({ env: env(), probe, spawner: s.spawner }));
    expect(result.ok === false && result.failure.kind).toBe("bad-options");
    expect(calls).toEqual([]);
  });

  it("[INV-16] rejects an empty job list and a job without a prompt", async () => {
    const { probe } = fakeProbe();
    const s = fakeSpawner(succeed());
    for (const list of [[], [{}], [{ prompt: 1 }]] as never[]) {
      const result = await runAgents(list, opts(), deps({ env: env(), probe, spawner: s.spawner }));
      expect(result.ok === false && result.failure.kind).toBe("bad-options");
    }
    expect(s.spawned).toEqual([]);
  });
});

describe("runner: invocation", () => {
  it("[INV-11] spawns the path diagnose resolved with exactly RUN_ARGS, no shell, the same env object, the prompt on stdin", async () => {
    const { probe, calls } = fakeProbe();
    const s = fakeSpawner(succeed());
    const theEnv = env({ ANTHROPIC_API_KEY: "sentinel-key" });
    const result = await runAgents(jobs("the prompt"), opts(), deps({ env: theEnv, probe, spawner: s.spawner }));
    expect(result.ok).toBe(true);
    expect(calls).toEqual([`stat ${CLAUDE}`, `version ${CLAUDE}`]);
    expect(s.spawned).toHaveLength(1);
    const [{ path, args, options }] = s.spawned as [(typeof s.spawned)[number]];
    expect(path).toBe(CLAUDE);
    expect(args).toBe(RUN_ARGS);
    expect(options).toEqual({ cwd: CWD, env: theEnv, shell: false, stdio: ["pipe", "pipe", "pipe"] });
    expect(options.env).toBe(theEnv);
    expect(theEnv).toEqual(env({ ANTHROPIC_API_KEY: "sentinel-key" }));
    expect(s.children[0]!.prompt).toBe("the prompt");
    expect(JSON.stringify(result)).not.toContain("sentinel-key");
  });

  it("[INV-11] RUN_ARGS is the frozen list from the spec", () => {
    expect(Object.isFrozen(RUN_ARGS)).toBe(true);
    expect(RUN_ARGS.filter((_, i) => RUN_ARGS[i - 1] !== "--json-schema")).toEqual([
      "-p",
      "--output-format",
      "json",
      "--json-schema",
      "--tools",
      "Read,Grep,Glob",
      "--disallowedTools",
      "mcp__*",
      "--permission-mode",
      "dontAsk",
      "--strict-mcp-config",
      "--setting-sources",
      "user",
      "--no-session-persistence",
    ]);
    expect(JSON.parse(RUN_ARGS[RUN_ARGS.indexOf("--json-schema") + 1]!)).toMatchObject({ type: "object", required: ["candidates"] });
  });

  it("[INV-11] runner.ts imports only child_process, doctor and candidates, and names no credential location", () => {
    const source = readFileSync(fileURLToPath(new URL("../src/runner.ts", import.meta.url)), "utf8");
    const imports = [...source.matchAll(/^\s*import\s[^;]*?from\s+["']([^"']+)["']/gm)].map((m) => m[1]);
    expect(new Set(imports)).toEqual(new Set(["node:child_process", "./doctor.js", "./candidates.js"]));
    expect(source).not.toMatch(/\bimport\s*\(|\brequire\s*\(/);
    expect(source).not.toMatch(/node:fs|homedir|\bHOME\b|(?<![\w-])\.claude|keychain|auth\s+(status|login)/i);
    for (const flag of ["--bare", "--settings ", "--model", "--add-dir", "--dangerously-skip-permissions", "--max-budget-usd"]) {
      expect(source).not.toContain(`"${flag.trim()}"`);
    }
  });
});

describe("runner: pool and retries", () => {
  it("[INV-14] runs one agent at a time by default", async () => {
    const { probe } = fakeProbe();
    const s = fakeSpawner(succeed(envelope(), 20));
    const result = await runAgents(jobs("a", "b", "c"), opts(), deps({ env: env(), probe, spawner: s.spawner }));
    expect(result.ok).toBe(true);
    expect(s.spawned).toHaveLength(3);
    expect(s.maxAlive()).toBe(1);
  });

  it("[INV-14] runs two at once with parallel: 2, never more", async () => {
    const { probe } = fakeProbe();
    const s = fakeSpawner(succeed(envelope(), 20));
    const result = await runAgents(jobs("a", "b", "c", "d"), opts({ parallel: 2 }), deps({ env: env(), probe, spawner: s.spawner }));
    expect(result.ok).toBe(true);
    expect(s.spawned).toHaveLength(4);
    expect(s.maxAlive()).toBe(2);
  });

  it("[INV-14] caps two concurrent calls at two agents in total", async () => {
    const { probe } = fakeProbe();
    const s = fakeSpawner(succeed(envelope(), 20));
    const d = deps({ env: env(), probe, spawner: s.spawner });
    const [a, b] = await Promise.all([
      runAgents(jobs("a", "b"), opts({ parallel: 2 }), d),
      runAgents(jobs("c", "d"), opts({ parallel: 2 }), d),
    ]);
    expect(a.ok && b.ok).toBe(true);
    expect(s.spawned).toHaveLength(4);
    expect(s.maxAlive()).toBe(2);
  });

  it("[INV-14] returns candidates in job order", async () => {
    const { probe } = fakeProbe();
    const s = fakeSpawner(
      byPrompt({
        a: succeed(envelope({ structured_output: { candidates: [candidate("A")] } }), 30),
        b: succeed(envelope({ structured_output: { candidates: [candidate("B")] } }), 0),
      }),
    );
    const result = await runAgents(jobs("a", "b"), opts({ parallel: 2 }), deps({ env: env(), probe, spawner: s.spawner }));
    expect(result.ok && result.candidates.map((c) => c.statement)).toEqual(["A", "B"]);
  });

  it("[INV-14] never retries: a failing job is started once and no later job starts", async () => {
    const { probe } = fakeProbe();
    const s = fakeSpawner(exitWith(1));
    const result = await runAgents(jobs("a", "b", "c"), opts(), deps({ env: env(), probe, spawner: s.spawner }));
    expect(result).toEqual({ ok: false, failure: { kind: "agent-error", exitCode: 1, signal: null, reportedError: undefined, job: 0 } });
    expect(s.spawned).toHaveLength(1);
  });

  it("[INV-14] fails fast: stops the running agent, starts no third job, reports the first failure", async () => {
    const { probe } = fakeProbe();
    const s = fakeSpawner(byPrompt({ a: (child) => setTimeout(() => child.finish(1), 10), b: hang, c: succeed() }));
    const result = await runAgents(jobs("a", "b", "c"), opts({ parallel: 2 }), deps({ env: env(), probe, spawner: s.spawner }));
    expect(result.ok === false && result.failure).toMatchObject({ kind: "agent-error", exitCode: 1, job: 0 });
    expect(s.children.map((c) => c.prompt)).toEqual(["a", "b"]);
    expect(s.children[1]!.signals).toEqual(["SIGTERM"]);
  });
});

describe("runner: timeout and limits", () => {
  it("[INV-16] stops a hanging agent with SIGTERM, then SIGKILL after the grace, and returns timeout", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { probe } = fakeProbe();
    const s = fakeSpawner(hang, dieOn("SIGKILL")); // ignores SIGTERM
    const pending = runAgents(jobs("p"), opts({ timeoutMs: 500 }), deps({ env: env(), probe, spawner: s.spawner }));
    await vi.advanceTimersByTimeAsync(499);
    expect(s.children[0]!.signals).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(s.children[0]!.signals).toEqual(["SIGTERM"]);
    await vi.advanceTimersByTimeAsync(KILL_GRACE_MS);
    expect(s.children[0]!.signals).toEqual(["SIGTERM", "SIGKILL"]);
    vi.useRealTimers();
    const result = await pending;
    expect(result).toEqual({ ok: false, failure: { kind: "timeout", timeoutMs: 500, job: 0 } });
    expect(exitCodeFor(result)).toBe(2);
    expect(describeFailure((result as { failure: RunnerFailure }).failure).join("\n")).toContain("no result within 500 ms");
    expect(s.spawned).toHaveLength(1);
  });

  it("[INV-16] settles on exit even when stdout is never closed after a kill", async () => {
    const { probe } = fakeProbe();
    // On SIGTERM the process exits but a "grandchild" keeps stdout open.
    const s = fakeSpawner(hang, (child, signal) => {
      if (signal === "SIGTERM") setImmediate(() => child.emit("exit", null, "SIGTERM"));
    });
    const result = await runAgents(jobs("p"), opts({ timeoutMs: 50 }), deps({ env: env(), probe, spawner: s.spawner }));
    expect(result.ok === false && result.failure.kind).toBe("timeout");
  });

  it("[INV-16] defaults the timeout to 15 minutes", () => {
    expect(DEFAULT_TIMEOUT_MS).toBe(900_000);
    expect(describeFailure({ kind: "timeout", timeoutMs: DEFAULT_TIMEOUT_MS })[0]).toContain("15 min");
  });

  it("[INV-16] kills an agent whose stdout passes 4 MiB and reports invalid-output", async () => {
    const { probe } = fakeProbe();
    const s = fakeSpawner((child) => {
      const block = "x".repeat(1024 * 1024);
      for (let i = 0; i < 5; i++) child.stdout.write(block);
    });
    const result = await runAgents(jobs("p"), opts(), deps({ env: env(), probe, spawner: s.spawner }));
    expect(result).toEqual({ ok: false, failure: { kind: "invalid-output", detail: "too-large", job: 0 } });
    expect(exitCodeFor(result)).toBe(1);
    expect(s.children[0]!.signals[0]).toBe("SIGTERM");
    expect(MAX_STDOUT_BYTES).toBe(4 * 1024 * 1024);
  });

  it("[INV-16] reads stdout that arrives after the exit event", async () => {
    const { probe } = fakeProbe();
    const s = fakeSpawner((child) => {
      child.exited = true;
      child.emit("exit", 0, null);
      setTimeout(() => child.stdout.end(envelope()), 20);
    });
    const result = await runAgents(jobs("p"), opts(), deps({ env: env(), probe, spawner: s.spawner }));
    expect(result.ok).toBe(true);
  });

  it("[INV-16] reports a CLI that cannot be started as agent-error with only its error code", async () => {
    const { probe } = fakeProbe();
    const s = fakeSpawner((child) => setImmediate(() => child.emit("error", Object.assign(new Error("spawn /secret/path EACCES raw text"), { code: "EACCES" }))));
    const result = await runAgents(jobs("p"), opts(), deps({ env: env(), probe, spawner: s.spawner }));
    expect(result).toEqual({ ok: false, failure: { kind: "agent-error", startError: "EACCES", job: 0 } });
    expect(describeFailure((result as { failure: RunnerFailure }).failure).join("\n")).not.toContain("raw text");
  });
});

describe("runner: classification", () => {
  const cases: Array<[string, Behaviour, string, number]> = [
    ["valid output", succeed(), "ok", 0],
    ["zero candidates", succeed(envelope({ structured_output: { candidates: [] } })), "empty", 1],
    ["not JSON", succeed("hello"), "invalid-output", 1],
    ["a JSON array", succeed("[1]"), "invalid-output", 1],
    ["no structured_output", succeed(JSON.stringify({ type: "result", is_error: false, result: "x" })), "invalid-output", 1],
    ["a candidate missing source", succeed(envelope({ structured_output: { candidates: [{ ...candidate(), source: undefined }] } })), "invalid-output", 1],
    ["permission_denials", succeed(envelope({ permission_denials: [{ tool_name: "Bash" }] })), "denied-tool", 1],
    ["denials and an invalid candidate", succeed(envelope({ permission_denials: [{ tool_name: "Edit" }], structured_output: { candidates: [{}] } })), "denied-tool", 1],
    ["exit 1, not logged in", exitWith(1, JSON.stringify({ type: "result", is_error: true, result: "Not logged in · Please run /login" })), "not-signed-in", 2],
    ["exit 1, invalid API key", exitWith(1, JSON.stringify({ is_error: true, result: "Invalid API key" })), "not-signed-in", 2],
    ["exit 1, other text", exitWith(1, JSON.stringify({ is_error: true, result: "overloaded" })), "agent-error", 2],
    ["exit 1, denials", exitWith(1, JSON.stringify({ is_error: true, result: "x", permission_denials: [{ tool_name: "Write" }] })), "agent-error", 2],
    ["exit 1, no output", exitWith(1), "agent-error", 2],
    ["exit 0 with is_error", succeed(envelope({ is_error: true, result: "rate limited" })), "agent-error", 2],
    ["killed by a signal", (child) => setImmediate(() => child.finish(null, envelope(), "SIGSEGV")), "agent-error", 2],
  ];
  const named = cases.map(([name, behaviour, kind, code]) => ({ name, behaviour, kind, code }));
  it.each(named)("[INV-16] $name → $kind, exit $code", async ({ behaviour, kind, code }) => {
    const { probe } = fakeProbe();
    const s = fakeSpawner(behaviour);
    const result = await runAgents(jobs("p"), opts(), deps({ env: env(), probe, spawner: s.spawner }));
    expect(result.ok ? "ok" : result.failure.kind).toBe(kind);
    expect(exitCodeFor(result)).toBe(code);
    expect(s.spawned).toHaveLength(1);
  });

  it("[INV-16] decides empty across all jobs", async () => {
    const { probe } = fakeProbe();
    const s = fakeSpawner(byPrompt({ a: succeed(envelope({ structured_output: { candidates: [] } })), b: succeed() }));
    const result = await runAgents(jobs("a", "b"), opts(), deps({ env: env(), probe, spawner: s.spawner }));
    expect(result.ok && result.candidates).toHaveLength(1);
  });
});

describe("runner: messages", () => {
  const all: RunnerFailure[] = FAILURE_KINDS.map((kind) => ({ kind, ci: "true", reason: "r", exitCode: 1, timeoutMs: 500, detail: "schema" }));

  it("[INV-16] every failure kind has invariantly's own message on its first line", () => {
    for (const failure of all) {
      const lines = describeFailure(failure);
      expect(lines.length).toBeGreaterThan(0);
      expect(lines[0]).toMatch(/^✖ claude runner: /);
    }
  });

  it("[INV-16] names the effective timeout and points a missing CLI to doctor", () => {
    expect(describeFailure({ kind: "timeout", timeoutMs: 500 })[0]).toBe("✖ claude runner: no result within 500 ms; the agent was stopped. Nothing was retried.");
    expect(describeFailure({ kind: "missing" }).join("\n")).toContain("`invariantly doctor`");
    expect(describeFailure({ kind: "agent-error", exitCode: 1 })[0]).toBe("✖ claude runner: the Claude CLI stopped with exit code 1 before returning a result");
  });

  it("[INV-16] strips control characters from the CI value", () => {
    expect(describeFailure({ kind: "ci", ci: "\x1b[31mtrue" })[0]).toBe("✖ claude runner: not available in CI (CI=[31mtrue)");
  });
});

// Link jobs (`invariantly link`, spec 2026-12-12-link-tests-to-rules, phase 2): the same runner with a
// second frozen argument list that differs from RUN_ARGS only in the `--json-schema` value.
describe("runner: link jobs", () => {
  const link = (extra: object = {}) => ({ id: "INV-03", test: "tests/a.test.ts::a > b", reason: "It asserts the promise.", ...extra });
  const linksEnvelope = (links: unknown, extra: object = {}) =>
    JSON.stringify({ type: "result", is_error: false, result: "done", permission_denials: [], structured_output: { links }, ...extra });
  const linkJobs = (...prompts: string[]) => prompts.map((prompt) => ({ prompt, output: "links" as const }));

  it("[INV-11] RUN_ARGS_LINKS is frozen and equals RUN_ARGS except the --json-schema value, which is the link schema", () => {
    expect(Object.isFrozen(RUN_ARGS_LINKS)).toBe(true);
    expect(RUN_ARGS_LINKS).toHaveLength(RUN_ARGS.length);
    const at = RUN_ARGS.indexOf("--json-schema") + 1;
    expect(RUN_ARGS_LINKS.indexOf("--json-schema") + 1).toBe(at);
    RUN_ARGS.forEach((arg, i) => {
      if (i !== at) expect(RUN_ARGS_LINKS[i], `argument ${i}`).toBe(arg);
    });
    expect(RUN_ARGS_LINKS[at]).not.toBe(RUN_ARGS[at]);
    expect(JSON.parse(RUN_ARGS_LINKS[at]!)).toMatchObject({ type: "object", required: ["links"], additionalProperties: false });
  });

  it("[INV-11] a link job spawns the path diagnose resolved with exactly RUN_ARGS_LINKS, no shell, the same env object, the prompt on stdin", async () => {
    const { probe, calls } = fakeProbe();
    const s = fakeSpawner(succeed(linksEnvelope([link()])));
    const theEnv = env({ ANTHROPIC_API_KEY: "sentinel-key" });
    const result = await runAgents(linkJobs("the link prompt"), opts(), deps({ env: theEnv, probe, spawner: s.spawner }));
    expect(result).toEqual({ ok: true, links: [link()], warnings: [] });
    expect(calls).toEqual([`stat ${CLAUDE}`, `version ${CLAUDE}`]);
    const [{ path, args, options }] = s.spawned as [(typeof s.spawned)[number]];
    expect(path).toBe(CLAUDE);
    expect(args).toBe(RUN_ARGS_LINKS);
    expect(options).toEqual({ cwd: CWD, env: theEnv, shell: false, stdio: ["pipe", "pipe", "pipe"] });
    expect(options.env).toBe(theEnv);
    expect(s.children[0]!.prompt).toBe("the link prompt");
    expect(JSON.stringify(result)).not.toContain("sentinel-key");
  });

  it("[INV-11] a job without output, or with output candidates, still gets exactly RUN_ARGS", async () => {
    const { probe } = fakeProbe();
    const s = fakeSpawner(succeed());
    for (const job of [{ prompt: "p" }, { prompt: "p", output: "candidates" as const }]) {
      const result = await runAgents([job], opts(), deps({ env: env(), probe, spawner: s.spawner }));
      expect(result.ok).toBe(true);
    }
    expect(s.spawned.map((x) => x.args)).toEqual([RUN_ARGS, RUN_ARGS]);
    expect(s.spawned.every((x) => x.args === RUN_ARGS)).toBe(true);
  });

  it("[INV-13] both lists give the same read-only tools and flags", () => {
    const flags = (list: readonly string[]) => list.filter((_, i) => list[i - 1] !== "--json-schema");
    expect(flags(RUN_ARGS_LINKS)).toEqual(flags(RUN_ARGS));
    const at = (list: readonly string[], flag: string) => list[list.indexOf(flag) + 1];
    expect(at(RUN_ARGS_LINKS, "--tools")).toBe("Read,Grep,Glob");
    expect(at(RUN_ARGS_LINKS, "--disallowedTools")).toBe("mcp__*");
    expect(at(RUN_ARGS_LINKS, "--permission-mode")).toBe("dontAsk");
    expect(at(RUN_ARGS_LINKS, "--setting-sources")).toBe("user");
  });

  it("[INV-16] rejects an unknown output kind and a run that mixes kinds, before any lookup", async () => {
    const { probe, calls } = fakeProbe();
    const s = fakeSpawner(succeed());
    for (const list of [[{ prompt: "p", output: "rules" }], [{ prompt: "a" }, { prompt: "b", output: "links" }]] as never[]) {
      const result = await runAgents(list, opts(), deps({ env: env(), probe, spawner: s.spawner }));
      expect(result.ok === false && result.failure.kind).toBe("bad-options");
      expect(exitCodeFor(result)).toBe(2);
    }
    expect(calls).toEqual([]);
    expect(s.spawned).toEqual([]);
  });

  const cases: Array<[string, Behaviour, string, number]> = [
    ["valid links", succeed(linksEnvelope([link(), link({ id: "INV-04" })])), "ok", 0],
    ["zero links (valid, not empty)", succeed(linksEnvelope([])), "ok", 0],
    ["candidates instead of links", succeed(envelope()), "invalid-output", 1],
    ["a link missing its reason", succeed(linksEnvelope([{ id: "INV-03", test: "a::b" }])), "invalid-output", 1],
    ["a link with an empty test", succeed(linksEnvelope([link({ test: "" })])), "invalid-output", 1],
    ["a link with an extra key", succeed(linksEnvelope([link({ path: "/etc/passwd" })])), "invalid-output", 1],
    ["not JSON", succeed("hello"), "invalid-output", 1],
    ["permission_denials", succeed(linksEnvelope([link()], { permission_denials: [{ tool_name: "Bash" }] })), "denied-tool", 1],
    ["exit 1, not logged in", exitWith(1, JSON.stringify({ type: "result", is_error: true, result: "Not logged in · Please run /login" })), "not-signed-in", 2],
    ["exit 1, other text", exitWith(1, JSON.stringify({ is_error: true, result: "overloaded" })), "agent-error", 2],
  ];
  const named = cases.map(([name, behaviour, kind, code]) => ({ name, behaviour, kind, code }));
  it.each(named)("[INV-16] link job: $name → $kind, exit $code", async ({ behaviour, kind, code }) => {
    const { probe } = fakeProbe();
    const s = fakeSpawner(behaviour);
    const result = await runAgents(linkJobs("p"), opts(), deps({ env: env(), probe, spawner: s.spawner }));
    expect(result.ok ? "ok" : result.failure.kind).toBe(kind);
    expect(exitCodeFor(result)).toBe(code);
    expect(s.spawned).toHaveLength(1);
    if (!result.ok) expect(result.failure.output).toBe("links");
  });

  it("[INV-16] names the link format for a link job's schema failure, and keeps the candidate wording otherwise", async () => {
    const { probe } = fakeProbe();
    const s = fakeSpawner(succeed(envelope()));
    const result = await runAgents(linkJobs("p"), opts(), deps({ env: env(), probe, spawner: s.spawner }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(describeFailure(result.failure)[0]).toBe("✖ claude runner: the agent's output could not be used (does not match the link format)");
    expect(describeFailure({ kind: "invalid-output", detail: "schema" })[0]).toBe("✖ claude runner: the agent's output could not be used (does not match the candidate format)");
  });
});
