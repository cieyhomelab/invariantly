// Test harness for the analyze boundary tests: runs the built CLI (`dist/index.js`)
// with the arguments it is given, as `invariantly` would.
//
//   node [--import fs-trace.mjs] run-cli.mjs analyze <dir> [--json]
//
// Guard: it refuses to start, before the CLI is even imported, unless
// INVARIANTLY_TEST_ROOT is set and every PATH entry is an absolute directory under it.
// A real `claude` can therefore never be found, so no test starts an agent.
import { isAbsolute, relative } from "node:path";

const root = process.env.INVARIANTLY_TEST_ROOT;
const refuse = (why) => {
  process.stderr.write(`run-cli: refusing to start: ${why}\n`);
  process.exit(90);
};
if (!root || !isAbsolute(root)) refuse("INVARIANTLY_TEST_ROOT must be an absolute path");
for (const entry of (process.env.PATH ?? "").split(":")) {
  if (entry === "" && (process.env.PATH ?? "") === "") continue;
  const rel = isAbsolute(entry) ? relative(root, entry) : "..";
  if (rel.startsWith("..") || isAbsolute(rel)) refuse(`PATH entry ${JSON.stringify(entry)} is outside INVARIANTLY_TEST_ROOT`);
}

// dist/index.js reads process.argv.slice(2), which here is the arguments after this file.
await import("../../dist/index.js");
