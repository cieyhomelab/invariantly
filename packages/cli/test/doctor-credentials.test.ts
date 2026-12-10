import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// INV-11: invariantly never opens, reads, prints or copies an agent CLI's credential
// or session files, never adds to the agent CLI's environment or arguments, and never
// starts a sign-in. These tests run the built CLI under an fs-trace preload with a
// HOME full of sentinel credential files and a fake `claude` that records how it ran.

const pkgDir = realpathSync(fileURLToPath(new URL("..", import.meta.url)));
const bin = join(pkgDir, "dist", "index.js");
const preload = join(pkgDir, "test", "fixtures", "fs-trace.mjs");
const SENTINEL = "SENTINEL-c0ffee-do-not-read";

interface TraceEntry { kind: "open" | "read" | "copy" | "stat" | "access" | "write" | "spawn"; call: string; path: string; dest?: string; args?: string[] }

const inside = (root: string, path: string) => {
  const rel = relative(root, path);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
};

/** A temp HOME holding sentinel agent credential and session files. */
function sentinelHome() {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "invariantly-home-")));
  mkdirSync(join(home, ".claude"));
  mkdirSync(join(home, ".config", "claude"), { recursive: true });
  writeFileSync(join(home, ".claude", ".credentials.json"), `{"token":"${SENTINEL}"}`);
  writeFileSync(join(home, ".claude", "settings.json"), `{"secret":"${SENTINEL}"}`);
  writeFileSync(join(home, ".claude.json"), `{"oauthAccount":"${SENTINEL}"}`);
  writeFileSync(join(home, ".config", "claude", "config.json"), `{"key":"${SENTINEL}"}`);
  // The agent CLI's configuration and credential locations under this HOME.
  const agentLocations = [join(home, ".claude"), join(home, ".claude.json"), join(home, ".config", "claude")];
  return { home, agentLocations };
}

/** A fake `claude` in `dir` that records its argv and environment, then prints a version. */
function fakeClaude(dir: string) {
  mkdirSync(dir, { recursive: true });
  const record = join(realpathSync(mkdtempSync(join(tmpdir(), "invariantly-record-"))), "run.json");
  const script = `#!${process.execPath}
require("node:fs").writeFileSync(${JSON.stringify(record)}, JSON.stringify({ argv: process.argv.slice(2), env: process.env }));
console.log("2.1.211 (Claude Code)");
`;
  writeFileSync(join(dir, "claude"), script);
  chmodSync(join(dir, "claude"), 0o755);
  return { path: join(dir, "claude"), record };
}

function traced(env: Record<string, string>, ...args: string[]) {
  const trace = join(realpathSync(mkdtempSync(join(tmpdir(), "invariantly-trace-"))), "trace.jsonl");
  writeFileSync(trace, "");
  const { CI: _ci, ...base } = process.env;
  const fullEnv = { ...base, ...env, INVARIANTLY_FS_TRACE: trace } as Record<string, string>;
  const r = spawnSync(process.execPath, ["--import", preload, ...args], { encoding: "utf8", env: fullEnv });
  const entries = readFileSync(trace, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line) as TraceEntry);
  return { ...r, entries, env: fullEnv };
}

/** Every open, read and copy path (both ends of a copy) stays in the package and out of the agent locations. */
function expectContentAccessConfined(entries: TraceEntry[], agentLocations: string[]) {
  const contentPaths = entries
    .filter((e) => e.kind === "open" || e.kind === "read" || e.kind === "copy")
    .flatMap((e) => (e.dest === undefined ? [e.path] : [e.path, e.dest]));
  expect(contentPaths.length).toBeGreaterThan(0);
  for (const path of contentPaths) {
    expect(inside(pkgDir, path), `${path} is outside ${pkgDir}`).toBe(true);
    for (const location of agentLocations) expect(inside(location, path), `${path} is in ${location}`).toBe(false);
  }
  expect(entries.filter((e) => e.kind === "write")).toEqual([]);
}

describe("doctor credential boundary", () => {
  it("[INV-11] opens, reads and copies only files in its package, never the agent credential files", () => {
    const { home, agentLocations } = sentinelHome();
    const bindir = realpathSync(mkdtempSync(join(tmpdir(), "invariantly-bin-")));
    fakeClaude(bindir);
    const r = traced({ HOME: home, PATH: bindir }, bin, "doctor");
    expect(r.status).toBe(0);
    expectContentAccessConfined(r.entries, agentLocations);
    // Nothing under HOME is touched at all, not even with stat.
    expect(r.entries.filter((e) => inside(home, e.path))).toEqual([]);
    expect(r.stdout + r.stderr).not.toContain(SENTINEL);
  });

  it("[INV-11] starts claude with exactly --version and the caller's environment unchanged", () => {
    const { home } = sentinelHome();
    const bindir = realpathSync(mkdtempSync(join(tmpdir(), "invariantly-bin-")));
    const { path, record } = fakeClaude(bindir);
    const r = traced({ HOME: home, PATH: bindir, SOME_USER_VAR: "kept as is" }, bin, "doctor");
    expect(r.status).toBe(0);
    // Exactly one child process: the resolved claude, with exactly --version.
    expect(r.entries.filter((e) => e.kind === "spawn")).toEqual([{ kind: "spawn", call: "execFile", path, args: ["--version"] }]);
    const run = JSON.parse(readFileSync(record, "utf8")) as { argv: string[]; env: Record<string, string> };
    expect(run.argv).toEqual(["--version"]);
    expect(run.env).toEqual(r.env);
  });

  it("[INV-11] does not start claude when CI is set", () => {
    const { home, agentLocations } = sentinelHome();
    const bindir = realpathSync(mkdtempSync(join(tmpdir(), "invariantly-bin-")));
    const { record } = fakeClaude(bindir);
    const r = traced({ HOME: home, PATH: bindir, CI: "true" }, bin, "doctor");
    expect(r.status).toBe(2);
    expect(existsSync(record)).toBe(false);
    expect(r.entries.filter((e) => e.kind === "spawn")).toEqual([]);
    expect(r.entries.filter((e) => e.kind === "stat" || e.kind === "access")).toEqual([]);
    expectContentAccessConfined(r.entries, agentLocations);
  });

  it("[INV-11] with the legacy local install on PATH, only stats and accesses its executable", () => {
    const { home, agentLocations } = sentinelHome();
    const legacy = join(home, ".claude", "local");
    const { path, record } = fakeClaude(legacy);
    const r = traced({ HOME: home, PATH: legacy }, bin, "doctor");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(`✔ Claude CLI starts — 2.1.211 (Claude Code) at ${path}`);
    expect(JSON.parse(readFileSync(record, "utf8")).argv).toEqual(["--version"]);
    expect(r.entries.filter((e) => e.kind === "spawn")).toEqual([{ kind: "spawn", call: "execFile", path, args: ["--version"] }]);
    expectContentAccessConfined(r.entries, agentLocations);
    // Its single spawn is asserted above; every file-system call under ~/.claude is a stat or access of it.
    const underClaude = r.entries.filter((e) => e.kind !== "spawn" && (inside(join(home, ".claude"), e.path) || e.path === join(home, ".claude.json")));
    expect(underClaude.length).toBeGreaterThan(0);
    for (const e of underClaude) {
      expect(["stat", "access"]).toContain(e.kind);
      expect(e.path).toBe(path);
    }
    expect(r.stdout + r.stderr).not.toContain(SENTINEL);
  });

  it("[INV-11] doctor.ts imports only fs/promises, child_process and path, and names no credential location", () => {
    const source = readFileSync(join(pkgDir, "src", "doctor.ts"), "utf8");
    const imports = [...source.matchAll(/^\s*import\s[^;]*?from\s+["']([^"']+)["']/gm)].map((m) => m[1]);
    expect(new Set(imports)).toEqual(new Set(["node:child_process", "node:fs/promises", "node:path"]));
    expect(source).not.toMatch(/\bimport\s*\(|\brequire\s*\(/);
    expect(source).not.toMatch(/homedir|\bHOME\b|(?<![\w-])\.claude|keychain|auth\s+(status|login)/i);
  });
});

// Negative control: the trace must see a read of the sentinel through every wrapped
// API, so a preload that silently stopped tracing fails here instead of letting the
// [INV-11] tests pass on an empty trace.
describe("fs-trace preload", () => {
  it("records reads, opens and copies of a credential file, and child processes", () => {
    const { home } = sentinelHome();
    const credentials = join(home, ".claude", ".credentials.json");
    const copy = join(home, "copy.json");
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "invariantly-negative-")));
    const script = join(dir, "reader.mjs");
    writeFileSync(script, `import fs, { readFileSync, copyFileSync, openSync } from "node:fs";
import { readFile } from "node:fs/promises";
const target = ${JSON.stringify(credentials)};
readFileSync(target, "utf8");
await readFile(target, "utf8");
await fs.promises.readFile(target, "utf8");
copyFileSync(target, ${JSON.stringify(copy)});
openSync(target, "r");
const { execFileSync } = await import("node:child_process");
execFileSync("/bin/cat", [target]);
`);
    const r = traced({ HOME: home }, script);
    expect(r.status).toBe(0);
    const calls = r.entries.filter((e) => e.path === credentials).map((e) => e.call);
    expect(calls).toEqual(expect.arrayContaining(["readFileSync", "readFile", "copyFileSync", "openSync"]));
    expect(calls.filter((c) => c === "readFile")).toHaveLength(2);
    expect(r.entries.find((e) => e.call === "copyFileSync")?.dest).toBe(copy);
    expect(r.entries.filter((e) => e.kind === "spawn")).toEqual([{ kind: "spawn", call: "execFileSync", path: "/bin/cat", args: [credentials] }]);
  });
});
