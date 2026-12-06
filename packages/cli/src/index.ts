#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { checkFile, type CheckResult } from "./check.js";
import { validateFile, type Result } from "./validate.js";

const pkg = readJson<{ version: string }>("../package.json");
const schema = readJson<object>("../schema/invariants.v0.schema.json");

const HELP = `invariantly ${pkg.version}

Usage:
  invariantly validate [file] [--json]   Check a registry (default: invariants.yaml)
  invariantly check [file] [--json]      Validate the registry, then check that every rule has an
                                         active [INV-NN] test and every marker names a rule
                                         (scans *.test.* / *.spec.* files and pytest's test_*.py /
                                         *_test.py files under the registry's directory)
  invariantly --version
  invariantly --help

Exit codes:
  validate  0 valid, 1 invalid registry, 2 usage or file error.
  check     0 valid and every rule linked, 1 invalid registry, a rule without an active test
            or a marker naming an unknown rule, 2 usage or file error.
Format: https://github.com/cieyhomelab/invariantly/blob/main/schema/invariants.v0.schema.json`;

async function main(argv: string[]): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        json: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
        version: { type: "boolean", short: "v", default: false },
      },
    });
  } catch (error) {
    console.error(`${(error as Error).message}\n\n${HELP}`);
    return 2;
  }
  const { values, positionals } = parsed;

  if (values.version) {
    console.log(pkg.version);
    return 0;
  }
  const [command, file = "invariants.yaml", ...extra] = positionals;
  if (values.help || command === undefined) {
    console.log(HELP);
    return values.help ? 0 : 2;
  }
  if ((command !== "validate" && command !== "check") || extra.length > 0) {
    console.error(`Unknown command or extra arguments: ${positionals.join(" ")}\n\n${HELP}`);
    return 2;
  }

  let result: Result | CheckResult;
  try {
    result = command === "check"
        ? await checkFile(file, schema, values.json ? {} : { warn: (message) => console.error(`⚠ ${message}`) })
        : await validateFile(file, schema);
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    const target = err.path ?? file;
    console.error(err.code === "ENOENT" ? `File not found: ${target}` : `Cannot read ${target}: ${err.message}`);
    return 2;
  }

  if (values.json) {
    // schemaVersion comes first; check's warnings are reported here, not on stderr.
    console.log(JSON.stringify({ schemaVersion: 1, ...result }, null, 2));
  } else if (!result.ok && result.problems.length > 0) {
    console.error(`✖ ${file}: ${result.problems.length} problem(s)`);
    for (const p of result.problems) console.error(`  ${p.path || "(file)"}  ${p.message}`);
  } else if (command === "check") {
    printCheck(file, result as CheckResult);
  } else {
    console.log(`✔ ${file}: ${result.ruleCount} rule(s), format v0 valid`);
  }
  return result.ok ? 0 : 1;
}

function printCheck(file: string, result: CheckResult): void {
  const scanned = `${result.testFileCount} test file(s)`;
  if (result.ok) {
    console.log(`✔ ${file}: ${result.ruleCount} rule(s), each with an active test (${scanned})`);
    return;
  }
  const count = result.untested.length + result.unknownMarkers.length;
  console.error(`✖ ${file}: ${count} problem(s) (${scanned})`);
  for (const rule of result.untested) {
    const skipped = rule.skipped > 0 ? ` (${rule.skipped} skipped or todo)` : "";
    console.error(`  ${rule.id}  no active test${skipped}`);
  }
  for (const m of result.unknownMarkers) {
    console.error(`  ${m.file}:${m.line}  marker [${m.id}] names no rule in the registry: "${m.test}"`);
  }
}

function readJson<T>(relative: string): T {
  return JSON.parse(readFileSync(new URL(relative, import.meta.url), "utf8")) as T;
}

process.exitCode = await main(process.argv.slice(2));
