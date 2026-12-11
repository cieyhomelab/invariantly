import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MESSAGES } from "../src/analyze.js";
import { report, type DoctorResult } from "../src/doctor.js";
import { describeFailure, FAILURE_KINDS, type RunnerFailure } from "../src/runner.js";

// INV-15: invariantly's docs, help text and CLI messages never promise, recommend or
// advertise subscription use of an agent CLI, and the README says the user is
// responsible for staying within their own agreement with the provider.
// Website copy lives outside this repository and is checked by hand before release.

const pkgDir = realpathSync(fileURLToPath(new URL("..", import.meta.url)));
const repoRoot = join(pkgDir, "..", "..");
const DENY = /subscri|claude\.ai|\b(pro|max|team) plan\b|claude (pro|max)\b|no api key (needed|required)|your (claude|anthropic) account|your (existing )?plan\b|free with your/i;
const TEXT_EXTENSIONS = new Set([".md", ".svg", ".txt", ".json", ".yaml", ".yml", ".html"]);

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : TEXT_EXTENSIONS.has(extname(name)) ? [path] : [];
  });
}

/** Every line of a text with its origin, so a failure names where the wording is. */
const lines = (origin: string, text: string) => text.split("\n").map((line, i) => ({ origin: `${origin}:${i + 1}`, line }));

function scannedTexts() {
  const docs = [join(repoRoot, "README.md"), join(repoRoot, "SECURITY.md"), ...filesUnder(join(repoRoot, "docs"))];
  const help = spawnSync(process.execPath, [join(pkgDir, "dist", "index.js"), "--help"], { encoding: "utf8" });
  expect(help.status).toBe(0);
  const description = (JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8")) as { description: string }).description;
  const failures: RunnerFailure[] = FAILURE_KINDS.flatMap((kind) => [
    { kind },
    { kind, ci: "true", reason: "`--version` exited with code 1", exitCode: 1, timeoutMs: 900_000, detail: "schema" },
    { kind, signal: "SIGSEGV", reportedError: true, startError: "EACCES", detail: "too-large" },
  ]);
  const statuses: DoctorResult[] = [
    { status: "available", path: "/usr/local/bin/claude", version: "2.1.211 (Claude Code)" },
    { status: "missing" },
    { status: "unusable", path: "/usr/local/bin/claude", reason: "`--version` exited with code 1" },
    { status: "ci", ci: "true" },
    { status: "unsupported-platform" },
  ];
  return [
    ...docs.flatMap((file) => lines(file.slice(repoRoot.length + 1), readFileSync(file, "utf8"))),
    ...lines("invariantly --help", help.stdout),
    ...lines("package.json description", description),
    ...failures.flatMap((f) => lines(`describeFailure(${f.kind})`, describeFailure(f).join("\n"))),
    ...statuses.flatMap((s) => {
      const r = report(s);
      return lines(`doctor report(${s.status})`, [...r.stdout, ...r.stderr].join("\n"));
    }),
  ];
}

describe("no subscription advertising", () => {
  it("[INV-15] no doc, help text or runner/doctor message matches the deny-list", () => {
    const texts = scannedTexts();
    expect(texts.length).toBeGreaterThan(100);
    const hits = texts.filter(({ line }) => DENY.test(line)).map(({ origin, line }) => `${origin}: ${line}`);
    expect(hits).toEqual([]);
  });

  it("[INV-15] the analyze notice and every analyze message match no deny-list pattern", () => {
    const root = "/home/user/repo";
    const texts = [
      ...MESSAGES.notice(root),
      ...MESSAGES.notFound(root),
      ...MESSAGES.notDirectory(root),
      ...MESSAGES.unreadable(root, "EACCES"),
      ...MESSAGES.gitError(`no git repository found at or above ${root}`),
      ...MESSAGES.nothingToAnalyse(root),
      ...MESSAGES.brokenInstall("/usr/lib/node_modules/@invariantly/cli/dist/prompts/candidates-v3.md"),
      ...MESSAGES.noneUsed(),
      ...MESSAGES.header(root),
      ...MESSAGES.summary(3, "candidates-v3+529e7e6776cd"),
      MESSAGES.sourceOutside(1, "../x.md"),
      MESSAGES.sourceMissing(2, "docs/gone.md"),
      MESSAGES.sourceSymlink(3, "link/file.md"),
      MESSAGES.sourceUnchecked(4, "locked/y", "EACCES"),
    ];
    expect(Object.keys(MESSAGES)).toHaveLength(14);
    expect(texts.length).toBeGreaterThan(14);
    expect(texts.filter((line) => DENY.test(line))).toEqual([]);
    expect(MESSAGES.notice(root).join(" ")).toMatch(/you are responsible for staying within your own agreement with the provider/i);
  });

  it("[INV-15] the deny-list catches the wording it exists for", () => {
    for (const bad of ["Use your Claude Pro subscription", "works with your Max plan", "No API key needed!", "free with your Claude account", "sign in at claude.ai"]) {
      expect(DENY.test(bad), bad).toBe(true);
    }
  });

  it("[INV-15] the README says agent commands run the CLI you installed and signed in to, and that the provider agreement is yours", () => {
    const readme = readFileSync(join(repoRoot, "README.md"), "utf8").replace(/\s+/g, " ");
    expect(readme).toMatch(/agent commands[^.]* run the `claude` CLI you installed and signed in to/i);
    expect(readme).toMatch(/you are responsible for staying within your own agreement with the provider/i);
  });
});
