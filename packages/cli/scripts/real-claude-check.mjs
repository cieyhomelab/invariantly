#!/usr/bin/env node
// Manual real-CLI check of the claude runner (spec .ai/specs/2026-12-11-claude-runner.md,
// Testing → "Real-CLI check, by hand, never in CI"). A maintainer runs it once on their
// own machine, with their own signed-in `claude`, against a scratch git repository:
//
//   pnpm --filter @invariantly/cli run build
//   INVARIANTLY_REAL_CLAUDE=1 node packages/cli/scripts/real-claude-check.mjs <scratch repo>
//
// It is not a test: vitest never collects it, CI never runs it, and it refuses to run
// without INVARIANTLY_REAL_CLAUDE=1 or when CI is set. It runs the built runner exactly
// as the planned commands will, with your environment unchanged, and prints only
// invariantly's own summary: the CLI version, whether the CLI accepted RUN_ARGS, the
// failure kind or the number of candidates, and `git status --porcelain` of the scratch
// repository afterwards. It never prints the agent's text.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";

const refuse = (why) => {
  console.error(`real-claude-check: refusing to run: ${why}`);
  process.exit(2);
};

if (process.env.INVARIANTLY_REAL_CLAUDE !== "1") refuse("set INVARIANTLY_REAL_CLAUDE=1 to start your real `claude` CLI on purpose");
const ci = process.env.CI;
if (ci !== undefined && ci !== "" && !["false", "0"].includes(ci.toLowerCase())) refuse("CI is set; this check runs only by hand on your own machine");

const target = process.argv[2];
if (!target) refuse("usage: INVARIANTLY_REAL_CLAUDE=1 node packages/cli/scripts/real-claude-check.mjs <scratch git repository>");
const repo = isAbsolute(target) ? target : resolve(target);
if (!existsSync(join(repo, ".git"))) refuse(`${repo} is not the root of a git repository; use a scratch repository`);

const gitStatus = () => {
  const r = spawnSync("git", ["status", "--porcelain"], { cwd: repo, encoding: "utf8" });
  if (r.status !== 0) refuse("`git status` failed in the scratch repository");
  return r.stdout;
};
if (gitStatus() !== "") refuse("the scratch repository has uncommitted changes; commit or discard them first");

const dist = new URL("../dist/", import.meta.url);
const { diagnose, realProbe } = await import(new URL("doctor.js", dist).href);
const { runAgents, exitCodeFor, describeFailure, RUN_ARGS } = await import(new URL("runner.js", dist).href);

const PROMPT = [
  "You are checking a tool integration. Read this repository's files (README and source) without changing anything.",
  "Propose one or two candidate rules (promises this repository's code or docs keep).",
  "Return them in the required JSON format: statement, source, sourceKind (documented or code-only), evidence (path:line and a short quote), rationale, lens.",
].join(" ");

const found = await diagnose(process.env, realProbe());
console.log(`claude CLI version: ${found.status === "available" ? found.version : `not available (${found.status})`}`);
console.log(`flags: ${RUN_ARGS.map((arg, i) => (RUN_ARGS[i - 1] === "--json-schema" ? "<candidate format>" : arg)).join(" ")}`);
console.log("running one agent with the prompt on stdin (timeout 10 min)…");

const started = Date.now();
const result = await runAgents([{ prompt: PROMPT }], { cwd: repo, timeoutMs: 600_000 });
const seconds = ((Date.now() - started) / 1000).toFixed(1);

// The CLI accepted RUN_ARGS when it returned a result envelope (anything but an
// `agent-error` exit before a result). A rejected flag shows up as `agent-error`.
const kind = result.ok ? "ok" : result.failure.kind;
const accepted = ["ok", "empty", "invalid-output", "denied-tool", "not-signed-in"].includes(kind)
  ? "yes"
  : kind === "agent-error"
    ? "no or unknown (the CLI stopped before returning a result; an unknown flag looks like this)"
    : `not reached (${kind})`;
console.log(`CLI accepted RUN_ARGS: ${accepted}`);
console.log(result.ok ? `outcome: ${result.candidates.length} candidate(s)` : `outcome: failure ${kind}`);
if (!result.ok) for (const line of describeFailure(result.failure)) console.log(`  ${line}`);
console.log(`exit code the commands would use: ${exitCodeFor(result)}`);
console.log(`run time: ${seconds} s`);
const after = gitStatus();
console.log(`git status --porcelain after the run: ${after === "" ? "(empty: the repository is unchanged)" : ""}`);
if (after !== "") process.stdout.write(after);
process.exit(after === "" ? 0 : 1);
