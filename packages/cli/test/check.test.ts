import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkFile, findTests } from "../src/check.js";

const schema = JSON.parse(
  readFileSync(new URL("../schema/invariants.v0.schema.json", import.meta.url), "utf8"),
) as object;

const registry = (...ids: string[]) =>
  `version: 0\nrules:\n${ids
    .map((id) => `  - id: ${id}\n    statement: An order is never shipped before it is paid.\n    source: ADR-007\n    rationale: Goods would leave unpaid.\n`)
    .join("")}`;

/** Creates a throwaway repository: the registry at its root plus the given files. */
const repo = (ids: string[], files: Record<string, string>) => {
  const root = mkdtempSync(join(tmpdir(), "invariantly-check-"));
  writeFileSync(join(root, "invariants.yaml"), registry(...ids));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return join(root, "invariants.yaml");
};

const markers = (source: string) =>
  findTests(source)
    .filter((t) => t.kind === "test")
    .map((t) => `${t.markers.join(",")}:${t.active ? "active" : "inactive"}`);

describe("findTests", () => {
  it("reads markers from it, test and describe names in any quote style", () => {
    const source = `
      describe("orders [INV-01]", () => {
        it('[INV-02] single', () => {});
        test(\`[INV-03] template \${x}\`, async () => {});
      });`;
    expect(markers(source)).toEqual(["INV-01,INV-02:active", "INV-01,INV-03:active"]);
  });

  it("follows modifier chains such as .each, .concurrent and .only", () => {
    const source = `
      it.each([[1, 2]])("[INV-01] adds %i", () => {});
      test.concurrent("[INV-02] runs", () => {});
      it.only("[INV-03] focused", () => {});
      describe.each([1])("[INV-04] suite %i", () => { it("inner", () => {}); });`;
    expect(markers(source)).toEqual(["INV-01:active", "INV-02:active", "INV-03:active", "INV-04:active"]);
  });

  it("ignores markers inside comments, plain strings, regexes and other objects' methods", () => {
    const source = `
      // it("[INV-01] commented out", () => {});
      /* test("[INV-02] block comment", () => {}); */
      const fixture = 'it("[INV-03] in a string", () => {})';
      const re = /it\\("[INV-04]/;
      router.it("[INV-05] not vitest", () => {});
      it("[INV-06] real", () => { expect(a / b).toBe(c / d); });`;
    expect(markers(source)).toEqual(["INV-06:active"]);
  });

  it("reports the line of each test", () => {
    const found = findTests(`\n\nit("[INV-01] a", () => {});\n/* x\n y */\ntest("[INV-02] b", () => {});`);
    expect(found.map((t) => t.line)).toEqual([3, 6]);
  });
});

describe("check", () => {
  it("[INV-07] reports a rule without a test and exits non-zero", async () => {
    const file = repo(["INV-01", "INV-02"], { "test/a.test.ts": `it("[INV-01] works", () => {});` });
    const result = await checkFile(file, schema);
    expect(result.ok).toBe(false);
    expect(result.untested).toEqual([{ id: "INV-02", path: "/rules/1", skipped: 0 }]);
    expect(result.unknownMarkers).toEqual([]);
  });

  it("[INV-07] reports the file and line of a marker that names an unknown rule", async () => {
    const file = repo(["INV-01"], {
      "test/a.test.ts": `it("[INV-01] works", () => {});\n\nit("[INV-07] stale", () => {});`,
    });
    const result = await checkFile(file, schema);
    expect(result.ok).toBe(false);
    expect(result.unknownMarkers).toEqual([
      { id: "INV-07", file: "test/a.test.ts", line: 3, test: "[INV-07] stale", active: true },
    ]);
  });

  it.each([
    ["it.skip", `it.skip("[INV-01] x", () => {});`],
    ["test.skip", `test.skip("[INV-01] x", () => {});`],
    ["describe.skip", `describe.skip("group", () => { it("[INV-01] x", () => {}); });`],
    ["it.todo", `it.todo("[INV-01] x");`],
    ["test.todo", `test.todo("[INV-01] x");`],
    ["a test without a body", `test("[INV-01] x");`],
    ["xit", `xit("[INV-01] x", () => {});`],
    ["a skipped suite carrying the marker", `describe.skip("[INV-01] group", () => { it("x", () => {}); });`],
  ])("[INV-07] does not count a guarding test that is skipped: %s", async (_label, source) => {
    const file = repo(["INV-01"], { "test/a.test.ts": source });
    const result = await checkFile(file, schema);
    expect(result.ok).toBe(false);
    expect(result.untested).toEqual([{ id: "INV-01", path: "/rules/0", skipped: 1 }]);
  });

  it("[INV-07] reports every problem in one run, across files", async () => {
    const file = repo(["INV-01", "INV-02", "INV-03"], {
      "src/a.test.ts": `it("[INV-01] ok", () => {}); it("[INV-08] stale", () => {});`,
      "test/deep/b.spec.js": `it.skip("[INV-02] off", () => {}); test("[INV-09] stale too", () => {});`,
    });
    const result = await checkFile(file, schema);
    expect(result.untested.map((r) => r.id)).toEqual(["INV-02", "INV-03"]);
    expect(result.unknownMarkers.map((m) => `${m.file}:${m.id}`)).toEqual([
      "src/a.test.ts:INV-08",
      "test/deep/b.spec.js:INV-09",
    ]);
    expect(result.testFileCount).toBe(2);
  });

  it("passes when every rule has an active test and every marker names a rule", async () => {
    const file = repo(["INV-01", "INV-02"], {
      "test/a.test.ts": `describe("[INV-01] suite", () => { it("x", () => {}); });`,
      "test/b.spec.mts": `test("[INV-02] y", () => {}); it.skip("[INV-02] z", () => {});`,
    });
    const result = await checkFile(file, schema);
    expect(result).toMatchObject({ ok: true, untested: [], unknownMarkers: [], testFileCount: 2 });
  });

  it("skips node_modules, dist, dot-directories and non-test files", async () => {
    const file = repo(["INV-01"], {
      "test/a.test.ts": `it("[INV-01] ok", () => {});`,
      "node_modules/pkg/x.test.js": `it("[INV-90] dep", () => {});`,
      "dist/x.test.js": `it("[INV-91] build", () => {});`,
      ".cache/x.test.ts": `it("[INV-92] hidden", () => {});`,
      "src/helpers.ts": `it("[INV-93] not a test file", () => {});`,
    });
    const result = await checkFile(file, schema);
    expect(result).toMatchObject({ ok: true, testFileCount: 1 });
  });

  it("discovers JS test files as before, including those under venv/", async () => {
    const file = repo(["INV-01"], {
      "a.test.ts": `it("[INV-01] a", () => {});`,
      "b.spec.js": `it("[INV-01] b", () => {});`,
      "venv/c.test.ts": `it("[INV-01] c", () => {});`,
      ".venv/d.test.ts": `it("[INV-01] d", () => {});`,
      "test_e.py": "",
    });
    const result = await checkFile(file, schema);
    expect(result.testFileCount).toBe(3);
    expect([...new Set(result.links.map((l) => l.file))]).toEqual(["a.test.ts", "b.spec.js", "venv/c.test.ts"]);
  });

  it("reports validate problems and links nothing when the registry is invalid", async () => {
    const file = repo(["INV-01", "INV-01"], { "test/a.test.ts": `it("[INV-05] x", () => {});` });
    const result = await checkFile(file, schema);
    expect(result.ok).toBe(false);
    expect(result.problems).toEqual([{ path: "/rules/1/id", message: "duplicate id INV-01 (first used at /rules/0/id)" }]);
    expect(result).toMatchObject({ testFileCount: 0, untested: [], unknownMarkers: [], links: [] });
  });

  it("links INV-01 to INV-04 in this repository", async () => {
    const result = await checkFile(fileURLToPath(new URL("../../../invariants.yaml", import.meta.url)), schema);
    expect(result.problems).toEqual([]);
    for (const id of ["INV-01", "INV-02", "INV-03", "INV-04"]) {
      expect(result.links.some((l) => l.id === id && l.active)).toBe(true);
    }
  });
});

describe("check is read-only and offline", () => {
  const snapshot = (root: string): string[] =>
    readdirSync(root, { recursive: true, withFileTypes: true })
      .map((e) => join(e.parentPath, e.name))
      .map((p) => `${p} ${statSync(p).size} ${statSync(p).mtimeMs}`)
      .sort();

  it("[INV-05] never writes, moves or deletes a file and never runs the scanned tests", async () => {
    const file = repo(["INV-01"], {
      // If check ever imported or ran this file, it would leave a sentinel behind.
      "test/a.test.ts": `import { writeFileSync } from "node:fs";\nwriteFileSync(new URL("./RAN", import.meta.url), "x");\nit("[INV-01] x", () => {});`,
      "test/b.test.js": `require("fs").writeFileSync(__dirname + "/RAN", "x");\nit("[INV-01] y", () => {});`,
    });
    const root = join(file, "..");
    const before = snapshot(root);
    await checkFile(file, schema);
    expect(snapshot(root)).toEqual(before);
  });

  const source = (name: string) => readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8");
  const imports = (text: string) => [...text.matchAll(/^\s*import\s[^"']*["']([^"']+)["']/gm)].map((m) => m[1]);

  it("[INV-05] check.ts can only read: it imports no write, process or code-loading API", () => {
    const text = source("check.ts");
    expect(imports(text).sort()).toEqual(["./validate.js", "node:fs/promises", "node:path", "yaml"]);
    expect(text).toMatch(/import \{ readdir, readFile \} from "node:fs\/promises";/);
    expect(text).not.toMatch(/\b(import\s*\(|require\s*\(|eval\s*\(|new Function)/);
  });

  it("[INV-06] the check command imports no network, process or AI module", () => {
    const allowed = new Set(["node:fs", "node:fs/promises", "node:path", "node:util", "yaml", "ajv/dist/2020.js", "./check.js", "./validate.js"]);
    for (const name of ["check.ts", "index.ts", "validate.ts"]) {
      const text = source(name);
      for (const spec of imports(text)) expect(allowed, `${name} imports ${spec}`).toContain(spec);
      expect(text, name).not.toMatch(/\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bimport\s*\(/);
    }
  });
});

