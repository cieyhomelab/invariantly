import { createHash } from "node:crypto";
import { lstat as realLstat, readdir as realReaddir, readFile, stat } from "node:fs/promises";
import { join, posix, resolve } from "node:path";
import { toJsonReport, type Candidate } from "./candidates.js";
import { isCi, type Probe } from "./doctor.js";
import { GitError, openRepo } from "./git.js";
import { describeFailure, exitCodeFor, runAgents, type RunnerDeps, type Spawner } from "./runner.js";

// `invariantly analyze [dir] [--json]` (issue #68, E03-S02; .ai/specs/2026-12-11-analyze.md).
// Level 0 of the propose flow: one read-only agent job through the merged runner, then a
// preview of the candidate rules it found. Not exported from the package.
// Promises: INV-17 (this process writes nothing and never opens a path named in the agent's
// output), INV-18 (exit codes and output), INV-12 (no agent and no notice in CI),
// INV-11 and INV-15 (through the runner and its own messages).
// File-system use: `stat` of [dir], `openRepo` (read-only), `readdir` of the root, a read of the
// package's own prompt file, and `lstat` of the segments of in-repository sources. Nothing else.

export const PROMPT_NAME = "candidates-v3";
export const DEFAULT_PROMPT_URL = new URL("./prompts/candidates-v3.md", import.meta.url);
/** Longest agent string printed in human output. */
export const MAX_PRINTED = 2_000;
/** Longest source quoted in a warning. */
export const MAX_SOURCE_IN_WARNING = 200;

// Re-exported for callers that build the seams (tests, #70).
export type { Probe, Spawner };

export interface SourceFs {
  /** Never follows a symlink; only `isSymbolicLink()` is used. */
  lstat(path: string): Promise<{ isSymbolicLink(): boolean }>;
}

export interface AnalyzeDeps {
  /** Runner seams, passed straight to `runAgents`; give all three or none. `env` also decides CI. */
  env?: Record<string, string | undefined>;
  probe?: Probe;
  spawner?: Spawner;
  lstat?: SourceFs["lstat"];
  readdir?: (path: string) => Promise<string[]>;
  /** Receives each stderr line as it happens, so the notice appears before the long run. */
  stderr?: (line: string) => void;
  /** Unit seam: where the prompt is read from. The command uses `dist/prompts/candidates-v3.md`. */
  promptUrl?: URL;
  /** Unit seam only; the command has no timeout flag and uses the runner's default. */
  timeoutMs?: number;
}

export interface AnalyzeResult {
  exitCode: 0 | 1 | 2;
  /** Lines for stdout; empty on every failure. */
  stdout: string[];
}

/** Every message `analyze` writes itself; agent text reaches them only through `printable()`. */
export const MESSAGES = {
  notFound: (dir: string) => [`✖ analyze: ${printable(dir, MAX_PRINTED)} does not exist`],
  notDirectory: (dir: string) => [`✖ analyze: ${printable(dir, MAX_PRINTED)} is not a directory`],
  unreadable: (dir: string, code: string) => [`✖ analyze: cannot read ${printable(dir, MAX_PRINTED)} (${printable(code, 40)})`],
  gitError: (message: string) => [`✖ analyze: ${printable(message, MAX_PRINTED)}`],
  nothingToAnalyse: (root: string) => [`✖ analyze: nothing to analyse in ${printable(root, MAX_PRINTED)}: it holds only .git`],
  brokenInstall: (path: string) => [
    `✖ analyze: cannot read the prompt file ${printable(path, MAX_PRINTED)}; the installation is broken`,
    "  Reinstall @invariantly/cli.",
  ],
  notice: (root: string) => [
    `ℹ analyze: running the \`claude\` CLI you installed and signed in to, read-only, on ${printable(root, MAX_PRINTED)}`,
    "  It reads files in this repository and sends their content to the model provider through that CLI.",
    "  You are responsible for staying within your own agreement with the provider.",
    "  One agent, no retries, stopped after 15 min. Nothing is written.",
  ],
  noneUsed: () => ["✖ analyze: every candidate named a source outside the repository; none was used"],
  header: (root: string) => [`Candidate rules for ${printable(root, MAX_PRINTED)}: a draft to review; nothing was written`],
  summary: (count: number, promptVersion: string) => [
    `✔ ${count} candidate rule(s), prompt ${printable(promptVersion, 100)}. Nothing was written.`,
    "  Rules the agent missed must come from you.",
  ],
  sourceOutside: (n: number, source: string) => `source-outside: candidate ${n}: source "${quote(source)}" is outside the repository; dropped`,
  sourceMissing: (n: number, source: string) => `source-missing: candidate ${n}: source "${quote(source)}" was not found in the repository; kept`,
  sourceSymlink: (n: number, source: string) => `source-unverified: candidate ${n}: source "${quote(source)}" goes through a symbolic link; not followed`,
  sourceUnchecked: (n: number, source: string, code: string) =>
    `source-unverified: candidate ${n}: source "${quote(source)}" could not be checked (${printable(code, 40)}); kept`,
};

const quote = (source: string) => printable(source, MAX_SOURCE_IN_WARNING);

const CSI = /\x1b\[[0-?]*[ -/]*[@-~]/g;
const OSC = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)?/g;
const LINE_BREAKS = /[\t\r\n]/g;
const CONTROL = /[\x00-\x1f\x7f-\x9f]/g;
const BIDI = /[؜‎‏‪-‮⁦-⁩]/g;

/**
 * Agent text made safe for a terminal: ANSI CSI and OSC sequences removed, tab, CR and LF turned
 * into a space, every other C0 and C1 control and the bidirectional controls removed, runs of
 * spaces collapsed, and the result cut to `max` characters, the last one `…`.
 */
export function printable(text: string, max: number = MAX_PRINTED): string {
  const clean = text
    .replace(CSI, "")
    .replace(OSC, "")
    .replace(LINE_BREAKS, " ")
    .replace(CONTROL, "")
    .replace(BIDI, "")
    .replace(/ {2,}/g, " ")
    .trim();
  const chars = Array.from(clean);
  return chars.length > max ? `${chars.slice(0, Math.max(0, max - 1)).join("")}…` : clean;
}

/** The versioned prompt: its text and `candidates-v3+<first 12 hex digits of its SHA-256>`. */
export async function loadPrompt(url: URL = DEFAULT_PROMPT_URL): Promise<{ prompt: string; promptVersion: string }> {
  const bytes = await readFile(url);
  return { prompt: bytes.toString("utf8"), promptVersion: `${PROMPT_NAME}+${createHash("sha256").update(bytes).digest("hex").slice(0, 12)}` };
}

const LINE_SUFFIX = /:\d+(?:-\d+)?$/;
const SOURCE_CONTROL = /[\x00-\x1f\x7f-\x9f]/;

/** True when `source` (without a line suffix) is outside the repository by its text alone. */
function lexicallyOutside(path: string): boolean {
  if (path === "" || SOURCE_CONTROL.test(path) || path.includes("\\")) return true;
  if (path.startsWith("/") || /^[A-Za-z]:/.test(path)) return true;
  const normal = posix.normalize(path);
  return normal === ".." || normal.startsWith("../");
}

/**
 * Checks each candidate's `source` without opening it (spec Q3, step 8). Outside by its text:
 * dropped, with no file-system call. Inside: `lstat` of each segment from the root; a symlink
 * segment stops the walk (kept, `source-unverified`), a missing one too (kept, `source-missing`).
 */
export async function checkSources(root: string, candidates: readonly Candidate[], fs: SourceFs): Promise<{ kept: Candidate[]; warnings: string[] }> {
  const kept: Candidate[] = [];
  const warnings: string[] = [];
  for (const [i, candidate] of candidates.entries()) {
    const n = i + 1;
    const path = candidate.source.replace(LINE_SUFFIX, "");
    if (lexicallyOutside(path)) {
      warnings.push(MESSAGES.sourceOutside(n, candidate.source));
      continue;
    }
    const segments = posix.normalize(path).split("/").filter((s) => s !== "" && s !== ".");
    let current = root;
    for (const segment of segments) {
      current = join(current, segment);
      try {
        if ((await fs.lstat(current)).isSymbolicLink()) {
          warnings.push(MESSAGES.sourceSymlink(n, candidate.source));
          break;
        }
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        warnings.push(code === "ENOENT" || code === "ENOTDIR" ? MESSAGES.sourceMissing(n, candidate.source) : MESSAGES.sourceUnchecked(n, candidate.source, typeof code === "string" ? code : "unknown error"));
        break;
      }
    }
    kept.push(candidate);
  }
  return { kept, warnings };
}

function humanReport(root: string, promptVersion: string, candidates: readonly Candidate[]): string[] {
  const out = [...MESSAGES.header(root), ""];
  for (const [i, c] of candidates.entries()) {
    const pad = " ".repeat(`${i + 1}. `.length);
    out.push(`${i + 1}. ${printable(c.statement)}`);
    out.push(`${pad}source:   ${printable(c.source)} (${printable(c.sourceKind)})`);
    out.push(`${pad}lens:     ${printable(c.lens)}`);
    out.push(`${pad}why:      ${printable(c.rationale)}`);
    c.evidence.forEach((item, j) => out.push(`${pad}${j === 0 ? "evidence: " : "          "}${printable(item)}`));
    out.push("");
  }
  out.push(...MESSAGES.summary(candidates.length, promptVersion));
  return out;
}

function runnerDeps(deps: AnalyzeDeps): RunnerDeps | undefined {
  const given = [deps.env, deps.probe, deps.spawner].filter((seam) => seam !== undefined).length;
  if (given === 0) return undefined;
  if (given !== 3) throw new Error("analyze: env, probe and spawner must be given together");
  return { env: deps.env!, probe: deps.probe!, spawner: deps.spawner! };
}

/** The whole command. Writes stderr through `deps.stderr`; returns stdout and the exit code. */
export async function analyze(dir: string, options: { json: boolean }, deps: AnalyzeDeps = {}): Promise<AnalyzeResult> {
  const say = (lines: string[]) => {
    for (const line of lines) (deps.stderr ?? ((l: string) => process.stderr.write(`${l}\n`)))(line);
  };
  const fail = (exitCode: 1 | 2, lines: string[]): AnalyzeResult => {
    say(lines);
    return { exitCode, stdout: [] };
  };
  const seams = runnerDeps(deps);
  const env = seams?.env ?? process.env;

  // 1. CI first: nothing is stat'ed, read or started, and no notice is printed (INV-12).
  if (isCi(env.CI)) return fail(2, describeFailure({ kind: "ci", ci: env.CI }));

  // 2. The directory, then the work-tree root that contains it.
  const target = resolve(dir);
  try {
    if (!(await stat(target)).isDirectory()) return fail(2, MESSAGES.notDirectory(target));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return fail(2, code === "ENOENT" || code === "ENOTDIR" ? MESSAGES.notFound(target) : MESSAGES.unreadable(target, String(code ?? "unknown error")));
  }
  let root: string;
  try {
    root = (await openRepo(target)).root;
  } catch (error) {
    if (error instanceof GitError) return fail(2, MESSAGES.gitError(error.message));
    return fail(2, MESSAGES.unreadable(target, String((error as NodeJS.ErrnoException).code ?? "unknown error")));
  }
  try {
    const entries = await (deps.readdir ?? ((path: string) => realReaddir(path)))(root);
    if (entries.every((name) => name === ".git")) return fail(2, MESSAGES.nothingToAnalyse(root));
  } catch (error) {
    return fail(2, MESSAGES.unreadable(root, String((error as NodeJS.ErrnoException).code ?? "unknown error")));
  }

  // 3. The versioned prompt; a missing file means a broken install.
  const promptUrl = deps.promptUrl ?? DEFAULT_PROMPT_URL;
  let prompt: string;
  let promptVersion: string;
  try {
    ({ prompt, promptVersion } = await loadPrompt(promptUrl));
  } catch {
    return fail(2, MESSAGES.brokenInstall(promptUrl.protocol === "file:" ? decodeURIComponent(promptUrl.pathname) : String(promptUrl)));
  }

  // 4. The notice, then one agent job with the runner's defaults.
  say(MESSAGES.notice(root));
  const runOptions = deps.timeoutMs === undefined ? { cwd: root } : { cwd: root, timeoutMs: deps.timeoutMs };
  const result = seams === undefined ? await runAgents([{ prompt }], runOptions) : await runAgents([{ prompt }], runOptions, seams);
  if (!result.ok) return fail(exitCodeFor(result.failure) as 1 | 2, describeFailure(result.failure));

  // 5. Sources: checked, never opened.
  const { kept, warnings } = await checkSources(root, result.candidates, { lstat: deps.lstat ?? ((path: string) => realLstat(path)) });
  if (kept.length === 0) return fail(1, [...warnings.map((w) => `⚠ ${w}`), ...MESSAGES.noneUsed()]);

  // 6. Output.
  if (options.json) return { exitCode: 0, stdout: [JSON.stringify(toJsonReport({ promptVersion, candidates: kept, warnings }), null, 2)] };
  say(warnings.map((w) => `⚠ ${w}`));
  return { exitCode: 0, stdout: humanReport(root, promptVersion, kept) };
}
