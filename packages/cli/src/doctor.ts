import { execFile } from "node:child_process";
import { access, constants, stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";

// `invariantly doctor` reports whether the user's own `claude` CLI starts.
// Credential boundary (INV-11): this module looks a candidate up with `stat` and
// `access` only, runs it with exactly `--version`, passes the caller's environment
// through unchanged, and never reads the CLI's configuration or credential files.

export const INSTALL_URL = "https://code.claude.com/docs/en/setup";
export const VERSION_TIMEOUT_MS = 10_000;
export const VERSION_MAX_BUFFER = 64 * 1024;
const VERSION_LINE_MAX = 100;
const CONTROL = /[\x00-\x1f\x7f-\x9f]/g;
const stripControl = (text: string) => text.replace(CONTROL, "");

export type DoctorStatus = "available" | "missing" | "unusable" | "ci" | "unsupported-platform";

export interface DoctorResult {
  status: DoctorStatus;
  /** The resolved executable, a `PATH` entry joined with `claude`. */
  path?: string;
  /** The cleaned first line `claude --version` printed. */
  version?: string;
  /** Why the runner is not usable; written by invariantly, never child output. */
  reason?: string;
  /** The `CI` value that stopped the check. */
  ci?: string;
}

/** Outcome of running `<path> --version`; a failure carries invariantly's own reason. */
export type VersionRun = { ok: true; stdout: string } | { ok: false; reason: string };

/** The only I/O seam of `diagnose`. */
export interface Probe {
  platform: string;
  /** True when `path` is a regular file the current user may execute. */
  statExecutable(path: string): Promise<boolean>;
  runVersion(path: string): Promise<VersionRun>;
}

export async function diagnose(env: Record<string, string | undefined>, probe: Probe): Promise<DoctorResult> {
  if (probe.platform === "win32") return { status: "unsupported-platform" };
  if (isCi(env.CI)) return { status: "ci", ci: env.CI };

  const path = await locate(env.PATH, probe);
  if (path === undefined) return { status: "missing" };

  const run = await probe.runVersion(path);
  if (!run.ok) return { status: "unusable", path, reason: run.reason };
  const version = cleanVersionLine(run.stdout);
  if (version === "") return { status: "unusable", path, reason: "`--version` printed no version line" };
  return { status: "available", path, version };
}

/** `CI` set to anything but empty, `false` or `0` (case-insensitive) means CI. */
export function isCi(value: string | undefined): boolean {
  return value !== undefined && value !== "" && !["false", "0"].includes(value.toLowerCase());
}

/** First executable `claude` in an absolute `PATH` entry; empty and relative entries are skipped. */
async function locate(pathVar: string | undefined, probe: Probe): Promise<string | undefined> {
  for (const entry of (pathVar ?? "").split(":")) {
    if (entry === "" || !isAbsolute(entry)) continue;
    const candidate = join(entry, "claude");
    if (await probe.statExecutable(candidate)) return candidate;
  }
  return undefined;
}

/** First stdout line, escape sequences and control characters removed, trimmed, cut to 100 characters. */
export function cleanVersionLine(stdout: string): string {
  const first = stdout.split(/\r?\n/, 1)[0] ?? "";
  return first
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "")
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)?/g, "")
    .replace(CONTROL, "")
    .trim()
    .slice(0, VERSION_LINE_MAX);
}

/** A command a POSIX shell runs as written, for rerunning the probe by hand. */
export function rerunCommand(path: string): string {
  const quoted = /^[A-Za-z0-9_\/.,:@%+=-]+$/.test(path) ? path : `'${path.replace(/'/g, `'\\''`)}'`;
  return `${quoted} --version`;
}

/** Human output and exit code: `0` only when the CLI starts; success to stdout, the rest to stderr. */
export function report(result: DoctorResult): { exitCode: 0 | 2; stdout: string[]; stderr: string[] } {
  const fail = (...stderr: string[]) => ({ exitCode: 2 as const, stdout: [], stderr });
  switch (result.status) {
    case "available":
      return {
        exitCode: 0,
        stdout: [`✔ Claude CLI starts — ${result.version} at ${stripControl(result.path ?? "")}`, "  sign-in: not checked; invariantly never reads agent credentials"],
        stderr: [],
      };
    case "missing":
      return fail(
        "✖ claude runner: missing — no executable `claude` on PATH",
        `  Install Claude Code yourself: ${INSTALL_URL}`,
        "  invariantly does not download or install it.",
      );
    case "unusable":
      return fail(
        `✖ claude runner: found but not usable — ${result.reason}`,
        `  at ${stripControl(result.path ?? "")}`,
        `  Run it yourself to see why: ${rerunCommand(result.path ?? "claude")}`,
      );
    case "ci":
      return fail(
        `✖ claude runner: not available in CI (CI=${stripControl(result.ci ?? "")})`,
        "  Agent commands run only on your machine. In CI, use `invariantly check`, which makes no AI call.",
      );
    case "unsupported-platform":
      return fail("✖ claude runner: not supported on Windows in this release", "  Use macOS, Linux or WSL.");
  }
}

export function realProbe(options: { timeoutMs?: number } = {}): Probe {
  const timeoutMs = options.timeoutMs ?? VERSION_TIMEOUT_MS;
  return {
    platform: process.platform,
    async statExecutable(path) {
      try {
        if (!(await stat(path)).isFile()) return false;
        await access(path, constants.X_OK);
        return true;
      } catch {
        return false;
      }
    },
    runVersion(path) {
      return new Promise((resolve) => {
        const child = execFile(
          path,
          ["--version"],
          { shell: false, env: process.env, timeout: timeoutMs, killSignal: "SIGKILL", maxBuffer: VERSION_MAX_BUFFER, encoding: "utf8" },
          (error, stdout) => {
            if (error === null) return resolve({ ok: true, stdout });
            resolve({ ok: false, reason: failureReason(error, timeoutMs) });
          },
        );
        // No input: a CLI that would prompt gets EOF at once instead of waiting.
        // The timeout kills the CLI process itself; a process it started in the
        // background is not killed and, while it holds stdout open, delays the result
        // up to the timeout.
        child.stdin?.end();
      });
    },
  };
}

type ExecError = Error & { code?: string | number | null; killed?: boolean; signal?: NodeJS.Signals | null };

/** invariantly's own wording; the child's stderr and Node's raw message are never used. */
function failureReason(error: ExecError, timeoutMs: number): string {
  if (error.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") return `\`--version\` printed more than ${VERSION_MAX_BUFFER / 1024} KiB`;
  if (error.killed) return `\`--version\` did not finish within ${timeoutMs / 1000} s`;
  if (error.signal) return `\`--version\` was stopped by signal ${error.signal}`;
  if (typeof error.code === "number") return `\`--version\` exited with code ${error.code}`;
  if (typeof error.code === "string" && /^E[A-Z]+$/.test(error.code)) return `the file could not be started (${error.code})`;
  return "the file could not be started";
}
