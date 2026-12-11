# Capability: claude-runner

Lets the planned agent commands (`analyze`, `propose`) run the user's own `claude` CLI read-only on a repository and get candidate rules back as validated data, with fixed limits, failures and exit codes.

## Requirement: Credentials and authentication untouched (C1, INV-11)
The runner SHALL start only the executable path that `doctor`'s `diagnose()` returned, with exactly `RUN_ARGS` and `shell: false`. It SHALL pass `process.env` to the agent with no variable added, removed or changed; whatever the user's shell already holds (for example their own `ANTHROPIC_API_KEY`) reaches their CLI as it would from their shell, and invariantly never reads it into its own output. It SHALL NOT open, read, print or copy any file in the agent CLI's configuration or credential locations. It SHALL NOT pass any flag that sets or selects how the CLI authenticates (`--bare`, `--settings`, `--model`, `--add-dir`, `--dangerously-skip-permissions`, `--max-budget-usd` or any other outside `RUN_ARGS`). The only settings-scoping flags are `--setting-sources user` and `--strict-mcp-config`; the owner confirmed on 2026-12-11 (Q1) that they do not count as changing the CLI's authentication. It SHALL NOT run any `claude` subcommand other than `--version` (through `diagnose`) and the `-p` run, and never `claude auth …`.

### Scenario: Exact invocation
- WHEN `runAgents` runs one job with a fake `claude` on `PATH`
- THEN the fake recorded exactly two starts, `["--version"]` and `RUN_ARGS`, both from the path `diagnose` returned, each with an environment equal to the harness's, and the prompt arrived on stdin, not in argv

### Scenario: User's own key passed through, untouched
- WHEN the harness environment holds `ANTHROPIC_API_KEY=sentinel-key`
- THEN the fake sees exactly that value, no other variable differs, and `sentinel-key` appears in no stdout, stderr or result of the runner

### Scenario: Sentinel credential files
- WHEN `HOME` holds `.claude/.credentials.json` and `.claude.json` with sentinel content and the runner runs under the `fs-trace.mjs` preload
- THEN every open, read and copy path the `invariantly` process traced is inside its installed package directory, the sentinel appears in no output or result, and `RUN_ARGS` contains none of the forbidden flags above

Source: .ai/specs/2026-12-11-claude-runner.md

## Requirement: No subscription advertising (C2, INV-15)
The README, `SECURITY.md`, `docs/**`, the `packages/cli/package.json` `description`, the built `invariantly --help` output and every line that `describeFailure` and `doctor`'s `report` can produce SHALL NOT promise, recommend or advertise subscription use. The README SHALL say that agent commands run the `claude` CLI the user installed and signed in to, and that the user is responsible for staying within their own agreement with the provider. Website copy is outside this repository and is checked by hand before release.

### Scenario: Deny-list scan
- WHEN the test scans those texts, with `describeFailure` called for every failure kind
- THEN none matches `/subscri|claude\.ai|\b(pro|max|team) plan\b|claude (pro|max)\b|no api key (needed|required)|your (claude|anthropic) account|your (existing )?plan\b|free with your/i`

### Scenario: Required statements present
- WHEN the test reads the README
- THEN it contains a sentence saying agent commands run the `claude` CLI you installed and signed in to, and one saying you are responsible for staying within your own agreement with the provider. This positive check keeps the scan from passing on an empty README.

Source: .ai/specs/2026-12-11-claude-runner.md

## Requirement: At most two agents, one by default, never retried (C3 and the no-retry part of C7, INV-14)
The runner SHALL run at most `parallel` agent processes at once across the whole `invariantly` process, SHALL default `parallel` to `1`, SHALL reject any value other than the integers `1` and `2` with `bad-options` (exit `2`) before starting a process, and SHALL start each job's agent at most once. When one job fails, it SHALL start no further job and stop the running one (Q7).

### Scenario: Default is one
- WHEN 3 jobs run with no `parallel` option and the fake records start and end timestamps
- THEN no two runs overlap, and there are exactly 3 `-p` starts

### Scenario: Two at most
- WHEN 4 jobs run with `parallel: 2`
- THEN at most 2 runs overlap at any time

### Scenario: Two concurrent calls
- WHEN two `runAgents` calls with `parallel: 2` and 2 jobs each run at the same time in one process
- THEN at most 2 runs overlap in total

### Scenario: Out of range
- WHEN `parallel` is `0`, `3`, `1.5`, `"2"` or `NaN`
- THEN the result is `bad-options`, `exitCodeFor` gives `2`, and the fake was never started

### Scenario: No retry
- WHEN the fake exits `1` or hangs past the timeout
- THEN it was started for `-p` exactly once and no later job started

### Scenario: Fail fast
- WHEN 3 jobs run with `parallel: 2` and the first job's fake exits `1` while the second is still running
- THEN the second is stopped, the third never starts, and the result is the first job's failure

Source: .ai/specs/2026-12-11-claude-runner.md

## Requirement: No agent in CI (C4, INV-12)
The runner SHALL, when `CI` is set to anything other than empty, `false` or `0` (case-insensitive, the same `isCi` as `doctor`), return failure `ci` (exit `2`) without looking up or starting any process.

### Scenario: CI=true
- WHEN `CI=true` and a fake `claude` is on `PATH`
- THEN the result is `ci`, `exitCodeFor` gives `2`, the fake recorded no start, and the trace holds no `stat`/`access`/`spawn` of it

### Scenario: CI=false
- WHEN `CI=false`
- THEN the runner proceeds as when `CI` is unset

Source: .ai/specs/2026-12-11-claude-runner.md

## Requirement: Exit codes and `--json` shape (C5, INV-16)
`exitCodeFor` SHALL return `0` for success, `1` for `invalid-output`, `empty` and `denied-tool`, and `2` for every other failure kind. `toJsonReport` SHALL return exactly the keys `schemaVersion` (`1`), `promptVersion` (string), `candidates[]` and `warnings[]`, each candidate with exactly `statement`, `source`, `sourceKind` (`documented` | `code-only`), `evidence[]` (Q5), `rationale` and `lens`, all non-empty strings.

### Scenario: Shape
- WHEN a valid fake result is turned into a report
- THEN `Object.keys` of the report and of each candidate equal the lists above, and `JSON.parse(JSON.stringify(report))` round-trips

### Scenario: Mapping
- WHEN `exitCodeFor` is called for every failure kind
- THEN the codes match the table in Proposed Solution step 7

### Scenario: Overlapping outcomes
- WHEN the fake (a) exceeds 4 MiB, (b) is killed by the timeout, (c) exits `1` with `permission_denials` set, or (d) exits `0` with `permission_denials` set and an invalid candidate
- THEN the failures are (a) `invalid-output` → `1`, (b) `timeout` → `2`, (c) `agent-error` or `not-signed-in` → `2`, (d) `denied-tool` → `1`, following the precedence in step 7

Source: .ai/specs/2026-12-11-claude-runner.md

## Requirement: Read-only, writes nothing (C6, INV-13)
The `invariantly` process SHALL create, change or delete no file anywhere while running agents. Every agent SHALL start with `cwd` set to the analysed repository and only the read-only tools in `RUN_ARGS`. Agent output SHALL be parsed and schema-validated, and never executed or used as a path.

### Scenario: Repository untouched
- WHEN the runner runs against a temporary git repository with a fake `claude` whose output contains shell commands, file paths and instructions in every field
- THEN `git status --porcelain` is empty, a content hash of every file in the repository is unchanged, the trace of the `invariantly` process has no `write` entry and exactly the expected `spawn` entries, and the result is a schema-valid candidate list or `invalid-output`

### Scenario: Denied tool
- WHEN the fake returns a result with a non-empty `permission_denials`
- THEN the failure is `denied-tool`, exit `1`, and no candidate is returned

Source: .ai/specs/2026-12-11-claude-runner.md

## Requirement: Clear failures with a timeout (C7, INV-16)
The runner SHALL stop an agent that does not exit within `timeoutMs` (default 900 000 ms) and return `timeout` (exit `2`). It SHALL return `missing` (exit `2`) with a pointer to `invariantly doctor` when no CLI is found, `not-signed-in` or `agent-error` (exit `2`) when the CLI fails, and `invalid-output` (exit `1`) when output is unparsable or invalid. Every message comes from invariantly; the CLI's stdout and stderr text is never printed.

### Scenario: Missing
- WHEN `PATH` holds no `claude`
- THEN the failure is `missing`, the message names `invariantly doctor`, and the exit is `2`

### Scenario: Not signed in
- WHEN the fake exits `1` and prints `{"type":"result","is_error":true,"result":"Not logged in · Please run /login"}`
- THEN the failure is `not-signed-in`, the exit is `2`, and the fake's text is absent from the message

### Scenario: Unparsable
- WHEN the fake exits `0` with `hello`, with a JSON object lacking `structured_output`, or with a candidate missing `source`
- THEN the failure is `invalid-output` and the exit is `1`

### Scenario: Hang
- WHEN the fake sleeps longer than a 500 ms test timeout
- THEN it is killed, the failure is `timeout`, the exit is `2`, the message names the effective timeout, and the call returns within the timeout plus the 5 s grace

Source: .ai/specs/2026-12-11-claude-runner.md
