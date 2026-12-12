import { spawn, type ChildProcess, type SpawnOptions } from "node:child_process";
import { diagnose, isCi, realProbe, type Probe } from "./doctor.js";
import { CANDIDATES_SCHEMA, isAgentOutput, isLinksOutput, LINKS_SCHEMA, type Candidate, type ProposedLink } from "./candidates.js";

// The `claude` runner (issue #69): starts the user's own Claude CLI, read-only, on a
// repository and hands its output back as data. Not exported from the package; used
// by `analyze` (#68), `propose` (#70) and `link` (#108).
// Promises: INV-11 (credentials untouched), INV-12 (no agent in CI), INV-13 (read-only,
// output is data), INV-14 (at most two agents, one by default, never retried),
// INV-15 (no subscription advertising in its messages), INV-16 (exit codes, timeout,
// only its own messages).
// It starts only the path `doctor`'s `diagnose()` resolved, with exactly RUN_ARGS (candidate
// jobs) or RUN_ARGS_LINKS (link jobs), no shell, and the environment passed through unchanged.
// It opens no file.

export const MAX_PARALLEL = 2;
export const DEFAULT_TIMEOUT_MS = 900_000;
export const KILL_GRACE_MS = 5_000;
export const MAX_STDOUT_BYTES = 4 * 1024 * 1024;
/** After `exit`, how long the runner waits for the rest of stdout before it settles. */
export const STDOUT_DRAIN_MS = 1_000;

/** The frozen argument list for one output schema; every list differs from the others only in the `--json-schema` value. */
const argsFor = (schema: object): readonly string[] => Object.freeze([
  "-p",
  "--output-format",
  "json",
  "--json-schema",
  JSON.stringify(schema),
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

/** The only arguments a candidate job (`analyze`, `propose`) ever gets; the prompt goes to stdin. */
export const RUN_ARGS: readonly string[] = argsFor(CANDIDATES_SCHEMA);
/** The only arguments a link job (`link`) ever gets: RUN_ARGS with the link schema as the `--json-schema` value. */
export const RUN_ARGS_LINKS: readonly string[] = argsFor(LINKS_SCHEMA);

/** What a job's agent returns: a closed choice. */
export const OUTPUT_KINDS = ["candidates", "links"] as const;
export type OutputKind = (typeof OUTPUT_KINDS)[number];
const ARGS_BY_KIND: Readonly<Record<OutputKind, readonly string[]>> = Object.freeze({ candidates: RUN_ARGS, links: RUN_ARGS_LINKS });

/** Selects the sign-in message only; it never changes the exit code (spec Q3). */
const SIGN_IN = /not logged in|log ?in|sign ?in|\/login|api key|authenticat/i;
const CONTROL = /[\x00-\x1f\x7f-\x9f]/g;

export const FAILURE_KINDS = [
  "ci",
  "unsupported-platform",
  "missing",
  "unusable",
  "bad-options",
  "timeout",
  "not-signed-in",
  "agent-error",
  "denied-tool",
  "invalid-output",
  "empty",
] as const;
export type FailureKind = (typeof FAILURE_KINDS)[number];

export type InvalidOutputDetail = "too-large" | "not-json" | "no-structured-output" | "schema";

/** Every field is invariantly's own data; none of it is agent text. */
export interface RunnerFailure {
  kind: FailureKind;
  /** The `CI` value that stopped the run. */
  ci?: string;
  /** `unusable`: doctor's own reason. `bad-options`: what was wrong. */
  reason?: string;
  /** `agent-error` / `not-signed-in`: how the CLI ended. */
  exitCode?: number | null;
  signal?: string | null;
  /** `agent-error`: the CLI could not be started (an `E…` code) or reported `is_error`. */
  startError?: string;
  reportedError?: boolean;
  /** `timeout`: the effective timeout. */
  timeoutMs?: number;
  /** `invalid-output`: which check failed. */
  detail?: InvalidOutputDetail;
  /** Index of the job that failed, when one did. */
  job?: number;
  /** Set only on a failure of a link job, so its message names the link format. */
  output?: "links";
}

export interface AgentJob {
  /** The caller's versioned prompt; written to the agent's stdin, never to argv. */
  prompt: string;
  /** What the agent returns; default `candidates`. Every job of one call has the same kind. */
  output?: OutputKind;
}
export type CandidatesJob = AgentJob & { output?: "candidates" };
export type LinksJob = AgentJob & { output: "links" };

export interface RunOptions {
  /** The analysed repository; the agent's working directory. */
  cwd: string;
  /** Agents at once: the integer 1 (default) or 2. */
  parallel?: unknown;
  /** Per agent process; a positive integer, default 900 000. */
  timeoutMs?: unknown;
}

export type RunResult = { ok: true; candidates: Candidate[]; warnings: string[] } | { ok: false; failure: RunnerFailure };
/** A link job's result; an empty `links` list is a valid result, not a failure. */
export type LinksRunResult = { ok: true; links: ProposedLink[]; warnings: string[] } | { ok: false; failure: RunnerFailure };

export type Spawner = (path: string, args: readonly string[], options: SpawnOptions) => ChildProcess;

/** The I/O seams; the defaults are the real ones. */
export interface RunnerDeps {
  env: Record<string, string | undefined>;
  probe: Probe;
  spawner: Spawner;
}

const defaultDeps = (): RunnerDeps => ({ env: process.env, probe: realProbe(), spawner: spawn });

// A process-wide pool: never more than MAX_PARALLEL agents at once, whatever the callers do.
let active = 0;
const waiting: Array<() => void> = [];
function acquire(): Promise<void> {
  if (active < MAX_PARALLEL) {
    active += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => waiting.push(resolve));
}
function release(): void {
  const next = waiting.shift();
  if (next) next();
  else active -= 1;
}

export function runAgents(jobs: readonly CandidatesJob[], options: RunOptions, deps?: RunnerDeps): Promise<RunResult>;
export function runAgents(jobs: readonly LinksJob[], options: RunOptions, deps?: RunnerDeps): Promise<LinksRunResult>;
export async function runAgents(jobs: readonly AgentJob[], options: RunOptions, deps: RunnerDeps = defaultDeps()): Promise<RunResult | LinksRunResult> {
  const fail = (failure: RunnerFailure): RunResult => ({ ok: false, failure });

  // 1. CI first: no lookup, no process.
  if (isCi(deps.env.CI)) return fail({ kind: "ci", ci: deps.env.CI });

  // 2. Options, before anything is looked up or started.
  const parallel = options.parallel === undefined ? 1 : options.parallel;
  if (typeof parallel !== "number" || !Number.isInteger(parallel) || parallel < 1 || parallel > MAX_PARALLEL) {
    return fail({ kind: "bad-options", reason: "parallel must be the integer 1 or 2" });
  }
  const timeoutMs = options.timeoutMs === undefined ? DEFAULT_TIMEOUT_MS : options.timeoutMs;
  if (typeof timeoutMs !== "number" || !Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    return fail({ kind: "bad-options", reason: "timeoutMs must be a positive integer" });
  }
  if (!Array.isArray(jobs) || jobs.length === 0) return fail({ kind: "bad-options", reason: "at least one job is needed" });
  if (!jobs.every((job) => job !== null && typeof job === "object" && typeof job.prompt === "string")) {
    return fail({ kind: "bad-options", reason: "every job needs a prompt string" });
  }
  const kinds = new Set(jobs.map((job) => (job.output === undefined ? "candidates" : job.output)));
  if (![...kinds].every((kind) => (OUTPUT_KINDS as readonly unknown[]).includes(kind))) {
    return fail({ kind: "bad-options", reason: "output must be candidates or links" });
  }
  if (kinds.size !== 1) return fail({ kind: "bad-options", reason: "every job of one run needs the same output" });
  const output = [...kinds][0] as OutputKind;
  if (typeof options.cwd !== "string" || options.cwd === "") return fail({ kind: "bad-options", reason: "cwd must be the repository directory" });

  // 3. Locate through doctor; the only executable ever started is the path it resolved and probed.
  const found = await diagnose(deps.env, deps.probe);
  switch (found.status) {
    case "available":
      break;
    case "ci":
      return fail({ kind: "ci", ci: found.ci });
    case "unusable":
      return fail({ kind: "unusable", reason: found.reason });
    default:
      return fail({ kind: found.status });
  }
  const path = found.path as string;

  // 4. Start each job once, at most `parallel` at a time; the first failure stops the rest.
  const results: Array<Candidate[] | ProposedLink[]> = new Array(jobs.length);
  const running = new Set<RunningAgent>();
  let firstFailure: RunnerFailure | undefined;
  let next = 0;

  const worker = async () => {
    while (firstFailure === undefined && next < jobs.length) {
      const index = next++;
      await acquire();
      try {
        if (firstFailure !== undefined) return;
        const agent = startAgent(deps, path, options.cwd, jobs[index]!.prompt, timeoutMs, output);
        running.add(agent);
        const outcome = await agent.done;
        running.delete(agent);
        if (agent.stopped) return;
        if (!outcome.ok) {
          if (firstFailure === undefined) {
            firstFailure = { ...outcome.failure, job: index };
            for (const other of running) other.stop();
          }
          return;
        }
        results[index] = outcome.items;
      } finally {
        release();
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, jobs.length) }, worker));

  if (firstFailure !== undefined) return fail(output === "links" ? { ...firstFailure, output: "links" } : firstFailure);
  if (output === "links") return { ok: true, links: (results as ProposedLink[][]).flat(), warnings: [] };
  const candidates = (results as Candidate[][]).flat();
  if (candidates.length === 0) return fail({ kind: "empty" });
  return { ok: true, candidates, warnings: [] };
}

type JobOutcome = { ok: true; items: Candidate[] | ProposedLink[] } | { ok: false; failure: RunnerFailure };

interface RunningAgent {
  done: Promise<JobOutcome>;
  /** Stopped by the runner because another job failed; its outcome is not used. */
  stopped: boolean;
  stop(): void;
}

function startAgent(deps: RunnerDeps, path: string, cwd: string, prompt: string, timeoutMs: number, output: OutputKind): RunningAgent {
  let killedFor: "timeout" | "too-large" | "stopped" | undefined;
  let graceTimer: NodeJS.Timeout | undefined;
  const chunks: Buffer[] = [];
  let size = 0;
  let stdoutEnded = false;
  let exited = false;

  const child = deps.spawner(path, ARGS_BY_KIND[output], { cwd, env: deps.env, shell: false, stdio: ["pipe", "pipe", "pipe"] });

  const kill = (why: "timeout" | "too-large" | "stopped") => {
    if (killedFor !== undefined || exited) return;
    killedFor = why;
    child.kill("SIGTERM");
    graceTimer = setTimeout(() => child.kill("SIGKILL"), KILL_GRACE_MS);
  };

  const agent: RunningAgent = {
    stopped: false,
    stop() {
      agent.stopped = true;
      kill("stopped");
    },
    done: new Promise<JobOutcome>((resolve) => {
      let settled = false;
      const timer = setTimeout(() => kill("timeout"), timeoutMs);
      const settle = (outcome: JobOutcome) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (graceTimer !== undefined) clearTimeout(graceTimer);
        resolve(outcome);
      };

      // stderr is drained and discarded, never printed.
      child.stderr?.on("data", () => {});
      child.stderr?.on("error", () => {});
      child.stdout?.on("data", (chunk: Buffer) => {
        if (killedFor !== undefined) return;
        size += chunk.length;
        if (size > MAX_STDOUT_BYTES) {
          chunks.length = 0;
          kill("too-large");
          return;
        }
        chunks.push(chunk);
      });
      child.stdout?.on("end", () => {
        stdoutEnded = true;
      });
      child.stdout?.on("error", () => {});

      child.on("error", (error: Error & { code?: unknown }) => {
        // The CLI could not be started (or signalled); report only an `E…` code, never Node's text.
        const code = typeof error.code === "string" && /^E[A-Z]+$/.test(error.code) ? error.code : "unknown";
        settle({ ok: false, failure: { kind: "agent-error", startError: code } });
      });

      // Settle on `exit`, not on the pipes' `close`: a grandchild holding stdout open cannot delay it
      // beyond STDOUT_DRAIN_MS after a normal exit, or at all after a kill.
      child.on("exit", (code: number | null, signal: NodeJS.Signals | null) => {
        exited = true;
        clearTimeout(timer);
        if (graceTimer !== undefined) clearTimeout(graceTimer);
        const finish = () => settle(classify(killedFor, code, signal, Buffer.concat(chunks), timeoutMs, output));
        if (killedFor !== undefined || stdoutEnded || child.stdout == null) return finish();
        const drain = setTimeout(finish, STDOUT_DRAIN_MS);
        child.stdout.once("end", () => {
          clearTimeout(drain);
          finish();
        });
      });

      child.stdin?.on("error", () => {});
      child.stdin?.end(prompt, "utf8");
    }),
  };
  return agent;
}

/** Step 7 of the spec: timeout, then the 4 MiB cap, then the CLI's own failure, then denied tools, then the output. */
function classify(
  killedFor: "timeout" | "too-large" | "stopped" | undefined,
  code: number | null,
  signal: NodeJS.Signals | null,
  stdout: Buffer,
  timeoutMs: number,
  output: OutputKind,
): JobOutcome {
  const fail = (failure: RunnerFailure): JobOutcome => ({ ok: false, failure });
  if (killedFor === "timeout") return fail({ kind: "timeout", timeoutMs });
  if (killedFor === "too-large") return fail({ kind: "invalid-output", detail: "too-large" });
  if (killedFor === "stopped") return fail({ kind: "agent-error", signal: "SIGTERM" }); // never reported

  const envelope = parseEnvelope(stdout);
  const resultText = envelope !== undefined && typeof envelope.result === "string" ? envelope.result : "";
  const reportedError = envelope !== undefined && envelope.is_error === true;
  if (code !== 0 || signal !== null || reportedError) {
    const kind = SIGN_IN.test(resultText) ? "not-signed-in" : "agent-error";
    return fail({ kind, exitCode: code, signal, reportedError: code === 0 && signal === null ? true : undefined });
  }
  if (envelope !== undefined) {
    const denials = envelope.permission_denials;
    if (Array.isArray(denials) ? denials.length > 0 : denials !== undefined && denials !== null) return fail({ kind: "denied-tool" });
  }
  if (envelope === undefined) return fail({ kind: "invalid-output", detail: "not-json" });
  if (!("structured_output" in envelope)) return fail({ kind: "invalid-output", detail: "no-structured-output" });
  const structured = envelope.structured_output;
  if (output === "links") {
    if (!isLinksOutput(structured)) return fail({ kind: "invalid-output", detail: "schema" });
    return { ok: true, items: structured.links };
  }
  if (!isAgentOutput(structured)) return fail({ kind: "invalid-output", detail: "schema" });
  return { ok: true, items: structured.candidates };
}

/** One JSON object or nothing. Only `is_error`, `result`, `permission_denials` and `structured_output` are read. */
function parseEnvelope(stdout: Buffer): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(stdout.toString("utf8"));
    return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/** `0` for success, `1` when the agent ran but its result is unusable, `2` for every other failure. */
export function exitCodeFor(result: RunResult | LinksRunResult | RunnerFailure): 0 | 1 | 2 {
  if ("ok" in result) {
    if (result.ok) return 0;
    return exitCodeFor(result.failure);
  }
  return result.kind === "invalid-output" || result.kind === "empty" || result.kind === "denied-tool" ? 1 : 2;
}

export function formatDuration(ms: number): string {
  if (ms % 60_000 === 0) return `${ms / 60_000} min`;
  if (ms % 1_000 === 0) return `${ms / 1_000} s`;
  return `${ms} ms`;
}

/** Human lines for stderr, written by invariantly; no agent text is ever part of them. */
export function describeFailure(failure: RunnerFailure): string[] {
  const clean = (value: string | undefined) => (value ?? "").replace(CONTROL, "");
  switch (failure.kind) {
    case "ci":
      return [
        `✖ claude runner: not available in CI (CI=${clean(failure.ci)})`,
        "  Agent commands run only on your machine. In CI, use `invariantly check`, which makes no AI call.",
      ];
    case "unsupported-platform":
      return ["✖ claude runner: not supported on Windows in this release", "  Use macOS, Linux or WSL."];
    case "missing":
      return [
        "✖ claude runner: missing — no executable `claude` on PATH",
        "  Run `invariantly doctor` for details. invariantly does not download or install it.",
      ];
    case "unusable":
      return [`✖ claude runner: found but not usable — ${clean(failure.reason)}`, "  Run `invariantly doctor` for details."];
    case "bad-options":
      return [`✖ claude runner: invalid options — ${clean(failure.reason)}`];
    case "not-signed-in":
      return [
        "✖ claude runner: the Claude CLI reports it is not signed in",
        "  Sign it in yourself by running `claude`, then run this again. invariantly never signs in for you and never reads the CLI's credentials.",
      ];
    case "agent-error": {
      const how =
        failure.startError !== undefined
          ? `could not be started (${clean(failure.startError)})`
          : failure.signal
            ? `was stopped by signal ${clean(failure.signal)} before returning a result`
            : failure.reportedError
              ? "reported an error instead of a result"
              : `stopped with exit code ${failure.exitCode} before returning a result`;
      return [
        `✖ claude runner: the Claude CLI ${how}`,
        "  Run `claude` yourself to see why (for example, it may not be signed in or may need an update). Nothing was retried.",
      ];
    }
    case "timeout":
      return [`✖ claude runner: no result within ${formatDuration(failure.timeoutMs ?? DEFAULT_TIMEOUT_MS)}; the agent was stopped. Nothing was retried.`];
    case "denied-tool":
      return [
        "✖ claude runner: the agent tried to use a tool or path it is not allowed to use",
        "  The run was rejected. Nothing from it was used or written.",
      ];
    case "invalid-output": {
      const why = {
        "too-large": `more than ${MAX_STDOUT_BYTES / (1024 * 1024)} MiB; the agent was stopped`,
        "not-json": "not valid JSON",
        "no-structured-output": "no structured result",
        schema: failure.output === "links" ? "does not match the link format" : "does not match the candidate format",
      }[failure.detail ?? "schema"];
      return [`✖ claude runner: the agent's output could not be used (${why})`, "  Nothing from it was used or written."];
    }
    case "empty":
      return ["✖ claude runner: the agent returned no candidate rules", "  Nothing was written."];
  }
}
