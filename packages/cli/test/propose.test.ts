import type { ChildProcess, SpawnOptions } from "node:child_process";
import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { access, lstat, open, readdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { analyze } from "../src/analyze.js";
import type { Candidate } from "../src/candidates.js";
import type { Probe } from "../src/doctor.js";
import {
  buildDraft,
  checkDraft,
  cleanValue,
  commentText,
  DRAFT_FLAGS,
  filterCandidates,
  MAX_VALUE,
  MESSAGES,
  nextIds,
  normaliseStatement,
  propose,
  readRegistry,
  sourceNotes,
  type DraftHandle,
  type ProposeDeps,
} from "../src/propose.js";
import { validateText } from "../src/validate.js";

// Unit tests of `propose` with a fake probe, an in-memory spawner and file-system seams: no
// process is ever started. Every run goes through `run()`, which always sets all three runner
// seams, so a test can never fall back to the real probe or `spawn`. `openRepo` reads a real
// temporary directory holding a minimal `.git/objects/`; the draft is written there.

const PROMPT = new URL("../prompts/candidates-v3.md", import.meta.url);
const ADDENDUM = new URL("../prompts/skip-registry-v1.md", import.meta.url);
/** First 12 hex digits of the SHA-256 of prompts/candidates-v3.md (pinned in analyze.test.ts too). */
const PROMPT_PIN = "529e7e6776cd";
/** First 12 hex digits of the SHA-256 of prompts/skip-registry-v1.md. Edit the addendum → update this pin and decide whether it is v2. */
const ADDENDUM_PIN = "39605bb6eb1e";
const ADDENDUM_TEXT =
  "This repository already has a registry of invariants: the file invariants.yaml at the repository root. Read it before you start. Do not propose a promise that a rule in that file already states, whatever its status, even in other words. Propose only promises it does not cover yet.\n";
const SCHEMA = JSON.parse(readFileSync(new URL("../../../schema/invariants.v0.schema.json", import.meta.url), "utf8")) as object;
const CLAUDE = "/fake/bin/claude";
const DRAFT = "invariants.proposed.yaml";

const candidate = (statement: string, extra: Partial<Candidate> = {}): Candidate => ({
  statement,
  source: "README.md",
  sourceKind: "documented",
  evidence: ["README.md:1 quoted"],
  rationale: "Users rely on it.",
  lens: "7",
  ...extra,
});
const envelope = (candidates: Candidate[], extra: object = {}) =>
  JSON.stringify({ type: "result", is_error: false, result: "done", permission_denials: [], structured_output: { candidates }, ...extra });

function fakeProbe(options: { platform?: string; executable?: boolean; version?: boolean } = {}) {
  const calls: string[] = [];
  const probe: Probe = {
    platform: options.platform ?? "linux",
    async statExecutable(path) {
      calls.push(`stat ${path}`);
      return options.executable ?? path === CLAUDE;
    },
    async runVersion(path) {
      calls.push(`version ${path}`);
      return options.version === false ? { ok: false, reason: "`--version` exited with code 1" } : { ok: true, stdout: "2.1.211 (Claude Code)\n" };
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
const agentReturns = (candidates: Candidate[]) => exitWith(0, envelope(candidates));

/** A temporary repository root: `.git/objects/` is all `openRepo` needs. */
function repo(files: Record<string, string> = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "invariantly-propose-unit-")));
  mkdirSync(join(root, ".git", "objects"), { recursive: true });
  for (const [name, text] of Object.entries({ "README.md": "# demo\n", ...files })) {
    mkdirSync(join(root, name, ".."), { recursive: true });
    writeFileSync(join(root, name), text);
  }
  return root;
}

const registryText = (rules: Array<{ id: string; statement: string; status?: string }>) =>
  `version: 0\nrules:\n${rules.map((r) => `  - id: ${r.id}\n    statement: ${JSON.stringify(r.statement)}\n    source: docs\n    rationale: Users rely on it.\n${r.status ? `    status: ${r.status}\n` : ""}`).join("")}`;

interface RunOptions {
  json?: boolean;
  env?: Record<string, string>;
  probe?: { platform?: string; executable?: boolean; version?: boolean };
  promptUrls?: ProposeDeps["promptUrls"];
  timeoutMs?: number;
  deps?: Partial<ProposeDeps>;
}

interface Run {
  exitCode: number;
  stdout: string[];
  stderr: string[];
  /** stderr lines, spawns and file-system seam calls, in the order they happened. */
  events: string[];
  spawned: ReturnType<typeof fakeSpawner>["spawned"];
  probeCalls: string[];
  fsCalls: string[];
}

async function run(dir: string, behaviour: Behaviour, options: RunOptions = {}): Promise<Run> {
  const events: string[] = [];
  const stderr: string[] = [];
  const fsCalls: string[] = [];
  const { probe, calls: probeCalls } = fakeProbe(options.probe);
  const fake = fakeSpawner(behaviour);
  const note = (call: string) => {
    fsCalls.push(call);
    events.push(call);
  };
  const deps: ProposeDeps = {
    env: { PATH: "/fake/bin", HOME: "/fake/home", ...options.env },
    probe,
    spawner: (path, args, opts) => {
      events.push("spawn");
      return fake.spawner(path, args, opts);
    },
    lstat: (path) => {
      note(`lstat ${path}`);
      return lstat(path);
    },
    readdir: (path) => {
      note(`readdir ${path}`);
      return readdir(path);
    },
    access: (path, mode) => {
      note(`access ${path}`);
      return access(path, mode);
    },
    open: async (path, flags, mode) => {
      note(`open ${path} ${flags}`);
      return open(path, flags, mode);
    },
    unlink: (path) => {
      note(`unlink ${path}`);
      return unlink(path);
    },
    stderr: (line) => {
      stderr.push(line);
      events.push(`stderr ${line}`);
    },
    promptUrls: options.promptUrls ?? { candidates: PROMPT, addendum: ADDENDUM },
    ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    ...options.deps,
  };
  const result = await propose(dir, { json: options.json ?? false, schema: SCHEMA }, deps);
  return { ...result, stderr, events, spawned: fake.spawned, probeCalls, fsCalls };
}

const draftOf = (root: string) => parse(readFileSync(join(root, DRAFT), "utf8")) as { version: number; rules: Array<Record<string, string>> };

describe("the skip-registry addendum", () => {
  it("is the fixed text of the spec, pinned by hash, and copied byte for byte into dist/prompts", () => {
    const bytes = readFileSync(ADDENDUM);
    expect(bytes.toString("utf8")).toBe(ADDENDUM_TEXT);
    expect(createHash("sha256").update(bytes).digest("hex").slice(0, 12)).toBe(ADDENDUM_PIN);
    expect(readFileSync(new URL("../dist/prompts/skip-registry-v1.md", import.meta.url)).equals(bytes)).toBe(true);
  });

  it("[INV-20] without invariants.yaml sends exactly analyze's prompt and reports the same promptVersion (#68 AC2)", async () => {
    const statements = [candidate("A promise.")];
    const p = await run(repo(), agentReturns(statements), { json: true });
    const { probe } = fakeProbe();
    const a = fakeSpawner(agentReturns(statements));
    const analyzed = await analyze(repo(), { json: true }, { env: { PATH: "/fake/bin" }, probe, spawner: a.spawner, stderr: () => {}, promptUrl: PROMPT });
    expect(p.exitCode).toBe(0);
    expect(analyzed.exitCode).toBe(0);
    const v3 = readFileSync(PROMPT, "utf8");
    expect(p.spawned).toHaveLength(1);
    expect(p.spawned[0]!.prompt()).toBe(v3);
    expect(a.spawned[0]!.prompt()).toBe(v3);
    expect(p.spawned[0]!.args).toEqual(a.spawned[0]!.args);
    expect(JSON.parse(p.stdout[0]!).promptVersion).toBe(`candidates-v3+${PROMPT_PIN}`);
    expect(JSON.parse(p.stdout[0]!).promptVersion).toBe(JSON.parse(analyzed.stdout[0]!).promptVersion);
  });

  it("[INV-20] with a valid invariants.yaml sends v3, a newline and the addendum, and reports both hashes (#70 AC5)", async () => {
    const root = repo({ "invariants.yaml": registryText([{ id: "INV-01", statement: "Old." }]) });
    const r = await run(root, agentReturns([candidate("New.")]), { json: true });
    expect(r.exitCode).toBe(0);
    expect(r.spawned[0]!.prompt()).toBe(`${readFileSync(PROMPT, "utf8")}\n${ADDENDUM_TEXT}`);
    expect(JSON.parse(r.stdout[0]!).promptVersion).toBe(`candidates-v3+${PROMPT_PIN}+skip-registry-v1+${ADDENDUM_PIN}`);
  });
});

describe("ids", () => {
  it("[INV-19] numbers after the highest registry id, padded to its widest digit run (#70 AC4)", () => {
    const range = (n: number) => Array.from({ length: n }, (_, i) => `INV-${String(i + 1).padStart(2, "0")}`);
    const table: Array<[string[], string]> = [
      [[], "INV-01"],
      [range(18), "INV-19"],
      [["INV-001", "INV-018"], "INV-019"],
      [["INV-99"], "INV-100"],
      [["INV-01", "INV-100"], "INV-101"],
      [["INV-05"], "INV-06"],
      [["INV-007", "INV-3"], "INV-008"],
      [["INV-99999999999999999999"], "INV-100000000000000000000"],
    ];
    for (const [ids, first] of table) expect(nextIds(ids, 1)[0], ids.join(",")).toBe(first);
    expect(nextIds(["INV-08", "INV-09"], 3)).toEqual(["INV-10", "INV-11", "INV-12"]);
  });

  it("[INV-19] counts a to-confirm rule's id like any other", async () => {
    const root = repo({ "invariants.yaml": registryText([{ id: "INV-05", statement: "Only one.", status: "to-confirm" }]) });
    const r = await run(root, agentReturns([candidate("First."), candidate("Second.")]));
    expect(r.exitCode).toBe(0);
    expect(draftOf(root).rules.map((rule) => rule.id)).toEqual(["INV-06", "INV-07"]);
  });
});

describe("statement normalisation and filter", () => {
  it("[INV-19] normalises outer spaces, line breaks, Unicode form, control characters and one trailing period, and keeps case and inner spaces (#98, #104)", () => {
    expect(normaliseStatement("  Every order is paid before\tit ships. ")).toBe("Every order is paid before it ships");
    expect(normaliseStatement("Every order\r\nis paid\nbefore it ships.")).toBe("Every order is paid before it ships");
    expect(normaliseStatement('Accept "A  B".')).toBe('Accept "A  B"');
    expect(normaliseStatement('Accept "A  B".')).not.toBe(normaliseStatement('Accept "A B".'));
    expect(normaliseStatement("Every order is paid before it ships")).toBe("Every order is paid before it ships");
    expect(normaliseStatement("EVERY order is PAID")).toBe("EVERY order is PAID");
    expect(normaliseStatement('The JSON field "ID" is required.')).not.toBe(normaliseStatement('The JSON field "id" is required.'));
    expect(normaliseStatement("Café opens.")).toBe(normaliseStatement("Café opens"));
    expect(normaliseStatement("a\x1b[2Jb\u202ec")).toBe("abc");
    expect(normaliseStatement("Ends here..")).toBe("Ends here.");
    expect(normaliseStatement("x".repeat(5_000))).toHaveLength(5_000);
  });

  it("[INV-19] drops statements already in invariants.yaml, in any status, and repeated ones, whatever the agent was told (#70 AC5)", async () => {
    const root = repo({
      "invariants.yaml": registryText([
        { id: "INV-01", statement: "Every order is paid before it ships.", status: "approved" },
        { id: "INV-02", statement: "Refunds never exceed the amount paid.", status: "to-confirm" },
      ]),
    });
    const r = await run(
      root,
      agentReturns([
        candidate("  Every order is paid before it ships "),
        candidate("Refunds never exceed the amount paid."),
        candidate("A draft is never overwritten."),
        candidate("Admins alone can delete a project."),
        candidate("A draft is never overwritten"),
        candidate("Exports keep their order."),
      ]),
      { json: true },
    );
    expect(r.exitCode).toBe(0);
    const doc = JSON.parse(r.stdout[0]!) as { candidates: Candidate[]; warnings: string[] };
    expect(doc.candidates.map((c) => c.statement)).toEqual(["A draft is never overwritten.", "Admins alone can delete a project.", "Exports keep their order."]);
    expect(doc.warnings).toEqual([
      "statement-covered: candidate 1: same statement as INV-01 in invariants.yaml; dropped",
      "statement-covered: candidate 2: same statement as INV-02 in invariants.yaml; dropped",
      "statement-repeated: candidate 5: same statement as candidate 3; dropped",
    ]);
    const ids = draftOf(root).rules.map((rule) => rule.id);
    expect(ids).toEqual(["INV-03", "INV-04", "INV-05"]);
    for (const id of ids) expect(["INV-01", "INV-02"]).not.toContain(id);
  });

  it("[INV-20] drops a candidate whose value is empty after cleaning and keeps the rest: exit 0", async () => {
    const root = repo();
    const r = await run(root, agentReturns([candidate("\x1b[2J\u0007"), candidate("Normal.", { rationale: "\u2028\u2029" }), candidate("Kept.")]), { json: true });
    expect(r.exitCode).toBe(0);
    const doc = JSON.parse(r.stdout[0]!) as { candidates: Candidate[]; warnings: string[] };
    expect(doc.warnings).toEqual([
      "value-empty: candidate 1: statement is empty after removing control characters; dropped",
      "value-empty: candidate 2: rationale is empty after removing control characters; dropped",
    ]);
    expect(draftOf(root).rules.map((rule) => rule.statement)).toEqual(["Kept."]);
  });

  it("[INV-19] keeps two statements that differ only in inner spacing, each written exactly (#104 reproduction)", async () => {
    const root = repo();
    const r = await run(root, agentReturns([candidate('Accept "A  B".'), candidate('Accept "A B".')]), { json: true });
    expect(r.exitCode).toBe(0);
    const doc = JSON.parse(r.stdout[0]!) as { candidates: Candidate[]; warnings: string[] };
    expect(doc.warnings).toEqual([]);
    expect(draftOf(root).rules.map((rule) => [rule.id, rule.statement])).toEqual([
      ["INV-01", 'Accept "A  B".'],
      ["INV-02", 'Accept "A B".'],
    ]);
  });

  it("[INV-19] inner spacing does not cover a registry rule; the same text with other outer spaces or line breaks does (#104)", async () => {
    const root = repo({ "invariants.yaml": registryText([{ id: "INV-01", statement: 'Accept "A B".' }]) });
    const r = await run(root, agentReturns([candidate('Accept "A  B".'), candidate(' Accept\n"A B" ')]), { json: true });
    expect(r.exitCode).toBe(0);
    const doc = JSON.parse(r.stdout[0]!) as { candidates: Candidate[]; warnings: string[] };
    expect(doc.warnings).toEqual(["statement-covered: candidate 2: same statement as INV-01 in invariants.yaml; dropped"]);
    expect(draftOf(root).rules.map((rule) => [rule.id, rule.statement])).toEqual([["INV-02", 'Accept "A  B".']]);
  });

  it("[INV-19] keeps two statements that differ only in case: case can change a promise (#98 reproduction a)", () => {
    const input = [candidate('The JSON field "ID" is required.'), candidate('The JSON field "id" is required.')];
    const result = filterCandidates(input, undefined, (c) => input.indexOf(c) + 1);
    expect(result.kept.map((c) => c.statement)).toEqual(['The JSON field "ID" is required.', 'The JSON field "id" is required.']);
    expect(result.warnings).toEqual([]);
    expect(result.removed).toEqual({ covered: 0, repeated: 0, empty: 0, tooLong: 0 });
  });

  it("[INV-19] a registry rule that differs only in case does not cover a candidate; outer spaces and a trailing period still do (#98)", async () => {
    const root = repo({ "invariants.yaml": registryText([{ id: "INV-01", statement: 'The JSON field "ID" is required.' }]) });
    const r = await run(root, agentReturns([candidate('The JSON field "id" is required.'), candidate(' The JSON field "ID" is required ')]), { json: true });
    expect(r.exitCode).toBe(0);
    const doc = JSON.parse(r.stdout[0]!) as { candidates: Candidate[]; warnings: string[] };
    expect(doc.warnings).toEqual(["statement-covered: candidate 2: same statement as INV-01 in invariants.yaml; dropped"]);
    expect(draftOf(root).rules.map((rule) => [rule.id, rule.statement])).toEqual([["INV-02", 'The JSON field "id" is required.']]);
  });

  it("[INV-19] drops a candidate with a value longer than 2000 characters before dedup and never cuts a value (#98 reproduction b)", async () => {
    expect(MAX_VALUE).toBe(2_000);
    const longA = `${"x".repeat(2_100)} A.`;
    const longB = `${"x".repeat(2_100)} B.`;
    const atCap = `${"y".repeat(MAX_VALUE - 1)}.`;
    const root = repo();
    const r = await run(
      root,
      agentReturns([
        candidate(longA),
        candidate(longB),
        candidate("Long source.", { source: `README.md${"s".repeat(MAX_VALUE)}` }),
        candidate("Long rationale.", { rationale: "r".repeat(MAX_VALUE + 1) }),
        candidate(atCap),
        candidate("Short."),
      ]),
    );
    expect(r.exitCode).toBe(0);
    expect(r.stderr.slice(4)).toEqual([
      expect.stringMatching(/^⚠ source-(missing|unverified): candidate 3: /),
      "⚠ value-too-long: candidate 1: statement is longer than 2000 characters; dropped",
      "⚠ value-too-long: candidate 2: statement is longer than 2000 characters; dropped",
      "⚠ value-too-long: candidate 3: source is longer than 2000 characters; dropped",
      "⚠ value-too-long: candidate 4: rationale is longer than 2000 characters; dropped",
    ]);
    expect(r.stdout).toContain("  removed before writing: 4 longer than 2000 characters");
    const rules = draftOf(root).rules;
    expect(rules.map((rule) => rule.statement)).toEqual([atCap, "Short."]);
    expect(Array.from(rules[0]!.statement)).toHaveLength(MAX_VALUE);
    expect(readFileSync(join(root, DRAFT), "utf8")).not.toContain("…");
  });

  it("[INV-19] buildDraft writes long statements whole, so two that differ only at the end stay different (#98 reproduction b)", () => {
    const longA = `${"x".repeat(2_100)} A.`;
    const longB = `${"x".repeat(2_100)} B.`;
    const { text, data } = buildDraft([candidate(longA), candidate(longB)], undefined, "v");
    expect(data.rules.map((r) => r.statement)).toEqual([longA, longB]);
    expect(text).not.toContain("…");
    expect(checkDraft(text, data, [], SCHEMA)).toEqual([]);
  });

  it("[INV-20] exits 1 and writes nothing when every candidate is too long", async () => {
    const root = repo();
    const r = await run(root, agentReturns([candidate("z".repeat(MAX_VALUE + 1))]));
    expect(r.exitCode).toBe(1);
    expect(r.stdout).toEqual([]);
    expect(r.stderr.slice(4)).toEqual(["⚠ value-too-long: candidate 1: statement is longer than 2000 characters; dropped", ...MESSAGES.noneLeft()]);
    expect(existsSync(join(root, DRAFT))).toBe(false);
  });
});

describe("the draft", () => {
  it("[INV-19] orders documented before code-only, then by lens, keeping the agent's order within a lens", () => {
    const input = [
      candidate("c7a", { sourceKind: "code-only", lens: "7" }),
      candidate("d1a", { lens: "1" }),
      candidate("dxa", { lens: "x" }),
      candidate("c3a", { sourceKind: "code-only", lens: "3" }),
      candidate("d7a", { lens: "7" }),
      candidate("d2a", { lens: " 2 " }),
      candidate("cxa", { sourceKind: "code-only", lens: "x" }),
      candidate("d1b", { lens: "1" }),
      candidate("c1a", { sourceKind: "code-only", lens: "1" }),
      candidate("d3a", { lens: "3" }),
      candidate("c7b", { sourceKind: "code-only", lens: "7" }),
      candidate("d7b", { lens: "7" }),
    ];
    const { data, rules, text } = buildDraft(input, undefined, "candidates-v3+x");
    expect(data.rules.map((r) => r.statement)).toEqual(["d1a", "d1b", "d2a", "d3a", "d7a", "d7b", "dxa", "c1a", "c3a", "c7a", "c7b", "cxa"]);
    expect(data.rules.map((r) => r.status)).toEqual([...Array(7).fill("proposed"), ...Array(5).fill("to-confirm")]);
    expect(data.rules.map((r) => r.id)).toEqual(nextIds([], 12));
    expect(rules.map((c) => c.statement)).toEqual(data.rules.map((r) => r.statement));
    expect(data.rules).toHaveLength(input.length);
    const blocks = text.split("\n").filter((l) => l.includes("──"));
    expect(blocks).toEqual([
      "  # ── documented (status: proposed) · lens 1: actors and permissions · 2 rule(s) ──",
      "  # ── documented (status: proposed) · lens 2: lifecycle · 1 rule(s) ──",
      "  # ── documented (status: proposed) · lens 3: records and history · 1 rule(s) ──",
      "  # ── documented (status: proposed) · lens 7: interface contracts · 2 rule(s) ──",
      "  # ── documented (status: proposed) · lens not given · 1 rule(s) ──",
      "  # ── inferred from code (status: to-confirm) · lens 1: actors and permissions · 1 rule(s) ──",
      "  # ── inferred from code (status: to-confirm) · lens 3: records and history · 1 rule(s) ──",
      "  # ── inferred from code (status: to-confirm) · lens 7: interface contracts · 2 rule(s) ──",
      "  # ── inferred from code (status: to-confirm) · lens not given · 1 rule(s) ──",
    ]);
  });

  it("[INV-19] has the fixed header, version 0, the rules only, and keys in order", () => {
    const registry = readRegistry(registryText([{ id: "INV-18", statement: "Old." }]));
    const { text, data } = buildDraft([candidate("New.", { evidence: ["a.md:1 one", "b.md:2 two"] })], registry, "candidates-v3+aaa+skip-registry-v1+bbb");
    expect(text).toBe(
      [
        "# Draft registry written by `invariantly propose`, prompt candidates-v3+aaa+skip-registry-v1+bbb.",
        "# This is a draft to complete. The agent misses rules: add the missing ones yourself.",
        "# Review each rule and set status: approved only for the rules you accept, then move them into invariants.yaml.",
        "# No rule is linked to a test yet: `invariantly check` fails until each rule has a test marked with its id.",
        "# The ids are provisional: never give a rule an id that a deleted rule had.",
        "version: 0",
        "rules:",
        "  # ── documented (status: proposed) · lens 7: interface contracts · 1 rule(s) ──",
        "  # lens: 7",
        "  # evidence: a.md:1 one",
        "  # evidence: b.md:2 two",
        "  - id: INV-19",
        "    statement: New.",
        "    source: README.md",
        "    rationale: Users rely on it.",
        "    status: proposed",
        "",
      ].join("\n"),
    );
    expect(Object.keys(data)).toEqual(["version", "rules"]);
    expect(Object.keys(data.rules[0]!)).toEqual(["id", "statement", "source", "rationale", "status"]);
    expect(checkDraft(text, data, registry.ids, SCHEMA)).toEqual([]);
  });

  it("[INV-19] keeps hostile strings as data: one rule per candidate, only the assigned ids, every comment a single # line", () => {
    const hostile = candidate('Say "hi": # not a comment\n- id: INV-99\n - id: INV-98 \x1b[2J\u202eend', {
      source: "- README.md: x",
      rationale: "#\u2028- id: INV-97\u2029\uFEFFok",
      lens: "7\nversion: 1",
      evidence: ["README.md:1 quoted\nversion: 1", "#\u0085- id: INV-96", `${"e".repeat(300)}`],
    });
    const { text, data } = buildDraft([hostile, candidate("- leading dash", { sourceKind: "code-only" })], undefined, "candidates-v3+x");
    expect(parse(text)).toEqual(data);
    expect(data.version).toBe(0);
    expect(data.rules.map((r) => r.id)).toEqual(["INV-01", "INV-02"]);
    expect(data.rules[0]!.statement).toBe('Say "hi": # not a comment - id: INV-99  - id: INV-98 end');
    expect(data.rules[0]!.rationale).toBe("#- id: INV-97ok");
    for (const line of text.split("\n")) {
      if (line.trim() === "") continue;
      expect(line, line).toMatch(/^(#|\s+#|version: 0$|rules:$|  - id: INV-0[12]$|    (statement|source|rationale|status): )/);
    }
    const comments = text.split("\n").filter((l) => l.trimStart().startsWith("#"));
    expect(comments).toContain("  # lens: 7 version: 1");
    expect(comments).toContain("  # evidence: README.md:1 quoted version: 1");
    expect(comments).toContain("  # evidence: #- id: INV-96");
    expect(comments.find((l) => l.startsWith("  # evidence: eee"))).toBe(`  # evidence: ${"e".repeat(199)}…`);
    expect(text).not.toMatch(/[\u2028\u2029\uFEFF\u0085\x1b\u202e]/);
    expect(validateText(text, SCHEMA, DRAFT)).toEqual({ file: DRAFT, ok: true, ruleCount: 2, problems: [] });
    expect(checkDraft(text, data, [], SCHEMA)).toEqual([]);
  });

  it("[INV-19] writes statement, source and rationale with their inner spaces; only outer spaces, line breaks, tabs and controls change (#104)", async () => {
    const root = repo({ "docs/a  b.md": "x\n" });
    const r = await run(root, agentReturns([candidate(' Keep  "two  spaces"\there.\n', { source: "docs/a  b.md", rationale: "Users  rely\r\non it.\x1b[0m " })]));
    expect(r.exitCode, r.stderr.join("\n")).toBe(0);
    expect(draftOf(root).rules[0]).toEqual({ id: "INV-01", statement: 'Keep  "two  spaces" here.', source: "docs/a  b.md", rationale: "Users  rely on it.", status: "proposed" });
    expect(r.stderr.filter((l) => l.startsWith("⚠"))).toEqual([]);
  });

  it("[INV-19] round trip: the statement read back from the draft equals the cleaned input (#104)", async () => {
    const inputs = ['Accept "A  B".', "  lead and trail  ", "tab\there, CRLF\r\nthere", "a\x1b[31m red \u202e  b", "Café  opens.", "  - id: INV-99  # x", "no", "trailing period."];
    for (const input of inputs) {
      const root = repo();
      const r = await run(root, agentReturns([candidate(input)]));
      expect(r.exitCode, JSON.stringify(input)).toBe(0);
      const read = draftOf(root).rules;
      expect(read, JSON.stringify(input)).toHaveLength(1);
      expect(read[0]!.statement, JSON.stringify(input)).toBe(cleanValue(input));
    }
  });

  it("[INV-19] a rule kept with a source-missing or source-unverified warning has a comment line right above it; --json is unchanged", async () => {
    const root = repo({ "real/target.md": "x\n" });
    symlinkSync(join(root, "real"), join(root, "linked"));
    const input = [candidate("Missing.", { source: "docs/none.md:3" }), candidate("Linked.", { source: "linked/target.md" }), candidate("Found.")];
    const r = await run(root, agentReturns(input), { json: true });
    expect(r.exitCode).toBe(0);
    const doc = JSON.parse(r.stdout[0]!) as Record<string, unknown> & { warnings: string[] };
    expect(Object.keys(doc)).toEqual(["schemaVersion", "promptVersion", "candidates", "warnings"]);
    expect(doc.warnings).toEqual([
      'source-missing: candidate 1: source "docs/none.md:3" was not found in the repository; kept',
      'source-unverified: candidate 2: source "linked/target.md" goes through a symbolic link; not followed',
    ]);
    const lines = readFileSync(join(root, DRAFT), "utf8").split("\n");
    const above = (id: string) => lines[lines.indexOf(`  - id: ${id}`) - 1];
    expect(above("INV-01")).toBe("  # source not found in the repository");
    expect(above("INV-02")).toBe("  # source not verified: symbolic link");
    expect(above("INV-03")).toBe("  # evidence: README.md:1 quoted");
    expect(lines.filter((l) => l.includes("# source not"))).toHaveLength(2);
    expect(draftOf(root).rules.map((rule) => rule.source)).toEqual(["docs/none.md:3", "linked/target.md", "README.md"]);
  });

  it("[INV-19] sourceNotes recovers each kept candidate's source warning, an unchecked one with its code", () => {
    const c = [candidate("One.", { source: "a.md" }), candidate("Two.", { source: "b.md" }), candidate("Three.", { source: "c (x).md" }), candidate("Four.")];
    const warnings = [
      'source-missing: candidate 1: source "a.md" was not found in the repository; kept',
      'source-unverified: candidate 2: source "b.md" goes through a symbolic link; not followed',
      'source-unverified: candidate 3: source "c (x).md" could not be checked (EACCES); kept',
      'source-missing: candidate 9: source "README.md" was not found in the repository; kept',
    ];
    const notes = sourceNotes(c, warnings, (x) => c.indexOf(x) + 1);
    expect([...notes.values()]).toEqual([{ kind: "missing" }, { kind: "symlink" }, { kind: "unchecked", code: "EACCES" }]);
    expect(notes.has(c[3]!)).toBe(false);
    const { text, data } = buildDraft(c, undefined, "v", notes);
    expect(text).toContain("  # source not verified: could not be checked (EACCES)\n  - id: INV-03\n");
    expect(checkDraft(text, data, [], SCHEMA)).toEqual([]);
  });

  it("[INV-19] quotes values a YAML 1.1 reader would take for a boolean, null or number, without changing the data", () => {
    const ambiguous = ["no", "Yes", "on", "OFF", "null", "~", "12", "1:30", "1.5e3", ".inf", "0x1F", "y"];
    const { text, data } = buildDraft(ambiguous.map((v) => candidate(v, { source: v, rationale: v })), undefined, "v");
    for (const v of ambiguous) {
      expect(text).toContain(`statement: "${v}"`);
      expect(text).toContain(`rationale: "${v}"`);
    }
    expect(text).toContain("source: \"no\"");
    expect(text).toContain("    statement: \"12\"\n");
    expect(buildDraft([candidate("Normal words.")], undefined, "v").text).toContain("statement: Normal words.\n");
    expect(parse(text)).toEqual(data);
    expect(checkDraft(text, data, [], SCHEMA)).toEqual([]);
  });

  it("cleans values and comment text without line separators", () => {
    expect(cleanValue("a\u2028b\u2029c\uFEFFd\x1b[31me")).toBe("abcde");
    expect(cleanValue("  a  b\t\tc\r\nd\re\nf\x1b]0;title\x07g\u202eh\x00i  ")).toBe("a  b  c d e fghi");
    expect(commentText("a  b")).toBe("a b");
    expect(cleanValue("v".repeat(3_000))).toBe("v".repeat(3_000));
    expect(commentText("x\ny\u2028z")).toBe("x yz");
    expect(Array.from(commentText("c".repeat(500)))).toHaveLength(200);
  });

  it("[INV-19] the step-11 checker rejects a corrupted draft and names the problem", () => {
    const { text, data } = buildDraft([candidate("One."), candidate("Two.")], undefined, "v");
    expect(checkDraft(text, data, [], SCHEMA)).toEqual([]);

    const extra = `${text}  - id: INV-03\n    statement: Extra.\n    source: x\n    rationale: y\n`;
    expect(checkDraft(extra, data, [], SCHEMA).map((p) => p.message)).toEqual(["holds 3 rule(s), expected 2", "the text does not parse to the draft it was built from"]);

    const duplicateText = text.replace("id: INV-02", "id: INV-01");
    const duplicateData = { ...data, rules: data.rules.map((r) => ({ ...r, id: "INV-01" })) };
    expect(checkDraft(duplicateText, duplicateData, [], SCHEMA)).toEqual([
      { path: "/rules/1/id", message: "duplicate id INV-01 (first used at /rules/0/id)" },
      { path: "/rules/1/id", message: "id INV-01 is used twice in the draft" },
    ]);

    const emptyData = { ...data, rules: [{ ...data.rules[0]!, statement: "" }, data.rules[1]!] };
    const emptyText = text.replace("statement: One.", 'statement: ""');
    expect(checkDraft(emptyText, emptyData, [], SCHEMA).map((p) => p.path)).toEqual(["/rules/0/statement"]);

    expect(checkDraft(text, data, ["INV-02"], SCHEMA)).toEqual([{ path: "/rules/1/id", message: "id INV-02 is already in invariants.yaml" }]);
  });

  it("[INV-19] the step-11 checker rejects a draft with two rules that have the same statement (#98)", () => {
    const same = buildDraft([candidate("Same."), candidate("Other."), candidate("Same.")], undefined, "v");
    expect(checkDraft(same.text, same.data, [], SCHEMA)).toEqual([{ path: "/rules/2/statement", message: "same statement as /rules/0/statement" }]);
    const cosmetic = buildDraft([candidate("Same words."), candidate("Same words")], undefined, "v");
    expect(checkDraft(cosmetic.text, cosmetic.data, [], SCHEMA)).toEqual([{ path: "/rules/1/statement", message: "same statement as /rules/0/statement" }]);
    const spaced = buildDraft([candidate("Same  words."), candidate("Same words")], undefined, "v");
    expect(checkDraft(spaced.text, spaced.data, [], SCHEMA)).toEqual([]);
    const cased = buildDraft([candidate('Field "ID".'), candidate('Field "id".')], undefined, "v");
    expect(checkDraft(cased.text, cased.data, [], SCHEMA)).toEqual([]);
  });
});

describe("propose: checks before the agent", () => {
  it("[INV-12] in CI prints the runner's CI message and nothing else, and touches nothing", async () => {
    for (const ci of ["true", "1", "yes"]) {
      const r = await run("/nonexistent/dir", agentReturns([candidate("A.")]), { env: { CI: ci } });
      expect(r.exitCode).toBe(2);
      expect(r.stdout).toEqual([]);
      expect(r.stderr[0]).toBe(`✖ claude runner: not available in CI (CI=${ci})`);
      expect(r.stderr.join("\n")).not.toContain("ℹ propose");
      expect([...r.spawned, ...r.probeCalls, ...r.fsCalls]).toEqual([]);
    }
  });

  it("[INV-20] exits 2 without starting anything for a missing directory, a file, a non-repository or an empty repository", async () => {
    const root = repo();
    const plain = realpathSync(mkdtempSync(join(tmpdir(), "invariantly-propose-plain-")));
    writeFileSync(join(plain, "a.md"), "x\n");
    writeFileSync(join(plain, DRAFT), "a draft-named file outside a repository\n");
    const empty = realpathSync(mkdtempSync(join(tmpdir(), "invariantly-propose-empty-")));
    mkdirSync(join(empty, ".git", "objects"), { recursive: true });
    const cases: Array<[string, string]> = [
      [join(root, "nope"), `✖ propose: ${join(root, "nope")} does not exist`],
      [join(root, "README.md"), `✖ propose: ${join(root, "README.md")} is not a directory`],
      [plain, `✖ propose: no git repository found at or above ${plain}`],
      [empty, `✖ propose: nothing to analyse in ${empty}: it holds only .git`],
    ];
    for (const [dir, line] of cases) {
      const r = await run(dir, agentReturns([candidate("A.")]));
      expect(r.exitCode, dir).toBe(2);
      expect(r.stdout).toEqual([]);
      expect(r.stderr).toEqual([line]);
      expect(r.spawned).toEqual([]);
      expect(r.probeCalls).toEqual([]);
      expect(r.fsCalls.filter((c) => c.startsWith("open"))).toEqual([]);
    }
  });

  it("[INV-20] exits 2 when anything exists at the draft path, before the registry is read and without opening the entry (#70 AC3)", async () => {
    const root = repo({ [DRAFT]: "", "invariants.yaml": "rules: [\n" });
    const r = await run(root, agentReturns([candidate("A.")]));
    expect(r.exitCode).toBe(2);
    expect(r.stdout).toEqual([]);
    expect(r.stderr).toEqual([`✖ propose: ${join(root, DRAFT)} already exists; review it, then move or delete it before running propose again`]);
    expect(r.fsCalls).toEqual([`readdir ${root}`, `lstat ${join(root, DRAFT)}`]);
    expect(r.spawned).toEqual([]);
    expect(readFileSync(join(root, DRAFT), "utf8")).toBe("");
  });

  it("[INV-20] runs the checks in order: directory, draft, writable root, registry, prompt, then the notice and the agent", async () => {
    const root = repo({ "invariants.yaml": registryText([{ id: "INV-01", statement: "Old." }]) });
    const r = await run(root, agentReturns([candidate("New.")]));
    expect(r.exitCode).toBe(0);
    const firstStderr = r.events.findIndex((e) => e.startsWith("stderr "));
    expect(r.events.slice(0, firstStderr)).toEqual([`readdir ${root}`, `lstat ${join(root, DRAFT)}`, `access ${root}`, `lstat ${join(root, "invariants.yaml")}`]);
    expect(r.events.slice(firstStderr, firstStderr + 5)).toEqual([...MESSAGES.notice(root).map((l) => `stderr ${l}`), "spawn"]);
    const openAt = r.events.findIndex((e) => e.startsWith("open "));
    expect(openAt).toBeGreaterThan(r.events.indexOf("spawn"));
    expect(r.events[openAt]).toBe(`open ${join(root, DRAFT)} ${DRAFT_FLAGS}`);
  });

  it("[INV-20] exits 2 when the root is not writable, before the notice", async () => {
    const r = await run(repo(), agentReturns([candidate("A.")]), {
      deps: { access: async () => Promise.reject(Object.assign(new Error("denied"), { code: "EACCES" })) },
    });
    expect(r.exitCode).toBe(2);
    expect(r.stdout).toEqual([]);
    expect(r.stderr).toEqual(MESSAGES.notWritable(r.stderr[0]!.slice("✖ propose: ".length, -" is not writable; nothing was written".length)));
    expect(r.spawned).toEqual([]);
  });

  it("[INV-20] exits 2 for an invalid or unreadable invariants.yaml, pointing to validate, before the agent", async () => {
    const duplicate = repo({ "invariants.yaml": registryText([{ id: "INV-01", statement: "A." }, { id: "INV-01", statement: "B." }]) });
    const invalid = await run(duplicate, agentReturns([candidate("A.")]));
    expect(invalid.exitCode).toBe(2);
    expect(invalid.stdout).toEqual([]);
    expect(invalid.stderr).toEqual(MESSAGES.registryInvalid(join(duplicate, "invariants.yaml"), 1));
    expect(invalid.stderr.join("\n")).toContain("invariantly validate");
    expect(invalid.spawned).toEqual([]);

    const directory = repo();
    mkdirSync(join(directory, "invariants.yaml"));
    const unreadable = await run(directory, agentReturns([candidate("A.")]));
    expect(unreadable.exitCode).toBe(2);
    expect(unreadable.stderr).toEqual(MESSAGES.registryUnreadable(join(directory, "invariants.yaml"), "EISDIR"));
    expect(unreadable.spawned).toEqual([]);
    for (const root of [duplicate, directory]) expect(existsSync(join(root, DRAFT))).toBe(false);
  });

  it("[INV-20] exits 2 for a missing prompt file (a broken install), the addendum only when a registry exists", async () => {
    const missing = pathToFileURL("/nonexistent/prompts/skip-registry-v1.md");
    const noRegistry = await run(repo(), agentReturns([candidate("A.")]), { promptUrls: { candidates: PROMPT, addendum: missing }, json: true });
    expect(noRegistry.exitCode).toBe(0);

    const withRegistry = repo({ "invariants.yaml": registryText([{ id: "INV-01", statement: "Old." }]) });
    const r = await run(withRegistry, agentReturns([candidate("A.")]), { promptUrls: { candidates: PROMPT, addendum: missing } });
    expect(r.exitCode).toBe(2);
    expect(r.stderr).toEqual(MESSAGES.brokenInstall("/nonexistent/prompts/skip-registry-v1.md"));
    expect(r.spawned).toEqual([]);

    const v3 = await run(repo(), agentReturns([candidate("A.")]), { promptUrls: { candidates: pathToFileURL("/nonexistent/prompts/candidates-v3.md"), addendum: ADDENDUM } });
    expect(v3.exitCode).toBe(2);
    expect(v3.stderr).toEqual(MESSAGES.brokenInstall("/nonexistent/prompts/candidates-v3.md"));
  });
});

describe("propose: exit codes and output", () => {
  const ok = [candidate("A promise.")];

  it("[INV-20] maps every runner failure to its exit code with stdout empty and no file, in both modes", async () => {
    const cases: Array<[string, Behaviour, RunOptions, number, string]> = [
      ["invalid-output", exitWith(0, "hello"), {}, 1, "could not be used"],
      ["empty", exitWith(0, envelope([])), {}, 1, "no candidate rules"],
      ["denied-tool", exitWith(0, envelope(ok, { permission_denials: [{ tool_name: "Bash" }] })), {}, 1, "not allowed to use"],
      ["agent-error", exitWith(1, JSON.stringify({ is_error: true, result: "boom" })), {}, 2, "before returning a result"],
      ["not-signed-in", exitWith(1, JSON.stringify({ is_error: true, result: "Not logged in" })), {}, 2, "not signed in"],
      ["missing", agentReturns(ok), { probe: { executable: false } }, 2, "invariantly doctor"],
      ["unusable", agentReturns(ok), { probe: { version: false } }, 2, "found but not usable"],
      ["unsupported-platform", agentReturns(ok), { probe: { platform: "win32" } }, 2, "Windows"],
      ["timeout", "hang", { timeoutMs: 300 }, 2, "no result within 300 ms"],
      ["bad-options", agentReturns(ok), { timeoutMs: 0 }, 2, "invalid options"],
    ];
    for (const [kind, behaviour, options, code, text] of cases) {
      for (const json of [true, false]) {
        const root = repo();
        const r = await run(root, behaviour, { ...options, json });
        expect(r.exitCode, `${kind} ${json}`).toBe(code);
        expect(r.stdout, kind).toEqual([]);
        expect(r.stderr.join("\n"), kind).toContain(text);
        expect(r.stderr.join("\n"), kind).not.toMatch(/boom|Not logged in|raw stderr/);
        expect(existsSync(join(root, DRAFT)), kind).toBe(false);
        expect(r.fsCalls.filter((c) => c.startsWith("open")), kind).toEqual([]);
      }
    }
  });

  it("[INV-20] exits 1 with stdout empty and no file when every candidate is dropped", async () => {
    const root = repo({ "invariants.yaml": registryText([{ id: "INV-01", statement: "Old." }]) });
    for (const json of [true, false]) {
      const r = await run(root, agentReturns([candidate("A.", { source: "../x.md" }), candidate("\x07"), candidate("Old"), candidate("New.", { source: "/etc/passwd" })]), { json });
      expect(r.exitCode).toBe(1);
      expect(r.stdout).toEqual([]);
      expect(r.stderr.slice(4)).toEqual([
        '⚠ source-outside: candidate 1: source "../x.md" is outside the repository; dropped',
        '⚠ source-outside: candidate 4: source "/etc/passwd" is outside the repository; dropped',
        "⚠ value-empty: candidate 2: statement is empty after removing control characters; dropped",
        "⚠ statement-covered: candidate 3: same statement as INV-01 in invariants.yaml; dropped",
        ...MESSAGES.noneLeft(),
      ]);
      expect(existsSync(join(root, DRAFT))).toBe(false);
      expect(r.fsCalls.filter((c) => c.startsWith("open"))).toEqual([]);
    }
  });

  it("[INV-19] exits 1, writes nothing and never calls open when the in-memory check fails", async () => {
    for (const json of [true, false]) {
      const root = repo();
      const r = await run(root, agentReturns(ok), { json, deps: { checkDraft: () => [{ path: "/rules/0/id", message: "forced failure" }] } });
      expect(r.exitCode).toBe(1);
      expect(r.stdout).toEqual([]);
      expect(r.stderr.slice(4)).toEqual(["✖ propose: the draft did not pass validation; nothing was written", "  /rules/0/id  forced failure"]);
      expect(r.fsCalls.filter((c) => c.startsWith("open"))).toEqual([]);
      expect(existsSync(join(root, DRAFT))).toBe(false);
    }
  });

  it("[INV-19] exits 2 and leaves the other file alone when a draft appeared during the run (EEXIST at create)", async () => {
    const root = repo();
    const r = await run(root, agentReturns(ok), {
      deps: {
        open: async (path) => {
          writeFileSync(path, "the owner's bytes\n");
          return Promise.reject(Object.assign(new Error("exists"), { code: "EEXIST" }));
        },
        unlink: async () => {
          throw new Error("unlink must not be called");
        },
      },
    });
    expect(r.exitCode).toBe(2);
    expect(r.stdout).toEqual([]);
    expect(r.stderr.at(-1)).toBe(`✖ propose: ${join(root, DRAFT)} appeared while the agent ran; nothing was written`);
    expect(readFileSync(join(root, DRAFT), "utf8")).toBe("the owner's bytes\n");
  });

  it("[INV-19] removes only its own file when a write fails after creation: lstat matched fstat, unlink once, exit 2", async () => {
    for (const failing of ["write", "sync", "close"] as const) {
      const root = repo();
      const draft = join(root, DRAFT);
      const calls: string[] = [];
      const handle: DraftHandle = {
        stat: async () => {
          calls.push("fstat");
          return { dev: 7, ino: 42 };
        },
        write: async (_b, _o, length) => {
          calls.push("write");
          if (failing === "write") throw Object.assign(new Error("full"), { code: "ENOSPC" });
          return { bytesWritten: length };
        },
        sync: async () => {
          calls.push("sync");
          if (failing === "sync") throw Object.assign(new Error("io"), { code: "EIO" });
        },
        close: async () => {
          calls.push("close");
          if (failing === "close") throw Object.assign(new Error("io"), { code: "EIO" });
        },
      };
      const r = await run(root, agentReturns(ok), {
        deps: {
          open: async (path, flags) => {
            calls.push(`open ${path} ${flags}`);
            return handle;
          },
          lstat: async (path) => {
            if (path === draft && calls.length > 0) {
              calls.push(`lstat ${path}`);
              return { isSymbolicLink: () => false, dev: 7, ino: 42 };
            }
            return lstat(path);
          },
          unlink: async (path) => {
            calls.push(`unlink ${path}`);
          },
        },
      });
      expect(r.exitCode, failing).toBe(2);
      expect(r.stdout).toEqual([]);
      expect(r.stderr.at(-2)).toBe(`✖ propose: writing ${draft} failed (${failing === "write" ? "ENOSPC" : "EIO"})`);
      expect(r.stderr.at(-1)).toBe("  The partly written file was removed. Nothing else in the repository was changed.");
      expect(calls.filter((c) => c.startsWith("unlink"))).toEqual([`unlink ${draft}`]);
      expect(calls.indexOf(`unlink ${draft}`)).toBe(calls.indexOf(`lstat ${draft}`) + 1);
      expect(calls[0]).toBe(`open ${draft} ${DRAFT_FLAGS}`);
    }
  });

  it("[INV-19] does not delete a file that replaced its own (another device or inode)", async () => {
    const root = repo();
    const draft = join(root, DRAFT);
    let opened = false;
    const unlinked: string[] = [];
    const r = await run(root, agentReturns(ok), {
      deps: {
        open: async () => {
          opened = true;
          return { stat: async () => ({ dev: 7, ino: 42 }), write: async () => Promise.reject(Object.assign(new Error("full"), { code: "ENOSPC" })), sync: async () => {}, close: async () => {} };
        },
        lstat: async (path) => (path === draft && opened ? { isSymbolicLink: () => false, dev: 7, ino: 43 } : lstat(path)),
        unlink: async (path) => {
          unlinked.push(path);
        },
      },
    });
    expect(r.exitCode).toBe(2);
    expect(r.stdout).toEqual([]);
    expect(unlinked).toEqual([]);
    expect(r.stderr.at(-1)).toContain("it was left alone");
  });

  it("[INV-19] says the file is gone, and deletes nothing, when it disappeared before the cleanup", async () => {
    const root = repo();
    const draft = join(root, DRAFT);
    let opened = false;
    const unlinked: string[] = [];
    const r = await run(root, agentReturns(ok), {
      deps: {
        open: async () => {
          opened = true;
          return { stat: async () => ({ dev: 7, ino: 42 }), write: async () => Promise.reject(Object.assign(new Error("full"), { code: "ENOSPC" })), sync: async () => {}, close: async () => {} };
        },
        lstat: async (path) => (path === draft && opened ? Promise.reject(Object.assign(new Error("gone"), { code: "ENOENT" })) : lstat(path)),
        unlink: async (path) => {
          unlinked.push(path);
        },
      },
    });
    expect(r.exitCode).toBe(2);
    expect(r.stdout).toEqual([]);
    expect(unlinked).toEqual([]);
    expect(r.stderr.at(-1)).toBe("  The partly written file is no longer there. Nothing else in the repository was changed.");
  });

  it("[INV-20] --json: exactly the E03 report of the drafted rules in draft order, the file written, one ✔ line on stderr", async () => {
    const root = repo({ "docs/a.md": "x\n" });
    const input = [
      candidate("Code three.", { sourceKind: "code-only", lens: "3" }),
      candidate("Doc \x1b[31mseven\x1b[0m.", { lens: "7" }),
      candidate("Outside.", { source: "../x.md" }),
      candidate("Doc one.", { lens: "1", source: "docs/gone.md" }),
    ];
    const r = await run(root, agentReturns(input), { json: true });
    expect(r.exitCode).toBe(0);
    expect(r.stdout).toHaveLength(1);
    const doc = JSON.parse(r.stdout[0]!) as { candidates: Candidate[]; warnings: string[] };
    expect(Object.keys(doc)).toEqual(["schemaVersion", "promptVersion", "candidates", "warnings"]);
    expect(doc.candidates).toEqual([input[3], input[1], input[0]]);
    expect(doc.candidates[1]!.statement).toBe("Doc \x1b[31mseven\x1b[0m.");
    expect(doc.warnings).toEqual([
      'source-outside: candidate 3: source "../x.md" is outside the repository; dropped',
      'source-missing: candidate 4: source "docs/gone.md" was not found in the repository; kept',
    ]);
    const rules = draftOf(root).rules;
    expect(rules).toHaveLength(doc.candidates.length);
    doc.candidates.forEach((c, i) => expect(cleanValue(c.statement)).toBe(rules[i]!.statement));
    expect(r.stderr).toEqual([...MESSAGES.notice(root), ...MESSAGES.written(join(root, DRAFT))]);
  });

  it("[INV-20] human output: the path, the id range, counts per group and lens, what was removed, and the draft guidance (#70 AC6)", async () => {
    const root = repo({ "invariants.yaml": registryText([{ id: "INV-18", statement: "Old." }]) });
    const input = [
      candidate("D7.", { lens: "7" }),
      candidate("C2.", { sourceKind: "code-only", lens: "2" }),
      candidate("Old"),
      candidate("D7.", { lens: "7" }),
      candidate("Out.", { source: "/etc/x" }),
      candidate("CX.", { sourceKind: "code-only", lens: "free text" }),
      candidate("D1.", { lens: "1" }),
    ];
    const r = await run(root, agentReturns(input));
    expect(r.exitCode).toBe(0);
    const v = `candidates-v3+${PROMPT_PIN}+skip-registry-v1+${ADDENDUM_PIN}`;
    expect(r.stdout).toEqual([
      `Draft registry written to ${join(root, DRAFT)}: 4 rule(s), INV-19 to INV-22, prompt ${v}`,
      "  documented, status proposed:            2 (lens 1: 1, lens 7: 1)",
      "  inferred from code, status to-confirm:  2 (lens 2: 1, lens not given: 1)",
      "  removed before writing: 1 already in invariants.yaml, 1 repeated, 1 outside the repository",
      "",
      "This is a draft to complete, not a finished registry:",
      "  - The agent misses rules. Add the promises that are missing yourself.",
      "  - Review every rule: edit or delete it, and set status: approved only for the rules you accept.",
      "  - Rules with status to-confirm were inferred from code and may describe a bug.",
      "  - Reworded copies of rules in invariants.yaml are not removed; look for them.",
      "  - No rule is linked to a test yet. `invariantly check` fails until every rule has a test marked with its id, e.g. [INV-19].",
      "  - The ids are provisional. Never give a rule an id that a deleted rule had.",
      "  - Then move the approved rules into invariants.yaml. Nothing else in the repository was changed.",
    ]);
    expect(r.stdout.join("\n")).not.toContain("%");
    expect(r.stderr.slice(4)).toEqual([
      '⚠ source-outside: candidate 5: source "/etc/x" is outside the repository; dropped',
      "⚠ statement-covered: candidate 3: same statement as INV-18 in invariants.yaml; dropped",
      "⚠ statement-repeated: candidate 4: same statement as candidate 1; dropped",
    ]);
  });

  it("[INV-20] human output without a registry: no reworded-copies line, rename to invariants.yaml, no removed line when nothing was removed", async () => {
    const root = repo();
    const r = await run(root, agentReturns([candidate("Only \x1b[2Jone.")]));
    expect(r.exitCode).toBe(0);
    expect(r.stdout[0]).toBe(`Draft registry written to ${join(root, DRAFT)}: 1 rule(s), INV-01, prompt candidates-v3+${PROMPT_PIN}`);
    expect(r.stdout[1]).toBe("  documented, status proposed:            1 (lens 7: 1)");
    expect(r.stdout[2]).toBe("  inferred from code, status to-confirm:  0");
    expect(r.stdout[3]).toBe("");
    expect(r.stdout.join("\n")).not.toContain("Reworded copies");
    expect(r.stdout.at(-1)).toBe("  - Then rename the file to invariants.yaml. Nothing else in the repository was changed.");
    expect(draftOf(root).rules[0]!.statement).toBe("Only one.");
    expect(validateText(readFileSync(join(root, DRAFT), "utf8"), SCHEMA, DRAFT).ok).toBe(true);
  });
});
