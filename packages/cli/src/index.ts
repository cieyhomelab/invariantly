#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import type { BaseComparison } from "./base.js";
import type { CheckResult } from "./check.js";
import type { Result } from "./validate.js";

const pkg = readJson<{ version: string }>("../package.json");
const schema = readJson<object>("../schema/invariants.v0.schema.json");

const HELP = `invariantly ${pkg.version}

Usage:
  invariantly validate [file] [--json]   Check a registry (default: invariants.yaml)
  invariantly check [file] [--json] [--base <ref>]
                                         Validate the registry, then check that every rule has an
                                         active test, linked by an [INV-NN] marker or by the rule's
                                         tests list, every marker names a rule and every listed
                                         test exists
                                         (scans *.test.* / *.spec.* files and pytest's test_*.py /
                                         *_test.py files under the registry's directory)
    --base <ref>                         Also report whether the commits since the merge base of
                                         <ref> and HEAD change a contract path, a rule, or remove
                                         or skip a guarding test. Advisory: never changes the exit
                                         code. Compares commits only; reads .git, runs no git.
  invariantly doctor                     Report whether the Claude CLI on PATH starts (runs only
                                         \`claude --version\`; reads no agent credentials, checks no
                                         sign-in, installs nothing, does not run in CI)
  invariantly analyze [dir] [--json]     Preview the candidate rules an agent finds in the git
                                         repository that contains [dir] (default: .). Runs the
                                         \`claude\` CLI you installed and signed in to, read-only,
                                         once; repository content goes to the model provider
                                         through that CLI. Writes nothing; does not run in CI
  invariantly propose [dir] [--json]     Write a draft registry for you to complete and approve to
                                         invariants.proposed.yaml at the root of the git repository
                                         that contains [dir] (default: .), from the same read-only
                                         \`claude\` run as analyze. Creates only that file, only when
                                         nothing exists at that path, and never changes
                                         invariants.yaml; does not run in CI
  invariantly link [dir] [--json]        Write proposed test links for the rules that have no active
                                         test to invariants.links.proposed.yaml at the root of the
                                         git repository that contains [dir] (default: .), from one
                                         read-only \`claude\` run. invariantly keeps only links to a
                                         test its own scan finds, unique and active. Creates only
                                         that file, only when nothing exists at that path, and never
                                         changes invariants.yaml or a test; does not run in CI
  invariantly --version
  invariantly --help

Exit codes:
  validate  0 valid, 1 invalid registry, 2 usage or file error.
  check     0 valid and every rule linked, 1 invalid registry, a rule without an active test,
            a marker naming an unknown rule, or a tests entry naming no test or several tests,
            2 usage or file error (with --base also an unknown ref, a missing merge base or
            a repository the reader cannot handle).
  doctor    0 the Claude CLI starts, 2 usage error, CLI missing or not usable, CI set, or Windows.
  analyze   0 at least one candidate rule kept, 1 the agent ran but its output is empty,
            invalid, used a refused tool or named only sources outside the repository, 2 usage
            error, [dir] missing or not in a readable git work tree, nothing to analyse, CI set,
            CLI missing, failing or not signed in, timeout, or Windows. Failures print nothing
            to stdout.
  propose   0 a draft with at least one rule written, 1 the agent ran but its output is empty,
            invalid or used a refused tool, no candidate was left after filtering, or the draft
            failed validation, 2 usage error, [dir] missing or not in a readable git work tree,
            nothing to analyse, a draft already exists, the root is not writable, invariants.yaml
            unreadable or invalid, writing failed, CI set, CLI missing, failing or not signed in,
            timeout, or Windows. Failures print nothing to stdout and create no file.
  link      0 a draft with at least one verified link written, a valid agent output left no
            verified link (no file), or no rule needed a link (no agent started), 1 the agent
            ran but its output is invalid or used a refused tool, or the draft failed its check,
            2 usage error, [dir] missing or not in a readable git work tree, nothing to analyse,
            a draft already exists, the root is not writable, invariants.yaml missing,
            unreadable or invalid, writing failed, CI set, CLI missing, failing or not signed
            in, timeout, or Windows. Failures print nothing to stdout and create no file.
--json documents carry "schemaVersion": 1; unknown reason kinds and warning codes must be ignored.
Format: https://github.com/invariantly-dev/invariantly/blob/main/schema/invariants.v0.schema.json`;

async function main(argv: string[]): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        json: { type: "boolean", default: false },
        base: { type: "string" },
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
  if (command === "doctor") {
    if (positionals.length > 1 || values.json || values.base !== undefined) {
      console.error(`doctor takes no file, --json or --base\n\n${HELP}`);
      return 2;
    }
    // Loaded only for `doctor`, so `check` and `validate` never load a process module (INV-06).
    const { diagnose, realProbe, report } = await import("./doctor.js");
    const { exitCode, stdout, stderr } = report(await diagnose(process.env, realProbe()));
    for (const line of stdout) console.log(line);
    for (const line of stderr) console.error(line);
    return exitCode;
  }
  if (command === "analyze") {
    if (positionals.length > 2 || values.base !== undefined) {
      console.error(`analyze takes at most one directory and --json\n\n${HELP}`);
      return 2;
    }
    // Loaded only for `analyze`, so `check` and `validate` never load the runner or a process module (INV-06).
    const { analyze } = await import("./analyze.js");
    const { exitCode, stdout } = await analyze(positionals[1] ?? ".", { json: values.json }, { stderr: (line) => console.error(line) });
    for (const line of stdout) console.log(line);
    return exitCode;
  }
  if (command === "propose") {
    if (positionals.length > 2 || values.base !== undefined) {
      console.error(`propose takes at most one directory and --json\n\n${HELP}`);
      return 2;
    }
    // Loaded only for `propose`, so `check` and `validate` never load the runner or a process module (INV-06).
    const { propose } = await import("./propose.js");
    const { exitCode, stdout } = await propose(positionals[1] ?? ".", { json: values.json, schema }, { stderr: (line) => console.error(line) });
    for (const line of stdout) console.log(line);
    return exitCode;
  }
  if (command === "link") {
    if (positionals.length > 2 || values.base !== undefined) {
      console.error(`link takes at most one directory and --json\n\n${HELP}`);
      return 2;
    }
    // Loaded only for `link`, so `check` and `validate` never load the runner or a process module (INV-06).
    const { link } = await import("./link.js");
    const { exitCode, stdout } = await link(positionals[1] ?? ".", { json: values.json, schema }, { stderr: (line) => console.error(line) });
    for (const line of stdout) console.log(line);
    return exitCode;
  }
  if ((command !== "validate" && command !== "check") || extra.length > 0) {
    console.error(`Unknown command or extra arguments: ${positionals.join(" ")}\n\n${HELP}`);
    return 2;
  }

  // Loaded here, not at startup, so `doctor` opens no file outside the package (INV-11).
  const [{ BaseRefError, compareWithBase }, { checkFile }, { GitError }, { validateFile }] = await Promise.all([
    import("./base.js"),
    import("./check.js"),
    import("./git.js"),
    import("./validate.js"),
  ]);

  const ref = values.base;
  if (ref !== undefined && (command !== "check" || ref === "" || ref.startsWith("-"))) {
    console.error(`${command !== "check" ? "--base works only with check" : `invalid base ref: ${ref}`}\n\n${HELP}`);
    return 2;
  }

  // The comparison runs first, so a missing ref prints no report at all.
  let comparison: BaseComparison | undefined;
  if (ref !== undefined) {
    try {
      comparison = await compareWithBase(file, schema, ref);
    } catch (error) {
      if (error instanceof BaseRefError || error instanceof GitError) {
        console.error(error.message);
        return 2;
      }
      const err = error as NodeJS.ErrnoException;
      console.error(err.code === "ENOENT" ? `File not found: ${err.path ?? file}` : `Cannot read ${err.path ?? file}: ${err.message}`);
      return 2;
    }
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
    // schemaVersion comes first; check's warnings are reported here, not on stderr. linkNotes is for people only.
    const { warnings, linkNotes: _notes, ...rest } = result as CheckResult;
    const doc = command === "check"
      ? { schemaVersion: 1, ...rest, ...(comparison ? { contractChange: comparison.contractChange } : {}), warnings }
      : { schemaVersion: 1, ...result };
    console.log(JSON.stringify(doc, null, 2));
  } else if (!result.ok && result.problems.length > 0) {
    console.error(`✖ ${file}: ${result.problems.length} problem(s)`);
    for (const p of result.problems) console.error(`  ${p.path || "(file)"}  ${p.message}`);
  } else if (command === "check") {
    printCheck(file, result as CheckResult);
  } else {
    console.log(`✔ ${file}: ${result.ruleCount} rule(s), format v0 valid`);
  }
  if (comparison && !values.json) printContractChange(comparison);
  // A contract change is advisory: the exit code follows the coverage result only (OD-01).
  return result.ok ? 0 : 1;
}

function printCheck(file: string, result: CheckResult): void {
  const scanned = `${result.testFileCount} test file(s)`;
  if (result.ok) {
    console.log(`✔ ${file}: ${result.ruleCount} rule(s), each with an active test (${scanned})`);
    return;
  }
  const count = result.untested.length + result.unknownMarkers.length + result.linkProblems.length;
  console.error(`✖ ${file}: ${count} problem(s) (${scanned})`);
  for (const rule of result.untested) {
    const skipped = rule.skipped > 0 ? ` (${rule.skipped} skipped or todo)` : "";
    console.error(`  ${rule.id}  no active test${skipped}`);
  }
  for (const m of result.unknownMarkers) {
    console.error(`  ${m.file}:${m.line}  marker [${m.id}] names no rule in the registry: "${m.test}"`);
  }
  for (const p of result.linkProblems) {
    const what = p.code === "link-ambiguous" ? "linked test is ambiguous" : "linked test not found";
    const note = result.linkNotes.get(p.path);
    console.error(`  ${p.id}  ${what}${note ? ` (${note})` : ""}: ${p.test}  [${p.path}]`);
  }
}

function printContractChange({ ref, contractChange, globs }: BaseComparison): void {
  if (!contractChange.changed) {
    console.log(`✔ no contract change since ${ref}`);
    return;
  }
  console.log(`⚑ contract-change since ${ref}: ${contractChange.reasons.length} reason(s)`);
  const width = Math.max(...contractChange.reasons.map((r) => r.kind.length));
  for (const r of contractChange.reasons) {
    const glob = globs.get(r.path);
    const detail = r.ruleId ?? (r.kind === "contract-path" && glob !== undefined ? `matches ${glob}` : "");
    console.log(`  ${r.kind.padEnd(width)}  ${r.path}${detail ? `  ${detail}` : ""}`);
  }
}

function readJson<T>(relative: string): T {
  return JSON.parse(readFileSync(new URL(relative, import.meta.url), "utf8")) as T;
}

process.exitCode = await main(process.argv.slice(2));
