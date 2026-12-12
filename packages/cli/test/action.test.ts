import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parse } from "yaml";
// @ts-expect-error -- plain ESM script without type declarations
import { main, render } from "../../../action/run.mjs";
import { QUIET_GIT_ENV } from "./quiet-git.js";

// The GitHub Action (action.yml + action/run.mjs). Tests marked [INV-10] guard: no AI call, no secret, and
// a job result driven only by coverage (exit 1) or setup errors (exit 2), never by a contract change.
const root = fileURLToPath(new URL("../../../", import.meta.url));
const script = join(root, "action", "run.mjs");
const cliDir = fileURLToPath(new URL("../", import.meta.url));
const version = (JSON.parse(readFileSync(join(cliDir, "package.json"), "utf8")) as { version: string }).version;
const fixtureDir = fileURLToPath(new URL("./fixtures/action/", import.meta.url));
const fixture = (name: string) => readFileSync(join(fixtureDir, name), "utf8");
const BASE = "1111111111111111111111111111111111111111";

type Rendered = { summary: string; log: string; exit: number };
const show = (stdout: string, exit: number, base: string | undefined = BASE, stderr = ""): Rendered =>
  render({ stdout, stderr, exit, base, version });
const edit = (name: string, change: (doc: Record<string, any>) => void) => {
  const doc = JSON.parse(fixture(name));
  change(doc);
  return JSON.stringify(doc);
};

describe("action render()", () => {
  it("[INV-10] passes with full coverage and no contract change", () => {
    const r = show(fixture("pass-no-change.json"), 0);
    expect(r.exit).toBe(0);
    expect(r.summary).toContain("every rule has an active test");
    expect(r.summary).toContain(`No contract change since \`${BASE}\``);
    expect(r.summary).toContain(`@invariantly/cli@${version}`);
    expect(r.log).toContain("every rule has an active test");
  });

  it("[INV-10] shows a contract change as advisory and keeps exit 0", () => {
    const r = show(fixture("pass-contract-change.json"), 0);
    expect(r.exit).toBe(0);
    expect(r.summary).toContain("### Contract change (advisory — does not fail this job)");
    expect(r.summary).toContain("- `contract-path` `src/contract/api.ts`");
    expect(r.summary).toContain("- `registry` `invariants.yaml` `INV-02`");
    expect(r.summary).not.toContain("No contract change");
  });

  it("lists every recorded reason kind", () => {
    expect(show(fixture("pass-marker-removed.json"), 0).summary).toContain("- `marker-removed` `a.test.ts` `INV-01`");
    expect(show(fixture("fail-untested.json"), 1).summary).toContain("- `skip-added` `test/a.test.ts` `INV-03`");
  });

  it("[INV-10] fails naming untested rules with skipped counts and unknown markers", () => {
    const r = show(fixture("fail-untested.json"), 1);
    expect(r.exit).toBe(1);
    expect(r.summary).toContain("## ❌ invariantly check: 2 problem(s)");
    expect(r.summary).toContain("- `INV-03` no active test (1 skipped or todo)");
    expect(r.summary).toContain("- `test/a.test.ts:4` `[INV-99]`");
    expect(r.log).toContain("INV-03  no active test");
  });

  it("shows warnings in a collapsed block with their codes", () => {
    const r = show(fixture("fail-untested.json"), 1);
    expect(r.summary).toContain("<details><summary>Warnings (1)</summary>");
    expect(r.summary).toContain("- `lexical-fault` `test/test_bad.py:1`");
  });

  it("[INV-10] shows the problems of an invalid registry", () => {
    const r = show(fixture("fail-invalid.json"), 1);
    expect(r.exit).toBe(1);
    expect(r.summary).toContain("### Invalid registry");
    expect(r.summary).toContain("- `(file)` YAML: Flow sequence");
  });

  it("[INV-10] prints an unknown reason kind as-is and keeps the exit code", () => {
    const stdout = edit("pass-contract-change.json", (d) => { d.contractChange.reasons[0].kind = "future-kind"; });
    const r = show(stdout, 0);
    expect(r.exit).toBe(0);
    expect(r.summary).toContain("- `future-kind` `src/contract/api.ts`");
  });

  it("prints an unknown warning code as-is and keeps the exit code", () => {
    const stdout = edit("fail-untested.json", (d) => { d.warnings[0].code = "brand-new-code"; d.extra = { ignored: true }; });
    const r = show(stdout, 1);
    expect(r.exit).toBe(1);
    expect(r.summary).toContain("`brand-new-code`");
  });

  it("reports coverage only when no base was given", () => {
    const r: Rendered = render({ stdout: fixture("nobase-fail.json"), stderr: "", exit: 1, base: undefined, version });
    expect(r.exit).toBe(1);
    expect(r.summary).toContain("Contract change not evaluated");
  });

  it("[INV-10] adds the fetch-depth hint for a missing base ref and exits 2", () => {
    const r = show("", 2, BASE, fixture("exit2-missing-base.stderr.txt"));
    expect(r.exit).toBe(2);
    expect(r.summary).toContain("base ref not found");
    expect(r.summary).toContain("set `fetch-depth: 0` on the `actions/checkout` step");
    expect(r.log).toContain("fetch-depth: 0");
    const merge = show("", 2, BASE, "merge base not found: abc and HEAD share no history");
    expect(merge.summary).toContain("fetch-depth: 0");
  });

  it("gives no hint for other exit 2 errors", () => {
    const r = show("", 2, BASE, "File not found: invariants.yaml\n");
    expect(r.exit).toBe(2);
    expect(r.summary).toContain("File not found: invariants.yaml");
    expect(r.summary).not.toContain("fetch-depth");
  });

  const bad: Array<[string, string, number, string | undefined]> = [
    ["empty output", "", 0, BASE],
    ["malformed JSON", "{", 0, BASE],
    ["a JSON array", "[]", 0, BASE],
    ["an unsupported schema version", edit("pass-no-change.json", (d) => { d.schemaVersion = 2; }), 0, BASE],
    ["ok disagreeing with exit 0", edit("pass-no-change.json", (d) => { d.ok = false; }), 0, BASE],
    ["ok disagreeing with exit 1", fixture("pass-no-change.json"), 1, BASE],
    ["a non-boolean ok", edit("pass-no-change.json", (d) => { d.ok = "yes"; }), 0, BASE],
    ["a missing untested list", edit("pass-no-change.json", (d) => { delete d.untested; }), 0, BASE],
    ["a malformed untested entry", edit("fail-untested.json", (d) => { d.untested[0].skipped = "1"; }), 1, BASE],
    ["a malformed problem", edit("fail-invalid.json", (d) => { d.problems[0] = { path: 1 }; }), 1, BASE],
    ["a malformed unknown marker", edit("fail-untested.json", (d) => { d.unknownMarkers[0].line = "4"; }), 1, BASE],
    ["a warning code that is not a string", edit("fail-untested.json", (d) => { d.warnings[0].code = 7; }), 1, BASE],
    ["missing contractChange with --base", edit("pass-no-change.json", (d) => { delete d.contractChange; }), 0, BASE],
    ["changed true with no reasons", edit("pass-no-change.json", (d) => { d.contractChange.changed = true; }), 0, BASE],
    ["changed false with reasons", edit("pass-contract-change.json", (d) => { d.contractChange.changed = false; }), 0, BASE],
    ["a null reason", edit("pass-contract-change.json", (d) => { d.contractChange.reasons = [null]; }), 0, BASE],
    ["a reason kind that is not a string", edit("pass-contract-change.json", (d) => { d.contractChange.reasons[0].kind = 3; }), 0, BASE],
    ["a ruleId that is not a string", edit("pass-contract-change.json", (d) => { d.contractChange.reasons[1].ruleId = 2; }), 0, BASE],
    ["an unexpected exit status", fixture("pass-no-change.json"), 3, BASE],
  ];
  it.each(bad)("[INV-10] exits 2 with 'unexpected CLI output' for %s", (_name, stdout, exit, base) => {
    const r = show(stdout, exit, base);
    expect(r.exit).toBe(2);
    expect(r.summary).toContain("unexpected CLI output");
    expect(r.log).toContain("unexpected CLI output");
  });

  describe("registry links (#111)", () => {
    it("[INV-10] counts and lists link problems when they are the only failure, and keeps exit 1", () => {
      const r = show(fixture("fail-link-problems.json"), 1);
      expect(r.exit).toBe(1);
      expect(r.summary).toContain("## ❌ invariantly check: 2 problem(s)");
      expect(r.log).toContain("❌ invariants.yaml: 2 problem(s)");
      expect(r.summary).toContain(
        "### Broken registry links\n\n" +
          "- `INV-01` `link-not-found` `test/a.test.ts::gone` `/rules/0/tests/0`\n" +
          "- `INV-02` `link-ambiguous` `test/a.test.ts::twice` `/rules/1/tests/1`\n",
      );
      expect(r.log).toContain("  INV-01  link-not-found  test/a.test.ts::gone  [/rules/0/tests/0]");
      expect(r.log).toContain("  INV-02  link-ambiguous  test/a.test.ts::twice  [/rules/1/tests/1]");
      expect(r.summary).not.toContain("### Rules without an active test");
      expect(r.summary).not.toContain("### Markers naming no rule");
    });

    it("[INV-10] adds link problems to untested rules and unknown markers in the count, after the marker section", () => {
      const stdout = edit("fail-untested.json", (d) => {
        d.linkProblems = [{ code: "link-not-found", id: "INV-02", path: "/rules/1/tests/0", test: "test/a.test.ts::x" }];
      });
      const r = show(stdout, 1);
      expect(r.exit).toBe(1);
      expect(r.summary).toContain("## ❌ invariantly check: 3 problem(s)");
      expect(r.summary.indexOf("### Markers naming no rule")).toBeLessThan(r.summary.indexOf("### Broken registry links"));
      expect(r.summary.indexOf("### Broken registry links")).toBeLessThan(r.summary.indexOf("### Contract change"));
    });

    it("shows link-outside-test-set like any other warning", () => {
      const r = show(fixture("fail-link-problems.json"), 1);
      expect(r.summary).toContain("<details><summary>Warnings (1)</summary>");
      expect(r.summary).toContain("- `link-outside-test-set` `e2e/flow.spec.ts` INV-02: linked test e2e/flow.spec.ts::login is not in the test set");
      expect(r.log).toContain("  ⚠ link-outside-test-set  e2e/flow.spec.ts  INV-02: linked test");
    });

    it("[INV-10] lists link-removed and linked-test-removed as advisory reasons with the existing layout", () => {
      const r = show(fixture("fail-link-problems.json"), 1);
      expect(r.exit).toBe(1);
      expect(r.summary).toContain(
        "### Contract change (advisory — does not fail this job)\n\n" +
          "- `link-removed` `invariants.yaml` `INV-01`\n" +
          "- `linked-test-removed` `test/a.test.ts` `INV-02`\n",
      );
      expect(r.log).toContain("  link-removed  invariants.yaml  INV-01");
      expect(r.log).toContain("  linked-test-removed  test/a.test.ts  INV-02");
      const pass = edit("pass-no-change.json", (d) => {
        d.linkProblems = [];
        d.contractChange = { changed: true, reasons: [{ kind: "link-removed", path: "invariants.yaml", ruleId: "INV-01" }] };
      });
      const p = show(pass, 0);
      expect(p.exit).toBe(0);
      expect(p.summary).toContain("- `link-removed` `invariants.yaml` `INV-01`");
    });

    it("makes link problem text inert in the summary", () => {
      const stdout = edit("fail-link-problems.json", (d) => {
        d.linkProblems[0].test = "a`b.test.ts::<img src=x onerror=alert(1)>\n## heading";
        d.linkProblems[0].id = "INV-<b>";
      });
      const r = show(stdout, 1);
      expect(r.summary).toContain("- `INV-<b>` `link-not-found` ``a`b.test.ts::<img src=x onerror=alert(1)> ## heading`` `/rules/0/tests/0`");
      expect(r.summary).not.toContain("\n## heading");
      expect(r.log).not.toContain("\n## heading");
    });

    // Golden outputs were produced by the renderer before #111 (fixtures without linkProblems,
    // the shape older CLIs emit); a CLI with registry links emits linkProblems: [] for the same registry.
    const golden = JSON.parse(fixture("render-golden.json")) as {
      version: string;
      cases: Record<string, { fixture: string; exit: number; base: string | null; output: Rendered }>;
    };
    const goldenCases = Object.entries(golden.cases).map(([name, c]) => ({ name, ...c, base: c.base ?? undefined }));

    it("covers every marker-only fixture with and without a base", () => {
      expect(goldenCases).toHaveLength(12);
    });

    it.each(goldenCases)("[INV-10] renders $name byte-identically to before registry links", ({ fixture: file, exit, base, output }) => {
      const stdout = fixture(file);
      expect(JSON.parse(stdout)).not.toHaveProperty("linkProblems");
      expect(render({ stdout, stderr: "", exit, base, version: golden.version })).toEqual(output);
    });

    it.each(goldenCases)("[INV-10] renders $name byte-identically with an empty linkProblems", ({ fixture: file, exit, base, output }) => {
      const stdout = edit(file, (d) => { d.linkProblems = []; });
      expect(render({ stdout, stderr: "", exit, base, version: golden.version })).toEqual(output);
    });

    const malformed: Array<[string, (d: Record<string, any>) => void, string]> = [
      ["linkProblems null", (d) => { d.linkProblems = null; }, "linkProblems is not an array"],
      ["linkProblems an object", (d) => { d.linkProblems = { code: "link-not-found" }; }, "linkProblems is not an array"],
      ["a null link problem", (d) => { d.linkProblems = [null]; }, "linkProblems[0] is malformed"],
      ["a link problem without test", (d) => { delete d.linkProblems[1].test; }, "linkProblems[1] is malformed"],
      ["a link problem whose code is not a string", (d) => { d.linkProblems[0].code = 1; }, "linkProblems[0] is malformed"],
      ["a link problem whose id is not a string", (d) => { d.linkProblems[0].id = ["INV-01"]; }, "linkProblems[0] is malformed"],
      ["a link problem whose path is not a string", (d) => { d.linkProblems[0].path = 0; }, "linkProblems[0] is malformed"],
    ];
    it.each(malformed)("[INV-10] exits 2 with 'unexpected CLI output' for %s", (_name, change, reason) => {
      const r = show(edit("fail-link-problems.json", change), 1);
      expect(r.exit).toBe(2);
      expect(r.summary).toContain("unexpected CLI output");
      expect(r.summary).toContain(reason);
    });
  });

  it("makes repository text inert in the summary", () => {
    const stdout = edit("fail-untested.json", (d) => {
      d.unknownMarkers[0].file = "a`b<script>.test.ts";
      d.warnings[0].message = "<img src=x onerror=alert(1)> **bold**\n## heading";
    });
    const r = show(stdout, 1);
    expect(r.summary).not.toContain("<img");
    expect(r.summary).not.toContain("\n## heading");
    expect(r.summary).toContain("- ``a`b<script>.test.ts:4``");
  });
});

describe("action run.mjs end to end", () => {
  /** A fake `npm` that records its arguments and "installs" the built CLI by linking packages/cli. */
  const fakeNpm = () => {
    const dir = mkdtempSync(join(tmpdir(), "invariantly-npm-"));
    const npm = join(dir, "npm");
    writeFileSync(
      npm,
      `#!/bin/sh
printf '%s\\n' "$@" > "$FAKE_NPM_LOG"
env > "$FAKE_NPM_LOG.env"
if [ -n "$FAKE_NPM_FAIL" ]; then echo "npm ERR! 404 Not Found - @invariantly/cli" >&2; exit 1; fi
prefix=""; prev=""
for a in "$@"; do [ "$prev" = "--prefix" ] && prefix="$a"; prev="$a"; done
mkdir -p "$prefix/node_modules/@invariantly"
ln -sfn "$FAKE_CLI" "$prefix/node_modules/@invariantly/cli"
`,
    );
    chmodSync(npm, 0o755);
    return { dir, log: join(dir, "args.txt") };
  };

  const gitEnv = {
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "t",
    GIT_AUTHOR_EMAIL: "t@example.invalid",
    GIT_COMMITTER_NAME: "t",
    GIT_COMMITTER_EMAIL: "t@example.invalid",
    // Background maintenance off for every fixture git call (see quiet-git.ts).
    ...QUIET_GIT_ENV,
  };
  const git =(cwd: string, ...args: string[]) => {
    const r = spawnSync("git", args, { cwd, env: { ...process.env, ...gitEnv }, encoding: "utf8" });
    if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
    return r.stdout.trim();
  };

  /** A workspace with a registry, one test, its own package.json, committed to git. */
  const workspace = (tested = true) => {
    const ws = mkdtempSync(join(tmpdir(), "invariantly-ws-"));
    writeFileSync(join(ws, "invariants.yaml"), "version: 0\nrules:\n  - id: INV-01\n    statement: A.\n    source: S\n    rationale: R\n");
    writeFileSync(join(ws, "a.test.ts"), tested ? 'it("[INV-01] a", () => {});\n' : 'it("a", () => {});\n');
    writeFileSync(join(ws, "package.json"), JSON.stringify({ name: "caller", version: "9.9.9", dependencies: { "@invariantly/cli": "9.9.9" } }));
    git(ws, "init", "-q", "-b", "main");
    git(ws, "add", "-A");
    git(ws, "commit", "-qm", "base");
    return ws;
  };

  const runAction = (cwd: string, env: Record<string, string | undefined>, entry?: string) => {
    const npm = fakeNpm();
    const temp = mkdtempSync(join(tmpdir(), "invariantly-runner-"));
    const summary = join(temp, "summary.md");
    const full: Record<string, string | undefined> = {
      ...process.env,
      ...gitEnv,
      PATH: `${npm.dir}${delimiter}${process.env.PATH}`,
      FAKE_NPM_LOG: npm.log,
      FAKE_CLI: cliDir,
      RUNNER_TEMP: temp,
      GITHUB_STEP_SUMMARY: summary,
      INV_FILE: "invariants.yaml",
      INV_EVENT: "pull_request",
      ...env,
    };
    for (const key of Object.keys(full)) if (full[key] === undefined) delete full[key];
    const r = spawnSync(process.execPath, [entry ?? script], { cwd, env: full as NodeJS.ProcessEnv, encoding: "utf8" });
    const read = (path: string) => { try { return readFileSync(path, "utf8"); } catch { return ""; } };
    return { status: r.status, stdout: r.stdout, stderr: r.stderr, summary: read(summary), npmArgs: read(npm.log).split("\n"), npmEnv: read(`${npm.log}.env`) };
  };

  it("installs the Action's own CLI version with --ignore-scripts, not the caller's", () => {
    const ws = workspace();
    const r = runAction(ws, { INV_BASE: git(ws, "rev-parse", "HEAD") });
    expect(r.npmArgs).toContain(`@invariantly/cli@${version}`);
    expect(r.npmArgs).toContain("--ignore-scripts");
    expect(r.npmArgs).toContain("--no-save");
    expect(r.npmArgs.join(" ")).not.toContain("9.9.9");
    expect(r.status).toBe(0);
    expect(r.summary).toContain("every rule has an active test");
    expect(r.summary).toContain("No contract change since");
    expect(r.summary).toContain(`@invariantly/cli@${version}`);
  });

  it("runs when started through a symlinked path instead of exiting 0 silently", () => {
    const link = join(mkdtempSync(join(tmpdir(), "invariantly-link-")), "repo");
    symlinkSync(root, link);
    const r = runAction(workspace(false), { INV_EVENT: "push" }, join(link, "action", "run.mjs"));
    expect(r.status).toBe(1);
    expect(r.summary).toContain("`INV-01` no active test");
  });

  it("[INV-10] refuses a file input that looks like a flag", () => {
    const r = runAction(workspace(), { INV_EVENT: "push", INV_FILE: "--help" });
    expect(r.status).toBe(2);
    expect(r.summary).toContain("invalid file input");
    expect(r.npmArgs).toEqual([""]);
  });

  it("keeps CLI output from acting as workflow commands on GitHub", () => {
    const r = runAction(workspace(), { INV_EVENT: "push", GITHUB_ACTIONS: "true" });
    const lines = r.stdout.trim().split("\n");
    const token = lines[0].replace("::stop-commands::", "");
    expect(lines[0]).toMatch(/^::stop-commands::invariantly-/);
    expect(lines.at(-1)).toBe(`::${token}::`);
  });

  it("[INV-10] fails the job with exit 1 for an invalid registry", () => {
    const ws = workspace();
    writeFileSync(join(ws, "invariants.yaml"), "version: 0\nrules:\n  - id: INV-01\n    statement: A.\n");
    const r = runAction(ws, { INV_EVENT: "push" });
    expect(r.status).toBe(1);
    expect(r.summary).toContain("### Invalid registry");
    expect(r.summary).toContain("source");
  });

  it("[INV-10] passes the job when the pull request changes a contract", () => {
    const ws = workspace();
    const base = git(ws, "rev-parse", "HEAD");
    writeFileSync(join(ws, "invariants.yaml"), readFileSync(join(ws, "invariants.yaml"), "utf8").replace("statement: A.", "statement: A, reworded."));
    git(ws, "commit", "-qam", "reword INV-01");
    const r = runAction(ws, { INV_BASE: base });
    expect(r.status).toBe(0);
    expect(r.summary).toContain("### Contract change (advisory — does not fail this job)");
    expect(r.summary).toContain("- `registry` `invariants.yaml` `INV-01`");
  });

  it("[INV-10] passes no credential-looking variable to npm or the CLI", () => {
    const r = runAction(workspace(), {
      INV_EVENT: "push",
      NODE_AUTH_TOKEN: "x1",
      GITHUB_TOKEN: "x2",
      NPM_CONFIG__AUTH: "x3",
      MY_SECRET: "x4",
      ACTIONS_ID_TOKEN_REQUEST_URL: "x5",
    });
    expect(r.status).toBe(0);
    expect(r.npmEnv).toContain("FAKE_CLI=");
    for (const name of ["NODE_AUTH_TOKEN", "GITHUB_TOKEN", "NPM_CONFIG__AUTH", "MY_SECRET", "ACTIONS_ID_TOKEN_REQUEST_URL"]) {
      expect(r.npmEnv).not.toContain(`${name}=`);
    }
  });

  it("[INV-10] fails the job when a rule has no active test", () => {
    const ws = workspace(false);
    const r = runAction(ws, { INV_BASE: git(ws, "rev-parse", "HEAD") });
    expect(r.status).toBe(1);
    expect(r.summary).toContain("`INV-01` no active test");
  });

  it("[INV-10] fails the job and lists the link when a registry link is the only problem", () => {
    const ws = workspace();
    writeFileSync(join(ws, "invariants.yaml"), `${readFileSync(join(ws, "invariants.yaml"), "utf8")}    tests:\n      - a.test.ts::gone\n`);
    const r = runAction(ws, { INV_EVENT: "push" });
    expect(r.status).toBe(1);
    expect(r.summary).toContain("## ❌ invariantly check: 1 problem(s)");
    expect(r.summary).toContain("- `INV-01` `link-not-found` `a.test.ts::gone` `/rules/0/tests/0`");
    expect(r.stdout).toContain("INV-01  link-not-found  a.test.ts::gone  [/rules/0/tests/0]");
  });

  it("[INV-10] exits 2 with 'could not install' when the install fails", () => {
    const r = runAction(workspace(), { INV_BASE: BASE, FAKE_NPM_FAIL: "1" });
    expect(r.status).toBe(2);
    expect(r.stdout).toContain(`could not install @invariantly/cli@${version}`);
    expect(r.stdout).toContain("npm ERR! 404");
    expect(r.summary).toContain("could not install");
  });

  it("[INV-10] exits 2 with the fetch-depth hint for a base commit missing from the checkout", () => {
    const r = runAction(workspace(), { INV_BASE: BASE });
    expect(r.status).toBe(2);
    expect(r.stdout).toContain("base ref not found");
    expect(r.stdout).toContain("fetch-depth: 0");
    expect(r.summary).toContain("set `fetch-depth: 0` on the `actions/checkout` step");
  });

  it("[INV-10] exits 2 when a pull_request event has no base SHA, before installing", () => {
    const r = runAction(workspace(), { INV_BASE: "" });
    expect(r.status).toBe(2);
    expect(r.stdout).toContain("no base commit");
    expect(r.summary).toContain("no base commit");
    expect(r.npmArgs).toEqual([""]);
  });

  it("[INV-10] refuses pull_request_target", () => {
    const r = runAction(workspace(), { INV_EVENT: "pull_request_target", INV_BASE: BASE });
    expect(r.status).toBe(2);
    expect(r.summary).toContain("pull\\_request\\_target is not supported");
  });

  it("runs coverage only on a push event", () => {
    const r = runAction(workspace(), { INV_EVENT: "push", INV_BASE: "" });
    expect(r.status).toBe(0);
    expect(r.summary).toContain("Contract change not evaluated");
  });

  it("still logs the result without GITHUB_STEP_SUMMARY", () => {
    const r = runAction(workspace(), { INV_EVENT: "push", GITHUB_STEP_SUMMARY: undefined });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("every rule has an active test");
  });

  it("[INV-10] exits 2 when the summary cannot be appended", () => {
    const dir = mkdtempSync(join(tmpdir(), "invariantly-summary-"));
    const r = runAction(workspace(), { INV_EVENT: "push", GITHUB_STEP_SUMMARY: dir });
    expect(r.status).toBe(2);
    expect(r.stdout).toContain("every rule has an active test");
    expect(r.stderr).toContain("cannot write the job summary");
  });

  it("[INV-10] exits 2 when the CLI is terminated by a signal", () => {
    const fake = mkdtempSync(join(tmpdir(), "invariantly-cli-"));
    mkdirSync(join(fake, "dist"));
    writeFileSync(join(fake, "dist", "index.js"), "process.kill(process.pid, 'SIGKILL');\n");
    const r = runAction(workspace(), { INV_EVENT: "push", FAKE_CLI: fake });
    expect(r.status).toBe(2);
    expect(r.stdout).toContain("terminated by SIGKILL");
    expect(r.summary).toContain("terminated by SIGKILL");
  });

  describe("in process", () => {
    afterEach(() => vi.restoreAllMocks());

    it("[INV-10] exits 2 when the CLI cannot be launched", () => {
      const npm = fakeNpm();
      const temp = mkdtempSync(join(tmpdir(), "invariantly-runner-"));
      const summary = join(temp, "summary.md");
      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      const env = {
        PATH: `${npm.dir}${delimiter}${process.env.PATH}`,
        FAKE_NPM_LOG: npm.log,
        FAKE_CLI: cliDir,
        RUNNER_TEMP: temp,
        GITHUB_STEP_SUMMARY: summary,
        INV_EVENT: "push",
      };
      const exit = main(env, { node: join(temp, "no-such-node") });
      expect(exit).toBe(2);
      expect(log.mock.calls.join("\n")).toContain("could not run the CLI");
      expect(readFileSync(summary, "utf8")).toContain("could not run the CLI");
    });
  });
});

describe("action.yml static audit", () => {
  const text = readFileSync(join(root, "action.yml"), "utf8");
  const action = parse(text) as {
    inputs: Record<string, { default?: string }>;
    outputs?: unknown;
    runs: { using: string; steps: Array<{ run?: string; uses?: string; env?: Record<string, string> }> };
  };
  const source = readFileSync(script, "utf8");

  it("[INV-10] references no secret or token", () => {
    for (const body of [text, source]) {
      expect(body).not.toMatch(/\bsecrets\b/);
      expect(body).not.toMatch(/github\.token/);
      expect(body).not.toMatch(/GITHUB_TOKEN/);
    }
  });

  it("[INV-10] installs no agent CLI", () => {
    for (const body of [text, source]) {
      expect(body).not.toMatch(/claude|codex|gemini|@anthropic-ai|openai/i);
    }
  });

  it("[INV-10] runs only the Node check, setup-node and run.mjs", () => {
    const steps = action.runs.steps as Array<{ run?: string; uses?: string }>;
    expect(steps).toHaveLength(3);
    expect(steps.filter((s) => s.uses !== undefined).map((s) => s.uses)).toEqual([expect.stringMatching(/^actions\/setup-node@[0-9a-f]{40}$/)]);
    const runs = steps.filter((s) => s.run !== undefined).map((s) => s.run as string);
    expect(runs).toHaveLength(2);
    expect(runs[0]).toContain("process.versions.node");
    expect(runs[0]).not.toMatch(/\b(curl|wget|npm|npx|pip|apt|brew)\b/);
    expect(runs[1].trim()).toBe('node "$GITHUB_ACTION_PATH/action/run.mjs"');
  });

  it("[INV-10] run.mjs starts only npm and node, and never calls fetch", () => {
    expect(source).not.toMatch(/\bfetch\s*\(/);
    expect(source).not.toMatch(/\b(exec|execSync|execFile|execFileSync|spawn|fork)\s*\(/);
    const targets = [...source.matchAll(/spawnSync\(\s*([^,]+),/g)].map((m) => m[1].trim());
    expect(targets).toEqual(['["npm"', '"npm"', "node"]);
  });

  it("is a composite action whose only input is file", () => {
    expect(action.runs.using).toBe("composite");
    expect(Object.keys(action.inputs)).toEqual(["file"]);
    expect(action.inputs.file.default).toBe("invariants.yaml");
    expect(action.outputs).toBeUndefined();
  });

  it("passes inputs and event data to shells only through env", () => {
    for (const step of action.runs.steps) {
      if (step.run !== undefined) expect(step.run).not.toContain("${{");
    }
    const runner = action.runs.steps.find((s) => s.run?.includes("action/run.mjs"));
    expect(runner?.env).toEqual({
      INV_FILE: "${{ inputs.file }}",
      INV_EVENT: "${{ github.event_name }}",
      INV_BASE: "${{ github.event.pull_request.base.sha }}",
    });
  });

  it("[INV-10] gives setup-node no token", () => {
    const setup = action.runs.steps.find((s) => s.uses?.startsWith("actions/setup-node@")) as { with?: Record<string, unknown> } | undefined;
    expect(setup?.with?.token).toBe("");
  });

  it("pins every third-party action by commit SHA", () => {
    for (const step of action.runs.steps) {
      if (step.uses !== undefined) expect(step.uses).toMatch(/@[0-9a-f]{40}$/);
    }
  });

  it("[INV-10] run.mjs imports only Node built-ins without network or AI modules", () => {
    const imports = [...source.matchAll(/^import\s[^;]*?from\s+"([^"]+)"/gm)].map((m) => m[1]);
    expect(imports.length).toBeGreaterThan(0);
    for (const name of imports) expect(["node:fs", "node:path", "node:process", "node:os", "node:child_process"]).toContain(name);
    expect(source).not.toMatch(/\bimport\s*\(/);
    expect(source).not.toMatch(/\brequire\s*\(/);
  });
});
