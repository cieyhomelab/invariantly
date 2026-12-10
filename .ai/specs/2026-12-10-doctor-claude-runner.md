# `invariantly doctor` reports whether the Claude CLI starts

Source: issue #67 (E03-S01, epic #66, depends on nothing). Design authority: `.ai/specs/product-brief.md` (D10, D16, D29, R02, R03, A05, A06), the owner answers on #66 of 2026-12-10 (exit codes `0`/`1`/`2` for agent commands, `2` for an environment error such as a missing CLI or `CI=true`), `BACKWARD_COMPATIBILITY.md` and `AGENTS.md`.

## 📝 TLDR

A solo builder who wants to try `analyze` or `propose` (#68, #70) finds out only partway through a run that their `claude` CLI is missing, too broken to start, or unusable because they are in CI. Proposed: a new command, `invariantly doctor`, finds `claude` on `PATH`, runs `claude --version` with no input and a timeout, and reports whether the Claude CLI starts. It exits `0` when the version probe succeeds and `2` on probe or environment errors. It never opens the CLI's configuration or credential files, never checks or starts a sign-in, makes no model call, and installs nothing. One new rule (INV-11) makes that credential boundary a tested promise of this repository.

## 📝 Resolved assumptions (autonomous defaults)

The spec was written unattended (`om-auto-write-spec`); each answer below is a default a maintainer can override before merge.

| # | Question | Applied default | Why | Confirm? |
|---|---|---|---|---|
| Q1 | Which files and commands may `doctor` touch to detect the CLI? | Only `stat` and `access(X_OK)` on each `PATH` entry's `claude` candidate, then one `execFile` of the resolved absolute path with the single argument `--version`, no shell, `stdin` ignored, a 10 s timeout and the caller's environment passed through with nothing added. The `invariantly` process opens, reads and copies files only within its installed package directory, including `package.json` and the bundled schema at startup. Agent configuration and credential locations remain off-limits even if they overlap that directory. A legacy `~/.claude/local/claude` on `PATH` may be checked with `stat` and `access` and executed. Those operations grant no permission to open, read or copy files there. | Smallest surface that answers "can it start, and which version"; `--version` is the provider's own documented health check ("A working installation prints a version number such as `2.1.211 (Claude Code)`", code.claude.com/docs/en/setup). | reversible |
| Q2 | Does `doctor` check that the user is signed in? | No. It prints "sign-in: not checked" and leaves sign-in errors to the runner (#69), which sees them when the agent actually runs. `claude auth status` (exit `0` when signed in, `1` otherwise, per the CLI reference) was considered and deferred. | Checking sign-in means running an authentication command, the step nearest to the credential boundary this story exists to protect; a later story can add it with its output discarded and only the exit code read. | reversible |
| Q3 | Is invoking the user's subscription-backed CLI from a third-party tool within the provider's terms? | The default is to proceed with the `doctor` spec once the owner confirms the defaults. The provider-terms decision (A05) gates the model runner in #69 and must be recorded in the product brief before work on #69 starts. `doctor` makes no model call and starts no session. | The provider's legal page (code.claude.com/docs/en/legal-and-compliance, read 2026-12-10) says subscription OAuth "is designed to support ordinary use of Claude Code and other native Anthropic applications" and that "Developers building products or services that interact with Claude's capabilities… should use API key authentication", while it also does not prevent "an end user from signing in to the unmodified Claude Code binary with their own Claude subscription". It has no rule for a tool running the user's binary as a subprocess. An unattended run cannot decide a provider-terms question. | Answered for the runner by owner decision D31 (2026-12-10, product brief): #69 may be built and is no longer blocked by A05, which stays an accepted risk on the owner's reading. |
| Q4 | What counts as CI? | `CI` set to any non-empty value other than `false` or `0` (case-insensitive). Only the `CI` variable is checked. Custom CI runners must set `CI=true`. | One documented signal applies across CI providers. | Default awaiting confirmation |
| Q5 | Exit code when `claude` is found but `--version` fails, times out or prints nothing? | `2`, with the reason. `doctor` leaves `1` unused. | The #66 answer puts environment problems (CLI missing, `CI=true`, timeout) under `2`; a broken install is the same class. Keeping `1` free lets a later sign-in check use it without changing an existing meaning. | reversible |
| Q6 | A minimum `claude` version? | None in this story. `doctor` prints the version line as reported. | The flags the runner needs are chosen in #69; a minimum without them would be a guess. #69 may add one. | reversible |
| Q7 | `--json` for `doctor`? | Not in this story; `doctor --json` is a usage error (exit `2`). | Every `--json` shape is a protected surface (`BACKWARD_COMPATIBILITY.md` §3); adding one later is compatible, removing one is not. | reversible |
| Q8 | Platforms? | macOS and Linux (including WSL). On native Windows `doctor` prints that the runner is not supported on Windows in 0.1 and exits `2`. | An npm-installed `claude` on Windows is a `.cmd` shim, which Node will not start without a shell, and a shell would reopen argument-injection questions; the brief names no Windows user. | reversible |
| Q9 | Add the new source file to `contract_paths`? | Yes: `packages/cli/src/doctor.ts`. | The credential boundary is exactly the kind of change that must reach a human (D14, R01); #69 adds its runner file the same way. | reversible |

## 📝 Problem Statement

- `analyze` and `propose` run the user's own installed `claude` CLI (D10, D16). Today nothing tells the user before a run whether that CLI is present, starts, or is allowed in the current environment, so the first failure appears partway through a run that may already have spent time reading the repository.
- The brief's 0.1 user is a solo builder (D29) who installs and signs in to `claude` themselves. `invariantly` must never install it, sign it in or read its credentials (R02), and must not run it in CI (R02, R03). A check that is careless about these rules would break the promises it is meant to prepare for.
- `doctor` is in the 0.1 command list (brief, Scope). A06 (container runtime) also names `doctor`, but that check is held with D15 step 4 and is out of scope here.
- No user has asked for this command; it is a prerequisite of E03, not a measured need.

## 📝 Proposed Solution

`invariantly doctor` takes no file and no flag besides `--help`/`--version`. It runs these checks in order and stops at the first that decides the result:

1. **Platform.** On `win32` it prints the unsupported-platform line and exits `2` (Q8).
2. **CI.** If the `CI` variable indicates CI (Q4) it prints that agent commands do not run in CI and that `invariantly check` is the CI command, and exits `2`. It does not look `claude` up and does not start it.
3. **Locate.** It splits `PATH` on `:` and, for each non-empty entry, calls `stat` and `access(…, X_OK)` on `<entry>/claude`. The first regular file the current user may execute wins. Empty entries and relative entries are skipped (a relative `PATH` entry would make the result depend on the working directory, which is often a repository the user does not fully trust). The default awaiting confirmation trusts absolute entries, including directories inside the current repository. Lookup uses metadata checks only. Nothing found → prints "missing", the provider's install page `https://code.claude.com/docs/en/setup`, and "invariantly does not download or install it", and exits `2`.
4. **Start.** It runs the resolved absolute path with `execFile(path, ["--version"], { shell: false, stdio: ["ignore", "pipe", "pipe"], timeout: 10_000, maxBuffer: 64 KiB, env: process.env })`. Output beyond the buffer, a non-zero exit, a signal, a timeout or an empty first line → prints "found but not usable" with a reason generated by invariantly and a shell-quoted command for rerunning the probe locally, then exits `2`. Child stderr and raw subprocess error messages are never printed.
5. **Report.** It prints the first stdout line, trimmed, with control characters removed and cut to 100 characters, the resolved path, and `sign-in: not checked` (Q2). Exit `0`.

Human output, success to stdout and failure to stderr, as `check` does today:

```text
✔ Claude CLI starts — 2.1.211 (Claude Code) at /usr/local/bin/claude
  sign-in: not checked; invariantly never reads agent credentials
```

```text
✖ claude runner: missing — no executable `claude` on PATH
  Install Claude Code yourself: https://code.claude.com/docs/en/setup
  invariantly does not download or install it.
```

```text
✖ claude runner: not available in CI (CI=true)
  Agent commands run only on your machine. In CI, use `invariantly check`, which makes no AI call.
```

The message wording is not a contract (`BACKWARD_COMPATIBILITY.md` §3); the exit codes are.

**Alternatives considered**

- **Run `claude doctor`.** The provider documents it as read-only installation and settings diagnostics. It prints the CLI's own settings and paths, which invariantly would then receive and might show; `--version` answers the question with less.
- **Check sign-in with `claude auth status`.** Deferred (Q2). It is the most useful extra signal, and its exit code alone would do, but it is an authentication command and belongs in a story that decides how its output is discarded and which exit code it maps to.
- **Let `execFile("claude")` search `PATH` itself.** Simpler, but it cannot report which file it ran, and it would include relative `PATH` entries. The manual lookup costs a loop and a `stat` per entry.
- **Look for the CLI's config directory as a hint that it is installed.** Rejected: it touches the location of its credentials, the one thing INV-11 forbids.

## 📝 Delta

### Capability: doctor

#### ADDED Requirement: Claude CLI starts
The system SHALL report that the Claude CLI starts, with the first line `claude --version` prints and the path it ran, and exit `0`, when an executable `claude` is found on `PATH` and `claude --version` exits `0` with non-empty output within 10 s.

##### Scenario: CLI found
- WHEN `claude` is on `PATH`, `CI` is unset and `invariantly doctor` runs
- THEN stdout reports that the Claude CLI starts with the version line and the path, says sign-in was not checked, and the exit code is `0`

#### ADDED Requirement: Runner missing
The system SHALL report the runner as missing, name the provider's install page, state that it installs nothing, download and install nothing, and exit `2` when no executable `claude` is found on `PATH`.

##### Scenario: CLI missing
- WHEN no `PATH` entry holds an executable `claude` and `invariantly doctor` runs
- THEN stderr reports the runner as missing with `https://code.claude.com/docs/en/setup`, no process is started, no file is written, and the exit code is `2`

##### Scenario: Relative PATH entry
- WHEN the only `claude` is in a relative `PATH` entry such as `.` or `node_modules/.bin`
- THEN it is not used and the runner is reported missing

#### ADDED Requirement: Runner not usable
The system SHALL report the runner as found but not usable, give a reason generated by invariantly and a shell-quoted command for rerunning the probe locally, and exit `2` when `claude --version` exits non-zero, is killed, does not finish within 10 s, or prints no version line.

##### Scenario: Version fails
- WHEN the `claude` on `PATH` exits `1`, or exits `0` with empty stdout
- THEN stderr reports the runner as found but not usable with the reason and the command to rerun, omits child stderr, and the exit code is `2`

##### Scenario: Version hangs
- WHEN the `claude` on `PATH` does not exit within 10 s
- THEN the process is terminated, stderr reports a timeout, and the exit code is `2`

#### ADDED Requirement: No agent in CI
The system SHALL, when `CI` is set to a value other than empty, `false` or `0` (compared case-insensitively), report that agent commands are not available in CI, start no process, and exit `2`.

##### Scenario: CI=true
- WHEN `CI=true` and `claude` is on `PATH`
- THEN stderr says agent commands do not run in CI and points to `invariantly check`, `claude` is not started, and the exit code is `2`

##### Scenario: CI=false
- WHEN `CI=false` and `claude` is on `PATH`
- THEN `doctor` behaves as when `CI` is unset

#### ADDED Requirement: Credentials untouched
The system SHALL NOT open, read, print or copy any file in the agent CLI's configuration or credential locations, SHALL NOT add anything to the environment or arguments of the agent CLI, SHALL NOT run any `claude` subcommand other than `--version`, and SHALL NOT start a sign-in, in any environment. The `invariantly` process SHALL open, read and copy files only within its installed package directory. Startup reads include its own `package.json` and bundled schema. The agent configuration and credential locations are always excluded. Executable lookup uses `stat` and `access` on `PATH` candidates, including the legacy local executable when explicitly on `PATH`.

##### Scenario: Sentinel credential files
- WHEN `HOME` holds `.claude/.credentials.json` and `.claude.json` with sentinel content and `invariantly doctor` runs with a fake `claude` on `PATH`
- THEN the file trace of the `invariantly` process shows that every open, read and copy path is within its installed package directory and outside the agent configuration and credential locations, the sentinel appears in neither stdout nor stderr, and the fake `claude` was started with exactly `["--version"]` and the parent's environment unchanged

##### Scenario: Legacy local install on PATH
- WHEN `PATH` holds `$HOME/.claude/local` with a fake `claude` in it, next to the sentinel files
- THEN `doctor` reports that the Claude CLI starts, its only file-system calls under `$HOME/.claude` are `stat`/`access` on `$HOME/.claude/local/claude`, all open, read and copy paths stay within the installed package directory and outside the agent configuration and credential locations, and the sentinel files appear nowhere in the trace

Frozen by: none — new capability; INV-11's tests freeze it from the first commit.

#### ADDED Requirement: Usage errors
The system SHALL exit `2` with the usage text when `doctor` gets a positional argument, `--json` or `--base`.

##### Scenario: Extra argument
- WHEN `invariantly doctor invariants.yaml` runs
- THEN stderr shows the usage text and the exit code is `2`

#### ADDED Requirement: Unsupported platform
The system SHALL, on native Windows, report that the runner is not supported on Windows in 0.1, start no process, and exit `2`.

##### Scenario: win32
- WHEN `process.platform` is `win32`
- THEN stderr says the runner is not supported on Windows in this release and the exit code is `2`

## 📝 Architecture

- **New module `packages/cli/src/doctor.ts`** (not exported from the package). One function, `diagnose(env, probe)`, returns a plain result: `{ status: "available" | "missing" | "unusable" | "ci" | "unsupported-platform", path?, version?, reason? }`. `probe` is the only I/O seam: `{ platform, statExecutable(path), runVersion(path) }`, with a real implementation built from `node:fs/promises` `stat` and `access`, `node:child_process` `execFile` and `node:path`. Unit tests drive `diagnose` with a fake probe; nothing in the module reads `HOME` or `os.homedir()`.
- **`packages/cli/src/index.ts`** gains the `doctor` command: argument checks (no positional, no `--json`, no `--base`), a `printDoctor(result)` for the three output shapes, and the exit-code mapping (`available` → `0`, everything else → `2`). `--help` lists `doctor` and its exit codes.
- **Reused:** the CLI's existing `parseArgs` setup and its stdout/stderr conventions. No new dependency.
- **Consumers:** #69 (the claude runner) is expected to reuse `doctor.ts`'s locate and CI checks before it starts an agent, so `analyze`/`propose` fail early with the same message. That reuse is planned, not part of this story.
- **Not touched:** `validate.ts`, `check.ts`, `base.ts`, `git.ts`, the schema and the Action. `check` stays free of process and network modules (INV-06): `doctor.ts` is imported only by `index.ts`, and INV-06's import test covers the `check` modules, not `index.ts`.

## 📝 API Contracts

New command, compatible under `BACKWARD_COMPATIBILITY.md` §4 ("new commands or flags that leave existing invocations unchanged"). For §2: `doctor` introduces no new numeric code and changes no meaning for `validate` or `check`; its `2` means "usage or environment error", the meaning the owner set for agent commands on #66 (CLI missing, `CI=true`, timeout). §2's "reusing `1`/`2` for a new condition" forbids changing what an existing command's code means; it does not stop a new command from using `2` for its own errors. §2 gains a `doctor` column in the same PR. INV-04 guards `validate` only and needs no change. A package version bump for the release that carries `doctor` is a separate, Ask First maintainer decision, not part of this story.

| Invocation | Exit |
|---|---|
| `invariantly doctor` — Claude CLI starts | `0` |
| `invariantly doctor` — runner missing, not usable, `CI` set, or native Windows | `2` |
| `invariantly doctor <anything>`, `doctor --json`, `doctor --base <ref>` | `2` (usage) |

`1` is not used by `doctor` (Q5). No `--json` (Q7). README "Usage" and `BACKWARD_COMPATIBILITY.md` §2 and §4 gain the command and its codes in the implementation PR.

### New rule for this repository

Added to `invariants.yaml` in the implementation PR, at the next unused id (INV-11 on `main` at 9adbc9c; re-check before committing, since #68–#70 add rules too):

```yaml
  # INV-11 guards the credential boundary of agent commands (issue #67, E03-S01).
  - id: INV-11
    statement: "invariantly never opens, reads, prints or copies an agent CLI's credential or session files, never adds credentials to an agent CLI's environment or arguments, and never starts a sign-in of its own."
    source: "Issue #67 (E03-S01); product brief D10, R02; SECURITY.md (Threat model)"
    rationale: "A tool that touched agent credentials could leak a user's subscription session or breach the provider's terms; this boundary must hold for every agent command, starting with doctor."
    status: approved
    check: integration
    components: [packages/cli/src/doctor.ts, packages/cli/src/index.ts]
```

The inherited environment is passed to the user's own CLI unchanged, as the user's shell would; the rule forbids invariantly adding to it, reading credential files, or printing what it holds. `contract_paths` gains `packages/cli/src/doctor.ts` (Q9). The rule is written for every agent command, so #69 adds its runner file to `components` instead of a second rule.

## 📝 Edge Cases & Failure Scenarios

- **`PATH` unset or empty** → "missing", exit `2`.
- **A directory or a non-executable file named `claude`** on an earlier `PATH` entry → skipped; the search continues.
- **A symlink** (`~/.local/bin/claude` → the versioned install) → `stat` follows it; the printed path is the `PATH` entry, not the target.
- **`claude --version` writes to stderr only, or prints a banner first** → the first stdout line is used. A missing or empty first line after cleaning → "not usable".
- **The CLI tries to auto-update or reach the network on `--version`** → that is the CLI's own behaviour; the 10 s timeout bounds it and `doctor` reports a timeout. `doctor` sets no environment variable to change it (D10: the unmodified CLI).
- **A malicious `claude` earlier on `PATH`** → `doctor` would run it, as the user's shell would. Relative entries are skipped. The default awaiting confirmation trusts absolute entries, including directories inside the current repository and symlinks reached through those entries.
- **Huge output** → capped at 64 KiB by `maxBuffer`; exceeding it is "not usable".
- **Terminal escape sequences in the version line** → control characters are stripped before printing.
- **`stdin`** is ignored, so a CLI that would prompt (first-run sign-in, trust dialog) cannot block or receive input; it gets EOF, and a hang ends at the timeout.

## 📝 Risks & Impact Review

- **Provider terms (A05, Q3).** The default awaiting confirmation lets the `doctor` spec merge once the owner confirms the defaults. The provider-terms decision is recorded in the product brief as D31 (2026-12-10): #69 may be built and is no longer blocked by A05, which stays an accepted risk on the owner's reading, re-read before every release. The runner is indifferent to whether the user's `claude` is authenticated with a subscription or an API key; under D31, documentation and CLI output must not promise, recommend or advertise subscription use.
- **New exit-code surface.** `doctor`'s `0`/`2` become a protected surface once released. Q5 keeps `1` free, so adding a sign-in check later does not change an existing meaning.
- **New contract path and rule.** INV-11 and the `contract_paths` entry make the implementation PR a `contract-change` needing maintainer approval (AGENTS.md, Ask First). Retiring INV-11 later is allowed; reusing its id is not.
- **Test fidelity.** The file-open trace patches Node's `fs` in the `invariantly` process; it does not see native code or the child process. The child is a test fake, so this is the boundary INV-11 promises (invariantly's own process), not the real CLI's behaviour.
- **Rollback.** Removing the command is a breaking change once released (§4); before release, reverting the PR is enough.

## 📝 Decisions in play

- Relies on: D10 (user's installed, unmodified CLI; no credential handling), D16 (only `claude` in 0.1), D29 (solo builders), R02 (no credentials, no bundling, no subscription session in CI), R03 (no AI in CI), R01/D14 (promise changes reach a human, hence the contract path).
- Touches without superseding: A05 (provider terms; accepted risk on the owner's reading, D31; see Q3), A06 (container check stays out of scope).
- Proposes to supersede: none. Owner: project owner.

## 📋 Phasing

One phase: `doctor` and INV-11 ship together, because AC5 of #67 puts the rule in this story's PR and the rule's tests need the command.

## 📋 Implementation Plan

Phase 1 — `invariantly doctor` with its credential rule (one `contract-change` PR, `Refs #67`, maintainer approval):

1. **Core.** Add `packages/cli/src/doctor.ts` with `diagnose(env, probe)` and the real probe. Unit tests in `packages/cli/test/doctor.test.ts` with a fake probe cover: available, missing, relative entries skipped, non-executable skipped, version non-zero, timeout, empty output, `CI=true`/`CI=1`/`CI=false`/`CI=FALSE`/`CI=0`/unset, `win32`, version-line cleaning and the 100-character cut. `pnpm test` green.
2. **CLI wiring.** `index.ts`: the `doctor` command, usage errors, `printDoctor`, exit mapping, `--help` text. CLI tests in `packages/cli/test/cli.test.ts` run the built `dist/` with a temp `PATH` holding a fake `claude` script (prints `2.1.211 (Claude Code)`; a variant exits `1`; a variant sleeps) and assert output and exit codes for #67's acceptance criteria 1 (CLI found), 2 (CLI missing) and 4 (`CI=true`). `pnpm test` green.
3. **Credential boundary test.** Add `packages/cli/test/fixtures/fs-trace.mjs`, a preload (`node --import`) that wraps `fs`/`fs/promises` open, read, copy, `stat` and `access` calls and appends each call kind and path to a trace file. Add tests named `[INV-11] …`: (a) run `dist/index.js doctor` with `HOME` set to a temp directory holding sentinel `.claude/.credentials.json` and `.claude.json`, assert every traced open, read and copy path is inside the installed package directory and outside all agent configuration and credential locations, and assert no sentinel in stdout/stderr. Check source and destination paths for copies, with containment checks on resolved paths. Allow the startup reads of `package.json` and the bundled schema, and apply the same file-content assertions to the legacy local install while permitting its executable metadata checks; (b) the fake `claude` records its `argv`, assert it is exactly `["--version"]`; (c) the fake also records its environment, assert it equals the parent's; (d) with `CI=true`, assert the fake was never started; (e) the legacy-local-install scenario; (f) an import test that `doctor.ts` imports only `node:fs/promises`, `node:child_process` and `node:path`, and contains no `homedir`, `.claude` or `keychain` reference. Commit a negative control as an ordinary test: a fixture script that reads the sentinel through each wrapped API (`fs.readFileSync`, `fs.promises.readFile`, `fs.copyFileSync`, `fs.openSync`) run under the same preload, which must show up in the trace — so a trace that stops seeing reads fails the suite instead of passing silently.
4. **Rule and contract path.** Add INV-11 (next unused id) to `invariants.yaml` and `packages/cli/src/doctor.ts` to `contract_paths`. `pnpm run validate` and `pnpm run check` green.
5. **Docs.** README Usage (`doctor`, its exit codes, "installs nothing, reads no credentials"), `BACKWARD_COMPATIBILITY.md` §2 and §4, custom CI guidance (`CI=true`), and one line in `SECURITY.md`'s threat model on what `doctor` runs. Full validation commands green.
6. **Archive the Delta** into `.ai/specs/capabilities/doctor.md` (capability file shape, `Source:` this spec).
