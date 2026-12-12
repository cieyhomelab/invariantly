import type { ChildProcess } from "node:child_process";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { checkRegistryText } from "../src/check.js";
import type { Probe } from "../src/doctor.js";
import {
  buildLinkDraft,
  checkLinkDraft,
  link,
  LINK_DRAFT_NAME,
  loadLinkPrompt,
  MAX_REASON,
  MESSAGES,
  targetLine,
  verifyLinks,
  type KeptLink,
  type LinkDeps,
} from "../src/link.js";
import { DRAFT_FLAGS, type DraftHandle } from "../src/propose.js";
import { quietRepo } from "./quiet-git.js";

// Unit tests of `invariantly link` in process, with a fake probe and an in-memory spawner: no
// process is ever started, so no real `claude` can run. Fixture repositories are real git
// repositories (openRepo needs one) with quiet git settings.

const schema = JSON.parse(readFileSync(fileURLToPath(new URL("../../../schema/invariants.v0.schema.json", import.meta.url)), "utf8")) as object;
const promptFile = fileURLToPath(new URL("../prompts/link-v1.md", import.meta.url));
/** The shipped link-v1 text. It differs from the text measured in phase 0 (`ed6861d1ff40`) by one sentence about deselected tests. */
const SHIPPED_HASH = "d3ec421eddca";
const MEASURED_HASH = "ed6861d1ff40";

const rule = (id: string, extra = "") => `  - id: ${id}\n    statement: Promise ${id} holds.\n    source: README\n    rationale: Users rely on it.\n    status: approved\n${extra}`;
const REGISTRY = `version: 0\nrules:\n${rule("INV-01")}${rule("INV-02")}${rule("INV-03")}`;
const TESTS = `import { describe, it } from "vitest";
describe("a", () => {
  it("[INV-01] covered", () => {});
  it("café works", () => {});
  it.todo("later");
});
`;

function repo(files: Record<string, string> = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "invariantly-link-unit-")));
  const all = { "invariants.yaml": REGISTRY, "tests/a.test.ts": TESTS, "tests/bad.test.ts": "it('unterminated\n", ...files };
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(join(dir, name, ".."), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  const git = (...args: string[]) => {
    const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
  };
  git("init", "-q");
  quietRepo(git);
  return dir;
}

class FakeChild extends EventEmitter {
  stdin = new PassThrough();
  stdout = new PassThrough();
  stderr = new PassThrough();
  prompt = "";
  constructor() {
    super();
    this.stdin.on("data", (c: Buffer) => (this.prompt += c.toString("utf8")));
  }
  kill() {
    return true;
  }
}

/** Seams that never start a process: the probe finds `/fake/claude`, the spawner answers with `output`. */
function seams(structured: unknown, extra: Partial<LinkDeps> = {}) {
  const spawned: Array<{ args: readonly string[]; prompt: () => string }> = [];
  const probe: Probe = {
    platform: "linux",
    statExecutable: async (p) => p === "/fake/claude",
    runVersion: async () => ({ ok: true, stdout: "2.1.211 (Claude Code)\n" }),
  };
  const spawner = (_path: string, args: readonly string[]) => {
    const child = new FakeChild();
    spawned.push({ args, prompt: () => child.prompt });
    child.stdin.on("finish", () =>
      setImmediate(() => {
        child.stdout.end(JSON.stringify({ type: "result", is_error: false, result: "x", permission_denials: [], structured_output: structured }));
        child.stderr.end();
        setImmediate(() => child.emit("exit", 0, null));
      }),
    );
    return child as unknown as ChildProcess;
  };
  const lines: string[] = [];
  // Run from src/, the default prompt URL points at src/prompts/, which does not exist; the command uses dist/prompts/.
  const deps: LinkDeps = { env: { PATH: "/fake" }, probe, spawner, stderr: (l) => lines.push(l), promptUrl: new URL(`file://${promptFile}`), ...extra };
  return { deps, spawned, lines };
}

const proposal = (id: string, test: string, reason = "It asserts the promise.") => ({ id, test, reason });

describe("link-v1 prompt", () => {
  it("[INV-21] the shipped prompt is pinned by its hash, ends with one newline, and asks to skip deselected tests next to the skipped-test sentence", async () => {
    const bytes = readFileSync(promptFile);
    expect(createHash("sha256").update(bytes).digest("hex").slice(0, 12)).toBe(SHIPPED_HASH);
    expect(SHIPPED_HASH).not.toBe(MEASURED_HASH);
    const text = bytes.toString("utf8");
    expect(text.endsWith(".\n") && !text.endsWith("\n\n")).toBe(true);
    const line = text.split("\n").find((l) => l.startsWith("Do not link a test that is skipped"));
    expect(line).toBe(
      "Do not link a test that is skipped, marked todo, expected to fail, or has no assertions. A test that the project's default test configuration deselects (for example a pytest -m expression in addopts) does not count either; prefer a test in the default selection.",
    );
    expect(await loadLinkPrompt(new URL(`file://${promptFile}`))).toEqual({ text, version: `link-v1+${SHIPPED_HASH}` });
  });

  it("[INV-21] the target line holds only the ids", () => {
    expect(targetLine(["INV-02", "INV-10"])).toBe("Target rules: INV-02, INV-10\n");
  });
});

describe("link verification", () => {
  async function scanOf(dir: string) {
    const file = join(dir, "invariants.yaml");
    const checked = await checkRegistryText(readFileSync(file, "utf8"), file, schema);
    return checked.scan!;
  }

  it("[INV-21] matches after Unicode NFC, keeps invariantly's own identifier, and drops a file with a lexical fault as inactive", async () => {
    const scan = await scanOf(repo());
    const ids = ["INV-01", "INV-02", "INV-03"];
    const { kept, warnings } = verifyLinks(
      [
        proposal("INV-02", "tests/a.test.ts::a > café works"),
        proposal("INV-03", "tests/bad.test.ts::unterminated"),
        proposal("INV-03", "tests/a.test.ts::a > later"),
        proposal("INV-03", "tests\\a.test.ts::a > café works"),
      ],
      { ids, targets: ["INV-02", "INV-03"], scan, schema },
    );
    expect(kept).toEqual([{ id: "INV-02", test: "tests/a.test.ts::a > café works", reason: "It asserts the promise." }]);
    expect(warnings).toEqual([
      MESSAGES.inactive(2, "tests/bad.test.ts::unterminated", "fault"),
      MESSAGES.inactive(3, "tests/a.test.ts::a > later", "inactive"),
      MESSAGES.linkNotFound(4, "tests\\a.test.ts::a > café works", "invalid"),
    ]);
  });

  it("[INV-21] keeps a reason of exactly MAX_REASON characters and drops a longer one", async () => {
    const scan = await scanOf(repo());
    const test = "tests/a.test.ts::a > café works";
    const { kept, warnings } = verifyLinks([proposal("INV-02", test, "é".repeat(MAX_REASON)), proposal("INV-03", test, "é".repeat(MAX_REASON + 1))], {
      ids: ["INV-01", "INV-02", "INV-03"],
      targets: ["INV-02", "INV-03"],
      scan,
      schema,
    });
    expect(kept.map((l) => l.id)).toEqual(["INV-02"]);
    expect(warnings).toEqual([MESSAGES.reasonTooLong(2)]);
  });
});

describe("link draft", () => {
  const kept: KeptLink[] = [
    { id: "INV-03", test: "t.test.ts::b", reason: "yes" },
    { id: "INV-02", test: "t.test.ts::a", reason: "Second." },
    { id: "INV-02", test: "t.test.ts::c", reason: "First." },
  ];

  it("[INV-21] orders links by registry order, quotes YAML 1.1 look-alikes, and passes its own check", () => {
    const built = buildLinkDraft(kept, ["INV-02", "INV-03", "INV-04"], "link-v1+000000000000");
    expect(built.data).toEqual({
      links: [
        { id: "INV-02", tests: [{ test: "t.test.ts::a", reason: "Second." }, { test: "t.test.ts::c", reason: "First." }] },
        { id: "INV-03", tests: [{ test: "t.test.ts::b", reason: "yes" }] },
      ],
      no_test_found: ["INV-04"],
    });
    expect(built.text).toContain('reason: "yes"');
    expect(parse(built.text)).toEqual(built.data);
    expect(checkLinkDraft(built.text, built.data, kept, ["INV-02", "INV-03", "INV-04"])).toEqual([]);
  });

  it("[INV-21] the check rejects a link that was not verified, a wrong no_test_found and text that does not parse back", () => {
    const targets = ["INV-02", "INV-03", "INV-04"];
    const built = buildLinkDraft(kept, targets, "v");
    const tampered = { ...built.data, links: [...built.data.links, { id: "INV-04", tests: [{ test: "x.test.ts::y", reason: "r" }] }] };
    const paths = checkLinkDraft(built.text, tampered, kept, targets).map((p) => p.path);
    expect(paths).toEqual(["", "/links/2/tests/0/test", "/no_test_found"]);
  });
});

describe("link command, in process", () => {
  it("[INV-12] with CI set returns 2 before any file-system call or lookup", async () => {
    const calls: string[] = [];
    const { deps, spawned } = seams({ links: [] }, { lstat: async (p) => (calls.push(p), Promise.reject(new Error("no"))), readdir: async (p) => (calls.push(p), []) });
    const result = await link("/nonexistent", { json: false, schema }, { ...deps, env: { CI: "true" } });
    expect(result).toEqual({ exitCode: 2, stdout: [] });
    expect(calls).toEqual([]);
    expect(spawned).toEqual([]);
  });

  it("[INV-22] a prompt file that cannot be read is a broken install: exit 2, no notice, no agent", async () => {
    const dir = repo();
    const { deps, spawned, lines } = seams({ links: [] }, { promptUrl: new URL(`file://${join(dir, "missing.md")}`) });
    const result = await link(dir, { json: false, schema }, deps);
    expect(result).toEqual({ exitCode: 2, stdout: [] });
    expect(lines[0]).toBe(`✖ link: cannot read the prompt file ${join(dir, "missing.md")}; the installation is broken`);
    expect(spawned).toEqual([]);
  });

  it("[INV-22] a draft that fails its check is not written: exit 1, stdout empty", async () => {
    const dir = repo();
    const { deps, lines } = seams({ links: [proposal("INV-02", "tests/a.test.ts::a > café works")] }, { checkDraft: () => [{ path: "/links", message: "forced" }] });
    const result = await link(dir, { json: true, schema }, deps);
    expect(result).toEqual({ exitCode: 1, stdout: [] });
    expect(lines.at(-2)).toBe("✖ link: the draft did not pass its check; nothing was written");
    expect(existsSync(join(dir, LINK_DRAFT_NAME))).toBe(false);
  });

  it("[INV-21] when writing fails after the create, removes only its own file and exits 2 with stdout empty", async () => {
    const dir = repo();
    const draft = join(dir, LINK_DRAFT_NAME);
    let opened: { flags: number } | undefined;
    const removed: string[] = [];
    const handle: DraftHandle = {
      write: async () => Promise.reject(Object.assign(new Error("disk full"), { code: "ENOSPC" })),
      sync: async () => {},
      stat: async () => ({ dev: 1, ino: 7 }),
      close: async () => {},
    };
    const { deps, lines } = seams(
      { links: [proposal("INV-02", "tests/a.test.ts::a > café works")] },
      {
        open: async (p, flags) => {
          expect(p).toBe(draft);
          opened = { flags };
          return handle;
        },
        lstat: async (p) => {
          if (p === draft && opened !== undefined) return { isSymbolicLink: () => false, dev: 1, ino: 7 };
          return Promise.reject(Object.assign(new Error("absent"), { code: "ENOENT" }));
        },
        unlink: async (p) => void removed.push(p),
      },
    );
    // invariants.yaml must be found: route its lstat to the real file system.
    const { lstat } = await import("node:fs/promises");
    const wrapped = deps.lstat!;
    deps.lstat = async (p) => (p === join(dir, "invariants.yaml") ? lstat(p) : wrapped(p));
    const result = await link(dir, { json: false, schema }, deps);
    expect(result).toEqual({ exitCode: 2, stdout: [] });
    expect(opened!.flags).toBe(DRAFT_FLAGS);
    expect(removed).toEqual([draft]);
    expect(lines.slice(-2)).toEqual(MESSAGES.writeFailed(draft, "ENOSPC", "removed"));
  });

  it("[INV-21] when writing fails and another file now has the draft's name, leaves that file alone: no unlink, exit 2", async () => {
    const dir = repo();
    const draft = join(dir, LINK_DRAFT_NAME);
    let opened = false;
    const removed: string[] = [];
    const handle: DraftHandle = {
      write: async () => Promise.reject(Object.assign(new Error("disk full"), { code: "ENOSPC" })),
      sync: async () => {},
      stat: async () => ({ dev: 1, ino: 7 }),
      close: async () => {},
    };
    const { lstat } = await import("node:fs/promises");
    const { deps, lines } = seams(
      { links: [proposal("INV-02", "tests/a.test.ts::a > café works")] },
      {
        open: async () => ((opened = true), handle),
        lstat: async (p) => {
          if (p === join(dir, "invariants.yaml")) return lstat(p);
          if (p === draft && opened) return { isSymbolicLink: () => false, dev: 1, ino: 8 };
          return Promise.reject(Object.assign(new Error("absent"), { code: "ENOENT" }));
        },
        unlink: async (p) => void removed.push(p),
      },
    );
    const result = await link(dir, { json: false, schema }, deps);
    expect(result).toEqual({ exitCode: 2, stdout: [] });
    expect(removed).toEqual([]);
    expect(lines.slice(-2)).toEqual(MESSAGES.writeFailed(draft, "ENOSPC", "replaced"));
  });
});
