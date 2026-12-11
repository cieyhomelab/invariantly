// Test harness for the runner boundary tests: imports the built `dist/runner.js`
// and runs it on the current directory (the analysed repository).
//
//   node [--import fs-trace.mjs] run-runner.mjs '<json>'
//   json: { "jobs": [{ "prompt": "…" }], "options": { "parallel": 2, "timeoutMs": 500 }, "calls": 1 }
//
// Guard: it refuses to start, before the runner is even imported, unless
// INVARIANTLY_TEST_ROOT is set and every PATH entry is an absolute directory under it.
// A real `claude` can therefore never be found, so no test starts an agent.
// It prints one JSON line `{ results: [{ result, exitCode, message }] }` and writes no file.
import { isAbsolute, relative } from "node:path";

const root = process.env.INVARIANTLY_TEST_ROOT;
const refuse = (why) => {
  process.stderr.write(`run-runner: refusing to start: ${why}\n`);
  process.exit(90);
};
if (!root || !isAbsolute(root)) refuse("INVARIANTLY_TEST_ROOT must be an absolute path");
for (const entry of (process.env.PATH ?? "").split(":")) {
  if (entry === "" && (process.env.PATH ?? "") === "") continue;
  const rel = isAbsolute(entry) ? relative(root, entry) : "..";
  if (rel.startsWith("..") || isAbsolute(rel)) refuse(`PATH entry ${JSON.stringify(entry)} is outside INVARIANTLY_TEST_ROOT`);
}

const input = JSON.parse(process.argv[2] ?? "{}");
const { runAgents, exitCodeFor, describeFailure } = await import("../../dist/runner.js");
const calls = Array.from({ length: input.calls ?? 1 }, () => runAgents(input.jobs, { cwd: process.cwd(), ...input.options }));
const results = await Promise.all(calls);
process.stdout.write(
  `${JSON.stringify({ results: results.map((result) => ({ result, exitCode: exitCodeFor(result), message: result.ok ? [] : describeFailure(result.failure) })) })}\n`,
);
