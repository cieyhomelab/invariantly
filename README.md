<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/invariantly-dev/invariantly/main/docs/assets/invariantly-logo-dark.svg">
    <img src="https://raw.githubusercontent.com/invariantly-dev/invariantly/main/docs/assets/invariantly-logo-light.svg" alt="invariantly" width="360">
  </picture>
</p>

<p align="center">
  <strong>Your app makes promises. invariantly keeps them.</strong>
</p>

invariantly turns the promises an application makes ("an order is never shipped before it is paid", "a refund never exceeds what was paid", "the audit log cannot be changed") into a registry of invariants, ties each one to the tests that check it, and makes sure that a change to a promise always reaches a human.

It is built for code written with AI coding agents: the agents may change *how* the app keeps its promises, but not *which* promises it makes without someone noticing.

> **Status: early (0.0.x).** Today invariantly validates the registry format, checks that every rule has a vitest or pytest test, reports (advisory) whether a branch changes a promise (`check --base`), and reports whether the Claude CLI that agent commands use starts. It also has `analyze`, a read-only preview of the candidate rules an agent finds in a repository, and `propose`, which writes those rules to a draft registry, `invariants.proposed.yaml`, for you to complete and approve; and `link`, which proposes links from existing tests to the rules that have none, to a draft file, `invariants.links.proposed.yaml`, for you to review; all three run the `claude` CLI you installed and signed in to, never in CI. A GitHub Action that runs `check` on pull requests is on `main` but not in a release tag yet. Test generation and the local panel are being built; see [Roadmap](#roadmap).

The idea comes from contracts in [Truss](https://github.com/finiteloop/truss): people read short, precise promises and machines check that the code keeps them. invariantly brings that way of working to existing Python and TypeScript projects, using ordinary tests.

## Quick start

Requires Node.js 22 or newer.

```bash
npx @invariantly/cli validate            # checks ./invariants.yaml
npx @invariantly/cli validate path/to/invariants.yaml --json
```

Exit codes: `0` valid, `1` invalid registry, `2` usage or file error.

### Check that every rule has a test

```bash
npx @invariantly/cli check               # validates ./invariants.yaml, then links tests to rules
npx @invariantly/cli check path/to/invariants.yaml --json
npx @invariantly/cli check --base main    # also reports whether this branch changes a promise
```

A test guards a rule when its name, or the name of an enclosing `describe`, carries the rule id in brackets: `it("[INV-02] reports every missing field", …)`. `check` validates the registry first, then scans every `*.test.*` and `*.spec.*` file (`.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`) under the registry's directory, skipping `node_modules`, `dist`, `build`, `coverage` and dot-directories. It reports, in one run, every rule without an active test (a test that is skipped, todo, has no body or sits in a skipped `describe` does not count) and every marker that names a rule not in the registry.

pytest tests are found too (`test_*.py`, `*_test.py`) and marked with `@pytest.mark.invariant("INV-02")`. `check` reads the markers as text and combines them with vitest markers in one report. See [docs/format.md](docs/format.md#linking-tests-to-rules) for what is supported. To link the tests you already have, see [Linking existing tests to your rules with a coding agent](docs/linking-tests-with-an-agent.md).

Instead of a marker, a rule can name its tests in `invariants.yaml`, in an optional `tests` list of `<file>::<name>` identifiers (`"test/orders.test.ts::orders > never ships unpaid"`, `"tests/test_orders.py::TestShip::test_unpaid"`). `check` counts an active linked test exactly like a marked one, and fails when an entry names no test (`link-not-found`) or several (`link-ambiguous`). A renamed or moved test breaks its link, so `check` fails until the entry is edited. The field needs a CLI released after 0.0.6; older versions reject it. See [docs/format.md](docs/format.md#test-identifiers).

`check` only reads files as text: it never runs or imports your tests, writes no file and makes no network or AI call, so it is safe in CI.

A test file the scanner cannot read, such as one with an unterminated string or unbalanced brackets, gives a `lexical-fault` warning and supplies no coverage.

A passing `check` means every rule has an active marked or linked test, not that the test would catch a violation of the rule; verifying linked tests against planted violations is planned (see [Roadmap](#roadmap)).

Exit codes: `0` valid registry and every rule linked, `1` invalid registry, a rule without an active test, an unknown marker or a broken registry link, `2` usage or file error. With `--json`, stdout carries one document: `schemaVersion` (`1`), the `validate` fields (`file`, `ok`, `ruleCount`, `problems`) plus `testFileCount`, `untested[]` (`id`, `path`, `skipped`), `unknownMarkers[]`, `links[]` (`id`, `file`, `line`, `test`, `active`, `via` — `marker` or `registry` —, `ref`), `linkProblems[]` (`code`, `id`, `path`, `test`) and `warnings[]` (`code`, `message`, `path`, `line?`). In `--json` mode warnings go into `warnings[]` and not to stderr. `validate --json` carries `schemaVersion` too.

### Report a contract change

```bash
npx @invariantly/cli check --base main
```

With `--base <ref>`, `check` also compares the merge base of `<ref>` and `HEAD` with `HEAD` and reports whether the change is a contract change, one reason per finding:

- `contract-path`: a changed file matches a `contract_paths` glob (the human report names the glob);
- `registry`: a rule was added, removed, or had its `statement` or `status` changed, or the `contract_paths` list changed;
- `link-removed`: an entry was removed from a rule's `tests` list (or rewritten, for example after a rename);
- `marker-removed`: a guarding test was deleted or renamed so it no longer carries the marker;
- `linked-test-removed`: a test named by an unchanged `tests` entry was deleted, renamed or moved, so the link no longer resolves;
- `skip-added`: a guarding test, marked or linked, was newly skipped.

The result is advisory: it never changes the exit code. This is an interim setting while the maintainers pilot the tool: a contract change, for any of the reasons above, is reported but does not stop the check, while a rule without an active test does (exit `1`); whether a contract change should stop the check will be reviewed after the first pilot month. `--base` compares commits only, not uncommitted edits. It reads git objects directly from `.git` without running `git`, so repository git configuration cannot run commands and no object is ever fetched. An unknown ref or a missing merge base (for example in a shallow CI checkout: fetch with `fetch-depth: 0`) exits `2`, as do reftable and SHA-256 repositories, which the reader does not support yet. With `--json` the document gains `contractChange` (`changed`, `reasons[]` of `{ kind, path, ruleId? }`). `reasons[].kind` and `warnings[].code` are open sets: ignore values you do not know.

### Check that the Claude CLI starts

```bash
npx @invariantly/cli doctor
```

The agent commands (`analyze` and `propose`) run the `claude` CLI you installed and signed in to yourself. `doctor` tells you up front whether that CLI is there and starts: it looks for an executable `claude` in the absolute entries of your `PATH` (relative entries such as `.` are skipped), runs it once as `claude --version` with no input and a 10-second timeout, and prints the version line and the path it ran:

```text
✔ Claude CLI starts — 2.1.211 (Claude Code) at /usr/local/bin/claude
  sign-in: not checked; invariantly never reads agent credentials
```

`doctor` does not check whether you are signed in, never opens the CLI's configuration or credential files, runs no other `claude` command, adds nothing to its environment or arguments, makes no model call and installs nothing (rule INV-11). If `claude` is missing it points to the install page, <https://code.claude.com/docs/en/setup>. Agent commands do not run in CI: when the `CI` variable is set to anything but empty, `false` or `0`, `doctor` stops before looking for `claude`; in CI, use `invariantly check`. If your CI runner does not set `CI` itself, set `CI=true`. Native Windows is not supported in this release; use macOS, Linux or WSL.

Exit codes: `0` the Claude CLI starts, `2` usage error, `claude` missing or not usable (non-zero exit, timeout, no version line), `CI` set, or native Windows. `doctor` does not use `1` and takes no file and no `--json`.

### Preview the candidate rules an agent finds: `analyze`

> **Since `@invariantly/cli@0.0.5`.** Earlier versions do not have `analyze`.

```bash
invariantly analyze [dir] [--json]
```

`analyze` asks one agent, read-only, which promises the repository already makes, in its docs and in its code, and prints them as candidate rules. It writes nothing: no registry, no draft file, nothing in the repository or anywhere else (rule INV-17). The output is a draft for you to review, not a verified list: the agent can miss rules, and rules it missed must come from you.

- **What it analyses.** The git work tree that contains `[dir]` (default: the current directory), from its root. A directory outside a git repository, a repository the built-in reader cannot read (SHA-256 or reftable), or a repository holding nothing but `.git` exits `2` without starting an agent.
- **What is sent where.** Before the agent starts, `analyze` prints a notice to stderr naming the repository. The agent reads files in it and sends their content to the model provider through your own `claude` CLI; you are responsible for staying within your own agreement with the provider. There is no confirmation prompt.
- **One agent, bounded.** One agent job with all seven lenses of the prompt, never retried, stopped after 15 minutes. Each run is one agent session of your own CLI. It does not run in CI.
- **The prompt is versioned.** The prompt ships in the package (`dist/prompts/candidates-v3.md`). `promptVersion` in the output is `candidates-v3+` followed by the first 12 hex digits of the prompt file's SHA-256, so two outputs with the same `promptVersion` came from the same prompt.
- **Sources are checked, never opened.** Each candidate names the file its promise comes from. A source outside the repository (an absolute path, a drive letter, a path that leaves the root, a backslash or a control character) is dropped with a `source-outside` warning, without any file-system call. A source inside the repository is checked with `lstat` one segment at a time and never opened or followed: a missing one is kept with a `source-missing` warning, one that goes through a symbolic link is kept with a `source-unverified` warning. `evidence` items are shown as text and not checked.
- **Output.** Human output lists each candidate (statement, source, lens, why, evidence) on stdout, with control and bidirectional characters removed and long fields cut to 2 000 characters; warnings go to stderr as `⚠ <warning>`. With `--json`, stdout is one document: `schemaVersion` (`1`), `promptVersion`, `candidates[]` (`statement`, `source`, `sourceKind`, `evidence[]`, `rationale`, `lens`, the agent's strings unchanged) and `warnings[]` (strings that start with a code: `source-outside`, `source-missing`, `source-unverified`; ignore codes you do not know). On any failure stdout is empty, with or without `--json`.

Exit codes (rule INV-18): `0` at least one candidate kept; `1` the agent ran but its output is empty, invalid, used a refused tool, or named only sources outside the repository; `2` usage error (a second directory, `--base`, an unknown flag), `[dir]` missing, not a directory, not in a git work tree or unreadable, nothing to analyse, a broken install (the prompt file is missing), or an environment error from the runner below: `CI` set, native Windows, `claude` missing or not usable, not signed in or failing, or the timeout.

### Write a draft registry: `propose`

> **Since `@invariantly/cli@0.0.5`.** Earlier versions do not have `propose`.

```bash
invariantly propose [dir] [--json]
```

`propose` runs the same one-agent, read-only analysis as `analyze` and writes the candidate rules to a draft registry, `invariants.proposed.yaml`, at the root of the git work tree that contains `[dir]` (default: the current directory). That file is the only one it ever creates; it never changes `invariants.yaml` or any other file (rule INV-19). The draft is a starting point to complete, not a finished registry: the agent misses rules, every rule needs your approval, and `invariantly check` fails until each rule has a test marked with its id.

The workflow:

1. Run `invariantly propose` in your repository.
2. Open `invariants.proposed.yaml`. Add the promises the agent missed, edit or delete the rules you disagree with, and set `status: approved` only for the rules you accept.
3. With no `invariants.yaml` yet, rename the draft to `invariants.yaml`. With an existing registry, move the approved rules into `invariants.yaml` yourself and delete the draft.
4. Run `invariantly validate`, then add a test marked `[INV-NN]` for each rule until `invariantly check` passes. To link tests you already have, run [`invariantly link`](#propose-test-links-for-uncovered-rules-link) or see [Linking existing tests to your rules with a coding agent](docs/linking-tests-with-an-agent.md).

- **Checks before the agent starts.** In this order: `CI` set (exit `2`, nothing is read); the directory and repository, as for `analyze`; nothing at all may exist at `<root>/invariants.proposed.yaml` (a file, an empty file, a directory or a symbolic link, which is never opened or followed: review it, then move or delete it); the root must be writable; and an existing `invariants.yaml` must be readable and valid (otherwise run `invariantly validate`). Each failure exits `2` before any agent runs.
- **What is sent where.** Before the agent starts, `propose` prints the same notice as `analyze` to stderr: the agent reads files in the repository and sends their content to the model provider through your own `claude` CLI; you are responsible for staying within your own agreement with the provider. One agent job, never retried, stopped after 15 minutes. It does not run in CI.
- **Which prompt.** Without an `invariants.yaml`, `propose` sends exactly `analyze`'s prompt (`dist/prompts/candidates-v3.md`) and reports the same `promptVersion`. **With an existing `invariants.yaml`, the `analyze` preview and the `propose` draft use different prompts:** `propose` adds one fixed paragraph, `dist/prompts/skip-registry-v1.md`, that tells the agent to read `invariants.yaml` and not to propose promises it already states; `analyze` never sends it and never reads the registry. `propose`'s `promptVersion` is then `candidates-v3+<12 hex digits>+skip-registry-v1+<12 hex digits>`. Nobody has measured yet how that paragraph changes what the agent finds; it may also make the agent skip a promise that an existing rule only touches.
- **What is removed before writing.** A source outside the repository, as in `analyze` (`source-outside`); a candidate whose `statement`, `source` or `rationale` is empty once control characters are removed (`value-empty`); a candidate whose `statement`, `source` or `rationale` is longer than 2 000 characters once cleaned (`value-too-long`); and a candidate whose statement is the same as the statement of a rule in `invariants.yaml`, in any status (`statement-covered`), or of an earlier candidate (`statement-repeated`). "The same" compares the statements as they would be written to the draft (below), in one Unicode form, ignoring one trailing period, nothing more: runs of spaces inside a statement count, so `Accept "A  B".` and `Accept "A B".` are different statements, and case counts, so `"ID"` and `"id"` are different too. Reworded copies of existing rules are not removed, so look for them.
- **The draft.** `version: 0` and the new rules only, each with `id`, `statement`, `source`, `rationale` and `status`: `proposed` for a promise the docs state, `to-confirm` for one inferred from code, which may describe a bug. Documented rules come first, then rules inferred from code, each grouped by lens under a comment line. The agent's lens and evidence are kept as YAML comments above each rule. Agent text becomes YAML values through the YAML library, so it cannot add keys or rules. A value keeps the agent's text exactly, except that ANSI escape sequences, control characters and bidirectional controls are removed, each line break or tab becomes one space, and leading and trailing whitespace is trimmed; runs of spaces inside the text are kept (terminal output may still show them as one space). A rule whose source was not found, or not verified because it goes through a symbolic link, has a comment line right above it that says so (`# source not found in the repository`, `# source not verified: symbolic link`), so you see it in the file too. Values are never cut: a candidate with a value over 2 000 characters is removed instead (above). The draft is validated in memory before it is written, including a check that no two of its rules have the same statement, and passes `invariantly validate invariants.proposed.yaml`. It holds no timestamp and no absolute path.
- **The ids are provisional.** They start one above the highest id in `invariants.yaml` (any status), zero-padded to its widest number (`INV-018` gives `INV-019`), or at `INV-01` without a registry. `propose` reads only the current `invariants.yaml`, not its git history, so if the rule with the highest id was deleted, its id can be handed out again ([#61](https://github.com/invariantly-dev/invariantly/issues/61)). Never give a rule an id that a deleted rule had.
- **How the file is written.** Only after the draft passed validation, with one exclusive create (`O_CREAT | O_EXCL | O_NOFOLLOW`): if something appeared at that path while the agent ran, `propose` exits `2` and leaves it alone. If writing fails after the file was created, `propose` deletes the file it created, after checking it is still that file, and exits `2`. A crash or power loss between creating and writing can leave a short file; the next run then refuses with exit `2`, so you see it.
- **Output.** Human output on stdout gives the file path, the id range, the counts per status and lens, what was removed, and the steps above; the rules themselves are in the file (use `analyze` for an on-screen list). Warnings go to stderr as `⚠ <warning>`. With `--json` the file is still written; stdout is one document with the same keys as `analyze --json` (`schemaVersion`, `promptVersion`, `candidates[]`, `warnings[]`), with `candidates[]` in draft order, so candidate *i* is rule *i* in the file, and the agent's strings unchanged; stderr gets the notice and `✔ propose: draft written to <path>`. On any failure stdout is empty and no file is created.

Exit codes (rule INV-20): `0` a draft with at least one rule was written; `1` the agent ran but its output is empty, invalid or used a refused tool, no candidate was left after removing the ones above, or the draft failed validation; `2` usage error (a second directory, `--base`, an unknown flag), `[dir]` missing, not a directory, not in a git work tree or unreadable, nothing to analyse, anything at `invariants.proposed.yaml` before or during the run, the root not writable, `invariants.yaml` unreadable or invalid, a broken install (a prompt file is missing), writing failed, or an environment error from the runner below: `CI` set, native Windows, `claude` missing or not usable, not signed in or failing, or the timeout.

### Propose test links for uncovered rules: `link`

> **Not in a release yet.** `link` is on `main` and ships in the next release after 0.0.6.

```bash
invariantly link [dir] [--json]
```

`link` asks the `claude` CLI you installed and signed in to, read-only, which of your existing tests guard the rules that have no active test yet, and writes the links it proposes, each with a one-sentence reason, to a draft, `invariants.links.proposed.yaml`, at the root of the git work tree that contains `[dir]` (default: the current directory). That file is the only one it ever creates. It never changes `invariants.yaml`, never edits, runs or adds a test, and never opens a path named in the agent's output (rule INV-21). You review the draft and copy the links you accept into each rule's `tests:` list yourself (see [docs/format.md](docs/format.md) for registry links).

**A wrong link is worse than no link.** A link makes `invariantly check` count the rule as guarded. invariantly checks that each proposed test exists, is unique and is active; it does not check that the test fails when the rule is broken. Keep a link only if you agree with its reason.

- **Which rules.** Every rule, in any `status`, with no active test linked by a marker or a registry link. A rule whose only registry link is broken counts as uncovered, so `link` proposes a replacement; remove the broken entry yourself. Covered rules are listed as skipped. If every rule is covered, `link` says `nothing to link: every rule already has an active test`, starts no agent, writes no file and exits `0`.
- **Checks before the agent starts.** In this order: `CI` set (exit `2`, nothing is read); the directory and repository, as for `propose`; nothing at all may exist at `<root>/invariants.links.proposed.yaml` (never opened or followed); the root must be writable; `invariants.yaml` must exist and be valid (otherwise run `invariantly propose` or `invariantly validate`). `link` then runs `check`'s own scan of your test files, read-only, before the agent starts. Each failure exits `2` before any agent runs.
- **What is sent where.** Before the agent starts, `link` prints the same notice as `propose` to stderr: the agent reads files in the repository and sends their content to the model provider through your own `claude` CLI; you are responsible for staying within your own agreement with the provider. One agent job, never retried, stopped after 15 minutes. It does not run in CI.
- **Which prompt.** `dist/prompts/link-v1.md`, then one line invariantly writes: `Target rules: INV-03, INV-07, …`. `promptVersion` is `link-v1+` and the first 12 hex digits of the prompt file's SHA-256; the target line is not part of the hash. The prompt asks the agent to link a test only after reading its assertions, to leave a rule out when unsure, and to skip tests that are skipped, todo, expected to fail or deselected by the project's default test configuration. The shipped text was measured in two runs on pytest tests in one repository (see [`.ai/specs/research/2026-12-12-link-measurement.md`](.ai/specs/research/2026-12-12-link-measurement.md)); the vitest form of an identifier has not been measured with a real agent.
- **What invariantly checks.** Each proposed link is dropped with a warning, `⚠ <code>: link <n>: …; dropped`, at the first check it fails: `link-unknown-rule` (not a rule in `invariants.yaml`), `link-not-target` (the rule already has an active test), `link-not-found` (not a valid test identifier, a `describe` or class instead of a test, or no test `check`'s scan found), `link-inactive` (the test is skipped, todo, expected to fail or deselected by the default test configuration, or its file is outside the test set or has a lexical fault), `link-ambiguous` (several tests share the identifier), `reason-missing` or `reason-too-long` (an empty reason, or one over 300 characters, after removing control characters), and `link-repeated`. A proposal is only compared, as a string, with the identifiers invariantly built from its own scan, so a path the agent names is never opened. A rule whose proposals were all dropped as `link-inactive` ends up under *No test found*; the warnings say why.
- **The draft.** Fixed comment lines, then `links:` (per target rule in registry order: `id`, then `tests:` with `test` and `reason`) and `no_test_found:` (the target rules with no kept link). Each `test` is invariantly's own identifier for the test; each `reason` is the agent's text with control characters removed and line breaks turned into spaces, written as a YAML value, so it cannot add keys or links. The draft is checked in memory before it is written, with one exclusive create (`O_CREAT | O_EXCL | O_NOFOLLOW`), as for `propose`; if writing fails, `link` deletes only the file it created. `validate` and `check` never read the draft.
- **Output.** Human output on stdout lists the kept links per rule with their reasons and ends with `No test found for: INV-07, INV-11` (or `none`); warnings go to stderr. When the agent's output is valid but no link survives, `link` writes no file, exits `0` and still ends with `No test found for: …`. With `--json`, stdout is one document: `schemaVersion` (`1`), `promptVersion` (`null` only when no agent was started), `targets[]`, `links[]` (`id`, `test`, `reason`, as in the draft), `noTestFound[]`, `skipped[]` (`id`, `why: "covered"`) and `warnings[]` (strings that start with a code; ignore codes you do not know). On any failure stdout is empty and no file is created.

Exit codes (rule INV-22): `0` a draft with at least one link was written, the agent's valid output left no link (no file), or no rule needed a link (no agent started); `1` the agent ran but its output was invalid or used a refused tool, or the draft failed its check (no file); `2` usage error (a second directory, `--base`, an unknown flag), `[dir]` missing, not a directory, not in a git work tree or unreadable, nothing to analyse, anything at `invariants.links.proposed.yaml` before or during the run, the root not writable, `invariants.yaml` missing, unreadable or invalid, the test files unreadable, a broken install (the prompt file is missing), writing failed, or an environment error from the runner below: `CI` set, native Windows, `claude` missing or not usable, not signed in or failing, or the timeout.

### How agent commands run `claude`

> `analyze` and `propose` (since 0.0.5) and `link` (not in a release yet) use this runner.

Agent commands run the `claude` CLI you installed and signed in to yourself. invariantly does not sign it in, does not choose how it authenticates and never reads its credentials. You are responsible for staying within your own agreement with the provider when your CLI runs through invariantly. invariantly passes your environment to the CLI unchanged, so if `ANTHROPIC_API_KEY` is set in your shell, your CLI may use that key and bill API usage to it.

The runner starts only the `claude` that `doctor` finds, in the analysed repository, without a shell, and writes the prompt to its standard input:

```text
claude -p --output-format json --json-schema <candidate format> --tools Read,Grep,Glob
       --disallowedTools 'mcp__*' --permission-mode dontAsk --strict-mcp-config
       --setting-sources user --no-session-persistence
```

`link` uses exactly the same arguments, except that `--json-schema` is the link format (`{ "links": [ { "id", "test", "reason" } ] }`).

- **Read-only.** The agent gets only the `Read`, `Grep` and `Glob` tools: no shell, no file edits, no web access and no MCP servers. Anything that would need a permission prompt is refused, and a run that reports a refused tool is rejected. The runner itself writes no file; the only files an agent command creates are `propose`'s and `link`'s drafts, each written by its command after the agent has finished.
- **The repository cannot configure your CLI.** `--setting-sources user` and `--strict-mcp-config` load your own user settings but not the analysed repository's `.claude/settings.json`, `.claude/settings.local.json` or `.mcp.json`, so hooks, `env` values or an `apiKeyHelper` set there are not used. Sign-in configured only in a repository's project settings is not used either.
- **Bounded.** One agent at a time by default, never more than two at once, each started once and never retried. Each agent is stopped after 15 minutes, and its output is limited to 4 MiB.
- **Output is data.** The result is checked against the candidate format (for `link`, the link format) before use and is never executed. invariantly prints only its own messages, never the CLI's text.
- **Never in CI.** When `CI` is set to anything but empty, `false` or `0`, agent commands stop before looking for `claude`.

Exit codes for agent commands: `0` candidate rules produced (for `link`, any valid list of links, even an empty one); `1` the agent ran but its output is empty, invalid or used a refused tool; `2` usage or environment error: `CI` set, native Windows, `claude` missing or not usable, the CLI reports it is not signed in or fails, or the timeout. If the CLI rejects one of these flags, update it yourself; they were verified with Claude Code 2.1.340 on 2026-12-11.

## Run it in GitHub Actions

> **Not in a release tag yet.** No `vX.Y.Z` tag of this repository contains `action.yml` yet; until the first one, reference the Action by a commit SHA on `main`. The Action runs the CLI version in its own `packages/cli/package.json` (today `@invariantly/cli@0.0.6`, which has `--base`).

This repository ships a composite GitHub Action at its root. One step after `actions/checkout` runs `invariantly check --base <the PR's base commit>` with a pinned `@invariantly/cli`:

```yaml
on: pull_request
permissions:
  contents: read
jobs:
  invariants:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: invariantly-dev/invariantly@<full commit SHA>   # vX.Y.Z — recommended: pin the SHA of a release tag
        # with:
        #   file: invariants.yaml
```

- **`fetch-depth: 0` is required.** `--base` needs the PR's base commit and the merge base in the checkout. The default shallow checkout lacks them, and the job then fails with exit `2` and a hint to set `fetch-depth: 0` on `actions/checkout`.
- **Coverage gates the job.** The job fails when `check` exits `1` (invalid registry, a rule without an active test, an unknown marker, a broken registry link) or `2` (usage or file error, missing history, install failure, unexpected CLI output). The job summary lists the untested rules, unknown markers, broken registry links (`link-not-found`, `link-ambiguous`) and warnings.
- **A contract change is advisory.** If the PR changes a promise, the summary shows a "Contract change (advisory — does not fail this job)" section with one line per reason. It never fails the job and the Action applies no label.
- **Versions and pinning.** Action releases are tagged `vX.Y.Z`, and tag `vX.Y.Z` runs `@invariantly/cli@X.Y.Z` (the version in that tag's `packages/cli/package.json`). The `cli-vX.Y.Z` tags mark npm publishes of the CLI and are not Action references. There is no moving major tag (such as `v0`) before 1.0. **Recommended:** pin the full commit SHA of a `vX.Y.Z` tag, with the tag in a comment, since tags can move and the job downloads `@invariantly/cli` from npm at run time (install scripts disabled).
- **Minimal trust.** The Action needs only `contents: read`. It reads no token and no secret, drops credential-looking variables (`*TOKEN*`, `*SECRET*`, `*_AUTH*`, …) from the environment it gives npm and the CLI, and makes no AI call. Because credential-like variables are removed before npm runs, authenticated or private npm mirrors are not supported. It pins `@invariantly/cli` exactly; the CLI's own dependencies resolve within their semver ranges at run time.
- **Events.** Use `pull_request`. `pull_request_target` is unsupported and exits `2`: its default checkout is the base branch, so it would check the wrong code. On `push` and `workflow_dispatch` the Action runs coverage only, and the summary says the contract change was not evaluated.
- **Input.** `file` (default `invariants.yaml`) is the registry path relative to the workspace. There are no outputs.
- **Runners.** The Action is tested on ubuntu-latest only.

## The registry

`invariants.yaml` lives in your repository and is the source of truth. Format version 0 ([JSON Schema](schema/invariants.v0.schema.json)):

```yaml
version: 0
rules:
  - id: INV-02
    statement: Every path through the order lifecycle to shipped passes through payment captured.
    source: ADR-007, "no shipping on credit"
    rationale: Someone adds a shortcut transition and goods leave the warehouse unpaid.
    status: approved          # approved | proposed | to-confirm
    check: graph              # example | integration | architecture | graph | property | stateful
    components: [orders/lifecycle.ts]

contract_paths:               # a change here needs a human (label: contract-change)
  - orders/lifecycle.ts
  - invariants.yaml
```

Required for every rule: `id` (`INV-` plus at least two digits, unique), `statement`, `source`, `rationale`.

## What invariantly is not

- **Not an end-to-end UI testing tool.** Tools such as e2e or Playwright check what a user can do through the interface. invariantly guards domain and code-level promises, and gates changes to them. You can use both.
- **Not a hosted service.** It runs on your machine and in your CI.

## Roadmap

- A report of contract changes in a pull request.
- Adapters: pytest (with Hypothesis, on your consent) and vitest (with fast-check).
- `generate`: graph, architecture, property and stateful tests, each with a self-test that catches a planted violation.
- Verification: run each linked test against a planted violation, so a rule counts as verified only when its test fails, not just linked.
- `serve`: a local panel on `127.0.0.1` to review rules, runs and pull requests.
- Agents run through the coding-agent CLI you already installed and signed in to (for example Claude Code or Codex), through your own API key, or through a local model. invariantly never handles your credentials.
- Repository code runs in a container by default.

## License

[Apache-2.0](LICENSE)

Trademarks: see [TRADEMARKS.md](TRADEMARKS.md) for how the invariantly name and logo may be used.
