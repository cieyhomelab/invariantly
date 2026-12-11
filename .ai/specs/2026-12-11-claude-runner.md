# The `claude` runner: start the user's own Claude CLI, read-only, and hand its output back as data

Extends: .ai/specs/2026-12-10-doctor-claude-runner.md

Source: issue #69 (E03-S02-T01, story #68, epic #66, depends on #67). Design authority: `.ai/specs/product-brief.md` (D10, D16, D31, R02, R03, R04, A05), the owner answers on #66 of 2026-12-10 (exit codes `0`/`1`/`2`, the `--json` shape), the doctor spec above, `BACKWARD_COMPATIBILITY.md` and `AGENTS.md`.

## 📝 TLDR

`analyze` (#68) and `propose` (#70) both need to run the user's own `claude` CLI on a repository and get candidate rules back. Nothing does that today. This spec proposes a new internal module, `packages/cli/src/runner.ts`, that is not exported from the package and has no command of its own. It starts only the `claude` that `doctor` located. It gives the agent read-only tools only and passes the prompt on stdin. It enforces a timeout, runs 1 agent by default and at most 2, and starts each agent once, with no retries. It validates the output against a schema and never executes it. The module never touches the CLI's authentication, writes no file, refuses to start when `CI` is set, and maps every outcome to the E03 exit codes `0`/`1`/`2`. The prompts and the commands that use the runner belong to #68 and #70.

## 📝 Resolved assumptions (autonomous defaults)

The spec was written unattended (`om-auto-write-spec`). Each answer below is a default a maintainer can override before merge.

| # | Question | Applied default | Why | Confirm? |
|---|---|---|---|---|
| Q1 | How does the runner keep the analysed repository from configuring the CLI? | It passes `--setting-sources user` and `--strict-mcp-config`, so the CLI loads the user's own settings but none of the repository's `.claude/settings.json`, `.claude/settings.local.json` or `.mcp.json`. The CLI's own authentication, user settings and environment are untouched. Side effect: authentication configured only inside the analysed repository's project settings (an `apiKeyHelper` or `env` there) is not used. | Project settings come from a repository that may not be trusted. They can define hooks (shell commands run outside the tool allowlist), an `apiKeyHelper` (a command) or `env` values such as a base URL that would send the user's credentials elsewhere. Loading them would break #68 AC4 (no shell) and R02. D31(3) forbids changing the CLI's authentication; this default leaves every user-controlled authentication source alone and blocks only the repository-controlled ones. | Confirmed by the owner on 2026-12-11: not loading repository-controlled settings is not "changing the CLI's authentication" under D31(3). |
| Q2 | Exit code when the CLI itself fails (non-zero exit, `is_error`, not signed in)? | `2`, an environment error. `1` only when the CLI exited `0` but its output is unparsable, fails the schema, is empty, or shows a tool the agent was refused. | #66: `1` = "the agent ran but the result is empty or failed validation", `2` = environment errors. #69 says "a timeout exits `2`; output that fails validation exits `1`". A CLI that cannot sign in or crashes has produced no result to validate. | reversible |
| Q3 | How is "not signed in" recognised without touching authentication? | Only from what the run itself returns: a non-zero exit plus the result text the CLI prints on stdout ("When a failure happens inside the run, such as missing authentication, Claude Code prints the failure as the result on stdout", code.claude.com/docs/en/headless). A fixed pattern (`/not logged in\|log ?in\|sign ?in\|\/login\|api key\|authenticat/i`) selects the sign-in message. Anything else gets the generic CLI-failure message, which also names sign-in as a possible cause. The CLI's text is never printed. `claude auth status` is never run. | The doctor spec (Q2) leaves sign-in errors to the runner. Running an authentication command, or reading anything to decide sign-in, would cross D31(3). The provider documents no exact error text, so the pattern is a hint for the message only and never changes the exit code. | reversible |
| Q4 | Which rules land in this PR? | INV-11 gains `runner.ts` as a component and new `[INV-11]` tests. The next unused ids (INV-12–INV-16 on `main` at b6f3d1a; re-check before committing) cover: no agent in CI; read-only and writes nothing; at most 2 agents and no retries; no subscription advertising; exit codes, timeout and messages. #68 keeps its own rule that `analyze` writes nothing to the repository. | #68 AC9 asks for a "runner refuses in CI" rule. The refusal lives in the runner, so its rule and test belong to the PR that builds it. Adding rules is Ask First (AGENTS.md); the implementation PR asks for maintainer approval. | reversible |
| Q5 | The item type of `evidence[]`? | Non-empty strings (a path, optionally `:line`, and a short quote), 1–10 per candidate. | #66 names `evidence[]` but not its items. Strings are the smallest shape that carries a source location. The shape becomes a protected surface (`BACKWARD_COMPATIBILITY.md` §3) only when #68 releases `--json`, so it can change until then. | reversible until #68 ships |
| Q6 | Default timeout? | 15 minutes per agent process; the caller may lower it. No flag in this story. | A read-only analysis of a mid-sized repository takes minutes; the timeout exists to end a hang, not to cap normal work. | reversible |
| Q7 | What happens to the other agent when one of two fails? | Fail fast: no further job starts, the running agent is stopped, and the first failure is reported. | It is the simplest rule that never retries and never reports a partial result as complete. | reversible |
| Q8 | A minimum `claude` version? | None is enforced. The README names the version the flags were verified with. A CLI that rejects a flag exits non-zero; that is reported as a CLI failure (`2`) with a hint to update the CLI yourself. | Parsing versions adds a contract for little benefit. The doctor spec (Q6) left this to #69. | reversible |
| Q9 | Is `candidates.ts` (the output shape) a contract path? | No. Only `runner.ts` is added to `contract_paths`. The shape is protected by `BACKWARD_COMPATIBILITY.md` §3 once a command prints it. | It mirrors `doctor.ts`: the credential and process boundary sits in `runner.ts`. The data shape is a compatibility surface, not a promise boundary. | reversible |

## 📝 Problem Statement

- E03 needs an agent to read a repository and propose candidate rules (D30). Under D10 and D16 the only agent in 0.1 is the user's installed, unmodified `claude` CLI, run as a subprocess.
- That subprocess runs on a repository that may not be trusted, before the container sandbox exists (R04). It holds the user's provider session, which D31 and R02 put off-limits: invariantly may not set, read or change the CLI's authentication. A runner that is careless here breaks the promises `doctor` (INV-11) already makes.
- `analyze` and `propose` must produce the same analysis (#68 AC2). One shared runner keeps their process handling, limits, failure messages and exit codes identical.
- This is a prerequisite of E03, not a measured user need. No user has asked for a runner.

## 📝 Proposed Solution

One function, `runAgents(jobs, options)`, used by #68 and #70. Each job carries a prompt that the caller wrote and versioned. In order:

The environment is always `process.env`, the same object `doctor`'s `realProbe` passes to `--version`, so the probe and the run see one environment. Tests change it only by starting the harness process with a constructed environment, or, in unit tests, together with a fake probe and spawner.

1. **CI first.** If `isCi(process.env.CI)` (reused from `doctor.ts`) is true, return failure `ci` at once. No `stat`, no `PATH` lookup, no process.
2. **Locate through `doctor`.** Call `diagnose(process.env, probe)` from `doctor.ts`, unchanged. Any status other than `available` (`unsupported-platform`, `missing`, `unusable`) becomes the runner failure of the same name. The only executable the runner ever starts is `result.path`, the absolute path `doctor` resolved and probed with `--version`.
3. **Check options.** `parallel` must be the integer `1` or `2` (default `1`; `Number.isInteger` and range check, so `1.5`, `"2"` and `NaN` are rejected), `timeoutMs` a positive integer, and `jobs` non-empty. Anything else is a `bad-options` failure, checked before any process starts. The default `timeoutMs` is 900 000.
4. **Start each agent once.** A module-level semaphore caps the agent processes of the whole `invariantly` process at `parallel`, and never above 2, even if a caller calls `runAgents` twice concurrently. Each job runs `spawn(path, RUN_ARGS, { cwd: options.cwd, env: process.env, shell: false, stdio: ["pipe", "pipe", "pipe"] })`, writes the prompt to stdin and closes it. `RUN_ARGS` is one frozen constant:

   ```text
   -p
   --output-format json
   --json-schema <the candidates schema, serialized>
   --tools Read,Grep,Glob
   --disallowedTools mcp__*
   --permission-mode dontAsk
   --strict-mcp-config
   --setting-sources user
   --no-session-persistence
   ```

   `--tools` limits the built-in tools to three that only read: no `Bash`, `Edit`, `Write`, `NotebookEdit`, `WebFetch`, `WebSearch` or `Task`. `--disallowedTools mcp__*` and `--strict-mcp-config` remove every MCP tool, because `--tools` does not cover them. `dontAsk` denies anything that would prompt, including reads outside the working directory. `--setting-sources user` keeps repository-controlled settings out (Q1). `--no-session-persistence` keeps the analysed content out of the user's session store. The runner never passes `--bare`, which ignores the user's sign-in and needs an API key, `--settings`, `--model`, `--add-dir`, `--dangerously-skip-permissions`, `--max-budget-usd` or any authentication-related flag. It adds, removes and changes no environment variable.
5. **Bound it.** On timeout the runner sends `SIGTERM` to the agent, then `SIGKILL` 5 s later, and settles on the process's `exit` event, not on the pipe's `close`. stdout is capped at 4 MiB; anything beyond is `invalid-output`. stderr is drained and discarded, never printed. A failure is final: no job is ever started twice.
6. **Read the result as data.** stdout must be one JSON object (the CLI's result envelope). The runner reads only `is_error`, `result` (to choose a message, never printed), `permission_denials` and `structured_output`. `structured_output` is validated again with Ajv against the candidates schema; the CLI's own `--json-schema` check is not trusted. Nothing in the output is executed, evaluated, written or used as a path to open.
7. **Classify.** Per job, the first matching row in this order wins: options and environment (CI, platform, missing, unusable, bad options, all decided before any job starts), then timeout, then the 4 MiB cap, then the CLI's own failure (non-zero exit, signal or `is_error`: `not-signed-in` or `agent-error`), then `denied-tool`, then `invalid-output`. `empty` is decided last, across all jobs. A run killed by the runner for timeout or the cap is never reported as `agent-error`.

   | Outcome | Failure kind | Exit (via `exitCodeFor`) |
   |---|---|---|
   | every job valid, at least one candidate in total | (success) | `0` |
   | stdout over 4 MiB (the agent is killed), or the CLI exited `0` and stdout is not a JSON object, `structured_output` is missing, or the schema fails | `invalid-output` | `1` |
   | valid output, zero candidates across all jobs | `empty` | `1` |
   | `permission_denials` non-empty (the agent tried a refused tool or a path outside the repository) | `denied-tool` | `1` |
   | `CI` set | `ci` | `2` |
   | native Windows | `unsupported-platform` | `2` |
   | no `claude` on `PATH` | `missing` | `2` |
   | `claude --version` fails | `unusable` | `2` |
   | non-zero exit or `is_error: true`, result text matches the sign-in pattern (Q3) | `not-signed-in` | `2` |
   | any other non-zero exit, `is_error: true`, or signal | `agent-error` | `2` |
   | timeout | `timeout` | `2` |
   | `parallel` not 1 or 2, no jobs | `bad-options` | `2` |

8. **Return.** `{ ok: true, candidates, warnings: [] }` (candidates in job order) or `{ ok: false, failure }`. `toJsonReport({ promptVersion, candidates, warnings })` in `candidates.ts` builds the E03 `--json` document, and `describeFailure(failure)` gives the human lines. The commands (#68, #70) print them and exit with `exitCodeFor`.

**Human failure messages** go to stderr. The wording is not a contract; the exit codes are. None of them mentions a subscription, a plan or a sign-in route:

```text
✖ claude runner: not available in CI (CI=true)
  Agent commands run only on your machine. In CI, use `invariantly check`, which makes no AI call.

✖ claude runner: missing — no executable `claude` on PATH
  Run `invariantly doctor` for details. invariantly does not download or install it.

✖ claude runner: the Claude CLI reports it is not signed in
  Sign it in yourself by running `claude`, then run this again. invariantly never signs in for you and never reads the CLI's credentials.

✖ claude runner: the Claude CLI stopped with exit code 1 before returning a result
  Run `claude` yourself to see why (for example, it may not be signed in or may need an update).

✖ claude runner: no result within <effective timeout>; the agent was stopped. Nothing was retried.

✖ claude runner: the agent's output could not be used (not valid JSON / does not match the candidate format)
  Nothing from it was used or written.
```

**Alternatives considered**

- **`--bare`.** It isolates configuration in one flag, but it "ignores your subscription login and needs `ANTHROPIC_API_KEY`" (headless docs). That changes how the CLI authenticates, which D31(3) forbids.
- **`--settings '{"disableAllHooks": true}'` instead of `--setting-sources user`.** It disables hooks but still loads a repository's `env` and `apiKeyHelper`, which can redirect or run code with the user's credentials. It also adds a settings layer of our own.
- **`--allowedTools` instead of `--tools`.** `--allowedTools` only skips prompts; unlisted tools stay available. The docs say "to restrict which tools are available, use `--tools`".
- **Prompt as an argument.** Repository text would appear in `ps` output and hit `ARG_MAX`. stdin has neither problem.
- **`--output-format stream-json`** with live progress. It is more parsing surface than this story needs; #68 can add progress later without changing the runner's contract.
- **Retry on a rate limit or overload.** Rejected by the brief for this story (no retry loops). A rerun is the user's choice.

## 📝 Delta

Constraint numbers C1–C7 refer to the seven acceptance constraints of this task (D31 and the doctor spec): C1 authentication untouched, C2 no subscription advertising, C3 parallelism, C4 no agent in CI, C5 exit codes and `--json`, C6 no writes, C7 timeout, clear failures, no retries. Each scenario's test carries the rule id shown.

### Capability: claude-runner

#### ADDED Requirement: Credentials and authentication untouched (C1, INV-11)
The runner SHALL start only the executable path that `doctor`'s `diagnose()` returned, with exactly `RUN_ARGS` and `shell: false`. It SHALL pass `process.env` to the agent with no variable added, removed or changed; whatever the user's shell already holds (for example their own `ANTHROPIC_API_KEY`) reaches their CLI as it would from their shell, and invariantly never reads it into its own output. It SHALL NOT open, read, print or copy any file in the agent CLI's configuration or credential locations. It SHALL NOT pass any flag that sets or selects how the CLI authenticates (`--bare`, `--settings`, `--model`, `--add-dir`, `--dangerously-skip-permissions`, `--max-budget-usd` or any other outside `RUN_ARGS`). The only settings-scoping flags are `--setting-sources user` and `--strict-mcp-config`; the owner confirmed on 2026-12-11 (Q1) that they do not count as changing the CLI's authentication. It SHALL NOT run any `claude` subcommand other than `--version` (through `diagnose`) and the `-p` run, and never `claude auth …`.

##### Scenario: Exact invocation
- WHEN `runAgents` runs one job with a fake `claude` on `PATH`
- THEN the fake recorded exactly two starts, `["--version"]` and `RUN_ARGS`, both from the path `diagnose` returned, each with an environment equal to the harness's, and the prompt arrived on stdin, not in argv

##### Scenario: User's own key passed through, untouched
- WHEN the harness environment holds `ANTHROPIC_API_KEY=sentinel-key`
- THEN the fake sees exactly that value, no other variable differs, and `sentinel-key` appears in no stdout, stderr or result of the runner

##### Scenario: Sentinel credential files
- WHEN `HOME` holds `.claude/.credentials.json` and `.claude.json` with sentinel content and the runner runs under the `fs-trace.mjs` preload
- THEN every open, read and copy path the `invariantly` process traced is inside its installed package directory, the sentinel appears in no output or result, and `RUN_ARGS` contains none of the forbidden flags above

Frozen by: none (new capability); tests from the first commit.

#### ADDED Requirement: No subscription advertising (C2, INV-15)
The README, `SECURITY.md`, `docs/**`, the `packages/cli/package.json` `description`, the built `invariantly --help` output and every line that `describeFailure` and `doctor`'s `report` can produce SHALL NOT promise, recommend or advertise subscription use. The README SHALL say that agent commands run the `claude` CLI the user installed and signed in to, and that the user is responsible for staying within their own agreement with the provider. Website copy is outside this repository and is checked by hand before release.

##### Scenario: Deny-list scan
- WHEN the test scans those texts, with `describeFailure` called for every failure kind
- THEN none matches `/subscri|claude\.ai|\b(pro|max|team) plan\b|claude (pro|max)\b|no api key (needed|required)|your (claude|anthropic) account|your (existing )?plan\b|free with your/i`

##### Scenario: Required statements present
- WHEN the test reads the README
- THEN it contains a sentence saying agent commands run the `claude` CLI you installed and signed in to, and one saying you are responsible for staying within your own agreement with the provider. This positive check keeps the scan from passing on an empty README.

#### ADDED Requirement: At most two agents, one by default, never retried (C3 and the no-retry part of C7, INV-14)
The runner SHALL run at most `parallel` agent processes at once across the whole `invariantly` process, SHALL default `parallel` to `1`, SHALL reject any value other than the integers `1` and `2` with `bad-options` (exit `2`) before starting a process, and SHALL start each job's agent at most once. When one job fails, it SHALL start no further job and stop the running one (Q7).

##### Scenario: Default is one
- WHEN 3 jobs run with no `parallel` option and the fake records start and end timestamps
- THEN no two runs overlap, and there are exactly 3 `-p` starts

##### Scenario: Two at most
- WHEN 4 jobs run with `parallel: 2`
- THEN at most 2 runs overlap at any time

##### Scenario: Two concurrent calls
- WHEN two `runAgents` calls with `parallel: 2` and 2 jobs each run at the same time in one process
- THEN at most 2 runs overlap in total

##### Scenario: Out of range
- WHEN `parallel` is `0`, `3`, `1.5`, `"2"` or `NaN`
- THEN the result is `bad-options`, `exitCodeFor` gives `2`, and the fake was never started

##### Scenario: No retry
- WHEN the fake exits `1` or hangs past the timeout
- THEN it was started for `-p` exactly once and no later job started

##### Scenario: Fail fast
- WHEN 3 jobs run with `parallel: 2` and the first job's fake exits `1` while the second is still running
- THEN the second is stopped, the third never starts, and the result is the first job's failure

#### ADDED Requirement: No agent in CI (C4, INV-12)
The runner SHALL, when `CI` is set to anything other than empty, `false` or `0` (case-insensitive, the same `isCi` as `doctor`), return failure `ci` (exit `2`) without looking up or starting any process.

##### Scenario: CI=true
- WHEN `CI=true` and a fake `claude` is on `PATH`
- THEN the result is `ci`, `exitCodeFor` gives `2`, the fake recorded no start, and the trace holds no `stat`/`access`/`spawn` of it

##### Scenario: CI=false
- WHEN `CI=false`
- THEN the runner proceeds as when `CI` is unset

#### ADDED Requirement: Exit codes and `--json` shape (C5, INV-16)
`exitCodeFor` SHALL return `0` for success, `1` for `invalid-output`, `empty` and `denied-tool`, and `2` for every other failure kind. `toJsonReport` SHALL return exactly the keys `schemaVersion` (`1`), `promptVersion` (string), `candidates[]` and `warnings[]`, each candidate with exactly `statement`, `source`, `sourceKind` (`documented` | `code-only`), `evidence[]` (Q5), `rationale` and `lens`, all non-empty strings.

##### Scenario: Shape
- WHEN a valid fake result is turned into a report
- THEN `Object.keys` of the report and of each candidate equal the lists above, and `JSON.parse(JSON.stringify(report))` round-trips

##### Scenario: Mapping
- WHEN `exitCodeFor` is called for every failure kind
- THEN the codes match the table in Proposed Solution step 7

##### Scenario: Overlapping outcomes
- WHEN the fake (a) exceeds 4 MiB, (b) is killed by the timeout, (c) exits `1` with `permission_denials` set, or (d) exits `0` with `permission_denials` set and an invalid candidate
- THEN the failures are (a) `invalid-output` → `1`, (b) `timeout` → `2`, (c) `agent-error` or `not-signed-in` → `2`, (d) `denied-tool` → `1`, following the precedence in step 7

#### ADDED Requirement: Read-only, writes nothing (C6, INV-13)
The `invariantly` process SHALL create, change or delete no file anywhere while running agents. Every agent SHALL start with `cwd` set to the analysed repository and only the read-only tools in `RUN_ARGS`. Agent output SHALL be parsed and schema-validated, and never executed or used as a path.

##### Scenario: Repository untouched
- WHEN the runner runs against a temporary git repository with a fake `claude` whose output contains shell commands, file paths and instructions in every field
- THEN `git status --porcelain` is empty, a content hash of every file in the repository is unchanged, the trace of the `invariantly` process has no `write` entry and exactly the expected `spawn` entries, and the result is a schema-valid candidate list or `invalid-output`

##### Scenario: Denied tool
- WHEN the fake returns a result with a non-empty `permission_denials`
- THEN the failure is `denied-tool`, exit `1`, and no candidate is returned

#### ADDED Requirement: Clear failures with a timeout (C7, INV-16)
The runner SHALL stop an agent that does not exit within `timeoutMs` (default 900 000 ms) and return `timeout` (exit `2`). It SHALL return `missing` (exit `2`) with a pointer to `invariantly doctor` when no CLI is found, `not-signed-in` or `agent-error` (exit `2`) when the CLI fails, and `invalid-output` (exit `1`) when output is unparsable or invalid. Every message comes from invariantly; the CLI's stdout and stderr text is never printed.

##### Scenario: Missing
- WHEN `PATH` holds no `claude`
- THEN the failure is `missing`, the message names `invariantly doctor`, and the exit is `2`

##### Scenario: Not signed in
- WHEN the fake exits `1` and prints `{"type":"result","is_error":true,"result":"Not logged in · Please run /login"}`
- THEN the failure is `not-signed-in`, the exit is `2`, and the fake's text is absent from the message

##### Scenario: Unparsable
- WHEN the fake exits `0` with `hello`, with a JSON object lacking `structured_output`, or with a candidate missing `source`
- THEN the failure is `invalid-output` and the exit is `1`

##### Scenario: Hang
- WHEN the fake sleeps longer than a 500 ms test timeout
- THEN it is killed, the failure is `timeout`, the exit is `2`, the message names the effective timeout, and the call returns within the timeout plus the 5 s grace

## 📝 Architecture

- **New `packages/cli/src/runner.ts`** (not exported; contract path). It exports `runAgents(jobs, options)`, `RUN_ARGS`, `exitCodeFor`, `describeFailure` and the `RunnerFailure` type. Its I/O seams are an internal `deps` argument, `{ env, probe, spawner }`, defaulting to `process.env`, doctor's `realProbe()` and `node:child_process` `spawn`. Unit tests always pass all three through a test helper that fails if any is missing, so unit tests start no process. It imports only `node:child_process`, `./doctor.js` and `./candidates.js`; it has no `node:fs` import and no `homedir`, `.claude` or `keychain` reference (checked by an import test, as for `doctor.ts`).
- **New `packages/cli/src/candidates.ts`** (not exported). It holds the candidates JSON Schema (as a TS constant, also passed to `--json-schema`), Ajv validation with `allErrors: true`, the `Candidate` type and `toJsonReport`. It reuses the existing `ajv` dependency.
- **Reused unchanged:** `doctor.ts` (`diagnose`, `realProbe`, `isCi`, `report`), the `fs-trace.mjs` preload (it already records `write` and `spawn`), and the CLI's stdout/stderr conventions.
- **Consumers:** #68 (`analyze`) and #70 (`propose`) import `runner.js` dynamically from `index.ts`, as `doctor` does, so `check` and `validate` never load a process module (INV-06). #68 relies on Requirement "Read-only, writes nothing" for its own "analyze writes nothing" rule.
- **Not touched:** `index.ts` (no command in this story), `doctor.ts`, `validate.ts`, `check.ts`, `base.ts`, `git.ts`, `schema/**`, `action.yml`, `action/**`, `.github/workflows/ci.yml`.

```mermaid
flowchart LR
  A["analyze #68 (planned)"] --> R
  P["propose #70 (planned)"] --> R
  R["runner.ts (new)"] -->|isCi, diagnose| D["doctor.ts (existing, unchanged)"]
  R -->|validate, toJsonReport| C["candidates.ts (new)"]
  R -->|spawn path from diagnose, RUN_ARGS, prompt on stdin| CL["user's claude CLI (external)"]
```

The runner is the only new path from invariantly to an agent, and every start goes through `doctor`'s lookup.

## 📝 Files the implementation adds or changes

| File | Change | Contract path? |
|---|---|---|
| `packages/cli/src/runner.ts` | add | **yes**, added to `contract_paths` in the same PR |
| `packages/cli/src/candidates.ts` | add | no (Q9) |
| `invariants.yaml` | INV-11 `components` += `runner.ts`; INV-12–INV-16 (next unused ids); `contract_paths` += `runner.ts` | **yes** |
| `packages/cli/test/runner.test.ts` | add: unit tests with a fake probe and spawner (`[INV-14]`, `[INV-16]` classification and pool cases) | no |
| `packages/cli/test/runner-boundary.test.ts` | add: `[INV-11]`–`[INV-14]` and `[INV-16]` integration tests running built `dist/` with a fake CLI | no |
| `packages/cli/test/docs-wording.test.ts` | add: `[INV-15]` | no |
| `packages/cli/test/candidates.test.ts` | add: `[INV-16]` shape and exit mapping | no |
| `packages/cli/test/fixtures/fake-claude.mjs`, `fixtures/run-runner.mjs` | add: the fake CLI, and a harness that imports `dist/runner.js` and refuses to start unless every `PATH` entry lies under `INVARIANTLY_TEST_ROOT` | no |
| `packages/cli/scripts/real-claude-check.mjs` | add: the manual real-CLI check. It is not a test file and vitest never collects it; it refuses to run without `INVARIANTLY_REAL_CLAUDE=1` and refuses when `CI` is set | no |
| `README.md` (root) | D31 statements; runner behaviour under "planned agent commands" | no |
| `SECURITY.md` | threat-model line on what the runner starts and with which flags | no |

Because `runner.ts` and `invariants.yaml` are contract paths, **the implementation PR is a `contract-change`, labelled `risk-high`, and needs maintainer approval before merge** (AGENTS.md Always 1, Ask First). No new runtime dependency, no change to `package.json` `exports`, `files`, `bin` or version.

### Proposed rules (Ask First, in the implementation PR)

```yaml
  - id: INV-12
    statement: "Agent commands never start an agent CLI when CI is set (to anything but empty, false or 0); they exit 2."
    source: "Issue #69 (E03-S02-T01), #68 AC7/AC9; product brief R02, R03, D31"
    rationale: "Agent runs in CI would use a personal provider session on shared infrastructure and put an AI call into the CI path."
    status: approved
    check: integration
    components: [packages/cli/src/runner.ts]
  - id: INV-13
    statement: "The agent runner writes no file, starts the agent with read-only tools only (no shell, file-writing, web or MCP tools, no repository-controlled CLI settings), and treats its output as data that is schema-validated and never executed."
    source: "Issue #69; #68 AC3–AC5; product brief R04, D14"
    rationale: "Agents run on repositories that may not be trusted before the sandbox exists; analyze and propose rely on the runner leaving the repository untouched."
    status: approved
    check: integration
    components: [packages/cli/src/runner.ts, packages/cli/src/candidates.ts]
  - id: INV-14
    statement: "The agent runner runs one agent at a time by default and never more than two at once, and starts each agent at most once."
    source: "Issue #69; #68 AC6; product brief R02, D31"
    rationale: "Bounded, non-retrying use of the user's own CLI is part of the provider-terms reading D31 rests on."
    status: approved
    check: integration
    components: [packages/cli/src/runner.ts]
  - id: INV-15
    statement: "invariantly's docs, help text and CLI messages never promise, recommend or advertise subscription use of an agent CLI, and the README says the user is responsible for staying within their own agreement with the provider."
    source: "Issue #69; product brief D31"
    rationale: "D31 lets the runner start the user's CLI only on the condition that invariantly does not promote subscription use."
    status: approved
    check: example
    components: [README.md, packages/cli/src/runner.ts, packages/cli/src/doctor.ts, packages/cli/src/index.ts]
  - id: INV-16
    statement: "The agent runner maps every outcome to exit 0 (candidates produced), 1 (the agent ran but its output is empty, invalid or used a refused tool) or 2 (usage or environment error, including a timeout), stops an agent at its timeout, and prints only its own failure messages, never the agent's text."
    source: "Issue #69; #66 owner answers of 2026-12-10; #68 AC7, #70 AC7"
    rationale: "analyze and propose share these codes and the --json shape; scripts depend on them, and agent text printed raw could carry terminal escapes or injected instructions."
    status: approved
    check: example
    components: [packages/cli/src/runner.ts, packages/cli/src/candidates.ts]
```

`index.ts` is in INV-15's components because the scanned `--help` text lives there. This spec does not change `index.ts`; a later change to its help text is still covered by the rule.

## 📝 Testing without a real agent

- **The fake CLI.** `fixtures/fake-claude.mjs` behaves according to a scenario file next to it: `ok`, `ok-empty`, `garbage`, `no-structured`, `bad-candidate`, `not-signed-in`, `crash`, `hang`, `denied`, `huge`. For each start it appends `{ argv, env, cwd, stdin, startedAt, endedAt }` to a record file in its own temporary directory. Tests install it as `<tmp>/bin/claude`, a `#!/bin/sh` wrapper that runs `exec "<absolute node>" "<fake-claude.mjs>" "$@"`.
- **`PATH` holds only fake directories.** A test helper builds `PATH` from scratch, containing only `<tmp>/bin` or an empty directory for the missing case, and asserts that every entry lies under the test's temporary root. The harness `run-runner.mjs` repeats the check itself and exits before importing the runner if any `PATH` entry lies outside `INVARIANTLY_TEST_ROOT`. A real `claude`, even one installed next to `node`, can never be found, so no test can start an agent or make a model call, locally or in CI.
- **Explicit environment.** Tests pass the runner an environment built by the helper: `CI` is removed except in the CI tests, and `HOME` is a temporary directory with sentinel credential files. GitHub Actions sets `CI=true`, and the tests never rely on it.
- **Two levels.** Unit tests (`runner.test.ts`) drive `runAgents` with a fake probe and an in-memory spawner covering classification, the pool, the timeout path and option checks. Integration tests (`runner-boundary.test.ts`) run `node --import fs-trace.mjs fixtures/run-runner.mjs` against built `dist/` with the fake CLI on `PATH`, for the `[INV-11]`–`[INV-14]` scenarios above. A negative control, the fake harness reading the sentinel through each wrapped API, keeps the trace honest, as in the doctor tests.
- **CI is unchanged.** `.github/workflows/ci.yml` gains no secret, no AI step and no `claude` install. The suite runs on Node 22 and 24 as today.
- **Real-CLI check, by hand, never in CI.** Before the implementation PR leaves draft, a maintainer runs `INVARIANTLY_REAL_CLAUDE=1 node packages/cli/scripts/real-claude-check.mjs <scratch repo>` once on their own machine against their own signed-in `claude`, on a scratch repository. They record in the PR that the CLI accepted `RUN_ARGS` with the prompt on stdin, that `git status` stayed clean, and the CLI version, which goes into the README (Q8). The same check, signed out, confirms the sign-in message.

## 📝 Edge Cases & Failure Scenarios

- **The analysed repository holds `.claude/settings.json` with hooks, `env` or `apiKeyHelper`, or a `.mcp.json`.** None are loaded (Q1). An integration test asserts `RUN_ARGS` carries `--setting-sources user` and `--strict-mcp-config`. Whether the real CLI honours them is checked by hand (Testing).
- **Prompt injection in repository files** asks the agent to run a command, edit a file or fetch a URL. Those tools do not exist in the session. A read outside the repository is denied by `dontAsk`, and a reported denial fails the run (`denied-tool`, exit `1`).
- **Agent output with terminal escape sequences.** The runner returns it as data. `#68` and `#70` must strip control characters when printing human output, as `doctor` does; `--json` escapes them.
- **The CLI's own writes.** The CLI may update its own state under the user's home directory (for example an auto-update). That is the CLI's behaviour, unchanged by D10; `--no-session-persistence` stops it saving the analysed conversation. The runner adds no environment variable to change it.
- **A grandchild process holds stdout open after a kill.** The runner settles on `exit`, so the result is not delayed beyond the 5 s grace.
- **Ctrl-C.** The agent shares the terminal's process group and receives the same `SIGINT`. The runner does not trap it.
- **Huge output.** Over 4 MiB → `invalid-output`, exit `1`; the process is killed.
- **`claude` replaced between `--version` and the run.** The runner starts the same absolute path; a different binary there is the user's own `PATH` choice, as in their shell (doctor spec, edge cases).
- **Rate limit or provider outage.** `is_error` → `agent-error`, exit `2`, no retry.

## 📝 Risks & Impact Review

- **Q1 rests on a reading of D31(3)**, confirmed by the owner on 2026-12-11: not loading the analysed repository's settings does not change the CLI's authentication. If that reading is ever reversed, the alternative is `--settings '{"disableAllHooks": true}'` plus refusing to run on a repository that has `.claude/settings*.json` or `.mcp.json`, which needs a file read by invariantly in the analysed repository.
- **CLI flag drift.** `--tools`, `--setting-sources`, `--json-schema` and `--no-session-persistence` are recent flags, and the headless docs announce that `--bare` "will become the default for `-p` in a future release". If that happens, `-p` alone would stop using the user's sign-in. The runner must then not compensate by adding any authentication setting (D31(3)): it reports `not-signed-in`, and the README tells the user to configure the CLI themselves. A05 is re-read before every release anyway.
- **Provider terms (A05).** An accepted risk on the owner's reading (D31). If the terms change, the subscription path leaves the docs and the API-key runner (D16, 0.2) comes forward. The runner's code does not change, because it is indifferent to how the CLI authenticates.
- **New contract path and five rules.** These make the implementation PR a `contract-change` needing maintainer approval. Ids are never reused.
- **Test fidelity.** The fake proves what invariantly starts, passes and reads, not what the real CLI does with those flags. The manual real-CLI check covers that once per flag change.
- **Rollback.** No command or `--json` output ships in this story. Reverting the PR removes the module and its rules (retired, not reused) without a user-visible break.

## 📝 Out of scope

- The API-key runner (D16, 0.2) and any other runner (Codex, OpenCode, local models).
- The container sandbox (R04, D15 step 4) and running repository code.
- The local panel (D15 steps 3–4).
- The prompts for `analyze` and `propose`, `promptVersion` values, the D30 lens wording, and the `analyze`/`propose` commands, flags and output printing (#68, #70).
- Sign-in checks (`claude auth status`), minimum-version enforcement, progress output, and the website copy. Website copy falls under D31 but is outside this repository; a manual check before release.

## 📝 Decisions in play

- Relies on: D10, D16, D31 (all three constraints), R02, R03, R04, D14, R01 (the contract path), and #66's exit-code and `--json` answers.
- Touches without superseding: A05 (accepted risk), INV-11 (gains a component, statement unchanged).
- Proposes to supersede: none. Owner: project owner. Q1 confirmed by the owner on 2026-12-11.

## 📋 Phasing

One phase, one `contract-change` PR (`Refs #69`, `Refs #68`), because the five rules need the runner and the runner's promises need the rules.

## 📋 Implementation Plan

Phase 1: the `claude` runner with its rules.

1. **Candidates.** Add `candidates.ts` (schema, Ajv validation, `toJsonReport`) and `candidates.test.ts`: the shape, rejection of a missing, extra or empty field, and the `sourceKind` enum. `pnpm test` green.
2. **Runner core.** Add `runner.ts` with `runAgents`, `RUN_ARGS`, `exitCodeFor` and `describeFailure`, plus the probe and spawner seams. Add `runner.test.ts` covering CI-first (the probe is never called), each `diagnose` status, option checks, the pool limit and default, no retry, fail-fast, timeout with `SIGTERM`/`SIGKILL`, the 4 MiB cap, every classification row, and the import test. `pnpm test` green.
3. **Fake CLI and boundary tests.** Add `fake-claude.mjs`, `run-runner.mjs` and `runner-boundary.test.ts`. Write the `[INV-11]`–`[INV-14]` and `[INV-16]` scenarios from the Delta against `dist/`, including the PATH-from-scratch guard (in the helper and in the harness) and the negative trace control. Add `scripts/real-claude-check.mjs` with its two refusals. `pnpm test` green.
4. **Docs and wording rule.** Update the README (D31 statements; what the runner starts, its flags, limits and exit codes, labelled for the planned `analyze`/`propose`) and the `SECURITY.md` threat model. Add `docs-wording.test.ts` (`[INV-15]`). `pnpm test` green.
5. **Rules and contract path.** Add INV-12 to INV-16 (re-check the next unused ids), INV-11's new component and the `contract_paths` entry. `pnpm run validate` and `pnpm run check` green, then the full validation commands.
6. **Real-CLI check by hand** (maintainer, own machine, never CI). Record the CLI version and results in the PR, then mark it ready.
7. **Archive the Delta** into `.ai/specs/capabilities/claude-runner.md` (capability file shape, `Source:` this spec).
