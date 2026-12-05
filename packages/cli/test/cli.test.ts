import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Runs the built CLI (the test script builds first), exactly as `npx invariantly` would.
const bin = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const run = (...args: string[]) => spawnSync(process.execPath, [bin, ...args], { encoding: "utf8" });

const write = (text: string) => {
  const file = join(mkdtempSync(join(tmpdir(), "invariantly-")), "invariants.yaml");
  writeFileSync(file, text);
  return file;
};

const valid = `version: 0
rules:
  - id: INV-01
    statement: An order is never shipped before it is paid.
    source: ADR-007
    rationale: Goods would leave the warehouse unpaid.
`;

describe("invariantly CLI", () => {
  it("[INV-04] exits 0 for a valid registry", () => {
    const r = run("validate", write(valid));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("1 rule(s)");
  });

  it("[INV-04] exits 1 for an invalid registry and lists the problems", () => {
    const r = run("validate", write(`${valid}  - id: INV-01\n    statement: x\n    source: y\n    rationale: z\n`));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("duplicate id INV-01");
  });

  it("[INV-04] exits 2 for a missing file or an unknown command", () => {
    expect(run("validate", "/nonexistent/invariants.yaml").status).toBe(2);
    expect(run("frobnicate").status).toBe(2);
    expect(run().status).toBe(2);
  });

  it("prints machine-readable output with --json", () => {
    const r = run("validate", write(valid), "--json");
    expect(JSON.parse(r.stdout)).toMatchObject({ ok: true, ruleCount: 1, problems: [] });
  });

  it("prints the version and help", () => {
    expect(run("--version").stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
    expect(run("--help").status).toBe(0);
  });
});
