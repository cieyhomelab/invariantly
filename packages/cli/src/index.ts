#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { validateFile, type Result } from "./validate.js";

const pkg = readJson<{ version: string }>("../package.json");
const schema = readJson<object>("../schema/invariants.v0.schema.json");

const HELP = `invariantly ${pkg.version}

Usage:
  invariantly validate [file] [--json]   Check a registry (default: invariants.yaml)
  invariantly --version
  invariantly --help

Exit codes: 0 valid, 1 invalid registry, 2 usage or file error.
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
  if (command !== "validate" || extra.length > 0) {
    console.error(`Unknown command or extra arguments: ${positionals.join(" ")}\n\n${HELP}`);
    return 2;
  }

  let result: Result;
  try {
    result = await validateFile(file, schema);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    console.error(code === "ENOENT" ? `File not found: ${file}` : `Cannot read ${file}: ${(error as Error).message}`);
    return 2;
  }

  if (values.json) {
    console.log(JSON.stringify(result, null, 2));
  } else if (result.ok) {
    console.log(`✔ ${file}: ${result.ruleCount} rule(s), format v0 valid`);
  } else {
    console.error(`✖ ${file}: ${result.problems.length} problem(s)`);
    for (const p of result.problems) console.error(`  ${p.path || "(file)"}  ${p.message}`);
  }
  return result.ok ? 0 : 1;
}

function readJson<T>(relative: string): T {
  return JSON.parse(readFileSync(new URL(relative, import.meta.url), "utf8")) as T;
}

process.exitCode = await main(process.argv.slice(2));
